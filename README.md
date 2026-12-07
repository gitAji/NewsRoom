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
Cloudinary uploads when `CLOUDINARY_*` env vars are set, branded admin (`src/admin/app.tsx`).

## Render env vars
`DATABASE_CLIENT=postgres`, `DATABASE_URL`, `DATABASE_SSL=true`, the secrets in `.env.example`, plus
`CLOUDINARY_NAME`, `CLOUDINARY_KEY`, `CLOUDINARY_SECRET` (Render's free disk is wiped on every deploy — without these, uploaded images disappear),
`CORS_ORIGINS=https://norgetamil.com,https://www.norgetamil.com`.

## Migrating the old WordPress site
1. Put the phpMyAdmin dump at `data/wp-dump/norgetamil_com.sql` (git-ignored).
2. `python3 -I scripts/wp-migrate/parse_wp_sql.py data/wp-dump/norgetamil_com.sql scripts/wp-migrate/out`
   → 415 WP posts (156 published, 259 drafts) + 140 older 2019–2021 posts, 12+ categories, authors.
3. In the admin: Settings → API Tokens → create a **Full access** token.
4. `STRAPI_URL=https://newsroom-94y7.onrender.com STRAPI_TOKEN=... node scripts/wp-migrate/import-to-strapi.mjs [--uploads-dir /path/to/wp-content/uploads]`
   Safe to re-run (skips articles whose `newsId` exists). Images that can't be found are listed in `scripts/wp-migrate/out/missing-images.json`.
