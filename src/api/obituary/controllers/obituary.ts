import { factories } from '@strapi/strapi';
import { obituarySubmit } from '../../../newsroom/submissions';

export default factories.createCoreController('api::obituary.obituary', () => ({
  /** POST /api/.../submit – public form, saved as a draft for an editor. */
  submit: obituarySubmit,
}));
