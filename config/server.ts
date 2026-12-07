import type { Core } from '@strapi/strapi';

const config = ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Server => ({
  host: env('HOST', '0.0.0.0'),
  port: env.int('PORT', 1337),
  // Public address, used in e-mail links (password reset). Defaults to the Render URL in production.
  url: env('PUBLIC_URL', env('NODE_ENV') === 'production' ? 'https://newsroom-94y7.onrender.com' : ''),
  app: {
    keys: env.array('APP_KEYS')!,
  },
  webhooks: {
    populateRelations: env.bool('WEBHOOKS_POPULATE_RELATIONS', false),
  },
});

export default config;
