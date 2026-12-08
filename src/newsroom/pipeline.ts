/**
 * Newsroom rules for News Articles (runs inside Strapi for every create / save / publish,
 * whether it comes from the admin panel, the REST API or an AI agent):
 *
 *   create   → numeric newsId, slug, date; AI/agency content is forced to a draft "In review"
 *   save     → plagiarism check whenever title / content / source changes
 *   publish  → blocked if
 *                • origin is AI/agency and an editor hasn't set Review status = Approved
 *                • the plagiarism check failed (an editor can override by starting Review notes with "OVERRIDE:")
 *
 * Reporters (Strapi "Author" role) can never mark their own work Approved.
 */
import { createHash } from 'node:crypto';
import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import { checkArticle, invalidateCorpus, thresholds } from '../services/plagiarism';

const ARTICLE = 'api::article.article';
const EDITOR_ROLES = ['strapi-super-admin', 'strapi-editor'];
const MACHINE_ORIGINS = ['ai', 'agency'];

/** ASCII slug; Tamil-only titles produce an empty string, so callers fall back to `news-<id>`. */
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
    .slice(0, 80);

/** Admin user making the request, if any (API tokens and scripts have none). */
function currentAdmin(strapi: Core.Strapi): { id: number; roles: { code: string }[] } | null {
  const ctx: any = strapi.requestContext.get();
  const user = ctx?.state?.user;
  return user && Array.isArray(user.roles) ? user : null;
}

const isEditor = (strapi: Core.Strapi) => {
  const admin = currentAdmin(strapi);
  // No admin user = API token / internal script: editorial rules below still apply via origin.
  return !admin || admin.roles.some((r) => EDITOR_ROLES.includes(r.code));
};

async function nextNewsId(strapi: Core.Strapi) {
  // 50001+ is reserved for the 2019-21 archive, so continue after the WordPress ids.
  const row: any = await strapi.db.connection('articles').where('news_id', '<', 50000).max('news_id as max').first();
  return Math.max(Number(row?.max ?? 0), 2000) + 1;
}

/** Fingerprint of the text the check looks at; the stored report remembers it, so unchanged text is never re-checked. */
const fingerprint = (doc: any) =>
  createHash('sha1').update(`${doc?.title || ''}\u0000${doc?.content || ''}\u0000${doc?.sourceUrl || ''}`).digest('hex');

/** True when the article has no check yet or its text changed since the last check. */
const needsCheck = (doc: any) => !doc?.plagiarismCheckedAt || doc?.plagiarismReport?.fingerprint !== fingerprint(doc);

async function plagiarismFields(strapi: Core.Strapi, doc: any) {
  const r = await checkArticle(strapi, doc);
  return {
    plagiarismStatus: r.status,
    plagiarismScore: r.score,
    plagiarismReport: { ...r.report, fingerprint: fingerprint(doc) },
    plagiarismCheckedAt: new Date().toISOString(),
  };
}

/** Throws if this (merged) article may not go live. Also used when create/update are called with status=published. */
async function assertPublishable(strapi: Core.Strapi, doc: any) {
  if (!doc || doc.origin === 'import') return;
  if (MACHINE_ORIGINS.includes(doc.origin) && doc.reviewStatus !== 'approved') {
    throw new errors.ValidationError(
      `This ${doc.origin === 'ai' ? 'AI-written' : 'agency'} article must be checked by an editor first. ` +
        'Read it, fix it, set "Review status" to "Approved", save, then publish.'
    );
  }
  const override = isEditor(strapi) && /^\s*OVERRIDE:/i.test(doc.reviewNotes || '');
  if (doc.plagiarismStatus === 'failed' && !override) {
    throw new errors.ValidationError(
      `Plagiarism check failed: ${doc.plagiarismScore}% of this text matches another article or the source ` +
        `(limit ${thresholds().fail}%). Rewrite it in your own words and save again. ` +
        'Editors can override by starting "Review notes" with "OVERRIDE: <reason>".'
    );
  }
}

/** Results of the plagiarism check are written only by this pipeline, never by users or API clients. */
const SYSTEM_ONLY = ['plagiarismStatus', 'plagiarismScore', 'plagiarismReport', 'plagiarismCheckedAt'];
const stripSystemOnly = (data: any) => {
  for (const k of SYSTEM_ONLY) delete data?.[k];
};

const touchesText = (data: any) => ['title', 'content', 'sourceUrl'].some((k) => k in (data || {}));

export function registerNewsroomPipeline(strapi: Core.Strapi) {
  strapi.documents.use(async (ctx, next) => {
    if (ctx.uid !== ARTICLE) return next();
    const params: any = ctx.params;

    // ------------------------------------------------------------------ create
    if (ctx.action === 'create') {
      const data = (params.data ??= {});
      if (data.origin !== 'import') stripSystemOnly(data);
      if (!data.newsId) data.newsId = await nextNewsId(strapi);
      if (!data.publishedDate) data.publishedDate = new Date().toISOString();
      if (!data.slug) {
        const base = slugify(data.title);
        data.slug = /[a-z]{3}/.test(base) ? `${base.slice(0, 70)}-${data.newsId}` : `news-${data.newsId}`;
      }
      data.origin ??= 'human';

      if (MACHINE_ORIGINS.includes(data.origin)) {
        // AI / agency copy is never published directly: a human must review it first.
        params.status = 'draft';
        if (data.reviewStatus !== 'changes_requested') data.reviewStatus = 'in_review';
      }
      if (data.reviewStatus === 'approved' && !isEditor(strapi)) data.reviewStatus = 'in_review';

      if (data.origin !== 'import' && data.content) Object.assign(data, await plagiarismFields(strapi, data));
      if (params.status === 'published') await assertPublishable(strapi, data);
      const result = await next();
      if (params.status === 'published') invalidateCorpus();
      return result;
    }

    // ------------------------------------------------------------------ save
    if (ctx.action === 'update') {
      const data = params.data ?? {};
      stripSystemOnly(data);
      if (data.reviewStatus === 'approved' && !isEditor(strapi)) {
        throw new errors.ForbiddenError('Only editors can approve an article. Set "Review status" to "In review" instead.');
      }
      const publishing = params.status === 'published';
      if ((touchesText(data) || publishing) && params.documentId) {
        const current: any = await strapi.documents(ARTICLE as any).findOne({ documentId: params.documentId, status: 'draft' });
        const merged = { ...current, ...data, documentId: params.documentId };
        // The admin sends every field on each save, so only re-check when the text really changed.
        if (merged.origin !== 'import' && merged.content && needsCheck(merged)) Object.assign(data, await plagiarismFields(strapi, merged));
        if (publishing) await assertPublishable(strapi, { ...merged, ...data });
      }
      params.data = data;
      const result = await next();
      if (publishing) invalidateCorpus();
      return result;
    }

    // ------------------------------------------------------------------ publish
    if (ctx.action === 'publish' && params.documentId) {
      const draft: any = await strapi.documents(ARTICLE as any).findOne({ documentId: params.documentId, status: 'draft' });
      if (draft && draft.origin !== 'import') {
        // Re-check only if the text changed since the last check (or it was never checked).
        if (draft.content && needsCheck(draft)) {
          const fields = await plagiarismFields(strapi, draft);
          await strapi.db.query(ARTICLE as any).update({ where: { id: draft.id }, data: fields });
          Object.assign(draft, fields);
        }
        await assertPublishable(strapi, draft);
      }
      const result = await next();
      invalidateCorpus();
      return result;
    }

    return next();
  });
}
