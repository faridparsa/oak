import { CURATED_GOOGLE_FONTS } from "../core/constants.js";
import { ensureProjectCustomCode, ensureProjectNavigation, ensureProjectTokens, getPageAcorns } from "../core/schema.js";

function buildGoogleFontsHref(project, pages) {
  const used = new Set();
  const scanText = (val) => {
    const s = String(val || "").toLowerCase();
    for (const f of CURATED_GOOGLE_FONTS) {
      if (s.includes(f.toLowerCase())) used.add(f);
    }
  };
  const tokens = ensureProjectTokens(project);
  scanText(tokens.headingFont);
  scanText(tokens.bodyFont);
  const walk = (list) => {
    for (const n of list || []) {
      scanText(n.fontFamily);
      if (n.children) walk(n.children);
    }
  };
  for (const p of pages || []) {
    scanText(p.typography?.fontFamily);
    walk(p.children);
  }
  if (used.size === 0) return "";
  const families = [...used].map(f => `family=${encodeURIComponent(f).replace(/%20/g, "+")}:wght@400;500;600;700;800`).join("&");
  return `https://fonts.googleapis.com/css2?${families}&display=swap`;
}

/**
 * Build a self-contained HTML string for the live new-tab PREVIEW window.
 */
export function buildPreviewTabHtml(project, startPageId = null) {
  const pages = getPageAcorns(project.root);
  const navigation = ensureProjectNavigation(project);
  const tokens = ensureProjectTokens(project);
  const customCode = ensureProjectCustomCode(project);
  const fontsHref = buildGoogleFontsHref(project, pages);
  const fontLinkTag = fontsHref ? `\n  <link rel="stylesheet" href="${fontsHref}" />` : "";
  const startId = startPageId && pages.some(p => p.id === startPageId) ? startPageId : pages[0]?.id;
  const closeScript = "<" + "/script>";
  const payload = JSON.stringify({ pages, startId, navigation, tokens }).replace(new RegExp("<" + "/script", "gi"), "<\\/script");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>oak Live Preview</title>${fontLinkTag}
  <style>
    :root {
      --oak-bg: #ffffff; --oak-fg: #18181b; --oak-surface: ${tokens.surface || "#f8fafc"}; --oak-border: #e2e8f0;
      --oak-primary: ${tokens.primary || "#2563eb"}; --oak-secondary: ${tokens.secondary || "#64748b"};
      --oak-text: ${tokens.text || "#18181b"}; --oak-accent: ${tokens.accent || "#8b5cf6"};
      --oak-radius: ${tokens.radius ?? 8}px;
      --oak-font-heading: '${tokens.headingFont || "Inter"}', sans-serif;
      --oak-font-body: '${tokens.bodyFont || "Inter"}', sans-serif;
    }
    :root.oak-dark { --oak-bg: #0f172a; --oak-fg: #f8fafc; --oak-surface: #1e293b; --oak-border: #334155; }
    :root.oak-has-sticky { scroll-padding-top: 5rem; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif; background: var(--oak-bg); color: var(--oak-fg); min-height: 100vh; width: 100%; overflow-x: hidden; transition: background 0.2s, color 0.2s; }
    .pv-bar { width: 100%; background: #18181b; color: #f4f4f5; padding: 8px 16px; display: flex; align-items: center; justify-content: space-between; gap: 12px; position: sticky; top: 0; z-index: 100; border-bottom: 1px solid #27272a; }
    .pv-pills { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .pv-pill { border: 1px solid #3f3f46; background: #27272a; color: #e4e4e7; padding: 5px 11px; border-radius: 6px; font-size: 12px; font-weight: 500; cursor: pointer; }
    .pv-pill:hover { background: #3f3f46; }
    .pv-pill.active { background: #2563eb; border-color: #3b82f6; color: #fff; }
    .pv-url { font-size: 12px; color: #a1a1aa; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .pv-fallback { display: none; align-items: center; justify-content: space-between; gap: 10px; background: #fef9c3; color: #713f12; border-bottom: 1px solid #fde047; padding: 6px 16px; font-size: 12px; }
    .pv-fallback.show { display: flex; }
    .pv-stage { position: relative; width: 100%; min-height: calc(100vh - 44px); background: var(--oak-bg); overflow-x: hidden; container-type: inline-size; }
    .pv-toast { position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%); background: #18181b; color: #fff; padding: 9px 18px; border-radius: 999px; font-size: 12.5px; font-weight: 500; box-shadow: 0 10px 28px rgba(0,0,0,0.35); display: none; z-index: 260; }
    .pv-toast.show { display: block; }
    .oak-hover-lift { transition: transform 0.2s ease, box-shadow 0.2s ease; }
    .oak-hover-lift:hover { transform: translateY(-4px); box-shadow: 0 14px 28px rgba(0,0,0,0.14); }
    .oak-hover-zoom { transition: transform 0.22s ease; }
    .oak-hover-zoom:hover { transform: scale(1.03); }
    .oak-hover-fade { transition: opacity 0.2s ease; }
    .oak-hover-fade:hover { opacity: 0.82 !important; }
    .oak-hover-border { transition: border-color 0.2s ease; }
    .oak-hover-border:hover { border-color: #3b82f6 !important; }
    [data-oak-reveal] { opacity: 0; transition: opacity 0.45s ease, transform 0.45s ease; }
    [data-oak-reveal="fade-up"] { transform: translateY(18px); }
    [data-oak-reveal="slide-left"] { transform: translateX(22px); }
    [data-oak-reveal].is-revealed { opacity: 1; transform: none; }
    .oak-nav-link.is-active { color: #2563eb !important; font-weight: 700 !important; text-decoration: underline; text-underline-offset: 4px; }
    .oak-lightbox { position: fixed; inset: 0; background: rgba(9,9,11,0.92); z-index: 300; display: none; align-items: center; justify-content: center; flex-direction: column; gap: 12px; padding: 24px; color: #fff; }
    .oak-lightbox.open { display: flex; }
    .oak-lightbox img { max-width: 90vw; max-height: 76vh; border-radius: 8px; object-fit: contain; }
    .oak-drawer-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,0.45); z-index: 240; display: none; }
    .oak-drawer-backdrop.open { display: block; }
    .oak-bag-drawer { position: fixed; top: 0; right: 0; bottom: 0; width: 320px; max-width: 90vw; background: var(--oak-bg); color: var(--oak-fg); border-left: 1px solid var(--oak-border); z-index: 250; transform: translateX(100%); transition: transform 0.22s ease; display: flex; flex-direction: column; padding: 16px; gap: 12px; box-shadow: -12px 0 32px rgba(0,0,0,0.2); }
    .oak-bag-drawer.open { transform: translateX(0); }
    .oak-nav-drawer { position: fixed; top: 0; right: 0; bottom: 0; width: 280px; max-width: 85vw; background: var(--oak-bg); color: var(--oak-fg); border-left: 1px solid var(--oak-border); z-index: 250; transform: translateX(100%); transition: transform 0.22s ease; padding: 16px; display: flex; flex-direction: column; gap: 12px; }
    .oak-nav-drawer.open { transform: translateX(0); }
    .oak-target-modal-open { position: fixed !important; left: 50% !important; top: 50% !important; transform: translate(-50%, -50%) !important; z-index: 260 !important; display: block !important; box-shadow: 0 24px 60px rgba(0,0,0,0.45) !important; max-width: 92vw !important; max-height: 88vh !important; overflow: auto !important; }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { transition-duration: 0.01ms !important; animation-duration: 0.01ms !important; scroll-behavior: auto !important; }
      [data-oak-reveal] { opacity: 1 !important; transform: none !important; }
    }
  </style>${customCode.head ? `\n${customCode.head}` : ""}
  <style id="pv-state-css"></style>
</head>
<body>
  <div class="pv-bar">
    <div class="pv-pills" id="pv-pills"></div>
    <div class="pv-url" id="pv-url"></div>
  </div>
  <div class="pv-fallback" id="pv-fallback">
    <span id="pv-fallback-msg"></span>
    <button type="button" id="pv-fallback-close" style="border:1px solid #ca8a04;background:#fef08a;color:#713f12;border-radius:4px;padding:2px 8px;cursor:pointer;font-size:11px;">Dismiss</button>
  </div>
  <div class="pv-stage" id="pv-stage"></div>
  <div class="pv-toast" id="pv-toast"></div>
  <div class="oak-lightbox" id="oak-lightbox" role="dialog" aria-modal="true" aria-label="Image Lightbox">
    <button type="button" id="oak-lb-close" style="position:absolute;top:16px;right:20px;background:#27272a;color:#fff;border:1px solid #52525b;border-radius:6px;padding:6px 12px;cursor:pointer;">Close (Esc)</button>
    <div style="display:flex;align-items:center;gap:16px;">
      <button type="button" id="oak-lb-prev" style="background:#27272a;color:#fff;border:1px solid #52525b;border-radius:999px;width:40px;height:40px;cursor:pointer;font-size:18px;">&lsaquo;</button>
      <img id="oak-lb-img" alt="" />
      <button type="button" id="oak-lb-next" style="background:#27272a;color:#fff;border:1px solid #52525b;border-radius:999px;width:40px;height:40px;cursor:pointer;font-size:18px;">&rsaquo;</button>
    </div>
    <div id="oak-lb-caption" style="font-size:13px;color:#e4e4e7;"></div>
  </div>
  <div class="oak-drawer-backdrop" id="oak-drawer-backdrop"></div>
  <aside class="oak-nav-drawer" id="oak-nav-drawer" role="dialog" aria-label="Mobile Navigation"></aside>
  <aside class="oak-bag-drawer" id="oak-bag-drawer" role="dialog" aria-label="Shopping Bag"></aside>
  <script>
    const DATA = ${payload};
    let currentPageId = DATA.startId;
    let dismissedFallback = false;
    let lightboxItems = [];
    let lightboxIndex = 0;
    const bagItems = [];

    function showToast(msg) {
      const t = document.getElementById("pv-toast");
      t.textContent = msg;
      t.classList.add("show");
      clearTimeout(t._timer);
      t._timer = setTimeout(() => t.classList.remove("show"), 2600);
    }
    function escapeHtml(str) {
      return String(str == null ? "" : str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }
    function formatRich(raw) {
      let s = escapeHtml(raw || "");
      s = s.replace(/\\[([^\\]]+)\\]\\(([^)\\s]+)\\)/g, function (_, lbl, url) {
        if (!/^(https?:|mailto:|tel:|#|\\/|\\.\\/|\\.\\.\\/)/i.test(url)) return lbl;
        return '<a href="' + url + '" style="color:inherit;text-decoration:underline;">' + lbl + '</a>';
      });
      s = s.replace(/\\*\\*([^*]+)\\*\\*/g, "<strong>$1</strong>");
      s = s.replace(/\\*([^*]+)\\*/g, "<em>$1</em>");
      return s;
    }
    function activeVpKey(w) {
      if (w <= 640) return "mobile";
      if (w < 1120) return "normal";
      if (w < 1360) return "wide";
      return "xwide";
    }
    function closeAllDrawers() {
      document.getElementById("oak-drawer-backdrop").classList.remove("open");
      document.getElementById("oak-nav-drawer").classList.remove("open");
      document.getElementById("oak-bag-drawer").classList.remove("open");
    }
    function openLightbox(idx) {
      if (!lightboxItems.length) return;
      lightboxIndex = (idx + lightboxItems.length) % lightboxItems.length;
      const item = lightboxItems[lightboxIndex];
      const img = document.getElementById("oak-lb-img");
      img.src = item.src;
      img.alt = item.alt || item.caption || "Artwork";
      document.getElementById("oak-lb-caption").textContent = item.caption || "";
      document.getElementById("oak-lightbox").classList.add("open");
    }
    function renderBagDrawer() {
      const drawer = document.getElementById("oak-bag-drawer");
      let total = 0;
      const rows = bagItems.map((it, idx) => {
        total += it.price * it.qty;
        return '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--oak-border);padding:8px 0;gap:8px;">' +
          '<div><div style="font-weight:600;font-size:13px;">' + escapeHtml(it.title) + '</div><div style="font-size:11px;opacity:0.75;">' + escapeHtml(it.variant || "") + ' · ' + escapeHtml(it.currency) + it.price + '</div></div>' +
          '<div style="display:flex;align-items:center;gap:4px;">' +
          '<button type="button" data-bag-dec="' + idx + '" style="width:24px;height:24px;cursor:pointer;">-</button>' +
          '<span>' + it.qty + '</span>' +
          '<button type="button" data-bag-inc="' + idx + '" style="width:24px;height:24px;cursor:pointer;">+</button>' +
          '</div></div>';
      }).join("");
      const firstCheckout = bagItems.find(b => b.checkoutUrl)?.checkoutUrl || "";
      drawer.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;"><strong>Your Bag (' + bagItems.reduce((s, b) => s + b.qty, 0) + ')</strong><button type="button" id="oak-bag-close" style="cursor:pointer;">Close</button></div>' +
        '<div style="flex:1;overflow:auto;">' + (rows || '<p style="opacity:0.7;font-size:12px;">Your bag is empty.</p>') + '</div>' +
        '<div style="border-top:1px solid var(--oak-border);padding-top:10px;display:flex;flex-direction:column;gap:8px;">' +
        '<div style="display:flex;justify-content:space-between;font-weight:700;"><span>Subtotal</span><span>$' + total.toFixed(2) + '</span></div>' +
        (firstCheckout ? '<a href="' + escapeHtml(firstCheckout) + '" target="_blank" rel="noopener" style="background:#2563eb;color:#fff;text-align:center;padding:9px;border-radius:6px;text-decoration:none;font-weight:600;">Proceed to Checkout</a>' : '<button type="button" id="oak-bag-inquiry" style="background:#2563eb;color:#fff;border:none;padding:9px;border-radius:6px;font-weight:600;cursor:pointer;">Submit Order Inquiry</button>') +
        '</div>';
      drawer.querySelector("#oak-bag-close").onclick = closeAllDrawers;
      drawer.querySelectorAll("[data-bag-dec]").forEach(b => {
        b.onclick = () => {
          const i = Number(b.getAttribute("data-bag-dec"));
          bagItems[i].qty -= 1;
          if (bagItems[i].qty <= 0) bagItems.splice(i, 1);
          renderBagDrawer();
        };
      });
      drawer.querySelectorAll("[data-bag-inc]").forEach(b => {
        b.onclick = () => { bagItems[Number(b.getAttribute("data-bag-inc"))].qty += 1; renderBagDrawer(); };
      });
      const inqBtn = drawer.querySelector("#oak-bag-inquiry");
      if (inqBtn) inqBtn.onclick = () => { bagItems.length = 0; closeAllDrawers(); showToast("Order inquiry prepared!"); };
    }
    function applyBoxEffects(el, node) {
      if (node.fontFamily) el.style.fontFamily = node.fontFamily;
      if (node.textAlign) el.style.textAlign = node.textAlign;
      if (node.lineHeight) el.style.lineHeight = String(node.lineHeight);
      if (node.letterSpacing) el.style.letterSpacing = node.letterSpacing + "px";
      if (node.borderWidth) el.style.border = node.borderWidth + "px solid " + (node.borderColor || "#cbd5e1");
      if (node.overflow) el.style.overflow = node.overflow;
      const sh = { sm: "0 2px 8px rgba(0,0,0,0.1)", md: "0 8px 20px rgba(0,0,0,0.16)", lg: "0 16px 36px rgba(0,0,0,0.22)" };
      if (node.boxShadow && sh[node.boxShadow]) el.style.boxShadow = sh[node.boxShadow];
    }
    function openNavDrawer(menu) {
      const drawer = document.getElementById("oak-nav-drawer");
      drawer.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;"><strong>' + escapeHtml(menu.brandLabel || "Menu") + '</strong><button type="button" id="oak-nd-close" style="min-width:44px;min-height:44px;cursor:pointer;">&times;</button></div>' +
        '<div style="display:flex;flex-direction:column;gap:6px;">' + (menu.items || []).map((it, idx) => '<a href="' + escapeHtml(it.href || "#") + '" data-nd-idx="' + idx + '" style="min-height:44px;display:flex;align-items:center;padding:8px 10px;border-radius:6px;text-decoration:none;color:inherit;font-weight:' + (it.linkTo === currentPageId ? '700' : '500') + ';background:' + (it.linkTo === currentPageId ? 'rgba(37,99,235,0.12)' : 'transparent') + ';">' + escapeHtml(it.label) + '</a>').join("") + '</div>';
      drawer.querySelector("#oak-nd-close").onclick = closeAllDrawers;
      drawer.querySelectorAll("[data-nd-idx]").forEach(a => {
        a.onclick = (e) => {
          const it = menu.items[Number(a.getAttribute("data-nd-idx"))];
          if (it && it.linkTo) { e.preventDefault(); closeAllDrawers(); renderPage(it.linkTo); }
        };
      });
      document.getElementById("oak-drawer-backdrop").classList.add("open");
      drawer.classList.add("open");
    }
    function buildNavNode(el, node, pageW) {
      const menus = DATA.navigation?.menus || [];
      const menu = menus.find(m => m.id === (node.menuId || DATA.navigation?.activeMenuId)) || menus[0] || { brandLabel: "oak Site", orientation: "horizontal", mobileMode: "dots", items: [] };
      const isVertical = menu.orientation === "vertical";
      const isMobile = pageW <= 640;
      if (menu.sticky) document.documentElement.classList.add("oak-has-sticky");
      el.style.background = node.fill || "var(--oak-bg)";
      el.style.color = node.color || "var(--oak-fg)";
      el.style.borderRadius = (node.radius ?? 8) + "px";
      el.style.border = "1px solid var(--oak-border)";
      el.style.display = "flex";
      el.style.flexDirection = isVertical ? "column" : "row";
      el.style.alignItems = isVertical ? "stretch" : "center";
      el.style.justifyContent = isVertical ? "flex-start" : "space-between";
      el.style.padding = isVertical ? "14px 12px" : "0 16px";
      el.style.gap = "12px";

      const brand = document.createElement("strong");
      brand.textContent = menu.brandLabel || "oak Site";
      brand.style.fontSize = "14px";
      el.appendChild(brand);

      const listWrap = document.createElement("div");
      listWrap.style.cssText = "display:flex;flex-direction:" + (isVertical ? "column" : "row") + ";gap:" + (isVertical ? "8px" : "14px") + ";align-items:" + (isVertical ? "flex-start" : "center") + ";flex:1;justify-content:" + (isVertical ? "flex-start" : "center") + ";";
      const items = menu.items || [];
      const shown = (isMobile && !isVertical && menu.mobileMode !== "bottom-tabs") ? items.slice(0, 2) : items;
      shown.forEach(it => {
        const wrap = document.createElement("div");
        wrap.style.position = "relative";
        const a = document.createElement("a");
        const isCurrent = it.linkTo && it.linkTo === currentPageId;
        a.className = "oak-nav-link" + (isCurrent ? " is-active" : "");
        if (isCurrent) a.setAttribute("aria-current", "page");
        a.textContent = it.label + (it.children && it.children.length ? " ▾" : "");
        a.href = it.href || "#";
        a.style.cssText = "color:inherit;text-decoration:none;font-size:" + (node.fontSize || 13) + "px;font-weight:" + (node.fontWeight || "500") + ";cursor:pointer;min-height:44px;display:inline-flex;align-items:center;";
        a.onclick = (ev) => {
          if (it.children && it.children.length) {
            ev.preventDefault();
            const sub = wrap.querySelector(".pv-sub");
            if (sub) sub.style.display = sub.style.display === "block" ? "none" : "block";
            return;
          }
          if (it.linkTo) { ev.preventDefault(); renderPage(it.linkTo); }
        };
        wrap.appendChild(a);
        if (it.children && it.children.length) {
          const sub = document.createElement("div");
          sub.className = "pv-sub";
          sub.style.cssText = "display:none;position:absolute;top:100%;left:0;background:var(--oak-bg);border:1px solid var(--oak-border);border-radius:6px;padding:4px;min-width:140px;z-index:80;box-shadow:0 8px 20px rgba(0,0,0,0.14);";
          it.children.forEach(ch => {
            const sa = document.createElement("a");
            sa.textContent = ch.label;
            sa.href = ch.href || "#";
            sa.style.cssText = "display:block;padding:6px 8px;color:inherit;text-decoration:none;font-size:12px;border-radius:4px;";
            sa.onclick = (ev) => { if (ch.linkTo) { ev.preventDefault(); renderPage(ch.linkTo); } };
            sub.appendChild(sa);
          });
          wrap.appendChild(sub);
        }
        listWrap.appendChild(wrap);
      });
      if (isMobile && !isVertical && items.length > 0 && menu.mobileMode !== "bottom-tabs") {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = menu.mobileMode === "drawer" || menu.mobileMode === "hamburger" ? "☰" : "⋯";
        btn.style.cssText = "border:1px solid #cbd5e1;background:#fff;border-radius:6px;min-width:44px;min-height:44px;cursor:pointer;font-weight:700;";
        btn.onclick = () => openNavDrawer(menu);
        listWrap.appendChild(btn);
      }
      el.appendChild(listWrap);

      if (menu.includeThemeToggle) {
        const tbtn = document.createElement("button");
        tbtn.type = "button";
        tbtn.className = "oak-theme-toggle";
        tbtn.textContent = document.documentElement.classList.contains("oak-dark") ? "☀ Light Mode" : "☾ Dark Mode";
        tbtn.style.cssText = "border:1px solid var(--oak-border);background:var(--oak-surface);color:var(--oak-fg);border-radius:999px;padding:6px 11px;font-size:11.5px;font-weight:600;cursor:pointer;min-height:36px;";
        tbtn.onclick = () => {
          const dark = document.documentElement.classList.toggle("oak-dark");
          tbtn.textContent = dark ? "☀ Light Mode" : "☾ Dark Mode";
        };
        el.appendChild(tbtn);
      }

      if (menu.cta && menu.cta.label) {
        const cta = document.createElement("button");
        cta.type = "button";
        cta.textContent = menu.cta.label;
        cta.style.cssText = "background:#2563eb;color:#fff;border:none;border-radius:6px;padding:6px 12px;font-size:12px;font-weight:600;cursor:pointer;min-height:36px;";
        cta.onclick = () => { if (menu.cta.linkTo) renderPage(menu.cta.linkTo); else showToast(menu.cta.label); };
        el.appendChild(cta);
      }
    }
    function containerHasInputs(node) {
      for (const ch of (node.children || [])) {
        const t = ch.children && ch.children.length === 1 ? ch.children[0].type : ch.type;
        if (["textbox", "email", "password", "number", "textarea", "select", "checkbox", "radio", "date", "range"].includes(t)) return true;
        if (ch.type === "group" && containerHasInputs(ch)) return true;
      }
      return false;
    }
    function buildNode(node, box, scaleX, pageW, inFlow = false, parentMode = "freeform") {
      if (!node || !box || node.visible === false) return null;
      const isFormContainer = node.type === "group" && !(node.children && node.children.length === 1 && node.children[0].type !== "group") && (containerHasInputs(node) || node.formAction);
      const semTags = ["div", "header", "nav", "main", "section", "article", "aside", "footer"];
      const tag = isFormContainer ? "form" : (node.type === "group" && semTags.includes(node.semanticTag) ? node.semanticTag : "div");
      const el = document.createElement(tag);
      const safeId = String(node.id || "n").replace(/[^a-z0-9_-]/gi, "_");
      el.classList.add("pv-node-" + safeId);
      el.setAttribute("data-oak-node-id", node.id || "");
      if (node.ariaLabel) el.setAttribute("aria-label", node.ariaLabel);
      if (node.hoverState || node.focusState) {
        const ms = node.transitionMs ?? 200;
        const ease = node.transitionEase || "ease";
        el.style.transition = "all " + ms + "ms " + ease;
        const sh = { sm: "0 2px 8px rgba(0,0,0,0.1)", md: "0 8px 20px rgba(0,0,0,0.16)", lg: "0 16px 36px rgba(0,0,0,0.22)" };
        const mkRule = (st, pseudo) => {
          if (!st) return "";
          const parts = [];
          if (st.fill) parts.push("background:" + st.fill + " !important");
          if (st.color) parts.push("color:" + st.color + " !important");
          if (st.borderColor) parts.push("border-color:" + st.borderColor + " !important");
          if (st.boxShadow && sh[st.boxShadow]) parts.push("box-shadow:" + sh[st.boxShadow] + " !important");
          const tf = [];
          if (st.scale && Number(st.scale) !== 1) tf.push("scale(" + st.scale + ")");
          if (st.translateY && Number(st.translateY) !== 0) tf.push("translateY(" + st.translateY + "px)");
          if (tf.length) parts.push("transform:" + tf.join(" ") + " !important");
          return parts.length ? (".pv-node-" + safeId + pseudo + " { " + parts.join("; ") + "; }") : "";
        };
        const cssTag = document.getElementById("pv-state-css");
        if (cssTag) cssTag.textContent += "\\n" + mkRule(node.hoverState, ":hover") + "\\n" + mkRule(node.focusState, ":focus-visible");
      }
      if (node.positionMode === "sticky") {
        el.style.position = "sticky";
        el.style.top = (node.stickyTop ?? 0) + "px";
        el.style.zIndex = Math.max(40, node.zIndex || 40);
      } else if (node.positionMode === "fixed") {
        el.style.position = "fixed";
        el.style.zIndex = Math.max(90, node.zIndex || 90);
        const anc = node.fixedAnchor || "bottom-right";
        el.style[anc.includes("top") ? "top" : "bottom"] = "16px";
        el.style[anc.includes("left") ? "left" : "right"] = "16px";
      } else if (parentMode === "masonry") {
        el.style.position = "relative";
        el.style.width = "100%";
        el.style.breakInside = "avoid";
        el.style.marginBottom = "12px";
        el.style.minHeight = Math.round(box.height) + "px";
      } else if (inFlow) {
        el.style.position = "relative";
        el.style.width = node.sizing?.widthMode === "fill" ? "100%" : (Math.round(box.width) + "px");
        el.style.minHeight = Math.round(box.height) + "px";
        if (parentMode === "grid") {
          if (node.gridColSpan > 1) el.style.gridColumn = "span " + node.gridColSpan;
          if (node.gridRowSpan > 1) el.style.gridRow = "span " + node.gridRowSpan;
        }
      } else {
        el.style.position = "absolute";
        el.style.left = Math.round(box.x) + "px";
        el.style.top = Math.round(box.y) + "px";
        el.style.width = Math.round(box.width) + "px";
        el.style.height = Math.round(box.height) + "px";
      }
      if (node.minWidth) el.style.minWidth = node.minWidth + "px";
      if (node.maxWidth) el.style.maxWidth = node.maxWidth + "px";
      if (node.minHeight) el.style.minHeight = node.minHeight + "px";
      if (node.maxHeight) el.style.maxHeight = node.maxHeight + "px";
      if (node.aspectRatio && node.aspectRatio !== "auto") el.style.aspectRatio = node.aspectRatio;
      if (node.backdropBlur && Number(node.backdropBlur) > 0) {
        el.style.backdropFilter = "blur(" + Number(node.backdropBlur) + "px)";
        el.style.webkitBackdropFilter = "blur(" + Number(node.backdropBlur) + "px)";
      }
      const nf = [];
      if (node.filterBlur && Number(node.filterBlur) > 0) nf.push("blur(" + Number(node.filterBlur) + "px)");
      if (node.filterGrayscale && Number(node.filterGrayscale) > 0) nf.push("grayscale(" + Number(node.filterGrayscale) + "%)");
      if (nf.length && node.type !== "image") el.style.filter = nf.join(" ");
      if (node.fill && node.type === "group") el.style.backgroundColor = node.fill;
      if (node.gradientEnabled && node.type === "group") el.style.backgroundImage = "linear-gradient(" + (node.gradientDir || "135deg") + ", " + (node.gradientStart || "#2563eb") + ", " + (node.gradientEnd || "#8b5cf6") + ")";
      if (node.radius && node.type === "group") el.style.borderRadius = node.radius + "px";
      if ([node.padTop, node.padRight, node.padBottom, node.padLeft].some(v => v !== undefined && v !== "")) {
        el.style.padding = (node.padTop ?? 0) + "px " + (node.padRight ?? 0) + "px " + (node.padBottom ?? 0) + "px " + (node.padLeft ?? 0) + "px";
      }
      el.style.zIndex = node.zIndex || 1;
      el.style.opacity = node.opacity ?? 1;
      if (node.rotation) el.style.transform = "rotate(" + node.rotation + "deg)";
      if (node.hoverEffect && node.hoverEffect !== "none") el.classList.add("oak-hover-" + node.hoverEffect);
      if (node.scrollReveal && node.scrollReveal !== "none") el.setAttribute("data-oak-reveal", node.scrollReveal);

      if (node.type === "group") {
        el.style.containerType = "inline-size";
        if (node.backgroundImage) {
          el.style.backgroundImage = "url('" + node.backgroundImage + "')";
          el.style.backgroundSize = node.backgroundSize || "cover";
          el.style.backgroundPosition = node.backgroundPosition || "50% 50%";
          el.style.backgroundRepeat = "no-repeat";
        }
        const visKids = (node.children || []).filter(c => c.visible !== false).sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
        const getChildEl = (c) => (c.children && c.children.length === 1 && c.children[0].type !== "group") ? c.children[0] : c;
        const isSubGroup = (c) => Boolean(c && c.type === "group" && c.children && !(c.children.length === 1 && c.children[0].type !== "group"));
        const collectGroupLeaves = (grp) => {
          const out = [];
          const walkGrp = (list) => {
            for (const c of list || []) {
              if (c.visible === false) continue;
              if (isSubGroup(c)) walkGrp(c.children);
              else out.push({ wrapper: c, el: getChildEl(c) });
            }
          };
          walkGrp(grp.children || []);
          return out;
        };

        if (node.widgetRole === "nav" && !(visKids.length === 1 && getChildEl(visKids[0]).type !== "group")) {
          const menus = DATA.navigation?.menus || [];
          const menu = menus.find(m => m.id === (node.menuId || DATA.navigation?.activeMenuId)) || menus[0] || {};
          if (menu.sticky) document.documentElement.classList.add("oak-has-sticky");
          el.style.background = node.fill || "var(--oak-bg)";
          el.style.border = (node.borderWidth || 1) + "px solid " + (node.borderColor || "var(--oak-border)");
          el.style.borderRadius = (node.radius ?? 8) + "px";
          el.style.display = "flex";
          el.style.flexDirection = menu.orientation === "vertical" ? "column" : "row";
          el.style.alignItems = menu.orientation === "vertical" ? "stretch" : "center";
          el.style.justifyContent = menu.orientation === "vertical" ? "flex-start" : "space-between";
          el.style.padding = menu.orientation === "vertical" ? "14px 12px" : "0 16px";
          el.style.gap = "12px";
          visKids.forEach(c => {
            const chEl = buildNode(c, { x: 0, y: 0, width: c.width || 100, height: c.height || 32 }, 1, pageW, true, "flex-row");
            if (chEl) {
              if (c.linkTo && c.linkTo === currentPageId) {
                chEl.classList.add("oak-nav-link", "is-active");
                chEl.setAttribute("aria-current", "page");
              }
              el.appendChild(chEl);
            }
          });
          if (menu.includeThemeToggle && !visKids.some(c => getChildEl(c).type === "themetoggle")) {
            const tbtn = document.createElement("button");
            tbtn.type = "button";
            tbtn.className = "oak-theme-toggle";
            tbtn.textContent = document.documentElement.classList.contains("oak-dark") ? "☀ Light Mode" : "☾ Dark Mode";
            tbtn.style.cssText = "border:1px solid var(--oak-border);background:var(--oak-surface);color:var(--oak-fg);border-radius:999px;padding:6px 11px;font-size:11.5px;font-weight:600;cursor:pointer;min-height:36px;";
            tbtn.onclick = () => {
              const dark = document.documentElement.classList.toggle("oak-dark");
              tbtn.textContent = dark ? "☀ Light Mode" : "☾ Dark Mode";
            };
            el.appendChild(tbtn);
          }
        } else if (node.widgetRole === "accordion" && !(visKids.length === 1 && getChildEl(visKids[0]).type !== "group")) {
          el.classList.add("oak-accordion");
          el.style.background = node.fill || "var(--oak-bg)";
          el.style.border = (node.borderWidth || 1) + "px solid " + (node.borderColor || "var(--oak-border)");
          el.style.borderRadius = (node.radius ?? 8) + "px";
          el.style.padding = "8px 12px";
          el.style.overflow = "auto";
          const subGroups = visKids.filter(isSubGroup);
          if (subGroups.length > 0) {
            subGroups.forEach(ig => {
              const det = document.createElement("details");
              det.className = "oak-acc-item";
              det.style.cssText = "border-bottom:1px solid var(--oak-border);padding:6px 0;";
              const kids = (ig.children || []).filter(c => c.visible !== false).sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
              const sumIdx = kids.findIndex(c => ["heading", "button", "text"].includes(getChildEl(c).type));
              const sumNode = sumIdx >= 0 ? kids[sumIdx] : null;
              const sumEl = sumNode ? getChildEl(sumNode) : null;
              const sum = document.createElement("summary");
              sum.style.cssText = "cursor:pointer;font-weight:600;font-size:13px;";
              sum.textContent = sumEl?.text || ig.name || "Accordion Item";
              det.appendChild(sum);
              const bodyWrap = document.createElement("div");
              bodyWrap.style.cssText = "margin-top:6px;display:flex;flex-direction:column;gap:6px;";
              kids.filter((_, ki) => ki !== sumIdx).forEach(k => {
                const kDom = buildNode(k, { x: 0, y: 0, width: Math.max(80, box.width - 28), height: k.height || 32 }, 1, pageW, true, "flex-col");
                if (kDom) bodyWrap.appendChild(kDom);
              });
              det.appendChild(bodyWrap);
              el.appendChild(det);
            });
          } else {
            for (let i = 0; i < visKids.length; i += 2) {
              const tChild = getChildEl(visKids[i]);
              const bChild = visKids[i + 1] ? getChildEl(visKids[i + 1]) : null;
              const det = document.createElement("details");
              det.className = "oak-acc-item";
              det.style.cssText = "border-bottom:1px solid var(--oak-border);padding:6px 0;";
              det.innerHTML = '<summary style="cursor:pointer;font-weight:600;font-size:13px;">' + escapeHtml(tChild.text || visKids[i].name) + '</summary><p style="margin:6px 0 0;font-size:12px;opacity:0.85;">' + escapeHtml(bChild ? (bChild.text || "") : "") + '</p>';
              el.appendChild(det);
            }
          }
        } else if (node.widgetRole === "beforeafter" && visKids.length >= 2) {
          const subGroups = visKids.filter(isSubGroup);
          let bImg = null, aImg = null, bLbl = null, aLbl = null;
          if (subGroups.length >= 2) {
            const g0 = collectGroupLeaves(subGroups[0]);
            const g1 = collectGroupLeaves(subGroups[1]);
            bImg = g0.find(x => x.el.type === "image")?.el || null;
            bLbl = g0.find(x => x.el.type === "text" || x.el.type === "heading")?.el || null;
            aImg = g1.find(x => x.el.type === "image")?.el || null;
            aLbl = g1.find(x => x.el.type === "text" || x.el.type === "heading")?.el || null;
          } else {
            bImg = getChildEl(visKids[0]);
            aImg = getChildEl(visKids[1]);
            bLbl = visKids[2] ? getChildEl(visKids[2]) : null;
            aLbl = visKids[3] ? getChildEl(visKids[3]) : null;
          }
          el.classList.add("oak-beforeafter");
          el.style.borderRadius = (node.radius ?? 8) + "px";
          el.style.overflow = "hidden";
          el.style.border = "1px solid var(--oak-border)";
          el.innerHTML = '<div style="position:relative;width:100%;height:100%;">' +
            '<div style="position:absolute;inset:0;background:url(\\'' + escapeHtml(aImg?.src || "") + '\\') center/cover no-repeat;"></div>' +
            '<div class="oak-ba-clip" style="position:absolute;inset:0 50% 0 0;background:url(\\'' + escapeHtml(bImg?.src || "") + '\\') center/cover no-repeat;border-right:2px solid #fff;"></div>' +
            '<input type="range" min="0" max="100" value="50" style="position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:ew-resize;margin:0;" />' +
            '<span style="position:absolute;left:8px;top:8px;background:rgba(0,0,0,0.65);color:#fff;font-size:11px;padding:2px 6px;border-radius:4px;pointer-events:none;">' + escapeHtml(bLbl?.text || "Before") + '</span>' +
            '<span style="position:absolute;right:8px;top:8px;background:rgba(0,0,0,0.65);color:#fff;font-size:11px;padding:2px 6px;border-radius:4px;pointer-events:none;">' + escapeHtml(aLbl?.text || "After") + '</span>' +
            '</div>';
          const rng = el.querySelector("input[type=range]");
          const clip = el.querySelector(".oak-ba-clip");
          rng.oninput = () => { clip.style.inset = "0 " + (100 - Number(rng.value)) + "% 0 0"; };
        } else if (node.widgetRole === "carousel" && visKids.length >= 1) {
          const subGroups = visKids.filter(isSubGroup);
          let slides = [];
          if (subGroups.length > 0) {
            slides = subGroups.map(sg => {
              const leaves = collectGroupLeaves(sg);
              const im = leaves.find(x => x.el.type === "image");
              const hd = leaves.find(x => x.el.type === "heading");
              const tx = leaves.find(x => x.el.type === "text");
              return {
                src: im ? (im.el.src || "") : "",
                title: hd ? (hd.el.text || "") : (sg.name || "Slide"),
                caption: tx ? (tx.el.text || "") : ""
              };
            });
          } else {
            const imgs = visKids.filter(c => getChildEl(c).type === "image");
            const titles = visKids.filter(c => getChildEl(c).type === "heading");
            const caps = visKids.filter(c => getChildEl(c).type === "text");
            slides = (imgs.length ? imgs : [visKids[0]]).map((im, idx) => ({
              src: getChildEl(im).src || "",
              title: titles[idx] ? getChildEl(titles[idx]).text : im.name,
              caption: caps[idx] ? getChildEl(caps[idx]).text : ""
            }));
          }
          let cur = 0;
          el.classList.add("oak-carousel");
          el.style.borderRadius = (node.radius ?? 10) + "px";
          el.style.overflow = "hidden";
          el.style.background = node.fill || "#18181b";
          el.style.color = "#ffffff";
          const renderSlide = () => {
            const s = slides[cur] || { src: "", title: "", caption: "" };
            el.innerHTML = '<div style="width:100%;height:100%;background:url(\\'' + escapeHtml(s.src || "") + '\\') center/cover no-repeat;position:relative;display:flex;align-items:flex-end;">' +
              '<div style="width:100%;background:linear-gradient(transparent,rgba(0,0,0,0.75));padding:12px;"><strong>' + escapeHtml(s.title || "") + '</strong><div style="font-size:11.5px;opacity:0.85;">' + escapeHtml(s.caption || "") + '</div></div>' +
              '<button type="button" class="c-prev" style="position:absolute;left:8px;top:50%;transform:translateY(-50%);background:rgba(0,0,0,0.55);color:#fff;border:none;border-radius:50%;width:32px;height:32px;cursor:pointer;">‹</button>' +
              '<button type="button" class="c-next" style="position:absolute;right:8px;top:50%;transform:translateY(-50%);background:rgba(0,0,0,0.55);color:#fff;border:none;border-radius:50%;width:32px;height:32px;cursor:pointer;">›</button>' +
              '</div>';
            el.querySelector(".c-prev").onclick = (ev) => { ev.stopPropagation(); cur = (cur - 1 + slides.length) % slides.length; renderSlide(); };
            el.querySelector(".c-next").onclick = (ev) => { ev.stopPropagation(); cur = (cur + 1) % slides.length; renderSlide(); };
          };
          renderSlide();
        } else if (node.widgetRole === "product" && visKids.length >= 2) {
          const meta = node.widgetMeta || {};
          const leaves = collectGroupLeaves(node);
          const imgCh = leaves.find(x => x.el.type === "image");
          const titleCh = leaves.find(x => x.el.type === "heading");
          const priceCh = leaves.find(x => x.el.type === "text");
          const selCh = leaves.find(x => x.el.type === "select");
          const btnCh = leaves.find(x => x.el.type === "button");
          const pTitle = (titleCh ? titleCh.el.text : meta.title) || "Product";
          const pPrice = priceCh ? parseFloat(String(priceCh.el.text || meta.price || 0).replace(/[^0-9.]/g, "")) : Number(meta.price ?? 48);
          const pCurr = meta.currency || "$";
          const variants = (selCh && Array.isArray(selCh.el.options) && selCh.el.options.length)
            ? selCh.el.options
            : (Array.isArray(meta.variants) ? meta.variants : []);
          el.classList.add("oak-product");
          el.style.background = node.fill || "var(--oak-bg)";
          el.style.border = "1px solid var(--oak-border)";
          el.style.borderRadius = (node.radius ?? 10) + "px";
          el.style.overflow = "hidden";
          el.style.display = "flex";
          el.style.flexDirection = "column";
          el.innerHTML = '<div style="flex:1;min-height:110px;background:url(\\'' + escapeHtml(imgCh ? imgCh.el.src : "") + '\\') center/cover no-repeat;"></div>' +
            '<div style="padding:10px;display:flex;flex-direction:column;gap:6px;">' +
            '<div style="display:flex;justify-content:space-between;font-weight:700;font-size:13px;"><span>' + escapeHtml(pTitle) + '</span><span>' + escapeHtml(pCurr) + (Number.isFinite(pPrice) ? pPrice : 0) + '</span></div>' +
            (variants.length ? '<select class="p-var" style="padding:4px 6px;border:1px solid var(--oak-border);border-radius:4px;font-size:11.5px;">' + variants.map(v => '<option>' + escapeHtml(v) + '</option>').join("") + '</select>' : '') +
            '<button type="button" class="p-add" style="background:#2563eb;color:#fff;border:none;padding:7px;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer;">' + escapeHtml(btnCh ? btnCh.el.text : "Add to Bag") + '</button>' +
            '</div>';
          el.querySelector(".p-add").onclick = (ev) => {
            ev.stopPropagation();
            const vSel = el.querySelector(".p-var");
            const variant = vSel ? vSel.value : "";
            const existing = bagItems.find(b => b.title === pTitle && b.variant === variant);
            if (existing) existing.qty += 1;
            else bagItems.push({ title: pTitle, price: Number.isFinite(pPrice) ? pPrice : 0, currency: pCurr, variant, checkoutUrl: meta.checkoutUrl || "", qty: 1 });
            renderBagDrawer();
            document.getElementById("oak-drawer-backdrop").classList.add("open");
            document.getElementById("oak-bag-drawer").classList.add("open");
          };
        } else if (node.widgetRole === "tabs" && visKids.length >= 1) {
          const tabGroups = visKids.filter(isSubGroup);
          const tabsData = tabGroups.length > 0
            ? tabGroups.map((tg, idx) => {
                const kids = (tg.children || []).filter(c => c.visible !== false).sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
                const hIdx = kids.findIndex(c => ["heading", "button"].includes(getChildEl(c).type));
                const lbl = hIdx >= 0 ? (getChildEl(kids[hIdx]).text || tg.name) : (tg.name || ("Tab " + (idx + 1)));
                const bodyKids = hIdx >= 0 ? kids.filter((_, k) => k !== hIdx) : kids;
                return { label: lbl, bodyKids: bodyKids.length ? bodyKids : kids };
              })
            : visKids.map((k, idx) => ({ label: k.name || ("Tab " + (idx + 1)), bodyKids: [k] }));
          el.classList.add("oak-tabs");
          el.style.background = node.fill || "var(--oak-bg)";
          el.style.border = (node.borderWidth || 1) + "px solid " + (node.borderColor || "var(--oak-border)");
          el.style.borderRadius = (node.radius ?? 8) + "px";
          el.style.display = "flex";
          el.style.flexDirection = "column";
          el.style.overflow = "hidden";
          const strip = document.createElement("div");
          strip.setAttribute("role", "tablist");
          strip.style.cssText = "display:flex;gap:4px;border-bottom:1px solid var(--oak-border);padding:8px 10px;background:var(--oak-surface);flex-wrap:wrap;";
          const panel = document.createElement("div");
          panel.setAttribute("role", "tabpanel");
          panel.style.cssText = "flex:1;padding:12px;display:flex;flex-direction:column;gap:8px;overflow:auto;";
          let activeTab = 0;
          const drawTabs = () => {
            strip.innerHTML = "";
            panel.innerHTML = "";
            tabsData.forEach((td, ti) => {
              const tb = document.createElement("button");
              tb.type = "button";
              tb.setAttribute("role", "tab");
              tb.setAttribute("aria-selected", ti === activeTab ? "true" : "false");
              tb.textContent = td.label;
              tb.style.cssText = "border:none;border-radius:6px;padding:6px 12px;font-size:12.5px;font-weight:600;cursor:pointer;background:" + (ti === activeTab ? "#2563eb" : "transparent") + ";color:" + (ti === activeTab ? "#fff" : "var(--oak-fg)") + ";";
              tb.onclick = (ev) => { ev.stopPropagation(); activeTab = ti; drawTabs(); };
              strip.appendChild(tb);
            });
            (tabsData[activeTab]?.bodyKids || []).forEach(k => {
              const kd = buildNode(k, { x: 0, y: 0, width: Math.max(80, box.width - 28), height: k.height || 36 }, 1, pageW, true, "flex-col");
              if (kd) panel.appendChild(kd);
            });
          };
          el.append(strip, panel);
          drawTabs();
        } else if ((node.widgetRole === "pricing" || node.widgetRole === "testimonials") && visKids.length >= 1) {
          el.classList.add(node.widgetRole === "pricing" ? "oak-pricing" : "oak-testimonials");
          el.style.display = "grid";
          el.style.gridTemplateColumns = "repeat(auto-fit, minmax(" + (pageW <= 640 ? "220px" : "180px") + ", 1fr))";
          el.style.gap = ((node.layout?.gap ?? 12)) + "px";
          el.style.padding = ((node.layout?.padding ?? 12)) + "px";
          if (node.fill) el.style.background = node.fill;
          if (node.radius) el.style.borderRadius = node.radius + "px";
          visKids.forEach(cardNode => {
            const cardEl = buildNode(cardNode, { x: 0, y: 0, width: cardNode.width || 220, height: cardNode.height || 180 }, 1, pageW, true, "grid");
            if (cardEl) {
              cardEl.style.width = "100%";
              el.appendChild(cardEl);
            }
          });
        } else if (node.widgetRole === "countdown") {
          el.classList.add("oak-countdown");
          el.style.background = node.fill || "#09090b";
          el.style.color = node.color || "#ffffff";
          el.style.border = (node.borderWidth || 1) + "px solid " + (node.borderColor || "#27272a");
          el.style.borderRadius = (node.radius ?? 10) + "px";
          el.style.padding = "14px";
          el.style.display = "flex";
          el.style.flexDirection = "column";
          el.style.justifyContent = "center";
          el.style.gap = "10px";
          const targetIso = node.targetDate || "2027-01-01T00:00";
          const titleLeaf = visKids.map(getChildEl).find(c => c.type === "heading");
          const unitBoxes = visKids.filter(isSubGroup);
          const labels = unitBoxes.length >= 4
            ? unitBoxes.slice(0, 4).map(ug => {
                const lvs = collectGroupLeaves(ug);
                return lvs.find(x => x.el.type === "text")?.el?.text || ug.name;
              })
            : ["Days", "Hours", "Minutes", "Seconds"];
          el.innerHTML = (titleLeaf ? '<div style="text-align:center;font-weight:700;font-size:14px;">' + escapeHtml(titleLeaf.text || "") + '</div>' : '') +
            '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;text-align:center;">' +
            labels.map((lb, idx) => '<div style="background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.14);border-radius:8px;padding:8px 4px;"><div class="cd-num" data-cd-idx="' + idx + '" style="font-size:22px;font-weight:800;font-variant-numeric:tabular-nums;">00</div><div style="font-size:10px;opacity:0.75;text-transform:uppercase;">' + escapeHtml(lb) + '</div></div>').join("") +
            '</div>';
          const nums = el.querySelectorAll(".cd-num");
          const tick = () => {
            const diff = Math.max(0, new Date(targetIso).getTime() - Date.now());
            const vals = [
              Math.floor(diff / 86400000),
              Math.floor((diff % 86400000) / 3600000),
              Math.floor((diff % 3600000) / 60000),
              Math.floor((diff % 60000) / 1000)
            ];
            nums.forEach((n, i) => { n.textContent = String(vals[i] || 0).padStart(2, "0"); });
          };
          tick();
          const timer = setInterval(() => { if (!el.isConnected) clearInterval(timer); else tick(); }, 1000);
        } else if (node.widgetRole === "alert") {
          el.classList.add("oak-alert");
          el.setAttribute("role", "alert");
          el.style.background = node.fill || "#eff6ff";
          el.style.border = (node.borderWidth || 1) + "px solid " + (node.borderColor || "#bfdbfe");
          el.style.borderRadius = (node.radius ?? 8) + "px";
          const bw = node.width || 480;
          const bh = node.height || 64;
          const sx = box.width / bw;
          const sy = box.height / bh;
          visKids.forEach(c => {
            const child = buildNode(c, { x: Math.round((c.x || 0) * sx), y: Math.round((c.y || 0) * sy), width: Math.max(12, Math.round((c.width || 120) * sx)), height: Math.max(4, Math.round((c.height || 32) * sy)) }, sx, pageW, false, "freeform");
            if (child) el.appendChild(child);
          });
        } else {
          const layout = node.layout || { mode: "freeform", padding: 12, gap: 12, alignItems: "stretch", justifyContent: "flex-start", gridCols: 2 };
          const isFlowContainer = layout.mode && layout.mode !== "freeform" && !(node.children && node.children.length === 1 && node.children[0].type !== "group");
          if (isFlowContainer) {
            if (layout.mode === "masonry") {
              el.style.columnCount = String(pageW <= 640 ? 1 : (layout.gridCols || 2));
              el.style.columnGap = (layout.gap ?? 12) + "px";
              el.style.padding = (layout.padding ?? 12) + "px";
            } else if (layout.mode === "grid") {
              el.style.display = "grid";
              el.style.gridTemplateColumns = "repeat(" + (pageW <= 640 ? 1 : (layout.gridCols || 2)) + ", minmax(0, 1fr))";
              el.style.padding = (layout.padding ?? 12) + "px";
              el.style.gap = (layout.gap ?? 12) + "px";
              el.style.alignItems = layout.alignItems || "stretch";
            } else {
              el.style.display = "flex";
              el.style.flexDirection = layout.mode === "flex-col" ? "column" : "row";
              if (layout.mode === "flex-row") el.style.flexWrap = layout.flexWrap || "wrap";
              el.style.padding = (layout.padding ?? 12) + "px";
              el.style.gap = (layout.gap ?? 12) + "px";
              el.style.alignItems = layout.alignItems || "stretch";
              el.style.justifyContent = layout.justifyContent || "flex-start";
            }
          }
          const bw = node.width || 320;
          const bh = node.height || 180;
          const sx = box.width / bw;
          const sy = box.height / bh;
          visKids.forEach(c => {
            const cx = Math.round((c.x || 0) * sx);
            const cy = Math.round((c.y || 0) * sy);
            const cw = Math.round((c.width || 120) * sx);
            const ch = Math.round((c.height || 32) * sy);
            const child = buildNode(c, { x: cx, y: cy, width: Math.max(12, cw), height: Math.max(4, ch) }, sx, pageW, isFlowContainer, layout.mode);
            if (child) el.appendChild(child);
          });
          if (isFormContainer && !node.formAction) {
            el.onsubmit = (ev) => {
              ev.preventDefault();
              if (el.checkValidity && !el.checkValidity()) { el.reportValidity(); return; }
              showToast(node.formSuccessMsg || "Thank you! Submission received.");
            };
          }
        }
      } else if (node.type === "nav") {
        buildNavNode(el, node, pageW);
      } else if (node.type === "shape" || node.type === "circle") {
        el.style.background = node.gradientEnabled
          ? ("linear-gradient(" + (node.gradientDir || "135deg") + ", " + (node.gradientStart || "#2563eb") + ", " + (node.gradientEnd || "#8b5cf6") + ")")
          : (node.fill || "#e2e8f0");
        el.style.border = node.stroke ? "1px solid " + node.stroke : "none";
        el.style.borderRadius = node.type === "circle" ? "50%" : ((node.radius || 0) + "px");
      } else if (node.type === "line") {
        el.style.height = "2px";
        el.style.background = node.fill || "#cbd5e1";
      } else if (node.type === "svg") {
        el.style.display = "flex";
        el.style.alignItems = "center";
        el.style.justifyContent = "center";
        el.style.color = node.color || "var(--oak-primary)";
        el.innerHTML = String(node.svgMarkup || "").replace(new RegExp("<script[\\\\s\\\\S]*?</scr" + "ipt>", "gi"), "").replace(new RegExp("\\\\bon\\\\w+\\\\s*=", "gi"), "data-removed=");
        const svgEl = el.querySelector("svg");
        if (svgEl) { svgEl.style.width = "100%"; svgEl.style.height = "100%"; svgEl.style.display = "block"; }
      } else if (node.type === "heading") {
        const hTag = ["h1", "h2", "h3", "h4", "h5", "h6"].includes(node.headingLevel) ? node.headingLevel : "h1";
        const hEl = document.createElement(hTag);
        const fs = Math.max(11, Math.round((node.fontSize || 28) * Math.min(1.15, Math.max(0.82, scaleX))));
        hEl.textContent = node.text || "";
        hEl.style.cssText = "margin:0;width:100%;font-size:" + fs + "px;font-weight:" + (node.fontWeight || "700") + ";color:" + (node.color || "var(--oak-fg)") + ";line-height:" + String(node.lineHeight || 1.35) + ";";
        el.appendChild(hEl);
      } else if (node.type === "navlink") {
        el.textContent = node.text || "";
        const fs = Math.max(11, Math.round((node.fontSize || 16) * Math.min(1.15, Math.max(0.82, scaleX))));
        el.style.fontSize = fs + "px";
        el.style.fontWeight = node.fontWeight || "400";
        el.style.color = node.color || "var(--oak-fg)";
        el.style.lineHeight = String(node.lineHeight || 1.35);
        el.style.textDecoration = "underline"; el.style.textUnderlineOffset = "4px";
      } else if (node.type === "text") {
        el.innerHTML = formatRich(node.text || "");
        el.style.fontSize = (node.fontSize || 16) + "px";
        el.style.fontWeight = node.fontWeight || "400";
        el.style.color = node.color || "var(--oak-fg)";
      } else if (node.type === "list") {
        const items = (node.text || "Item 1\\nItem 2\\nItem 3").split("\\n").filter(Boolean);
        el.style.fontSize = (node.fontSize || 14) + "px";
        el.style.color = node.color || "var(--oak-fg)";
        const ul = document.createElement("ul");
        ul.style.cssText = "margin:0;padding-left:20px;";
        items.forEach(it => { const li = document.createElement("li"); li.textContent = it; ul.appendChild(li); });
        el.appendChild(ul);
      } else if (node.type === "quote") {
        el.style.fontSize = (node.fontSize || 16) + "px";
        el.style.color = node.color || "#334155";
        el.style.borderLeft = "3px solid " + (node.fill || "#3b82f6");
        el.style.padding = "6px 12px";
        el.style.fontStyle = "italic";
        el.style.background = "var(--oak-surface)";
        el.innerHTML = formatRich(node.text || "");
      } else if (node.type === "code") {
        el.style.fontFamily = "ui-monospace, SFMono-Regular, Menlo, monospace";
        el.style.fontSize = (node.fontSize || 12) + "px";
        el.style.background = "#18181b";
        el.style.color = "#e4e4e7";
        el.style.padding = "8px 10px";
        el.style.borderRadius = (node.radius ?? 6) + "px";
        el.style.whiteSpace = "pre-wrap";
        el.textContent = node.text || "";
      } else if (node.type === "image") {
        el.style.backgroundImage = "url('" + (node.src || "") + "')";
        el.style.backgroundSize = node.objectFit === "contain" ? "contain" : (node.objectFit === "fill" ? "100% 100%" : "cover");
        el.style.backgroundRepeat = "no-repeat";
        el.style.backgroundPosition = node.objectPosition || "50% 50%";
        el.style.borderRadius = (node.radius || 0) + "px";
        el.style.filter = "brightness(" + (node.brightness ?? 100) + "%) contrast(" + (node.contrast ?? 100) + "%) saturate(" + (node.saturate ?? 100) + "%)";
        if (node.shadow) el.style.boxShadow = "0 12px 28px rgba(0,0,0,0.16)";
        if (node.onClickAction === "lightbox" && node.src) {
          const lbIdx = lightboxItems.push({ src: node.src, alt: node.alt, caption: node.caption }) - 1;
          el.style.cursor = "zoom-in";
          el.onclick = (e) => { e.stopPropagation(); openLightbox(lbIdx); };
        }
      } else if (node.type === "video") {
        el.innerHTML = node.src ? '<video src="' + node.src + '" controls style="width:100%;height:100%;border-radius:' + (node.radius ?? 8) + 'px;"></video>' : '<div style="width:100%;height:100%;background:#09090b;color:#e4e4e7;display:flex;align-items:center;justify-content:center;border-radius:' + (node.radius ?? 8) + 'px;font-size:12px;">Video</div>';
      } else if (node.type === "audio") {
        el.innerHTML = '<audio controls ' + (node.src ? 'src="' + node.src + '"' : '') + ' style="width:100%;"></audio>';
      } else if (node.type === "iframe") {
        el.innerHTML = node.src ? '<iframe src="' + node.src + '" style="width:100%;height:100%;border:1px solid #cbd5e1;border-radius:' + (node.radius ?? 6) + 'px;"></iframe>' : '<div style="width:100%;height:100%;border:1px dashed #94a3b8;display:flex;align-items:center;justify-content:center;color:#64748b;font-size:12px;">Embed</div>';
      } else if (["textbox", "email", "password", "number", "textarea", "date"].includes(node.type)) {
        const isMulti = node.type === "textarea" || (node.height || 40) >= 64;
        const inp = document.createElement(isMulti ? "textarea" : "input");
        if (!isMulti) inp.type = node.type === "textbox" ? "text" : node.type;
        inp.placeholder = node.placeholder || "Type here...";
        if (node.required) inp.required = true;
        if (node.disabled) inp.disabled = true;
        inp.style.cssText = "width:100%;height:100%;box-sizing:border-box;background:#fff;border:1px solid #cbd5e1;border-radius:" + (node.radius ?? 7) + "px;padding:8px 10px;font-size:12px;color:#18181b;font-family:inherit;resize:none;";
        el.appendChild(inp);
      } else if (node.type === "checkbox" || node.type === "radio") {
        const lbl = document.createElement("label");
        lbl.style.cssText = "display:flex;align-items:center;gap:6px;font-size:" + (node.fontSize || 13) + "px;color:" + (node.color || "var(--oak-fg)") + ";cursor:pointer;";
        const inp = document.createElement("input");
        inp.type = node.type;
        const sp = document.createElement("span");
        sp.textContent = node.text || "Option";
        lbl.append(inp, sp);
        el.appendChild(lbl);
      } else if (node.type === "select") {
        const sel = document.createElement("select");
        sel.style.cssText = "width:100%;height:100%;border:1px solid #cbd5e1;border-radius:" + (node.radius ?? 7) + "px;padding:0 8px;font-size:12px;background:#fff;";
        const opts = Array.isArray(node.options) && node.options.length ? node.options : [node.text || "Select option..."];
        opts.forEach(o => {
          const opt = document.createElement("option");
          opt.textContent = o;
          sel.appendChild(opt);
        });
        el.appendChild(sel);
      } else if (node.type === "range") {
        el.innerHTML = '<input type="range" style="width:100%;" />';
      } else if (node.type === "button") {
        const variant = node.buttonVariant || "solid";
        const action = node.onClickAction || "none";
        const baseFill = node.fill || "#2563eb";
        const btn = document.createElement("button");
        btn.type = (variant === "submit" || action === "submit-form") ? "submit" : "button";
        const iconSpan = variant === "icon" ? ('<span style="margin-right:6px;">' + escapeHtml(node.icon || "✦") + '</span>') : "";
        btn.innerHTML = iconSpan + escapeHtml(node.text || "Button");
        const bgCol = variant === "outline" || variant === "ghost" ? "transparent" : baseFill;
        const txtCol = variant === "outline" || variant === "ghost"
          ? (node.color && node.color !== "#ffffff" ? node.color : baseFill)
          : (node.color || "#fff");
        const brdCss = variant === "outline" ? ("2px solid " + baseFill) : "none";
        const radPx = variant === "pill" ? 999 : (node.radius ?? 8);
        btn.style.cssText = "width:100%;height:100%;border:" + brdCss + ";cursor:pointer;background:" + bgCol + ";color:" + txtCol + ";border-radius:" + radPx + "px;font-size:" + (node.fontSize || 13) + "px;font-weight:" + (node.fontWeight || 600) + ";font-family:inherit;display:flex;align-items:center;justify-content:center;";
        btn.onclick = (e) => {
          if (action === "toggle-theme") {
            e.stopPropagation();
            document.documentElement.classList.toggle("oak-dark");
            return;
          }
          if (action === "dismiss-parent") {
            e.stopPropagation();
            const host = el.closest(".oak-alert") || el.parentElement;
            if (host && host.id !== "pv-stage") host.style.display = "none";
            return;
          }
          if (action === "toggle-modal" && node.targetAcornId) {
            e.stopPropagation();
            const tgt = document.querySelector('[data-oak-node-id="' + node.targetAcornId + '"]');
            if (tgt) {
              const opened = tgt.classList.toggle("oak-target-modal-open");
              document.getElementById("oak-drawer-backdrop").classList.toggle("open", opened);
            }
            return;
          }
          if (action === "navigate" && node.linkTo) {
            e.stopPropagation();
            renderPage(node.linkTo);
            return;
          }
          if (action === "submit-form" || variant === "submit") {
            const parentForm = el.closest("form");
            if (parentForm) return;
          }
          if (!node.linkTo) {
            const parentForm = el.closest("form");
            if (parentForm || variant === "submit") return;
            e.stopPropagation();
            showToast("Action triggered!");
          }
        };
        el.appendChild(btn);
      } else if (node.type === "table") {
        const theme = node.tableTheme || "minimal";
        const tm = {
          minimal:  { bg: "#ffffff", text: "#334155", thBg: "#f8fafc", thText: "#0f172a", border: "#e2e8f0", stripe: "#ffffff", outer: "1px solid #cbd5e1" },
          striped:  { bg: "#ffffff", text: "#1e293b", thBg: "#f1f5f9", thText: "#0f172a", border: "#e2e8f0", stripe: "#f8fafc", outer: "1px solid #cbd5e1" },
          accent:   { bg: "#ffffff", text: "#1e293b", thBg: "#2563eb", thText: "#ffffff", border: "#dbeafe", stripe: "#eff6ff", outer: "1px solid #93c5fd" },
          dark:     { bg: "#18181b", text: "#e4e4e7", thBg: "#27272a", thText: "#ffffff", border: "#3f3f46", stripe: "#202024", outer: "1px solid #3f3f46" },
          bordered: { bg: "#ffffff", text: "#18181b", thBg: "#e2e8f0", thText: "#0f172a", border: "#64748b", stripe: "#ffffff", outer: "2px solid #475569" }
        }[theme] || { bg: "#ffffff", text: "#334155", thBg: "#f8fafc", thText: "#0f172a", border: "#e2e8f0", stripe: "#ffffff", outer: "1px solid #cbd5e1" };
        el.style.background = tm.bg; el.style.border = tm.outer; el.style.borderRadius = (node.radius ?? 6) + "px"; el.style.overflow = "auto";
        const cols = node.columns || ["Col 1", "Col 2", "Col 3"];
        const rows = node.rows || [["Cell", "Cell", "Cell"]];
        el.innerHTML = '<table class="oak-table oak-table--' + escapeHtml(theme) + '" style="width:100%;height:100%;border-collapse:collapse;font-size:12px;color:' + tm.text + ';"><tr>' + cols.map(h => '<th style="border:1px solid ' + tm.border + ';background:' + tm.thBg + ';color:' + tm.thText + ';padding:6px 10px;text-align:left;">' + escapeHtml(h) + '</th>').join("") + '</tr>' + rows.map((r, ri) => '<tr style="background:' + (ri % 2 === 1 ? tm.stripe : tm.bg) + ';">' + r.map(cell => '<td style="border:1px solid ' + tm.border + ';padding:6px 10px;">' + escapeHtml(cell) + '</td>').join("") + '</tr>').join("") + '</table>';
      } else if (node.type === "accordion") {
        el.style.background = node.fill || "var(--oak-bg)";
        el.style.color = node.color || "var(--oak-fg)";
        el.style.border = "1px solid var(--oak-border)";
        el.style.borderRadius = (node.radius ?? 8) + "px";
        el.style.padding = "8px 12px";
        el.style.overflow = "auto";
        (node.items || []).forEach(it => {
          const det = document.createElement("details");
          det.style.cssText = "border-bottom:1px solid var(--oak-border);padding:6px 0;";
          det.innerHTML = '<summary style="cursor:pointer;font-weight:600;font-size:13px;">' + escapeHtml(it.title) + '</summary><p style="margin:6px 0 0;font-size:12px;opacity:0.85;">' + escapeHtml(it.body) + '</p>';
          el.appendChild(det);
        });
      } else if (node.type === "beforeafter") {
        el.style.borderRadius = (node.radius ?? 8) + "px";
        el.style.overflow = "hidden";
        el.style.border = "1px solid var(--oak-border)";
        el.innerHTML = '<div style="position:relative;width:100%;height:100%;">' +
          '<div style="position:absolute;inset:0;background:url(\\'' + escapeHtml(node.afterSrc || "") + '\\') center/cover no-repeat;"></div>' +
          '<div class="oak-ba-clip" style="position:absolute;inset:0 50% 0 0;background:url(\\'' + escapeHtml(node.beforeSrc || "") + '\\') center/cover no-repeat;border-right:2px solid #fff;"></div>' +
          '<input type="range" min="0" max="100" value="50" style="position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:ew-resize;margin:0;" />' +
          '<span style="position:absolute;left:8px;top:8px;background:rgba(0,0,0,0.65);color:#fff;font-size:11px;padding:2px 6px;border-radius:4px;pointer-events:none;">' + escapeHtml(node.beforeLabel || "Before") + '</span>' +
          '<span style="position:absolute;right:8px;top:8px;background:rgba(0,0,0,0.65);color:#fff;font-size:11px;padding:2px 6px;border-radius:4px;pointer-events:none;">' + escapeHtml(node.afterLabel || "After") + '</span>' +
          '</div>';
        const rng = el.querySelector("input[type=range]");
        const clip = el.querySelector(".oak-ba-clip");
        rng.oninput = () => { clip.style.inset = "0 " + (100 - Number(rng.value)) + "% 0 0"; };
      } else if (node.type === "carousel") {
        const slides = node.slides && node.slides.length ? node.slides : [{ src: "", title: "Slide", caption: "" }];
        let cur = 0;
        el.style.borderRadius = (node.radius ?? 10) + "px";
        el.style.overflow = "hidden";
        el.style.background = node.fill || "#18181b";
        el.style.color = node.color || "#ffffff";
        const renderSlide = () => {
          const s = slides[cur];
          el.innerHTML = '<div style="width:100%;height:100%;background:url(\\'' + escapeHtml(s.src || "") + '\\') center/cover no-repeat;position:relative;display:flex;align-items:flex-end;">' +
            '<div style="width:100%;background:linear-gradient(transparent,rgba(0,0,0,0.75));padding:12px;"><strong>' + escapeHtml(s.title || "") + '</strong><div style="font-size:11.5px;opacity:0.85;">' + escapeHtml(s.caption || "") + '</div></div>' +
            '<button type="button" class="c-prev" style="position:absolute;left:8px;top:50%;transform:translateY(-50%);background:rgba(0,0,0,0.55);color:#fff;border:none;border-radius:50%;width:32px;height:32px;cursor:pointer;">‹</button>' +
            '<button type="button" class="c-next" style="position:absolute;right:8px;top:50%;transform:translateY(-50%);background:rgba(0,0,0,0.55);color:#fff;border:none;border-radius:50%;width:32px;height:32px;cursor:pointer;">›</button>' +
            '</div>';
          el.querySelector(".c-prev").onclick = (ev) => { ev.stopPropagation(); cur = (cur - 1 + slides.length) % slides.length; renderSlide(); };
          el.querySelector(".c-next").onclick = (ev) => { ev.stopPropagation(); cur = (cur + 1) % slides.length; renderSlide(); };
        };
        renderSlide();
      } else if (node.type === "themetoggle") {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = "☾ " + (node.text || "Dark Mode");
        btn.style.cssText = "width:100%;height:100%;border:none;cursor:pointer;background:" + (node.fill || "#27272a") + ";color:" + (node.color || "#f4f4f5") + ";border-radius:" + (node.radius ?? 999) + "px;font-size:" + (node.fontSize || 12) + "px;font-weight:600;";
        btn.onclick = () => {
          const dark = document.documentElement.classList.toggle("oak-dark");
          btn.textContent = dark ? "☀ Light Mode" : ("☾ " + (node.text || "Dark Mode"));
        };
        el.appendChild(btn);
      } else if (node.type === "product") {
        const variants = Array.isArray(node.variants) ? node.variants : [];
        el.style.background = node.fill || "var(--oak-bg)";
        el.style.color = node.color || "var(--oak-fg)";
        el.style.border = "1px solid var(--oak-border)";
        el.style.borderRadius = (node.radius ?? 10) + "px";
        el.style.overflow = "hidden";
        el.style.display = "flex";
        el.style.flexDirection = "column";
        el.innerHTML = '<div style="flex:1;min-height:110px;background:url(\\'' + escapeHtml(node.src || "") + '\\') center/cover no-repeat;"></div>' +
          '<div style="padding:10px;display:flex;flex-direction:column;gap:6px;">' +
          '<div style="display:flex;justify-content:space-between;font-weight:700;font-size:13px;"><span>' + escapeHtml(node.title || "Product") + '</span><span>' + escapeHtml(node.currency || "$") + Number(node.price ?? 0) + '</span></div>' +
          (variants.length ? '<select class="p-var" style="padding:4px 6px;border:1px solid var(--oak-border);border-radius:4px;font-size:11.5px;">' + variants.map(v => '<option>' + escapeHtml(v) + '</option>').join("") + '</select>' : '') +
          '<button type="button" class="p-add" style="background:#2563eb;color:#fff;border:none;padding:7px;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer;">Add to Bag</button>' +
          '</div>';
        el.querySelector(".p-add").onclick = (ev) => {
          ev.stopPropagation();
          const vSel = el.querySelector(".p-var");
          const variant = vSel ? vSel.value : "";
          const existing = bagItems.find(b => b.title === node.title && b.variant === variant);
          if (existing) existing.qty += 1;
          else bagItems.push({ title: node.title || "Product", price: Number(node.price ?? 0), currency: node.currency || "$", variant, checkoutUrl: node.checkoutUrl || "", qty: 1 });
          renderBagDrawer();
          document.getElementById("oak-drawer-backdrop").classList.add("open");
          document.getElementById("oak-bag-drawer").classList.add("open");
        };
      }
      applyBoxEffects(el, node);
      if (node.linkTo && node.onClickAction !== "lightbox") {
        el.style.cursor = "pointer";
        el.onclick = (e) => { e.stopPropagation(); renderPage(node.linkTo); };
      }
      return el;
    }
    function layoutPageAcorns(page, pageW) {
      const vpKey = activeVpKey(pageW);
      const matched = (page.children || []).find(v => v.viewKey === vpKey);
      const normalView = (page.children || []).find(v => v.viewKey === "normal") || page;
      const usedFallback = vpKey !== "normal" && (!matched || !(matched.children && matched.children.length));
      const viewAcorn = usedFallback ? normalView : (matched || normalView);
      const baseW = viewAcorn.width || 960;
      const visible = (viewAcorn.children || []).filter(c => c.visible !== false).sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
      const placed = visible.map(c => {
        const isEdge = (c.x || 0) <= 14 && (c.width || 0) >= baseW - 28;
        if (isEdge) {
          return { node: c, box: { x: 0, y: c.y || 0, width: pageW, height: c.height || 64 } };
        }
        if (pageW !== baseW) {
          const sx = pageW / baseW;
          return { node: c, box: { x: Math.round((c.x || 0) * sx), y: c.y || 0, width: Math.min(pageW - 16, Math.round((c.width || 120) * sx)), height: c.height || 32 } };
        }
        return { node: c, box: { x: c.x || 0, y: c.y || 0, width: c.width || 120, height: c.height || 32 } };
      });
      return { placed, fellBackFrom: usedFallback ? vpKey : null };
    }
    function renderPage(pageId) {
      const page = DATA.pages.find(p => p.id === pageId) || DATA.pages[0];
      if (!page) return;
      currentPageId = page.id;
      lightboxItems = [];
      const cssReset = document.getElementById("pv-state-css");
      if (cssReset) cssReset.textContent = "";
      document.documentElement.classList.remove("oak-has-sticky");
      document.title = (page.seo?.title || page.name) + " — oak Preview";
      if (page.smoothScroll !== false) document.documentElement.style.scrollBehavior = "smooth";
      else document.documentElement.style.scrollBehavior = "";
      if (page.seo?.favicon) {
        let fav = document.querySelector('link[rel="icon"]');
        if (!fav) { fav = document.createElement("link"); fav.rel = "icon"; document.head.appendChild(fav); }
        fav.href = page.seo.favicon;
      }
      const pills = document.getElementById("pv-pills");
      pills.innerHTML = "";
      DATA.pages.forEach(p => {
        const b = document.createElement("button");
        b.className = "pv-pill" + (p.id === page.id ? " active" : "");
        b.textContent = p.name;
        b.onclick = () => { renderPage(p.id); window.scrollTo({ top: 0, behavior: "smooth" }); };
        pills.appendChild(b);
      });
      const stage = document.getElementById("pv-stage");
      const bg = page.background || {};
      const typ = page.typography || {};
      stage.style.backgroundColor = bg.color || "var(--oak-bg)";
      const bgLayers = [];
      if (bg.overlayOpacity && Number(bg.overlayOpacity) > 0) {
        const oc = bg.overlayColor || "#000000";
        const r = parseInt(oc.slice(1, 3) || "0", 16);
        const g = parseInt(oc.slice(3, 5) || "0", 16);
        const b = parseInt(oc.slice(5, 7) || "0", 16);
        bgLayers.push("linear-gradient(rgba(" + r + "," + g + "," + b + "," + bg.overlayOpacity + "), rgba(" + r + "," + g + "," + b + "," + bg.overlayOpacity + "))");
      }
      if (bg.gradientEnabled) {
        bgLayers.push("linear-gradient(" + (bg.gradientDir || "135deg") + ", " + (bg.gradientStart || "#f8fafc") + ", " + (bg.gradientEnd || "#e0e7ff") + ")");
      }
      if (bg.image) bgLayers.push("url('" + bg.image + "')");
      stage.style.backgroundImage = bgLayers.join(", ") || "none";
      stage.style.backgroundSize = bg.size || "cover";
      stage.style.backgroundPosition = bg.position || "50% 50%";
      stage.style.backgroundRepeat = bg.repeat || "no-repeat";
      stage.style.maxWidth = page.maxWidth || "1440px";
      stage.style.marginInline = "auto";
      stage.style.padding = (page.padding || 0) + "px";
      stage.style.overflowX = page.overflowX || "hidden";
      stage.style.fontFamily = typ.fontFamily || "";
      stage.style.color = typ.color || "var(--oak-fg)";
      const pageW = stage.clientWidth || document.documentElement.clientWidth || window.innerWidth;
      document.getElementById("pv-url").textContent = "my-site.oak.app/" + page.name.toLowerCase().replace(/\\s+/g, "-") + " · 100% (" + pageW + "px)";
      stage.innerHTML = "";
      const layoutRes = layoutPageAcorns(page, pageW);
      const fbBanner = document.getElementById("pv-fallback");
      if (layoutRes.fellBackFrom && !dismissedFallback) {
        document.getElementById("pv-fallback-msg").textContent = "Showing Normal layout because " + layoutRes.fellBackFrom + " VIEW has no synced Acorns yet.";
        fbBanner.classList.add("show");
      } else {
        fbBanner.classList.remove("show");
      }
      let maxBottom = page.height || 540;
      layoutRes.placed.forEach(({ node, box }) => {
        maxBottom = Math.max(maxBottom, box.y + box.height + 40);
        const dom = buildNode(node, box, box.width / Math.max(1, node.width || 120), pageW, false, "freeform");
        if (dom) stage.appendChild(dom);
      });
      stage.style.height = maxBottom + "px";

      const revEls = stage.querySelectorAll("[data-oak-reveal]");
      if ("IntersectionObserver" in window && revEls.length) {
        const io = new IntersectionObserver((entries) => {
          entries.forEach(en => { if (en.isIntersecting) en.target.classList.add("is-revealed"); });
        }, { threshold: 0.1 });
        revEls.forEach(el => io.observe(el));
      } else {
        revEls.forEach(el => el.classList.add("is-revealed"));
      }
    }
    document.getElementById("pv-fallback-close").onclick = () => { dismissedFallback = true; document.getElementById("pv-fallback").classList.remove("show"); };
    document.getElementById("oak-lb-close").onclick = () => document.getElementById("oak-lightbox").classList.remove("open");
    document.getElementById("oak-lb-prev").onclick = () => openLightbox(lightboxIndex - 1);
    document.getElementById("oak-lb-next").onclick = () => openLightbox(lightboxIndex + 1);
    document.getElementById("oak-drawer-backdrop").onclick = () => {
      closeAllDrawers();
      document.querySelectorAll(".oak-target-modal-open").forEach(m => m.classList.remove("oak-target-modal-open"));
    };
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        document.getElementById("oak-lightbox").classList.remove("open");
        document.querySelectorAll(".oak-target-modal-open").forEach(m => m.classList.remove("oak-target-modal-open"));
        closeAllDrawers();
      }
    });
    window.addEventListener("resize", () => renderPage(currentPageId));
    renderPage(DATA.startId);
  ${closeScript}${customCode.body ? `\n${customCode.body}` : ""}
</body>
</html>`;
}
