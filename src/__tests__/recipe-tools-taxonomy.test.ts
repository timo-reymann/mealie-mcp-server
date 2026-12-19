import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

vi.mock('../api/recipes.js', () => ({
  getRecipes: vi.fn(),
  getRecipe: vi.fn(),
  getRecipesBatch: vi.fn(),
  createRecipe: vi.fn(),
  patchRecipe: vi.fn(),
  duplicateRecipe: vi.fn(),
  updateRecipeLastMade: vi.fn(),
  setRecipeImageFromUrl: vi.fn(),
  deleteRecipe: vi.fn(),
  updateRecipe: vi.fn(),
}));

vi.mock('../api/categories.js', () => ({
  getCategories: vi.fn(),
  createCategory: vi.fn(),
}));

vi.mock('../api/tags.js', () => ({
  getTags: vi.fn(),
  createTag: vi.fn(),
}));

import * as recipesApi from '../api/recipes.js';
import * as categoriesApi from '../api/categories.js';
import * as tagsApi from '../api/tags.js';
import { registerRecipeTools } from '../tools/recipes.js';

type ToolHandler = (args: Record<string, unknown>) => Promise<{
  content: { type: 'text'; text: string }[];
  isError?: boolean;
}>;

function createMockServer(): { server: McpServer; handlers: Map<string, ToolHandler> } {
  const handlers = new Map<string, ToolHandler>();
  const server = {
    tool: (name: string, ...rest: unknown[]) => {
      const cb = rest[rest.length - 1] as ToolHandler;
      handlers.set(name, cb);
      return {};
    },
  };
  return { server: server as unknown as McpServer, handlers };
}

const DINNER = { id: 'cat-1', name: 'Dinner', slug: 'dinner' };
const DESSERT = { id: 'cat-2', name: 'Dessert', slug: 'dessert' };
const QUICK = { id: 'tag-1', name: 'Quick', slug: 'quick' };

function baseRecipe(): Record<string, unknown> {
  return {
    id: 'recipe-id-1',
    slug: 'chicken-shawarma',
    name: 'Chicken Shawarma',
    recipeIngredient: [{ note: '1 lb chicken' }],
    recipeInstructions: [{ text: 'Cook it' }],
    recipeCategory: [DINNER],
    tags: [QUICK],
  };
}

function paginated<T>(items: T[]): { items: T[]; total: number; page: number; size: number } {
  return { items, total: items.length, page: 1, size: items.length };
}

const mockGetRecipe = vi.mocked(recipesApi.getRecipe);
const mockPatchRecipe = vi.mocked(recipesApi.patchRecipe);
const mockGetCategories = vi.mocked(categoriesApi.getCategories);
const mockGetTags = vi.mocked(tagsApi.getTags);

let handlers: Map<string, ToolHandler>;

beforeEach(() => {
  vi.clearAllMocks();
  mockGetRecipe.mockResolvedValue(baseRecipe());
  mockPatchRecipe.mockImplementation((_slug: string, data: Record<string, unknown>) =>
    Promise.resolve({ ...baseRecipe(), ...data }),
  );
  mockGetCategories.mockResolvedValue(paginated([DINNER, DESSERT]));
  mockGetTags.mockResolvedValue(paginated([QUICK]));

  const mocked = createMockServer();
  registerRecipeTools(mocked.server);
  handlers = mocked.handlers;
});

describe('patch_recipe backward compatibility', () => {
  it('patches only the given basic fields, unchanged from before taxonomy support existed', async () => {
    const handler = handlers.get('patch_recipe')!;
    const response = await handler({ slug: 'chicken-shawarma', name: 'New Name' });

    expect(mockGetRecipe).not.toHaveBeenCalled();
    expect(mockPatchRecipe).toHaveBeenCalledWith('chicken-shawarma', { name: 'New Name' });
    expect(response.isError).toBeUndefined();

    const body: unknown = JSON.parse(response.content[0].text);
    expect(body).not.toHaveProperty('taxonomyChanges');
  });

  it('still supports description/recipeYield/totalTime with no taxonomy fields present', async () => {
    const handler = handlers.get('patch_recipe')!;
    await handler({
      slug: 'chicken-shawarma',
      description: 'Updated description',
      recipeYield: '6 servings',
      totalTime: '45 minutes',
    });

    expect(mockPatchRecipe).toHaveBeenCalledWith('chicken-shawarma', {
      description: 'Updated description',
      recipeYield: '6 servings',
      totalTime: '45 minutes',
    });
    expect(mockGetRecipe).not.toHaveBeenCalled();
  });
});

describe('patch_recipe with instructions', () => {
  it('maps instructions to recipeInstructions in the patch payload alongside other fields', async () => {
    const handler = handlers.get('patch_recipe')!;
    await handler({ slug: 'chicken-shawarma', name: 'New Name', instructions: ['A.', 'B.', 'C.'] });

    expect(mockPatchRecipe).toHaveBeenCalledWith('chicken-shawarma', {
      name: 'New Name',
      recipeInstructions: [{ text: 'A.' }, { text: 'B.' }, { text: 'C.' }],
    });
    expect(mockGetRecipe).not.toHaveBeenCalled();
  });

  it('sends an empty recipeInstructions list for [] so all steps are cleared', async () => {
    const handler = handlers.get('patch_recipe')!;
    await handler({ slug: 'chicken-shawarma', instructions: [] });

    expect(mockPatchRecipe).toHaveBeenCalledWith('chicken-shawarma', { recipeInstructions: [] });
  });

  it('leaves recipeInstructions out of the payload when instructions is omitted', async () => {
    const handler = handlers.get('patch_recipe')!;
    await handler({ slug: 'chicken-shawarma', name: 'New Name' });

    expect(mockPatchRecipe.mock.calls[0][1]).not.toHaveProperty('recipeInstructions');
  });
});

describe('patch_recipe with notes', () => {
  it('maps notes to the notes payload, defaulting a missing title to an empty string', async () => {
    const handler = handlers.get('patch_recipe')!;
    await handler({
      slug: 'chicken-shawarma',
      notes: [{ title: 'Tip', text: 'Rest the meat.' }, { text: 'Serve with garlic sauce.' }],
    });

    expect(mockPatchRecipe).toHaveBeenCalledWith('chicken-shawarma', {
      notes: [
        { title: 'Tip', text: 'Rest the meat.' },
        { title: '', text: 'Serve with garlic sauce.' },
      ],
    });
    expect(mockGetRecipe).not.toHaveBeenCalled();
  });

  it('sends an empty notes list for [] so all notes are cleared', async () => {
    const handler = handlers.get('patch_recipe')!;
    await handler({ slug: 'chicken-shawarma', notes: [] });

    expect(mockPatchRecipe).toHaveBeenCalledWith('chicken-shawarma', { notes: [] });
  });

  it('leaves notes out of the payload when notes is omitted', async () => {
    const handler = handlers.get('patch_recipe')!;
    await handler({ slug: 'chicken-shawarma', name: 'New Name' });

    expect(mockPatchRecipe.mock.calls[0][1]).not.toHaveProperty('notes');
  });
});

describe('patch_recipe with taxonomy fields', () => {
  it('fetches the recipe and merges category/tag changes into a single patch call', async () => {
    const handler = handlers.get('patch_recipe')!;
    const response = await handler({
      slug: 'chicken-shawarma',
      name: 'New Name',
      categories: ['Dessert'],
    });

    expect(mockGetRecipe).toHaveBeenCalledWith('chicken-shawarma');
    expect(mockPatchRecipe).toHaveBeenCalledTimes(1);
    const [, patchData] = mockPatchRecipe.mock.calls[0];
    expect(patchData.name).toBe('New Name');
    expect(patchData).toHaveProperty('recipeCategory');

    const body = JSON.parse(response.content[0].text) as { taxonomyChanges?: { categories?: unknown } };
    expect(body.taxonomyChanges?.categories).toBeDefined();
  });

  it('returns a clear error and skips the patch call when a value is missing and createMissing is false', async () => {
    const handler = handlers.get('patch_recipe')!;
    const response = await handler({ slug: 'chicken-shawarma', tags: ['Nonexistent'] });

    expect(response.isError).toBe(true);
    expect(response.content[0].text).toMatch(/Nonexistent/);
    expect(mockPatchRecipe).not.toHaveBeenCalled();
  });
});

describe('update_recipe_taxonomy tool', () => {
  it('merges categories and tags by default and returns structured results', async () => {
    const handler = handlers.get('update_recipe_taxonomy')!;
    const response = await handler({
      slug: 'chicken-shawarma',
      categories: ['Dessert'],
      tags: ['Quick'],
    });

    expect(response.isError).toBeUndefined();
    const body = JSON.parse(response.content[0].text) as {
      id: string;
      slug: string;
      categories: { final: { name: string }[] };
    };
    expect(body.id).toBe('recipe-id-1');
    expect(body.slug).toBe('chicken-shawarma');
    expect(body.categories.final.map((c) => c.name).sort()).toEqual(['Dessert', 'Dinner']);
  });
});

describe('update_recipe_taxonomy_batch tool', () => {
  it('returns a per-recipe result and does not abort on a single failure', async () => {
    mockGetRecipe.mockImplementation((slug: string) =>
      slug === 'missing-recipe'
        ? Promise.reject(new Error('Mealie API error 404: Not Found'))
        : Promise.resolve(baseRecipe()),
    );

    const handler = handlers.get('update_recipe_taxonomy_batch')!;
    const response = await handler({
      updates: [
        { slug: 'chicken-shawarma', categories: ['Dessert'] },
        { slug: 'missing-recipe', categories: ['Dessert'] },
      ],
    });

    expect(response.isError).toBeUndefined();
    const body = JSON.parse(response.content[0].text) as { slug: string; success: boolean; error?: string }[];
    const ok = body.find((r) => r.slug === 'chicken-shawarma');
    const failed = body.find((r) => r.slug === 'missing-recipe');

    expect(ok?.success).toBe(true);
    expect(failed?.success).toBe(false);
    expect(failed?.error).toMatch(/Not Found/);
  });
});

describe('patch_recipe taxonomy no-op handling', () => {
  it('skips the patch for a taxonomy-only no-op and returns the current recipe with taxonomyChanges', async () => {
    const handler = handlers.get('patch_recipe')!;
    const response = await handler({ slug: 'chicken-shawarma', categories: ['Dinner'] });

    expect(mockGetRecipe).toHaveBeenCalledTimes(1);
    expect(mockPatchRecipe).not.toHaveBeenCalled();
    const body = JSON.parse(response.content[0].text) as Record<string, unknown>;
    expect(body.id).toBe('recipe-id-1');
    expect(body).toHaveProperty('taxonomyChanges');
  });

  it('patches only the scalar field when taxonomy is a no-op', async () => {
    const handler = handlers.get('patch_recipe')!;
    const response = await handler({ slug: 'chicken-shawarma', name: 'New Name', categories: ['Dinner'] });

    expect(mockPatchRecipe).toHaveBeenCalledTimes(1);
    expect(mockPatchRecipe).toHaveBeenCalledWith('chicken-shawarma', { name: 'New Name' });
    const body = JSON.parse(response.content[0].text) as Record<string, unknown>;
    expect(body).toHaveProperty('taxonomyChanges');
  });

  it('combines only the changed taxonomy collection with scalar fields', async () => {
    const handler = handlers.get('patch_recipe')!;
    await handler({ slug: 'chicken-shawarma', name: 'New Name', categories: ['Dessert'], tags: ['Quick'] });

    expect(mockPatchRecipe).toHaveBeenCalledTimes(1);
    const [, patchData] = mockPatchRecipe.mock.calls[0];
    expect(Object.keys(patchData).sort()).toEqual(['name', 'recipeCategory']);
  });
});
