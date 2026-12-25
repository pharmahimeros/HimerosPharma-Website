// Small building blocks shared by the admin panel screens.

// h('button', { class: 'x', onclick }, 'Text', child) -> element. Text is never treated as HTML.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key in el && !['list', 'form', 'class', 'style'].includes(key)) el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

export const slugify = (v) => String(v || '').normalize('NFKD').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/, '');

let toastTimer;
export function toast(message, kind = 'ok') {
  const box = document.getElementById('toast');
  // A modal dialog covers everything outside it, so the message moves inside.
  ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append(box);
  box.className = `show ${kind}`;
  box.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.className = ''; }, kind === 'error' ? 9000 : 5000);
}

// Opens a dialog and resolves with the value passed to close(); undefined if dismissed.
export function dialog(build, props = {}) {
  return new Promise((resolve) => {
    let result;
    const el = h('dialog', props);
    const close = (value) => { result = value; el.close(); };
    el.append(...[build(close)].flat());
    el.addEventListener('close', () => { document.body.append(document.getElementById('toast')); el.remove(); resolve(result); });
    document.body.append(el);
    el.showModal();
  });
}

export const confirmBox = (title, text, action, danger = true) => dialog((close) => h('div', { class: 'dialog-body' },
  h('h2', {}, title), h('p', {}, text),
  h('div', { class: 'actions' },
    h('button', { type: 'button', class: 'btn', onclick: () => close(false) }, 'Cancel'),
    h('button', { type: 'button', class: danger ? 'btn danger' : 'btn primary', onclick: () => close(true) }, action))));

export const askText = (title, label, value = '', action = 'OK') => dialog((close) => {
  const input = h('input', { type: 'text', value });
  return h('form', { class: 'dialog-body', onsubmit: (e) => { e.preventDefault(); close(input.value.trim()); } },
    h('h2', {}, title), h('label', { class: 'field' }, h('span', {}, label), input),
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn', onclick: () => close() }, 'Cancel'),
      h('button', { class: 'btn primary' }, action)));
});

// ---------- API ----------

let signingIn;
export function signIn() {
  signingIn ||= dialog((close) => {
    const input = h('input', { type: 'password', autocomplete: 'current-password', required: true });
    const error = h('p', { class: 'error', role: 'alert' });
    const button = h('button', { class: 'btn primary wide' }, 'Sign in');
    return h('form', {
      class: 'dialog-body',
      onsubmit: async (e) => {
        e.preventDefault();
        button.disabled = true;
        const res = await send('POST', { action: 'login', password: input.value });
        button.disabled = false;
        if (res.ok) return close(true);
        error.textContent = res.error;
        input.select();
      }
    }, h('h2', {}, 'Website admin'), h('label', { class: 'field' }, h('span', {}, 'Password'), input), error, button);
  }, { class: 'login', oncancel: (e) => e.preventDefault() }).finally(() => { signingIn = null; });
  return signingIn;
}

async function send(method, data) {
  try {
    const res = await fetch(method === 'GET' ? `/api/admin?${new URLSearchParams(data)}` : '/api/admin', {
      method, headers: method === 'POST' ? { 'Content-Type': 'application/json' } : {}, body: method === 'POST' ? JSON.stringify(data) : undefined
    });
    const body = await res.json().catch(() => null);
    return body ? { ...body, status: res.status } : { ok: false, status: res.status, error: `The server did not answer properly (${res.status}). Try again.` };
  } catch {
    return { ok: false, status: 0, error: 'No connection to the server. Check your internet and try again.' };
  }
}

// Calls the API. If the session has ended it asks for the password and carries on, so nothing typed is lost.
export async function api(method, data) {
  let res = await send(method, data);
  while (res.status === 401) {
    await signIn();
    res = await send(method, data);
  }
  if (!res.ok) throw Object.assign(new Error(res.error), { status: res.status });
  return res;
}

// ---------- Images ----------

// Images uploaded in this visit: path -> { sha, url }. They are only added to
// the site when the item that uses them is saved.
export const uploads = new Map();

export const imageUrl = (path) => uploads.get(path)?.url || (/^https:/.test(path) ? path : `/${path.split('/').map(encodeURIComponent).join('/')}`);
const savedImageUrl = (path) => `/api/admin?${new URLSearchParams({ action: 'image', path })}`;

// A saved image is not on the live site until the redeploy finishes, so fall back to the stored copy.
export function useImage(img, path) {
  img.onerror = () => { img.onerror = null; if (path.startsWith('assets/')) img.src = savedImageUrl(path); };
  img.src = path ? imageUrl(path) : '';
  return img;
}
export const thumb = (path, props = {}) => useImage(h('img', { alt: '', loading: 'lazy', ...props }), path || '');

const toBlob = (canvas, type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));

function draw(source, sx, sy, sw, sh, dx, dy, dw, dh, width, height) {
  const canvas = h('canvas', { width: Math.round(width), height: Math.round(height) });
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, sx, sy, sw, sh, dx, dy, dw, dh);
  return canvas;
}

// The box around everything that is not transparent, or null if the image is solid.
function visibleBox(canvas) {
  const { width, height } = canvas;
  const { data } = canvas.getContext('2d').getImageData(0, 0, width, height);
  let clear = 0, left = width, top = height, right = -1, bottom = -1;
  for (let y = 0, i = 3; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      if (data[i] < 250) clear++;
      if (data[i] > 12) { if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > bottom) bottom = y; }
    }
  }
  return clear > width * height * 0.001 && right >= 0 ? { left, top, width: right - left + 1, height: bottom - top + 1 } : null;
}

// Shrinks a photo for the web and removes hidden data such as the location it was taken.
// centre: cut away empty transparent edges and put the product in the middle of a square.
async function prepare(file, { max = 1600, centre = false }) {
  let source;
  try { source = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch {
    throw new Error(`${file.name} can't be read. Save it as a JPG or PNG and try again.`);
  }
  const scale = Math.min(1, max / Math.max(source.width, source.height));
  let canvas = draw(source, 0, 0, source.width, source.height, 0, 0, source.width * scale, source.height * scale, source.width * scale, source.height * scale);
  const box = file.type === 'image/jpeg' ? null : visibleBox(canvas);
  if (!box) return toBlob(canvas, 'image/jpeg', 0.85);
  if (centre) {
    const size = Math.max(box.width, box.height) * 1.06;
    canvas = draw(canvas, box.left, box.top, box.width, box.height, (size - box.width) / 2, (size - box.height) / 2, box.width, box.height, size, size);
  }
  const png = await toBlob(canvas, 'image/png');
  return png.size < 1.5e6 ? png : toBlob(canvas, 'image/webp', 0.9);
}

const base64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.split(',')[1]);
  reader.onerror = reject;
  reader.readAsDataURL(blob);
});

export async function uploadImage(file, { folder, event, ...options }) {
  const blob = await prepare(file, options);
  const { path, sha } = await api('POST', { action: 'upload', folder, event, name: file.name, data: await base64(blob) });
  uploads.set(path, { sha, url: URL.createObjectURL(blob) });
  return path;
}

export const chooseFiles = (multiple = false) => new Promise((resolve) => {
  const input = h('input', { type: 'file', accept: 'image/*', multiple });
  input.addEventListener('change', () => resolve([...input.files]));
  input.addEventListener('cancel', () => resolve([]));
  input.click();
});
