// Returns all stored submissions for the dashboard page.
// GET /api/submissions?key=YOUR_DASHBOARD_PASSWORD
// The password lives in the DASHBOARD_PASSWORD environment variable.
// Setup: docs/FORMS_SETUP.md

const { loadAll, privateToken, legacyToken } = require('./_store');

module.exports = async (req, res) => {
  const key = (req.query && req.query.key) || '';
  const expected = process.env.DASHBOARD_PASSWORD;
  res.setHeader('Cache-Control', 'no-store');

  if (!expected) {
    return res.status(501).json({ ok: false, error: 'DASHBOARD_PASSWORD is not set in Vercel project settings yet.' });
  }
  if (key !== expected) {
    return res.status(401).json({ ok: false, error: 'Wrong password.' });
  }
  if (!privateToken() && !legacyToken()) {
    return res.status(501).json({ ok: false, error: 'Private storage is not connected to this project yet.' });
  }

  try {
    const { submissions, unreadable } = await loadAll();
    const warnings = [];
    if (!privateToken()) warnings.push('New submissions are not being saved here: private storage is not connected yet.');
    if (unreadable) warnings.push(`${unreadable} submission(s) could not be read.`);
    return res.status(200).json({ ok: true, submissions, warnings });
  } catch (err) {
    console.error('Loading submissions failed', err);
    return res.status(500).json({ ok: false, error: 'Could not load submissions. See the Vercel function logs.' });
  }
};
