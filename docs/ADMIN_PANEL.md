# Admin panel

Edit products, segments, blogs, books and gallery events at `/admin`, without
touching code.

| Section  | What you can do |
|----------|-----------------|
| Products | Change the name, images, labels and all details. Choose which sections it appears in and whether it is on the home page. Add, delete, reorder. **Product sections** renames, adds, reorders or removes the headings on the Products page. |
| Segments | Change the text and images, add new segments, hide or delete them. |
| Blogs    | Write, edit, hide and delete articles, with cover image and author box. |
| Books    | Add, edit, reorder and delete. |
| Gallery  | Create an event with its thumbnail and photos. Add, remove and reorder photos in any event. |

Every save updates all the pages involved: the page itself, the lists, the home
page, the Google details and the sitemap.

## Use it on this computer

1. Add this line to `.env.local`, with a password of your choice:

   ```
   ADMIN_PASSWORD=...
   ```

2. Run `node local-server.js` and open <http://localhost:3000/admin>.

Here the panel edits the files in this folder and only opens on this computer. The live website changes only
after you commit and push.

## Use it on the live website

Saving on the live site creates a commit on GitHub. Vercel then updates the
website, which takes about a minute.

1. **Push this code** to the repository Vercel deploys from. To check which one
   that is: Vercel → the project → Settings → Git.
2. **Create a GitHub token.** Sign in to GitHub with the account that owns the
   repository → Settings → Developer settings → Personal access tokens →
   Fine-grained tokens → Generate new token.
   - Repository access: **Only select repositories** → this repository
   - Permissions → Repository permissions → **Contents: Read and write**
   - Note the expiry date. Saving stops working when the token expires.
3. **Add these in Vercel** → Settings → Environment Variables (Production):

   | Name | Value |
   |------|-------|
   | `ADMIN_PASSWORD` | A long password, at least 12 characters. Use a different one from the dashboard. |
   | `GITHUB_TOKEN`   | The token from step 2 |
   | `GITHUB_REPO`    | `owner/repository`, as in the repository's address |
   | `GITHUB_BRANCH`  | Only if the live branch is not `main` |

4. **Redeploy** (Deployments → ⋯ → Redeploy), then open `/admin` on the website.
5. **Limit password guessing.** The panel locks an address out for 15 minutes
   after 5 wrong passwords, but Vercel can run several copies of it at once. In
   Vercel → Firewall, add a rate limit rule for paths starting with `/api/`:
   100 requests per 60 seconds per IP address.

Never put the password or the token in a file that is committed.

## Good to know

- **Undo:** open the commit on GitHub (they start with "Admin panel:") and
  choose Revert.
- **Before editing code on a computer**, run `git pull` to get the changes made
  in the live panel.
- **Two people at once:** if someone saved the same section first, the panel
  asks you to reload, so nothing is overwritten.
- **Images** are made smaller automatically and location data is removed.
  Replaced images stay in `assets/`, so undoing a change always works.
- **Page addresses** can't be changed after the first save, so existing links
  and Google results keep working.
- **Footer links** on every page are fixed. A new segment appears on the
  Segments page and the home page, but not in the footer. The three segments in
  the footer can be hidden, not deleted.
- Signing in lasts 8 hours. Changing `ADMIN_PASSWORD` signs everyone out.

## For developers

- `content/*.json` is the source for these pages. Editing a managed part of the
  HTML by hand is undone by the next save.
- `api/admin.js` is the API; `api/_cms/` holds login, validation, page
  rendering and storage; `admin/` is the interface.
- Menus, footers, styles and scripts are not managed. A new page copies them
  from an existing page of the same kind.
- `scripts/seo_inject.py` covers the remaining pages.
