import type { Core } from '@strapi/strapi';
import { NEWS_CATEGORIES } from './news-sources';
import { searchNews } from './news-search';
import { createAiDraft } from './ai-draft';

/** Reporters and editors can use the news-search tool; nobody else. */
const ALLOWED_ROLES = ['strapi-super-admin', 'strapi-editor', 'strapi-author'];

/** Policy handlers get (policyContext, config, { strapi }) and return true/false - no `next`. */
async function requireNewsroomRole(policyCtx: any) {
  const roles: string[] = (policyCtx.state.user?.roles || []).map((r: any) => r.code);
  return roles.some((c) => ALLOWED_ROLES.includes(c));
}

async function handleSearchNews(ctx: any) {
  const { category, query } = (ctx.request.body || {}) as { category?: string; query?: string };
  if (!category) return ctx.badRequest('"category" is required');
  try {
    const items = await searchNews(strapi, category, query);
    ctx.body = { data: items };
  } catch (err: any) {
    ctx.badRequest(err?.message || 'Search failed');
  }
}

async function handleCreateDrafts(ctx: any) {
  const { items } = (ctx.request.body || {}) as {
    items?: { link: string; title: string; source: string; categoryId: string }[];
  };
  if (!Array.isArray(items) || !items.length) return ctx.badRequest('"items" must be a non-empty array');
  if (items.length > 10) return ctx.badRequest('At most 10 stories per request');

  const results: any[] = [];
  for (const item of items) {
    try {
      const draft = await createAiDraft(strapi, {
        link: item.link,
        title: item.title,
        source: item.source,
        categoryId: item.categoryId,
      });
      results.push({ link: item.link, ok: true, ...draft });
    } catch (err: any) {
      strapi.log.warn(`Newsroom news-search: draft creation failed for ${item.link}: ${err?.message || err}`);
      results.push({ link: item.link, ok: false, error: err?.message || 'Failed to create draft' });
    }
  }
  ctx.body = { data: results };
}

async function handleCategories(ctx: any) {
  ctx.body = { data: NEWS_CATEGORIES.map(({ id, label }) => ({ id, label })) };
}

const ROLE_POLICY_UID = 'global::newsroom-require-role';

export function registerNewsSearchTool(strapi: Core.Strapi) {
  // Route policies are resolved by name, not by function reference, so register it first.
  (strapi.get('policies') as any).set(ROLE_POLICY_UID, requireNewsroomRole);

  strapi.server.routes({
    type: 'admin',
    prefix: '/newsroom-tools',
    routes: [
      {
        method: 'GET',
        path: '/categories',
        handler: handleCategories,
        config: { policies: ['admin::isAuthenticatedAdmin', ROLE_POLICY_UID] },
      },
      {
        method: 'POST',
        path: '/search-news',
        handler: handleSearchNews,
        config: { policies: ['admin::isAuthenticatedAdmin', ROLE_POLICY_UID] },
      },
      {
        method: 'POST',
        path: '/create-drafts',
        handler: handleCreateDrafts,
        config: { policies: ['admin::isAuthenticatedAdmin', ROLE_POLICY_UID] },
      },
    ],
  } as any);
}
