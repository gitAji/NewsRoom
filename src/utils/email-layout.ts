/**
 * Branded HTML wrapper (header with logo + footer with contacts) for every e-mail Strapi sends.
 * Contact details come from env so they can be changed on Render without a deploy.
 */
const env = (k: string, d = '') => process.env[k] || d;

export const brand = {
  name: 'Norge Tamil',
  site: () => env('SITE_URL', 'https://norgetamil.com'),
  logo: () => `${env('PUBLIC_URL', 'https://newsroom-94y7.onrender.com').replace(/\/$/, '')}/email/logo.png`,
  email: () => env('CONTACT_EMAIL', 'contact@norgetamil.com'),
  phone: () => env('CONTACT_PHONE'),
  address: () => env('CONTACT_ADDRESS', 'Norway'),
  facebook: () => env('SOCIAL_FACEBOOK'),
  youtube: () => env('SOCIAL_YOUTUBE'),
  instagram: () => env('SOCIAL_INSTAGRAM'),
};

export const escapeHtml = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const PURPLE = '#432240';

export function emailLayout({ title, body, preheader = '' }: { title: string; body: string; preheader?: string }): string {
  const socials = [
    ['Facebook', brand.facebook()],
    ['YouTube', brand.youtube()],
    ['Instagram', brand.instagram()],
  ]
    .filter(([, url]) => url)
    .map(([label, url]) => `<a href="${url}" style="color:#e3c6e0;text-decoration:none;margin:0 6px">${label}</a>`)
    .join('·');

  return `<!DOCTYPE html>
<html lang="ta"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#f5f5f7;font-family:Arial,'Noto Sans Tamil',sans-serif;color:#1d1d1f">
<span style="display:none;max-height:0;overflow:hidden">${escapeHtml(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f7;padding:24px 12px">
<tr><td align="center">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden">
    <!-- header -->
    <tr><td style="background:${PURPLE};padding:20px 28px" align="left">
      <a href="${brand.site()}" style="text-decoration:none"><img src="${brand.logo()}" alt="${brand.name}" width="150" style="display:block;height:auto;border:0;background:#fff;padding:6px;border-radius:6px"></a>
    </td></tr>
    <tr><td style="height:4px;background:linear-gradient(90deg,#61315D,#c58fbf)"></td></tr>
    <!-- body -->
    <tr><td style="padding:32px 28px;font-size:15px;line-height:1.6">
      <h1 style="margin:0 0 16px;font-size:22px;color:${PURPLE}">${escapeHtml(title)}</h1>
      ${body}
    </td></tr>
    <!-- footer -->
    <tr><td style="background:#2E172B;color:#e8e8ed;padding:24px 28px;font-size:13px;line-height:1.7" align="center">
      <strong style="color:#fff;font-size:14px">${brand.name}</strong><br>
      Tamil community news in Norway · நோர்வே தமிழ் செய்திகள்<br>
      <a href="mailto:${brand.email()}" style="color:#e3c6e0">${brand.email()}</a>
      ${brand.phone() ? ` · <a href="tel:${brand.phone().replace(/\s/g, '')}" style="color:#e3c6e0">${brand.phone()}</a>` : ''}
      <br>${escapeHtml(brand.address())} · <a href="${brand.site()}" style="color:#e3c6e0">${brand.site().replace(/^https?:\/\//, '')}</a>
      ${socials ? `<br>${socials}` : ''}
      <p style="margin:14px 0 0;color:#9d8f9c;font-size:11px">© ${new Date().getFullYear()} ${brand.name}. You received this e-mail because of an action on ${brand.site().replace(/^https?:\/\//, '')}.</p>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

export const button = (href: string, label: string) =>
  `<p style="margin:24px 0"><a href="${href}" style="background:${PURPLE};color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block">${label}</a></p>`;
