// Visual editor for article and segment text. It shows the real page inside a
// frame, so what you see is what the site will show. Markup that isn't touched
// is kept exactly as it was.

import { h, api, askText, chooseFiles, uploadImage, uploads, imageUrl, toast } from './ui.js';

const DEFAULT_CLASS = {
  blogs: { p: '', h2: 'text-2xl font-bold text-gray-900 pt-4', h3: 'text-xl font-bold text-gray-900 pt-2', ul: 'list-disc pl-6 space-y-2', ol: 'list-decimal pl-6 space-y-2', a: 'text-brand-600 hover:text-green-600' },
  segments: { p: 'text-gray-600 leading-relaxed mb-4', h2: 'text-3xl lg:text-4xl font-bold text-brand-600 mb-4', h3: 'text-xl font-bold text-brand-600 mb-3', ul: 'list-disc pl-6 space-y-2 text-gray-600 mb-4', ol: 'list-decimal pl-6 space-y-2 text-gray-600 mb-4', a: 'text-brand-600 hover:text-green-600' }
};

const card = (n, colour, title) => `
                <div class="bg-white p-8 rounded-2xl shadow-sm border border-gray-100">
                    <div class="w-12 h-12 bg-${colour}-100 rounded-xl flex items-center justify-center mb-5"><span class="text-${colour}-600 font-bold text-lg">0${n}</span></div>
                    <h3 class="text-lg font-bold text-gray-900 mb-3">${title}</h3>
                    <p class="text-gray-600 text-sm leading-relaxed">Describe this point here.</p>
                </div>`;

export const SECTION_BLOCKS = {
  text: `
    <section class="py-16 lg:py-24 bg-white">
        <div class="max-w-7xl mx-auto px-4">
            <div class="max-w-4xl mx-auto">
                <div class="text-center mb-4">
                    <h2 class="text-3xl lg:text-4xl font-bold text-brand-600">Section heading</h2>
                </div>
                <p class="text-gray-600 leading-relaxed mb-4">Write the text here.</p>
            </div>
        </div>
    </section>
`,
  cards: `
    <section class="py-16 lg:py-24 bg-gray-50">
        <div class="max-w-7xl mx-auto px-4">
            <div class="text-center mb-14">
                <h2 class="text-2xl lg:text-3xl font-bold text-brand-600">Our approach</h2>
                <p class="text-gray-500 max-w-3xl mx-auto mt-3">Write a short introduction here.</p>
            </div>
            <div class="grid md:grid-cols-2 gap-8 max-w-5xl mx-auto">${card(1, 'brand', 'First point')}${card(2, 'green', 'Second point')}
            </div>
        </div>
    </section>
`
};

const NAMES = { SECTION: 'Section', P: 'Paragraph', H2: 'Heading', H3: 'Heading', H4: 'Heading', UL: 'List', OL: 'List', LI: 'List item', IMG: 'Image', BLOCKQUOTE: 'Quote', TABLE: 'Table', TR: 'Row' };
const PASTE_TAGS = ['P', 'H2', 'H3', 'UL', 'OL', 'LI', 'STRONG', 'EM', 'A', 'BR', 'BLOCKQUOTE'];
const SWAP = { B: 'strong', I: 'em', H1: 'h2', H4: 'h3', H5: 'h3', H6: 'h3' };
const FRAME_CSS = `
  body { background: #fff; min-height: 0; }
  [contenteditable]:focus { outline: none; }
  [data-cms-on] { outline: 2px solid #2563eb !important; outline-offset: 3px; border-radius: 3px; }
  [contenteditable] img { cursor: pointer; }
`;

// item must be complete enough for the server to draw a page around it.
export async function createEditor({ section, item, onChange }) {
  const blog = section === 'blogs';
  const { html } = await api('POST', { action: 'preview', section, item });
  const page = new DOMParser().parseFromString(html, 'text/html');
  const region = blog ? page.querySelector('.prose') : takeSegmentBody(page);
  page.querySelectorAll('script').forEach((s) => { if (!/cdn\.tailwindcss\.com/.test(s.src) && !/^\s*tailwind\.config/.test(s.textContent)) s.remove(); });
  page.querySelectorAll('meta[name], meta[property], link[rel=canonical]').forEach((m) => m.remove());
  page.head.prepend(Object.assign(page.createElement('base'), { href: `${location.origin}/` }));
  page.head.append(Object.assign(page.createElement('style'), { textContent: FRAME_CSS }));
  region.setAttribute('contenteditable', 'true');
  region.setAttribute('aria-label', blog ? 'Article text' : 'Page content');
  const holder = page.createElement('div');
  if (blog) holder.className = 'max-w-4xl mx-auto px-4 py-6';
  holder.append(region);
  page.body.className = '';
  page.body.replaceChildren(holder);

  const frame = h('iframe', { title: 'Text editor', class: 'editor-frame' });
  const loaded = new Promise((resolve) => frame.addEventListener('load', resolve, { once: true }));
  frame.srcdoc = `<!DOCTYPE html>${page.documentElement.outerHTML}`;

  let doc, root, selected = null, range = null, timer;
  const undoStack = [];
  const redoStack = [];
  let lastHtml = '';

  // ---------- content in and out ----------

  const showImages = () => root.querySelectorAll('img').forEach((img) => {
    const path = img.getAttribute('data-cms-src') || img.getAttribute('src');
    if (uploads.has(path)) { img.setAttribute('data-cms-src', path); img.src = imageUrl(path); } else {
      img.addEventListener('error', () => {
        if (!img.hasAttribute('data-cms-src') && path.startsWith('assets/')) { img.setAttribute('data-cms-src', path); img.src = `${location.origin}/api/admin?${new URLSearchParams({ action: 'image', path })}`; }
      }, { once: true });
    }
  });
  const read = () => {
    const copy = root.cloneNode(true);
    copy.querySelectorAll('[data-cms-on]').forEach((el) => el.removeAttribute('data-cms-on'));
    copy.querySelectorAll('[data-cms-src]').forEach((img) => { img.setAttribute('src', img.getAttribute('data-cms-src')); img.removeAttribute('data-cms-src'); });
    return copy.innerHTML;
  };
  const changed = () => {
    clearTimeout(timer);
    const now = read();
    if (now === lastHtml) return;
    undoStack.push(lastHtml);
    if (undoStack.length > 100) undoStack.shift();
    redoStack.length = 0;
    lastHtml = now;
    onChange(now);
  };
  const travel = (from, to) => {
    changed();
    if (!from.length) return;
    to.push(lastHtml);
    lastHtml = from.pop();
    root.innerHTML = lastHtml;
    select(null);
    showImages();
    onChange(lastHtml);
  };

  // ---------- selection ----------

  const isBlock = (el) => el.tagName in NAMES || (el.tagName === 'DIV' && (el.parentElement.classList.contains('grid') || /\bp-\d|card|box|item/.test(el.className)));
  const nameOf = (el) => NAMES[el.tagName] || (el.parentElement.classList.contains('grid') || /card/.test(el.className) ? 'Card' : 'Box');
  const ancestors = (node) => {
    const out = [];
    for (let el = node && (node.nodeType === 1 ? node : node.parentElement); el && el !== root && root.contains(el); el = el.parentElement) if (isBlock(el)) out.unshift(el);
    return out;
  };
  const crumbs = h('div', { class: 'crumbs' });
  const blockTools = h('div', { class: 'tool-group' });
  function select(el, chain) {
    root.querySelectorAll('[data-cms-on]').forEach((x) => x.removeAttribute('data-cms-on'));
    selected = el;
    const all = chain || (el ? ancestors(el) : []);
    if (el) el.setAttribute('data-cms-on', '');
    crumbs.replaceChildren(...(all.length ? all.map((x) => h('button', { type: 'button', class: x === el ? 'on' : '', onclick: () => select(x, all) }, nameOf(x))) : [h('span', {}, 'Click any text or image to edit it.')]));
    blockTools.querySelectorAll('button').forEach((b) => { b.disabled = !el || (b.dataset.only === 'image' && el.tagName !== 'IMG'); });
  }
  const keepRange = () => { const s = doc.getSelection(); if (s.rangeCount && root.contains(s.anchorNode)) range = s.getRangeAt(0).cloneRange(); };
  const restoreRange = () => {
    keepRange(); // the frame keeps its selection while a toolbar button is used
    root.focus();
    if (range && root.contains(range.startContainer)) { const s = doc.getSelection(); s.removeAllRanges(); s.addRange(range); }
  };

  // ---------- commands ----------

  // New elements get the look already used on this page, or the site's usual one.
  const classFor = (tag) => {
    const counts = {};
    root.querySelectorAll(tag).forEach((el) => { if (el.className && (!blog || el.parentElement === root)) counts[el.className] = (counts[el.className] || 0) + 1; });
    const common = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    return (blog && common && common[0]) || DEFAULT_CLASS[section][tag] || '';
  };
  const setClass = (el, tag = el.tagName.toLowerCase()) => { const c = classFor(tag); if (c) el.className = c; else el.removeAttribute('class'); };
  const tidy = () => {
    root.querySelectorAll('span[style]:not([class]), font').forEach((el) => el.replaceWith(...el.childNodes));
    root.querySelectorAll('p > ul, p > ol, p > h2, p > h3').forEach((el) => { const p = el.parentElement; p.after(el); if (!p.textContent.trim() && !p.querySelector('img')) p.remove(); });
    root.querySelectorAll('ul:not([class]), ol:not([class]), h2:not([class]), h3:not([class])').forEach((el) => { if (!el.closest('[class*=card], [class*=box], [class*=item]')) setClass(el); });
  };
  const run = (command, value) => {
    restoreRange();
    doc.execCommand(command, false, value);
    tidy();
    keepRange();
    changed();
  };
  const format = (tag) => {
    restoreRange();
    doc.execCommand('formatBlock', false, tag);
    const el = ancestors(doc.getSelection().anchorNode).pop();
    if (el && el.tagName.toLowerCase() === tag) { setClass(el); select(el); }
    keepRange();
    changed();
  };
  const link = async () => {
    keepRange();
    const current = range && (range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement).closest('a');
    if (!current && (!range || range.collapsed)) return toast('Select the words that should become a link first.', 'error');
    let url = await askText(current ? 'Edit link' : 'Add link', 'Web address (leave empty to remove the link)', current?.getAttribute('href') || '', 'Save link');
    if (url === undefined) return;
    if (url && !/^(https?:\/\/|mailto:|tel:|#|\/|[\w-]+\.html)/i.test(url)) url = `https://${url}`;
    if (current) {
      if (url) current.setAttribute('href', url); else current.replaceWith(...current.childNodes);
      return changed();
    }
    if (!url) return;
    restoreRange();
    doc.execCommand('createLink', false, url);
    root.querySelectorAll('a:not([class])').forEach((a) => { a.className = DEFAULT_CLASS[section].a; });
    changed();
  };
  const pickImage = async () => {
    const [file] = await chooseFiles();
    if (!file) return null;
    toast('Uploading image…');
    try { const path = await uploadImage(file, { folder: section, max: 1400 }); toast('Image added.'); return path; } catch (err) { toast(err.message, 'error'); return null; }
  };
  const addImage = async () => {
    const after = selected;
    const path = await pickImage();
    if (!path) return;
    const alt = await askText('Describe the image', 'Shown to people who can’t see it, and to Google', '', 'Add image');
    const img = doc.createElement('img');
    img.setAttribute('src', path);
    img.setAttribute('alt', alt || '');
    img.className = 'w-full rounded-xl';
    img.setAttribute('loading', 'lazy');
    img.setAttribute('decoding', 'async');
    const spot = after && root.contains(after) ? (after.closest('ul, ol, table') || after) : root.lastElementChild;
    if (!spot) root.append(img);
    else if (spot.tagName === 'SECTION') (spot.querySelector('.max-w-4xl, .max-w-7xl') || spot).append(img);
    else spot.after(img);
    showImages();
    select(img);
    changed();
  };
  const replaceImage = async () => {
    const img = selected;
    const path = await pickImage();
    if (!path) return;
    img.removeAttribute('data-cms-src');
    img.setAttribute('src', path);
    showImages();
    const alt = await askText('Describe the image', 'Shown to people who can’t see it, and to Google', img.alt, 'Save');
    if (alt !== undefined) img.setAttribute('alt', alt);
    changed();
  };
  // Keeps 01, 02, 03… in order when cards are added, moved or removed.
  const renumber = (grid) => {
    if (!grid || !grid.classList.contains('grid')) return;
    [...grid.children].map((c) => [...c.querySelectorAll('span')].find((s) => /^\d{2}$/.test(s.textContent.trim()))).filter(Boolean)
      .forEach((s, i) => { s.textContent = String(i + 1).padStart(2, '0'); });
  };
  const move = (step) => {
    const other = step < 0 ? selected.previousElementSibling : selected.nextElementSibling;
    if (!other) return;
    if (step < 0) other.before(selected); else other.after(selected);
    renumber(selected.parentElement);
    selected.scrollIntoView({ block: 'nearest' });
    changed();
  };
  const duplicate = () => {
    const copy = selected.cloneNode(true);
    selected.after(copy);
    renumber(copy.parentElement);
    select(copy);
    copy.scrollIntoView({ block: 'nearest' });
    changed();
  };
  const removeBlock = () => { const el = selected; const parent = el.parentElement; select(null); el.remove(); renumber(parent); if (!root.children.length && blog) root.innerHTML = '<p><br></p>'; changed(); };
  const addSection = (kind) => {
    const holderEl = doc.createElement('div');
    holderEl.innerHTML = SECTION_BLOCKS[kind];
    const el = holderEl.firstElementChild;
    const here = selected && selected.closest('section');
    if (here) here.after(el); else root.append(el);
    select(el);
    el.scrollIntoView({ block: 'center' });
    changed();
  };

  function paste(e) {
    e.preventDefault();
    const data = e.clipboardData;
    const source = data.getData('text/html');
    if (!source) return doc.execCommand('insertText', false, data.getData('text/plain'));
    const from = new DOMParser().parseFromString(source, 'text/html').body;
    const clean = (node) => {
      if (node.nodeType === 3) return doc.createTextNode(node.data.replace(/\s+/g, ' '));
      if (node.nodeType !== 1 || /^(SCRIPT|STYLE|META|LINK|TITLE|TEMPLATE|IFRAME|OBJECT)$/.test(node.tagName)) return '';
      const tag = SWAP[node.tagName] || node.tagName.toLowerCase();
      const kids = [...node.childNodes].map(clean).filter((x) => x !== '');
      if (!PASTE_TAGS.includes(tag.toUpperCase())) { const f = doc.createDocumentFragment(); f.append(...kids); return f; }
      const el = doc.createElement(tag);
      if (tag === 'a') { const url = node.getAttribute('href') || ''; if (!/^(https?:|mailto:|tel:)/i.test(url)) { const f = doc.createDocumentFragment(); f.append(...kids); return f; } el.setAttribute('href', url); el.className = DEFAULT_CLASS[section].a; }
      el.append(...kids);
      if (['p', 'h2', 'h3', 'ul', 'ol'].includes(tag)) { if (tag !== 'ul' && tag !== 'ol' && !el.textContent.trim()) return ''; setClass(el); }
      return el;
    };
    const box = doc.createElement('div');
    box.append(...[...from.childNodes].map(clean).filter((x) => x !== ''));
    doc.execCommand('insertHTML', false, box.innerHTML.trim());
    tidy();
    changed();
  }

  // ---------- toolbar ----------

  const tool = (label, title, onclick, props = {}) => h('button', { type: 'button', title, 'aria-label': title, onmousedown: (e) => e.preventDefault(), onclick, ...props }, label);
  blockTools.append(
    tool('↑', 'Move up', () => move(-1)), tool('↓', 'Move down', () => move(1)), tool('Duplicate', 'Duplicate the selected part', duplicate),
    tool('Replace image', 'Replace the selected image', replaceImage, { 'data-only': 'image' }), tool('Remove', 'Remove the selected part', removeBlock, { class: 'red' }));
  const toolbar = h('div', { class: 'toolbar' },
    h('div', { class: 'tool-group' },
      tool('Text', 'Normal text', () => format('p')), tool('Heading', 'Heading', () => format('h2')), tool('Subheading', 'Smaller heading', () => format('h3'))),
    h('div', { class: 'tool-group' },
      tool(h('b', {}, 'B'), 'Bold', () => run('bold')), tool(h('i', {}, 'I'), 'Italic', () => run('italic')), tool('Link', 'Add or edit a link', link),
      tool('• List', 'Bullet list', () => run('insertUnorderedList')), tool('1. List', 'Numbered list', () => run('insertOrderedList')), tool('Image', 'Add an image', addImage)),
    !blog && h('div', { class: 'tool-group' }, tool('+ Text section', 'Add a section with a heading and text', () => addSection('text')), tool('+ Cards section', 'Add a section with numbered cards', () => addSection('cards'))),
    h('div', { class: 'tool-group' }, tool('Undo', 'Undo', () => travel(undoStack, redoStack)), tool('Redo', 'Redo', () => travel(redoStack, undoStack))),
    h('div', { class: 'tool-row' }, crumbs, blockTools));

  const element = h('div', { class: 'editor' }, toolbar, frame);

  loaded.then(() => {
    doc = frame.contentDocument;
    root = doc.querySelector('[contenteditable]');
    doc.execCommand('defaultParagraphSeparator', false, 'p');
    doc.execCommand('styleWithCSS', false, false);
    lastHtml = read();
    showImages();
    select(null);
    doc.addEventListener('click', (e) => { if (e.target.closest('a')) e.preventDefault(); });
    root.addEventListener('mouseup', () => setTimeout(keepRange));
    root.addEventListener('click', (e) => { const chain = ancestors(e.target); select(chain[chain.length - 1] || null, chain); });
    root.addEventListener('keyup', () => { keepRange(); const chain = ancestors(doc.getSelection().anchorNode); if (chain.length && chain[chain.length - 1] !== selected) select(chain[chain.length - 1], chain); });
    root.addEventListener('paste', paste);
    root.addEventListener('drop', (e) => e.preventDefault());
    root.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(changed, 300); });
    root.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'z') { e.preventDefault(); if (e.shiftKey) travel(redoStack, undoStack); else travel(undoStack, redoStack); }
      if (key === 'y') { e.preventDefault(); travel(redoStack, undoStack); }
      if (key === 'k') { e.preventDefault(); link(); }
    });
  });

  return { element, flush: () => root && changed() };
}

// Everything between the "Segment Body" and "Footer" markers.
function takeSegmentBody(page) {
  const walker = page.createTreeWalker(page.body, NodeFilter.SHOW_COMMENT);
  while (walker.nextNode() && walker.currentNode.data.trim() !== 'Segment Body');
  const wrap = page.createElement('div');
  for (let node = walker.currentNode.nextSibling; node && !(node.nodeType === 8 && node.data.trim() === 'Footer');) { const next = node.nextSibling; wrap.append(node); node = next; }
  return wrap;
}
