import type { Core } from '@strapi/strapi';
import { emailLayout, button } from '../src/utils/email-layout';

const config = ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Admin => ({
  auth: {
    secret: env('ADMIN_JWT_SECRET')!,
  },
  // Branded "reset your password" e-mail for newsroom staff (sent via the nodemailer/Gmail provider).
  forgotPassword: {
    from: env('EMAIL_FROM', `Norge Tamil <${env('SMTP_USER', 'contact@norgetamil.com')}>`),
    replyTo: env('EMAIL_REPLY_TO', env('SMTP_USER', 'contact@norgetamil.com')),
    emailTemplate: {
      subject: 'Norge Tamil Newsroom – reset your password',
      text: 'Hi <%= user.firstname %>, reset your Norge Tamil Newsroom password here: <%= url %> (link valid for a limited time).',
      html: emailLayout({
        title: 'Reset your newsroom password',
        preheader: 'Use the button inside to choose a new password.',
        body:
          '<p>Hi <%= user.firstname %>,</p><p>Someone asked to reset the password for your Norge Tamil Newsroom account. ' +
          'Click the button below to choose a new one.</p>' +
          button('<%= url %>', 'Choose a new password') +
          '<p style="color:#6b6b70;font-size:13px">If you did not ask for this, you can ignore this e-mail – your password stays the same.</p>',
      }),
    } as any, // Strapi's types say string, but the runtime expects { subject, text, html }

  },
  apiToken: {
    salt: env('API_TOKEN_SALT')!,
  },
  transfer: {
    token: {
      salt: env('TRANSFER_TOKEN_SALT')!,
    },
  },
  secrets: {
    encryptionKey: env('ENCRYPTION_KEY')!,
  },
  flags: {
    nps: env.bool('FLAG_NPS', true),
    promoteEE: env.bool('FLAG_PROMOTE_EE', true),
    docLinks: env.bool('FLAG_DOC_LINKS', true),
  },
});

export default config;
