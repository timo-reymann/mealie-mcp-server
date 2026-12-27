import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import * as api from '../api/shopping-lists.js';
import { registerTool } from './tool-registration.js';

// Mirrors Mealie's ShoppingListItemCreate (v3.20.1 /openapi.json). Strict, so a misspelled field is
// rejected instead of silently dropped. unit/food/referencedRecipe are full entity objects and stay open.
const shoppingListItemCreateSchema = z.object({
  shoppingListId: z.string(),
  id: z.string().nullable().optional(),
  note: z.string().nullable().optional(),
  display: z.string().optional(),
  quantity: z.number().optional(),
  checked: z.boolean().optional(),
  position: z.number().int().optional(),
  unitId: z.string().nullable().optional(),
  foodId: z.string().nullable().optional(),
  labelId: z.string().nullable().optional(),
  unit: z.record(z.string(), z.unknown()).nullable().optional(),
  food: z.record(z.string(), z.unknown()).nullable().optional(),
  referencedRecipe: z.record(z.string(), z.unknown()).nullable().optional(),
  extras: z.record(z.string(), z.unknown()).nullable().optional(),
  recipeReferences: z
    .array(
      z.object({
        recipeId: z.string(),
        recipeQuantity: z.number().optional(),
        recipeScale: z.number().nullable().optional(),
        recipeNote: z.string().nullable().optional(),
      }),
    )
    .optional(),
});

export function registerShoppingListTools(server: McpServer): void {
  // @endpoints GET /api/households/shopping/lists
  registerTool(
    server,
    'get_shopping_lists',
    'Lists the household\'s shopping lists with pagination.',
    { page: z.number().optional(), perPage: z.number().optional() },
    (params) => api.getShoppingLists(params),
  );

  // @endpoints POST /api/households/shopping/lists
  registerTool(
    server,
    'create_shopping_list',
    'Creates a new shopping list.',
    { name: z.string() },
    (params) => api.createShoppingList(params.name),
  );

  // @endpoints GET /api/households/shopping/lists/{id}
  registerTool(
    server,
    'get_shopping_list',
    'Retrieves a shopping list by its UUID.',
    { listId: z.string().uuid() },
    (params) => api.getShoppingList(params.listId),
  );

  // @endpoints PUT /api/households/shopping/lists/{id}
  registerTool(
    server,
    'update_shopping_list',
    'Updates a shopping list\'s name.',
    { listId: z.string().uuid(), name: z.string().optional() },
    (params) => {
      const data: Record<string, unknown> = {};
      if (params.name !== undefined) data.name = params.name;
      return api.updateShoppingList(params.listId, data);
    },
  );

  // @endpoints DELETE /api/households/shopping/lists/{id}
  registerTool(
    server,
    'delete_shopping_list',
    'Deletes a shopping list.',
    { listId: z.string().uuid() },
    (params) => api.deleteShoppingList(params.listId),
  );

  // @endpoints POST /api/households/shopping/lists/{id}/recipe/{recipeId}
  registerTool(
    server,
    'add_recipe_to_shopping_list',
    'Adds a recipe\'s ingredients to a shopping list.',
    { listId: z.string().uuid(), recipeId: z.string().uuid(), recipeIncrementQuantity: z.number().optional() },
    (params) => api.addRecipeToShoppingList(params.listId, params.recipeId, params.recipeIncrementQuantity),
  );

  // @endpoints POST /api/households/shopping/lists/{id}/recipe/{recipeId}/delete
  registerTool(
    server,
    'remove_recipe_from_shopping_list',
    'Removes a recipe\'s ingredients from a shopping list.',
    { listId: z.string().uuid(), recipeId: z.string().uuid() },
    (params) => api.removeRecipeFromShoppingList(params.listId, params.recipeId),
  );

  // @endpoints GET /api/households/shopping/items
  registerTool(
    server,
    'get_shopping_list_items',
    'Lists all shopping list items across lists with pagination.',
    { page: z.number().optional(), perPage: z.number().optional(), search: z.string().optional() },
    (params) => api.getShoppingListItems(params),
  );

  // @endpoints POST /api/households/shopping/items
  registerTool(
    server,
    'create_shopping_list_item',
    'Creates a single shopping list item.',
    {
      shoppingListId: z.string().uuid(),
      note: z.string(),
      quantity: z.number().optional(),
      unitId: z.string().optional(),
      foodId: z.string().optional(),
      labelId: z.string().optional(),
    },
    (params) => api.createShoppingListItem(params),
  );

  // @endpoints POST /api/households/shopping/items/create-bulk
  registerTool(
    server,
    'create_shopping_list_items_bulk',
    'Creates multiple shopping list items at once.',
    { items: z.array(shoppingListItemCreateSchema).describe('Items to create; every item needs shoppingListId.') },
    (params) => api.createShoppingListItemsBulk(params.items),
  );

  // @endpoints PUT /api/households/shopping/items/{id}
  registerTool(
    server,
    'update_shopping_list_item',
    'Updates a shopping list item\'s note, quantity, or checked status.',
    { itemId: z.string().uuid(), note: z.string().optional(), quantity: z.number().optional(), checked: z.boolean().optional() },
    (params) => {
      const data: Record<string, unknown> = {};
      if (params.note !== undefined) data.note = params.note;
      if (params.quantity !== undefined) data.quantity = params.quantity;
      if (params.checked !== undefined) data.checked = params.checked;
      return api.updateShoppingListItem(params.itemId, data);
    },
  );

  // @endpoints DELETE /api/households/shopping/items/{id}
  registerTool(
    server,
    'delete_shopping_list_item',
    'Deletes a single shopping list item.',
    { itemId: z.string().uuid() },
    (params) => api.deleteShoppingListItem(params.itemId),
  );

  // @endpoints DELETE /api/households/shopping/items
  registerTool(
    server,
    'delete_shopping_list_items_bulk',
    'Deletes multiple shopping list items at once.',
    { itemIds: z.array(z.string()) },
    (params) => api.deleteShoppingListItemsBulk(params.itemIds),
  );
}
