import type { Core } from '@strapi/strapi';

const ARTICLE = 'api::article.article';

/** ASCII slug; Tamil-only titles produce an empty string, so callers fall back to `news-<id>`. */
const slugify = (text: string) =>
  (text || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[æ]/g, 'ae')
    .replace(/[ø]/g, 'o')
    .replace(/[å]/g, 'a')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

/** Content the public website is allowed to read. */
const PUBLIC_READ = [
  'api::article.article',
  'api::category.category',
  'api::tag.tag',
  'api::author.author',
  'api::event.event',
  'api::listing.listing',
  'api::page.page',
  'api::ad.ad',
];
const PUBLIC_SINGLE = ['api::global.global', 'api::about.about'];

async function grantPublicPermissions(strapi: Core.Strapi) {
  const publicRole = await strapi
    .query('plugin::users-permissions.role')
    .findOne({ where: { type: 'public' } });
  if (!publicRole) return;

  const wanted = [
    ...PUBLIC_READ.flatMap((uid) => [`${uid}.find`, `${uid}.findOne`]),
    ...PUBLIC_SINGLE.map((uid) => `${uid}.find`),
    'api::contact-message.contact-message.create',
    'api::article.article.incrementView',
  ];

  for (const action of wanted) {
    const exists = await strapi
      .query('plugin::users-permissions.permission')
      .findOne({ where: { action, role: publicRole.id } });
    if (!exists) {
      await strapi
        .query('plugin::users-permissions.permission')
        .create({ data: { action, role: publicRole.id } });
    }
  }
}

export default {
  register({ strapi }: { strapi: Core.Strapi }) {
    // Give every new article a stable, short numeric id used in website URLs (/news/1234).
    // Old WordPress posts keep their original WP id so existing links keep working.
    strapi.documents.use(async (ctx, next) => {
      if (ctx.uid === ARTICLE && ctx.action === 'create') {
        const data = (ctx.params as any).data ?? {};
        if (!data.newsId) {
          const row = await strapi.db.connection('articles').max('news_id as max').first();
          data.newsId = Math.max(Number(row?.max ?? 0), 2000) + 1;
        }
        if (!data.publishedDate) data.publishedDate = new Date().toISOString();
        if (!data.slug) {
          // newsId suffix keeps slugs unique (Tamil titles often slugify to just numbers like "2026").
          const base = slugify(data.title);
          data.slug = /[a-z]{3}/.test(base) ? `${base.slice(0, 70)}-${data.newsId}` : `news-${data.newsId}`;
        }
        (ctx.params as any).data = data;
      }
      return next();
    });
  },

  async bootstrap({ strapi }: { strapi: Core.Strapi }) {
    await grantPublicPermissions(strapi);
  },
};
