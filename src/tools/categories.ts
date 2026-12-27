import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import * as categoriesApi from '../api/categories.js';
import { registerTool } from './tool-registration.js';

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

  // @endpoints GET /api/organizers/categories/{id}
  registerTool(
    server,
    'get_category',
    'Retrieves a single category by its UUID.',
    { categoryId: z.string().uuid() },
    (params) => categoriesApi.getCategory(params.categoryId),
  );

  // @endpoints GET /api/organizers/categories/slug/{slug}
  registerTool(
    server,
    'get_category_by_slug',
    'Retrieves a single category by its URL slug.',
    { categorySlug: z.string() },
    (params) => categoriesApi.getCategoryBySlug(params.categorySlug),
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
