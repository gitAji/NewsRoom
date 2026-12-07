import type { Core } from '@strapi/strapi';

const allowedMediaTypes = [
  'image/*',
  'video/*',
  'audio/*',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.*',
  'text/plain',
  'text/csv',
];

const deniedTypes = [
  'image/svg+xml',
  'application/vnd.microsoft.portable-executable',
  'application/x-msdownload',
  'application/x-msdos-program',
  'application/x-executable',
  'application/x-dosexec',
  'application/x-sh',
  'text/x-shellscript',
  'application/x-mach-binary',
];

const config = ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Plugin => ({
  // Outgoing mail through Gmail SMTP. Set SMTP_USER and SMTP_PASS (a Google *app password*) on Render.
  email: {
    config: {
      provider: 'nodemailer',
      providerOptions: {
        host: env('SMTP_HOST', 'smtp.gmail.com'),
        port: env.int('SMTP_PORT', 465),
        secure: env.int('SMTP_PORT', 465) === 465,
        auth: { user: env('SMTP_USER'), pass: env('SMTP_PASS') },
      },
      settings: {
        defaultFrom: env('EMAIL_FROM', `Norge Tamil <${env('SMTP_USER', 'contact@norgetamil.com')}>`),
        defaultReplyTo: env('EMAIL_REPLY_TO', env('SMTP_USER', 'contact@norgetamil.com')),
      },
    },
  },
  'users-permissions': {
    config: {
      jwtManagement: 'refresh',
      sessions: {
        httpOnly: true,
      },
    },
  },
  upload: {
    config: {
      // Render's free plan has no persistent disk, so uploads are stored in the database (Neon).
      // UPLOAD_PROVIDER=cloudinary (+ CLOUDINARY_NAME / _KEY / _SECRET) switches to Cloudinary,
      // UPLOAD_PROVIDER=local keeps files in public/uploads (local development only).
      ...(env('UPLOAD_PROVIDER', 'neon') === 'cloudinary'
        ? {
            provider: 'cloudinary',
            providerOptions: {
              cloud_name: env('CLOUDINARY_NAME'),
              api_key: env('CLOUDINARY_KEY'),
              api_secret: env('CLOUDINARY_SECRET'),
            },
            actionOptions: { upload: { folder: env('CLOUDINARY_FOLDER', 'norgetamil') }, uploadStream: { folder: env('CLOUDINARY_FOLDER', 'norgetamil') }, delete: {} },
          }
        : env('UPLOAD_PROVIDER', 'neon') === 'neon'
          ? { provider: 'strapi-provider-upload-neon' }
          : {}),
      sizeLimit: 20 * 1024 * 1024,
      security: {
        allowedTypes: allowedMediaTypes,
        deniedTypes,
      },
    },
  },
});

export default config;
