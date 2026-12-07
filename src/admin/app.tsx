import type { StrapiApp } from '@strapi/strapi/admin';
import logo from './extensions/logo.png';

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
    head: { favicon: logo, title: 'Norge Tamil Newsroom' },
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
        'content-manager.plugin.name': 'Content',
      },
    },
  },
  bootstrap(_app: StrapiApp) {},
};
