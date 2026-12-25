// Checks everything the admin panel sends before it reaches a page.
// Only known fields are kept. Text is escaped later, when pages are written;
// values used in class names, links and file paths must match fixed patterns.

const { SaveError } = require('./storage');

const COLORS = ['brand', 'green', 'purple', 'pink', 'red', 'amber', 'teal', 'blue', 'cyan', 'emerald', 'lime', 'rose', 'fuchsia', 'indigo', 'yellow', 'orange', 'gray'];
const IMAGE = /^assets\/(?!.*\.\.)[\w .,()&+/\u2019-]+\.(png|jpe?g|webp|gif)$/i;
const SLUG = { product: /^product-[a-z0-9]+(-[a-z0-9]+)*$/, blog: /^blog-[a-z0-9]+(-[a-z0-9]+)*$/, segment: /^segment-[a-z0-9]+(-[a-z0-9]+)*$/, event: /^event-[a-z0-9]+(-[a-z0-9]+)*$/ };
const RESERVED = ['product-enquiry'];

const fail = (message) => { throw new SaveError(400, message); };
const has = (v) => v !== undefined && v !== null && v !== '';

// Field rules: (value, label) => clean value
const text = (max = 300) => (v, label) => {
  if (typeof v !== 'string') fail(`${label} must be text.`);
  const s = v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
  if (s.length > max) fail(`${label} is too long (${s.length} characters, the limit is ${max}).`);
  return s;
};
const match = (re, hint) => (v, label) => (typeof v === 'string' && re.test(v) ? v : fail(`${label} ${hint}.`));
const oneOf = (list) => (v, label) => (list.includes(v) ? v : fail(`${label} has a value that is not allowed.`));
const flag = (v) => Boolean(v);
const list = (rule, { max = 200, min = 0 } = {}) => (v, label) => {
  if (!Array.isArray(v)) fail(`${label} must be a list.`);
  if (v.length < min) fail(`${label}: add at least ${min}.`);
  if (v.length > max) fail(`${label}: ${max} is the limit.`);
  return v.map((x) => rule(x, label));
};
const required = (rule) => Object.assign((v, label) => (has(v) ? rule(v, label) : fail(`${label} is required.`)), { required: true });
const object = (fields) => (v, label) => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) fail(`${label} is not valid.`);
  const name = v.name || v.title;
  const prefix = typeof name === 'string' && name ? `${name.slice(0, 60)}: ` : `${label}: `;
  const out = {};
  for (const [key, [fieldLabel, rule]] of Object.entries(fields)) {
    if (!has(v[key]) && !rule.required) continue;
    const clean = rule(v[key], prefix + fieldLabel);
    if (has(clean) && clean !== false) out[key] = clean;
    else if (rule.required) fail(`${prefix}${fieldLabel} is required.`);
  }
  return out;
};

const color = oneOf(COLORS);
const image = match(IMAGE, 'must be an uploaded image');
// Three older articles use a photo hosted on another site.
const cover = match(new RegExp(`${IMAGE.source}|^https://[\\w.-]+/[\\w./%-]+$`, 'i'), 'must be an uploaded image');
const icon = match(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'is not a valid icon');
const date = match(/^\d{4}-\d{2}-\d{2}$/, 'must be a date');
const id = match(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'is not valid');
const slug = (kind) => required((v, label) => {
  if (!SLUG[kind].test(v) || v.length > 90 || RESERVED.includes(v)) fail(`${label} can only use small letters, numbers and dashes.`);
  return v;
});
const tag = object({ label: ['Label', required(text(60))], color: ['Colour', required(color)], shade: ['Shade', oneOf([700, 800])] });

// Web, email and phone links, or a page on this site.
function safeLink(value) {
  const url = value.replace(/^["']|["']$/g, '')
    .replace(/&#(x[0-9a-f]+|\d+);?/gi, (_, n) => String.fromCodePoint(Math.min(0x10ffff, /^x/i.test(n) ? parseInt(n.slice(1), 16) : Number(n))))
    .replace(/&colon;/gi, ':').replace(/&(tab|newline);/gi, '')
    .replace(/[\u0000-\u0020]/g, '');
  return /^(https?:|mailto:|tel:)/i.test(url) || !/^[^/?#]*:/.test(url);
}

// Article and segment text is stored as HTML. The editor already removes code;
// this refuses anything that slipped through.
const body = (v, label) => {
  if (typeof v !== 'string') fail(`${label} must be text.`);
  if (v.length > 400000) fail(`${label} is too long.`);
  const tags = v.match(/<[^>]*>/g) || [];
  const bad = /<\s*\/?\s*(script|style|iframe|object|embed|form|input|button|textarea|select|link|meta|base|math|template|noscript|html|head|body)\b/i.test(v)
    || tags.some((t) => /[\s"'/]on[a-z]+\s*=|\ssrcdoc\s*=/i.test(t))
    || tags.some((t) => [...t.matchAll(/(?:href|src|srcset|action|formaction|data|background|poster)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi)].some((m) => !safeLink(m[1])))
    || /<!-- (Footer|Breadcrumb|Segment Body|SEO)/i.test(v);
  if (bad) fail(`${label} contains code that is not allowed on the site.`);
  return v.replace(/\r\n?/g, '\n');
};

const seo = { metaTitle: ['Search title', text(200)], metaDescription: ['Search description', text(400)], shareImage: ['Share image', image] };

const product = object({
  slug: ['Page address', slug('product')], name: ['Name', required(text(80))], image: ['Product image', required(image)],
  logo: ['Name logo', image], logoAlt: ['Logo text', text(80)],
  tags: ['Labels', required(list(tag, { min: 1, max: 4 }))], cardTags: ['Card labels', list(tag, { max: 4 })],
  subtitle: ['Short line under the name', required(text(160))], cardText: ['Text on the product card', required(text(200))],
  description: ['Description', text(4000)], composition: ['Composition', text(4000)], packaging: ['Packaging', text(500)],
  usage: ['Usage', text(1500)], dosage: ['Dosage', text(1500)], sideEffects: ['Side effects', text(3000)], ...seo
});
const group = object({
  id: ['Section id', required(id)], title: ['Section name', required(text(80))], badge: ['Card label', required(text(40))],
  color: ['Colour', required(color)], badgeColor: ['Label colour', required(color)], tint: ['Card colour', required(color)], tall: ['Tall cards', flag],
  products: ['Products', required(list(object({ slug: ['Product', slug('product')], name: ['Name', text(80)], text: ['Text', text(200)] })))]
});
const category = object({
  id: ['Tab id', required(id)], label: ['Tab name', required(text(60))], heading: ['Heading', required(text(80))], color: ['Colour', required(color)],
  groups: ['Sections', required(list(group, { max: 30 }))]
});
const productsDoc = object({
  categories: ['Tabs', required(list(category, { min: 1, max: 8 }))], products: ['Products', required(list(product, { min: 1, max: 300 }))],
  home: ['Home page products', required(list(object({ slug: ['Product', slug('product')], tint: ['Card colour', required(color)], badge: ['Label', required(text(60))], badgeColor: ['Label colour', required(color)], text: ['Text', text(160)] }), { max: 12 }))]
});

const author = object({
  name: ['Author name', required(text(100))], photo: ['Author photo', image], photoAlt: ['Photo text', text(100)], badge: ['Badge', text(60)],
  role: ['Author title', text(200)], position: ['Author position', text(200)], bio: ['Author bio', text(4000)]
});
const post = object({
  slug: ['Page address', slug('blog')], listed: ['Show on the Blog page', flag], title: ['Title', required(text(200))], cardTitle: ['Card title', text(200)], shortTitle: ['Short title', text(120)],
  category: ['Category', required(text(60))], categoryColor: ['Category colour', required(color)], date: ['Date', required(text(40))], cardDate: ['Card date', text(40)],
  cover: ['Cover image', required(cover)], coverAlt: ['Cover text', text(200)], pageCoverAlt: ['Cover text', text(200)], showCover: ['Show cover', flag], cardFixedHeight: ['Card height', flag],
  excerpt: ['Short summary', required(text(400))], author: ['Author', author], body: ['Article', required(body)],
  published: ['Published', required(date)], modified: ['Modified', date], ...seo
});
const blogsDoc = object({
  posts: ['Articles', required(list(post, { min: 1, max: 500 }))],
  home: ['Home page articles', required(list(object({ slug: ['Article', slug('blog')], title: ['Title', text(200)], date: ['Date', text(40)], category: ['Category', text(60)], categoryColor: ['Colour', color], excerpt: ['Summary', text(400)] }), { max: 9 }))]
});

const segment = object({
  slug: ['Page address', slug('segment')], listed: ['Show on the Segments page', flag], name: ['Name', required(text(80))], crumb: ['Short name', text(80)],
  eyebrow: ['Small heading', required(text(80))], intro: ['Introduction', required(text(1000))], image: ['Main image', required(image)], imageAlt: ['Image text', text(120)],
  cardImage: ['Card image', image], cardAlt: ['Card image text', text(120)], badge: ['Label on the card', required(text(40))],
  icon: ['Icon', required(icon)], homeIcon: ['Home icon', icon], color: ['Button colour', required(color)], body: ['Page content', required(body)], ...seo
});
const segmentsDoc = object({ segments: ['Segments', required(list(segment, { min: 1, max: 40 }))] });

const event = object({
  slug: ['Page address', slug('event')], title: ['Title', required(text(160))], cardTitle: ['Title on the gallery card', text(160)], when: ['Place and date', required(text(120))], pageWhen: ['Date line on the event page', text(120)],
  cover: ['Thumbnail', required(image)], coverAlt: ['Thumbnail text', text(200)], icon: ['Icon', required(icon)], color: ['Button colour', required(color)], segment: ['Card id', id],
  caption: ['Photo caption', text(200)], photos: ['Photos', required(list(image, { min: 1, max: 300 }))], ...seo
});
const galleryDoc = object({ events: ['Events', required(list(event, { min: 1, max: 200 }))] });

const book = object({
  title: ['Title', required(text(200))], publisher: ['Publisher', required(text(120))], edition: ['Edition', required(text(80))], image: ['Cover image', required(image)], imageAlt: ['Cover text', text(200)],
  theme: ['Background', required(match(/^from-[a-z]+-\d{2,3} via-[a-z]+-\d{2,3} to-[a-z]+-\d{2,3}$/, 'is not valid'))],
  tags: ['Labels', required(list(tag, { min: 1, max: 4 }))], summary: ['Short summary', required(text(600))], description: ['Full description', required(text(4000))],
  audience: ['Who it is for', required(text(500))], highlights: ['Highlights', required(list(required(text(300)), { min: 1, max: 12 }))]
});
const booksDoc = object({ books: ['Books', required(list(book, { min: 1, max: 100 }))] });

const unique = (items, what) => {
  const seen = new Set();
  for (const s of items) { if (seen.has(s)) fail(`Two ${what} have the same page address (${s}). Change one of them.`); seen.add(s); }
  return seen;
};

const DOCS = {
  products(input) {
    const doc = productsDoc(input, 'Products');
    const slugs = unique(doc.products.map((p) => p.slug), 'products');
    unique(doc.categories.flatMap((c) => c.groups.map((g) => `${c.id}/${g.id}`)), 'sections');
    for (const list of [doc.home, ...doc.categories.flatMap((c) => c.groups.map((g) => g.products))]) {
      unique(list.map((x) => x.slug), 'entries in one section');
      for (const x of list) if (!slugs.has(x.slug)) fail(`${x.slug} is used in a section but the product no longer exists.`);
    }
    return doc;
  },
  blogs(input) {
    const doc = blogsDoc(input, 'Blogs');
    const slugs = unique(doc.posts.map((p) => p.slug), 'articles');
    unique(doc.home.map((h) => h.slug), 'home page articles');
    for (const h of doc.home) if (!slugs.has(h.slug)) fail(`${h.slug} is on the home page but the article no longer exists.`);
    return doc;
  },
  segments(input) { const doc = segmentsDoc(input, 'Segments'); unique(doc.segments.map((s) => s.slug), 'segments'); return doc; },
  gallery(input) { const doc = galleryDoc(input, 'Gallery'); unique(doc.events.map((e) => e.slug), 'events'); return doc; },
  books(input) { return booksDoc(input, 'Books'); }
};

module.exports = { DOCS, COLORS, IMAGE };
