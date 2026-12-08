/** Public form on the website: saves a draft that an editor reviews and publishes. */
export default {
  routes: [
    {
      method: 'POST',
      path: '/listings/submit',
      handler: 'listing.submit',
      config: { middlewares: [] },
    },
  ],
};
