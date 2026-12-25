# Forms + Dashboard — Setup Guide (FormSubmit + Vercel, 100% free)

Every form on the website does two things at once:

1. **Emails the submission** instantly to `joshihemant3@gmail.com` via
   [FormSubmit.co](https://formsubmit.co) (free, unlimited, no account needed).
   Career applications arrive with the CV attached.
2. **Stores the submission** for the private dashboard at `/dashboard.html`,
   in a **private** Vercel Blob store (free tier). The dashboard has one tab
   per form, CSV export, and a password gate.

```
Form ──▶ FormSubmit ──▶ email alert (+ CV attached)
    └─▶ /api/submit ──▶ private Vercel Blob ──▶ /dashboard.html (password-gated)
```

## One-time setup

### 1. Deploy to Vercel

1. Push this repo to GitHub (already done — see git history).
2. Go to [vercel.com](https://vercel.com) → sign in **with GitHub**.
3. **Add New → Project → Import** `Himeros-web`.
4. Leave every setting as-is (Framework preset: *Other*, no build command) →
   **Deploy**. Your site goes live at `https://himeros-web.vercel.app`.

### 2. Turn on dashboard storage

Submissions contain personal details, so the store must be **private**. A
store's access mode can't be changed later: an existing public store has to be
replaced by a new private one.

1. In your Vercel project: **Storage tab → Create Storage → Blob → Continue** →
   set the access to **Private**.
2. Tick **Add a read-write token env var to this connection** and set
   **Custom Environment Variable Prefix** to `PRIVATE_BLOB` → **Create**.
3. Open **Settings → Environment Variables** and check there is a variable named
   exactly `PRIVATE_BLOB_READ_WRITE_TOKEN`. If Vercel gave it another name, add
   one with this name and the same value.
4. **Redeploy** once (Deployments → ⋯ → Redeploy) so the function picks up the
   token.

Until this is done, forms still arrive by email but are not saved to the
dashboard. The site never writes to a public store.

#### Moving submissions out of the old public store

Put both tokens in `.env.local`: `BLOB_READ_WRITE_TOKEN` (old store) and
`PRIVATE_BLOB_READ_WRITE_TOKEN` (new store). Then copy everything across:

```
node --env-file=.env.local scripts/migrate-submissions.js
```

Check the dashboard, then delete the public originals. This can't be undone;
each one is deleted only after its private copy has been checked:

```
node --env-file=.env.local scripts/migrate-submissions.js --delete-old
```

#### Limiting spam

`/api/submit` rejects oversized or malformed submissions but doesn't limit how
often someone can post. In **Firewall → Rules**, add a rate limit rule for the
path `/api/submit` (for example 10 requests per 10 minutes per IP). The free
plan includes one such rule.

### 3. Set the dashboard password

1. Project **Settings → Environment Variables** → add:
   - Key: `DASHBOARD_PASSWORD`
   - Value: choose a strong password
   - Environments: Production (and Preview)
2. **Redeploy** again. Done — `/dashboard.html` now works.

### 4. Activate FormSubmit (one-time, 1 minute)

Submit any form once from the live site. FormSubmit emails
joshihemant3@gmail.com an **activation link — click it**. From then on every
submission lands in the inbox forever. (Check spam the first time.)

### 5. Test

- Submit the Contact form → check Gmail + open `yoursite.vercel.app/dashboard.html`,
  enter the password, and the message should appear under **Contact**.
- Repeat for Product Enquiry and Career (attach a small test PDF).

## Daily use

- **Email** = instant notifications (reply straight from Gmail).
- **`/dashboard.html`** = searchable history, per-form tabs, CSV export.
  The password stays unlocked in the browser session only.

## Troubleshooting

| Symptom | Cause & fix |
|---|---|
| Form shows an activation message | Click the activation email FormSubmit sent to joshihemant3@gmail.com (see step 4). |
| Forms email fine, but dashboard says "storage not configured" | Blob not connected or no redeploy after connecting (step 2). |
| Dashboard says wrong password | The `DASHBOARD_PASSWORD` env var isn't set, or you typed a different one (step 3). |
| Dashboard table empty but emails work | Storage started after some submissions were emailed — those older ones only exist in Gmail. New ones will appear. |
| Changed code but nothing changed | Push to GitHub, then Deployments → Redeploy (or push again — Vercel auto-deploys every push). |

## Alternative: Google Sheets backend

A fully working Google Apps Script variant (submissions into a Google Sheet
tab per form) is kept in [`forms-backend.gs`](forms-backend.gs) — useful if you
ever prefer spreadsheet storage. The site currently does not use it.
