/**
 * Fixed list of RSS feeds the "Search news" admin tool reads from, grouped the same way
 * docs/ai-news-agent-prompt.md groups stories, and mapped to the same Category slugs.
 */

export type NewsCategoryId = 'norway' | 'srilanka' | 'tamilnadu' | 'technology';

export interface NewsSource {
  name: string;
  feedUrl: string;
}

export interface NewsCategory {
  id: NewsCategoryId;
  label: string;
  /** Category slugs (see api::category.category) every draft in this group gets connected to. */
  categorySlugs: string[];
  sources: NewsSource[];
}

export const NEWS_CATEGORIES: NewsCategory[] = [
  {
    id: 'norway',
    label: 'Norway',
    categorySlugs: ['news', 'local-news'],
    sources: [
      { name: 'News in English', feedUrl: 'https://www.newsinenglish.no/feed/' },
      { name: 'The Local Norway', feedUrl: 'https://feeds.thelocal.com/rss/no' },
    ],
  },
  {
    id: 'srilanka',
    label: 'Sri Lanka',
    categorySlugs: ['news', 'srilanka'],
    sources: [
      { name: 'Daily Mirror', feedUrl: 'https://www.dailymirror.lk/rss/breaking_news/108' },
      { name: 'Lanka Newspapers', feedUrl: 'https://www.lankanewspapers.com/rss.xml' },
      { name: 'Buzzer.lk', feedUrl: 'https://buzzer.lk/feed/' },
    ],
  },
  {
    id: 'tamilnadu',
    label: 'Tamil Nadu / India',
    categorySlugs: ['news', 'inter-news'],
    sources: [{ name: 'The Federal', feedUrl: 'https://thefederal.com/feed' }],
  },
  {
    id: 'technology',
    label: 'Technology',
    categorySlugs: ['technology'],
    sources: [{ name: 'TechCrunch', feedUrl: 'https://techcrunch.com/feed/' }],
  },
];

export const findCategory = (id: string) => NEWS_CATEGORIES.find((c) => c.id === id);
