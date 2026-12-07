/**
 * Plagiarism / duplicate-content check for news articles.
 *
 * How it works (no paid service needed):
 *   1. The article text is split into overlapping 5-word "shingles" (works for Tamil, English and Norwegian).
 *   2. Those shingles are compared with
 *        a. every other article in the newsroom (catches re-posted / copy-pasted stories), and
 *        b. the page at `sourceUrl`, if given (catches AI or agency text that is too close to the original).
 *   3. Score = % of the article's shingles found in the closest match.
 *        < PLAGIARISM_WARN (25)  → passed
 *        < PLAGIARISM_FAIL (50)  → warning (can still be published by an editor)
 *        ≥ PLAGIARISM_FAIL       → failed  (publishing is blocked)
 *   4. Optional: set PLAGIARISM_API_URL (+ PLAGIARISM_API_KEY) to also call an external checker.
 *      It receives POST { title, text, sourceUrl } and must answer { score: 0-100, matches?: [{ url, title, score }] }.
 */
import type { Core } from '@strapi/strapi';

const ARTICLE = 'api::article.article';
const SHINGLE = 5;
const MIN_WORDS = 40;

export const thresholds = () => ({
  warn: Number(process.env.PLAGIARISM_WARN ?? 25),
  fail: Number(process.env.PLAGIARISM_FAIL ?? 50),
});

export type PlagiarismMatch = { kind: 'internal' | 'source' | 'external'; title: string; url?: string; newsId?: number; score: number };
export type PlagiarismResult = {
  status: 'not_checked' | 'passed' | 'warning' | 'failed';
  score: number | null;
  report: { checkedWords: number; matches: PlagiarismMatch[]; notes: string[] };
};

export function htmlToText(html: string): string {
  return (html || '')
    .replace(/<(script|style|nav|header|footer|aside)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&[a-z#0-9]+;/gi, ' ');
}

function words(text: string): string[] {
  return htmlToText(text)
    .toLowerCase()
    .normalize('NFC')
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter((w) => w.length > 1);
}

/** 32-bit FNV-1a hash, so shingle sets stay small. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function shingles(text: string): Set<number> {
  const w = words(text);
  const out = new Set<number>();
  for (let i = 0; i + SHINGLE <= w.length; i++) out.add(hash(w.slice(i, i + SHINGLE).join(' ')));
  return out;
}

/** % of `a`'s shingles that also occur in `b`. */
function containment(a: Set<number>, b: Set<number>): number {
  if (!a.size || !b.size) return 0;
  let hit = 0;
  for (const x of a) if (b.has(x)) hit++;
  return Math.round((hit / a.size) * 1000) / 10;
}

// ---- cache of other articles' shingles (rebuilt every 10 minutes) ------------------------------
let corpus: { at: number; docs: { documentId: string; newsId: number; title: string; sh: Set<number> }[] } | null = null;

async function loadCorpus(strapi: Core.Strapi) {
  if (corpus && Date.now() - corpus.at < 10 * 60 * 1000) return corpus.docs;
  const rows: any[] = await strapi.db.connection('articles')
    .select('document_id', 'news_id', 'title', 'content')
    .whereNotNull('published_at')
    .orderBy('published_date', 'desc')
    .limit(Number(process.env.PLAGIARISM_CORPUS_SIZE ?? 3000));
  corpus = {
    at: Date.now(),
    docs: rows.map((r) => ({ documentId: r.document_id, newsId: r.news_id, title: r.title, sh: shingles(r.content || '') })),
  };
  return corpus.docs;
}

export const invalidateCorpus = () => {
  corpus = null;
};

async function fetchText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(10000),
      headers: { 'User-Agent': 'NorgeTamilNewsroom/1.0 (plagiarism check)', Accept: 'text/html' },
    });
    if (!res.ok || !String(res.headers.get('content-type')).includes('html')) return null;
    return (await res.text()).slice(0, 2_000_000);
  } catch {
    return null;
  }
}

async function externalCheck(title: string, text: string, sourceUrl?: string | null): Promise<PlagiarismMatch[] | null> {
  const url = process.env.PLAGIARISM_API_URL;
  if (!url) return null;
  try {
    const res = await fetch(url, {
      method: 'POST',
      signal: AbortSignal.timeout(30000),
      headers: { 'Content-Type': 'application/json', ...(process.env.PLAGIARISM_API_KEY ? { Authorization: `Bearer ${process.env.PLAGIARISM_API_KEY}` } : {}) },
      body: JSON.stringify({ title, text, sourceUrl }),
    });
    if (!res.ok) return null;
    const body: any = await res.json();
    const matches: PlagiarismMatch[] = (body.matches || []).map((m: any) => ({ kind: 'external', title: m.title || m.url, url: m.url, score: Number(m.score) || 0 }));
    if (typeof body.score === 'number' && !matches.length) matches.push({ kind: 'external', title: 'External checker', score: body.score });
    return matches;
  } catch {
    return null;
  }
}

export async function checkArticle(
  strapi: Core.Strapi,
  article: { documentId?: string; title?: string; content?: string; sourceUrl?: string | null; sourceName?: string | null }
): Promise<PlagiarismResult> {
  const text = `${article.title || ''} ${htmlToText(article.content || '')}`;
  const own = shingles(text);
  const checkedWords = words(text).length;
  const notes: string[] = [];

  if (checkedWords < MIN_WORDS) {
    return { status: 'not_checked', score: null, report: { checkedWords, matches: [], notes: [`Too short to check (${checkedWords} words, need ${MIN_WORDS}).`] } };
  }

  const matches: PlagiarismMatch[] = [];

  // a. other newsroom articles
  for (const d of await loadCorpus(strapi)) {
    if (d.documentId === article.documentId) continue;
    const score = containment(own, d.sh);
    if (score >= 10) matches.push({ kind: 'internal', title: d.title, newsId: d.newsId, score });
  }

  // b. the original source
  if (article.sourceUrl) {
    const html = await fetchText(article.sourceUrl);
    if (html) {
      matches.push({ kind: 'source', title: article.sourceName || 'Original source', url: article.sourceUrl, score: containment(own, shingles(html)) });
    } else {
      notes.push('Could not download the source URL; only newsroom articles were compared.');
    }
  }

  // c. optional external service
  const ext = await externalCheck(article.title || '', htmlToText(article.content || ''), article.sourceUrl);
  if (ext) matches.push(...ext);
  else if (process.env.PLAGIARISM_API_URL) notes.push('External plagiarism service did not answer.');

  matches.sort((a, b) => b.score - a.score);
  const top = matches[0]?.score ?? 0;
  const { warn, fail } = thresholds();
  const status = top >= fail ? 'failed' : top >= warn ? 'warning' : 'passed';
  return { status, score: top, report: { checkedWords, matches: matches.slice(0, 5), notes } };
}

export const ARTICLE_UID = ARTICLE;
