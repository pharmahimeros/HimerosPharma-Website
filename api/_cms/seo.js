// Title, meta tags and structured data for the pages the admin panel manages.
// scripts/seo_inject.py writes the same block for every other page.

const { esc } = require('./html');

const DOMAIN = 'https://www.himerospharma.in';
const NAME = 'Himeros Pharma';
const LOGO = `${DOMAIN}/assets/brand/himeros-white-logo.png`;
const DEFAULT_IMAGE = 'assets/pages/hero-kidney.jpg';

const ORGANIZATION = {
  '@context': 'https://schema.org',
  '@type': 'PharmaceuticalCompany',
  name: NAME,
  url: DOMAIN,
  logo: LOGO,
  image: `${DOMAIN}/${DEFAULT_IMAGE}`,
  description: 'Himeros Pharma — advancing healthcare through science-backed pharmaceutical therapies in Andrology, Sexology, Nephrology, Urology, and IVF/Gynecology. Quality medicines, trusted by healthcare professionals across India.',
  address: {
    '@type': 'PostalAddress', streetAddress: 'Himeros Pharma', addressLocality: 'Jaipur',
    addressRegion: 'Rajasthan', addressCountry: 'IN'
  },
  contactPoint: {
    '@type': 'ContactPoint', telephone: '+91-141-4082061', contactType: 'customer service',
    email: 'info@himerospharma.com', availableLanguage: ['English', 'Hindi']
  },
  sameAs: [
    'https://www.linkedin.com/company/himeros-pharma',
    'https://www.instagram.com/himerospharma',
    'https://youtube.com/@himerospharma-n6p'
  ]
};

const PARENT = {
  product: ['Products', 'products'], blog: ['Blog', 'blog'],
  segment: ['Segments', 'segment'], event: ['Events', 'gallery']
};
const OG_TYPE = { product: 'product', blog: 'article', segment: 'website', event: 'website' };

const pageUrl = (slug) => `${DOMAIN}/${slug}`;
const escSeo = (v) => esc(v).replace(/'/g, '&#x27;'); // matches Python's html.escape
const ld = (node) => `    <script type="application/ld+json">\n${JSON.stringify(node, null, 2).replace(/</g, '\\u003c')}\n    </script>`;

// page: { kind, slug, title, description, image, published, modified }
function seoBlock(page) {
  const url = pageUrl(page.slug);
  const file = page.image || DEFAULT_IMAGE;
  const image = file.startsWith('https://') ? file : `${DOMAIN}/${encodeURI(file)}`;
  const title = escSeo(page.title);
  const description = escSeo(page.description);
  let keywords = "Himeros Pharma, pharmaceutical, Jaipur, Rajasthan, men's health, kidney care, IVF, gynecology, sexology";
  if (page.kind === 'product') keywords += `, ${page.title}`;
  if (page.kind === 'blog') keywords += `, health article, ${page.title}, wellness guide`;

  const meta = `    <!-- SEO Meta Tags -->
    <meta name="description" content="${description}">
    <meta name="keywords" content="Himeros Pharma, ${esc(keywords)}">
    <link rel="canonical" href="${url}">

    <!-- Open Graph / Facebook -->
    <meta property="og:title" content="${title}">
    <meta property="og:type" content="${OG_TYPE[page.kind]}">
    <meta property="og:url" content="${url}">
    <meta property="og:image" content="${image}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:description" content="${description}">
    <meta property="og:site_name" content="${NAME}">
    <meta property="og:locale" content="en_IN">

    <!-- Twitter Card -->
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${title}">
    <meta name="twitter:description" content="${description}">
    <meta name="twitter:image" content="${image}">
    <meta name="twitter:site" content="@himerospharma">

    <!-- /SEO Meta Tags -->
`;

  let main;
  if (page.kind === 'product') {
    main = {
      '@context': 'https://schema.org', '@type': 'Product', name: page.title, description: page.description,
      image, brand: { '@type': 'Brand', name: NAME }, url,
      offers: { '@type': 'Offer', url, priceCurrency: 'INR', availability: 'https://schema.org/InStock' }
    };
  } else if (page.kind === 'blog') {
    main = {
      '@context': 'https://schema.org', '@type': 'BlogPosting', headline: page.title, description: page.description,
      image, datePublished: page.published, dateModified: page.modified,
      author: { '@type': 'Organization', name: NAME },
      publisher: { '@type': 'Organization', name: NAME, logo: { '@type': 'ImageObject', url: LOGO } }, url
    };
  } else {
    main = {
      '@context': 'https://schema.org', '@type': 'WebPage', name: page.title, description: page.description, url,
      isPartOf: { '@type': 'Website', name: NAME, url: DOMAIN }
    };
  }
  const [parentName, parentSlug] = PARENT[page.kind];
  const crumbs = [['Home', `${DOMAIN}/`], [parentName, pageUrl(parentSlug)], [page.title, url]];
  const breadcrumb = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: crumbs.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item }))
  };
  return `${meta}\n${[ORGANIZATION, main, breadcrumb].map(ld).join('\n\n')}\n`;
}

function applySeo(html, page) {
  const out = html.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${esc(page.title)}</title>`);
  const start = out.indexOf('    <!-- SEO Meta Tags -->');
  if (start < 0) throw new Error('Page layout changed: could not find the SEO block');
  const end = out.indexOf('  </head>', start);
  if (end < 0) throw new Error('Page layout changed: could not find the end of the page head');
  // Two older articles carry a second description above the block.
  const before = out.slice(0, start).replace(/^[ \t]*<meta name="description"[^>]*>\n/gm, '');
  return before + seoBlock(page) + out.slice(end);
}

module.exports = { applySeo, pageUrl, DOMAIN };
