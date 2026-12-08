/** Public form on the website: saves a draft that an editor reviews and publishes. */
export default {
  routes: [
    {
      method: 'POST',
      path: '/obituaries/submit',
      handler: 'obituary.submit',
      config: { middlewares: [] },
    },
  ],
};
