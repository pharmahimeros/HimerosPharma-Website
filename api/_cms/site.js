// Works out which files a change touches, and saves them together.

const crypto = require('crypto');
const R = require('./render');
const { DOCS } = require('./schema');
const { SaveError, CONFLICT } = require('./storage');
const { DOMAIN } = require('./seo');

// These three are linked from the footer of every page.
const FOOTER_SEGMENTS = ['segment-andrology', 'segment-nephrology', 'segment-gynecology'];

const SECTIONS = {
  products: { items: 'products', label: 'product', page: R.productPage, lists: { 'products.html': R.productsPage, 'index.html': R.homeProducts } },
  blogs: { items: 'posts', label: 'article', page: R.blogPage, lists: { 'blog.html': R.blogList, 'index.html': R.homeBlogs } },
  segments: { items: 'segments', label: 'segment', page: R.segmentPage, lists: { 'segment.html': R.segmentList, 'index.html': R.homeSegments } },
  gallery: { items: 'events', label: 'event', page: R.eventPage, lists: { 'gallery.html': R.galleryPage } },
  books: { items: 'books', label: 'book', lists: { 'books.html': R.booksPage } }
};

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const contentFile = (section) => `content/${section}.json`;
const lf = (s) => s.replace(/\r\n/g, '\n');
const versionOf = (json) => crypto.createHash('sha1').update(lf(json)).digest('hex');

// Runs `edit` on clean text, then puts back the file's own byte order mark and line endings.
function editFile(raw, edit) {
  const bom = raw.startsWith('\uFEFF') ? '\uFEFF' : '';
  const out = edit(lf(raw.slice(bom.length)));
  return bom + (raw.includes('\r\n') ? out.replace(/\n/g, '\r\n') : out);
}

function getSection(name) {
  if (!Object.hasOwn(SECTIONS, name)) throw new SaveError(400, 'Unknown section.');
  return SECTIONS[name];
}

async function load(store, section) {
  getSection(section);
  const json = await store.readText(contentFile(section));
  if (json === null) throw new SaveError(500, `${contentFile(section)} is missing.`);
  return { doc: JSON.parse(json), version: versionOf(json) };
}

// Some pages use slightly different wording in one place (a shorter title on a
// card, for example). When the main value changes and that wording was left
// alone, it is dropped so the new value shows everywhere.
const FOLLOWS = {
  products: { name: ['metaTitle', 'logoAlt'], image: ['shareImage'], tags: ['cardTags'] },
  blogs: { title: ['metaTitle', 'cardTitle', 'shortTitle'], date: ['cardDate'], cover: ['shareImage', 'coverAlt', 'pageCoverAlt'] },
  segments: { name: ['metaTitle', 'crumb', 'imageAlt', 'cardAlt'], image: ['cardImage', 'shareImage'], icon: ['homeIcon'] },
  gallery: { title: ['metaTitle', 'caption', 'coverAlt'] },
  books: { title: ['imageAlt'] }
};
const PLACES = {
  products: (doc) => [[doc.home, { subtitle: ['text'] }], ...doc.categories.flatMap((c) => c.groups.map((g) => [g.products, { name: ['name'], cardText: ['text'] }]))],
  blogs: (doc) => [[doc.home, { title: ['title'], date: ['date'], category: ['category', 'categoryColor'], excerpt: ['excerpt'] }]]
};

function followChanges(section, before, after, was, now) {
  const drop = (target, reference, rules) => {
    for (const [source, fields] of Object.entries(rules)) {
      if (same(was[source], now[source])) continue;
      for (const f of fields) if (reference && same(target[f], reference[f])) delete target[f];
    }
  };
  drop(now, was, FOLLOWS[section]);
  const oldPlaces = PLACES[section] ? PLACES[section](before) : [];
  if (PLACES[section]) {
    PLACES[section](after).forEach(([list, rules]) => {
      const entry = list.find((x) => x.slug === now.slug);
      const old = oldPlaces.flatMap(([l]) => l).filter((x) => x.slug === now.slug);
      if (entry) for (const reference of old) drop(entry, reference, rules);
    });
  }
  if (section === 'products' && was.name !== now.name && was.metaDescription === now.metaDescription && now.metaDescription) {
    now.metaDescription = now.metaDescription.split(was.name).join(now.name);
  }
}

const imagesIn = (value) => [...new Set(JSON.stringify(value).match(/assets\/[^"\\?#<>]+?\.(?:png|jpe?g|webp|gif)(?=["\\])/gi) || [])];

function updateSitemap(xml, { added, changed, removed, lists }, today) {
  const line = (loc, extra) => `  <url><loc>${loc}</loc><lastmod>${today}</lastmod>${extra}</url>`;
  let rows = xml.split('\n');
  const at = (slug) => rows.findIndex((r) => r.includes(`<loc>${DOMAIN}/${slug}</loc>`));
  rows = rows.filter((r) => !removed.some((slug) => r.includes(`<loc>${DOMAIN}/${slug}</loc>`)));
  for (const slug of [...changed, ...lists]) {
    const i = at(slug);
    if (i >= 0) rows[i] = rows[i].replace(/<lastmod>[^<]*<\/lastmod>/, `<lastmod>${today}</lastmod>`);
  }
  for (const slug of added) {
    if (at(slug) >= 0) continue;
    const prefix = `<loc>${DOMAIN}/${slug.split('-')[0]}-`;
    let i = rows.length - 1;
    while (i >= 0 && !rows[i].includes(prefix)) i--;
    if (i < 0) i = rows.findIndex((r) => r.includes('</urlset>')) - 1;
    rows.splice(i + 1, 0, line(`${DOMAIN}/${slug}`, '<changefreq>monthly</changefreq><priority>0.6</priority>'));
  }
  return rows.join('\n');
}

// Checks a new version of a section and lists every file that must change.
async function plan(store, section, input, version, uploads, today = new Date().toISOString().slice(0, 10)) {
  const cfg = getSection(section);
  const { doc: before, version: current } = await load(store, section);
  if (version !== current) throw new SaveError(409, CONFLICT);
  const after = DOCS[section](input);
  const oldItems = before[cfg.items];
  const newItems = after[cfg.items];

  const byId = new Map(oldItems.map((x) => [x.slug, x]));
  const added = [];
  const changed = [];
  newItems.forEach((item, i) => {
    const was = cfg.page ? byId.get(item.slug) : null;
    if (!cfg.page) {
      // Books have no page of their own, so they are matched by title or position.
      const old = oldItems.find((b) => b.title === item.title) || (oldItems.length === newItems.length ? oldItems[i] : null);
      if (old && !same(old, item)) { followChanges(section, before, after, old, item); changed.push(item); }
      if (!old) added.push(item);
    } else if (!was) added.push(item);
    else {
      followChanges(section, before, after, was, item);
      if (section === 'blogs' && !same(was, item)) item.modified = today;
      if (!same(was, item)) changed.push(item);
    }
  });
  if (section === 'blogs') added.forEach((p) => { p.modified = today; });
  const removed = cfg.page
    ? oldItems.filter((x) => !newItems.some((y) => y.slug === x.slug))
    : oldItems.filter((x) => !newItems.some((y) => y.title === x.title)).slice(0, Math.max(0, oldItems.length + added.length - newItems.length));
  for (const s of section === 'segments' ? removed : []) {
    if (FOOTER_SEGMENTS.includes(s.slug)) throw new SaveError(400, `${s.name} is linked at the bottom of every page, so it can't be deleted. You can hide it from the Segments page instead.`);
  }

  // Every new image must have been uploaded with this change.
  const known = new Set(imagesIn(before));
  const uploaded = new Map((Array.isArray(uploads) ? uploads : []).map((u) => [u && u.path, u && u.sha]));
  const files = [];
  for (const p of imagesIn(after)) {
    if (known.has(p)) continue;
    if (/^[0-9a-f]{40}$/.test(uploaded.get(p) || '')) files.push({ path: p, sha: uploaded.get(p) });
    else if (!(await store.readFile(p))) throw new SaveError(400, `The image ${p.split('/').pop()} was not uploaded. Add it again.`);
  }

  const text = new Map();
  const put = async (file, edit) => {
    const raw = await store.readText(file);
    if (raw === null) throw new SaveError(500, `${file} is missing from the site.`);
    const out = editFile(raw, edit);
    if (out !== raw) text.set(file, out);
  };
  await Promise.all([
    ...Object.entries(cfg.lists).map(([file, render]) => put(file, (html) => render(html, after))),
    ...changed.filter(() => cfg.page).map((item) => put(`${item.slug}.html`, (html) => cfg.page(html, item)))
  ]);
  if (cfg.page && added.length) {
    const template = await templatePage(store, section, before);
    for (const item of added) {
      if (await store.readFile(`${item.slug}.html`)) throw new SaveError(400, `The page address ${item.slug} is already used. Choose another one.`);
      text.set(`${item.slug}.html`, cfg.page(template, item));
    }
  }
  if (cfg.page) removed.forEach((item) => text.set(`${item.slug}.html`, null));
  if (!same(before, after)) text.set(contentFile(section), `${JSON.stringify(after, null, 2)}\n`);
  if (text.size) {
    const slugs = (list) => (cfg.page ? list.map((x) => x.slug) : []);
    await put('sitemap.xml', (xml) => updateSitemap(xml, {
      added: slugs(added), changed: slugs(changed), removed: slugs(removed),
      lists: Object.keys(cfg.lists).filter((f) => f !== 'index.html').map((f) => f.replace('.html', ''))
    }, today));
  }

  const name = (x) => x.name || x.title;
  const part = (verb, items) => (items.length ? `${verb} ${cfg.label}${items.length > 1 ? 's' : ''} ${items.slice(0, 3).map(name).join(', ')}${items.length > 3 ? ` and ${items.length - 3} more` : ''}` : '');
  const message = `Admin panel: ${[part('add', added), part('update', changed), part('delete', removed)].filter(Boolean).join('; ') || `update ${section} layout`}`;
  return { after, message, changes: [...[...text].map(([path, t]) => ({ path, text: t })), ...files] };
}

// A new page starts as a copy of an existing one, so it gets the current menu,
// footer and styles. Articles with special styling are used last.
async function templatePage(store, section, doc) {
  const items = [...doc[SECTIONS[section].items]].sort((a, b) => (a.author ? 1 : 0) - (b.author ? 1 : 0));
  for (const item of items) {
    const html = await store.readText(`${item.slug}.html`);
    if (html) return lf(html.replace(/^\uFEFF/, ''));
  }
  throw new SaveError(500, 'There is no existing page to copy the layout from.');
}

async function save(storage, section, input, version, uploads) {
  const store = await storage.open();
  const { after, message, changes } = await plan(store, section, input, version, uploads);
  if (changes.length) await store.commit(message, changes);
  return { doc: after, version: versionOf(`${JSON.stringify(after, null, 2)}\n`), changed: changes.map((c) => c.path) };
}

// The finished page for one item, without saving anything.
async function preview(storage, section, item) {
  const cfg = getSection(section);
  const store = await storage.open();
  const { doc } = await load(store, section);
  if (!cfg.page) {
    const html = await store.readText('books.html');
    return R.booksPage(lf(html.replace(/^\uFEFF/, '')), DOCS.books({ books: [item] }));
  }
  const wrap = { products: { categories: doc.categories, home: [] }, blogs: { home: [] } }[section] || {};
  if (section === 'products') wrap.categories = doc.categories.map((c) => ({ ...c, groups: [] }));
  const clean = DOCS[section]({ ...wrap, [cfg.items]: [item] })[cfg.items][0];
  const own = await store.readText(`${clean.slug}.html`);
  const html = own && doc[cfg.items].some((x) => x.slug === clean.slug) ? lf(own.replace(/^\uFEFF/, '')) : await templatePage(store, section, doc);
  return cfg.page(html, clean);
}

module.exports = { load, save, plan, preview, FOOTER_SEGMENTS };
