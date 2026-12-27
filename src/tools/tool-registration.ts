import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

export function successResponse(result: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(result) }] };
}

export function errorResponse(error: unknown) {
  return {
    content: [{ type: 'text' as const, text: error instanceof Error ? error.message : String(error) }],
    isError: true,
  };
}

/**
 * Registers a tool whose handler is a plain async API call: the wrapper turns the
 * returned value into a success response and any thrown error into an error
 * response, so individual tools don't repeat that plumbing. Handlers with extra
 * logic beyond "call API, return result" register via server.tool directly.
 *
 * `server` is expected to be the withStrictInputs view, so the registration goes
 * through the same strict-input path as a direct server.tool call.
 */
export function registerTool<S extends z.ZodRawShape>(
  server: McpServer,
  name: string,
  description: string,
  shape: S,
  handler: (params: z.output<z.ZodObject<S>>) => Promise<unknown>,
): void {
  const wrapped = async (params: unknown) => {
    try {
      return successResponse(await handler(params as z.output<z.ZodObject<S>>));
    } catch (error) {
      return errorResponse(error);
    }
  };
  (
    server.tool as unknown as (
      n: string,
      d: string,
      s: S,
      cb: (params: unknown) => Promise<unknown>,
    ) => unknown
  ).call(server, name, description, shape, wrapped);
}
