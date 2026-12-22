import type { Core } from '@strapi/strapi';
import Parser from 'rss-parser';
import { findCategory } from './news-sources';

const ARTICLE = 'api::article.article';
const FEED_TIMEOUT_MS = 15_000;

export interface NewsResultItem {
  title: string;
  link: string;
  source: string;
  snippet: string;
  publishedAt: string | null;
  ageDays: number | null;
  /** publishedAt is within the last `maxAgeDays` (house style: 1-3 days). Unknown date = not fresh. */
  isFresh: boolean;
  /** An article with this sourceUrl already exists in the newsroom (draft or published). */
  isDuplicate: boolean;
}

// Some sites (e.g. TechCrunch) return HTTP 403 to requests with no browser-like User-Agent.
const parser = new Parser({
  timeout: FEED_TIMEOUT_MS,
  headers: {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'application/rss+xml, application/xml, text/xml, */*',
  },
});

async function fetchFeed(feedUrl: string, source: string, strapi: Core.Strapi): Promise<NewsResultItem[]> {
  try {
    const feed = await parser.parseURL(feedUrl);
    return (feed.items || [])
      .filter((item) => item.link)
      .map((item) => {
        const pub = item.isoDate || item.pubDate;
        const date = pub ? new Date(pub) : null;
        const validDate = date && !Number.isNaN(date.getTime()) ? date : null;
        const ageDays = validDate ? (Date.now() - validDate.getTime()) / 86_400_000 : null;
        return {
          title: (item.title || '').trim(),
          link: item.link as string,
          source,
          snippet: (item.contentSnippet || item.content || '').slice(0, 400).trim(),
          publishedAt: validDate ? validDate.toISOString() : null,
          ageDays: ageDays == null ? null : Math.round(ageDays * 10) / 10,
          isFresh: ageDays != null && ageDays <= 3,
          isDuplicate: false,
        } satisfies NewsResultItem;
      });
  } catch (err: any) {
    strapi.log.warn(`Newsroom search: failed to read feed ${feedUrl}: ${err?.message || err}`);
    return [];
  }
}

/** Fetches every source in a category, tags items already in the newsroom, sorts newest first. */
export async function searchNews(strapi: Core.Strapi, categoryId: string, query?: string): Promise<NewsResultItem[]> {
  const category = findCategory(categoryId);
  if (!category) throw new Error(`Unknown news category "${categoryId}"`);

  const perSource = await Promise.all(category.sources.map((s) => fetchFeed(s.feedUrl, s.name, strapi)));
  let items = perSource.flat();

  if (query?.trim()) {
    const q = query.trim().toLowerCase();
    items = items.filter((i) => i.title.toLowerCase().includes(q) || i.snippet.toLowerCase().includes(q));
  }

  // Dedupe check: has any of these source URLs already been saved (draft or published)?
  const links = items.map((i) => i.link);
  if (links.length) {
    const existing: any[] = await strapi.db.query(ARTICLE).findMany({
      where: { sourceUrl: { $in: links } },
      select: ['sourceUrl'],
    });
    const existingUrls = new Set(existing.map((a) => a.sourceUrl));
    items = items.map((i) => (existingUrls.has(i.link) ? { ...i, isDuplicate: true } : i));
  }

  items.sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));
  return items.slice(0, 40);
}
