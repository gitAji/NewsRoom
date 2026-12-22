/**
 * Makes the admin panel newsroom-friendly. Applied on startup whenever LAYOUT_VERSION changes
 * (so changes made later in "Configure the view" are kept until the next version bump).
 *  - News list: newest news first (by news date), useful columns, 20 per page
 *  - Edit form: fields grouped in writing order with plain-language labels and hints
 *  - Roles: "Author" is renamed "Reporter" (writes own news, cannot publish); "Editor" reviews & publishes
 */
import type { Core } from '@strapi/strapi';

const LAYOUT_VERSION = 'newsroom-v7';
const ARTICLE = 'api::article.article';

type Meta = { label?: string; description?: string; placeholder?: string; visible?: boolean; editable?: boolean; mainField?: string };
type ListMeta = { label?: string; sortable?: boolean; searchable?: boolean; mainField?: string };

const articleEdit: Record<string, Meta> = {
  title: { label: 'Headline', placeholder: 'Write a clear, short headline', description: '' },
  excerpt: { label: 'Summary', placeholder: '1–2 sentences shown on the front page and when shared', description: 'Shown under the headline on the website and on Facebook/WhatsApp.' },
  content: { label: 'Story', description: 'Write the full story. Use the toolbar for headings, bold/italic, links, lists and quotes. For a photo or YouTube embed, switch to Markdown mode and paste the HTML directly.' },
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
  plagiarismStatus: { label: 'Plagiarism check', description: 'Informational only - does not block saving or publishing.' },
  plagiarismScore: { label: 'Plagiarism %' },
  plagiarismReport: { label: 'Plagiarism report (raw)' },
  plagiarismCheckedAt: { label: 'Plagiarism checked at' },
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
  [{ name: 'plagiarismStatus', size: 4 }, { name: 'plagiarismScore', size: 4 }, { name: 'plagiarismCheckedAt', size: 4 }],
  [{ name: 'plagiarismReport', size: 12 }],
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
  await grantNewTypes(strapi);
  await syncFieldPermissions(strapi, ['strapi-editor', 'strapi-author']);
}

/** Content types added after the roles were created: Editors manage them fully, Reporters create and edit their own. */
const NEW_TYPES = ['api::obituary.obituary', 'api::radio-program.radio-program', 'api::radio-schedule.radio-schedule'];
const CM = 'plugin::content-manager.explorer';

async function grantNewTypes(strapi: Core.Strapi) {
  const roles: any = strapi.service('admin::role');
  const plan: Record<string, { actions: string[]; conditions: string[] }> = {
    'strapi-editor': { actions: ['create', 'read', 'update', 'delete', 'publish'], conditions: [] },
    'strapi-author': { actions: ['create', 'read', 'update'], conditions: ['admin::is-creator'] },
  };
  for (const [code, { actions, conditions }] of Object.entries(plan)) {
    const role = await roles.findOne({ code });
    if (!role) continue;
    for (const subject of NEW_TYPES) {
      const ct: any = strapi.contentType(subject as any);
      if (!ct) continue;
      const fields = Object.keys(ct.attributes).filter((f) => !SYSTEM_FIELDS.includes(f));
      for (const a of actions) {
        const action = `${CM}.${a}`;
        const exists = await strapi.db.query('admin::permission').findOne({ where: { role: role.id, subject, action } });
        if (exists) continue;
        const withFields = ['create', 'read', 'update'].includes(a);
        await strapi.db.query('admin::permission').create({
          data: { action, actionParameters: {}, subject, properties: withFields ? { fields } : {}, conditions, role: role.id },
        });
        strapi.log.info(`Newsroom: role ${role.name} can now ${a} ${subject.split('.').pop()}`);
      }
    }
  }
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
    edit: { submitterName: { label: 'Sent by (internal)' }, submitterEmail: { label: 'Sender e-mail (internal)' }, submitterPhone: { label: 'Sender phone (internal)' } },
    listLayout: ['title', 'startDate', 'venue', 'city', 'isFeatured'],
  });
  await configure(strapi, 'api::obituary.obituary', {
    settings: { mainField: 'fullName', defaultSortBy: 'deathDate', defaultSortOrder: 'DESC', pageSize: 20 },
    edit: {
      fullName: { label: 'Full name' },
      nameTamil: { label: 'Name in Tamil' },
      noticeType: { label: 'Type of notice', description: 'death_notice = மரண அறிவித்தல் · remembrance = நினைவஞ்சலி · anniversary = ஆண்டு நினைவு · thanks = நன்றி நவிலல்' },
      photo: { label: 'Photo' },
      photoUrl: { label: 'External photo URL', visible: false },
      birthDate: { label: 'Date of birth' },
      deathDate: { label: 'Date of death' },
      birthPlace: { label: 'Born in', placeholder: 'e.g. Jaffna' },
      residence: { label: 'Lived in', placeholder: 'e.g. Oslo' },
      message: { label: 'Notice text' },
      funeralDate: { label: 'Funeral date & time' },
      funeralVenue: { label: 'Funeral venue' },
      funeralAddress: { label: 'Funeral address' },
      livestreamUrl: { label: 'Live stream link' },
      familyContacts: { label: 'Family contacts' },
      isFeatured: { label: 'Show first on the home page' },
      submitterName: { label: 'Sent by (internal)' },
      submitterEmail: { label: 'Sender e-mail (internal)' },
      submitterPhone: { label: 'Sender phone (internal)' },
      views: { visible: false, editable: false },
    },
    listLayout: ['fullName', 'noticeType', 'deathDate', 'residence', 'submitterName'],
    editLayout: [
      [{ name: 'fullName', size: 6 }, { name: 'nameTamil', size: 6 }],
      [{ name: 'noticeType', size: 6 }, { name: 'photo', size: 6 }],
      [{ name: 'birthDate', size: 6 }, { name: 'deathDate', size: 6 }],
      [{ name: 'birthPlace', size: 6 }, { name: 'residence', size: 6 }],
      [{ name: 'message', size: 12 }],
      [{ name: 'funeralDate', size: 6 }, { name: 'funeralVenue', size: 6 }],
      [{ name: 'funeralAddress', size: 6 }, { name: 'livestreamUrl', size: 6 }],
      [{ name: 'familyContacts', size: 12 }],
      [{ name: 'isFeatured', size: 6 }, { name: 'slug', size: 6 }],
      [{ name: 'submitterName', size: 4 }, { name: 'submitterEmail', size: 4 }, { name: 'submitterPhone', size: 4 }],
    ],
  });
  await configure(strapi, 'api::listing.listing', {
    settings: { mainField: 'name', defaultSortBy: 'createdAt', defaultSortOrder: 'DESC' },
    edit: {
      listingType: { label: 'Business or person' },
      location: { label: 'City' },
      image: { label: 'Profile photo / logo', description: 'Square image shown as the listing’s avatar.' },
      coverImage: { label: 'Cover photo', description: 'Wide banner photo shown at the top of the profile page.' },
      isVerified: { label: 'Verified by us', description: 'Shows the Verified badge. Set automatically when a claim request is approved, or manually here.' },
      claimRequests: { label: 'Claim requests', visible: false },
      submitterName: { label: 'Sent by (internal)' },
      submitterEmail: { label: 'Sender e-mail (internal)' },
      submitterPhone: { label: 'Sender phone (internal)' },
    },
    listLayout: ['name', 'listingType', 'category', 'location', 'isVerified'],
  });
  await configure(strapi, 'api::contact-message.contact-message', {
    settings: { mainField: 'subject', defaultSortBy: 'createdAt', defaultSortOrder: 'DESC' },
    listLayout: ['name', 'email', 'subject', 'status', 'createdAt'],
  });
  await configure(strapi, 'api::claim-request.claim-request', {
    settings: { mainField: 'name', defaultSortBy: 'createdAt', defaultSortOrder: 'DESC' },
    edit: {
      listing: { label: 'Listing being claimed', mainField: 'name' },
      name: { label: 'Claimant name' },
      email: { label: 'Claimant e-mail' },
      phone: { label: 'Claimant phone' },
      message: { label: 'Proof / message', description: 'Why they say they own this listing.' },
      status: { label: 'Decision', description: 'Approving sets the listing to Verified automatically.' },
    },
    listLayout: ['name', 'listing', 'email', 'status', 'createdAt'],
  });
  await configure(strapi, 'api::author.author', { settings: { mainField: 'name' }, edit: { articles: { visible: false } } });
  await configure(strapi, 'api::tag.tag', { settings: { mainField: 'name' }, edit: { articles: { visible: false } } });
  await configure(strapi, 'api::radio-program.radio-program', {
    settings: { mainField: 'title', defaultSortBy: 'sortOrder', defaultSortOrder: 'ASC', pageSize: 50 },
    edit: {
      title: { label: 'Show name' },
      hostName: { label: 'Presenter / host' },
      schedule: { label: 'When it airs', placeholder: 'e.g. Mon-Fri, 6:00 - 8:00 AM' },
      thumbnail: { label: 'Show image' },
      description: { label: 'About this show' },
      sortOrder: { label: 'Order in the lineup', description: 'Lower numbers show first on the radio page.' },
    },
    listLayout: ['title', 'hostName', 'schedule', 'sortOrder'],
    editLayout: [
      [{ name: 'title', size: 6 }, { name: 'hostName', size: 6 }],
      [{ name: 'schedule', size: 8 }, { name: 'sortOrder', size: 4 }],
      [{ name: 'thumbnail', size: 6 }],
      [{ name: 'description', size: 12 }],
    ],
  });
  await configure(strapi, 'api::radio-schedule.radio-schedule', {
    edit: {
      nextLiveAt: { label: 'Next live broadcast', description: 'Shown as a countdown on the radio page when the stream is offline.' },
      upcomingProgramTitle: { label: 'Upcoming show name' },
      upcomingProgramThumbnail: { label: 'Upcoming show image' },
      offlineMessage: { label: 'Offline message', description: 'Shown instead of the player when the live stream is down.' },
    },
    editLayout: [
      [{ name: 'nextLiveAt', size: 6 }, { name: 'upcomingProgramTitle', size: 6 }],
      [{ name: 'upcomingProgramThumbnail', size: 6 }],
      [{ name: 'offlineMessage', size: 12 }],
    ],
  });

  await store.set({ key: 'layoutVersion', value: LAYOUT_VERSION });
  strapi.log.info(`Newsroom admin layout applied (${LAYOUT_VERSION})`);
}
