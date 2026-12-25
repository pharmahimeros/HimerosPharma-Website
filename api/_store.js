// Shared storage for form submissions. The leading underscore keeps Vercel from
// exposing this file as an API route.
//
// PRIVATE_BLOB_READ_WRITE_TOKEN  private store: every new submission goes here
// BLOB_READ_WRITE_TOKEN          old public store: only read, never written to,
//                                until scripts/migrate-submissions.js empties it
// Setup: docs/FORMS_SETUP.md

const { put, list, get } = require('@vercel/blob');

const FORM_TYPES = ['contact', 'enquiry', 'career'];
const PREFIX = 'submissions/';
const MAX_FIELDS = 40;
const MAX_BYTES = 32 * 1024;
const READ_BATCH = 50;

const privateToken = () => process.env.PRIVATE_BLOB_READ_WRITE_TOKEN;
const legacyToken = () => process.env.BLOB_READ_WRITE_TOKEN;

function isValid(form, data) {
  if (!FORM_TYPES.includes(form) || !data || typeof data !== 'object' || Array.isArray(data)) return false;
  const values = Object.values(data);
  return values.length > 0 && values.length <= MAX_FIELDS &&
    values.every((v) => typeof v === 'string') &&
    Buffer.byteLength(JSON.stringify(data)) <= MAX_BYTES;
}

async function save(form, data) {
  const record = { form, ts: new Date().toISOString(), data };
  await put(`${PREFIX}${form}/${Date.now()}.json`, JSON.stringify(record), {
    access: 'private',
    token: privateToken(),
    contentType: 'application/json',
    addRandomSuffix: true
  });
}

async function listAll(token) {
  const blobs = [];
  let cursor;
  do {
    const page = await list({ prefix: PREFIX, token, cursor });
    blobs.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return blobs;
}

// Raw JSON text of one stored submission; throws if it can't be read.
async function readText(blob, access, token) {
  if (access === 'public') {
    const res = await fetch(blob.url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
  }
  const found = await get(blob.pathname, { access, token });
  if (!found || found.statusCode !== 200) throw new Error('not found');
  return new Response(found.stream).text();
}

// Every submission, newest first. `unreadable` counts records that failed to load.
async function loadAll() {
  const sources = [];
  if (privateToken()) {
    sources.push(...(await listAll(privateToken())).map((blob) => ({ blob, access: 'private', token: privateToken() })));
  }
  if (legacyToken()) {
    const seen = new Set(sources.map((s) => s.blob.pathname)); // already migrated
    sources.push(...(await listAll(legacyToken()))
      .filter((blob) => !seen.has(blob.pathname))
      .map((blob) => ({ blob, access: 'public', token: legacyToken() })));
  }

  const submissions = [];
  let unreadable = 0;
  for (let i = 0; i < sources.length; i += READ_BATCH) {
    await Promise.all(sources.slice(i, i + READ_BATCH).map(async ({ blob, access, token }) => {
      try {
        submissions.push(JSON.parse(await readText(blob, access, token)));
      } catch (err) {
        unreadable += 1;
        console.error('Could not read submission', blob.pathname, err);
      }
    }));
  }
  submissions.sort((a, b) => (a.ts < b.ts ? 1 : -1));
  return { submissions, unreadable };
}

module.exports = { PREFIX, isValid, save, listAll, readText, loadAll, privateToken, legacyToken };
