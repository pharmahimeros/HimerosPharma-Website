// The admin panel's API. Used by /admin. Setup: docs/ADMIN_PANEL.md
//
// GET  /api/admin?action=session
// GET  /api/admin?action=load&section=products
// GET  /api/admin?action=image&path=assets/...   images saved but not live yet
// POST /api/admin  { action: login | logout | upload | preview | save, ... }

const auth = require('./_cms/auth');
const site = require('./_cms/site');
const { getStorage, SaveError } = require('./_cms/storage');
const { IMAGE } = require('./_cms/schema');

const MAX_IMAGE = 3 * 1024 * 1024;
const FOLDERS = { products: 'assets/products', segments: 'assets/segments', blogs: 'assets/blog', books: 'assets/pages', covers: 'assets/events' };
const TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };

function imageType(b) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

const slugify = (v) => String(v || '').toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

// Images are cached by browsers for a year, so every upload gets a new name.
async function upload(storage, { folder, event, name, data }) {
  // Event folders keep the "event-" prefix: "inhouse" would clash with the older "Inhouse" on Windows.
  const dir = folder === 'gallery' ? /^event-[a-z0-9-]+$/.test(event || '') && `assets/gallery/${slugify(event)}` : Object.hasOwn(FOLDERS, folder) && FOLDERS[folder];
  if (!dir) throw new SaveError(400, 'Unknown image folder.');
  const buffer = Buffer.from(String(data || ''), 'base64');
  const ext = imageType(buffer);
  if (!ext) throw new SaveError(400, 'That file is not a JPG, PNG or WebP image.');
  if (buffer.length > MAX_IMAGE) throw new SaveError(413, 'That image is too large. Use one under 3 MB.');
  const sha = await storage.putBlob(buffer);
  return { path: `${dir}/${slugify(name) || 'image'}-${sha.slice(0, 8)}.${ext}`, sha };
}

// Blocks requests sent by other websites.
function sameOrigin(req) {
  const origin = req.headers.origin;
  try { return !origin || new URL(origin).host === req.headers.host; } catch { return false; }
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!['GET', 'POST'].includes(req.method)) return res.status(405).json({ ok: false, error: 'Not allowed.' });
    const post = req.method === 'POST';
    const input = (post ? req.body : req.query) || {};
    if (post && (!sameOrigin(req) || !/^application\/json\b/i.test(req.headers['content-type'] || ''))) {
      return res.status(403).json({ ok: false, error: 'Request refused.' });
    }

    if (post && input.action === 'login') {
      const result = auth.signIn(req, input.password);
      if (result.error) return res.status(result.status).json({ ok: false, error: result.error });
      res.setHeader('Set-Cookie', result.cookie);
      return res.status(200).json({ ok: true });
    }
    if (post && input.action === 'logout') {
      res.setHeader('Set-Cookie', auth.signOutCookie());
      return res.status(200).json({ ok: true });
    }
    if (!auth.isSignedIn(req)) return res.status(401).json({ ok: false, error: 'Please sign in.' });

    const storage = getStorage();
    if (post) {
      if (input.action === 'upload') return res.status(200).json({ ok: true, ...(await upload(storage, input)) });
      if (input.action === 'preview') return res.status(200).json({ ok: true, html: await site.preview(storage, input.section, input.item) });
      if (input.action === 'save') return res.status(200).json({ ok: true, ...(await site.save(storage, input.section, input.doc, input.version, input.uploads)) });
    } else {
      if (input.action === 'session') return res.status(200).json({ ok: true, mode: storage.mode, footerSegments: site.FOOTER_SEGMENTS });
      if (input.action === 'load') return res.status(200).json({ ok: true, ...(await site.load(await storage.open(), input.section)) });
      if (input.action === 'image' && IMAGE.test(input.path || '')) {
        const file = await (await storage.open()).readFile(input.path);
        if (!file) return res.status(404).json({ ok: false, error: 'Not found.' });
        res.setHeader('Content-Type', TYPES[input.path.split('.').pop().toLowerCase()]);
        res.statusCode = 200;
        return res.end(file);
      }
    }
    return res.status(400).json({ ok: false, error: 'Unknown request.' });
  } catch (err) {
    if (err instanceof SaveError) return res.status(err.status).json({ ok: false, error: err.message });
    console.error('Admin request failed', err);
    return res.status(500).json({ ok: false, error: 'Something went wrong. Nothing was saved.' });
  }
};
