import { factories } from '@strapi/strapi';
import { eventSubmit } from '../../../newsroom/submissions';

export default factories.createCoreController('api::event.event', () => ({
  /** POST /api/.../submit – public form, saved as a draft for an editor. */
  submit: eventSubmit,
}));
