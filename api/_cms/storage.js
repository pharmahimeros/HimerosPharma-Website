// Where the site's files live.
//
// Local (node local-server.js): reads and writes this folder directly.
// Live (Vercel):                reads from GitHub and saves each change as one
//                               commit, which makes Vercel redeploy the site.
//                               GITHUB_TOKEN, GITHUB_REPO, GITHUB_BRANCH
// Setup: docs/ADMIN_PANEL.md

const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

class SaveError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const CONFLICT = 'Someone else saved a change while you were editing. Reload the page and make your change again.';

// ---------- Local files ----------

const UPLOADS = '.cms-uploads'; // images wait here until the change that uses them is saved

function localStorage(root) {
  const full = (p) => path.join(root, p);
  const read = (p) => fs.readFile(full(p)).catch((err) => { if (err.code === 'ENOENT') return null; throw err; });
  return {
    mode: 'local',
    async open() {
      return {
        readText: async (p) => { const b = await read(p); return b && b.toString('utf8'); },
        readFile: read,
        async commit(message, changes) {
          for (const { path: p, text, sha } of changes) {
            if (text === null) { await fs.rm(full(p), { force: true }); continue; }
            await fs.mkdir(path.dirname(full(p)), { recursive: true });
            if (sha) await fs.copyFile(full(`${UPLOADS}/${sha}`), full(p));
            else await fs.writeFile(full(p), text);
          }
          await Promise.all(changes.filter((c) => c.sha).map((c) => fs.rm(full(`${UPLOADS}/${c.sha}`), { force: true })));
        }
      };
    },
    async putBlob(buffer) {
      const sha = crypto.createHash('sha1').update(buffer).digest('hex');
      await fs.mkdir(full(UPLOADS), { recursive: true });
      await fs.writeFile(full(`${UPLOADS}/${sha}`), buffer);
      return sha;
    }
  };
}

// ---------- GitHub ----------

function githubStorage({ token, repo, branch }) {
  const call = async (method, url, body, accept = 'application/vnd.github+json') => {
    const res = await fetch(`https://api.github.com/repos/${repo}${url}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, Accept: accept, 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'site-admin' },
      body: body && JSON.stringify(body)
    });
    if (res.ok || res.status === 404) return res;
    console.error('GitHub', method, url, res.status, await res.text());
    if (method === 'PATCH' && [409, 422].includes(res.status)) throw new SaveError(409, CONFLICT);
    if (res.status === 401) throw new SaveError(502, 'GitHub did not accept GITHUB_TOKEN. It may have expired: create a new one and update it in Vercel.');
    if (res.status === 403) throw new SaveError(502, 'GitHub refused the change. GITHUB_TOKEN needs "Contents: Read and write" for this repository.');
    throw new SaveError(502, `GitHub returned an error (${res.status}). Nothing was changed. Try again in a minute.`);
  };
  const json = async (...args) => {
    const res = await call(...args);
    if (res.status === 404) throw new SaveError(502, 'GitHub could not find the repository or branch. Check GITHUB_REPO, GITHUB_BRANCH and GITHUB_TOKEN in Vercel.');
    return res.json();
  };
  return {
    mode: 'github',
    async open() {
      // Everything is read at one commit, and saving fails if the branch has moved since.
      const head = (await json('GET', `/git/ref/heads/${branch}`)).object.sha;
      const readFile = async (p) => {
        const res = await call('GET', `/contents/${p.split('/').map(encodeURIComponent).join('/')}?ref=${head}`, undefined, 'application/vnd.github.raw+json');
        return res.status === 404 ? null : Buffer.from(await res.arrayBuffer());
      };
      return {
        readFile,
        readText: async (p) => { const b = await readFile(p); return b && b.toString('utf8'); },
        async commit(message, changes) {
          const base = await json('GET', `/git/commits/${head}`);
          const tree = await json('POST', '/git/trees', {
            base_tree: base.tree.sha,
            tree: changes.map(({ path: p, text, sha }) => ({
              path: p, mode: '100644', type: 'blob',
              ...(sha ? { sha } : text === null ? { sha: null } : { content: text })
            }))
          });
          const commit = await json('POST', '/git/commits', { message, tree: tree.sha, parents: [head] });
          await json('PATCH', `/git/refs/heads/${branch}`, { sha: commit.sha, force: false });
        }
      };
    },
    putBlob: async (buffer) => (await json('POST', '/git/blobs', { content: buffer.toString('base64'), encoding: 'base64' })).sha
  };
}

function getStorage(env = process.env) {
  if (env.CMS_LOCAL_DIR && !env.VERCEL) return localStorage(env.CMS_LOCAL_DIR);
  const { GITHUB_TOKEN: token, GITHUB_REPO: repo } = env;
  if (!token || !/^[\w.-]+\/[\w.-]+$/.test(repo || '')) {
    throw new SaveError(501, 'Saving is not set up yet. Add GITHUB_TOKEN and GITHUB_REPO in Vercel (see docs/ADMIN_PANEL.md).');
  }
  return githubStorage({ token, repo, branch: env.GITHUB_BRANCH || 'main' });
}

module.exports = { getStorage, SaveError, CONFLICT };
