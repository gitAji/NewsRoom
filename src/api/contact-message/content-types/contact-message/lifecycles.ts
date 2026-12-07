import { emailLayout, escapeHtml, brand } from '../../../../utils/email-layout';

/**
 * When someone uses the website contact form:
 *  1. the newsroom gets a notification (Reply goes straight to the sender), and
 *  2. the sender gets a branded confirmation.
 * Replies arrive in the Gmail inbox configured as SMTP_USER / CONTACT_NOTIFY_EMAIL.
 */
export default {
  async afterCreate(event: any) {
    const m = event.result;
    if (!m?.email || !process.env.SMTP_USER) return;
    const email = strapi.plugin('email').service('email');
    const notifyTo = process.env.CONTACT_NOTIFY_EMAIL || process.env.SMTP_USER;
    const adminUrl = `${(process.env.PUBLIC_URL || 'https://newsroom-94y7.onrender.com').replace(/\/$/, '')}/admin/content-manager/collection-types/api::contact-message.contact-message/${m.documentId}`;

    try {
      await email.send({
        to: notifyTo,
        replyTo: `${m.name} <${m.email}>`,
        subject: `New message: ${m.subject || 'Website contact form'}`,
        html: emailLayout({
          title: 'New message from the website',
          preheader: `${m.name}: ${String(m.message).slice(0, 80)}`,
          body: `<table style="font-size:14px;margin-bottom:16px">
              <tr><td style="color:#6b6b70;padding-right:12px">Name</td><td><strong>${escapeHtml(m.name)}</strong></td></tr>
              <tr><td style="color:#6b6b70;padding-right:12px">E-mail</td><td><a href="mailto:${escapeHtml(m.email)}">${escapeHtml(m.email)}</a></td></tr>
              ${m.phone ? `<tr><td style="color:#6b6b70;padding-right:12px">Phone</td><td>${escapeHtml(m.phone)}</td></tr>` : ''}
              ${m.subject ? `<tr><td style="color:#6b6b70;padding-right:12px">Subject</td><td>${escapeHtml(m.subject)}</td></tr>` : ''}
            </table>
            <div style="background:#f6ecf5;border-left:4px solid #61315D;padding:14px 16px;white-space:pre-wrap">${escapeHtml(m.message)}</div>
            <p style="color:#6b6b70;font-size:13px">Just press <em>Reply</em> to answer ${escapeHtml(m.name)}. <a href="${adminUrl}">Open in Strapi</a></p>`,
        }),
      });

      await email.send({
        to: m.email,
        subject: `${brand.name}: we received your message`,
        html: emailLayout({
          title: `Thank you, ${escapeHtml(m.name)}!`,
          preheader: 'We have received your message and will reply soon.',
          body: `<p>உங்கள் செய்தி எங்களுக்குக் கிடைத்தது. விரைவில் பதிலளிப்போம்.</p>
            <p>We have received your message and will get back to you as soon as possible.</p>
            <div style="background:#f5f5f7;padding:14px 16px;border-radius:8px;color:#444;white-space:pre-wrap;font-size:14px">${escapeHtml(m.message)}</div>`,
        }),
      });
    } catch (err) {
      strapi.log.error(`Contact e-mail failed: ${(err as Error).message}`);
    }
  },
};
