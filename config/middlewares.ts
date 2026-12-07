import type { Core } from '@strapi/strapi';

const config = ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Middlewares => [
  'strapi::logger',
  'strapi::errors',
  {
    name: 'strapi::security',
    config: {
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          'connect-src': ["'self'", 'https:'],
          // CKEditor (story editor) loads its code and styles from its CDN
          'script-src': ["'self'", "'unsafe-inline'", 'cdn.ckeditor.com'],
          'style-src': ["'self'", "'unsafe-inline'", 'cdn.ckeditor.com'],
          'img-src': ["'self'", 'data:', 'blob:', 'res.cloudinary.com', 'img.youtube.com', 'i.ytimg.com'],
          'media-src': ["'self'", 'data:', 'blob:', 'res.cloudinary.com'],
          upgradeInsecureRequests: null,
        },
      },
    },
  },
  {
    name: 'strapi::cors',
    config: {
      // Comma-separated list of website origins allowed to call the API from the browser.
      origin: env.array('CORS_ORIGINS', [
        'http://localhost:3000',
        'https://norgetamil.com',
        'https://www.norgetamil.com',
      ]),
    },
  },
  'strapi::poweredBy',
  'strapi::query',
  'strapi::body',
  'strapi::session',
  'strapi::favicon',
  // Images stored in the Neon database (see providers/strapi-provider-upload-neon)
  'global::neon-media',
  'strapi::public',
];

export default config;
