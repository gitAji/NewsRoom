import type { StrapiApp } from '@strapi/strapi/admin';
import logo from './extensions/logo.png';
import favicon from './extensions/favicon.png';
import { NewsroomPanel } from './newsroom/NewsroomPanel';
import { Eye, Calendar, Search, ListSearch } from '@strapi/icons';

// Norge Tamil brand palette (matches the website's tailwind "brand-blue")
const brand = {
  primary100: '#f6ecf5',
  primary200: '#e3c6e0',
  primary500: '#8a4a84',
  primary600: '#61315D',
  primary700: '#432240',
  buttonPrimary500: '#61315D',
  buttonPrimary600: '#432240',
};

export default {
  config: {
    auth: { logo },
    menu: { logo },
    head: { favicon, title: 'Norge Tamil Newsroom' },
    locales: ['no'],
    theme: {
      light: { colors: { ...brand } },
      dark: {
        colors: {
          ...brand,
          primary100: '#2E172B',
          primary200: '#432240',
          primary500: '#c58fbf',
          primary600: '#d7a9d2',
          primary700: '#e8c9e5',
        },
      },
    },
    tutorials: false,
    notifications: { releases: false },
    translations: {
      en: {
        'Auth.form.welcome.title': 'Norge Tamil Newsroom',
        'Auth.form.welcome.subtitle': 'Sign in to write and publish news',
        'app.components.LeftMenu.navbrand.title': 'Norge Tamil',
        'app.components.LeftMenu.navbrand.workplace': 'Newsroom',
        'app.components.HomePage.welcome': 'Welcome to the newsroom 👋',
        'app.components.HomePage.welcome.again': 'Welcome back 👋',
        'app.components.HomePage.welcomeBlock.content':
          'Write news under Content Manager → News Article. Use Breaking / Featured toggles to place stories on the front page.',
        'content-manager.plugin.name': 'Newsroom',
      },
    },
  },
  register(app: StrapiApp) {
    // Dashboard (Home) widgets for the newsroom
    (app as any).widgets?.register([
      {
        id: 'review-queue',
        icon: Eye,
        title: { id: 'newsroom.widget.review', defaultMessage: 'Waiting for review' },
        component: async () => (await import('./newsroom/widgets')).ReviewQueueWidget,
        link: {
          label: { id: 'newsroom.widget.review.link', defaultMessage: 'All drafts in review' },
          href: '/content-manager/collection-types/api::article.article?status=draft&filters[$and][0][reviewStatus][$eq]=in_review&sort=updatedAt:DESC',
        },
      },
      {
        id: 'today',
        icon: Calendar,
        title: { id: 'newsroom.widget.today', defaultMessage: "Today's news" },
        component: async () => (await import('./newsroom/widgets')).TodayWidget,
        link: {
          label: { id: 'newsroom.widget.today.link', defaultMessage: 'All news by date' },
          href: '/content-manager/collection-types/api::article.article?sort=publishedDate:DESC',
        },
      },
    ]);

    // "Search news" tool: pick a country/topic, review fetched headlines, create AI drafts from the ones picked.
    app.addMenuLink({
      to: 'newsroom/news-search',
      icon: Search,
      intlLabel: { id: 'newsroom.menu.news-search', defaultMessage: 'Search news' },
      permissions: [{ action: 'plugin::content-manager.explorer.create', subject: 'api::article.article' }],
      Component: () => import('./newsroom/NewsSearchPage').then((mod) => ({ default: mod.NewsSearchPage })),
    });

    // "Find in newsroom" tool: search stories already saved (drafts + published) by keyword or news date.
    // Admins and editors only - matches who can publish, since it can surface other reporters' drafts.
    app.addMenuLink({
      to: 'newsroom/news-finder',
      icon: ListSearch,
      intlLabel: { id: 'newsroom.menu.news-finder', defaultMessage: 'Find in newsroom' },
      permissions: [{ action: 'plugin::content-manager.explorer.publish', subject: 'api::article.article' }],
      Component: () => import('./newsroom/NewsroomSearchPage').then((mod) => ({ default: mod.NewsroomSearchPage })),
    });
  },

  bootstrap(app: StrapiApp) {
    // "Newsroom check" panel next to every News Article (review state + plagiarism result)
    (app.getPlugin('content-manager') as any).apis.addEditViewSidePanel([NewsroomPanel]);
  },
};
