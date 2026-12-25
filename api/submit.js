// Receives form submissions from the website and stores each one as a JSON
// file in a private Vercel Blob store. Read by /api/submissions for the
// dashboard page. Setup: docs/FORMS_SETUP.md

const { isValid, save, privateToken } = require('./_store');

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'POST only' });
  }

  try {
    const { form, data } = req.body || {};
    if (!isValid(form, data)) {
      return res.status(400).json({ ok: false, error: 'Invalid payload' });
    }
    if (!privateToken()) {
      // Never fall back to the old public store. Forms still arrive by email.
      return res.status(200).json({ ok: false, error: 'storage not configured' });
    }

    await save(form, data);
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('Saving submission failed', err);
    return res.status(500).json({ ok: false, error: 'Could not save the submission.' });
  }
};
