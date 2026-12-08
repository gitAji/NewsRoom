import { factories } from '@strapi/strapi';
import { listingSubmit } from '../../../newsroom/submissions';

export default factories.createCoreController('api::listing.listing', () => ({
  /** POST /api/.../submit – public form, saved as a draft for an editor. */
  submit: listingSubmit,
}));
