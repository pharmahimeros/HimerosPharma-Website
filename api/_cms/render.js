// Turns content/*.json into the site's HTML.
//
// Each function takes the page's current HTML and replaces only the parts the
// admin panel manages, so menus, footers, styles and scripts stay untouched.
// A new page starts from an existing page of the same kind.

const { esc, scriptJson, replaceBetween } = require('./html');
const { applySeo } = require('./seo');

const FOOTER = '<!-- Footer -->';
const paragraphs = (text) => String(text || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
const lazy = 'loading="lazy" decoding="async"';

// ---------- Products ----------

const pill = (tag, size) => `<span class="${size} bg-${tag.color}-100 text-${tag.color}-700 text-[10px] font-semibold uppercase tracking-wider rounded-full">${esc(tag.label)}</span>`;

function productCard(p, { height, tint, badges, name, text }) {
  return `                <a href="${p.slug}.html" class="product-card group bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm hover:shadow-md transition-all">
                    <div class="${height} bg-gradient-to-br from-${tint}-50 to-white flex items-center justify-center overflow-hidden p-4">
                        <img src="${esc(p.image)}" alt="${esc(name || p.name)}" class="prod-img h-full w-full object-contain" ${lazy}>
                    </div>
                    <div class="p-5">
                        <div class="flex flex-wrap gap-1.5 mb-3">
                            ${badges}
                        </div>
                        <h4 class="font-bold text-gray-900 mb-1">${esc(name || p.name)}</h4>
                        <p class="text-xs text-gray-500 mb-4 leading-relaxed">${esc(text || p.cardText)}</p>
                        <span class="inline-flex items-center gap-1.5 text-brand-600 text-xs font-semibold group-hover:text-green-600 transition-colors">View Details <i data-lucide="arrow-right" class="w-3.5 h-3.5"></i></span>
                    </div>
                </a>
`;
}

function productsPage(html, doc) {
  const bySlug = new Map(doc.products.map((p) => [p.slug, p]));
  const total = doc.products.length;
  const tabs = doc.categories.map((c) => `                <button class="filter-btn" data-filter="${c.id}">${esc(c.label)}</button>\n`).join('');
  const all = doc.products.map((p) => productCard(p, {
    height: 'h-96', tint: 'brand', badges: (p.cardTags || p.tags).map((t) => pill(t, 'inline-block font-bold px-2 py-0.5 text-[10px]')).join('\n                            ')
  })).join('');

  const views = doc.categories.map((c) => {
    const groups = c.groups.filter((g) => g.products.length).map((g) => {
      const badge = `<span class="px-2 py-0.5 bg-${g.badgeColor}-100 text-${g.badgeColor}-700 text-[10px] font-bold uppercase tracking-wider rounded-full">${esc(g.badge)}</span>`;
      const cards = g.products.map((entry) => productCard(bySlug.get(entry.slug), {
        height: g.tall ? 'h-96' : 'h-72', tint: g.tint, badges: badge, name: entry.name, text: entry.text
      })).join('');
      return `
                <div>
                    <h3 class="text-lg font-bold text-gray-800 uppercase tracking-widest mb-6 flex items-center gap-2 border-b border-gray-200 pb-3">
                        <span class="w-3 h-3 bg-${g.color}-600 rounded-full inline-block"></span> ${esc(g.title)}
                    </h3>
                    <div class="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
${cards}                    </div>
                </div>
`;
    }).join('');
    return `
            <div data-view="${c.id}" class="hidden space-y-12">
                <div class="text-center mb-10">
                    <h2 class="text-3xl font-extrabold text-gray-900 tracking-wider uppercase">${esc(c.heading)}</h2>
                    <div class="w-16 h-1 bg-${c.color}-600 mx-auto mt-2 rounded-full"></div>
                </div>
${groups}            </div>
`;
  }).join('');

  const region = `
            <div class="flex flex-wrap gap-3 mb-12 justify-center" id="filterBar">
                <button class="filter-btn active" data-filter="all">All Products</button>
${tabs}            </div>

            <!-- Product Count -->
            <p class="text-center text-gray-400 text-sm mb-12" id="productCount">Showing ${total} products</p>

            <div data-view="all" class="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
${all}            </div>
${views}
            `;
  return replaceBetween(html, '<!-- Filter Tabs -->', '<!-- No results message -->', region, 'the product list')
    
    .replace(/(<div class="text-3xl font-bold text-green-400 mb-1">)\d+(\+<\/div>\s*<div class="text-blue-200 text-sm">Products<\/div>)/, `$1${total}$2`);
}

function productPage(html, p) {
  const heading = p.logo
    ? `<h1 class="mb-3"><img src="${esc(p.logo)}" alt="${esc(p.logoAlt || p.name)}" class="h-20 lg:h-28 w-auto object-contain" ${lazy}></h1>`
    : `<h1 class="text-3xl lg:text-5xl font-bold text-gray-900 mb-3">${esc(p.name)}</h1>`;
  const text = (v, cls = '') => paragraphs(v).map((t, i) => `
                        <p class="text-gray-600 leading-relaxed${i ? ' mt-3' : ''}${cls}">
                            ${esc(t)}
                        </p>`).join('');
  const card = (title, body) => `
                    <div class="bg-white rounded-2xl p-8 border border-gray-100 shadow-sm">
                        <h3 class="text-lg font-bold text-gray-900 mb-4">${title}</h3>${body}
                    </div>`;
  const row = (label, value) => value ? `
                            <div>
                                <h4 class="font-semibold text-gray-800">${label}:</h4>
                                <p class="text-gray-600 mt-1">${esc(value)}</p>
                            </div>` : '';
  const line = (label, value, cls) => value ? `
                        <p class="text-gray-600 leading-relaxed${cls}">
                            <strong>${label}:</strong> ${esc(value)}
                        </p>` : '';
  const cards = [
    p.description && card('Description', text(p.description)),
    (p.composition || p.packaging) && card('Composition &amp; Packaging', `
                        <div class="space-y-4">${row('Composition', p.composition)}${row('Packaging', p.packaging)}
                        </div>`),
    (p.usage || p.dosage) && card('Usage &amp; Dosage', line('Usage', p.usage, '') + line('Dosage', p.dosage, p.usage ? ' mt-2' : '')),
    p.sideEffects && card('Side Effects', text(p.sideEffects))
  ].filter(Boolean).join('');

  const body = `
    <section class="bg-gray-50 border-b border-gray-100">
        <div class="max-w-7xl mx-auto px-4 py-4">
            <div class="flex items-center gap-2 text-sm text-gray-500">
                <a href="index.html" class="hover:text-brand-600 transition-colors">Home</a>
                <i data-lucide="chevron-right" class="w-3.5 h-3.5"></i>
                <a href="products.html" class="hover:text-brand-600 transition-colors">Products</a>
                <i data-lucide="chevron-right" class="w-3.5 h-3.5"></i>
                <span class="text-gray-800 font-medium">${esc(p.name)}</span>
            </div>
        </div>
    </section>

    <!-- Product Detail -->
    <section class="py-12 lg:py-20 bg-white">
        <div class="max-w-7xl mx-auto px-4">
            <div class="grid lg:grid-cols-2 gap-12 lg:gap-16">
                <!-- Product Image -->
                <div class="relative">
                    <div class="rounded-2xl overflow-hidden shadow-lg border border-gray-100 bg-gradient-to-br from-brand-50 to-white pt-16 px-8 pb-8 flex items-center justify-center h-[500px] lg:h-[640px]">
                        <img src="${esc(p.image)}" alt="${esc(p.name)}" class="product-detail-img w-full h-full object-contain" ${lazy}>
                    </div>
                </div>
                <!-- Product Info -->
                <div class="flex flex-col justify-center">
                    <div class="inline-flex items-center gap-2 mb-4">
                        ${p.tags.map((t) => pill(t, 'inline-block px-3 py-1')).join('\n                        ')}
                    </div>
                    ${heading}
                    <p class="text-lg text-gray-500 mb-6">${esc(p.subtitle)}</p>
                    <div class="flex flex-wrap gap-4">
                        <a href="product-enquiry.html" class="inline-flex items-center gap-2 bg-gradient-to-r from-brand-600 to-green-500 text-white font-medium px-8 py-3.5 rounded-full hover:shadow-lg hover:shadow-brand-500/25 transition-all duration-300">
                            <i data-lucide="mail" class="w-4 h-4"></i> Enquire Now
                        </a>
                        <a href="products.html" class="inline-flex items-center gap-2 border-2 border-brand-600 text-brand-600 font-medium px-8 py-3.5 rounded-full hover:bg-brand-600 hover:text-white transition-all duration-300">
                            <i data-lucide="arrow-left" class="w-4 h-4"></i> Back to Products
                        </a>
                    </div>
                </div>
            </div>
        </div>
    </section>

    <!-- Product Description -->
    <section class="py-12 lg:py-20 bg-gray-50">
        <div class="max-w-7xl mx-auto px-4">
            <div class="max-w-3xl mx-auto">
                <h2 class="text-2xl lg:text-3xl font-bold text-gray-900 mb-8 text-center">Product Information</h2>
                <div class="space-y-8">${cards}
                </div>
            </div>
        </div>
    </section>

    `;
  return applySeo(replaceBetween(html, '<!-- Breadcrumb -->', FOOTER, body, 'the product details'), {
    kind: 'product', slug: p.slug, title: p.metaTitle || `${p.name} - Himeros Pharma Ltd.`,
    description: p.metaDescription, image: p.shareImage || p.image
  });
}

function homeProducts(html, doc) {
  const bySlug = new Map(doc.products.map((p) => [p.slug, p]));
  const cards = doc.home.map((h) => {
    const p = bySlug.get(h.slug);
    return `
                <a href="${p.slug}.html" class="product-card bg-gradient-to-br from-${h.tint}-50 to-white rounded-2xl p-6 border border-${h.tint}-100 cursor-pointer block">
                    <div class="w-full h-72 bg-white rounded-xl flex items-center justify-center mb-5 overflow-hidden">
                        <img src="${esc(p.image)}" alt="${esc(p.name)}" class="h-full object-contain rounded-lg" ${lazy}>
                    </div>
                    <div class="inline-block px-3 py-1 bg-${h.badgeColor}-100 text-${h.badgeColor}-700 text-[10px] font-semibold uppercase tracking-wider rounded-full mb-3">${esc(h.badge)}</div>
                    <h4 class="font-bold text-gray-900 mb-1">${esc(p.name)}</h4>
                    <p class="text-xs text-gray-500">${esc(h.text || p.subtitle)}</p>
                </a>`;
  }).join('');
  return homeGrid(html, 'products', '<div class="grid md:grid-cols-2 lg:grid-cols-4 gap-6">', cards);
}

// The card grid is the last thing inside its home page section.
function homeGrid(html, id, gridTag, cards) {
  const start = html.indexOf(`<section id="${id}"`);
  const grid = html.indexOf(gridTag, start);
  const end = html.indexOf('</section>', start);
  if (start < 0 || grid < 0 || grid > end) throw new Error(`Page layout changed: could not find the home page ${id} section`);
  return `${html.slice(0, grid + gridTag.length)}${cards}
            </div>
        </div>
    ${html.slice(end)}`;
}

// ---------- Blog ----------

const blogPill = (p) => `<span class="text-xs font-semibold text-${p.categoryColor}-600 bg-${p.categoryColor}-50 px-3 py-1 rounded-full">${esc(p.category)}</span>`;

function blogCard(p, over = {}) {
  return `
                <a href="${p.slug}.html" class="group"><article><div class="rounded-xl overflow-hidden mb-4"${p.cardFixedHeight ? ' style="height:208px;"' : ''}><img src="${esc(p.cover)}" alt="${esc(p.coverAlt || p.title)}" class="w-full ${p.cardFixedHeight ? 'h-full' : 'h-52'} object-cover group-hover:scale-105 transition-transform duration-500" ${lazy}></div><div class="flex items-center gap-3 mb-3">${blogPill({ ...p, ...over })}<span class="text-xs text-gray-400">${esc(over.date || p.cardDate || p.date)}</span></div><h4 class="font-bold text-gray-900 group-hover:text-brand-600 transition-colors mb-2">${esc(over.title || p.cardTitle || p.title)}</h4><p class="text-sm text-gray-500 line-clamp-2">${esc(over.excerpt || p.excerpt)}</p></article></a>`;
}

function blogList(html, doc) {
  const cards = doc.posts.filter((p) => p.listed).map((p) => blogCard(p)).join('');
  return homeGrid(html, 'blog', '<div class="grid md:grid-cols-3 gap-6">', cards);
}

function homeBlogs(html, doc) {
  const bySlug = new Map(doc.posts.map((p) => [p.slug, p]));
  const cards = doc.home.map((h) => blogCard(bySlug.get(h.slug), h)).join('');
  return homeGrid(html, 'blog', '<div class="grid md:grid-cols-3 gap-6">', cards);
}

const AUTHOR_CSS = `    <style>
        .author-card { background: linear-gradient(135deg, #eff6ff 0%, #f0fdf4 100%); border: 1px solid #dbeafe; border-radius: 1.25rem; padding: 2rem; }
        .author-photo { width: 160px; height: 160px; object-fit: cover; object-position: top; border-radius: 1rem; flex-shrink: 0; }
    </style>
`;

function blogPage(html, p) {
  const a = p.author;
  const author = a ? `
            <!-- Author Card: Image Left, Bio Right -->
            <div class="author-card flex flex-col md:flex-row gap-6 items-start mb-10">${a.photo ? `
                <img src="${esc(a.photo)}" alt="${esc(a.photoAlt || a.name)}" class="author-photo mx-auto md:mx-0" ${lazy}>` : ''}
                <div class="flex-1">
                    <div class="inline-block bg-brand-600 text-white text-xs font-semibold px-3 py-1 rounded-full mb-3">${esc(a.badge || 'Expert Contributor')}</div>
                    <h2 class="text-xl font-bold text-gray-900 mb-1">${esc(a.name)}</h2>
                    <p class="text-brand-700 font-semibold text-sm ${a.position ? 'mb-1' : 'mb-3'}">${esc(a.role)}</p>${a.position ? `
                    <p class="text-gray-600 text-sm font-medium mb-3">${esc(a.position)}</p>` : ''}
                    <div class="w-12 h-0.5 bg-brand-400 mb-3"></div>${paragraphs(a.bio).map((t, i) => `
                    <p class="text-gray-600 text-sm leading-relaxed${i ? ' mt-3' : ''}">
                        ${esc(t)}
                    </p>`).join('')}
                </div>
            </div>
` : '';
  const cover = p.showCover && p.cover ? `
            <div class="rounded-xl overflow-hidden mb-8">
                <img src="${esc(p.cover)}" alt="${esc(p.pageCoverAlt || p.coverAlt || p.title)}" class="w-full h-[400px] object-cover" ${lazy}>
            </div>
` : '';
  const body = `
    <section class="bg-gray-50 border-b border-gray-100">
        <div class="max-w-7xl mx-auto px-4 py-4">
            <div class="flex items-center gap-2 text-sm text-gray-500">
                <a href="index.html" class="hover:text-brand-600 transition-colors">Home</a>
                <i data-lucide="chevron-right" class="w-3.5 h-3.5"></i>
                <a href="blog.html" class="hover:text-brand-600 transition-colors">Blog</a>
                <i data-lucide="chevron-right" class="w-3.5 h-3.5"></i>
                <span class="text-gray-800 font-medium">${esc(p.shortTitle || p.title)}</span>
            </div>
        </div>
    </section>

    <!-- Blog Content -->
    <section class="py-16 lg:py-24 bg-white">
        <div class="max-w-4xl mx-auto px-4">
            <div class="flex items-center gap-3 mb-4">
                ${blogPill(p)}
                <span class="text-xs text-gray-400">${esc(p.date)}</span>
            </div>
            <h1 class="text-3xl lg:text-4xl font-bold text-gray-900 ${p.showCover ? 'mb-8' : 'mb-10 leading-tight'}">${esc(p.title)}</h1>
${cover}${author}
            <!-- Blog Body -->
            <div class="prose max-w-none text-gray-600 leading-relaxed space-y-5">${p.body}</div>
            <!-- Back to Blog -->
            <div class="mt-12 pt-8 border-t border-gray-100">
                <a href="blog.html" class="inline-flex items-center gap-2 text-brand-600 font-semibold hover:text-green-600 transition-colors"><i data-lucide="arrow-left" class="w-4 h-4"></i> Back to Blog</a>
            </div>
        </div>
    </section>

    `;
  let out = replaceBetween(html, '<!-- Breadcrumb -->', FOOTER, body, 'the article');
  if (a && !out.includes('.author-card')) out = out.replace('    <!-- SEO Meta Tags -->', () => `${AUTHOR_CSS}    <!-- SEO Meta Tags -->`);
  return applySeo(out, {
    kind: 'blog', slug: p.slug, title: p.metaTitle || `${p.title} - Blog - Himeros Pharma`,
    description: p.metaDescription || p.excerpt, image: p.shareImage || p.cover, published: p.published, modified: p.modified
  });
}

// ---------- Segments ----------

function segmentList(html, doc) {
  const cards = doc.segments.filter((s) => s.listed).map((s) => `
                <div class="segment-card bg-white rounded-3xl shadow-lg border border-gray-100 overflow-hidden flex flex-col">
                    <div class="segment-img relative h-72 overflow-hidden">
                        <img src="${esc(s.cardImage || s.image)}" alt="${esc(s.cardAlt || s.name)}" class="w-full h-full object-cover" ${lazy}>
                        <div class="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent"></div>
                        <div class="absolute bottom-4 left-4">
                            <span class="inline-flex items-center gap-2 bg-white/90 backdrop-blur-sm border border-white/40 rounded-full px-4 py-1.5 text-xs font-semibold text-gray-800 uppercase tracking-wider">
                                <i data-lucide="${s.icon}" class="w-3.5 h-3.5"></i> ${esc(s.badge)}
                            </span>
                        </div>
                    </div>
                    <div class="p-8 flex flex-col flex-1">
                        <h3 class="text-2xl font-bold text-gray-900 mb-8">${esc(s.name)}</h3>
                        <a href="${s.slug}.html" class="segment-btn inline-flex items-center gap-2 bg-${s.color}-600 text-white font-semibold px-6 py-3 rounded-full hover:bg-${s.color}-700 transition-all duration-300 self-start">
                            Read More <i data-lucide="arrow-right" class="w-4 h-4"></i>
                        </a>
                    </div>
                </div>
`).join('');
  return replaceBetween(html, '<!-- Segment Cards -->', '<!-- Footer -->', `
            <div class="grid md:grid-cols-3 gap-8">${cards}            </div>
        </div>
    </section>
`, 'the segment cards');
}

function homeSegments(html, doc) {
  const cards = doc.segments.filter((s) => s.listed).map((s) => `
                <div class="segment-card bg-white rounded-2xl overflow-hidden shadow-md border border-gray-100 group cursor-pointer">
                    <div class="segment-img relative h-56 overflow-hidden"><img src="${esc(s.cardImage || s.image)}" alt="${esc(s.cardAlt || s.name)}" class="w-full h-full object-cover" ${lazy}>
                        <div class="absolute inset-0 bg-gradient-to-t from-${s.color}-900/60 via-transparent to-transparent"></div>
                        <div class="absolute bottom-4 left-5"><span class="inline-flex items-center gap-1.5 bg-white/20 backdrop-blur-sm text-white text-[10px] font-semibold uppercase tracking-wider px-3 py-1 rounded-full"><i data-lucide="${s.homeIcon || s.icon}" class="w-3 h-3"></i> ${esc(s.badge)}</span></div>
                    </div>
                    <div class="p-6">
                        <h3 class="text-xl font-bold text-gray-900 mb-5">${esc(s.name)}</h3>
                        <a href="${s.slug}.html" class="segment-btn inline-flex items-center gap-2 bg-${s.color}-600 text-white text-sm font-semibold px-5 py-2.5 rounded-full transition-all duration-300">Read More <i data-lucide="arrow-right" class="w-4 h-4"></i></a>
                    </div>
                </div>`).join('');
  return homeGrid(html, 'segment', '<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:max-w-5xl lg:mx-auto">', cards);
}

function segmentPage(html, s) {
  const body = `
    <section class="bg-gray-50 border-b border-gray-100">
        <div class="max-w-7xl mx-auto px-4 py-4">
            <div class="flex items-center gap-2 text-sm text-gray-500">
                <a href="index.html" class="hover:text-brand-600 transition-colors">Home</a>
                <i data-lucide="chevron-right" class="w-3.5 h-3.5"></i>
                <a href="segment.html" class="hover:text-brand-600 transition-colors">Segments</a>
                <i data-lucide="chevron-right" class="w-3.5 h-3.5"></i>
                <span class="text-gray-800 font-medium">${esc(s.crumb || s.name)}</span>
            </div>
        </div>
    </section>

    <!-- Hero -->
    <section class="relative bg-gradient-to-br from-brand-900 to-brand-800 text-white">
        <div class="max-w-7xl mx-auto px-4 py-16 lg:py-24">
            <div class="grid lg:grid-cols-2 gap-12 items-center">
                <div>
                    <div class="inline-flex items-center gap-2 mb-4">
                        <div class="w-8 h-0.5 bg-green-400"></div>
                        <span class="text-xs font-semibold text-green-400 uppercase tracking-widest">${esc(s.eyebrow)}</span>
                    </div>
                    <h1 class="text-4xl lg:text-5xl font-bold text-white mb-6">${esc(s.name)}</h1>
                    <p class="text-lg text-white/80 leading-relaxed">${esc(s.intro)}</p>
                </div>
                <div class="relative">
                    <div class="rounded-2xl overflow-hidden shadow-2xl">
                        <img src="${esc(s.image)}" alt="${esc(s.imageAlt || s.name)}" class="w-full h-[350px] lg:h-[400px] object-cover" ${lazy}>
                        <div class="absolute inset-0 bg-gradient-to-t from-brand-900/40 to-transparent"></div>
                    </div>
                </div>
            </div>
        </div>
    </section>
    <!-- Segment Body -->${s.body}`;
  return applySeo(replaceBetween(html, '<!-- Breadcrumb -->', FOOTER, body, 'the segment'), {
    kind: 'segment', slug: s.slug, title: s.metaTitle || `${s.name} - Himeros Pharma`,
    description: s.metaDescription || s.intro, image: s.shareImage
  });
}

// ---------- Gallery ----------

function galleryPage(html, doc) {
  const cards = doc.events.map((e) => `
                <div class="segment-card bg-white rounded-3xl shadow-lg border border-gray-100 overflow-hidden flex flex-col" data-segment="${e.segment || e.slug.replace(/^event-/, '')}">
                    <div class="segment-img relative aspect-[16/9] w-full overflow-hidden">
                        <img src="${esc(e.cover)}" alt="${esc(e.coverAlt || e.title)}" class="w-full h-full object-cover" ${lazy}>
                        <div class="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent"></div>
                        <div class="absolute bottom-4 left-4">
                            <span class="inline-flex items-center gap-2 bg-white/90 backdrop-blur-sm border border-white/40 rounded-full px-4 py-1.5 text-xs font-semibold text-gray-800 uppercase tracking-wider">
                                <i data-lucide="${e.icon}" class="w-3.5 h-3.5"></i> ${e.photos.length} Photo${e.photos.length === 1 ? '' : 's'}
                            </span>
                        </div>
                    </div>
                    <div class="p-8 flex flex-col flex-1">
                        <h3 class="text-2xl font-bold text-gray-900 mb-1">${esc(e.cardTitle || e.title)}</h3>
                        <p class="text-sm text-gray-500 font-medium mb-6">${esc(e.when)}</p>
                        <a href="${e.slug}.html" class="segment-btn inline-flex items-center gap-2 bg-${e.color}-600 hover:bg-${e.color}-700 text-white font-semibold px-6 py-3 rounded-full transition-all duration-300 self-start">
                            View Photos <i data-lucide="arrow-right" class="w-4 h-4"></i>
                        </a>
                    </div>
                </div>`).join('');
  return replaceBetween(html, '<!-- Event Cards -->', FOOTER, `
            <div class="grid md:grid-cols-2 lg:grid-cols-3 gap-8">${cards}
            </div>
        </div>
    </section>

    `, 'the gallery cards');
}

function eventPage(html, e) {
  const caption = e.caption || e.title;
  const count = e.photos.length;
  const grid = e.photos.map((src, i) => `
                    <div class="gallery-card overflow-hidden rounded-xl bg-white shadow-sm border border-gray-100" onclick="openLightbox(${i})">
                        <img src="${esc(src)}" alt="${esc(caption)}" class="gallery-img w-full h-56 object-cover" loading="lazy">
                    </div>`).join('');
  let out = replaceBetween(html, '<!-- Event Header -->', '<!-- Lightbox Modal -->', `
    <section class="py-12 lg:py-16 bg-gradient-to-br from-gray-50 to-white">
        <div class="max-w-7xl mx-auto px-4">
            <div class="flex items-center gap-3 mb-3">
                <div class="w-1 h-10 bg-gradient-to-b from-brand-600 to-green-500 rounded-full"></div>
                <span class="inline-flex items-center gap-2 bg-brand-50 border border-brand-100 rounded-full px-4 py-1.5 text-xs font-semibold text-brand-700 uppercase tracking-wider">
                    <i data-lucide="${e.icon}" class="w-3.5 h-3.5"></i> Event Gallery
                </span>
            </div>
            <h1 class="text-4xl lg:text-5xl font-bold text-gray-900 mb-4">${esc(e.title)}</h1>
            <p class="text-gray-600 text-lg">${e.pageWhen ? `${esc(e.pageWhen)} · ` : ''}${count} photograph${count === 1 ? '' : 's'} from the event.</p>
        </div>
    </section>

    <!-- Photo Grid -->
    <section class="py-12 lg:py-16 bg-white">
        <div class="max-w-7xl mx-auto px-4">
            <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">${grid}
            </div>
        </div>
    </section>

    `, 'the event photos');
  const data = e.photos.map((src) => `\n            { src: ${scriptJson(src)}, caption: ${scriptJson(caption)} },`).join('');
  out = replaceBetween(out, 'const imageData = [', '\n        ];', data, 'the photo viewer list');
  return applySeo(out, {
    kind: 'event', slug: e.slug, title: e.metaTitle || `${e.title} - Gallery - Himeros Pharma`,
    description: e.metaDescription || `${e.title} — Himeros Pharma event highlights.`, image: e.shareImage
  });
}

// ---------- Books ----------

function booksPage(html, doc) {
  const cards = doc.books.map((b, i) => `
                <div class="book-card bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-xl overflow-hidden flex flex-col transition-all duration-300">
                    <div class="bg-gradient-to-br ${b.theme} p-6 flex items-center justify-center h-64 relative overflow-hidden book-cover-container">
                        <div class="absolute inset-0 bg-radial from-brand-500/10 to-transparent"></div>
                        <img src="${esc(b.image)}" alt="${esc(b.imageAlt || b.title)}" class="book-3d-img h-48 w-auto object-contain relative z-10" ${lazy}>
                    </div>
                    <div class="p-6 flex flex-col flex-1 bg-white">
                        <div class="flex flex-wrap gap-2 mb-3">${b.tags.map((t) => `
                            <span class="badge bg-${t.color}-100 text-${t.color}-${t.shade || (t.color === 'brand' ? 700 : 800)}">${esc(t.label)}</span>`).join('')}
                        </div>
                        <h3 class="text-xl font-bold text-gray-900 mb-1 leading-snug">${esc(b.title)}</h3>
                        <p class="text-xs font-medium text-gray-400 mb-3">By ${esc(b.publisher)} · ${esc(b.edition)}</p>
                        <p class="text-gray-600 text-sm leading-relaxed line-clamp-3 mb-6 flex-1">
                            ${esc(b.summary)}
                        </p>
                        <div class="flex items-center pt-4 border-t border-gray-100">
                            <button class="btn-open-modal w-full py-2.5 px-4 bg-brand-50 text-brand-700 hover:bg-brand-600 hover:text-white text-xs font-bold rounded-xl transition-all duration-200 flex items-center justify-center gap-2" data-book="book-${i + 1}">
                                <i data-lucide="eye" class="w-4 h-4"></i> View Details
                            </button>
                        </div>
                    </div>
                </div>
`).join('');
  // The pop-up inserts these values as HTML, so they are escaped here.
  const data = Object.fromEntries(doc.books.map((b, i) => [`book-${i + 1}`, {
    title: esc(b.title), edition: esc(b.edition), publisher: esc(b.publisher), image: esc(b.image), bgClass: b.theme,
    tags: b.tags.map((t) => esc(t.label)), description: esc(b.description), audience: esc(b.audience), highlights: b.highlights.map(esc)
  }]));
  let out = replaceBetween(html, 'id="booksGrid">', '<!-- Why Clinicians Trust Himeros Publications -->', `
${cards}            </div>
        </div>
    </section>

    `, 'the book list');
  out = replaceBetween(out, 'const booksData = ', '// Mobile Menu Functionality', `${scriptJson(data, 4).replace(/\n/g, '\n        ')};\n\n        `, 'the book details');
  return out;
}

module.exports = {
  productsPage, productPage, homeProducts, blogList, blogPage, homeBlogs,
  segmentList, segmentPage, homeSegments, galleryPage, eventPage, booksPage
};
