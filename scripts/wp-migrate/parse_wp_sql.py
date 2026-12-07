#!/usr/bin/env python3
"""
Parse the phpMyAdmin dump of the old WordPress news site (table prefix `news0_`)
and write a clean JSON export that the Strapi importer (import-to-strapi.mjs) consumes.

Usage:
  python3 -I scripts/wp-migrate/parse_wp_sql.py data/wp-dump/norgetamil_com.sql scripts/wp-migrate/out
"""
import json
import os
import re
import sys
from collections import defaultdict

PREFIX = "news0_"
TABLES = ["posts", "postmeta", "terms", "term_taxonomy", "term_relationships", "users"]

ESCAPES = {"0": "\0", "b": "\b", "n": "\n", "r": "\r", "t": "\t", "Z": "\x1a"}


def parse_values(s, i):
    """Parse `(v,v,...),(...);` starting at s[i]. Yields lists of python values."""
    n = len(s)
    while i < n:
        while i < n and s[i] in " \r\n\t,":
            i += 1
        if i >= n or s[i] == ";":
            return
        assert s[i] == "(", f"expected ( at {i}: {s[i:i+40]!r}"
        i += 1
        row = []
        while True:
            while s[i] in " \r\n\t":
                i += 1
            c = s[i]
            if c == "'":
                i += 1
                buf = []
                while True:
                    c = s[i]
                    if c == "\\":
                        nxt = s[i + 1]
                        buf.append(ESCAPES.get(nxt, nxt))
                        i += 2
                    elif c == "'":
                        if s[i + 1] == "'":
                            buf.append("'")
                            i += 2
                        else:
                            i += 1
                            break
                    else:
                        j = i
                        while s[j] not in "\\'":
                            j += 1
                        buf.append(s[i:j])
                        i = j
                row.append("".join(buf))
            else:
                j = i
                while s[j] not in ",)":
                    j += 1
                tok = s[i:j].strip()
                if tok.upper() == "NULL":
                    row.append(None)
                else:
                    try:
                        row.append(int(tok))
                    except ValueError:
                        row.append(float(tok))
                i = j
            while s[i] in " \r\n\t":
                i += 1
            if s[i] == ",":
                i += 1
                continue
            if s[i] == ")":
                i += 1
                break
        yield row


def load_tables(path):
    with open(path, "r", encoding="utf-8", errors="replace") as f:
        sql = f.read()
    data = defaultdict(list)
    pat = re.compile(r"INSERT INTO `(" + PREFIX + r"(?:" + "|".join(TABLES) + r"))` \(([^)]*)\) VALUES\s*")
    for m in pat.finditer(sql):
        table = m.group(1)[len(PREFIX):]
        cols = [c.strip(" `") for c in m.group(2).split(",")]
        for row in parse_values(sql, m.end()):
            data[table].append(dict(zip(cols, row)))
    return data


# ---- Older (2019-2021) news from the pre-WordPress CMS: tables `posts` + `categories` ----
# legacy category id -> Strapi category slug
LEGACY_CAT_MAP = {
    1: "news", 8: "news", 15: "news",
    22: "srilanka", 34: "srilanka", 31: "srilanka", 42: "srilanka",
    23: "local-news", 32: "local-news", 41: "local-news",
    24: "inter-news", 33: "inter-news", 40: "inter-news",
    2: "lifestyle", 9: "lifestyle", 16: "lifestyle", 25: "lifestyle", 26: "lifestyle", 27: "lifestyle",
    35: "lifestyle", 36: "lifestyle", 37: "lifestyle", 43: "lifestyle", 44: "lifestyle",
    3: "education", 10: "education", 17: "education",
    4: "sports", 11: "sports", 18: "sports",
    5: "cinema", 12: "cinema", 19: "cinema", 28: "cinema", 29: "cinema", 30: "cinema", 38: "cinema", 39: "cinema",
    6: "technology", 13: "technology", 20: "technology",
    7: "notice", 14: "notice", 21: "notice",
}
LEGACY_LANG = {1: "ta", 2: "ta", 3: "en", 4: "no"}


def load_legacy(path):
    with open(path, "r", encoding="utf-8", errors="replace") as f:
        sql = f.read()
    rows = []
    for m in re.finditer(r"INSERT INTO `posts` \(([^)]*)\) VALUES\s*", sql):
        cols = [c.strip(" `") for c in m.group(1).split(",")]
        rows += [dict(zip(cols, r)) for r in parse_values(sql, m.end())]
    langs = {}
    for m in re.finditer(r"INSERT INTO `languages` \(([^)]*)\) VALUES\s*", sql):
        cols = [c.strip(" `") for c in m.group(1).split(",")]
        for r in parse_values(sql, m.end()):
            d = dict(zip(cols, r))
            code = (d.get("short_form") or d.get("language_code") or "ta")[:2].lower()
            langs[d["id"]] = {"ta": "ta", "en": "en", "no": "no", "nb": "no"}.get(code, "ta")
    out = []
    for r in rows:
        if r.get("status") != 1 or r.get("visibility") != 1:
            continue
        cats = []
        for cid in (r.get("subcategory_id"), r.get("category_id")):
            slug = LEGACY_CAT_MAP.get(cid)
            if slug and slug not in cats:
                cats.append(slug)
        img = r.get("image_big") or r.get("image_default") or r.get("image_mid")
        img_url = ("https://norgetamil.com/" + img.lstrip("/")) if img else (r.get("image_url") or None)
        video = None
        emb = r.get("video_embed_code") or ""
        mm = re.search(r"(?:youtube\.com/embed/|youtu\.be/|v=)([A-Za-z0-9_-]{11})", emb + " " + (r.get("image_url") or ""))
        if mm:
            video = "https://www.youtube.com/watch?v=" + mm.group(1)
        out.append({
            "legacyId": f"legacy-{r['id']}",
            "newsId": 50000 + r["id"],
            "title": r["title"],
            "content": r["content"] or "",
            "excerpt": r.get("summary") or "",
            "status": "publish",
            "date": r["created_at"],
            "categorySlugs": cats or ["news"],
            "keywords": r.get("keywords") or "",
            "imageUrl": img_url,
            "videoUrl": video,
            "views": r.get("hit") or 0,
            "isFeatured": bool(r.get("is_featured")),
            "isBreaking": bool(r.get("is_breaking")),
            "language": langs.get(r.get("lang_id"), "ta"),
        })
    return out


def main():
    src, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    t = load_tables(src)
    for k in TABLES:
        print(f"{k}: {len(t[k])} rows")

    terms = {r["term_id"]: r for r in t["terms"]}
    tax = {r["term_taxonomy_id"]: r for r in t["term_taxonomy"]}

    categories, tags = [], []
    for tt in tax.values():
        term = terms.get(tt["term_id"])
        if not term:
            continue
        item = {
            "wpId": term["term_id"],
            "name": term["name"],
            "slug": term["slug"],
            "description": tt["description"] or "",
            "parentWpId": tt["parent"] or None,
            "count": tt["count"],
        }
        if tt["taxonomy"] == "category":
            categories.append(item)
        elif tt["taxonomy"] == "post_tag":
            tags.append(item)

    meta = defaultdict(dict)
    for r in t["postmeta"]:
        meta[r["post_id"]][r["meta_key"]] = r["meta_value"]

    rels = defaultdict(list)
    for r in t["term_relationships"]:
        tt = tax.get(r["term_taxonomy_id"])
        if tt:
            rels[r["object_id"]].append((tt["taxonomy"], tt["term_id"]))

    attachments = {}
    for p in t["posts"]:
        if p["post_type"] == "attachment":
            file_rel = meta[p["ID"]].get("_wp_attached_file")
            attachments[p["ID"]] = {
                "wpId": p["ID"],
                "url": p["guid"],
                "file": file_rel,
                "mime": p["post_mime_type"],
                "alt": meta[p["ID"]].get("_wp_attachment_image_alt") or "",
                "title": p["post_title"],
            }

    users = [
        {"wpId": u["ID"], "name": u["display_name"], "slug": u["user_nicename"]}
        for u in t["users"]
    ]

    posts = []
    for p in t["posts"]:
        if p["post_type"] != "post" or p["post_status"] not in ("publish", "draft", "future", "pending"):
            continue
        m = meta[p["ID"]]
        thumb = m.get("_thumbnail_id")
        thumb = int(thumb) if thumb and str(thumb).isdigit() else None
        posts.append({
            "wpId": p["ID"],
            "title": p["post_title"],
            "slug": p["post_name"] or str(p["ID"]),
            "content": p["post_content"],
            "excerpt": p["post_excerpt"],
            "status": p["post_status"],
            "date": p["post_date_gmt"] if p["post_date_gmt"] and not p["post_date_gmt"].startswith("0000") else p["post_date"],
            "modified": p["post_modified_gmt"],
            "authorWpId": p["post_author"],
            "categoryWpIds": [tid for (tx, tid) in rels[p["ID"]] if tx == "category"],
            "tagWpIds": [tid for (tx, tid) in rels[p["ID"]] if tx == "post_tag"],
            "featuredImage": attachments.get(thumb),
            "views": int(m["post_views_count"]) if str(m.get("post_views_count", "")).isdigit() else 0,
            "sticky": False,
        })

    # pages (about, etc.)
    pages = [
        {"wpId": p["ID"], "title": p["post_title"], "slug": p["post_name"], "content": p["post_content"]}
        for p in t["posts"] if p["post_type"] == "page" and p["post_status"] == "publish"
    ]

    types = defaultdict(int)
    for p in t["posts"]:
        types[(p["post_type"], p["post_status"])] += 1

    export = {
        "categories": categories,
        "tags": tags,
        "authors": users,
        "posts": sorted(posts, key=lambda x: x["date"]),
        "pages": pages,
        "legacyPosts": load_legacy(src),
    }
    with open(os.path.join(out, "wp-export.json"), "w", encoding="utf-8") as f:
        json.dump(export, f, ensure_ascii=False, indent=1)

    print("\npost_type/status counts:")
    for k, v in sorted(types.items(), key=lambda kv: -kv[1])[:25]:
        print(f"  {k}: {v}")
    print("legacy posts:", len(export["legacyPosts"]))
    print(f"\ncategories={len(categories)} tags={len(tags)} authors={len(users)} posts={len(posts)} pages={len(pages)}")
    print("posts with featured image:", sum(1 for p in posts if p["featuredImage"]))


if __name__ == "__main__":
    main()
