import { factories } from '@strapi/strapi';

export default factories.createCoreController('api::article.article', ({ strapi }) => ({
  async incrementView(ctx) {
    const newsId = Number(ctx.params.newsId);
    if (!Number.isInteger(newsId) || newsId < 1) return ctx.badRequest('Invalid newsId');

    // Update every row (draft + published) of this article in one statement, without touching updatedAt.
    const knex = strapi.db.connection;
    const updated = await knex('articles').where({ news_id: newsId }).increment('views', 1);
    if (!updated) return ctx.notFound();

    const row = await knex('articles')
      .where({ news_id: newsId })
      .whereNotNull('published_at')
      .first('views');
    ctx.body = { newsId, views: row?.views ?? 0 };
  },
}));
