import type { Core } from '@strapi/strapi';

const ARTICLE = 'api::article.article';

export interface NewsroomSearchParams {
  query?: string;
  from?: string; // ISO date, e.g. "2026-12-01"
  to?: string; // ISO date, e.g. "2026-12-22"
  limit?: number;
}

export interface NewsroomSearchHit {
  documentId: string;
  newsId: number | null;
  title: string;
  excerpt: string | null;
  status: 'draft' | 'published' | 'draft+published';
  reviewStatus: string | null;
  origin: string | null;
  publishedDate: string | null;
  sourceName: string | null;
  categories: string[];
  editUrl: string;
}

const MAX_LIMIT = 100;

/** End-of-day timestamp so a "to" date (e.g. 2026-12-22) includes that whole day. */
function endOfDay(dateStr: string) {
  return `${dateStr}T23:59:59.999`;
}

/**
 * Finds articles already in the newsroom by keyword (title/summary/story/source) and/or news-date
 * range, across drafts and published stories alike. Used by the "Find in newsroom" admin page so
 * editors and admins don't have to build a Content Manager filter by hand.
 */
export async function searchNewsroomArticles(strapi: Core.Strapi, params: NewsroomSearchParams): Promise<NewsroomSearchHit[]> {
  const query = (params.query || '').trim();
  const limit = Math.min(Math.max(params.limit || 50, 1), MAX_LIMIT);

  const and: any[] = [];
  if (query) {
    and.push({
      $or: [
        { title: { $containsi: query } },
        { excerpt: { $containsi: query } },
        { content: { $containsi: query } },
        { sourceName: { $containsi: query } },
      ],
    });
  }
  if (params.from) and.push({ publishedDate: { $gte: params.from } });
  if (params.to) and.push({ publishedDate: { $lte: endOfDay(params.to) } });

  const where = and.length ? { $and: and } : {};

  // Raw DB query so both draft and published rows of a story are found, not just one Document Service status.
  const rows: any[] = await strapi.db.query(ARTICLE).findMany({
    where,
    orderBy: { publishedDate: 'desc' },
    limit: limit * 2, // draft + published rows can share a documentId; fetch extra, then collapse below
    populate: ['categories'],
  });

  const byDoc = new Map<string, { row: any; hasDraft: boolean; hasPublished: boolean }>();
  for (const row of rows) {
    const key = row.documentId;
    const entry = byDoc.get(key) || { row, hasDraft: false, hasPublished: false };
    if (row.publishedAt) entry.hasPublished = true;
    else entry.hasDraft = true;
    // Keep the most recently updated row as the one we display.
    if (!byDoc.has(key) || new Date(row.updatedAt) > new Date(entry.row.updatedAt)) entry.row = row;
    byDoc.set(key, entry);
  }

  return Array.from(byDoc.values())
    .slice(0, limit)
    .map(({ row, hasDraft, hasPublished }) => ({
      documentId: row.documentId,
      newsId: row.newsId ?? null,
      title: row.title,
      excerpt: row.excerpt ?? null,
      status: hasDraft && hasPublished ? 'draft+published' : hasPublished ? 'published' : 'draft',
      reviewStatus: row.reviewStatus ?? null,
      origin: row.origin ?? null,
      publishedDate: row.publishedDate ?? null,
      sourceName: row.sourceName ?? null,
      categories: (row.categories || []).map((c: any) => c.name).filter(Boolean),
      editUrl: `/admin/content-manager/collection-types/${ARTICLE}/${row.documentId}?status=${hasDraft ? 'draft' : 'published'}`,
    }));
}
