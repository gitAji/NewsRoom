/**
 * Makes the admin panel newsroom-friendly. Applied on startup whenever LAYOUT_VERSION changes
 * (so changes made later in "Configure the view" are kept until the next version bump).
 *  - News list: newest news first (by news date), useful columns, 20 per page
 *  - Edit form: fields grouped in writing order with plain-language labels and hints
 *  - Roles: "Author" is renamed "Reporter" (writes own news, cannot publish); "Editor" reviews & publishes
 */
import type { Core } from '@strapi/strapi';

const LAYOUT_VERSION = 'newsroom-v2';
const ARTICLE = 'api::article.article';

type Meta = { label?: string; description?: string; placeholder?: string; visible?: boolean; editable?: boolean; mainField?: string };
type ListMeta = { label?: string; sortable?: boolean; searchable?: boolean; mainField?: string };

const articleEdit: Record<string, Meta> = {
  title: { label: 'Headline', placeholder: 'Write a clear, short headline', description: '' },
  excerpt: { label: 'Summary', placeholder: '1–2 sentences shown on the front page and when shared', description: 'Shown under the headline on the website and on Facebook/WhatsApp.' },
  content: { label: 'Story', description: 'Paste or write the full story. Use the toolbar for headings, images, quotes and YouTube embeds.' },
  cover: { label: 'Main photo', description: 'Landscape photo, at least 1200 px wide.' },
  coverCaption: { label: 'Photo caption / credit' },
  videoUrl: { label: 'YouTube link', placeholder: 'https://www.youtube.com/watch?v=…', description: 'Optional. Shown above the story; its thumbnail is used if there is no photo.' },
  categories: { label: 'Sections', description: 'Pick one or more: e.g. News + Local News.', mainField: 'name' },
  tags: { label: 'Tags', description: 'Keywords: people, places, topics.', mainField: 'name' },
  author: { label: 'Reporter', mainField: 'name' },
  publishedDate: { label: 'News date & time', description: 'The date readers see. News is listed by this date.' },
  isBreaking: { label: 'Breaking news', description: 'Shows in the red breaking ticker.' },
  isFeatured: { label: 'Featured on front page' },
  isSpecial: { label: 'Special / lead story' },
  language: { label: 'Language' },
  origin: { label: 'Written by', description: 'human = our reporter · ai = AI tool · agency = news agency copy · import = old website' },
  reviewStatus: { label: 'Review status', description: 'Writing → In review → Approved by an editor. AI/agency news can only be published when Approved.' },
  reviewNotes: { label: 'Editor notes (internal)', placeholder: 'Notes for the reporter / editor. Never shown on the website.' },
  sourceName: { label: 'Source name', placeholder: 'e.g. NRK, Reuters, Ada Derana' },
  sourceUrl: { label: 'Source link', description: 'Original article URL. Used by the plagiarism check.' },
  seo: { label: 'Google & social sharing (optional)' },
  slug: { label: 'URL name', description: 'Filled in automatically.' },
  newsId: { label: 'News number', description: 'Automatic. Used in the website link: /news/<number>.', editable: false },
  coverUrl: { label: 'External photo URL (old posts)', visible: false },
  views: { label: 'Views', editable: false, visible: false },
  legacyId: { visible: false, editable: false },
  plagiarismStatus: { label: 'Plagiarism check', editable: false, visible: false },
  plagiarismScore: { label: 'Plagiarism %', editable: false, visible: false },
  plagiarismReport: { visible: false, editable: false },
  plagiarismCheckedAt: { visible: false, editable: false },
};

const articleList: Record<string, ListMeta> = {
  newsId: { label: 'No.' },
  title: { label: 'Headline' },
  publishedDate: { label: 'News date' },
  categories: { label: 'Sections', mainField: 'name', sortable: false },
  author: { label: 'Reporter', mainField: 'name' },
  reviewStatus: { label: 'Review' },
  origin: { label: 'By' },
  plagiarismStatus: { label: 'Plagiarism' },
  views: { label: 'Views' },
  isBreaking: { label: 'Breaking' },
};

const articleEditLayout = [
  [{ name: 'title', size: 12 }],
  [{ name: 'excerpt', size: 12 }],
  [{ name: 'content', size: 12 }],
  [{ name: 'cover', size: 6 }, { name: 'videoUrl', size: 6 }],
  [{ name: 'coverCaption', size: 12 }],
  [{ name: 'categories', size: 6 }, { name: 'tags', size: 6 }],
  [{ name: 'publishedDate', size: 6 }, { name: 'author', size: 6 }],
  [{ name: 'isBreaking', size: 4 }, { name: 'isFeatured', size: 4 }, { name: 'isSpecial', size: 4 }],
  [{ name: 'reviewStatus', size: 4 }, { name: 'origin', size: 4 }, { name: 'language', size: 4 }],
  [{ name: 'reviewNotes', size: 12 }],
  [{ name: 'sourceName', size: 6 }, { name: 'sourceUrl', size: 6 }],
  [{ name: 'seo', size: 12 }],
  [{ name: 'newsId', size: 6 }, { name: 'slug', size: 6 }],
];

async function configure(
  strapi: Core.Strapi,
  uid: string,
  opts: { settings?: Record<string, unknown>; edit?: Record<string, Meta>; list?: Record<string, ListMeta>; listLayout?: string[]; editLayout?: { name: string; size: number }[][] }
) {
  const svc: any = strapi.plugin('content-manager').service('content-types');
  const ct = strapi.contentType(uid as any);
  if (!ct) return;
  const conf = await svc.findConfiguration(ct);
  const metadatas = { ...conf.metadatas };
  for (const [field, m] of Object.entries(opts.edit || {})) {
    if (!metadatas[field]) continue;
    metadatas[field] = { ...metadatas[field], edit: { ...metadatas[field].edit, ...m } };
  }
  for (const [field, m] of Object.entries(opts.list || {})) {
    if (!metadatas[field]) continue;
    metadatas[field] = { ...metadatas[field], list: { ...metadatas[field].list, ...m } };
  }
  const known = (names: string[]) => names.filter((n) => metadatas[n]);
  await svc.updateConfiguration(ct, {
    settings: { ...conf.settings, ...opts.settings },
    metadatas,
    layouts: {
      ...conf.layouts,
      ...(opts.listLayout ? { list: known(opts.listLayout) } : {}),
      ...(opts.editLayout ? { edit: opts.editLayout.map((row) => row.filter((f) => metadatas[f.name])).filter((r) => r.length) } : {}),
    },
  });
}

async function setupRoles(strapi: Core.Strapi) {
  const roles: any = strapi.service('admin::role');
  const rename = async (code: string, name: string, description: string) => {
    const role = await roles.findOne({ code });
    if (role && (role.name !== name || role.description !== description)) await roles.update({ id: role.id }, { name, description });
  };
  await rename('strapi-author', 'Reporter', 'Writes and edits own news. Cannot publish – sends stories to an editor for review.');
  await rename('strapi-editor', 'Editor', 'Reviews, approves and publishes all news, including AI and agency drafts.');
  await syncFieldPermissions(strapi, ['strapi-editor', 'strapi-author']);
}

const SYSTEM_FIELDS = ['id', 'documentId', 'createdAt', 'updatedAt', 'publishedAt', 'createdBy', 'updatedBy', 'locale', 'localizations'];

/**
 * Strapi stores the list of allowed fields on each role permission when the role is created,
 * so fields added later (review status, editor notes, plagiarism result…) are hidden from Editors
 * and Reporters. Give those roles every field of our own content types; the newsroom pipeline
 * enforces who may approve or publish.
 */
async function syncFieldPermissions(strapi: Core.Strapi, roleCodes: string[]) {
  const roles: any = strapi.service('admin::role');
  for (const code of roleCodes) {
    const role = await roles.findOne({ code });
    if (!role) continue;
    const perms: any[] = await strapi.db.query('admin::permission').findMany({ where: { role: role.id, subject: { $startsWith: 'api::' } } });
    for (const p of perms) {
      const current: string[] | undefined = p.properties?.fields;
      const ct: any = strapi.contentType(p.subject as any);
      if (!Array.isArray(current) || !ct) continue;
      const all = Object.keys(ct.attributes).filter((f) => !SYSTEM_FIELDS.includes(f));
      const missing = all.filter((f) => !current.includes(f));
      if (!missing.length) continue;
      await strapi.db.query('admin::permission').update({ where: { id: p.id }, data: { properties: { ...p.properties, fields: [...current, ...missing] } } });
      strapi.log.info(`Newsroom: role ${role.name} can now use ${p.subject.split('.').pop()} fields ${missing.join(', ')} (${p.action.split('.').pop()})`);
    }
  }
}

export async function setupNewsroomAdmin(strapi: Core.Strapi) {
  await setupRoles(strapi);

  const store = strapi.store({ type: 'core', name: 'newsroom' });
  if ((await store.get({ key: 'layoutVersion' })) === LAYOUT_VERSION) return;

  await configure(strapi, ARTICLE, {
    settings: { mainField: 'title', defaultSortBy: 'publishedDate', defaultSortOrder: 'DESC', pageSize: 20, searchable: true, filterable: true, bulkable: true },
    edit: articleEdit,
    list: articleList,
    listLayout: ['newsId', 'title', 'publishedDate', 'categories', 'author', 'reviewStatus', 'origin', 'plagiarismStatus'],
    editLayout: articleEditLayout,
  });
  await configure(strapi, 'api::category.category', {
    settings: { mainField: 'name', defaultSortBy: 'sortOrder', defaultSortOrder: 'ASC' },
    edit: { name: { label: 'Name (English)' }, nameTamil: { label: 'Name (Tamil)' }, color: { label: 'Colour', placeholder: '#432240' }, showInMenu: { label: 'Show in website menu' }, parent: { mainField: 'name' }, children: { mainField: 'name' }, articles: { visible: false } },
    listLayout: ['name', 'nameTamil', 'slug', 'sortOrder', 'showInMenu'],
  });
  await configure(strapi, 'api::event.event', {
    settings: { mainField: 'title', defaultSortBy: 'startDate', defaultSortOrder: 'DESC' },
    listLayout: ['title', 'startDate', 'venue', 'city', 'isFeatured'],
  });
  await configure(strapi, 'api::contact-message.contact-message', {
    settings: { mainField: 'subject', defaultSortBy: 'createdAt', defaultSortOrder: 'DESC' },
    listLayout: ['name', 'email', 'subject', 'status', 'createdAt'],
  });
  await configure(strapi, 'api::author.author', { settings: { mainField: 'name' }, edit: { articles: { visible: false } } });
  await configure(strapi, 'api::tag.tag', { settings: { mainField: 'name' }, edit: { articles: { visible: false } } });

  await store.set({ key: 'layoutVersion', value: LAYOUT_VERSION });
  strapi.log.info(`Newsroom admin layout applied (${LAYOUT_VERSION})`);
}
