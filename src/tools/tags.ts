import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import * as tagsApi from '../api/tags.js';
import { registerTool } from './tool-registration.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function registerTagTools(server: McpServer): void {
  // @endpoints GET /api/organizers/tags
  registerTool(
    server,
    'get_tags',
    'Lists and searches the household\'s recipe tags with pagination.',
    { page: z.number().optional(), perPage: z.number().optional() },
    (params) => tagsApi.getTags(params),
  );

  // @endpoints GET /api/organizers/tags/empty
  registerTool(
    server,
    'get_empty_tags',
    'Returns tags that have no recipes assigned.',
    {},
    () => tagsApi.getEmptyTags(),
  );

  // @endpoints POST /api/organizers/tags
  registerTool(
    server,
    'create_tag',
    'Creates a new recipe tag.',
    { name: z.string() },
    (params) => tagsApi.createTag(params.name),
  );

  // @endpoints GET /api/organizers/tags/{id}, GET /api/organizers/tags/slug/{slug}
  registerTool(
    server,
    'get_tag',
    'Retrieves a single tag by its UUID or URL slug.',
    {
      tagIdOrSlug: z.string().describe('UUID or URL slug of the tag to retrieve.'),
    },
    (params) =>
      UUID_RE.test(params.tagIdOrSlug)
        ? tagsApi.getTag(params.tagIdOrSlug)
        : tagsApi.getTagBySlug(params.tagIdOrSlug),
  );

  // @endpoints PUT /api/organizers/tags/{id}
  registerTool(
    server,
    'update_tag',
    'Updates a tag\'s name.',
    { tagId: z.string().uuid(), name: z.string().optional() },
    (params) => {
      const data: Record<string, unknown> = {};
      if (params.name !== undefined) data.name = params.name;
      return tagsApi.updateTag(params.tagId, data);
    },
  );

  // @endpoints DELETE /api/organizers/tags/{id}
  registerTool(
    server,
    'delete_tag',
    'Deletes a tag. Mealie may refuse if recipes still reference it.',
    { tagId: z.string().uuid() },
    (params) => tagsApi.deleteTag(params.tagId),
  );
}
