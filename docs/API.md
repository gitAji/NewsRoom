# Norge Tamil – Strapi API (for the norgetamil website)

**Base URL:** `https://newsroom-94y7.onrender.com/api`
Strapi 5 REST API. All `GET` endpoints below are **public** (no token). Responses are JSON: `{ data, meta }`.

> Render free plan: the first request after ~15 min idle can take 30–50 s (server waking up). Use a 60 s timeout and cache responses (e.g. Next.js `revalidate: 60`).
> Browser calls are allowed from `http://localhost:3000`, `https://norgetamil.com`, `https://www.norgetamil.com` (set more with `CORS_ORIGINS` on Render).

---

## 1. News articles — `/articles`

Only **published** articles are returned. Sort newest first with `sort=publishedDate:desc`.

| Field | Type | Notes |
|---|---|---|
| `newsId` | number | **Use this in website URLs** (`/news/958`). Old WordPress ids are kept; 2019–21 posts are 50001+. |
| `title`, `slug`, `excerpt` | string | |
| `content` | string (HTML) | Render with `dangerouslySetInnerHTML` |
| `cover` | media | `cover.url`, `cover.formats.{thumbnail,small,medium,large}.url`, `cover.alternativeText` |
| `videoUrl` | string | YouTube link, thumbnail = `https://img.youtube.com/vi/<id>/hqdefault.jpg` |
| `categories` | relation | `[{ slug, name, nameTamil, color }]` |
| `author` | relation | `{ name }` |
| `publishedDate` | ISO date | the news date (use this, not `publishedAt`) |
| `isFeatured`, `isBreaking`, `isSpecial` | boolean | front-page flags set by editors |
| `views` | number | |
| `language` | `ta` \| `en` \| `no` | |
| `sourceName`, `sourceUrl` | string | for AI/agency news |
| `seo` | component | `{ metaTitle, metaDescription, keywords, shareImage }` |

Relations are **not** included unless you `populate` them.

### Common requests

```text
# Latest 20 (list view: no content, smaller payload)
GET /articles?sort=publishedDate:desc&pagination[pageSize]=20&pagination[page]=1
    &fields[0]=newsId&fields[1]=title&fields[2]=excerpt&fields[3]=publishedDate&fields[4]=videoUrl&fields[5]=views
    &populate[cover][fields][0]=url&populate[cover][fields][1]=formats
    &populate[categories][fields][0]=slug&populate[categories][fields][1]=name

# One article by its number (detail page)
GET /articles?filters[newsId][$eq]=958&populate=*

# One article by slug
GET /articles?filters[slug][$eq]=norway-ends-temporary-taxi-fare-caps-in-january-2026-81&populate=*

# By category
GET /articles?filters[categories][slug][$eq]=local-news&sort=publishedDate:desc&pagination[pageSize]=15&populate[cover]=true

# Front-page flags
GET /articles?filters[isBreaking][$eq]=true&sort=publishedDate:desc&pagination[pageSize]=10
GET /articles?filters[$or][0][isFeatured][$eq]=true&filters[$or][1][categories][slug][$eq]=featured-post&populate[cover]=true
GET /articles?filters[isSpecial][$eq]=true&pagination[pageSize]=1&populate[cover]=true

# Search
GET /articles?filters[$or][0][title][$containsi]=நோர்வே&filters[$or][1][excerpt][$containsi]=நோர்வே

# By date (one day)
GET /articles?filters[publishedDate][$gte]=2026-11-22T00:00:00Z&filters[publishedDate][$lte]=2026-11-22T23:59:59Z

# Most read
GET /articles?sort=views:desc&pagination[pageSize]=5

# All ids (for generateStaticParams / sitemap) — page through until meta.pagination.pageCount
GET /articles?fields[0]=newsId&fields[1]=publishedDate&pagination[pageSize]=100&pagination[page]=1
```

Pagination info: `meta.pagination = { page, pageSize, pageCount, total }` (max `pageSize` = 100).

### Count a view
```text
POST /articles/view/958        → { "newsId": 958, "views": 2401 }
```
No token needed. Call once when an article page opens.

### Category slugs
| slug | English | Tamil |
|---|---|---|
| `news` | News | செய்திகள் |
| `local-news` | Local News (Norway) | நோர்வே செய்திகள் |
| `srilanka` | Sri Lanka | இலங்கை |
| `inter-news` | International | உலகம் |
| `featured-post` | Featured | சிறப்புச் செய்திகள் |
| `article` | Articles / features | கட்டுரைகள் |
| `video` | Video | காணொளிகள் |
| `event` | Event | நிகழ்வுகள் |
| `community-post` | Community | சமூகம் |
| `notice` | Notice | அறிவித்தல்கள் |
| `obituary` | Obituary | மரண அறிவித்தல் |
| `lifestyle`, `cinema`, `sports`, `technology`, `education` | sub-sections of News | |
| `uncategorised` | – | பொது |

---

## 2. Categories — `/categories`
```text
GET /categories?filters[showInMenu][$eq]=true&sort=sortOrder:asc&pagination[pageSize]=100
GET /categories?populate[children]=true&filters[parent][id][$null]=true     # top level + children
```
Fields: `name`, `nameTamil`, `slug`, `description`, `color` (hex), `sortOrder`, `showInMenu`, `parent`, `children`.

## 3. Events — `/events`
```text
GET /events?filters[startDate][$gte]=2026-12-07T00:00:00Z&sort=startDate:asc&populate[cover]=true   # upcoming
GET /events?filters[documentId][$eq]=<documentId>&populate=*
```
Fields: `title`, `slug`, `description` (HTML), `startDate`, `endDate`, `venue`, `address`, `city`, `organizer`, `ticketUrl`, `price`, `cover`, `isFeatured`.

## 4. Business directory — `/listings`
```text
GET /listings?sort=name:asc&pagination[pageSize]=50&populate[image]=true
GET /listings?filters[category][$eqi]=restaurant&filters[location][$eqi]=oslo
```
Fields: `name`, `slug`, `description`, `category`, `location`, `address`, `phone`, `email`, `website`, `image`, `isVerified`.

## 4b. Funeral notices — `/obituaries`

Death notices (மரண அறிவித்தல்), remembrances, anniversaries and thank-you notices. Only published notices are returned.

```
GET /api/obituaries?sort=deathDate:desc&pagination[page]=1&pagination[pageSize]=12&populate[photo][fields][0]=url&populate[photo][fields][1]=formats
GET /api/obituaries?filters[slug][$eq]=<slug>&populate[photo][fields][0]=url&populate[familyContacts]=*
```

Fields: `fullName`, `nameTamil`, `slug`, `noticeType` (`death_notice` | `remembrance` | `anniversary` | `thanks`),
`photo` (media) or `photoUrl`, `birthDate`, `deathDate`, `birthPlace`, `residence`, `message` (HTML),
`funeralDate`, `funeralVenue`, `funeralAddress`, `livestreamUrl`,
`familyContacts` (list of `{ name, relation, phone, country }`), `isFeatured`, `publishedAt`.

## 5. Static pages — `/pages`
```text
GET /pages?filters[slug][$eq]=privacy-policy
```
Fields: `title`, `slug`, `content` (HTML), `seo`.

## 6. Ads — `/ads`
```text
GET /ads?filters[placement][$eq]=sidebar&filters[isActive][$eq]=true&sort=sortOrder:asc&populate[image]=true
```
`placement`: `header`, `home_top`, `home_middle`, `sidebar`, `article_top`, `article_bottom`, `footer`. Use `image` + `linkUrl`, or `htmlCode` (AdSense etc.). Respect `startDate` / `endDate`.

## 7. Site settings — `/global` (single type)
```text
GET /global?populate=*
```
Fields: `siteName`, `siteDescription`, `tagline`, `logo`, `favicon`, `breakingNewsEnabled`, `tickerText`, `contactEmail`, `contactPhone`, `address`, `socialLinks[] { platform, url }`, `homeCategories[]`, `defaultSeo`.
(Returns 404 until an editor saves **Site Settings** once in the admin.)

## 8. Authors / Tags
```text
GET /authors?fields[0]=name&fields[1]=slug&populate[avatar]=true
GET /tags?fields[0]=name&fields[1]=slug
```

---

## Write endpoints

### Contact form (public, no token)
```http
POST /contact-messages
Content-Type: application/json

{ "data": { "name": "…", "email": "…", "phone": "…", "subject": "…", "message": "…" } }
```
Saved in Strapi; the newsroom gets an e-mail (reply goes to the sender) and the sender gets a confirmation.
Limits: name ≤ 120, message ≤ 5000 chars.

### Public submission forms (no token) — saved as drafts for an editor

| Form | Endpoint | Required fields | Optional fields | Photo field |
|---|---|---|---|---|
| Funeral notice | `POST /api/obituaries/submit` | `fullName`, `message` | `nameTamil`, `noticeType`, `birthDate`, `deathDate` (YYYY-MM-DD), `birthPlace`, `residence`, `funeralDate` (ISO date-time), `funeralVenue`, `funeralAddress`, `livestreamUrl`, `familyContacts` (JSON list) | `photo` |
| Event | `POST /api/events/submit` | `title`, `description`, `startDate` | `endDate`, `venue`, `address`, `city`, `organizer`, `ticketUrl`, `price` | `cover` |
| Directory listing | `POST /api/listings/submit` | `name`, `description`, `category`, `location` (city) | `listingType` (`business`/`person`), `address`, `phone`, `email`, `website` | `image` |

Every form also needs `submitterName` and `submitterEmail` (optional `submitterPhone`); these stay private.
Send JSON (`{ "data": { ... } }`) or `multipart/form-data` (fields as form fields, the photo as a file, max 8 MB, JPEG/PNG/WebP/GIF).
Text is treated as plain text (line breaks become paragraphs). Add an empty hidden input `_hp` as a spam trap.
Limit: 5 submissions per visitor per 10 minutes (HTTP 429). Success: HTTP 201 `{ "ok": true, "message": "..." }`.
Errors: HTTP 400 with `error.details.errors` listing each problem.

```js
const fd = new FormData(form);            // includes the photo <input type="file" name="photo">
const res = await fetch(`${STRAPI_URL}/api/obituaries/submit`, { method: 'POST', body: fd });
```

### Needs an API token (server-side only — never in browser code)
Create in admin: **Settings → API Tokens** (type *Custom*: Article create/update, Category find, Upload). Send `Authorization: Bearer <token>`.

```http
POST /upload                         (multipart/form-data, field "files")  → [{ id, url, formats }]

POST /articles?status=draft          (omit ?status=draft to publish immediately)
Content-Type: application/json
{ "data": {
    "title": "…", "content": "<p>…</p>", "excerpt": "…",
    "cover": <upload id>,
    "categories": { "connect": ["<category documentId>"] },
    "sourceName": "…", "sourceUrl": "…", "language": "ta"
} }
```
`newsId`, `slug` and `publishedDate` are filled in automatically.

---

## Images
- `url` is absolute when Cloudinary is enabled (`https://res.cloudinary.com/...`); otherwise relative — prefix with `https://newsroom-94y7.onrender.com`.
- Next.js `images.remotePatterns`: `newsroom-94y7.onrender.com`, `res.cloudinary.com`, `img.youtube.com`.

## Environment variables for the website
```env
NEXT_PUBLIC_STRAPI_URL=https://newsroom-94y7.onrender.com
STRAPI_API_TOKEN=            # server-only, for uploads / AI news agent
```

## Minimal fetch helper
```ts
const STRAPI = process.env.NEXT_PUBLIC_STRAPI_URL!;

export async function strapi<T>(path: string, revalidate = 60): Promise<T> {
  const res = await fetch(`${STRAPI}/api/${path}`, { next: { revalidate }, signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`Strapi ${res.status}: ${path}`);
  return res.json();
}

// const { data } = await strapi<{ data: any[] }>('articles?filters[newsId][$eq]=958&populate=*');
```
