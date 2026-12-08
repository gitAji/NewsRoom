/** Public form on the website: saves a draft that an editor reviews and publishes. */
export default {
  routes: [
    {
      method: 'POST',
      path: '/events/submit',
      handler: 'event.submit',
      config: { middlewares: [] },
    },
  ],
};
