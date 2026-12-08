/**
 * Public submission forms on the website (funeral notices, events, directory listings).
 *
 *  - Anyone can submit; nothing is published automatically. Each submission is saved as a
 *    DRAFT that an editor checks and publishes in the admin.
 *  - Only the listed fields are accepted. Long text is treated as plain text (no HTML from the public).
 *  - One optional photo (JPEG/PNG/WebP/GIF, max 8 MB) is stored with the normal upload provider (Neon).
 *  - Spam protection: hidden "_hp" honeypot field and max 5 submissions per IP per 10 minutes.
 *  - The newsroom gets an e-mail when SMTP is configured.
 *
 * Accepts JSON ({ data: {...} } or the fields directly) or multipart/form-data
 * (fields as form fields, or one "data" field with JSON; the photo as a file field).
 */
import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import { emailLayout, escapeHtml } from '../utils/email-layout';

type FieldKind = 'string' | 'text' | 'richtext' | 'date' | 'datetime' | 'email' | 'url' | 'enum' | 'contacts';

export interface SubmitConfig {
  uid: string;
  label: string; // "funeral notice"
  titleField: string; // used for the slug and the e-mail subject
  fields: Record<string, { kind: FieldKind; required?: boolean; max?: number; values?: string[] }>;
  mediaField?: string; // e.g. "photo"
}

const SUBMITTER = {
  submitterName: { kind: 'string' as const, required: true, max: 120 },
  submitterEmail: { kind: 'email' as const, required: true, max: 200 },
  submitterPhone: { kind: 'string' as const, max: 40 },
};

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_IMAGE = 8 * 1024 * 1024;

// ---- rate limit ---------------------------------------------------------------------------
const hits = new Map<string, number[]>();
function rateLimited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > 5;
}

// ---- helpers ------------------------------------------------------------------------------
const slugify = (text: string) =>
  (text || '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/æ/g, 'ae')
    .replace(/ø/g, 'o')
    .replace(/å/g, 'a')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

/** Plain text from the public → safe paragraphs. */
const textToHtml = (s: string) =>
  s
    .replace(/\r\n?/g, '\n') // browsers send form text with Windows line endings
    .split(/\n\s*\n/)
    .map((p) => `<p>${escapeHtml(p.trim()).replace(/\n/g, '<br>')}</p>`)
    .filter((p) => p !== '<p></p>')
    .join('');

function readBody(ctx: any): Record<string, any> {
  let body: any = ctx.request.body || {};
  if (typeof body.data === 'string') {
    try {
      body = { ...body, ...JSON.parse(body.data) };
    } catch {
      throw new errors.ValidationError('"data" must be valid JSON');
    }
  } else if (body.data && typeof body.data === 'object') {
    body = { ...body, ...body.data };
  }
  return body;
}

function clean(cfg: SubmitConfig['fields'], body: Record<string, any>) {
  const out: Record<string, any> = {};
  const problems: string[] = [];
  for (const [name, f] of Object.entries(cfg)) {
    let v = body[name];
    if (typeof v === 'string') v = v.trim();
    if (v === undefined || v === null || v === '') {
      if (f.required) problems.push(`${name} is required`);
      continue;
    }
    switch (f.kind) {
      case 'contacts': {
        let list = v;
        if (typeof list === 'string') {
          try {
            list = JSON.parse(list);
          } catch {
            problems.push(`${name} must be a JSON list`);
            continue;
          }
        }
        if (!Array.isArray(list)) {
          problems.push(`${name} must be a list`);
          continue;
        }
        out[name] = list
          .slice(0, 10)
          .map((c: any) => ({
            name: String(c?.name || '').trim().slice(0, 120),
            relation: String(c?.relation || '').trim().slice(0, 80) || undefined,
            phone: String(c?.phone || '').trim().slice(0, 40) || undefined,
            country: String(c?.country || '').trim().slice(0, 60) || undefined,
          }))
          .filter((c: any) => c.name);
        continue;
      }
      case 'email':
        if (typeof v !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) problems.push(`${name} must be an e-mail address`);
        break;
      case 'url':
        if (typeof v !== 'string' || !/^https?:\/\/\S+$/i.test(v)) problems.push(`${name} must start with http:// or https://`);
        break;
      case 'date':
        if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v))) problems.push(`${name} must be a date (YYYY-MM-DD)`);
        break;
      case 'datetime':
        if (typeof v !== 'string' || isNaN(Date.parse(v))) problems.push(`${name} must be a date and time`);
        else v = new Date(v).toISOString();
        break;
      case 'enum':
        if (!f.values?.includes(v)) problems.push(`${name} must be one of: ${f.values?.join(', ')}`);
        break;
      default:
        if (typeof v !== 'string') v = String(v);
    }
    if (typeof v === 'string') {
      const max = f.max ?? (f.kind === 'richtext' || f.kind === 'text' ? 6000 : 250);
      if (v.length > max) problems.push(`${name} is too long (max ${max} characters)`);
      if (f.kind === 'richtext') v = textToHtml(v);
    }
    out[name] = v;
  }
  return { data: out, problems };
}

async function notifyNewsroom(strapi: Core.Strapi, cfg: SubmitConfig, doc: any, data: Record<string, any>) {
  if (!process.env.SMTP_USER) return;
  const to = process.env.CONTACT_NOTIFY_EMAIL || process.env.SMTP_USER;
  const base = (process.env.PUBLIC_URL || 'https://newsroom-94y7.onrender.com').replace(/\/$/, '');
  const adminUrl = `${base}/admin/content-manager/collection-types/${cfg.uid}/${doc.documentId}`;
  const rows = Object.entries(data)
    .filter(([k, v]) => typeof v === 'string' && k !== cfg.mediaField)
    .map(([k, v]) => `<tr><td style="color:#6b6b70;padding:2px 12px 2px 0;vertical-align:top">${escapeHtml(k)}</td><td>${String(v).replace(/<[^>]+>/g, ' ').slice(0, 600)}</td></tr>`)
    .join('');
  try {
    await strapi.plugin('email').service('email').send({
      to,
      replyTo: data.submitterEmail,
      subject: `New ${cfg.label} to review: ${String(data[cfg.titleField] || '').slice(0, 80)}`,
      html: emailLayout({
        title: `New ${cfg.label} from the website`,
        preheader: `Waiting for review: ${data[cfg.titleField] || ''}`,
        body: `<p>Someone submitted a ${escapeHtml(cfg.label)}. It is saved as a <strong>draft</strong> – check it and press Publish.</p>
          <table style="font-size:14px;margin:12px 0">${rows}</table>
          <p><a href="${adminUrl}">Open it in the newsroom</a></p>`,
      }),
    });
  } catch (e) {
    strapi.log.warn(`Submission e-mail failed: ${(e as Error).message}`);
  }
}

export function submitHandler(cfg: SubmitConfig) {
  return async (ctx: any) => {
    const strapi: Core.Strapi = (global as any).strapi;
    const body = readBody(ctx);

    // Bots fill every field; people never see this one. Pretend it worked.
    if (body._hp) {
      ctx.status = 201;
      ctx.body = { ok: true };
      return;
    }
    const ip = String(ctx.request.headers['x-forwarded-for'] || ctx.request.ip || '').split(',')[0].trim();
    if (rateLimited(ip)) {
      ctx.status = 429;
      ctx.body = { error: { status: 429, name: 'TooManyRequests', message: 'Too many submissions. Please try again in 10 minutes.' } };
      return;
    }

    const { data, problems } = clean({ ...cfg.fields, ...SUBMITTER }, body);
    if (problems.length) throw new errors.ValidationError(problems.join('; '), { errors: problems });

    // Optional photo
    const files = ctx.request.files || {};
    const file: any = (cfg.mediaField && (files[cfg.mediaField] || files.files || files.photo || files.image)) || null;
    const one = Array.isArray(file) ? file[0] : file;
    if (one && cfg.mediaField) {
      const mime = one.mimetype || one.type;
      if (!IMAGE_TYPES.includes(mime)) throw new errors.ValidationError('The photo must be a JPEG, PNG, WebP or GIF image.');
      if (one.size > MAX_IMAGE) throw new errors.ValidationError('The photo is too large (max 8 MB).');
      const [uploaded] = await strapi.plugin('upload').service('upload').upload({
        data: { fileInfo: { name: one.originalFilename || one.name || 'photo', alternativeText: String(data[cfg.titleField] || '') } },
        files: one,
      });
      data[cfg.mediaField] = uploaded.id;
    }

    const base = slugify(String(data[cfg.titleField] || ''));
    data.slug = `${base || cfg.uid.split('.').pop()}-${Math.random().toString(36).slice(2, 7)}`;

    const doc: any = await strapi.documents(cfg.uid as any).create({ data, status: 'draft' } as any);
    await notifyNewsroom(strapi, cfg, doc, data);

    ctx.status = 201;
    ctx.body = { ok: true, message: 'Thank you! Your submission will be published after a short check by our editors.' };
  };
}

// ---- the three public forms -------------------------------------------------------------
export const obituarySubmit = submitHandler({
  uid: 'api::obituary.obituary',
  label: 'funeral notice',
  titleField: 'fullName',
  mediaField: 'photo',
  fields: {
    fullName: { kind: 'string', required: true, max: 200 },
    nameTamil: { kind: 'string', max: 200 },
    noticeType: { kind: 'enum', values: ['death_notice', 'remembrance', 'anniversary', 'thanks'] },
    birthDate: { kind: 'date' },
    deathDate: { kind: 'date' },
    birthPlace: { kind: 'string' },
    residence: { kind: 'string' },
    message: { kind: 'richtext', required: true },
    funeralDate: { kind: 'datetime' },
    funeralVenue: { kind: 'string' },
    funeralAddress: { kind: 'string' },
    livestreamUrl: { kind: 'url' },
    familyContacts: { kind: 'contacts' },
  },
});

export const eventSubmit = submitHandler({
  uid: 'api::event.event',
  label: 'event',
  titleField: 'title',
  mediaField: 'cover',
  fields: {
    title: { kind: 'string', required: true, max: 200 },
    description: { kind: 'richtext', required: true },
    startDate: { kind: 'datetime', required: true },
    endDate: { kind: 'datetime' },
    venue: { kind: 'string' },
    address: { kind: 'string' },
    city: { kind: 'string' },
    organizer: { kind: 'string' },
    ticketUrl: { kind: 'url' },
    price: { kind: 'string', max: 100 },
  },
});

export const listingSubmit = submitHandler({
  uid: 'api::listing.listing',
  label: 'directory listing',
  titleField: 'name',
  mediaField: 'image',
  fields: {
    name: { kind: 'string', required: true, max: 200 },
    listingType: { kind: 'enum', values: ['business', 'person'] },
    description: { kind: 'richtext', required: true, max: 4000 },
    category: { kind: 'string', required: true },
    location: { kind: 'string', required: true },
    address: { kind: 'string' },
    phone: { kind: 'string', max: 40 },
    email: { kind: 'email' },
    website: { kind: 'url' },
  },
});
