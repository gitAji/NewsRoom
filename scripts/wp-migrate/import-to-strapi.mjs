#!/usr/bin/env node
/**
 * Import the parsed WordPress + legacy CMS export (wp-export.json) into Strapi via its REST API.
 *
 *   STRAPI_URL=http://localhost:1337 STRAPI_TOKEN=<full-access API token> \
 *     node scripts/wp-migrate/import-to-strapi.mjs [--uploads-dir /path/to/wp-content/uploads] [--limit 20] [--skip-images]
 *
 * - Safe to re-run: articles are matched by `newsId` (old WP post id, or 50000+id for the pre-WP CMS) and skipped if present.
 * - Images: looked up in --uploads-dir first (a backup of wp-content/uploads), then downloaded from the old URL.
 *   Anything that can't be found is listed in scripts/wp-migrate/out/missing-images.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const arg = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? def : args[i + 1] ?? true;
};
const flag = (name) => args.includes(`--${name}`);

const STRAPI_URL = (process.env.STRAPI_URL || 'http://localhost:1337').replace(/\/$/, '');
const TOKEN = process.env.STRAPI_TOKEN;
const EXPORT = arg('export', path.join(__dirname, 'out', 'wp-export.json'));
const UPLOADS_DIR = arg('uploads-dir', null);
const LIMIT = Number(arg('limit', 0)) || Infinity;
const SKIP_IMAGES = flag('skip-images');

if (!TOKEN) {
  console.error('Set STRAPI_TOKEN (Settings → API Tokens → Create, type "Full access").');
  process.exit(1);
}

const data = JSON.parse(fs.readFileSync(EXPORT, 'utf8'));
const missingImages = [];

// ---------------------------------------------------------------- helpers
async function api(method, url, body, query = '') {
  const res = await fetch(`${STRAPI_URL}/api/${url}${query}`, {
    method,
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify({ data: body }) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${url} → ${res.status}: ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : null;
}

function download(url, redirects = 3) {
  return new Promise((resolve) => {
    const lib = url.startsWith('https') ? https : http;
    const req = lib.get(url, { rejectUnauthorized: false, timeout: 15000, headers: { 'User-Agent': 'norgetamil-migrator' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects > 0) {
        res.resume();
        return resolve(download(new URL(res.headers.location, url).toString(), redirects - 1));
      }
      if (res.statusCode !== 200 || !String(res.headers['content-type'] || '').startsWith('image/')) {
        res.resume();
        return resolve(null);
      }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ buffer: Buffer.concat(chunks), type: res.headers['content-type'] }));
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve(null));
  });
}

const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp' };

async function readImage(url) {
  if (!url) return null;
  if (UPLOADS_DIR) {
    const m = url.match(/\/wp-content\/uploads\/(.+)$/) || url.match(/norgetamil\.com\/(uploads\/.+)$/);
    if (m) {
      const local = path.join(UPLOADS_DIR, decodeURIComponent(m[1]).replace(/^uploads\//, ''));
      if (fs.existsSync(local)) {
        return { buffer: fs.readFileSync(local), type: MIME[path.extname(local).toLowerCase()] || 'image/jpeg' };
      }
    }
  }
  return download(url);
}

const uploadCache = new Map(); // original url -> { id, url }
async function uploadImage(url, alt = '') {
  if (SKIP_IMAGES || !url) return null;
  if (uploadCache.has(url)) return uploadCache.get(url);
  const img = await readImage(url);
  if (!img) {
    missingImages.push(url);
    uploadCache.set(url, null);
    return null;
  }
  const name = decodeURIComponent(path.basename(new URL(url).pathname)) || 'image.jpg';
  const form = new FormData();
  form.append('files', new Blob([img.buffer], { type: img.type }), name);
  if (alt) form.append('fileInfo', JSON.stringify({ alternativeText: alt, name }));
  const res = await fetch(`${STRAPI_URL}/api/upload`, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` }, body: form });
  if (!res.ok) {
    console.warn(`  ! upload failed for ${url}: ${res.status} ${(await res.text()).slice(0, 200)}`);
    uploadCache.set(url, null);
    return null;
  }
  const [file] = await res.json();
  const abs = file.url.startsWith('http') ? file.url : `${STRAPI_URL}${file.url}`;
  const out = { id: file.id, url: abs };
  uploadCache.set(url, out);
  return out;
}

/** Clean WP HTML: drop Gutenberg comments, add <p> for classic-editor text, re-host inline images. */
async function cleanContent(html) {
  let s = (html || '').replace(/<!--\s*\/?wp:[\s\S]*?-->/g, '').trim();
  if (!/<(p|div|h[1-6]|ul|ol|figure|blockquote|table)[\s>]/i.test(s)) {
    s = s
      .split(/\n\s*\n/)
      .map((para) => para.trim())
      .filter(Boolean)
      .map((para) => `<p>${para.replace(/\n/g, '<br>')}</p>`)
      .join('\n');
  }
  const srcs = [...new Set([...s.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)].map((m) => m[1]))];
  for (const src of srcs) {
    if (!/norgetamil\.com/.test(src)) continue;
    const up = await uploadImage(src);
    if (up) s = s.split(src).join(up.url);
  }
  // srcset points to WP resized copies that no longer exist
  s = s.replace(/\s(srcset|sizes)=["'][^"']*["']/gi, '');
  return s;
}

const stripHtml = (h) => (h || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const excerptOf = (excerpt, content) => {
  const t = stripHtml(excerpt) || stripHtml(content);
  return t.length > 220 ? `${t.slice(0, 217).replace(/\s+\S*$/, '')}…` : t;
};
const youtubeFrom = (html) => {
  const m = (html || '').match(/(?:youtube\.com\/embed\/|youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? `https://www.youtube.com/watch?v=${m[1]}` : null;
};
const toIso = (d) => (d && !d.startsWith('0000') ? new Date(d.replace(' ', 'T') + 'Z').toISOString() : new Date().toISOString());

// ---------------------------------------------------------------- categories
const CATEGORY_META = {
  news: { nameTamil: 'செய்திகள்', color: '#432240', sortOrder: 1 },
  'local-news': { nameTamil: 'நோர்வே செய்திகள்', color: '#1d4ed8', sortOrder: 2 },
  srilanka: { nameTamil: 'இலங்கை', color: '#b45309', sortOrder: 3 },
  'inter-news': { nameTamil: 'உலகம்', color: '#0f766e', sortOrder: 4 },
  'featured-post': { nameTamil: 'சிறப்புச் செய்திகள்', color: '#be123c', sortOrder: 5, showInMenu: false },
  article: { nameTamil: 'கட்டுரைகள்', color: '#7c3aed', sortOrder: 6 },
  video: { nameTamil: 'காணொளிகள்', color: '#dc2626', sortOrder: 7 },
  event: { nameTamil: 'நிகழ்வுகள்', color: '#059669', sortOrder: 8 },
  'community-post': { nameTamil: 'சமூகம்', color: '#0891b2', sortOrder: 9 },
  notice: { nameTamil: 'அறிவித்தல்கள்', color: '#64748b', sortOrder: 10 },
  obituary: { nameTamil: 'மரண அறிவித்தல்', color: '#111827', sortOrder: 11 },
  lifestyle: { name: 'Lifestyle', nameTamil: 'வாழ்க்கை', color: '#db2777', sortOrder: 12, parent: 'news' },
  cinema: { name: 'Cinema', nameTamil: 'சினிமா', color: '#9333ea', sortOrder: 13, parent: 'news' },
  sports: { name: 'Sports', nameTamil: 'விளையாட்டு', color: '#16a34a', sortOrder: 14, parent: 'news' },
  technology: { name: 'Technology', nameTamil: 'தொழில்நுட்பம்', color: '#2563eb', sortOrder: 15, parent: 'news' },
  education: { name: 'Education', nameTamil: 'கல்வி', color: '#ca8a04', sortOrder: 16, parent: 'news' },
  uncategorised: { nameTamil: 'பொது', color: '#9ca3af', sortOrder: 99, showInMenu: false },
};

async function importCategories() {
  const existing = await api('GET', 'categories', null, '?pagination[pageSize]=100');
  const bySlug = new Map(existing.data.map((c) => [c.slug, c.documentId]));
  const wpById = new Map(data.categories.map((c) => [c.wpId, c]));

  const wanted = [
    ...data.categories.map((c) => ({ slug: c.slug, name: c.name, description: c.description, parentSlug: wpById.get(c.parentWpId)?.slug })),
    ...Object.entries(CATEGORY_META)
      .filter(([slug]) => !data.categories.some((c) => c.slug === slug))
      .map(([slug, m]) => ({ slug, name: m.name || slug, description: '' })),
  ];

  for (const c of wanted) {
    if (bySlug.has(c.slug)) continue;
    const meta = CATEGORY_META[c.slug] || {};
    const res = await api('POST', 'categories', {
      name: c.name,
      slug: c.slug,
      description: c.description || null,
      nameTamil: meta.nameTamil,
      color: meta.color,
      sortOrder: meta.sortOrder ?? 50,
      showInMenu: meta.showInMenu ?? true,
    });
    bySlug.set(c.slug, res.data.documentId);
    console.log(`+ category ${c.slug}`);
  }
  // parents
  for (const c of wanted) {
    const parent = c.parentSlug || CATEGORY_META[c.slug]?.parent;
    if (parent && bySlug.has(parent)) {
      await api('PUT', `categories/${bySlug.get(c.slug)}`, { parent: { connect: [bySlug.get(parent)] } });
    }
  }
  return bySlug;
}

// ---------------------------------------------------------------- authors
async function importAuthors() {
  const map = new Map();
  for (const a of data.authors) {
    const legacyId = `wp-user-${a.wpId}`;
    const found = await api('GET', 'authors', null, `?filters[legacyId][$eq]=${legacyId}`);
    if (found.data.length) {
      map.set(a.wpId, found.data[0].documentId);
      continue;
    }
    const name = a.name === 'admin' ? 'Norge Tamil' : a.name;
    const res = await api('POST', 'authors', { name, legacyId });
    map.set(a.wpId, res.data.documentId);
    console.log(`+ author ${name}`);
  }
  return map;
}

// ---------------------------------------------------------------- articles
async function articleExists(newsId) {
  const r = await api('GET', 'articles', null, `?filters[newsId][$eq]=${newsId}&status=draft&fields[0]=newsId`);
  return r.data.length > 0;
}

async function createArticle(payload, publish) {
  return api('POST', 'articles', payload, publish ? '' : '?status=draft');
}

async function importArticles(catMap, authorMap) {
  const defaultAuthor = authorMap.get(1) || [...authorMap.values()][0];
  let created = 0, skipped = 0, failed = 0;

  const jobs = [
    ...data.posts.map((p) => ({ kind: 'wp', p })),
    ...data.legacyPosts.map((p) => ({ kind: 'legacy', p })),
  ].slice(0, LIMIT);

  const wpCats = new Map(data.categories.map((c) => [c.wpId, c.slug]));

  for (const [i, { kind, p }] of jobs.entries()) {
    const newsId = kind === 'wp' ? p.wpId : p.newsId;
    const label = `[${i + 1}/${jobs.length}] ${newsId}`;
    try {
      if (await articleExists(newsId)) {
        skipped++;
        continue;
      }
      const slugs = kind === 'wp' ? p.categoryWpIds.map((id) => wpCats.get(id)).filter(Boolean) : p.categorySlugs;
      const catIds = slugs.map((s) => catMap.get(s)).filter(Boolean);
      const imgUrl = kind === 'wp' ? p.featuredImage?.url : p.imageUrl;
      const cover = await uploadImage(imgUrl, kind === 'wp' ? p.featuredImage?.alt : p.title);
      const content = await cleanContent(p.content);

      const payload = {
        title: p.title || `Untitled ${newsId}`,
        newsId,
        legacyId: kind === 'wp' ? `wp-${p.wpId}` : p.legacyId,
        content,
        excerpt: excerptOf(p.excerpt, content),
        cover: cover?.id ?? null,
        videoUrl: (kind === 'legacy' && p.videoUrl) || youtubeFrom(p.content),
        categories: { connect: catIds },
        author: { connect: [kind === 'wp' ? authorMap.get(p.authorWpId) || defaultAuthor : defaultAuthor] },
        publishedDate: toIso(p.date),
        views: p.views || 0,
        isFeatured: kind === 'legacy' ? p.isFeatured : slugs.includes('featured-post'),
        isBreaking: false,
        language: kind === 'legacy' ? p.language : 'ta',
        origin: 'import',
        reviewStatus: p.status === 'publish' ? 'approved' : 'writing',
        seo: kind === 'legacy' && p.keywords ? { keywords: p.keywords.slice(0, 250) } : undefined,
      };
      // WP slugs are often URL-encoded Tamil or just the id; let Strapi generate a clean one when that's the case.
      if (kind === 'wp' && p.slug && /^[a-z0-9-]+$/.test(p.slug) && p.slug !== String(p.wpId)) payload.slug = p.slug;

      await createArticle(payload, p.status === 'publish');
      created++;
      console.log(`${label} ✓ ${p.status === 'publish' ? 'published' : 'draft    '} ${payload.title.slice(0, 60)}`);
    } catch (e) {
      failed++;
      console.error(`${label} ✗ ${e.message}`);
    }
  }
  return { created, skipped, failed };
}

// ---------------------------------------------------------------- main
(async () => {
  console.log(`Importing into ${STRAPI_URL}`);
  const catMap = await importCategories();
  const authorMap = await importAuthors();
  const result = await importArticles(catMap, authorMap);
  fs.writeFileSync(path.join(__dirname, 'out', 'missing-images.json'), JSON.stringify([...new Set(missingImages)], null, 2));
  console.log('\nDone:', result, `| images uploaded: ${[...uploadCache.values()].filter(Boolean).length}, missing: ${new Set(missingImages).size}`);
  if (missingImages.length) console.log('Missing image URLs written to scripts/wp-migrate/out/missing-images.json (re-run with --uploads-dir once you have a wp-content/uploads backup).');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
