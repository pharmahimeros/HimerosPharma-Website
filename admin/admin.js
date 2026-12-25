// The admin panel's screens: lists, forms and saving.
// Each section is one document (content/*.json). A form edits a copy of one
// item; saving sends the whole document back and the server updates the pages.

import { h, api, toast, dialog, confirmBox, slugify, thumb, uploads, imageUrl, uploadImage, chooseFiles } from './ui.js';
import { createEditor, SECTION_BLOCKS } from './editor.js';

const COLORS = { brand: 'Blue', green: 'Green', purple: 'Purple', pink: 'Pink', red: 'Red', amber: 'Amber', teal: 'Teal', blue: 'Light blue', cyan: 'Cyan', emerald: 'Emerald', lime: 'Lime', rose: 'Rose', fuchsia: 'Fuchsia', indigo: 'Indigo', yellow: 'Yellow', orange: 'Orange', gray: 'Grey' };
const SEGMENT_ICONS = { users: 'People', heart: 'Heart', droplets: 'Drops', 'heart-pulse': 'Heartbeat', activity: 'Pulse line', baby: 'Baby', pill: 'Pill', stethoscope: 'Stethoscope', microscope: 'Microscope', brain: 'Brain', bone: 'Bone', shield: 'Shield', 'circle-dot': 'Circle' };
const EVENT_ICONS = { calendar: 'Calendar', 'calendar-days': 'Calendar with days', 'calendar-clock': 'Calendar with clock', users: 'People', 'user-check': 'Person', stethoscope: 'Stethoscope', 'map-pin': 'Map pin', building: 'Building', mic: 'Microphone', award: 'Award' };
const BOOK_THEMES = { 'from-slate-900 via-brand-900 to-blue-950': 'Navy', 'from-emerald-950 via-green-900 to-teal-950': 'Green', 'from-blue-950 via-indigo-900 to-slate-900': 'Indigo', 'from-indigo-950 via-slate-900 to-purple-950': 'Purple', 'from-teal-950 via-emerald-900 to-slate-950': 'Teal' };

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const longDate = (iso) => new Date(`${iso}T00:00`).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });

const SEARCH_FIELDS = [
  { key: 'metaTitle', label: 'Title in Google', hint: 'Leave empty to use the normal title.' },
  { key: 'metaDescription', label: 'Description in Google', type: 'textarea', rows: 2, hint: 'One or two sentences, up to about 160 characters.' }
];

const SECTIONS = {
  products: {
    title: 'Products', one: 'product', items: 'products', prefix: 'product-',
    name: (x) => x.name, image: (x) => x.image, sub: (x) => x.cardText,
    blank: () => ({ slug: '', name: '', image: '', tags: [{ label: 'Andrology', color: 'brand' }], subtitle: '', cardText: '', description: '', composition: '', packaging: '', usage: '', dosage: '', sideEffects: '' }),
    groups: [
      ['Product', [
        { key: 'name', label: 'Product name', required: true },
        { key: 'image', label: 'Product image', type: 'image', required: true, folder: 'products', max: 1000, centre: true, hint: 'Used on the product cards and the product page. Images with a transparent background are centred automatically.' },
        { key: 'logo', label: 'Name logo', type: 'image', folder: 'products', max: 800, clear: true, hint: 'Shown on the product page in place of the name. If you rename the product, replace or remove this too.' },
        { key: 'tags', label: 'Labels', type: 'tags', required: true, max: 4 }
      ]],
      ['Where it appears', [{ key: 'places', type: 'places' }]],
      ['Details', [
        { key: 'subtitle', label: 'Short line under the name', required: true },
        { key: 'cardText', label: 'Text on the product card', required: true, hint: 'For example: BPH / LUTS Management · 1*10 Tablets/Strip' },
        { key: 'description', label: 'Description', type: 'textarea', rows: 5, hint: 'Leave an empty line to start a new paragraph.' },
        { key: 'composition', label: 'Composition', type: 'textarea', rows: 3 },
        { key: 'packaging', label: 'Packaging' },
        { key: 'usage', label: 'Usage', type: 'textarea', rows: 2 },
        { key: 'dosage', label: 'Dosage', type: 'textarea', rows: 2 },
        { key: 'sideEffects', label: 'Side effects', type: 'textarea', rows: 3 }
      ]],
      ['Google search', SEARCH_FIELDS, true]
    ]
  },
  segments: {
    title: 'Segments', one: 'segment', items: 'segments', prefix: 'segment-',
    name: (x) => x.name, image: (x) => x.cardImage || x.image, sub: (x) => x.badge, hidden: (x) => !x.listed,
    blank: () => ({ slug: '', listed: true, name: '', eyebrow: '', intro: '', image: '', badge: '', icon: 'heart-pulse', color: 'brand', body: SECTION_BLOCKS.text + SECTION_BLOCKS.cards }),
    groups: [
      ['Segment', [
        { key: 'name', label: 'Segment name', required: true },
        { key: 'image', label: 'Main image', type: 'image', required: true, folder: 'segments', max: 1400, hint: 'Used on the segment card and at the top of the page.' },
        { key: 'intro', label: 'Introduction', type: 'textarea', rows: 3, required: true },
        { key: 'eyebrow', label: 'Small heading above the name', required: true, hint: 'For example: Men’s & Sexual Health' },
        { key: 'badge', label: 'Label on the card', required: true, hint: 'For example: Kidney Care' },
        { key: 'icon', label: 'Icon on the card', type: 'select', options: SEGMENT_ICONS },
        { key: 'color', label: 'Button colour', type: 'select', options: { brand: 'Blue', green: 'Green' } },
        { key: 'listed', label: 'Show on the Segments page and home page', type: 'checkbox' }
      ]],
      ['Page content', [{ key: 'body', type: 'body' }]],
      ['Google search', SEARCH_FIELDS, true]
    ]
  },
  blogs: {
    title: 'Blogs', one: 'article', items: 'posts', prefix: 'blog-', newFirst: true,
    name: (x) => x.title, image: (x) => x.cover, sub: (x) => `${x.category} · ${x.date}`, hidden: (x) => !x.listed,
    blank: () => ({ slug: '', listed: true, title: '', category: '', categoryColor: 'brand', published: today(), date: longDate(today()), cover: '', showCover: true, excerpt: '', body: '<p>Write your article here.</p>' }),
    groups: [
      ['Article', [
        { key: 'title', label: 'Title', required: true },
        { key: 'cover', label: 'Cover image', type: 'image', required: true, folder: 'blogs', max: 1400 },
        { key: 'showCover', label: 'Show the cover image at the top of the article', type: 'checkbox' },
        { key: 'excerpt', label: 'Short summary', type: 'textarea', rows: 2, required: true, hint: 'Shown on the blog card.' },
        { key: 'category', label: 'Category', required: true },
        { key: 'categoryColor', label: 'Category colour', type: 'select', options: COLORS },
        { key: 'published', label: 'Publish date', type: 'date', required: true, onset: (item) => { if (item.published) item.date = longDate(item.published); } },
        { key: 'date', label: 'Date shown to readers', required: true },
        { key: 'listed', label: 'Show on the Blog page', type: 'checkbox' },
        { key: 'home', label: 'Show on the home page', type: 'home' }
      ]],
      ['Text', [{ key: 'body', type: 'body' }]],
      ['Author', [{ key: 'author', type: 'author' }]],
      ['Google search', SEARCH_FIELDS, true]
    ]
  },
  books: {
    title: 'Books', one: 'book', items: 'books',
    name: (x) => x.title, image: (x) => x.image, sub: (x) => `${x.publisher} · ${x.edition}`,
    blank: () => ({ title: '', publisher: '', edition: '', image: '', theme: Object.keys(BOOK_THEMES)[0], tags: [{ label: '', color: 'brand' }], summary: '', description: '', audience: '', highlights: [] }),
    groups: [
      ['Book', [
        { key: 'title', label: 'Title', required: true },
        { key: 'image', label: 'Cover image', type: 'image', required: true, folder: 'books', max: 900 },
        { key: 'publisher', label: 'Publisher', required: true },
        { key: 'edition', label: 'Edition', required: true },
        { key: 'theme', label: 'Background behind the cover', type: 'select', options: BOOK_THEMES },
        { key: 'tags', label: 'Labels', type: 'tags', required: true, max: 4 }
      ]],
      ['Details', [
        { key: 'summary', label: 'Short summary', type: 'textarea', rows: 3, required: true, hint: 'Shown on the book card.' },
        { key: 'description', label: 'Full description', type: 'textarea', rows: 5, required: true, hint: 'Shown after clicking View Details.' },
        { key: 'highlights', label: 'Key highlights', type: 'lines', rows: 4, required: true, hint: 'One per line.' },
        { key: 'audience', label: 'Who it is for', type: 'textarea', rows: 2, required: true }
      ]]
    ]
  },
  gallery: {
    title: 'Gallery', one: 'event', items: 'events', prefix: 'event-', newFirst: true,
    name: (x) => x.cardTitle || x.title, image: (x) => x.cover, sub: (x) => `${x.when} · ${x.photos.length} photo${x.photos.length === 1 ? '' : 's'}`,
    blank: () => ({ slug: '', title: '', when: '', cover: '', icon: 'calendar', color: 'brand', photos: [] }),
    groups: [
      ['Event', [
        { key: 'title', label: 'Event title', required: true, hint: 'Shown at the top of the event page.' },
        { key: 'cardTitle', label: 'Title on the gallery card', hint: 'Leave empty to use the event title.' },
        { key: 'when', label: 'Place and date', required: true, hint: 'For example: Jaipur, 18th - 20th Sept, 2026' },
        { key: 'cover', label: 'Thumbnail', type: 'image', required: true, folder: 'covers', max: 1200, hint: 'Shown on the gallery card. Wide images fit best.' },
        { key: 'icon', label: 'Icon on the card', type: 'select', options: EVENT_ICONS },
        { key: 'color', label: 'Button colour', type: 'select', options: { brand: 'Blue', green: 'Green' } }
      ]],
      ['Photos', [{ key: 'photos', type: 'photos' }]],
      ['Google search', SEARCH_FIELDS, true]
    ]
  }
};

const main = document.getElementById('main');
const nav = document.getElementById('nav');
const state = { mode: '', footerSegments: [], docs: {}, dirty: false, leaving: false };

const clone = (v) => structuredClone(v);
const go = (hash) => { state.dirty = false; if (location.hash === hash) route(); else location.hash = hash; };
const savedMessage = () => (state.mode === 'local' ? 'Saved on this computer.' : 'Saved. The website updates in about a minute.');

async function load(section, fresh = false) {
  if (!state.docs[section] || fresh) {
    const { doc, version } = await api('GET', { action: 'load', section });
    state.docs[section] = { doc, version };
  }
  return state.docs[section].doc;
}

async function save(section, doc) {
  const used = JSON.stringify(doc);
  const pending = [...uploads].filter(([path]) => used.includes(path)).map(([path, { sha }]) => ({ path, sha }));
  try {
    const res = await api('POST', { action: 'save', section, doc, version: state.docs[section].version, uploads: pending });
    state.docs[section] = { doc: res.doc, version: res.version };
    toast(res.changed.length ? savedMessage() : 'Nothing to save: no changes were made.');
    return true;
  } catch (err) {
    toast(err.message, 'error');
    return false;
  }
}

// ---------- List ----------

const PLACE_ANY = '';
function listScreen(section, doc) {
  const cfg = SECTIONS[section];
  let working = clone(doc);
  let query = '';
  let place = PLACE_ANY;
  const rows = h('ul', { class: 'rows' });
  const bar = h('div', { class: 'savebar', hidden: true }, h('span', {}, 'The order has changed.'),
    h('button', { type: 'button', class: 'btn', onclick: () => go(`#/${section}`) }, 'Cancel'),
    h('button', { type: 'button', class: 'btn primary', onclick: async (e) => { e.target.disabled = true; if (await save(section, working)) go(`#/${section}`); e.target.disabled = false; } }, 'Save order'));
  const move = (i, step) => {
    const list = working[cfg.items];
    [list[i], list[i + step]] = [list[i + step], list[i]];
    state.dirty = true;
    bar.hidden = false;
    draw();
    rows.children[i + step]?.querySelector(step < 0 ? '.up' : '.down')?.focus();
  };
  const home = new Set((working.home || []).map((x) => x.slug));
  const placeOf = (slug) => (working.categories || []).flatMap((c) => c.groups.filter((g) => g.products.some((p) => p.slug === slug)).map((g) => `${c.id}/${g.id}`));
  const draw = () => {
    const list = working[cfg.items];
    const filtered = Boolean(query || place);
    rows.replaceChildren(...list.map((item, i) => {
      if (query && !`${cfg.name(item)} ${cfg.sub(item)}`.toLowerCase().includes(query)) return null;
      if (place && !placeOf(item.slug).some((p) => p.startsWith(place))) return null;
      const link = `#/${section}/${item.slug || i}`;
      return h('li', { class: 'row' },
        h('a', { class: 'row-main', href: link }, thumb(cfg.image(item), { class: 'row-img' }),
          h('span', { class: 'row-text' }, h('strong', {}, cfg.name(item)), h('small', {}, cfg.sub(item))),
          h('span', { class: 'row-tags' }, home.has(item.slug) && h('span', { class: 'chip' }, 'Home page'), cfg.hidden?.(item) && h('span', { class: 'chip grey' }, 'Hidden'))),
        h('span', { class: 'row-move' },
          h('button', { type: 'button', class: 'up', 'aria-label': `Move ${cfg.name(item)} up`, title: 'Move up', disabled: filtered || i === 0, onclick: () => move(i, -1) }, '↑'),
          h('button', { type: 'button', class: 'down', 'aria-label': `Move ${cfg.name(item)} down`, title: 'Move down', disabled: filtered || i === list.length - 1, onclick: () => move(i, 1) }, '↓')));
    }).filter(Boolean));
    if (!rows.children.length) rows.append(h('li', { class: 'empty' }, 'Nothing matches your search.'));
  };
  draw();
  const count = doc[cfg.items].length;
  main.replaceChildren(
    h('header', { class: 'page-head' }, h('div', {}, h('h1', {}, cfg.title), h('p', {}, `${count} ${count === 1 ? cfg.one : `${cfg.one}s`}`)),
      h('div', { class: 'actions' }, section === 'products' && h('a', { class: 'btn', href: '#/products/sections' }, 'Product sections'), h('a', { class: 'btn primary', href: `#/${section}/new` }, `Add ${cfg.one}`))),
    h('div', { class: 'filters' },
      h('input', { type: 'search', placeholder: `Search ${cfg.title.toLowerCase()}`, 'aria-label': `Search ${cfg.title.toLowerCase()}`, oninput: (e) => { query = e.target.value.trim().toLowerCase(); draw(); } }),
      doc.categories && h('select', { 'aria-label': 'Filter by section', onchange: (e) => { place = e.target.value; draw(); } },
        h('option', { value: PLACE_ANY }, 'All sections'),
        doc.categories.map((c) => h('optgroup', { label: c.label }, h('option', { value: `${c.id}/` }, `All ${c.label}`), c.groups.map((g) => h('option', { value: `${c.id}/${g.id}` }, g.title)))))),
    rows, bar);
}

// ---------- Form fields ----------

let fieldId = 0;
const labelled = (field, control, extra) => {
  const id = control.id || (control.id = `f${++fieldId}`);
  return h('div', { class: 'field' }, field.label && h('label', { for: id }, field.label, field.required ? '' : h('em', {}, ' (optional)')), control, extra, field.hint && h('small', {}, field.hint));
};

// ctx: { item, section, doc, isNew, touch(key), redraw(key) }
const FIELDS = {
  text(f, ctx) {
    const input = h('input', { type: f.type === 'date' ? 'date' : 'text', value: ctx.item[f.key] || '', oninput: () => { ctx.item[f.key] = input.value; f.onset?.(ctx.item); ctx.touch(f.key); } });
    return labelled(f, input);
  },
  date: (f, ctx) => FIELDS.text(f, ctx),
  textarea(f, ctx) {
    const input = h('textarea', { rows: f.rows || 3, oninput: () => { ctx.item[f.key] = input.value; ctx.touch(f.key); } });
    input.value = ctx.item[f.key] || '';
    return labelled(f, input);
  },
  lines(f, ctx) {
    const input = h('textarea', { rows: f.rows || 3, oninput: () => { ctx.item[f.key] = input.value.split('\n').map((x) => x.trim()).filter(Boolean); ctx.touch(f.key); } });
    input.value = (ctx.item[f.key] || []).join('\n');
    return labelled(f, input);
  },
  select(f, ctx) {
    const value = ctx.item[f.key];
    const options = value in f.options ? f.options : { [value]: value, ...f.options };
    const input = h('select', { onchange: () => { ctx.item[f.key] = input.value; ctx.touch(f.key); } }, Object.entries(options).map(([v, name]) => h('option', { value: v, selected: v === value }, name)));
    return labelled({ ...f, required: true }, input);
  },
  checkbox(f, ctx) {
    const input = h('input', { type: 'checkbox', checked: Boolean(ctx.item[f.key]), onchange: () => { ctx.item[f.key] = input.checked; ctx.touch(f.key); } });
    return h('label', { class: 'check' }, input, h('span', {}, f.label));
  },
  home(f, ctx) {
    const input = h('input', { type: 'checkbox', checked: ctx.home, onchange: () => { ctx.home = input.checked; ctx.touch(f.key); } });
    return h('label', { class: 'check' }, input, h('span', {}, f.label));
  },
  image(f, ctx) {
    const box = h('div', { class: 'image-box' });
    const draw = () => {
      const path = ctx.item[f.key];
      const button = h('button', { type: 'button', class: 'btn', onclick: () => pick(button) }, path ? 'Replace image' : 'Choose image');
      box.replaceChildren(path ? thumb(path) : h('span', { class: 'no-image' }, 'No image yet'),
        h('div', { class: 'image-actions' }, button, f.clear && path && h('button', { type: 'button', class: 'btn', onclick: () => { ctx.item[f.key] = ''; ctx.touch(f.key); draw(); } }, 'Remove')));
    };
    const pick = async (button) => {
      const [file] = await chooseFiles();
      if (!file) return;
      button.disabled = true;
      button.textContent = 'Uploading…';
      try { ctx.item[f.key] = await uploadImage(file, { folder: f.folder, max: f.max, centre: f.centre }); ctx.touch(f.key); } catch (err) { toast(err.message, 'error'); }
      draw();
    };
    ctx.redraw[f.key] = draw;
    draw();
    return h('div', { class: 'field' }, h('span', { class: 'label' }, f.label, f.required ? '' : h('em', {}, ' (optional)')), box, f.hint && h('small', {}, f.hint));
  },
  tags(f, ctx) {
    const box = h('div', { class: 'tags' });
    const draw = () => {
      const tags = ctx.item[f.key];
      box.replaceChildren(...tags.map((tag, i) => {
        const label = h('input', { type: 'text', value: tag.label, 'aria-label': `Label ${i + 1}`, oninput: () => { tag.label = label.value; ctx.touch(f.key); } });
        const color = h('select', { 'aria-label': `Colour of label ${i + 1}`, onchange: () => { tag.color = color.value; delete tag.shade; ctx.touch(f.key); } }, Object.entries(COLORS).map(([v, n]) => h('option', { value: v, selected: v === tag.color }, n)));
        return h('div', { class: 'tag' }, label, color, h('button', { type: 'button', class: 'btn small', disabled: tags.length === 1, 'aria-label': `Remove label ${i + 1}`, onclick: () => { tags.splice(i, 1); ctx.touch(f.key); draw(); } }, 'Remove'));
      }), tags.length < f.max && h('button', { type: 'button', class: 'btn small', onclick: () => { tags.push({ label: '', color: 'brand' }); ctx.touch(f.key); draw(); box.querySelectorAll('input')[tags.length - 1].focus(); } }, 'Add label'));
    };
    draw();
    return h('div', { class: 'field' }, h('span', { class: 'label' }, f.label), box);
  },
  places(f, ctx) {
    const check = (label, on, change) => { const input = h('input', { type: 'checkbox', checked: on, onchange: () => { change(input.checked); ctx.touch(f.key); } }); return h('label', { class: 'check' }, input, h('span', {}, label)); };
    return h('div', { class: 'field' },
      h('p', { class: 'note' }, 'Every product is listed under All Products. Tick the other places it should appear.'),
      ctx.doc.categories.map((c) => h('fieldset', {}, h('legend', {}, c.label), c.groups.map((g) => { const id = `${c.id}/${g.id}`; return check(g.title, ctx.places.has(id), (on) => (on ? ctx.places.add(id) : ctx.places.delete(id))); }))),
      h('fieldset', {}, h('legend', {}, 'Home page'), check('Featured products', ctx.home, (on) => { ctx.home = on; })));
  },
  author(f, ctx) {
    const box = h('div', {});
    const inner = { ...ctx, item: ctx.item.author || {}, touch: () => ctx.touch('author') };
    const draw = () => box.replaceChildren(...(ctx.item.author ? [
      { key: 'name', label: 'Name', required: true }, { key: 'photo', label: 'Photo', type: 'image', folder: 'blogs', max: 600, clear: true }, { key: 'role', label: 'Qualification or title' },
      { key: 'position', label: 'Position' }, { key: 'bio', label: 'About the author', type: 'textarea', rows: 5, hint: 'Leave an empty line to start a new paragraph.' }
    ].map((x) => FIELDS[x.type || 'text'](x, inner)) : []));
    const input = h('input', { type: 'checkbox', checked: Boolean(ctx.item.author), onchange: () => { if (input.checked) ctx.item.author = inner.item; else delete ctx.item.author; ctx.touch('author'); draw(); } });
    draw();
    return h('div', {}, h('label', { class: 'check' }, input, h('span', {}, 'Show an author box on this article')), box);
  },
  photos(f, ctx) {
    const grid = h('div', { class: 'photos' });
    const status = h('span', { class: 'note', role: 'status' });
    const photos = ctx.item.photos;
    const draw = () => {
      grid.replaceChildren(...photos.map((path, i) => h('figure', {}, thumb(path, { alt: `Photo ${i + 1}` }),
        h('figcaption', {},
          h('button', { type: 'button', title: 'Move earlier', 'aria-label': `Move photo ${i + 1} earlier`, disabled: i === 0, onclick: () => swap(i, i - 1) }, '←'),
          h('button', { type: 'button', title: 'Move later', 'aria-label': `Move photo ${i + 1} later`, disabled: i === photos.length - 1, onclick: () => swap(i, i + 1) }, '→'),
          h('button', { type: 'button', onclick: () => { ctx.item.cover = path; ctx.redraw.cover(); ctx.touch('cover'); toast('This photo is now the thumbnail.'); } }, 'Thumbnail'),
          h('button', { type: 'button', class: 'red', 'aria-label': `Remove photo ${i + 1}`, onclick: () => { photos.splice(i, 1); ctx.touch(f.key); draw(); } }, 'Remove')))));
      status.textContent = photos.length ? `${photos.length} photo${photos.length === 1 ? '' : 's'}` : 'No photos yet.';
    };
    const swap = (a, b) => { [photos[a], photos[b]] = [photos[b], photos[a]]; ctx.touch(f.key); draw(); };
    const add = h('button', { type: 'button', class: 'btn', onclick: async () => {
      const slug = ctx.slug();
      if (!slug) return toast('Type the event title first.', 'error');
      const files = await chooseFiles(true);
      add.disabled = true;
      ctx.busy(1);
      let failed = 0;
      for (const [i, file] of files.entries()) {
        status.textContent = `Uploading ${i + 1} of ${files.length}…`;
        try {
          const path = await uploadImage(file, { folder: 'gallery', event: slug, max: 1600 });
          if (!photos.includes(path)) photos.push(path);
          ctx.touch(f.key);
        } catch (err) { failed++; toast(err.message, 'error'); }
      }
      ctx.busy(-1);
      add.disabled = false;
      draw();
      if (files.length && !failed) toast(`${files.length} photo${files.length === 1 ? '' : 's'} added. Save to publish.`);
    } }, 'Add photos');
    draw();
    return h('div', { class: 'field' }, h('div', { class: 'photo-head' }, add, status), grid);
  },
  body(f, ctx) {
    const box = h('div', { class: 'editor-box' }, h('p', { class: 'note' }, 'Loading the editor…'));
    // The server draws a page around the text, so gaps in a new item are filled in here only.
    const image = 'assets/pages/hero-kidney.jpg';
    const filler = ctx.section === 'blogs'
      ? { title: 'x', category: 'x', date: 'x', excerpt: 'x', cover: image, published: today(), categoryColor: 'brand' }
      : { name: 'x', eyebrow: 'x', intro: 'x', badge: 'x', image, icon: 'heart', color: 'brand' };
    const item = { ...filler, slug: ctx.item.slug || `${SECTIONS[ctx.section].prefix}draft`, body: ctx.item.body };
    createEditor({ section: ctx.section, item, onChange: (html) => { ctx.item.body = html; ctx.touch(f.key); } })
      .then((editor) => { ctx.flush = editor.flush; box.replaceChildren(editor.element); })
      .catch((err) => box.replaceChildren(h('p', { class: 'error' }, err.message)));
    return box;
  }
};

// ---------- Edit screen ----------

function editScreen(section, doc, key) {
  const cfg = SECTIONS[section];
  const isNew = key === 'new';
  const list = doc[cfg.items];
  const index = isNew ? -1 : cfg.prefix ? list.findIndex((x) => x.slug === key) : Number(key);
  if (!isNew && !list[index]) return go(`#/${section}`);

  const ctx = {
    section, doc, isNew, redraw: {}, item: isNew ? cfg.blank() : clone(list[index]),
    home: Boolean(doc.home?.some((x) => x.slug === key)),
    places: new Set((doc.categories || []).flatMap((c) => c.groups.filter((g) => g.products.some((p) => p.slug === key)).map((g) => `${c.id}/${g.id}`)))
  };
  let ownAddress = false;
  let working = 0;
  ctx.slug = () => ctx.item.slug;
  ctx.busy = (n) => { working += n; };
  ctx.touch = (field) => {
    state.dirty = true;
    if (isNew && cfg.prefix && !ownAddress && (field === 'name' || field === 'title')) {
      const s = slugify(cfg.name({ ...ctx.item, cardTitle: '' }));
      // Photos already uploaded are stored under the first address, so it stays.
      if (!ctx.item.photos?.length) { ctx.item.slug = s && cfg.prefix + s; address.value = s; }
    }
    if (field === 'published') form.querySelector('[data-key=date] input').value = ctx.item.date;
  };

  const address = h('input', { type: 'text', value: '', id: 'address', oninput: () => { ownAddress = true; const s = slugify(address.value); ctx.item.slug = s && cfg.prefix + s; state.dirty = true; }, onblur: () => { address.value = ctx.item.slug.slice(cfg.prefix.length); } });
  const form = h('div', { class: 'form' }, cfg.groups.map(([title, fields, folded]) => {
    const content = fields.map((f) => { const el = FIELDS[f.type || 'text'](f, ctx); el.dataset.key = f.key; return el; });
    if (title === cfg.groups[0][0] && isNew && cfg.prefix) content.splice(1, 0, h('div', { class: 'field' }, h('label', { for: 'address' }, 'Page address'), h('div', { class: 'address' }, h('span', {}, `himerospharma.in/${cfg.prefix}`), address), h('small', {}, 'Filled in for you. It can’t be changed after saving.')));
    return folded ? h('details', { class: 'card' }, h('summary', {}, title), content) : h('section', { class: `card${fields[0].type === 'body' ? ' wide' : ''}` }, h('h2', {}, title), content);
  }));

  // The document as it will be after saving.
  const build = () => {
    ctx.flush?.();
    const next = clone(doc);
    const item = clone(ctx.item);
    if (isNew) { if (cfg.newFirst) next[cfg.items].unshift(item); else next[cfg.items].push(item); } else next[cfg.items][index] = item;
    const { slug } = item;
    if (next.categories) {
      for (const c of next.categories) for (const g of c.groups) {
        const has = g.products.some((p) => p.slug === slug);
        const want = ctx.places.has(`${c.id}/${g.id}`);
        if (want && !has) g.products.push({ slug });
        if (!want && has) g.products = g.products.filter((p) => p.slug !== slug);
      }
    }
    if (next.home) {
      const has = next.home.some((x) => x.slug === slug);
      if (ctx.home && !has) next.home.push(section === 'products' ? { slug, tint: item.tags[0].color, badge: item.tags[0].label, badgeColor: item.tags[0].color } : { slug });
      if (!ctx.home && has) next.home = next.home.filter((x) => x.slug !== slug);
    }
    return next;
  };

  const problems = () => {
    if (working) return 'Wait until the photos have finished uploading.';
    for (const f of cfg.groups.flatMap((g) => g[1])) {
      const v = ctx.item[f.key];
      if (f.required && (!v || (Array.isArray(v) && !v.length))) return `${f.label} is empty.`;
    }
    if (ctx.item.tags?.some((t) => !t.label.trim())) return 'One of the labels is empty. Fill it in or remove it.';
    if (section === 'gallery' && !ctx.item.photos.length) return 'Add at least one photo.';
    if (isNew && cfg.prefix && !ctx.item.slug) return 'Type a page address using English letters or numbers.';
    if (isNew && list.some((x) => x.slug && x.slug === ctx.item.slug)) return `There is already a page called ${ctx.item.slug}. Change the page address.`;
    return '';
  };

  const submit = async () => {
    ctx.flush?.();
    const problem = problems();
    if (problem) return toast(problem, 'error');
    saveButton.disabled = true;
    saveButton.textContent = 'Saving…';
    const saved = await save(section, build());
    saveButton.disabled = false;
    saveButton.textContent = 'Save';
    if (saved) go(isNew && cfg.prefix ? `#/${section}/${ctx.item.slug}` : isNew ? `#/${section}` : `#/${section}/${key}`);
  };
  const remove = async () => {
    const name = cfg.name(ctx.item);
    if (!(await confirmBox(`Delete “${name}”?`, cfg.prefix ? 'Its page and every link to it on the website will be removed.' : 'It will be removed from the website.', 'Delete'))) return;
    const next = clone(doc);
    next[cfg.items].splice(index, 1);
    if (next.home) next.home = next.home.filter((x) => x.slug !== key);
    for (const c of next.categories || []) for (const g of c.groups) g.products = g.products.filter((p) => p.slug !== key);
    if (await save(section, next)) go(`#/${section}`);
  };
  const saveButton = h('button', { type: 'button', class: 'btn primary', onclick: submit }, 'Save');
  const locked = state.footerSegments.includes(key);
  main.replaceChildren(
    h('header', { class: 'page-head sticky' }, h('div', {}, h('a', { class: 'back', href: `#/${section}` }, `← ${cfg.title}`), h('h1', {}, isNew ? `Add ${cfg.one}` : cfg.name(list[index]))),
      h('div', { class: 'actions' },
        !isNew && !locked && list.length > 1 && h('button', { type: 'button', class: 'btn danger-text', onclick: remove }, 'Delete'),
        h('button', { type: 'button', class: 'btn', onclick: () => { ctx.flush?.(); const p = problems(); if (p) toast(p, 'error'); else preview(section, ctx.item); } }, 'Preview'), saveButton)),
    ...(locked ? [h('p', { class: 'note' }, 'This segment is linked at the bottom of every page, so it can’t be deleted. Untick “Show on the Segments page” to hide it.')] : []),
    form);
}

async function preview(section, item) {
  let html;
  try { ({ html } = await api('POST', { action: 'preview', section, item })); } catch (err) { return toast(err.message, 'error'); }
  // Images that are not saved yet only exist in this browser.
  for (const [path, { url }] of uploads) html = html.split(path).join(url);
  html = html.replace(/<head>/i, `<head><base href="${location.origin}/">`);
  await dialog((close) => {
    const frame = h('iframe', { title: 'Preview' });
    frame.srcdoc = html;
    const size = (label, phone) => h('button', { type: 'button', class: 'btn', onclick: () => frame.classList.toggle('phone', phone) }, label);
    return [h('div', { class: 'preview-bar' }, h('strong', {}, 'Preview. Not published yet.'), h('div', { class: 'actions' }, size('Computer', false), size('Phone', true), h('button', { type: 'button', class: 'btn primary', onclick: () => close() }, 'Close'))), frame];
  }, { class: 'preview' });
}

// ---------- Product sections ----------

function sectionsScreen(doc) {
  const working = clone(doc);
  const box = h('div', { class: 'form' });
  const touch = () => { state.dirty = true; };
  const text = (obj, key, label) => { const input = h('input', { type: 'text', value: obj[key], oninput: () => { obj[key] = input.value; touch(); } }); return labelled({ label, required: true }, input); };
  const draw = () => box.replaceChildren(...working.categories.map((c) => h('section', { class: 'card' }, h('h2', {}, c.label),
    h('div', { class: 'two' }, text(c, 'label', 'Tab name'), text(c, 'heading', 'Heading on the page')),
    c.groups.map((g, i) => {
      const swap = (j) => { [c.groups[i], c.groups[j]] = [c.groups[j], c.groups[i]]; touch(); draw(); };
      const color = h('select', { onchange: () => { g.color = g.badgeColor = g.tint = color.value; touch(); } }, Object.entries(COLORS).map(([v, n]) => h('option', { value: v, selected: v === g.color }, n)));
      return h('div', { class: 'group' },
        text(g, 'title', 'Section name'), text(g, 'badge', 'Label on its cards'), labelled({ label: 'Colour', required: true }, color),
        h('div', { class: 'group-foot' }, h('small', {}, g.products.length ? `${g.products.length} product${g.products.length === 1 ? '' : 's'}` : 'No products yet, so it stays hidden on the website'),
          h('button', { type: 'button', class: 'btn small', disabled: i === 0, 'aria-label': `Move ${g.title} up`, onclick: () => swap(i - 1) }, '↑'),
          h('button', { type: 'button', class: 'btn small', disabled: i === c.groups.length - 1, 'aria-label': `Move ${g.title} down`, onclick: () => swap(i + 1) }, '↓'),
          h('button', { type: 'button', class: 'btn small danger-text', onclick: async () => { if (g.products.length && !(await confirmBox(`Remove “${g.title}”?`, 'Its products stay on the website under All Products and any other sections they are in.', 'Remove'))) return; c.groups.splice(i, 1); touch(); draw(); } }, 'Remove')));
    }),
    h('button', { type: 'button', class: 'btn', onclick: () => { let n = c.groups.length + 1; while (c.groups.some((g) => g.id === `section-${n}`)) n++; c.groups.push({ id: `section-${n}`, title: '', badge: '', color: 'brand', badgeColor: 'brand', tint: 'brand', products: [] }); touch(); draw(); } }, 'Add section'))));
  draw();
  main.replaceChildren(
    h('header', { class: 'page-head sticky' }, h('div', {}, h('a', { class: 'back', href: '#/products' }, '← Products'), h('h1', {}, 'Product sections')),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn primary', onclick: async (e) => {
        if (working.categories.some((c) => !c.label.trim() || !c.heading.trim() || c.groups.some((g) => !g.title.trim() || !g.badge.trim()))) return toast('Every section needs a name and a label.', 'error');
        e.target.disabled = true;
        if (await save('products', working)) go('#/products/sections');
        e.target.disabled = false;
      } }, 'Save'))),
    h('p', { class: 'note' }, 'These are the headings on the Products page. To put a product in a section, open the product and tick the section.'), box);
}

// ---------- Start ----------

let current = '';
async function route() {
  if (state.dirty && location.hash !== current) {
    const target = location.hash;
    history.replaceState(null, '', current); // stay here until the answer
    if (!(await confirmBox('Leave without saving?', 'Your changes on this screen will be lost.', 'Leave'))) return;
    state.dirty = false;
    location.hash = target;
    return;
  }
  current = location.hash;
  const [, section, key] = location.hash.split('/');
  if (!Object.hasOwn(SECTIONS, section || '')) return location.replace('#/products');
  nav.replaceChildren(...Object.entries(SECTIONS).map(([id, s]) => h('a', { href: `#/${id}`, 'aria-current': id === section ? 'page' : null }, s.title)));
  main.replaceChildren(h('p', { class: 'note' }, 'Loading…'));
  try {
    // The list always shows the latest saved version.
    const doc = await load(section, !key);
    if (current !== location.hash) return;
    if (!key) listScreen(section, doc);
    else if (section === 'products' && key === 'sections') sectionsScreen(doc);
    else editScreen(section, doc, decodeURIComponent(key));
    window.scrollTo(0, 0);
  } catch (err) {
    main.replaceChildren(h('p', { class: 'error' }, err.message), h('button', { type: 'button', class: 'btn', onclick: route }, 'Try again'));
  }
}

document.getElementById('logout').addEventListener('click', async () => {
  if (state.dirty && !(await confirmBox('Sign out without saving?', 'Your changes on this screen will be lost.', 'Sign out'))) return;
  state.dirty = false;
  await api('POST', { action: 'logout' }).catch(() => {});
  location.reload();
});
window.addEventListener('beforeunload', (e) => { if (state.dirty) e.preventDefault(); });

(async () => {
  try {
    const { mode, footerSegments } = await api('GET', { action: 'session' });
    Object.assign(state, { mode, footerSegments });
    if (mode === 'local') document.querySelector('.sidebar-foot').prepend(h('p', {}, 'Editing the copy on this computer. The live website does not change until you push it.'));
    window.addEventListener('hashchange', route);
    route();
  } catch (err) {
    main.replaceChildren(h('p', { class: 'error' }, err.message));
  }
})();
