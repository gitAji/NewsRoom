import type { Core } from '@strapi/strapi';
import { registerNewsroomPipeline } from './newsroom/pipeline';
import { setupNewsroomAdmin } from './newsroom/admin-setup';
import { registerNewsSearchTool } from './newsroom/tools-routes';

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
  'api::obituary.obituary',
  'api::radio-program.radio-program',
];
const PUBLIC_SINGLE = ['api::global.global', 'api::about.about', 'api::radio-schedule.radio-schedule'];

async function grantPublicPermissions(strapi: Core.Strapi) {
  const publicRole = await strapi
    .query('plugin::users-permissions.role')
    .findOne({ where: { type: 'public' } });
  if (!publicRole) return;

  const wanted = [
    ...PUBLIC_READ.flatMap((uid) => [`${uid}.find`, `${uid}.findOne`]),
    ...PUBLIC_SINGLE.map((uid) => `${uid}.find`),
    'api::contact-message.contact-message.create',
    'api::claim-request.claim-request.create',
    'api::article.article.incrementView',
    // public forms: saved as drafts for an editor (see src/newsroom/submissions.ts)
    'api::obituary.obituary.submit',
    'api::event.event.submit',
    'api::listing.listing.submit',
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
    registerNewsroomPipeline(strapi);
    registerNewsSearchTool(strapi);
  },

  async bootstrap({ strapi }: { strapi: Core.Strapi }) {
    await grantPublicPermissions(strapi);
    await setupNewsroomAdmin(strapi);
  },
};
