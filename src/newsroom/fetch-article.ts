/** Scrapes a source article's page and returns its plain text. Shared by the AI-draft writer and the "view in detail" preview in Search news. */

export const stripHtml = (html: string) =>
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

export async function fetchArticleText(url: string, maxChars = 9000): Promise<string> {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Fetching the source article failed: HTTP ${res.status}`);
  const html = await res.text();
  return stripHtml(html).slice(0, maxChars);
}
