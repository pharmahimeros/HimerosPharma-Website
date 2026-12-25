// Copies old form submissions from the public Blob store to the private one.
// Needs BLOB_READ_WRITE_TOKEN (old) and PRIVATE_BLOB_READ_WRITE_TOKEN (new) in .env.local.
//
//   node --env-file=.env.local scripts/migrate-submissions.js               copy only
//   node --env-file=.env.local scripts/migrate-submissions.js --delete-old  copy, check, then
//       permanently delete each public original whose private copy matches

const { put, del } = require('@vercel/blob');
const { listAll, readText, privateToken, legacyToken } = require('../api/_store');

async function main() {
  const from = legacyToken();
  const to = privateToken();
  if (!from || !to) throw new Error('Set both BLOB_READ_WRITE_TOKEN and PRIVATE_BLOB_READ_WRITE_TOKEN.');
  if (from === to) throw new Error('Both tokens point to the same store.');
  const deleteOld = process.argv.includes('--delete-old');

  const copied = new Set((await listAll(to)).map((b) => b.pathname));
  const old = await listAll(from);
  const done = { copied: 0, alreadyThere: 0, deleted: 0, failed: 0 };

  for (const blob of old) {
    try {
      const original = await readText(blob, 'public', from);
      if (copied.has(blob.pathname)) {
        done.alreadyThere += 1;
      } else {
        await put(blob.pathname, original, {
          access: 'private', token: to, contentType: 'application/json', addRandomSuffix: false
        });
        done.copied += 1;
      }
      if (deleteOld) {
        if (await readText(blob, 'private', to) !== original) throw new Error('private copy does not match');
        await del(blob.url, { token: from });
        done.deleted += 1;
      }
    } catch (err) {
      done.failed += 1;
      console.error(`Kept ${blob.pathname}: ${err.message}`);
    }
  }
  console.log(`${old.length} old submission(s):`, done);
  if (done.failed) process.exitCode = 1;
}

main().catch((err) => { console.error(err.message); process.exitCode = 1; });
