import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { pathToFileURL } from 'url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { registerAllTools } from '../tools/index.js';

const ROOT = process.cwd();

interface GeneratedTool {
  name: string;
  description: string;
  params: { name: string }[];
}

async function loadGeneratedTools(): Promise<GeneratedTool[]> {
  const mod = (await import(pathToFileURL(path.join(ROOT, 'scripts/gen-docs.mjs')).href)) as {
    collectTools: () => { tools: GeneratedTool[] };
  };
  return mod.collectTools().tools;
}

/** Records exactly what each server.tool() call receives at runtime. */
function captureRegisteredTools(): Map<string, { description: string; keys: string[] }> {
  const captured = new Map<string, { description: string; keys: string[] }>();
  // registerAllTools wraps the server in withStrictInputs, which forwards to registerTool
  // with a strict input schema. Both entry points are recorded so the fake stays faithful
  // to what the SDK receives.
  const record = (name: string, description: string, shape: z.ZodRawShape) => {
    captured.set(name, { description, keys: Object.keys(shape) });
  };
  const fakeServer = {
    tool: record,
    registerTool: (
      name: string,
      config: { description?: string; inputSchema?: z.ZodObject<z.ZodRawShape> },
    ) => record(name, config.description ?? '', config.inputSchema?.shape ?? {}),
  };
  registerAllTools(fakeServer as unknown as McpServer);
  return captured;
}

function read(rel: string): string {
  const fullPath = path.isAbsolute(rel) ? rel : path.join(ROOT, rel);
  return fs.readFileSync(fullPath, 'utf8');
}

function extractEndpoints(filePath: string): Map<string, string[]> {
  const source = read(filePath);
  const map = new Map<string, string[]>();
  const toolPattern =
    /(?:\/\/\s*@endpoints\s+(.+?)\n)\s*(?:server\.tool\(\s*\n?\s*|registerTool\(\s*\n?\s*server,\s*\n?\s*)'([a-zA-Z_]+)'/g;

  let match;
  while ((match = toolPattern.exec(source)) !== null) {
    const endpoints = match[1]
      .split(',')
      .map((e) => e.trim())
      .filter((e) => e.length > 0);
    map.set(match[2], endpoints);
  }

  return map;
}

function extractToolNames(filePath: string): string[] {
  const source = read(filePath);
  const names: string[] = [];
  const toolRegex = /(?:server\.tool\(\s*\n?\s*|registerTool\(\s*\n?\s*server,\s*\n?\s*)'([a-zA-Z_]+)'/g;
  let match;
  while ((match = toolRegex.exec(source)) !== null) {
    names.push(match[1]);
  }
  return names;
}

function extractToolDescriptions(filePath: string): Map<string, string> {
  const source = read(filePath);
  const result = new Map<string, string>();
  const toolRegex =
    /(?:server\.tool\(\s*\n?\s*|registerTool\(\s*\n?\s*server,\s*\n?\s*)'([a-zA-Z_]+)'\s*,\s*\n?\s*'([^']*)'/g;
  let match;
  while ((match = toolRegex.exec(source)) !== null) {
    result.set(match[1], match[2]);
  }
  return result;
}

describe('docs generation invariants', () => {
  const toolsDir = path.join(ROOT, 'src/tools');
  const toolFiles = fs
    .readdirSync(toolsDir)
    .filter((f) => f.endsWith('.ts') && f !== 'index.ts');

  const allToolNames: string[] = [];
  const allEndpoints = new Map<string, string[]>();
  const allDescriptions = new Map<string, string>();

  for (const file of toolFiles) {
    const filePath = path.join(toolsDir, file);
    const names = extractToolNames(filePath);
    const endpoints = extractEndpoints(filePath);
    const descriptions = extractToolDescriptions(filePath);

    for (const name of names) {
      allToolNames.push(name);
      allEndpoints.set(name, endpoints.get(name) ?? []);
      allDescriptions.set(name, descriptions.get(name) ?? '');
    }
  }

  it('registers exactly 74 tools', () => {
    expect(allToolNames).toHaveLength(74);
  });

  it('every tool has at least one @endpoints', () => {
    const missing = allToolNames.filter(
      (name) => !allEndpoints.get(name) || allEndpoints.get(name)!.length === 0,
    );
    expect(missing).toEqual([]);
  });

  it('every tool has a non-empty description', () => {
    const missing = allToolNames.filter((name) => {
      const desc = allDescriptions.get(name) ?? '';
      return desc.trim().length === 0;
    });
    expect(missing).toEqual([]);
  });

  it('every tool name in README is a real registered tool', () => {
    const readme = read('README.md');
    const toolMatches = readme.match(/`[a-z][a-z_]+`/g) ?? [];
    const toolNamesInReadme = toolMatches.map((m) => m.replace(/`/g, ''));
    // Only check names that look like MCP tool names (get_/create_/update_/delete_/etc.)
    const mcpToolPattern = /^(get_|create_|update_|delete_|patch_|duplicate_|mark_|set_|find_|add_|remove_)/;
    const readmeTools = toolNamesInReadme.filter((n) => mcpToolPattern.test(n));
    for (const name of readmeTools) {
      expect(allToolNames).toContain(name);
    }
  });

  it('every registered tool appears in README', () => {
    const readme = read('README.md');
    for (const name of allToolNames) {
      expect(readme).toContain(`\`${name}\``);
    }
  });

  it('every registered tool appears in API_COVERAGE.md', () => {
    const coverage = read('API_COVERAGE.md');
    for (const name of allToolNames) {
      expect(coverage).toContain(`\`${name}\``);
    }
  });

  it('API_COVERAGE.md total matches actual tool count', () => {
    const coverage = read('API_COVERAGE.md');
    const totalMatch = coverage.match(/\|\s*\*\*Total\*\*\s*\|\s*\*\*(\d+)\s*\*\*/);
    expect(totalMatch).not.toBeNull();
    expect(Number(totalMatch![1])).toBe(allToolNames.length);
  });

  it('README tools section total matches actual tool count', () => {
    const readme = read('README.md');
    const totalMatch = readme.match(/## Available Tools \((\d+) total\)/);
    expect(totalMatch).not.toBeNull();
    expect(Number(totalMatch![1])).toBe(allToolNames.length);
  });

  it('generated descriptions and params match what server.tool() receives at runtime', async () => {
    const runtime = captureRegisteredTools();
    const generated = await loadGeneratedTools();

    expect(generated.map((t) => t.name).sort()).toEqual([...runtime.keys()].sort());
    for (const tool of generated) {
      const actual = runtime.get(tool.name)!;
      expect(tool.description, `${tool.name} description`).toBe(actual.description);
      expect(
        tool.params.map((p) => p.name),
        `${tool.name} params`,
      ).toEqual(actual.keys);
    }
  });

  it('generated descriptions are single-line so they render in API_COVERAGE.md', async () => {
    const generated = await loadGeneratedTools();
    expect(generated.filter((t) => t.description.includes('\n')).map((t) => t.name)).toEqual([]);
  });
});
