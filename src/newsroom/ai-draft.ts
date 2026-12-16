import type { Core } from '@strapi/strapi';
import { findCategory } from './news-sources';

const ARTICLE = 'api::article.article';
const CATEGORY = 'api::category.category';
const TAG = 'api::tag.tag';

const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';

export interface DraftRequest {
  link: string;
  title: string;
  source: string;
  categoryId: string;
}

export interface DraftResult {
  documentId: string;
  newsId: number;
  title: string;
  editUrl: string;
}

const stripHtml = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

async function fetchArticleText(url: string): Promise<string> {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Fetching the source article failed: HTTP ${res.status}`);
  const html = await res.text();
  return stripHtml(html).slice(0, 9000);
}

const SYSTEM_PROMPT = `You write news stories in Tamil for Norge Tamil, a Tamil-language news site for Tamils living in Norway.
You are given the plain text scraped from one news article's web page. Write a short Tamil news story about it,
in your own words — never copy or closely translate sentences from the source. Follow these rules exactly:

- Title: Tamil, clear, under 120 characters. No quotation marks of any kind, no spaced hyphens (" - ", " – ", " — "). Use a colon or comma instead.
- Excerpt: 1-2 Tamil sentences, under 300 characters.
- Content: HTML, about 1200-2200 characters of body text, structured as:
  1. An opening <p> that names the source inline with a link, e.g. <p>... என்று <a href="SOURCE_URL" target="_blank" rel="noopener">SOURCE_NAME</a> செய்தி வெளியிட்டுள்ளது.</p> (use the exact source URL and name given to you).
  2. A <ul> of 3-5 <li> key points, each starting with a bold label: <li><strong>லேபிள்:</strong> விளக்கம்</li>
  3. 1-2 closing <p> paragraphs explaining what it means for readers in Norway or the Tamil community.
  Allowed tags only: p h2 h3 strong em a ul ol li blockquote figure img figcaption. No inline styles, scripts, classes.
- Facts, numbers, names and dates must match the source text exactly. If something is uncertain or missing from the
  source text, leave it out rather than guessing.
- tags: an array of 2-5 short tag names (people, places, organisations; English or Tamil), as plain strings.
- reviewNotes: one short English sentence for the human editor, e.g. "AI draft. Source published <date if known>."

Reply with ONLY a single JSON object, no markdown code fence, no commentary, with exactly these keys:
{"title": "...", "excerpt": "...", "content": "...", "tags": ["...", "..."], "reviewNotes": "..."}`;

function parseJsonResponse(text: string) {
  const cleaned = text.trim().replace(/^```(json)?/i, '').replace(/```$/, '').trim();
  const parsed = JSON.parse(cleaned);
  if (!parsed.title || !parsed.content) throw new Error('Model response is missing title/content');
  return parsed as { title: string; excerpt: string; content: string; tags: string[]; reviewNotes: string };
}

async function writeTamilDraft(sourceText: string, source: string, link: string) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not set on the server');

  const res = await fetch(ANTHROPIC_URL, {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 3000,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: `SOURCE_NAME: ${source}\nSOURCE_URL: ${link}\n\nARTICLE TEXT:\n${sourceText}`,
        },
      ],
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Anthropic API error ${res.status}: ${body.slice(0, 300)}`);
  }
  const data: any = await res.json();
  const text = data?.content?.[0]?.text;
  if (!text) throw new Error('Anthropic API returned no text content');
  return parseJsonResponse(text);
}

async function resolveCategoryIds(strapi: Core.Strapi, slugs: string[]): Promise<string[]> {
  const cats: any[] = await strapi.documents(CATEGORY as any).findMany({ filters: { slug: { $in: slugs } } });
  return cats.map((c) => c.documentId);
}

async function resolveTagIds(strapi: Core.Strapi, names: string[]): Promise<string[]> {
  const ids: string[] = [];
  for (const raw of names.slice(0, 5)) {
    const name = raw.trim();
    if (!name) continue;
    const existing: any[] = await strapi.documents(TAG as any).findMany({ filters: { name: { $eqi: name } } });
    if (existing[0]) {
      ids.push(existing[0].documentId);
    } else {
      const created: any = await strapi.documents(TAG as any).create({ data: { name } });
      ids.push(created.documentId);
    }
  }
  return ids;
}

/** Writes one story in Tamil and saves it as an AI draft (origin: "ai", in review). Throws on any failure. */
export async function createAiDraft(strapi: Core.Strapi, req: DraftRequest): Promise<DraftResult> {
  const category = findCategory(req.categoryId);
  if (!category) throw new Error(`Unknown news category "${req.categoryId}"`);

  const existing = await strapi.db.query(ARTICLE).findOne({ where: { sourceUrl: req.link } });
  if (existing) throw new Error('This story is already in the newsroom (duplicate sourceUrl).');

  const sourceText = await fetchArticleText(req.link);
  const written = await writeTamilDraft(sourceText, req.source, req.link);

  const [categoryIds, tagIds] = await Promise.all([
    resolveCategoryIds(strapi, category.categorySlugs),
    resolveTagIds(strapi, written.tags || []),
  ]);

  const created: any = await strapi.documents(ARTICLE as any).create({
    status: 'draft',
    data: {
      title: written.title,
      excerpt: written.excerpt,
      content: written.content,
      language: 'ta',
      origin: 'ai',
      reviewStatus: 'in_review',
      sourceName: req.source,
      sourceUrl: req.link,
      reviewNotes: written.reviewNotes || `AI draft ${new Date().toISOString().slice(0, 10)}.`,
      categories: { connect: categoryIds },
      tags: { connect: tagIds },
    } as any,
  });

  return {
    documentId: created.documentId,
    newsId: created.newsId,
    title: created.title,
    editUrl: `/admin/content-manager/collection-types/${ARTICLE}/${created.documentId}`,
  };
}
