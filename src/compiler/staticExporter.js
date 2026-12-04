import { CURATED_GOOGLE_FONTS, DEFAULT_CONTAINER_LAYOUT, VIEWPORTS } from "../core/constants.js";
import {
  ensureProjectCustomCode,
  ensureProjectNavigation,
  ensureProjectTokens,
  getLeafHtmlChild,
  getPageAcorns,
  getViewAcorn,
  isLeafAcorn
} from "../core/schema.js";
import { escapeHtml, formatRichInlineText } from "../ui/renderElement.js";

const SEMANTIC_CONTAINER_TAGS = new Set(["div", "header", "nav", "main", "section", "article", "aside", "footer"]);

function sanitizeStaticSvg(raw) {
  let s = String(raw || "").trim();
  if (!s.includes("<svg")) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/></svg>';
  }
  s = s.replace(/<script[\s\S]*?<\/script>/gi, "");
  s = s.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  s = s.replace(/javascript:/gi, "");
  return s;
}

function collectGoogleFontFamilies(project, pages) {
  const tokens = ensureProjectTokens(project);
  const candidates = new Set();
  if (tokens.headingFont) candidates.add(tokens.headingFont);
  if (tokens.bodyFont) candidates.add(tokens.bodyFont);
  const scanNode = (n) => {
    if (!n || typeof n !== "object") return;
    if (n.fontFamily) {
      for (const gf of CURATED_GOOGLE_FONTS) {
        if (String(n.fontFamily).includes(gf)) candidates.add(gf);
      }
    }
    for (const c of n.children || []) scanNode(c);
  };
  for (const p of pages) {
    if (p.typography?.fontFamily) {
      for (const gf of CURATED_GOOGLE_FONTS) {
        if (String(p.typography.fontFamily).includes(gf)) candidates.add(gf);
      }
    }
    for (const v of p.children || []) scanNode(v);
  }
  return CURATED_GOOGLE_FONTS.filter(f => candidates.has(f));
}

function buildGoogleFontsHref(families) {
  if (!families || !families.length) return "";
  const query = families
    .map(f => `family=${encodeURIComponent(f).replace(/%20/g, "+")}:wght@400;500;600;700`)
    .join("&");
  return `https://fonts.googleapis.com/css2?${query}&display=swap`;
}

function pxToRem(px) {
  const val = Number(px || 0) / 16;
  return `${Number(val.toFixed(3))}rem`;
}

function slugifyPageName(name) {
  return String(name || "page")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "page";
}

function buildPageFilenameMap(pages) {
  const map = new Map();
  const used = new Set();
  pages.forEach((page, idx) => {
    const customSlug = page.slug ? slugifyPageName(page.slug) : "";
    let filename = customSlug
      ? `${customSlug}.html`
      : (idx === 0 ? "index.html" : `${slugifyPageName(page.name)}.html`);
    if (used.has(filename)) {
      const base = customSlug || slugifyPageName(page.name);
      filename = `${base}-${idx + 1}.html`;
    }
    used.add(filename);
    map.set(page.id, filename);
  });
  return map;
}

export function getPageFilename(pages, pageId) {
  return buildPageFilenameMap(pages).get(pageId) || "index.html";
}

function sanitizeClassId(id) {
  return String(id || "node").replace(/[^a-z0-9_-]/gi, "_");
}

function decodeDataUri(dataUri) {
  const match = /^data:([^;,]+)(;base64)?,([\s\S]*)$/i.exec(String(dataUri || ""));
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const isBase64 = Boolean(match[2]);
  const raw = match[3] || "";
  const extMap = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/webp": "webp",
    "image/gif": "gif",
    "image/svg+xml": "svg",
    "audio/mpeg": "mp3",
    "audio/wav": "wav",
    "video/mp4": "mp4",
    "application/pdf": "pdf"
  };
  const ext = extMap[mime] || mime.split("/")[1]?.replace(/[^a-z0-9]/g, "") || "bin";
  let bytes;
  if (isBase64) {
    if (typeof Buffer !== "undefined") {
      bytes = new Uint8Array(Buffer.from(raw, "base64"));
    } else {
      const bin = atob(raw);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    }
  } else {
    bytes = new TextEncoder().encode(decodeURIComponent(raw));
  }
  return { ext, bytes };
}

function createAssetBundler() {
  const byUri = new Map();
  const assetFiles = [];
  let seq = 0;

  const bundleUrl = (url, hintName = "asset") => {
    const val = String(url || "");
    if (!val.startsWith("data:")) return val;
    if (byUri.has(val)) return byUri.get(val);
    const decoded = decodeDataUri(val);
    if (!decoded) return val;
    seq += 1;
    const slug = slugifyPageName(hintName).slice(0, 24);
    const relPath = `assets/${slug}-${seq}.${decoded.ext}`;
    byUri.set(val, relPath);
    assetFiles.push({ path: relPath, content: decoded.bytes });
    return relPath;
  };

  return { bundleUrl, assetFiles };
}

function resolveNavHref(item, pageHrefMap) {
  if (item.linkTo && pageHrefMap.get(item.linkTo)) return pageHrefMap.get(item.linkTo);
  return item.href || "#";
}

function isSubGroupNode(node) {
  return Boolean(node && node.type === "group" && !isLeafAcorn(node));
}

function collectGroupHtmlNodes(grp) {
  const out = [];
  const walk = (list) => {
    for (const c of list || []) {
      if (c.visible === false) continue;
      if (isSubGroupNode(c)) walk(c.children);
      else out.push({ wrapper: c, el: getLeafHtmlChild(c) || c });
    }
  };
  walk(grp?.children || []);
  return out;
}

function containerHasInputs(node) {
  for (const ch of (node.children || [])) {
    const el = getLeafHtmlChild(ch) || ch;
    if (["textbox", "email", "password", "number", "textarea", "select", "checkbox", "radio", "date", "range"].includes(el.type)) {
      return true;
    }
    if (ch.type === "group" && !isLeafAcorn(ch) && containerHasInputs(ch)) return true;
  }
  return false;
}

function renderNavNodeHtml(node, el, currentPageId, pageHrefMap, navigation, indent, ctx = null) {
  const cls = `oak-acorn acorn-${sanitizeClassId(node.id)} oak-nav`;
  const menus = navigation?.menus || [];
  const menu = menus.find(m => m.id === (el.menuId || navigation?.activeMenuId)) || menus[0] || {
    id: "nav_main",
    name: "Main Menu",
    orientation: "horizontal",
    sticky: false,
    mobileMode: "dots",
    brandLabel: "oak Site",
    cta: { label: "", linkTo: "", href: "" },
    items: []
  };
  const navId = sanitizeClassId(node.id);
  const orientCls = menu.orientation === "vertical" ? "oak-nav--vertical" : "oak-nav--horizontal";
  const stickyCls = menu.sticky ? " oak-nav--sticky" : "";
  const mode = menu.mobileMode === "hamburger" ? "drawer" : (menu.mobileMode || "dots");
  const modeCls = ` oak-nav--mobile-${mode}`;

  const itemsHtml = (menu.items || []).map((item, idx) => {
    const href = resolveNavHref(item, pageHrefMap);
    const isCurrent = item.linkTo && item.linkTo === currentPageId;
    const activeCls = isCurrent ? " is-active" : "";
    const ariaCurrent = isCurrent ? ' aria-current="page"' : "";
    const hasSubs = Array.isArray(item.children) && item.children.length > 0;
    if (!hasSubs) {
      return `${indent}      <li><a class="oak-nav-link${activeCls}" href="${escapeHtml(href)}"${ariaCurrent}>${escapeHtml(item.label)}</a></li>`;
    }
    const subs = item.children.map(sub => {
      const shref = resolveNavHref(sub, pageHrefMap);
      const subCurrent = sub.linkTo && sub.linkTo === currentPageId ? ' class="oak-nav-sublink is-active" aria-current="page"' : ' class="oak-nav-sublink"';
      return `${indent}            <li><a${subCurrent} href="${escapeHtml(shref)}">${escapeHtml(sub.label)}</a></li>`;
    }).join("\n");
    return `${indent}      <li class="oak-nav-dropdown">
${indent}        <details>
${indent}          <summary class="oak-nav-link oak-nav-anchor-${navId}-${idx}${activeCls}"${ariaCurrent}>${escapeHtml(item.label)} &#9662;</summary>
${indent}          <ul class="oak-nav-submenu oak-nav-sub-${navId}-${idx}">
${subs}
${indent}          </ul>
${indent}        </details>
${indent}      </li>`;
  }).join("\n");

  const ctaHtml = menu.cta?.label
    ? `\n${indent}    <a class="oak-nav-cta" href="${escapeHtml(resolveNavHref(menu.cta, pageHrefMap))}">${escapeHtml(menu.cta.label)}</a>`
    : "";
  if (menu.includeThemeToggle && ctx) ctx.hasThemeToggle = true;
  const themeToggleHtml = menu.includeThemeToggle
    ? `\n${indent}    <button type="button" class="oak-nav-theme oak-theme-toggle" data-oak-theme-toggle="true" aria-label="Toggle dark mode">&#9790; Dark Mode</button>`
    : "";

  const toggleLabel = mode === "drawer" ? "&#9776;" : "&middot;&middot;&middot;";
  const drawerCloseBtn = mode === "drawer"
    ? `\n${indent}    <button type="button" class="oak-nav-drawer-close" aria-label="Close menu">&times;</button>`
    : "";

  return `${indent}<nav class="${cls} ${orientCls}${stickyCls}${modeCls}" aria-label="${escapeHtml(menu.name || "Primary navigation")}">
${indent}  <div class="oak-nav-brand">${escapeHtml(menu.brandLabel || "oak Site")}</div>
${indent}  <button type="button" class="oak-nav-toggle oak-nav-ovf-${navId}" aria-expanded="false" aria-controls="nav-panel-${navId}">${toggleLabel}</button>
${indent}  <div class="oak-nav-panel oak-nav-panel-${navId}" id="nav-panel-${navId}">${drawerCloseBtn}
${indent}    <ul class="oak-nav-list">
${itemsHtml}
${indent}    </ul>${themeToggleHtml}${ctaHtml}
${indent}  </div>
${indent}</nav>`;
}

function renderStaticNodeHtml(node, currentPageId, pageHrefMap, navigation, bundler, ctx, indent = "    ") {
  if (!node || node.visible === false) return "";
  const leafChild = getLeafHtmlChild(node);
  const el = leafChild || node;
  const hoverCls = node.hoverEffect && node.hoverEffect !== "none" ? ` oak-hover-${node.hoverEffect}` : "";
  const revealAttr = node.scrollReveal && node.scrollReveal !== "none" ? ` data-oak-reveal="${escapeHtml(node.scrollReveal)}"` : "";
  const acornIdAttr = ` data-oak-acorn-id="${escapeHtml(node.id)}"`;
  const customAria = el.ariaLabel || node.ariaLabel || "";
  const customAriaAttr = customAria ? ` aria-label="${escapeHtml(customAria)}"` : "";
  const cls = `oak-acorn acorn-${sanitizeClassId(node.id)}${hoverCls}`;
  const linkHref = node.linkTo && pageHrefMap.get(node.linkTo)
    ? pageHrefMap.get(node.linkTo)
    : (el.href || null);

  let inner = "";
  if (node.type === "group" && !leafChild) {
    const visKids = (node.children || []).filter(c => c.visible !== false).sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
    const role = node.widgetRole;
    if (role === "nav") {
      const menus = navigation?.menus || [];
      const menu = menus.find(m => m.id === (node.menuId || navigation?.activeMenuId)) || menus[0] || { id: "nav_main", name: "Main Menu", orientation: "horizontal", mobileMode: "dots", sticky: false, items: [] };
      const navId = sanitizeClassId(node.id);
      const orientCls = menu.orientation === "vertical" ? "oak-nav--vertical" : "oak-nav--horizontal";
      const stickyCls = menu.sticky ? " oak-nav--sticky" : "";
      const mode = menu.mobileMode === "hamburger" ? "drawer" : (menu.mobileMode || "dots");
      const modeCls = ` oak-nav--mobile-${mode}`;
      const toggleLabel = mode === "drawer" ? "&#9776;" : "&middot;&middot;&middot;";
      const drawerCloseBtn = mode === "drawer" ? `\n${indent}    <button type="button" class="oak-nav-drawer-close" aria-label="Close menu">&times;</button>` : "";

      const brandChild = visKids.find(c => c.widgetPart === "nav-brand");
      const brandLabel = brandChild ? (getLeafHtmlChild(brandChild) || brandChild).text : (menu.brandLabel || "oak Site");
      const linkChildren = visKids.filter(c => (getLeafHtmlChild(c) || c).type === "navlink");
      const themeChild = visKids.find(c => (getLeafHtmlChild(c) || c).type === "themetoggle");
      const ctaChild = visKids.find(c => c.widgetPart === "nav-cta");
      const otherKids = visKids.filter(c => c !== brandChild && !linkChildren.includes(c) && c !== themeChild && c !== ctaChild);

      if (menu.includeThemeToggle || themeChild) ctx.hasThemeToggle = true;
      const themeToggleBtn = (menu.includeThemeToggle || themeChild)
        ? `\n${indent}    <button type="button" class="oak-nav-theme oak-theme-toggle" data-oak-theme-toggle="true" aria-label="Toggle dark mode">&#9790; ${escapeHtml(themeChild ? ((getLeafHtmlChild(themeChild) || themeChild).text || "Dark Mode") : "Dark Mode")}</button>`
        : "";
      const ctaHref = ctaChild
        ? (ctaChild.linkTo && pageHrefMap.get(ctaChild.linkTo) ? pageHrefMap.get(ctaChild.linkTo) : ((getLeafHtmlChild(ctaChild) || ctaChild).href || "#"))
        : (menu.cta?.label ? resolveNavHref(menu.cta, pageHrefMap) : "");
      const ctaLbl = ctaChild ? (getLeafHtmlChild(ctaChild) || ctaChild).text : (menu.cta?.label || "");
      const ctaMarkup = ctaLbl ? `\n${indent}    <a class="oak-nav-cta" href="${escapeHtml(ctaHref || "#")}">${escapeHtml(ctaLbl)}</a>` : "";

      const listSource = linkChildren.length > 0
        ? linkChildren.map((c, idx) => {
            const ch = getLeafHtmlChild(c) || c;
            const menuMatch = (menu.items || [])[idx];
            return {
              label: ch.text || "Link",
              linkTo: c.linkTo || menuMatch?.linkTo || "",
              href: ch.href || menuMatch?.href || "",
              children: menuMatch?.children || []
            };
          })
        : (menu.items || []);

      const listHtml = listSource.map((item, idx) => {
        const href = resolveNavHref(item, pageHrefMap);
        const isCur = item.linkTo && item.linkTo === currentPageId;
        const activeCls = isCur ? " is-active" : "";
        const ariaCur = isCur ? ' aria-current="page"' : "";
        const hasSubs = Array.isArray(item.children) && item.children.length > 0;
        if (!hasSubs) {
          return `${indent}      <li><a class="oak-nav-link${activeCls}" href="${escapeHtml(href)}"${ariaCur}>${escapeHtml(item.label)}</a></li>`;
        }
        const subs = item.children.map(sub => {
          const shref = resolveNavHref(sub, pageHrefMap);
          const subCur = sub.linkTo && sub.linkTo === currentPageId ? ' class="oak-nav-sublink is-active" aria-current="page"' : ' class="oak-nav-sublink"';
          return `${indent}            <li><a${subCur} href="${escapeHtml(shref)}">${escapeHtml(sub.label)}</a></li>`;
        }).join("\n");
        return `${indent}      <li class="oak-nav-dropdown">
${indent}        <details>
${indent}          <summary class="oak-nav-link oak-nav-anchor-${navId}-${idx}${activeCls}"${ariaCur}>${escapeHtml(item.label)} &#9662;</summary>
${indent}          <ul class="oak-nav-submenu oak-nav-sub-${navId}-${idx}">
${subs}
${indent}          </ul>
${indent}        </details>
${indent}      </li>`;
      }).join("\n");

      const extraKidsHtml = otherKids
        .map(c => renderStaticNodeHtml(c, currentPageId, pageHrefMap, navigation, bundler, ctx, indent + "    "))
        .filter(Boolean)
        .join("\n");

      inner = `${indent}<nav class="${cls} oak-nav ${orientCls}${stickyCls}${modeCls}" aria-label="${escapeHtml(menu.name || node.name)}"${revealAttr}>
${indent}  <div class="oak-nav-brand">${escapeHtml(brandLabel)}</div>
${indent}  <button type="button" class="oak-nav-toggle oak-nav-ovf-${navId}" aria-expanded="false" aria-controls="nav-panel-${navId}">${toggleLabel}</button>
${indent}  <div class="oak-nav-panel oak-nav-panel-${navId}" id="nav-panel-${navId}">${drawerCloseBtn}
${indent}    <ul class="oak-nav-list">
${listHtml}
${indent}    </ul>${extraKidsHtml ? `\n${extraKidsHtml}` : ""}${themeToggleBtn}${ctaMarkup}
${indent}  </div>
${indent}</nav>`;
    } else if (role === "accordion" && visKids.length >= 1) {
      const subGroups = visKids.filter(isSubGroupNode);
      if (subGroups.length > 0) {
        const itemsHtml = subGroups.map(ig => {
          const kids = (ig.children || []).filter(c => c.visible !== false).sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
          const sumIdx = kids.findIndex(c => ["heading", "button", "text"].includes((getLeafHtmlChild(c) || c).type));
          const sumEl = sumIdx >= 0 ? (getLeafHtmlChild(kids[sumIdx]) || kids[sumIdx]) : null;
          const bodyHtml = kids
            .filter((_, ki) => ki !== sumIdx)
            .map(k => renderStaticNodeHtml(k, currentPageId, pageHrefMap, navigation, bundler, ctx, indent + "    "))
            .filter(Boolean)
            .join("\n");
          return `${indent}  <details class="oak-acc-item"><summary>${escapeHtml(sumEl?.text || ig.name || "Item")}</summary>\n${bodyHtml}\n${indent}  </details>`;
        });
        inner = `${indent}<div class="${cls} oak-accordion"${revealAttr}>\n${itemsHtml.join("\n")}\n${indent}</div>`;
      } else {
        const pairs = [];
        for (let i = 0; i < visKids.length; i += 2) {
          const t = getLeafHtmlChild(visKids[i]) || visKids[i];
          const b = visKids[i + 1] ? (getLeafHtmlChild(visKids[i + 1]) || visKids[i + 1]) : null;
          pairs.push(`${indent}  <details class="oak-acc-item"><summary>${escapeHtml(t.text || visKids[i].name)}</summary><p>${escapeHtml(b ? (b.text || "") : "")}</p></details>`);
        }
        inner = `${indent}<div class="${cls} oak-accordion"${revealAttr}>\n${pairs.join("\n")}\n${indent}</div>`;
      }
    } else if (role === "beforeafter" && visKids.length >= 2) {
      ctx.hasBeforeAfter = true;
      const subGroups = visKids.filter(isSubGroupNode);
      let bImg = null, aImg = null, bLbl = null, aLbl = null;
      if (subGroups.length >= 2) {
        const g0 = collectGroupHtmlNodes(subGroups[0]);
        const g1 = collectGroupHtmlNodes(subGroups[1]);
        bImg = g0.find(x => x.el.type === "image")?.el || null;
        bLbl = g0.find(x => x.el.type === "text" || x.el.type === "heading")?.el || null;
        aImg = g1.find(x => x.el.type === "image")?.el || null;
        aLbl = g1.find(x => x.el.type === "text" || x.el.type === "heading")?.el || null;
      } else {
        bImg = getLeafHtmlChild(visKids[0]) || visKids[0];
        aImg = getLeafHtmlChild(visKids[1]) || visKids[1];
        bLbl = visKids[2] ? (getLeafHtmlChild(visKids[2]) || visKids[2]) : null;
        aLbl = visKids[3] ? (getLeafHtmlChild(visKids[3]) || visKids[3]) : null;
      }
      const bSrc = bundler.bundleUrl(bImg?.src || "", "before");
      const aSrc = bundler.bundleUrl(aImg?.src || "", "after");
      inner = `${indent}<div class="${cls} oak-beforeafter"${revealAttr}>
${indent}  <img class="oak-ba-after" src="${escapeHtml(aSrc)}" alt="${escapeHtml(aLbl?.text || "After")}" />
${indent}  <div class="oak-ba-before-wrap"><img class="oak-ba-before" src="${escapeHtml(bSrc)}" alt="${escapeHtml(bLbl?.text || "Before")}" /></div>
${indent}  <input class="oak-ba-range" type="range" min="0" max="100" value="50" aria-label="Comparison slider" />
${indent}  <span class="oak-ba-tag left">${escapeHtml(bLbl?.text || "Before")}</span>
${indent}  <span class="oak-ba-tag right">${escapeHtml(aLbl?.text || "After")}</span>
${indent}</div>`;
    } else if (role === "carousel" && visKids.length >= 1) {
      ctx.hasCarousel = true;
      const subGroups = visKids.filter(isSubGroupNode);
      let slides = [];
      if (subGroups.length > 0) {
        slides = subGroups.map((sg, idx) => {
          const leaves = collectGroupHtmlNodes(sg);
          const im = leaves.find(x => x.el.type === "image");
          const hd = leaves.find(x => x.el.type === "heading");
          const tx = leaves.find(x => x.el.type === "text");
          return {
            src: bundler.bundleUrl(im?.el?.src || "", `slide-${idx + 1}`),
            title: hd ? (hd.el.text || "") : (sg.name || `Slide ${idx + 1}`),
            caption: tx ? (tx.el.text || "") : ""
          };
        });
      } else {
        const imgs = visKids.filter(c => (getLeafHtmlChild(c) || c).type === "image");
        const titles = visKids.filter(c => (getLeafHtmlChild(c) || c).type === "heading");
        const caps = visKids.filter(c => (getLeafHtmlChild(c) || c).type === "text");
        slides = (imgs.length ? imgs : [visKids[0]]).map((im, idx) => ({
          src: bundler.bundleUrl((getLeafHtmlChild(im) || im).src || "", `slide-${idx + 1}`),
          title: titles[idx] ? (getLeafHtmlChild(titles[idx]) || titles[idx]).text : im.name,
          caption: caps[idx] ? (getLeafHtmlChild(caps[idx]) || caps[idx]).text : ""
        }));
      }
      inner = `${indent}<div class="${cls} oak-carousel" data-oak-carousel="true"${revealAttr}>
${indent}  <div class="oak-carousel-track">
${slides.map((s, idx) => `${indent}    <figure class="oak-carousel-slide${idx === 0 ? " is-active" : ""}"><img src="${escapeHtml(s.src)}" alt="${escapeHtml(s.title)}" /><figcaption><strong>${escapeHtml(s.title)}</strong><span>${escapeHtml(s.caption)}</span></figcaption></figure>`).join("\n")}
${indent}  </div>
${indent}  <button type="button" class="oak-car-prev" aria-label="Previous slide">&lsaquo;</button>
${indent}  <button type="button" class="oak-car-next" aria-label="Next slide">&rsaquo;</button>
${indent}  <div class="oak-car-dots">${slides.map((_, idx) => `<button type="button" class="oak-car-dot${idx === 0 ? " is-active" : ""}" data-slide="${idx}" aria-label="Slide ${idx + 1}"></button>`).join("")}</div>
${indent}</div>`;
    } else if (role === "product" && visKids.length >= 2) {
      ctx.hasCommerce = true;
      const meta = node.widgetMeta || {};
      const leaves = collectGroupHtmlNodes(node);
      const imgCh = leaves.find(x => x.el.type === "image");
      const titleCh = leaves.find(x => x.el.type === "heading");
      const priceCh = leaves.find(x => x.el.type === "text");
      const selCh = leaves.find(x => x.el.type === "select");
      const btnCh = leaves.find(x => x.el.type === "button");
      const pTitle = (titleCh ? titleCh.el.text : meta.title) || "Product";
      const pPrice = priceCh ? parseFloat(String(priceCh.el.text || meta.price || 0).replace(/[^0-9.]/g, "")) : Number(meta.price ?? 48);
      const pCurr = meta.currency || "$";
      const pSrc = bundler.bundleUrl(imgCh ? (imgCh.el.src || "") : "", pTitle);
      const variants = (selCh && Array.isArray(selCh.el.options) && selCh.el.options.length)
        ? selCh.el.options
        : (Array.isArray(meta.variants) ? meta.variants : []);
      inner = `${indent}<article class="${cls} oak-product" data-title="${escapeHtml(pTitle)}" data-price="${Number.isFinite(pPrice) ? pPrice : 0}" data-currency="${escapeHtml(pCurr)}" data-checkout="${escapeHtml(meta.checkoutUrl || "")}"${revealAttr}>
${indent}  <img class="oak-product-img" src="${escapeHtml(pSrc)}" alt="${escapeHtml(pTitle)}" />
${indent}  <div class="oak-product-body">
${indent}    <div class="oak-product-head"><h3>${escapeHtml(pTitle)}</h3><span>${escapeHtml(pCurr)}${Number.isFinite(pPrice) ? pPrice : 0}</span></div>
${variants.length ? `${indent}    <select class="oak-product-variant">${variants.map(v => `<option>${escapeHtml(v)}</option>`).join("")}</select>\n` : ""}${indent}    <button type="button" class="oak-product-add">${escapeHtml(btnCh ? btnCh.el.text : "Add to Bag")}</button>
${indent}  </div>
${indent}</article>`;
    } else if (role === "tabs" && visKids.length >= 1) {
      const subGroups = visKids.filter(isSubGroupNode);
      const tabsData = subGroups.length > 0
        ? subGroups.map((tg, idx) => {
            const kids = (tg.children || []).filter(c => c.visible !== false).sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
            const hIdx = kids.findIndex(c => ["heading", "button"].includes((getLeafHtmlChild(c) || c).type));
            const lbl = hIdx >= 0 ? ((getLeafHtmlChild(kids[hIdx]) || kids[hIdx]).text || tg.name) : (tg.name || `Tab ${idx + 1}`);
            const bodyKids = hIdx >= 0 ? kids.filter((_, ki) => ki !== hIdx) : kids;
            return { label: lbl, bodyKids: bodyKids.length ? bodyKids : kids };
          })
        : visKids.map((k, idx) => ({ label: k.name || `Tab ${idx + 1}`, bodyKids: [k] }));
      const tabBtnsHtml = tabsData.map((td, idx) =>
        `${indent}    <button type="button" role="tab" class="oak-tab-btn${idx === 0 ? " is-active" : ""}" aria-selected="${idx === 0 ? "true" : "false"}" data-tab-idx="${idx}">${escapeHtml(td.label)}</button>`
      ).join("\n");
      const panelsHtml = tabsData.map((td, idx) => {
        const body = td.bodyKids
          .map(k => renderStaticNodeHtml(k, currentPageId, pageHrefMap, navigation, bundler, ctx, indent + "    "))
          .filter(Boolean)
          .join("\n");
        return `${indent}  <div role="tabpanel" class="oak-tab-panel${idx === 0 ? " is-active" : ""}" data-tab-panel="${idx}"${idx === 0 ? "" : " hidden"}>\n${body}\n${indent}  </div>`;
      }).join("\n");
      inner = `${indent}<div class="${cls} oak-tabs" data-oak-tabs="true"${revealAttr}>\n${indent}  <div class="oak-tab-list" role="tablist">\n${tabBtnsHtml}\n${indent}  </div>\n${panelsHtml}\n${indent}</div>`;
    } else if (role === "pricing" && visKids.length >= 1) {
      const cardsHtml = visKids.map(cardNode => {
        const cHtml = renderStaticNodeHtml(cardNode, currentPageId, pageHrefMap, navigation, bundler, ctx, indent + "  ");
        return `${indent}  <div class="oak-pricing-card">\n${cHtml}\n${indent}  </div>`;
      }).join("\n");
      inner = `${indent}<section class="${cls} oak-pricing" aria-label="${escapeHtml(node.name)}"${revealAttr}>\n${cardsHtml}\n${indent}</section>`;
    } else if (role === "testimonials" && visKids.length >= 1) {
      const cardsHtml = visKids.map(cardNode => {
        const cHtml = renderStaticNodeHtml(cardNode, currentPageId, pageHrefMap, navigation, bundler, ctx, indent + "  ");
        return `${indent}  <div class="oak-testimonial-card">\n${cHtml}\n${indent}  </div>`;
      }).join("\n");
      inner = `${indent}<section class="${cls} oak-testimonials" aria-label="${escapeHtml(node.name)}"${revealAttr}>\n${cardsHtml}\n${indent}</section>`;
    } else if (role === "countdown") {
      const targetIso = node.targetDate || "2027-01-01T00:00";
      const leaves = collectGroupHtmlNodes(node);
      const titleLeaf = leaves.find(x => x.el.type === "heading")?.el;
      const unitBoxes = visKids.filter(isSubGroupNode);
      const labels = unitBoxes.length >= 4
        ? unitBoxes.slice(0, 4).map(ug => collectGroupHtmlNodes(ug).find(x => x.el.type === "text")?.el?.text || ug.name)
        : ["Days", "Hours", "Minutes", "Seconds"];
      inner = `${indent}<section class="${cls} oak-countdown" data-oak-countdown="${escapeHtml(targetIso)}" aria-label="${escapeHtml(node.name)}"${revealAttr}>
${titleLeaf ? `${indent}  <div class="oak-cd-title">${escapeHtml(titleLeaf.text || "")}</div>\n` : ""}${indent}  <div class="oak-cd-grid">
${labels.map((lb, idx) => `${indent}    <div class="oak-cd-box"><span class="oak-cd-val" data-cd-idx="${idx}">00</span><span class="oak-cd-lbl">${escapeHtml(lb)}</span></div>`).join("\n")}
${indent}  </div>
${indent}</section>`;
    } else if (role === "alert") {
      const kidsHtml = visKids
        .map(c => renderStaticNodeHtml(c, currentPageId, pageHrefMap, navigation, bundler, ctx, indent + "  "))
        .filter(Boolean)
        .join("\n");
      inner = `${indent}<div class="${cls} oak-container oak-alert" role="alert"${revealAttr}>\n${kidsHtml}\n${indent}</div>`;
    } else {
      const isForm = containerHasInputs(node) || Boolean(node.formAction);
      const childCtx = isForm ? { ...ctx, inForm: true } : ctx;
      const childrenHtml = visKids
        .map(c => renderStaticNodeHtml(c, currentPageId, pageHrefMap, navigation, bundler, childCtx, indent + "  "))
        .filter(Boolean)
        .join("\n");
      Object.assign(ctx, childCtx, { inForm: ctx.inForm });
      if (isForm) {
        ctx.hasForms = true;
        const actionAttr = node.formAction ? ` action="${escapeHtml(node.formAction)}"` : ' data-oak-inline-form="true"';
        const methodAttr = ` method="${escapeHtml(node.formMethod || "POST")}"`;
        const successMsg = escapeHtml(node.formSuccessMsg || "Thank you! Submission received.");
        inner = `${indent}<form class="${cls} oak-container oak-form"${acornIdAttr} aria-label="${escapeHtml(customAria || node.name)}"${actionAttr}${methodAttr}${revealAttr}>\n${childrenHtml}\n${indent}  <div class="oak-form-status" role="status" aria-live="polite" style="display:none;">${successMsg}</div>\n${indent}</form>`;
      } else {
        const fallbackTag = (node.y || 0) <= 24 && (node.width || 0) >= 600 ? "header" : "section";
        const tag = SEMANTIC_CONTAINER_TAGS.has(node.semanticTag) ? node.semanticTag : fallbackTag;
        inner = `${indent}<${tag} class="${cls} oak-container"${acornIdAttr} aria-label="${escapeHtml(customAria || node.name)}"${revealAttr}>\n${childrenHtml}\n${indent}</${tag}>`;
      }
    }
  } else if (el.type === "nav") {
    inner = renderNavNodeHtml(node, el, currentPageId, pageHrefMap, navigation, indent, ctx);
  } else if (el.type === "heading") {
    const hTag = /^h[1-6]$/.test(el.headingLevel) ? el.headingLevel : "h1";
    inner = `${indent}<${hTag} class="${cls}"${acornIdAttr}${customAriaAttr}${revealAttr}>${escapeHtml(el.text || "Heading")}</${hTag}>`;
  } else if (el.type === "text") {
    inner = `${indent}<p class="${cls}"${revealAttr}>${formatRichInlineText(el.text || "")}</p>`;
  } else if (el.type === "navlink") {
    const dl = el.downloadUrl ? bundler.bundleUrl(el.downloadUrl, el.name || "file") : null;
    const href = dl || linkHref || "#";
    const dlAttr = dl ? ` download` : "";
    const tgtAttr = el.target === "_blank" ? ' target="_blank" rel="noopener noreferrer"' : "";
    inner = `${indent}<a class="${cls} oak-link" href="${escapeHtml(href)}"${dlAttr}${tgtAttr}${revealAttr}>${escapeHtml(el.text || "Link")}</a>`;
  } else if (el.type === "list") {
    const items = (el.text || "Item 1\nItem 2\nItem 3").split("\n").filter(Boolean);
    inner = `${indent}<ul class="${cls}"${revealAttr}>\n${items.map(it => `${indent}  <li>${escapeHtml(it)}</li>`).join("\n")}\n${indent}</ul>`;
  } else if (el.type === "quote") {
    inner = `${indent}<blockquote class="${cls}"${revealAttr}>${formatRichInlineText(el.text || "")}</blockquote>`;
  } else if (el.type === "code") {
    inner = `${indent}<pre class="${cls}"${revealAttr}><code>${escapeHtml(el.text || "")}</code></pre>`;
  } else if (el.type === "shape" || el.type === "circle") {
    inner = `${indent}<div class="${cls} oak-shape"${acornIdAttr}${customAria ? customAriaAttr : ' aria-hidden="true"'}${revealAttr}></div>`;
  } else if (el.type === "line") {
    inner = `${indent}<hr class="${cls} oak-divider"${acornIdAttr}${customAriaAttr}${revealAttr} />`;
  } else if (el.type === "svg") {
    inner = `${indent}<div class="${cls} oak-svg"${acornIdAttr}${customAriaAttr}${revealAttr}>${sanitizeStaticSvg(el.svgMarkup)}</div>`;
  } else if (el.type === "image") {
    const srcPath = bundler.bundleUrl(el.src || "", el.name || "image");
    const isLb = el.onClickAction === "lightbox";
    if (isLb) ctx.hasLightbox = true;
    const lbAttr = isLb ? ` data-oak-lightbox="true" data-caption="${escapeHtml(el.caption || "")}" tabindex="0" role="button"` : "";
    inner = `${indent}<img class="${cls} oak-img${isLb ? " oak-lb-trigger" : ""}" src="${escapeHtml(srcPath)}" alt="${escapeHtml(el.alt || el.name || "Image")}"${lbAttr}${revealAttr} />`;
  } else if (el.type === "video") {
    const srcPath = el.src ? bundler.bundleUrl(el.src, el.name || "video") : "";
    inner = srcPath
      ? `${indent}<video class="${cls}" src="${escapeHtml(srcPath)}" controls${revealAttr}></video>`
      : `${indent}<div class="${cls} oak-media-placeholder"${revealAttr}>Video</div>`;
  } else if (el.type === "audio") {
    const srcPath = el.src ? bundler.bundleUrl(el.src, el.name || "audio") : "";
    inner = `${indent}<audio class="${cls}" ${srcPath ? `src="${escapeHtml(srcPath)}" ` : ""}controls${revealAttr}></audio>`;
  } else if (el.type === "iframe") {
    inner = `${indent}<iframe class="${cls}" src="${escapeHtml(el.src || "about:blank")}" title="${escapeHtml(el.name || "Embed")}"${revealAttr}></iframe>`;
  } else if (el.type === "textarea") {
    const req = el.required ? " required" : "";
    const dis = el.disabled ? " disabled" : "";
    inner = `${indent}<textarea class="${cls} oak-input" placeholder="${escapeHtml(el.placeholder || "Write a message...")}"${req}${dis}${revealAttr}></textarea>`;
  } else if (["textbox", "email", "password", "number", "date"].includes(el.type)) {
    const htmlType = el.type === "textbox" ? "text" : el.type;
    const req = el.required ? " required" : "";
    const dis = el.disabled ? " disabled" : "";
    inner = `${indent}<input class="${cls} oak-input" type="${htmlType}" placeholder="${escapeHtml(el.placeholder || "")}"${req}${dis}${revealAttr} />`;
  } else if (el.type === "checkbox" || el.type === "radio") {
    const req = el.required ? " required" : "";
    const dis = el.disabled ? " disabled" : "";
    inner = `${indent}<label class="${cls} oak-check"${revealAttr}><input type="${el.type}"${req}${dis} /> <span>${escapeHtml(el.text || "Option")}</span></label>`;
  } else if (el.type === "select") {
    const req = el.required ? " required" : "";
    const dis = el.disabled ? " disabled" : "";
    const opts = Array.isArray(el.options) && el.options.length ? el.options : [el.text || "Select option..."];
    inner = `${indent}<select class="${cls} oak-input"${req}${dis}${revealAttr}>${opts.map(o => `<option>${escapeHtml(o)}</option>`).join("")}</select>`;
  } else if (el.type === "range") {
    const dis = el.disabled ? " disabled" : "";
    inner = `${indent}<input class="${cls}" type="range"${dis}${revealAttr} />`;
  } else if (el.type === "button") {
    const variant = el.buttonVariant || "solid";
    const action = el.onClickAction || "none";
    const actAttr = action !== "none" ? ` data-oak-btn-action="${escapeHtml(action)}"` : "";
    const targetId = el.targetAcornId || node.targetAcornId || "";
    const modalAttr = action === "toggle-modal" && targetId ? ` data-oak-target="${escapeHtml(targetId)}"` : "";
    const btnCls = `${cls} oak-btn oak-btn--${escapeHtml(variant)}`;
    const iconHtml = variant === "icon" ? `<span class="oak-btn-icon">${escapeHtml(el.icon || "*")}</span> ` : "";
    const dl = el.downloadUrl ? bundler.bundleUrl(el.downloadUrl, el.name || "download") : null;
    if (dl) {
      inner = `${indent}<a class="${btnCls}"${acornIdAttr} href="${escapeHtml(dl)}" download${customAriaAttr}${revealAttr}>${iconHtml}${escapeHtml(el.text || "Download")}</a>`;
    } else if (linkHref && !["toggle-theme", "dismiss-parent", "submit-form", "toggle-modal"].includes(action)) {
      const tgtAttr = el.target === "_blank" ? ' target="_blank" rel="noopener noreferrer"' : "";
      inner = `${indent}<a class="${btnCls}"${acornIdAttr} href="${escapeHtml(linkHref)}"${tgtAttr}${actAttr}${customAriaAttr}${revealAttr}>${iconHtml}${escapeHtml(el.text || "Button")}</a>`;
    } else {
      const dis = el.disabled ? " disabled" : "";
      const btnType = (variant === "submit" || action === "submit-form" || ctx.inForm) ? "submit" : "button";
      inner = `${indent}<button class="${btnCls}"${acornIdAttr} type="${btnType}"${dis}${actAttr}${modalAttr}${customAriaAttr}${revealAttr}>${iconHtml}${escapeHtml(el.text || "Button")}</button>`;
    }
  } else if (el.type === "table") {
    const cols = el.columns || ["Col 1", "Col 2", "Col 3"];
    const rows = el.rows || [["Cell", "Cell", "Cell"]];
    const theme = el.tableTheme || "minimal";
    inner = `${indent}<table class="${cls} oak-table oak-table--${escapeHtml(theme)}"${revealAttr}>\n${indent}  <thead><tr>${cols.map(c => `<th>${escapeHtml(c)}</th>`).join("")}</tr></thead>\n${indent}  <tbody>${rows.map(r => `<tr>${r.map(cell => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody>\n${indent}</table>`;
  } else if (el.type === "accordion") {
    const items = Array.isArray(el.items) ? el.items : [];
    inner = `${indent}<div class="${cls} oak-accordion"${revealAttr}>\n${items.map(it => `${indent}  <details class="oak-acc-item"><summary>${escapeHtml(it.title)}</summary><p>${escapeHtml(it.body)}</p></details>`).join("\n")}\n${indent}</div>`;
  } else if (el.type === "beforeafter") {
    ctx.hasBeforeAfter = true;
    const bSrc = bundler.bundleUrl(el.beforeSrc || "", "before");
    const aSrc = bundler.bundleUrl(el.afterSrc || "", "after");
    inner = `${indent}<div class="${cls} oak-beforeafter"${revealAttr}>
${indent}  <img class="oak-ba-after" src="${escapeHtml(aSrc)}" alt="${escapeHtml(el.afterLabel || "After")}" />
${indent}  <div class="oak-ba-before-wrap"><img class="oak-ba-before" src="${escapeHtml(bSrc)}" alt="${escapeHtml(el.beforeLabel || "Before")}" /></div>
${indent}  <input class="oak-ba-range" type="range" min="0" max="100" value="50" aria-label="Comparison slider" />
${indent}  <span class="oak-ba-tag left">${escapeHtml(el.beforeLabel || "Before")}</span>
${indent}  <span class="oak-ba-tag right">${escapeHtml(el.afterLabel || "After")}</span>
${indent}</div>`;
  } else if (el.type === "carousel") {
    ctx.hasCarousel = true;
    const slides = Array.isArray(el.slides) && el.slides.length ? el.slides : [{ src: "", title: "Slide", caption: "" }];
    inner = `${indent}<div class="${cls} oak-carousel" data-oak-carousel="true"${revealAttr}>
${indent}  <div class="oak-carousel-track">
${slides.map((s, idx) => {
  const sSrc = bundler.bundleUrl(s.src || "", `slide-${idx + 1}`);
  return `${indent}    <figure class="oak-carousel-slide${idx === 0 ? " is-active" : ""}"><img src="${escapeHtml(sSrc)}" alt="${escapeHtml(s.title || "Slide")}" /><figcaption><strong>${escapeHtml(s.title || "")}</strong><span>${escapeHtml(s.caption || "")}</span></figcaption></figure>`;
}).join("\n")}
${indent}  </div>
${indent}  <button type="button" class="oak-car-prev" aria-label="Previous slide">&lsaquo;</button>
${indent}  <button type="button" class="oak-car-next" aria-label="Next slide">&rsaquo;</button>
${indent}  <div class="oak-car-dots">${slides.map((_, idx) => `<button type="button" class="oak-car-dot${idx === 0 ? " is-active" : ""}" data-slide="${idx}" aria-label="Slide ${idx + 1}"></button>`).join("")}</div>
${indent}</div>`;
  } else if (el.type === "themetoggle") {
    ctx.hasThemeToggle = true;
    inner = `${indent}<button type="button" class="${cls} oak-theme-toggle" data-oak-theme-toggle="true"${revealAttr}>&#9790; ${escapeHtml(el.text || "Dark Mode")}</button>`;
  } else if (el.type === "product") {
    ctx.hasCommerce = true;
    const pSrc = bundler.bundleUrl(el.src || "", el.title || "product");
    const variants = Array.isArray(el.variants) ? el.variants : [];
    inner = `${indent}<article class="${cls} oak-product" data-title="${escapeHtml(el.title || "Product")}" data-price="${Number(el.price ?? 0)}" data-currency="${escapeHtml(el.currency || "$")}" data-checkout="${escapeHtml(el.checkoutUrl || "")}"${revealAttr}>
${indent}  <img class="oak-product-img" src="${escapeHtml(pSrc)}" alt="${escapeHtml(el.title || "Product")}" />
${indent}  <div class="oak-product-body">
${indent}    <div class="oak-product-head"><h3>${escapeHtml(el.title || "Product")}</h3><span>${escapeHtml(el.currency || "$")}${Number(el.price ?? 0)}</span></div>
${variants.length ? `${indent}    <select class="oak-product-variant">${variants.map(v => `<option>${escapeHtml(v)}</option>`).join("")}</select>\n` : ""}${indent}    <button type="button" class="oak-product-add">Add to Bag</button>
${indent}  </div>
${indent}</article>`;
  }

  if (linkHref && el.type !== "navlink" && el.type !== "button" && el.type !== "nav" && el.onClickAction !== "lightbox") {
    return `${indent}<a class="oak-link-wrap" href="${escapeHtml(linkHref)}">\n${inner}\n${indent}</a>`;
  }
  return inner;
}

const SHADOW_CSS = {
  sm: "0 2px 8px rgba(0, 0, 0, 0.1)",
  md: "0 8px 20px rgba(0, 0, 0, 0.16)",
  lg: "0 16px 36px rgba(0, 0, 0, 0.22)"
};

function buildNodeRuleCss(node, baseW, parentLayoutMode = "freeform", vpKey = "normal", bundler = null) {
  const leafChild = getLeafHtmlChild(node);
  const el = leafChild || node;
  const isContainer = node.type === "group" && !leafChild;
  const cls = `.acorn-${sanitizeClassId(node.id)}`;
  const props = [];
  const inFlow = parentLayoutMode && parentLayoutMode !== "freeform";
  const unitMode = node.unitMode || "px";
  const sizing = node.sizing || { widthMode: "fixed", heightMode: "fixed" };

  if (node.positionMode === "sticky") {
    props.push("position: sticky;");
    props.push(`top: ${pxToRem(node.stickyTop ?? 0)};`);
    props.push("width: 100%;");
  } else if (node.positionMode === "fixed") {
    props.push("position: fixed;");
    const anc = node.fixedAnchor || "bottom-right";
    props.push(`${anc.includes("top") ? "top" : "bottom"}: 1rem;`);
    props.push(`${anc.includes("left") ? "left" : "right"}: 1rem;`);
    props.push(`width: ${pxToRem(node.width || 120)};`);
  } else if (parentLayoutMode === "masonry") {
    props.push("position: relative;");
    props.push("width: 100%;");
    props.push("break-inside: avoid;");
    props.push("margin-bottom: 0.75rem;");
  } else if (inFlow) {
    props.push("position: relative;");
    if (sizing.widthMode === "fill") {
      props.push("width: 100%; flex: 1 1 0%;");
    } else if (sizing.widthMode === "cqi" || unitMode === "cqi") {
      props.push(`width: ${node.widthPercent || Math.round(((node.width || 120) / baseW) * 100)}cqi;`);
    } else if (sizing.widthMode === "percent" || unitMode === "%") {
      props.push(`width: ${node.widthPercent || ((node.width || 120) / baseW * 100).toFixed(2)}%;`);
    } else {
      props.push(`width: min(100%, ${node.width || 120}px);`);
    }
    if (parentLayoutMode === "grid") {
      if (node.gridColSpan && Number(node.gridColSpan) > 1) props.push(`grid-column: span ${Number(node.gridColSpan)};`);
      if (node.gridRowSpan && Number(node.gridRowSpan) > 1) props.push(`grid-row: span ${Number(node.gridRowSpan)};`);
    }
  } else {
    props.push("position: absolute;");
    props.push(`left: ${((node.x || 0) / baseW * 100).toFixed(2)}%;`);
    props.push(`top: ${pxToRem(node.y || 0)};`);
    if (unitMode === "cqi" || sizing.widthMode === "cqi") {
      props.push(`width: ${node.widthPercent || Math.round(((node.width || 120) / baseW) * 100)}cqi;`);
    } else if (unitMode === "clamp") {
      const maxPx = node.width || 120;
      const minPx = Math.max(120, Math.round(maxPx * 0.6));
      props.push(`width: clamp(${pxToRem(minPx)}, ${((maxPx / baseW) * 100).toFixed(1)}vw, ${pxToRem(maxPx)});`);
    } else {
      props.push(`width: ${((node.width || 120) / baseW * 100).toFixed(2)}%;`);
    }
  }

  if (unitMode === "dvh" || sizing.heightMode === "dvh") {
    const vh = Math.max(10, Math.min(100, Math.round(((node.height || 540) / 600) * 100)));
    props.push(`min-height: ${vh}dvh;`);
  } else if (sizing.heightMode === "fill" && inFlow) {
    props.push("height: 100%;");
  } else {
    props.push(`min-height: ${pxToRem(node.height || 32)};`);
  }
  if (node.minWidth) props.push(`min-width: ${pxToRem(node.minWidth)};`);
  if (node.maxWidth) props.push(`max-width: ${pxToRem(node.maxWidth)};`);
  if (node.minHeight) props.push(`min-height: ${pxToRem(node.minHeight)};`);
  if (node.maxHeight) props.push(`max-height: ${pxToRem(node.maxHeight)};`);
  if (node.aspectRatio && node.aspectRatio !== "auto") props.push(`aspect-ratio: ${node.aspectRatio};`);

  const baseZ = node.positionMode === "fixed" ? Math.max(90, node.zIndex || 90) : (node.positionMode === "sticky" ? Math.max(40, node.zIndex || 40) : (node.zIndex || 1));
  props.push(`z-index: ${baseZ};`);
  if ((node.opacity ?? 1) < 1) props.push(`opacity: ${node.opacity};`);
  if (node.rotation) props.push(`transform: rotate(${node.rotation}deg);`);
  if (node.visible === false) props.push("display: none;");
  if (node.overflow && node.overflow !== "visible") props.push(`overflow: ${node.overflow};`);
  if (node.backdropBlur && Number(node.backdropBlur) > 0) {
    props.push(`backdrop-filter: blur(${Number(node.backdropBlur)}px); -webkit-backdrop-filter: blur(${Number(node.backdropBlur)}px);`);
  }
  const nodeFilters = [];
  if (node.filterBlur && Number(node.filterBlur) > 0) nodeFilters.push(`blur(${Number(node.filterBlur)}px)`);
  if (node.filterGrayscale && Number(node.filterGrayscale) > 0) nodeFilters.push(`grayscale(${Number(node.filterGrayscale)}%)`);
  if (nodeFilters.length && el.type !== "image") {
    props.push(`filter: ${nodeFilters.join(" ")};`);
  }
  if (node.hoverState || node.focusState) {
    props.push(`transition: all ${node.transitionMs ?? 200}ms ${node.transitionEase || "ease"};`);
  }

  if (isContainer) {
    const layout = { ...DEFAULT_CONTAINER_LAYOUT, ...(node.layout || {}) };
    props.push("container-type: inline-size;");
    if (layout.mode === "masonry") {
      const cols = vpKey === "mobile" ? 1 : Math.max(1, Number(layout.gridCols || 2));
      props.push(`column-count: ${cols};`);
      props.push(`column-gap: ${pxToRem(layout.gap ?? 12)};`);
      props.push(`padding: ${pxToRem(layout.padding ?? 12)};`);
    } else if (layout.mode === "flex-row" || layout.mode === "flex-col") {
      props.push("display: flex;");
      props.push(`flex-direction: ${layout.mode === "flex-col" ? "column" : "row"};`);
      props.push(`flex-wrap: ${layout.flexWrap || (layout.mode === "flex-row" ? "wrap" : "nowrap")};`);
      props.push(`padding: ${pxToRem(layout.padding ?? 12)};`);
      props.push(`gap: ${pxToRem(layout.gap ?? 12)};`);
      props.push(`align-items: ${layout.alignItems || "stretch"};`);
      props.push(`justify-content: ${layout.justifyContent || "flex-start"};`);
    } else if (layout.mode === "grid") {
      props.push("display: grid;");
      const cols = vpKey === "mobile" ? 1 : Math.max(1, Number(layout.gridCols || 2));
      props.push(`grid-template-columns: repeat(${cols}, minmax(0, 1fr));`);
      props.push(`padding: ${pxToRem(layout.padding ?? 12)};`);
      props.push(`gap: ${pxToRem(layout.gap ?? 12)};`);
      props.push(`align-items: ${layout.alignItems || "stretch"};`);
    }
    if (node.fill) props.push(`background-color: ${node.fill};`);
    if (node.gradientEnabled && !node.backgroundImage) {
      props.push(`background-image: linear-gradient(${node.gradientDir || "135deg"}, ${node.gradientStart || "#2563eb"}, ${node.gradientEnd || "#8b5cf6"});`);
    }
    if (node.backgroundImage) {
      const bgUrl = bundler ? bundler.bundleUrl(node.backgroundImage, `${node.name || "container"}-bg`) : node.backgroundImage;
      props.push(`background-image: url('${bgUrl}'); background-size: ${node.backgroundSize || "cover"}; background-position: ${node.backgroundPosition || "50% 50%"}; background-repeat: no-repeat;`);
    }
    if (node.borderWidth && Number(node.borderWidth) > 0) {
      props.push(`border: ${node.borderWidth}px solid ${node.borderColor || "#cbd5e1"};`);
    }
    if (node.radius) props.push(`border-radius: ${pxToRem(node.radius)};`);
    if (node.boxShadow && SHADOW_CSS[node.boxShadow]) props.push(`box-shadow: ${SHADOW_CSS[node.boxShadow]};`);
  }
  if ([node.padTop, node.padRight, node.padBottom, node.padLeft].some(v => v !== undefined && v !== "")) {
    props.push(`padding: ${pxToRem(node.padTop ?? 0)} ${pxToRem(node.padRight ?? 0)} ${pxToRem(node.padBottom ?? 0)} ${pxToRem(node.padLeft ?? 0)};`);
  }

  if (el.fontFamily) props.push(`font-family: ${el.fontFamily};`);
  if (el.textAlign) props.push(`text-align: ${el.textAlign};`);
  if (el.lineHeight) props.push(`line-height: ${el.lineHeight};`);
  if (el.letterSpacing) props.push(`letter-spacing: ${el.letterSpacing}px;`);
  if (el.borderWidth && Number(el.borderWidth) > 0 && !isContainer) {
    props.push(`border: ${el.borderWidth}px solid ${el.borderColor || el.stroke || "#94a3b8"};`);
  }
  if (el.boxShadow && SHADOW_CSS[el.boxShadow] && !isContainer) {
    props.push(`box-shadow: ${SHADOW_CSS[el.boxShadow]};`);
  }

  if (el.type === "shape" || el.type === "circle") {
    if (el.gradientEnabled) {
      props.push(`background: linear-gradient(${el.gradientDir || "135deg"}, ${el.gradientStart || el.fill || "#2563eb"}, ${el.gradientEnd || "#8b5cf6"});`);
    } else {
      props.push(`background: ${el.fill || "#e2e8f0"};`);
    }
    if (!el.borderWidth && el.stroke) props.push(`border: 1px solid ${el.stroke};`);
    props.push(`border-radius: ${el.type === "circle" ? "50%" : pxToRem(el.radius || 0)};`);
  } else if (el.type === "line") {
    props.push(`height: 2px; border: none; background: ${el.fill || "#cbd5e1"};`);
  } else if (el.type === "svg") {
    props.push(`color: ${el.color || "var(--oak-fg)"};`);
  } else if (["heading", "text", "navlink"].includes(el.type)) {
    const fs = el.fontSize || (el.type === "heading" ? 28 : 16);
    if (unitMode === "clamp") {
      const minFs = Math.max(12, Math.round(fs * 0.72));
      props.push(`font-size: clamp(${pxToRem(minFs)}, 2.5vw, ${pxToRem(fs)});`);
    } else {
      props.push(`font-size: ${pxToRem(fs)};`);
    }
    props.push(`font-weight: ${el.fontWeight || (el.type === "heading" ? "700" : "400")};`);
    props.push(`color: ${el.color || "var(--oak-fg)"};`);
  } else if (el.type === "button") {
    const variant = el.buttonVariant || "solid";
    const baseFill = el.fill || "#2563eb";
    const bgCss = variant === "outline" || variant === "ghost" ? "transparent" : baseFill;
    const fgCss = variant === "outline" || variant === "ghost"
      ? (el.color && el.color !== "#ffffff" ? el.color : baseFill)
      : (el.color || "#ffffff");
    const brdCss = variant === "outline" ? `2px solid ${baseFill}` : "none";
    const radCss = pxToRem(variant === "pill" ? 999 : (el.radius ?? 8));
    props.push(`background: ${bgCss}; color: ${fgCss}; border-radius: ${radCss}; font-size: ${pxToRem(el.fontSize || 13)}; font-weight: ${el.fontWeight || 600}; display: flex; align-items: center; justify-content: center; gap: 0.375rem; text-decoration: none; border: ${brdCss}; cursor: pointer;`);
  } else if (el.type === "image") {
    props.push(`object-fit: ${el.objectFit || "cover"}; object-position: ${el.objectPosition || "50% 50%"}; border-radius: ${pxToRem(el.radius || 0)};`);
    props.push(`filter: brightness(${el.brightness ?? 100}%) contrast(${el.contrast ?? 100}%) saturate(${el.saturate ?? 100}%);`);
  } else if (el.type === "quote") {
    props.push(`border-left: 3px solid ${el.fill || "#3b82f6"}; padding: 0.375rem 0.75rem; font-style: italic; background: var(--oak-surface); color: ${el.color || "var(--oak-fg)"};`);
  } else if (el.type === "code") {
    props.push(`font-family: ${el.fontFamily || "ui-monospace, SFMono-Regular, Menlo, monospace"}; font-size: ${pxToRem(el.fontSize || 12)}; background: ${el.fill || "#18181b"}; color: ${el.color || "#e4e4e7"}; padding: 0.5rem 0.625rem; border-radius: ${pxToRem(el.radius ?? 6)};`);
  } else if (el.type === "nav") {
    props.push(`background: ${el.fill || "var(--oak-bg)"}; color: ${el.color || "var(--oak-fg)"}; border-radius: ${pxToRem(el.radius ?? 8)};`);
  }

  return `${cls} { ${props.join(" ")} }`;
}

function buildPseudoStateRules(node) {
  const cls = `.acorn-${sanitizeClassId(node.id)}`;
  const mk = (st, pseudo) => {
    if (!st || typeof st !== "object") return "";
    const parts = [];
    if (st.fill) parts.push(`background: ${st.fill} !important;`);
    if (st.color) parts.push(`color: ${st.color} !important;`);
    if (st.borderColor) parts.push(`border-color: ${st.borderColor} !important;`);
    if (st.boxShadow && SHADOW_CSS[st.boxShadow]) parts.push(`box-shadow: ${SHADOW_CSS[st.boxShadow]} !important;`);
    const tf = [];
    if (st.scale && Number(st.scale) !== 1) tf.push(`scale(${st.scale})`);
    if (st.translateY && Number(st.translateY) !== 0) tf.push(`translateY(${st.translateY}px)`);
    if (tf.length) parts.push(`transform: ${tf.join(" ")} !important;`);
    return parts.length ? `${cls}${pseudo} { ${parts.join(" ")} }` : "";
  };
  return [mk(node.hoverState, ":hover"), mk(node.focusState, ":focus-visible")].filter(Boolean);
}

function collectViewCss(page, vpKey, navigation, bundler = null) {
  const view = getViewAcorn(page, vpKey);
  if (!view) return [];
  const baseW = VIEWPORTS[vpKey].width;
  const rules = [];
  const walk = (list, parentW, parentLayoutMode) => {
    for (const node of list || []) {
      rules.push(buildNodeRuleCss(node, parentW, parentLayoutMode, vpKey, bundler));
      rules.push(...buildPseudoStateRules(node));
      const leafChild = getLeafHtmlChild(node);
      const el = leafChild || node;
      if ((el.type === "nav" || node.widgetRole === "nav") && vpKey === "normal") {
        const navId = sanitizeClassId(node.id);
        const menus = navigation?.menus || [];
        const menu = menus.find(m => m.id === (el.menuId || node.menuId || navigation?.activeMenuId)) || menus[0];
        rules.push(`.oak-nav-ovf-${navId} { anchor-name: --oak-overflow-${navId}; }`);
        rules.push(`.oak-nav-panel-${navId} { position-anchor: --oak-overflow-${navId}; }`);
        (menu?.items || []).forEach((item, idx) => {
          if (Array.isArray(item.children) && item.children.length > 0) {
            rules.push(`.oak-nav-anchor-${navId}-${idx} { anchor-name: --oak-anchor-${navId}-${idx}; }`);
            rules.push(`.oak-nav-sub-${navId}-${idx} { position-anchor: --oak-anchor-${navId}-${idx}; }`);
          }
        });
      }
      if (node.type === "group" && !isLeafAcorn(node) && Array.isArray(node.children)) {
        const mode = node.layout?.mode || "freeform";
        walk(node.children, node.width || parentW, mode);
      }
    }
  };
  walk(view.children, baseW, "freeform");
  return rules;
}

const BASE_STYLESHEET = [
  "/* Compiled by oak Studio — Modern Responsive CSS (Flex, Grid, Masonry, Container Queries, Anchor Positioning) */",
  ":root { --oak-bg: #ffffff; --oak-fg: #18181b; --oak-surface: #f8fafc; --oak-border: #e2e8f0; }",
  ":root.oak-dark { --oak-bg: #0f172a; --oak-fg: #f8fafc; --oak-surface: #1e293b; --oak-border: #334155; }",
  "* { box-sizing: border-box; }",
  "body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif; color: var(--oak-fg); background: var(--oak-bg); transition: background 0.2s, color 0.2s; }",
  ".oak-site-nav { display: flex; gap: 0.75rem; padding: 0.625rem 1.25rem; background: var(--oak-surface); border-bottom: 1px solid var(--oak-border); }",
  ".oak-site-nav a { color: inherit; text-decoration: none; font-size: 0.8125rem; font-weight: 500; }",
  ".oak-site-nav a.active { color: #2563eb; font-weight: 700; }",
  ".oak-page { position: relative; width: 100%; max-width: 90rem; margin: 0 auto; min-height: 33.75rem; container-type: inline-size; }",
  ".oak-container { position: relative; container-type: inline-size; }",
  ".oak-input { background: #fff; border: 1px solid #cbd5e1; border-radius: 0.4375rem; padding: 0.4375rem 0.625rem; font-size: 0.75rem; font-family: inherit; }",
  ".oak-table { border-collapse: collapse; background: #fff; border: 1px solid #cbd5e1; font-size: 0.75rem; }",
  ".oak-table th, .oak-table td { border: 1px solid #e2e8f0; padding: 0.375rem 0.625rem; text-align: left; }",
  ".oak-table th { background: #f8fafc; }",
  ".oak-table--striped tbody tr:nth-child(even) { background: #f8fafc; }",
  ".oak-table--accent { border-color: #93c5fd; }",
  ".oak-table--accent th { background: #2563eb; color: #ffffff; border-color: #1d4ed8; }",
  ".oak-table--accent tbody tr:nth-child(even) { background: #eff6ff; }",
  ".oak-table--dark { background: #18181b; color: #e4e4e7; border-color: #3f3f46; }",
  ".oak-table--dark th { background: #27272a; color: #ffffff; border-color: #3f3f46; }",
  ".oak-table--dark td { border-color: #3f3f46; }",
  ".oak-table--dark tbody tr:nth-child(even) { background: #202024; }",
  ".oak-table--bordered { border: 2px solid #475569; }",
  ".oak-table--bordered th, .oak-table--bordered td { border: 1px solid #64748b; }",
  ".oak-nav-theme { border: 1px solid var(--oak-border); background: var(--oak-surface); color: var(--oak-fg); border-radius: 999px; padding: 0.375rem 0.75rem; font-size: 0.75rem; font-weight: 600; cursor: pointer; min-height: 44px; white-space: nowrap; }",
  ".oak-link-wrap { display: contents; }",
  ".oak-form-status { margin-top: 0.5rem; padding: 0.5rem 0.75rem; border-radius: 0.375rem; background: #dcfce7; color: #166534; font-size: 0.8125rem; }",
  "/* Hover & Scroll Reveal */",
  ".oak-hover-lift { transition: transform 0.2s ease, box-shadow 0.2s ease; }",
  ".oak-hover-lift:hover { transform: translateY(-4px); box-shadow: 0 14px 28px rgba(0,0,0,0.14); }",
  ".oak-hover-zoom { transition: transform 0.22s ease; }",
  ".oak-hover-zoom:hover { transform: scale(1.03); }",
  ".oak-hover-fade { transition: opacity 0.2s ease; }",
  ".oak-hover-fade:hover { opacity: 0.82; }",
  ".oak-hover-border { transition: border-color 0.2s ease; }",
  ".oak-hover-border:hover { border-color: #3b82f6; }",
  "[data-oak-reveal] { opacity: 0; transition: opacity 0.45s ease, transform 0.45s ease; }",
  "[data-oak-reveal='fade-up'] { transform: translateY(18px); }",
  "[data-oak-reveal='slide-left'] { transform: translateX(22px); }",
  "[data-oak-reveal].is-revealed { opacity: 1; transform: none; }",
  "/* Lightbox */",
  ".oak-lb-trigger { cursor: zoom-in; }",
  ".oak-lightbox { position: fixed; inset: 0; background: rgba(9,9,11,0.92); z-index: 300; display: none; align-items: center; justify-content: center; flex-direction: column; gap: 0.75rem; padding: 1.5rem; color: #fff; }",
  ".oak-lightbox.open { display: flex; }",
  ".oak-lightbox img { max-width: 90vw; max-height: 76vh; border-radius: 0.5rem; object-fit: contain; }",
  "/* Widgets & Bag Drawer */",
  ".oak-accordion { background: var(--oak-bg); border: 1px solid var(--oak-border); padding: 0.5rem 0.75rem; }",
  ".oak-acc-item { border-bottom: 1px solid var(--oak-border); padding: 0.375rem 0; }",
  ".oak-acc-item summary { cursor: pointer; font-weight: 600; font-size: 0.8125rem; }",
  ".oak-beforeafter { position: relative; overflow: hidden; border: 1px solid var(--oak-border); }",
  ".oak-ba-after, .oak-ba-before { width: 100%; height: 100%; object-fit: cover; display: block; }",
  ".oak-ba-before-wrap { position: absolute; inset: 0 50% 0 0; overflow: hidden; border-right: 2px solid #fff; }",
  ".oak-ba-range { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: ew-resize; margin: 0; }",
  ".oak-ba-tag { position: absolute; top: 0.5rem; background: rgba(0,0,0,0.65); color: #fff; font-size: 0.6875rem; padding: 0.125rem 0.375rem; border-radius: 0.25rem; pointer-events: none; }",
  ".oak-ba-tag.left { left: 0.5rem; } .oak-ba-tag.right { right: 0.5rem; }",
  ".oak-carousel { position: relative; overflow: hidden; }",
  ".oak-carousel-slide { display: none; margin: 0; width: 100%; height: 100%; position: relative; }",
  ".oak-carousel-slide.is-active { display: block; }",
  ".oak-carousel-slide img { width: 100%; height: 100%; object-fit: cover; display: block; }",
  ".oak-carousel-slide figcaption { position: absolute; left: 0; right: 0; bottom: 0; background: linear-gradient(transparent, rgba(0,0,0,0.75)); color: #fff; padding: 0.75rem; display: flex; flex-direction: column; }",
  ".oak-car-prev, .oak-car-next { position: absolute; top: 50%; transform: translateY(-50%); background: rgba(0,0,0,0.55); color: #fff; border: none; border-radius: 50%; width: 2rem; height: 2rem; cursor: pointer; }",
  ".oak-car-prev { left: 0.5rem; } .oak-car-next { right: 0.5rem; }",
  ".oak-car-dots { position: absolute; bottom: 0.5rem; right: 0.75rem; display: flex; gap: 0.25rem; }",
  ".oak-car-dot { width: 0.5rem; height: 0.5rem; border-radius: 50%; border: none; background: rgba(255,255,255,0.45); cursor: pointer; padding: 0; }",
  ".oak-car-dot.is-active { background: #fff; }",
  ".oak-theme-toggle { border: none; cursor: pointer; font-weight: 600; }",
  ".oak-product { border: 1px solid var(--oak-border); display: flex; flex-direction: column; overflow: hidden; }",
  ".oak-product-img { width: 100%; flex: 1; min-height: 7rem; object-fit: cover; }",
  ".oak-product-body { padding: 0.625rem; display: flex; flex-direction: column; gap: 0.375rem; }",
  ".oak-product-head { display: flex; justify-content: space-between; align-items: center; font-size: 0.8125rem; font-weight: 700; }",
  ".oak-product-head h3 { margin: 0; font-size: 0.8125rem; }",
  ".oak-product-add { background: #2563eb; color: #fff; border: none; border-radius: 0.375rem; padding: 0.4375rem; font-weight: 600; cursor: pointer; }",
  ".oak-bag-drawer { position: fixed; top: 0; right: 0; bottom: 0; width: 20rem; max-width: 90vw; background: var(--oak-bg); color: var(--oak-fg); border-left: 1px solid var(--oak-border); z-index: 250; transform: translateX(100%); transition: transform 0.22s ease; padding: 1rem; display: flex; flex-direction: column; gap: 0.75rem; }",
  ".oak-bag-drawer.open { transform: translateX(0); }",
  ".oak-tabs { background: var(--oak-bg); border: 1px solid var(--oak-border); border-radius: 0.5rem; display: flex; flex-direction: column; overflow: hidden; }",
  ".oak-tab-list { display: flex; gap: 0.25rem; padding: 0.5rem 0.625rem; border-bottom: 1px solid var(--oak-border); background: var(--oak-surface); flex-wrap: wrap; }",
  ".oak-tab-btn { border: none; background: transparent; color: var(--oak-fg); padding: 0.375rem 0.75rem; border-radius: 0.375rem; font-size: 0.8125rem; font-weight: 600; cursor: pointer; }",
  ".oak-tab-btn.is-active { background: #2563eb; color: #ffffff; }",
  ".oak-tab-panel { padding: 0.75rem; display: flex; flex-direction: column; gap: 0.5rem; }",
  ".oak-pricing, .oak-testimonials { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: 0.75rem; padding: 0.75rem; }",
  ".oak-pricing-card, .oak-testimonial-card { background: var(--oak-bg); border: 1px solid var(--oak-border); border-radius: 0.625rem; padding: 0.875rem; display: flex; flex-direction: column; gap: 0.5rem; }",
  ".oak-countdown { background: #09090b; color: #ffffff; border-radius: 0.625rem; padding: 0.875rem; display: flex; flex-direction: column; justify-content: center; gap: 0.625rem; }",
  ".oak-cd-title { text-align: center; font-weight: 700; font-size: 0.875rem; }",
  ".oak-cd-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0.5rem; text-align: center; }",
  ".oak-cd-box { background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14); border-radius: 0.5rem; padding: 0.5rem 0.25rem; display: flex; flex-direction: column; align-items: center; }",
  ".oak-cd-val { font-size: 1.375rem; font-weight: 800; font-variant-numeric: tabular-nums; }",
  ".oak-cd-lbl { font-size: 0.625rem; opacity: 0.75; text-transform: uppercase; }",
  ".oak-alert { background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 0.5rem; }",
  "/* Dedicated Navigation System */",
  ".oak-nav { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; padding: 0.5rem 1rem; border: 1px solid var(--oak-border); }",
  ".oak-nav--sticky { position: sticky; top: 0; z-index: 50; }",
  ".oak-nav--vertical { flex-direction: column; align-items: stretch; justify-content: flex-start; padding: 1rem 0.75rem; }",
  ".oak-nav-brand { font-weight: 700; font-size: 0.9375rem; white-space: nowrap; }",
  ".oak-nav-panel { display: flex; align-items: center; gap: 1rem; flex: 1; justify-content: space-between; }",
  ".oak-nav--vertical .oak-nav-panel { flex-direction: column; align-items: stretch; }",
  ".oak-nav-list { list-style: none; margin: 0; padding: 0; display: flex; align-items: center; gap: 1rem; flex-wrap: wrap; }",
  ".oak-nav--vertical .oak-nav-list { flex-direction: column; align-items: stretch; gap: 0.5rem; }",
  ".oak-nav-link { color: inherit; text-decoration: none; font-size: 0.8125rem; font-weight: 500; cursor: pointer; list-style: none; min-height: 44px; display: inline-flex; align-items: center; }",
  ".oak-nav-link.is-active { color: #2563eb; font-weight: 700; text-decoration: underline; text-underline-offset: 4px; }",
  ".oak-nav-cta { background: #2563eb; color: #fff; padding: 0.375rem 0.75rem; border-radius: 0.375rem; text-decoration: none; font-size: 0.75rem; font-weight: 600; white-space: nowrap; text-align: center; min-height: 44px; display: inline-flex; align-items: center; justify-content: center; }",
  ".oak-nav-dropdown { position: relative; }",
  ".oak-nav-submenu { position: absolute; top: anchor(bottom); left: anchor(left); margin: 0.25rem 0 0; padding: 0.375rem; min-width: 10rem; list-style: none; background: var(--oak-bg); border: 1px solid var(--oak-border); border-radius: 0.5rem; box-shadow: 0 10px 24px rgba(0,0,0,0.12); z-index: 60; }",
  "@supports not (anchor-name: --oak-a) { .oak-nav-submenu { top: 100%; left: 0; } }",
  ".oak-nav-sublink { display: block; padding: 0.5rem 0.625rem; color: inherit; text-decoration: none; font-size: 0.75rem; border-radius: 0.25rem; min-height: 44px; }",
  ".oak-nav-sublink:hover { background: var(--oak-surface); }",
  ".oak-nav-toggle, .oak-nav-drawer-close { display: none; border: 1px solid var(--oak-border); background: var(--oak-bg); color: var(--oak-fg); border-radius: 0.375rem; min-width: 44px; min-height: 44px; cursor: pointer; font-weight: 700; }",
  "@media (max-width: 640px) {",
  "  .oak-nav--horizontal .oak-nav-toggle { display: inline-flex; align-items: center; justify-content: center; }",
  "  .oak-nav--horizontal .oak-nav-panel { display: none; position: absolute; top: anchor(bottom); right: anchor(right); background: var(--oak-bg); border: 1px solid var(--oak-border); border-radius: 0.5rem; padding: 0.75rem; flex-direction: column; align-items: stretch; min-width: 13rem; box-shadow: 0 12px 28px rgba(0,0,0,0.18); z-index: 80; }",
  "  @supports not (anchor-name: --oak-a) { .oak-nav--horizontal .oak-nav-panel { top: 100%; right: 0; } }",
  "  .oak-nav--horizontal.is-open .oak-nav-panel { display: flex; }",
  "  .oak-nav--horizontal .oak-nav-list { flex-direction: column; align-items: stretch; gap: 0.35rem; }",
  "  .oak-nav--mobile-drawer .oak-nav-panel { display: flex; position: fixed; top: 0; right: 0; bottom: 0; width: 17rem; max-width: 85vw; border-radius: 0; border-left: 1px solid var(--oak-border); transform: translateX(100%); transition: transform 0.22s ease; z-index: 220; }",
  "  .oak-nav--mobile-drawer.is-open .oak-nav-panel { transform: translateX(0); }",
  "  .oak-nav--mobile-drawer .oak-nav-drawer-close { display: inline-flex; align-items: center; justify-content: center; align-self: flex-end; }",
  "  .oak-nav--mobile-bottom-tabs .oak-nav-toggle { display: none; }",
  "  .oak-nav--mobile-bottom-tabs .oak-nav-panel { display: flex; position: fixed; left: 0; right: 0; bottom: 0; top: auto; flex-direction: row; border-radius: 0; border-top: 1px solid var(--oak-border); background: var(--oak-bg); padding: 0.375rem; z-index: 90; }",
  "  .oak-nav--mobile-bottom-tabs .oak-nav-list { flex-direction: row; justify-content: space-around; width: 100%; }",
  "}",
  ".oak-svg { display: flex; align-items: center; justify-content: center; }",
  ".oak-svg svg { width: 100%; height: 100%; display: block; }",
  ".oak-target-backdrop { position: fixed; inset: 0; background: rgba(9,9,11,0.55); backdrop-filter: blur(3px); z-index: 230; display: none; }",
  ".oak-target-backdrop.open { display: block; }",
  ".oak-target-modal-open { display: flex !important; position: fixed !important; left: 50% !important; top: 50% !important; transform: translate(-50%, -50%) !important; z-index: 240 !important; max-width: 92vw !important; max-height: 88vh !important; overflow: auto !important; box-shadow: 0 24px 60px rgba(0,0,0,0.35) !important; }",
  "@media (prefers-reduced-motion: reduce) {",
  "  *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }",
  "  [data-oak-reveal] { opacity: 1 !important; transform: none !important; transition: none !important; }",
  "}"
];

/**
 * Compile an oak project into static multi-page HTML, modern responsive CSS, bundled `assets/`, `sitemap.xml`, and `robots.txt`.
 * Returns `{ path: string, content: string | Uint8Array }[]`.
 */
export function compileProjectToStaticFiles(project) {
  const pages = getPageAcorns(project.root);
  const navigation = ensureProjectNavigation(project);
  const tokens = ensureProjectTokens(project);
  const siteCode = ensureProjectCustomCode(project);
  const googleFontsHref = buildGoogleFontsHref(collectGoogleFontFamilies(project, pages));
  const pageHrefMap = buildPageFilenameMap(pages);
  const bundler = createAssetBundler();
  const files = [];
  const cssChunks = [
    ...BASE_STYLESHEET,
    `:root { --oak-primary: ${tokens.primary}; --oak-secondary: ${tokens.secondary}; --oak-surface: ${tokens.surface}; --oak-text: ${tokens.text}; --oak-accent: ${tokens.accent}; --oak-radius: ${tokens.radius}px; --oak-font-heading: '${tokens.headingFont}', sans-serif; --oak-font-body: '${tokens.bodyFont}', sans-serif; --oak-fg: ${tokens.text}; }`,
    `body { font-family: var(--oak-font-body), -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif; color: var(--oak-text); }`,
    `h1, h2, h3, h4, h5, h6 { font-family: var(--oak-font-heading), inherit; }`
  ];

  const hasAnySticky = (navigation.menus || []).some(m => m.sticky);
  if (hasAnySticky) {
    cssChunks.push(":root { scroll-padding-top: 5rem; }");
  }

  if (pages.some(p => p.smoothScroll !== false)) {
    cssChunks.push("html { scroll-behavior: smooth; }");
  }

  pages.forEach(page => {
    const normView = getViewAcorn(page, "normal");
    const normHeight = Math.max(540, normView?.height || 540, ...(normView?.children || []).map(c => (c.y || 0) + (c.height || 32) + 32));
    const pgCls = `.page-${sanitizeClassId(page.id)}`;
    const bg = page.background || {};
    const typ = page.typography || {};
    const pageProps = [
      `min-height: ${pxToRem(normHeight)};`,
      `max-width: ${page.maxWidth || "1440px"};`,
      `padding: ${pxToRem(page.padding || 0)};`,
      `overflow-x: ${page.overflowX || "hidden"};`
    ];
    if (bg.color && bg.color !== "#ffffff") pageProps.push(`background-color: ${bg.color};`);
    const bgLayers = [];
    if (bg.overlayOpacity && Number(bg.overlayOpacity) > 0) {
      const oc = bg.overlayColor || "#000000";
      const r = parseInt(oc.slice(1, 3) || "0", 16);
      const g = parseInt(oc.slice(3, 5) || "0", 16);
      const b = parseInt(oc.slice(5, 7) || "0", 16);
      bgLayers.push(`linear-gradient(rgba(${r},${g},${b},${bg.overlayOpacity}), rgba(${r},${g},${b},${bg.overlayOpacity}))`);
    }
    if (bg.gradientEnabled) {
      bgLayers.push(`linear-gradient(${bg.gradientDir || "135deg"}, ${bg.gradientStart || "#f8fafc"}, ${bg.gradientEnd || "#e0e7ff"})`);
    }
    if (bg.image) {
      const bUrl = bundler.bundleUrl(bg.image, `${page.name}-bg`);
      bgLayers.push(`url('${bUrl}')`);
    }
    if (bgLayers.length) {
      pageProps.push(`background-image: ${bgLayers.join(", ")};`);
      pageProps.push(`background-size: ${bg.size || "cover"};`);
      pageProps.push(`background-position: ${bg.position || "50% 50%"};`);
      pageProps.push(`background-repeat: ${bg.repeat || "no-repeat"};`);
    }
    if (typ.fontFamily) pageProps.push(`font-family: ${typ.fontFamily};`);
    if (typ.fontSize && Number(typ.fontSize) !== 16) pageProps.push(`font-size: ${pxToRem(typ.fontSize)};`);
    if (typ.color) pageProps.push(`color: ${typ.color};`);
    cssChunks.push(`${pgCls} { ${pageProps.join(" ")} }`);
    if (typ.headingColor) cssChunks.push(`${pgCls} h1 { color: ${typ.headingColor}; }`);
    if (typ.linkColor) cssChunks.push(`${pgCls} a.oak-link { color: ${typ.linkColor}; }`);

    cssChunks.push(...collectViewCss(page, "normal", navigation, bundler));

    const mediaMap = [
      { vp: "mobile", query: "@media (max-width: 640px)" },
      { vp: "wide", query: "@media (min-width: 1120px) and (max-width: 1359px)" },
      { vp: "xwide", query: "@media (min-width: 1360px)" }
    ];
    for (const { vp, query } of mediaMap) {
      const vpView = getViewAcorn(page, vp);
      if (!vpView) continue;
      const vpRules = collectViewCss(page, vp, navigation, bundler);
      if (vpRules.length > 0) {
        cssChunks.push(`${query} {\n  ${vpRules.join("\n  ")}\n}`);
      }
    }

    const hasNavAcorn = (normView?.children || []).some(c => {
      const ch = getLeafHtmlChild(c) || c;
      return (ch.type === "nav" || c.widgetRole === "nav") && c.visible !== false;
    });

    const navHtml = (!hasNavAcorn && pages.length > 1)
      ? `  <nav class="oak-site-nav" aria-label="Site navigation">\n${pages.map(p => {
          const href = pageHrefMap.get(p.id);
          const isCur = p.id === page.id;
          return `    <a href="${escapeHtml(href)}"${isCur ? ' class="active" aria-current="page"' : ""}>${escapeHtml(p.name)}</a>`;
        }).join("\n")}\n  </nav>\n`
      : "";

    const renderCtx = {
      hasLightbox: false,
      hasForms: false,
      hasBeforeAfter: false,
      hasCarousel: false,
      hasThemeToggle: false,
      hasCommerce: false,
      inForm: false
    };

    const bodyNodes = (normView?.children || [])
      .filter(c => c.visible !== false)
      .sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0))
      .map(c => renderStaticNodeHtml(c, page.id, pageHrefMap, navigation, bundler, renderCtx, "    "))
      .filter(Boolean)
      .join("\n");

    const seoTitle = page.seo?.title || `${page.name} — ${(project.name || "oak Site").replace(/\.oak$/i, "")}`;
    const seoDesc = page.seo?.description || "";
    const ogImg = page.seo?.ogImage ? bundler.bundleUrl(page.seo.ogImage, `og-${page.name}`) : "";
    const favImg = page.seo?.favicon ? bundler.bundleUrl(page.seo.favicon, `favicon-${page.name}`) : "";
    const canonicalUrl = page.seo?.canonicalUrl || "";
    const jsonLdType = page.seo?.jsonLdType || "none";
    const pageLang = page.seo?.lang || "en";
    const jsonLdTag = jsonLdType && jsonLdType !== "none"
      ? `  <script type="application/ld+json">${JSON.stringify({
          "@context": "https://schema.org",
          "@type": jsonLdType,
          name: seoTitle,
          ...(seoDesc ? { description: seoDesc } : {}),
          ...(canonicalUrl ? { url: canonicalUrl } : {})
        }).replace(/</g, "\\u003c")}</script>`
      : "";
    const metaTags = [
      seoDesc ? `  <meta name="description" content="${escapeHtml(seoDesc)}" />` : "",
      page.seo?.noindex ? `  <meta name="robots" content="noindex, nofollow" />` : "",
      canonicalUrl ? `  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />` : "",
      `  <meta property="og:title" content="${escapeHtml(seoTitle)}" />`,
      seoDesc ? `  <meta property="og:description" content="${escapeHtml(seoDesc)}" />` : "",
      ogImg ? `  <meta property="og:image" content="${escapeHtml(ogImg)}" />` : "",
      favImg ? `  <link rel="icon" href="${escapeHtml(favImg)}" />` : "",
      googleFontsHref ? `  <link rel="stylesheet" href="${escapeHtml(googleFontsHref)}" />` : "",
      jsonLdTag
    ].filter(Boolean).join("\n");

    const lightboxMarkup = renderCtx.hasLightbox
      ? `\n  <div class="oak-lightbox" id="oak-lightbox" role="dialog" aria-modal="true" aria-label="Image Lightbox">\n    <button type="button" id="oak-lb-close">Close</button>\n    <div style="display:flex;align-items:center;gap:12px;"><button type="button" id="oak-lb-prev">&lsaquo;</button><img id="oak-lb-img" alt="" /><button type="button" id="oak-lb-next">&rsaquo;</button></div>\n    <div id="oak-lb-caption"></div>\n  </div>`
      : "";

    const bagMarkup = renderCtx.hasCommerce
      ? `\n  <aside class="oak-bag-drawer" id="oak-bag-drawer" role="dialog" aria-label="Shopping Bag"></aside>`
      : "";

    const pgCode = page.customCode || { head: "", body: "" };
    const headCustom = [siteCode.head, pgCode.head].filter(Boolean).join("\n");
    const bodyCustom = [siteCode.body, pgCode.body].filter(Boolean).join("\n");

    const runtimeScript = `\n  <script>\n` +
      `    document.querySelectorAll('.oak-nav-toggle').forEach(function (btn) {\n` +
      `      btn.addEventListener('click', function () {\n` +
      `        var nav = btn.closest('.oak-nav');\n` +
      `        if (!nav) return;\n` +
      `        var open = nav.classList.toggle('is-open');\n` +
      `        btn.setAttribute('aria-expanded', open ? 'true' : 'false');\n` +
      `      });\n` +
      `    });\n` +
      `    document.querySelectorAll('.oak-nav-drawer-close').forEach(function (btn) {\n` +
      `      btn.addEventListener('click', function () {\n` +
      `        var nav = btn.closest('.oak-nav');\n` +
      `        if (nav) nav.classList.remove('is-open');\n` +
      `      });\n` +
      `    });\n` +
      `    document.addEventListener('click', function (e) {\n` +
      `      document.querySelectorAll('.oak-nav-dropdown details[open]').forEach(function (d) {\n` +
      `        if (!d.contains(e.target)) d.removeAttribute('open');\n` +
      `      });\n` +
      `    });\n` +
      `    document.addEventListener('keydown', function (e) {\n` +
      `      if (e.key === 'Escape') {\n` +
      `        document.querySelectorAll('.oak-nav-dropdown details[open]').forEach(function (d) { d.removeAttribute('open'); });\n` +
      `        document.querySelectorAll('.oak-nav.is-open').forEach(function (n) { n.classList.remove('is-open'); });\n` +
      `        document.querySelectorAll('.oak-target-modal-open').forEach(function (m) { m.classList.remove('oak-target-modal-open'); });\n` +
      `        var tb = document.getElementById('oak-target-backdrop'); if (tb) tb.classList.remove('open');\n` +
      `        var lb = document.getElementById('oak-lightbox'); if (lb) lb.classList.remove('open');\n` +
      `      }\n` +
      `    });\n` +
      `    document.querySelectorAll('form[data-oak-inline-form]').forEach(function (form) {\n` +
      `      form.addEventListener('submit', function (e) {\n` +
      `        e.preventDefault();\n` +
      `        if (!form.checkValidity()) { form.reportValidity(); return; }\n` +
      `        var st = form.querySelector('.oak-form-status');\n` +
      `        if (st) st.style.display = 'block';\n` +
      `      });\n` +
      `    });\n` +
      `    if ('IntersectionObserver' in window) {\n` +
      `      var rev = document.querySelectorAll('[data-oak-reveal]');\n` +
      `      var io = new IntersectionObserver(function (entries) { entries.forEach(function (en) { if (en.isIntersecting) en.target.classList.add('is-revealed'); }); }, { threshold: 0.1 });\n` +
      `      rev.forEach(function (el) { io.observe(el); });\n` +
      `    }\n` +
      `    (function () {\n` +
      `      var triggers = Array.prototype.slice.call(document.querySelectorAll('[data-oak-lightbox]'));\n` +
      `      var lb = document.getElementById('oak-lightbox');\n` +
      `      if (!lb || !triggers.length) return;\n` +
      `      var idx = 0;\n` +
      `      function show(i) {\n` +
      `        idx = (i + triggers.length) % triggers.length;\n` +
      `        var img = document.getElementById('oak-lb-img');\n` +
      `        img.src = triggers[idx].getAttribute('src') || '';\n` +
      `        img.alt = triggers[idx].getAttribute('alt') || '';\n` +
      `        document.getElementById('oak-lb-caption').textContent = triggers[idx].getAttribute('data-caption') || '';\n` +
      `        lb.classList.add('open');\n` +
      `      }\n` +
      `      triggers.forEach(function (t, i) { t.addEventListener('click', function () { show(i); }); });\n` +
      `      document.getElementById('oak-lb-prev').onclick = function () { show(idx - 1); };\n` +
      `      document.getElementById('oak-lb-next').onclick = function () { show(idx + 1); };\n` +
      `      document.getElementById('oak-lb-close').onclick = function () { lb.classList.remove('open'); };\n` +
      `    })();\n` +
      `    document.querySelectorAll('.oak-beforeafter').forEach(function (ba) {\n` +
      `      var rng = ba.querySelector('.oak-ba-range');\n` +
      `      var wrap = ba.querySelector('.oak-ba-before-wrap');\n` +
      `      if (rng && wrap) rng.addEventListener('input', function () { wrap.style.inset = '0 ' + (100 - Number(rng.value)) + '% 0 0'; });\n` +
      `    });\n` +
      `    document.querySelectorAll('[data-oak-carousel]').forEach(function (car) {\n` +
      `      var slides = car.querySelectorAll('.oak-carousel-slide');\n` +
      `      var dots = car.querySelectorAll('.oak-car-dot');\n` +
      `      var cur = 0;\n` +
      `      function go(n) {\n` +
      `        cur = (n + slides.length) % slides.length;\n` +
      `        slides.forEach(function (s, i) { s.classList.toggle('is-active', i === cur); });\n` +
      `        dots.forEach(function (d, i) { d.classList.toggle('is-active', i === cur); });\n` +
      `      }\n` +
      `      var prev = car.querySelector('.oak-car-prev'); var next = car.querySelector('.oak-car-next');\n` +
      `      if (prev) prev.onclick = function () { go(cur - 1); };\n` +
      `      if (next) next.onclick = function () { go(cur + 1); };\n` +
      `      dots.forEach(function (d, i) { d.onclick = function () { go(i); }; });\n` +
      `    });\n` +
      `    document.querySelectorAll('[data-oak-theme-toggle]').forEach(function (btn) {\n` +
      `      btn.addEventListener('click', function () { document.documentElement.classList.toggle('oak-dark'); });\n` +
      `    });\n` +
      `    document.querySelectorAll('[data-oak-btn-action]').forEach(function (btn) {\n` +
      `      btn.addEventListener('click', function () {\n` +
      `        var act = btn.getAttribute('data-oak-btn-action');\n` +
      `        if (act === 'toggle-theme') document.documentElement.classList.toggle('oak-dark');\n` +
      `        else if (act === 'dismiss-parent') {\n` +
      `          var host = btn.closest('.oak-alert, .oak-container');\n` +
      `          if (host) host.style.display = 'none';\n` +
      `        } else if (act === 'toggle-modal') {\n` +
      `          var tid = btn.getAttribute('data-oak-target');\n` +
      `          var tgt = tid ? document.querySelector('[data-oak-acorn-id="' + tid + '"]') : null;\n` +
      `          var bd = document.getElementById('oak-target-backdrop');\n` +
      `          if (tgt) {\n` +
      `            var willOpen = !tgt.classList.contains('oak-target-modal-open');\n` +
      `            tgt.classList.toggle('oak-target-modal-open', willOpen);\n` +
      `            if (bd) bd.classList.toggle('open', willOpen);\n` +
      `          }\n` +
      `        }\n` +
      `      });\n` +
      `    });\n` +
      `    var tBackdrop = document.getElementById('oak-target-backdrop');\n` +
      `    if (tBackdrop) {\n` +
      `      tBackdrop.addEventListener('click', function () {\n` +
      `        document.querySelectorAll('.oak-target-modal-open').forEach(function (m) { m.classList.remove('oak-target-modal-open'); });\n` +
      `        tBackdrop.classList.remove('open');\n` +
      `      });\n` +
      `    }\n` +
      `    document.querySelectorAll('[data-oak-tabs]').forEach(function (tabs) {\n` +
      `      var btns = tabs.querySelectorAll('.oak-tab-btn');\n` +
      `      var panels = tabs.querySelectorAll('.oak-tab-panel');\n` +
      `      btns.forEach(function (b, idx) {\n` +
      `        b.addEventListener('click', function () {\n` +
      `          btns.forEach(function (x, i) { x.classList.toggle('is-active', i === idx); x.setAttribute('aria-selected', i === idx ? 'true' : 'false'); });\n` +
      `          panels.forEach(function (p, i) { p.classList.toggle('is-active', i === idx); p.hidden = i !== idx; });\n` +
      `        });\n` +
      `      });\n` +
      `    });\n` +
      `    document.querySelectorAll('[data-oak-countdown]').forEach(function (cd) {\n` +
      `      var tgt = cd.getAttribute('data-oak-countdown');\n` +
      `      var nums = cd.querySelectorAll('.oak-cd-val');\n` +
      `      function tick() {\n` +
      `        var diff = Math.max(0, new Date(tgt).getTime() - Date.now());\n` +
      `        var vals = [Math.floor(diff / 86400000), Math.floor((diff % 86400000) / 3600000), Math.floor((diff % 3600000) / 60000), Math.floor((diff % 60000) / 1000)];\n` +
      `        nums.forEach(function (n, i) { n.textContent = String(vals[i] || 0).padStart(2, '0'); });\n` +
      `      }\n` +
      `      tick(); setInterval(tick, 1000);\n` +
      `    });\n` +
      `    (function () {\n` +
      `      var drawer = document.getElementById('oak-bag-drawer');\n` +
      `      if (!drawer) return;\n` +
      `      var bag = [];\n` +
      `      function draw() {\n` +
      `        var total = bag.reduce(function (s, b) { return s + b.price * b.qty; }, 0);\n` +
      `        drawer.innerHTML = '<div><strong>Bag (' + bag.length + ')</strong> <button type="button" id="oak-bag-x">Close</button></div>' + bag.map(function (b) { return '<div>' + b.title + ' × ' + b.qty + '</div>'; }).join('') + '<div><strong>Subtotal: $' + total.toFixed(2) + '</strong></div>';\n` +
      `        drawer.querySelector('#oak-bag-x').onclick = function () { drawer.classList.remove('open'); };\n` +
      `      }\n` +
      `      document.querySelectorAll('.oak-product-add').forEach(function (btn) {\n` +
      `        btn.addEventListener('click', function () {\n` +
      `          var card = btn.closest('.oak-product');\n` +
      `          bag.push({ title: card.getAttribute('data-title'), price: Number(card.getAttribute('data-price') || 0), qty: 1 });\n` +
      `          draw(); drawer.classList.add('open');\n` +
      `        });\n` +
      `      });\n` +
      `    })();\n` +
      `  </script>`;

    const html = `<!DOCTYPE html>
<html lang="${escapeHtml(pageLang)}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(seoTitle)}</title>
${metaTags}
  <link rel="stylesheet" href="styles.css" />${headCustom ? `\n${headCustom}` : ""}
</head>
<body>
${navHtml}  <main class="oak-page page-${sanitizeClassId(page.id)}">
${bodyNodes}
  </main>
  <div class="oak-target-backdrop" id="oak-target-backdrop"></div>${lightboxMarkup}${bagMarkup}${runtimeScript}${bodyCustom ? `\n${bodyCustom}` : ""}
</body>
</html>
`;

    files.push({ path: pageHrefMap.get(page.id), content: html });
  });

  files.push({ path: "styles.css", content: cssChunks.join("\n") + "\n" });

  const sitemapUrls = pages
    .map(p => `  <url><loc>/${escapeHtml(pageHrefMap.get(p.id))}</loc></url>`)
    .join("\n");
  files.push({
    path: "sitemap.xml",
    content: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapUrls}\n</urlset>\n`
  });
  files.push({
    path: "robots.txt",
    content: `User-agent: *\nAllow: /\nSitemap: /sitemap.xml\n`
  });

  files.push(...bundler.assetFiles);
  return files;
}
