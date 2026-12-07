# Norge Tamil Newsroom (Strapi 5)

Headless CMS for norgetamil.com. Deployed on Render: https://newsroom-94y7.onrender.com/admin
Frontend: `../norge-tamil-main` (Next.js) reads from this API via `NEXT_PUBLIC_STRAPI_URL`.

## Content types
| Type | Purpose |
|---|---|
| **News Article** | title, slug, `newsId` (number used in `/news/<id>` URLs — old WP ids kept), excerpt, content (HTML/markdown), cover, videoUrl, categories, tags, author, publishedDate, isFeatured / isBreaking / isSpecial, views, language, source, SEO |
| **Category** | name, nameTamil, slug, colour, sortOrder, showInMenu, parent/children |
| Tag, Author, Event, Directory Listing, Page, Advertisement, Contact Message | |
| **Site Settings** (single) | logo, tagline, ticker, contact details, social links, home categories |

Extras: `POST /api/articles/view/:newsId` (view counter), auto `newsId` + slug on create, public read permissions set on boot,
uploaded images stored in the Neon database (`providers/strapi-provider-upload-neon`, served at `/media/<file>`), branded admin (`src/admin/app.tsx`).

## Render env vars
`DATABASE_CLIENT=postgres`, `DATABASE_URL`, `DATABASE_SSL=true`, the secrets in `.env.example`, plus
optional `UPLOAD_PROVIDER` (`neon` default; `cloudinary` with `CLOUDINARY_NAME`/`_KEY`/`_SECRET`; `local` for dev only — Render's free disk is wiped on every restart),
`CORS_ORIGINS=https://norgetamil.com,https://www.norgetamil.com`.

## Migrating the old WordPress site
1. Put the phpMyAdmin dump at `data/wp-dump/norgetamil_com.sql` (git-ignored).
2. `python3 -I scripts/wp-migrate/parse_wp_sql.py data/wp-dump/norgetamil_com.sql scripts/wp-migrate/out`
   → 415 WP posts (156 published, 259 drafts) + 140 older 2019–2021 posts, 12+ categories, authors.
3. In the admin: Settings → API Tokens → create a **Full access** token.
4. `STRAPI_URL=https://newsroom-94y7.onrender.com STRAPI_TOKEN=... node scripts/wp-migrate/import-to-strapi.mjs [--uploads-dir /path/to/wp-content/uploads]`
   Safe to re-run (skips articles whose `newsId` exists). Images that can't be found are listed in `scripts/wp-migrate/out/missing-images.json`.

## Newsroom workflow
| Role | Can do |
|---|---|
| **Reporter** (Strapi "Author") | Write and edit own news, upload photos, set Review status to *In review*. Cannot publish or approve. |
| **Editor** | See all news, edit, approve, publish/unpublish. |
| **Super Admin** | Everything + settings and users. Invite staff in *Settings → Users*. |

1. **Write news** (Newsroom → News Article → Create): headline, summary, story (CKEditor), main photo, sections, tags.
2. Every **save** runs the plagiarism check (`src/services/plagiarism.ts`): the text is compared with all published news and with the *Source link*. Result shows in the **Newsroom check** panel.
3. **Publish** is blocked when
   - the article was written by **AI / agency** (`origin`) and *Review status* is not **Approved** (AI copy always arrives as a draft "In review"), or
   - plagiarism ≥ `PLAGIARISM_FAIL` % (default 50). Editors can override by starting *Editor notes* with `OVERRIDE: <reason>`.
4. Home dashboard: **Waiting for review** and **Today's news** widgets. The news list is sorted by news date, newest first.

Env: `PLAGIARISM_WARN` (25), `PLAGIARISM_FAIL` (50), optional `PLAGIARISM_API_URL` / `PLAGIARISM_API_KEY` for an external checker
(receives `POST { title, text, sourceUrl }`, returns `{ score, matches: [{ url, title, score }] }`).
AI tools: `POST /api/articles` with `"origin": "ai"` and a token **without** publish rights.
