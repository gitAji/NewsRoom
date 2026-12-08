'use strict';
/**
 * Strapi upload provider that keeps file bytes in the project's own Postgres database (Neon),
 * table `media_blobs`. Render's free disk is wiped on every sleep/restart, the database is not.
 * Files are served by the `global::neon-media` middleware at /media/<hash><ext>.
 */
const TABLE = 'media_blobs';
const { streamToBuffer } = require('@strapi/utils').file;

let ready;
function ensureTable() {
  if (!ready) {
    const knex = strapi.db.connection;
    ready = knex.schema.hasTable(TABLE).then((exists) =>
      exists
        ? null
        : knex.schema.createTable(TABLE, (t) => {
            t.string('key', 255).primary();
            t.string('mime', 255);
            t.integer('size');
            t.binary('data').notNullable();
            t.timestamp('created_at').defaultTo(knex.fn.now());
          })
    ).catch((e) => { ready = undefined; throw e; });
  }
  return ready;
}

const keyOf = (file) => `${file.hash}${file.ext || ''}`;

/** Absolute URL when server.url is set (production), so the website, emails and the AI agent can use it as is. */
const publicUrl = (key) => `${String(strapi.config.get('server.url') || '').replace(/\/$/, '')}/media/${key}`;

module.exports = {
  TABLE,
  ensureTable,
  init() {
    return {
      async upload(file) {
        await ensureTable();
        const data = file.buffer || (file.stream ? await streamToBuffer(file.stream) : null);
        if (!data) throw new Error('Missing file data');
        const key = keyOf(file);
        await strapi.db.connection(TABLE)
          .insert({ key, mime: file.mime, size: data.length, data })
          .onConflict('key').merge();
        file.url = publicUrl(key);
      },
      async delete(file) {
        await ensureTable();
        await strapi.db.connection(TABLE).where({ key: keyOf(file) }).del();
      },
    };
  },
};
