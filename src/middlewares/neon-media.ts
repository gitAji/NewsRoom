/**
 * Serves files stored by strapi-provider-upload-neon: GET /media/<hash><ext>.
 * Files never change once uploaded (a new upload gets a new hash), so browsers and the
 * website's image optimiser may cache them for a year — this keeps Neon traffic low.
 */
import type { Core } from '@strapi/strapi';

const PREFIX = '/media/';
const SAFE_KEY = /^[A-Za-z0-9._-]{1,255}$/;

export default (_config: unknown, { strapi }: { strapi: Core.Strapi }) => {
  return async (ctx: any, next: () => Promise<void>) => {
    if (!ctx.path.startsWith(PREFIX) || !['GET', 'HEAD'].includes(ctx.method)) return next();
    const key = decodeURIComponent(ctx.path.slice(PREFIX.length));
    if (!SAFE_KEY.test(key)) return next();

    const row = await strapi.db.connection('media_blobs').where({ key }).first(['mime', 'size', 'data']).catch(() => null);
    if (!row) return next();

    ctx.set('Cache-Control', 'public, max-age=31536000, immutable');
    ctx.set('X-Content-Type-Options', 'nosniff');
    ctx.set('Cross-Origin-Resource-Policy', 'cross-origin');
    ctx.type = row.mime || 'application/octet-stream';
    ctx.length = row.size;
    ctx.body = ctx.method === 'HEAD' ? null : row.data;
  };
};
