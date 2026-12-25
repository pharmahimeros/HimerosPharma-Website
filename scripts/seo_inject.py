"""
SEO Meta Tag Injector for Himeros Pharma static HTML site.

This script adds SEO-critical <head> elements to every HTML page:
  - meta description
  - canonical URL
  - Open Graph tags (og:title, og:type, og:url, og:image, og:description, og:site_name, og:locale)
  - Twitter Card tags
  - JSON-LD structured data (Organization + WebPage, plus Product or BlogPosting where applicable)

Usage:
    python scripts/seo_inject.py

Before running:
  1. Review PAGE_CONFIG below to set per-page titles, descriptions, types, and images.
  2. Run:  python scripts/seo_inject.py  (safe to re-run; replaces the earlier block)
  3. Commit and deploy to Vercel.
"""

from pathlib import Path
import re
import json
import html as html_mod

# =============================================================================
# CONFIGURATION
# =============================================================================

# The live host. himerospharma.in redirects here, so search engines need the www form.
SITE_DOMAIN = "https://www.himerospharma.in"
SITE_NAME = "Himeros Pharma"
SITE_LOGO = "/assets/brand/himeros-white-logo.png"
DEFAULT_OG_IMAGE = "/assets/pages/hero-kidney.jpg"
DEFAULT_DESCRIPTION = (
    "Himeros Pharma — advancing healthcare through science-backed pharmaceutical "
    "therapies in Andrology, Sexology, Nephrology, Urology, and IVF/Gynecology. "
    "Quality medicines, trusted by healthcare professionals across India."
)

ORGANIZATION_JSON_LD = {
    "@context": "https://schema.org",
    "@type": "PharmaceuticalCompany",
    "name": "Himeros Pharma",
    "url": SITE_DOMAIN,
    "logo": f"{SITE_DOMAIN}{SITE_LOGO}",
    "image": f"{SITE_DOMAIN}{DEFAULT_OG_IMAGE}",
    "description": DEFAULT_DESCRIPTION,
    "address": {
        "@type": "PostalAddress",
        "streetAddress": "Himeros Pharma",
        "addressLocality": "Jaipur",
        "addressRegion": "Rajasthan",
        "addressCountry": "IN",
    },
    "contactPoint": {
        "@type": "ContactPoint",
        "telephone": "+91-141-4082061",
        "contactType": "customer service",
        "email": "info@himerospharma.com",
        "availableLanguage": ["English", "Hindi"],
    },
    "sameAs": [
        "https://www.linkedin.com/company/himeros-pharma",
        "https://www.instagram.com/himerospharma",
        "https://youtube.com/@himerospharma-n6p",
    ],
}

# Per-page SEO configuration.
# Key = filename (relative to repo root).
# Values:
#   title         - override <title> (optional; keeps existing if omitted)
#   description   - meta description + og:description (RECOMMENDED for every page)
#   type          - "website" | "product" | "article" (controls JSON-LD type)
#   image         - og:image path (optional; uses DEFAULT_OG_IMAGE if omitted)
#   price         - for product pages (optional)
#   currency      - default INR
#   brand         - product brand (optional)
PAGE_CONFIG = {
    # --- Core ---
    "index.html": {
        "title": "Himeros Pharma - Specialty Pharmaceuticals, Jaipur",
        "description": (
            "Himeros Pharma turns scientific breakthroughs into therapies that improve lives. "
            "Specialty pharmaceuticals in Andrology, Sexology, Nephrology, Urology & IVF/Gynecology. "
            "Based in Jaipur, Rajasthan."
        ),
        "type": "website",
    },
    "about.html": {
        "title": "About Us - Himeros Pharma",
        "description": (
            "About Himeros Pharma — established in 2019, based in Jaipur, Rajasthan. "
            "Quality-focused pharmaceutical solutions driving innovation in men's health, "
            "kidney care, and women's health."
        ),
        "type": "website",
    },
    "segment.html": {
        "title": "Therapeutic Segments - Himeros Pharma",
        "description": (
            "Our therapeutic segments: Andrology/Sexology, Nephrology/Urology, and IVF/Gynecology. "
            "Specialized healthcare solutions from Himeros Pharma."
        ),
        "type": "website",
    },
    "segment-andrology.html": {
        "description": (
            "Andrology & Sexology segment — men's health solutions including erectile dysfunction, "
            "male infertility, and sexual wellness products by Himeros Pharma."
        ),
        "type": "website",
    },
    "segment-nephrology.html": {
        "description": (
            "Nephrology & Urology segment — kidney care solutions for dialysis, albuminuria, "
            "and diabetic kidney disease by Himeros Pharma."
        ),
        "type": "website",
    },
    "segment-gynecology.html": {
        "description": (
            "IVF & Gynecology segment — women's health and fertility support solutions "
            "by Himeros Pharma."
        ),
        "type": "website",
    },
    "segment-sexology.html": {
        "description": (
            "Sexology segment — sexual health and wellness solutions by Himeros Pharma."
        ),
        "type": "website",
    },
    "products.html": {
        "description": (
            "Explore the complete Himeros Pharma product portfolio — specialty pharmaceuticals "
            "for men's health, kidney care, sexual wellness, and IVF support."
        ),
        "type": "website",
    },
    "blog.html": {
        "title": "Blog - Himeros Pharma",
        "description": (
            "Himeros Pharma blog — latest articles on men's health, kidney care, sexual wellness, "
            "fertility, and pharmaceutical innovation."
        ),
        "type": "website",
    },
    "books.html": {
        "description": (
            "Medical books and publications by Himeros Pharma for healthcare professionals."
        ),
        "type": "website",
    },
    "gallery.html": {
        "description": (
            "Himeros Pharma gallery — events, conferences, and company milestones."
        ),
        "type": "website",
    },
    "career.html": {
        "description": (
            "Careers at Himeros Pharma — join our team advancing healthcare innovation in Jaipur."
        ),
        "type": "website",
    },
    "contact.html": {
        "title": "Contact Us - Himeros Pharma",
        "description": (
            "Contact Himeros Pharma — inquiries, partnerships, and support. Based in Jaipur, Rajasthan."
        ),
        "type": "website",
    },
    "andrology_content.html": {
        "description": (
            "Andrology content hub — educational resources on men's health and sexual wellness."
        ),
        "type": "website",
    },

    # --- Products (type: product) ---
    "product-acytron-forte.html": {
        "description": (
            "Acytron Forte — nephroprotective formulation with NAC, Taurine, Vitamin B6 & Folic Acid "
            "for dialysis, albuminuria, and diabetic kidney disease management."
        ),
        "type": "product",
        "image": "/assets/products/acytron-forte_nobg-2.png",
        "brand": "Himeros Pharma",
    },
    "product-acytron-kd.html": {
        "description": "Acytron KD — kidney care support by Himeros Pharma.",
        "type": "product",
        "image": "/assets/products/acytron-kd.png",
        "brand": "Himeros Pharma",
    },
    "product-alpha-kd.html": {
        "description": "Alpha KD — keto analogue supplement for kidney care by Himeros Pharma.",
        "type": "product",
        "image": "/assets/products/alpha-kd.png",
        "brand": "Himeros Pharma",
    },
    "product-alpha-kd-ds.html": {
        "description": "Alpha KD DS — double strength keto analogue for kidney care by Himeros Pharma.",
        "type": "product",
        "image": "/assets/products/alpha-kd-ds.png",
        "brand": "Himeros Pharma",
    },
    "product-androwin.html": {
        "description": "Androwin — male infertility and IVF support supplement by Himeros Pharma.",
        "type": "product",
        "image": "/assets/products/androwin_nobg.png",
        "brand": "Himeros Pharma",
    },
    "product-curepcos.html": {
        "description": "CurePCOS-M — metformin hydrochloride, inositols, L-methylfolate and mecobalamin tablets by Himeros Pharma. Use only as directed by your healthcare professional.",
        "type": "product",
        "image": "/assets/products/curepcos.png",
        "brand": "Himeros Pharma",
    },
    "product-durahim-30.html": {
        "description": "Durahim 30 — men's sexual wellness product by Himeros Pharma.",
        "type": "product",
        "image": "/assets/products/durahim-30.png",
        "brand": "Himeros Pharma",
    },
    "product-durahim-60.html": {
        "description": "Durahim 60 — men's sexual wellness product by Himeros Pharma.",
        "type": "product",
        "image": "/assets/products/durahim-60.png",
        "brand": "Himeros Pharma",
    },
    "product-durahim-gel.html": {
        "description": "Durahim Gel — topical men's wellness product by Himeros Pharma.",
        "type": "product",
        "image": "/assets/products/durahim-gel.png",
        "brand": "Himeros Pharma",
    },
    "product-embry-s.html": {
        "description": "Embry-S — IVF and fertility support by Himeros Pharma.",
        "type": "product",
        "image": "/assets/products/embry-s.png",
        "brand": "Himeros Pharma",
    },
    "product-erectlong.html": {
        "description": "ErectLong — erectile dysfunction support by Himeros Pharma.",
        "type": "product",
        "image": "/assets/products/erectlong.png",
        "brand": "Himeros Pharma",
    },
    "product-foliguard.html": {
        "description": "FoliGuard — hair and follicle support by Himeros Pharma.",
        "type": "product",
        "image": "/assets/products/foliguard.png",
        "brand": "Himeros Pharma",
    },
    "product-himdriol.html": {
        "description": "Himdriol — testosterone undecanoate 40 mg softgel capsules by Himeros Pharma. Use only as directed by your healthcare professional.",
        "type": "product",
        "image": "/assets/products/himdriol.png",
        "brand": "Himeros Pharma",
    },
    "product-himract-capsule.html": {
        "description": "Himract Capsule — male sexual vitality and performance by Himeros Pharma.",
        "type": "product",
        "image": "/assets/products/himract_nobg.png",
        "brand": "Himeros Pharma",
    },
    "product-himract-gel.html": {
        "description": "Himract Gel — topical men's wellness by Himeros Pharma.",
        "type": "product",
        "image": "/assets/products/himract_gel.png",
        "brand": "Himeros Pharma",
    },
    "product-himract-gold.html": {
        "description": "Himract Gold — advanced male sexual performance by Himeros Pharma.",
        "type": "product",
        "image": "/assets/products/himract-gold-med_nobg.png",
        "brand": "Himeros Pharma",
    },
    "product-himract-pro.html": {
        "description": "Himract Pro — male sexual dysfunction and infertility support by Himeros Pharma.",
        "type": "product",
        "image": "/assets/products/himract-pro_nobg-2.png",
        "brand": "Himeros Pharma",
    },
    "product-himtam-d.html": {
        "description": "HimTam-D — tamsulosin hydrochloride (prolonged-release) and dutasteride capsules by Himeros Pharma. Use only as directed by your healthcare professional.",
        "type": "product",
        "image": "/assets/products/himtam-d.png",
        "brand": "Himeros Pharma",
    },
    "product-librt-pro.html": {
        "description": "Librt Pro — libido support supplement by Himeros Pharma.",
        "type": "product",
        "image": "/assets/products/librt-pro.png",
        "brand": "Himeros Pharma",
    },
    "product-librt-tablet.html": {
        "description": "Librt Tablet — libido support by Himeros Pharma.",
        "type": "product",
        "image": "/assets/products/librt-tablet.png",
        "brand": "Himeros Pharma",
    },
    "product-prokd-15.html": {
        "description": "ProKD 15 — kidney care support by Himeros Pharma.",
        "type": "product",
        "image": "/assets/products/prokd-15.png",
        "brand": "Himeros Pharma",
    },
    "product-prokd-45.html": {
        "description": "ProKD 45 — kidney care support by Himeros Pharma.",
        "type": "product",
        "image": "/assets/products/prokd-45.png",
        "brand": "Himeros Pharma",
    },
    "product-rekover.html": {
        "description": "Rekover — recovery support supplement by Himeros Pharma.",
        "type": "product",
        "image": "/assets/products/rekover.png",
        "brand": "Himeros Pharma",
    },
    "product-stoxlate.html": {
        "description": "Stoxlate — health supplement by Himeros Pharma.",
        "type": "product",
        "image": "/assets/products/stoxlate.png",
        "brand": "Himeros Pharma",
    },
    "product-tadox-10.html": {
        "description": "Tadox 10 — micronized tadalafil 10 mg tablets by Himeros Pharma. Use only as directed by your healthcare professional.",
        "type": "product",
        "image": "/assets/products/tadox-10.png",
        "brand": "Himeros Pharma",
    },
    "product-tadox-2-5.html": {
        "description": "Tadox 2.5 — low-dose micronized tadalafil tablets by Himeros Pharma. Use only as directed by your healthcare professional.",
        "type": "product",
        "image": "/assets/products/tadox-2-5.png",
        "brand": "Himeros Pharma",
    },
    "product-tadox-5.html": {
        "description": "Tadox 5 — micronized tadalafil 5 mg tablets by Himeros Pharma. Use only as directed by your healthcare professional.",
        "type": "product",
        "image": "/assets/products/tadox-5.png",
        "brand": "Himeros Pharma",
    },
    "product-tadox-dp.html": {
        "description": "Tadox DP — dapoxetine hydrochloride and tadalafil tablets by Himeros Pharma. Use only as directed by your healthcare professional.",
        "type": "product",
        "image": "/assets/products/tadox-dp.png",
        "brand": "Himeros Pharma",
    },

    # --- Blogs (type: article) ---
    "blog-award-2024.html": {
        "description": "Himeros Pharma award 2024 — recognition and achievements.",
        "type": "article",
        "image": "/assets/pages/hero-kidney.jpg",
    },
    "blog-chronic-kidney-disease.html": {
        "description": "Chronic Kidney Disease: causes, symptoms, treatment and alpha-keto analogues.",
        "type": "article",
        "image": "/assets/pages/pharm-1.jpg",
    },
    "blog-ed-heart-marker.html": {
        "description": "Erectile dysfunction and heart health marker awareness.",
        "type": "article",
        "image": "/assets/pages/pharm-2.jpg",
    },
    "blog-inhaler-launch.html": {
        "description": "New inhaler launch by Himeros Pharma.",
        "type": "article",
        "image": "/assets/pages/pharm-3.jpg",
    },
    "blog-isr-2025.html": {
        "description": "ISR 2025 conference coverage by Himeros Pharma.",
        "type": "article",
        "image": "/assets/pages/pharm-4.jpg",
    },
    "blog-kidney-nutrition.html": {
        "description": "Kidney nutrition guide for patients by Himeros Pharma.",
        "type": "article",
        "image": "/assets/pages/hero-kidney.jpg",
    },
    "blog-low-libido.html": {
        "description": "Understanding and managing low libido — men's health guide.",
        "type": "article",
        "image": "/assets/pages/pharm-1.jpg",
    },
    "blog-male-infertility.html": {
        "description": "Male infertility causes, diagnosis and treatment options.",
        "type": "article",
        "image": "/assets/pages/pharm-2.jpg",
    },
    "blog-nutritional-supplements.html": {
        "description": "Nutritional supplements guide for better health outcomes.",
        "type": "article",
        "image": "/assets/pages/pharm-3.jpg",
    },

    # --- Events ---
    "event-androcon.html": {
        "description": "AndroCon event — Himeros Pharma participation and highlights.",
        "type": "website",
    },
    "event-avatar.html": {
        "description": "Avatar event — Himeros Pharma highlights.",
        "type": "website",
    },
    "event-dns.html": {
        "description": "DNS event — Himeros Pharma participation.",
        "type": "website",
    },
    "event-ezusicon.html": {
        "description": "Ezusicon event — Himeros Pharma highlights.",
        "type": "website",
    },
    "event-inhouse.html": {
        "description": "In-house event — Himeros Pharma team activities.",
        "type": "website",
    },
    "event-midsexcon.html": {
        "description": "MidSexCon event — Himeros Pharma participation.",
        "type": "website",
    },
    "event-sexcon-2026.html": {
        "description": "SEXCON 2026 Jaipur — Himeros Pharma event highlights, 20th September 2026.",
        "type": "website",
        "image": "/assets/pages/hero-family.jpg",
    },
    "event-sexcon-goa.html": {
        "description": "SEXCON Goa — Himeros Pharma event highlights.",
        "type": "website",
    },
    "event-sexcon-hyderabad.html": {
        "description": "SEXCON Hyderabad — Himeros Pharma event highlights.",
        "type": "website",
    },
    "event-sexcon-jaipur.html": {
        "description": "SEXCON Jaipur — Himeros Pharma event highlights.",
        "type": "website",
    },
    "event-sexcon-vijayawada.html": {
        "description": "SEXCON Vijayawada — Himeros Pharma event highlights.",
        "type": "website",
    },
}

# Pages to skip entirely (private / utility)
SKIP_PAGES = {"dashboard.html", "career-apply.html", "product-enquiry.html", "andrology_content.html"}

# =============================================================================
# HELPERS
# =============================================================================

ROOT = Path(__file__).resolve().parent.parent  # repo root (parent of scripts/)


def read_page(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def write_page(path: Path, content: str) -> None:
    path.write_text(content, encoding="utf-8")


def extract_title(content: str) -> str:
    m = re.search(r"<title>(.*?)</title>", content, re.DOTALL | re.IGNORECASE)
    return m.group(1).strip() if m else "Himeros Pharma"


def extract_h1(content: str) -> str:
    m = re.search(r"<h1[^>]*>(.*?)</h1>", content, re.DOTALL | re.IGNORECASE)
    if not m:
        return ""
    inner = re.sub(r"<[^>]+>", "", m.group(1))
    return html_mod.unescape(inner).strip()


def slug_from_filename(filename: str) -> str:
    return filename.replace(".html", "")


def canonical_url(filename: str) -> str:
    if filename == "index.html":
        return SITE_DOMAIN + "/"
    # vercel.json sets cleanUrls, so /page.html redirects to /page
    return f"{SITE_DOMAIN}/{slug_from_filename(filename)}"


def og_image_for(page_config: dict) -> str:
    img = page_config.get("image", DEFAULT_OG_IMAGE)
    return f"{SITE_DOMAIN}{img}" if img.startswith("/") else img


def build_meta_block(page_config: dict, title: str, filename: str) -> str:
    """Build the SEO <meta> block to insert inside <head>."""
    desc = page_config.get("description", DEFAULT_DESCRIPTION)
    desc_escaped = html_mod.escape(desc, quote=True)
    title_escaped = html_mod.escape(title, quote=True)
    canon = canonical_url(filename)
    og_type = page_config.get("type", "website")
    og_img = og_image_for(page_config)

    lines = [
        '    <!-- SEO Meta Tags -->',
        f'    <meta name="description" content="{desc_escaped}">',
        f'    <meta name="keywords" content="Himeros Pharma, {_keywords_for(page_config, title)}">',
        f'    <link rel="canonical" href="{canon}">',
        '',
        '    <!-- Open Graph / Facebook -->',
        f'    <meta property="og:title" content="{title_escaped}">',
        f'    <meta property="og:type" content="{og_type}">',
        f'    <meta property="og:url" content="{canon}">',
        f'    <meta property="og:image" content="{og_img}">',
        f'    <meta property="og:image:width" content="1200">',
        f'    <meta property="og:image:height" content="630">',
        f'    <meta property="og:description" content="{desc_escaped}">',
        f'    <meta property="og:site_name" content="{SITE_NAME}">',
        f'    <meta property="og:locale" content="en_IN">',
        '',
        '    <!-- Twitter Card -->',
        f'    <meta name="twitter:card" content="summary_large_image">',
        f'    <meta name="twitter:title" content="{title_escaped}">',
        f'    <meta name="twitter:description" content="{desc_escaped}">',
        f'    <meta name="twitter:image" content="{og_img}">',
        f'    <meta name="twitter:site" content="@himerospharma">',
        '',
        '    <!-- /SEO Meta Tags -->',
        '',
    ]
    return "\n".join(lines)


def _keywords_for(page_config: dict, title: str) -> str:
    base = "Himeros Pharma, pharmaceutical, Jaipur, Rajasthan, men's health, kidney care, IVF, gynecology, sexology"
    ptype = page_config.get("type", "website")
    if ptype == "product":
        base += f", {title}"
    elif ptype == "article":
        base += f", health article, {title}, wellness guide"
    return base


def build_json_ld(page_config: dict, title: str, filename: str, h1: str) -> str:
    """Build JSON-LD structured data block."""
    desc = page_config.get("description", DEFAULT_DESCRIPTION)
    canon = canonical_url(filename)
    ptype = page_config.get("type", "website")

    nodes = [ORGANIZATION_JSON_LD]

    if ptype == "product":
        product_ld = {
            "@context": "https://schema.org",
            "@type": "Product",
            "name": title,
            "description": desc,
            "image": og_image_for(page_config),
            "brand": {
                "@type": "Brand",
                "name": page_config.get("brand", "Himeros Pharma"),
            },
            "url": canon,
            "offers": {
                "@type": "Offer",
                "url": canon,
                "priceCurrency": "INR",
                "availability": "https://schema.org/InStock",
            },
        }
        if page_config.get("price"):
            product_ld["offers"]["price"] = page_config["price"]
        nodes.append(product_ld)
    elif ptype == "article":
        article_ld = {
            "@context": "https://schema.org",
            "@type": "BlogPosting",
            "headline": title,
            "description": desc,
            "image": og_image_for(page_config),
            "datePublished": "2026-10-26",
            "dateModified": "2026-10-26",
            "author": {
                "@type": "Organization",
                "name": "Himeros Pharma",
            },
            "publisher": {
                "@type": "Organization",
                "name": "Himeros Pharma",
                "logo": {
                    "@type": "ImageObject",
                    "url": f"{SITE_DOMAIN}{SITE_LOGO}",
                },
            },
            "url": canon,
        }
        nodes.append(article_ld)
    else:
        webpage_ld = {
            "@context": "https://schema.org",
            "@type": "WebPage",
            "name": title,
            "description": desc,
            "url": canon,
            "isPartOf": {
                "@type": "Website",
                "name": SITE_NAME,
                "url": SITE_DOMAIN,
            },
        }
        nodes.append(webpage_ld)

    # BreadcrumbList for non-home pages
    if filename != "index.html":
        breadcrumb = {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE_DOMAIN + "/"},
            ],
        }
        # Add 1-2 intermediate segments based on filename prefix
        pos = 2
        if filename.startswith("product-"):
            breadcrumb["itemListElement"].append(
                {"@type": "ListItem", "position": pos, "name": "Products", "item": f"{SITE_DOMAIN}/products"}
            )
            pos += 1
        elif filename.startswith("blog-"):
            breadcrumb["itemListElement"].append(
                {"@type": "ListItem", "position": pos, "name": "Blog", "item": f"{SITE_DOMAIN}/blog"}
            )
            pos += 1
        elif filename.startswith("segment-"):
            breadcrumb["itemListElement"].append(
                {"@type": "ListItem", "position": pos, "name": "Segments", "item": f"{SITE_DOMAIN}/segment"}
            )
            pos += 1
        elif filename.startswith("event-"):
            breadcrumb["itemListElement"].append(
                {"@type": "ListItem", "position": pos, "name": "Events", "item": f"{SITE_DOMAIN}/gallery"}
            )
            pos += 1
        breadcrumb["itemListElement"].append(
            {"@type": "ListItem", "position": pos, "name": title, "item": canon}
        )
        nodes.append(breadcrumb)

    json_ld_blocks = []
    for node in nodes:
        json_ld_blocks.append(
            f'    <script type="application/ld+json">\n{json.dumps(node, ensure_ascii=False, indent=2)}\n    </script>'
        )
    return "\n\n".join(json_ld_blocks)


SEO_BLOCK = re.compile(r"[ \t]*<!-- SEO Meta Tags -->.*?(?=[ \t]*</head>)", re.DOTALL | re.IGNORECASE)


def ensure_doctype(content: str) -> str:
    """Without a doctype browsers fall back to quirks mode."""
    bom = "\ufeff" if content.startswith("\ufeff") else ""
    body = content[len(bom):]
    if body.lstrip().lower().startswith("<!doctype"):
        return content
    return f"{bom}<!DOCTYPE html>\n{body}"


def inject_seo(content: str, page_config: dict, filename: str) -> str:
    title = extract_title(content)
    if page_config.get("title"):
        title = page_config["title"]
        content = re.sub(
            r"<title>.*?</title>",
            lambda _: f"<title>{html_mod.escape(title, quote=False)}</title>",
            content,
            count=1,
            flags=re.DOTALL | re.IGNORECASE,
        )
    h1 = extract_h1(content)

    # Build the full head insertion
    meta_block = build_meta_block(page_config, title, filename)
    json_ld_block = build_json_ld(page_config, title, filename, h1)

    insertion = meta_block + "\n" + json_ld_block + "\n"

    # Insert right before </head>
    if re.search(r"</head>", content, re.IGNORECASE):
        content = re.sub(
            r"[ \t]*</head>",
            lambda _: insertion + "  </head>",
            content,
            count=1,
            flags=re.IGNORECASE,
        )
    else:
        # Fallback: prepend after <html ...>
        content = re.sub(r"(<html[^>]*>)", r"\1\n<head>\n" + insertion + "</head>", content, count=1)

    return content


def main():
    html_files = sorted(ROOT.glob("*.html"))
    processed = 0
    skipped = 0

    for path in html_files:
        filename = path.name
        if filename in SKIP_PAGES:
            print(f"[SKIP] {filename} (private/utility)")
            skipped += 1
            continue

        cfg = PAGE_CONFIG.get(filename, {"description": DEFAULT_DESCRIPTION, "type": "website"})
        content = original = read_page(path)

        # Drop the block from an earlier run so config changes reach every page
        content = SEO_BLOCK.sub("", content, count=1)

        new_content = ensure_doctype(inject_seo(content, cfg, filename))
        if new_content == original:
            print(f"[SAME] {filename}")
            skipped += 1
            continue
        write_page(path, new_content)
        print(f"[OK] {filename}")
        processed += 1

    print(f"\nDone: {processed} pages updated, {skipped} skipped.")
    print("\nNext steps:")
    print("  1. Review PAGE_CONFIG descriptions for accuracy.")
    print("  2. Deploy to Vercel and submit sitemap.xml to Google Search Console.")


if __name__ == "__main__":
    main()
