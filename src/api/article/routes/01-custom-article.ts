/**
 * Extra public routes for articles.
 * POST /api/articles/view/:newsId  -> increments the view counter and returns the new count.
 */
export default {
  routes: [
    {
      method: 'POST',
      path: '/articles/view/:newsId',
      handler: 'api::article.article.incrementView',
      config: { auth: false, policies: [] },
    },
  ],
};
