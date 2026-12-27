import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import * as categoriesApi from '../api/categories.js';
import { registerTool } from './tool-registration.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function registerCategoryTools(server: McpServer): void {
  // @endpoints GET /api/organizers/categories
  registerTool(
    server,
    'get_categories',
    'Lists and searches the household\'s recipe categories with pagination.',
    { page: z.number().optional(), perPage: z.number().optional() },
    (params) => categoriesApi.getCategories(params),
  );

  // @endpoints GET /api/organizers/categories/empty
  registerTool(
    server,
    'get_empty_categories',
    'Returns categories that have no recipes assigned.',
    {},
    () => categoriesApi.getEmptyCategories(),
  );

  // @endpoints POST /api/organizers/categories
  registerTool(
    server,
    'create_category',
    'Creates a new recipe category.',
    { name: z.string() },
    (params) => categoriesApi.createCategory(params.name),
  );

  // @endpoints GET /api/organizers/categories/{id}, GET /api/organizers/categories/slug/{slug}
  registerTool(
    server,
    'get_category',
    'Retrieves a single category by its UUID or URL slug.',
    {
      categoryIdOrSlug: z.string().describe('UUID or URL slug of the category to retrieve.'),
    },
    (params) =>
      UUID_RE.test(params.categoryIdOrSlug)
        ? categoriesApi.getCategory(params.categoryIdOrSlug)
        : categoriesApi.getCategoryBySlug(params.categoryIdOrSlug),
  );

  // @endpoints PUT /api/organizers/categories/{id}
  registerTool(
    server,
    'update_category',
    'Updates a category\'s name.',
    { categoryId: z.string().uuid(), name: z.string().optional() },
    (params) => {
      const data: Record<string, unknown> = {};
      if (params.name !== undefined) data.name = params.name;
      return categoriesApi.updateCategory(params.categoryId, data);
    },
  );

  // @endpoints DELETE /api/organizers/categories/{id}
  registerTool(
    server,
    'delete_category',
    'Deletes a category. Mealie may refuse if recipes still reference it.',
    { categoryId: z.string().uuid() },
    (params) => categoriesApi.deleteCategory(params.categoryId),
  );
}
