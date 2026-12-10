import { pxToRem, sanitizeClassId } from "./irBuilder.js";

function formatDecls(declMap) {
  return Object.entries(declMap || {})
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${k}: ${v};`)
    .join(" ");
}

function formatBlock(selector, declMap, indent = "  ") {
  const body = formatDecls(declMap);
  return body ? `${indent}${selector} { ${body} }` : "";
}

function mapPageTypColor(val) {
  if (!val || typeof val !== "string") return val;
  const norm = val.trim().toLowerCase();
  if (["#18181b", "#0f172a", "#09090b", "#111827", "#000000"].includes(norm)) return "var(--oak-fg)";
  if (["#334155", "#475569", "#1e293b"].includes(norm)) return "var(--oak-text)";
  return val;
}

function buildPageRule(page) {
  const maxContentBottom = (page.children || []).reduce((acc, node) => {
    const nvs = node?.viewStates?.normal;
    if (!nvs || !nvs.present || nvs.visible === false) return acc;
    return Math.max(acc, (Number(nvs.y) || 0) + (Number(nvs.height) || 0));
  }, 0);
  const normHeight = Math.max(page.viewHeights?.normal || 540, maxContentBottom + (Number(page.padding) || 0));
  const pgCls = `.page-${sanitizeClassId(page.id)}`;
  const bg = page.background || {};
  const typ = page.typography || {};
  const ovx = page.overflowX || "hidden";
  const props = {
    "min-block-size": `max(100dvh, ${pxToRem(normHeight)})`,
    "block-size": "auto",
    "padding": pxToRem(page.padding || 0),
    "overflow-x": ovx === "hidden" ? "clip" : ovx
  };
  if (page.maxWidth && page.maxWidth !== "100%" && page.maxWidth !== "none") {
    props["max-inline-size"] = page.maxWidth;
  }

  const bodyBgProps = {};
  if (bg.color && bg.color.toLowerCase() !== "#ffffff" && bg.color.toLowerCase() !== "#fff") {
    bodyBgProps["background-color"] = bg.color;
  }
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
    bgLayers.push(`url('${bg.image}')`);
  }
  if (bgLayers.length) {
    bodyBgProps["min-block-size"] = "100dvh";
    bodyBgProps["background-image"] = bgLayers.join(", ");
    bodyBgProps["background-size"] = bg.size || "cover";
    bodyBgProps["background-position"] = bg.position || "50% 50%";
    bodyBgProps["background-repeat"] = bg.repeat || "no-repeat";
    bodyBgProps["background-attachment"] = "fixed";
    props["background-image"] = bodyBgProps["background-image"];
    props["background-size"] = bg.image ? (bg.size || "cover") : "100% 100%";
    props["background-position"] = bodyBgProps["background-position"];
    props["background-repeat"] = "no-repeat";
    if (bodyBgProps["background-color"]) props["background-color"] = bodyBgProps["background-color"];
  } else if (bodyBgProps["background-color"]) {
    props["background-color"] = bodyBgProps["background-color"];
  }
  if (typ.fontFamily) props["font-family"] = typ.fontFamily;
  if (typ.fontSize && Number(typ.fontSize) !== 16) props["font-size"] = pxToRem(typ.fontSize);
  if (typ.color) props["color"] = mapPageTypColor(typ.color);

  const lines = [
    formatBlock(`body:has(> ${pgCls})`, bodyBgProps, "  "),
    formatBlock(pgCls, props, "  ")
  ];
  if (typ.headingColor) lines.push(`  ${pgCls} h1, ${pgCls} h2 { color: ${mapPageTypColor(typ.headingColor)}; }`);
  if (typ.linkColor) lines.push(`  ${pgCls} a.oak-link { color: ${typ.linkColor}; }`);
  return lines.filter(Boolean);
}

const COMPONENT_RULES = [
  "  .oak-site-nav { display: flex; gap: 0.75rem; padding: 0.625rem 1.25rem; background: var(--oak-surface); border-bottom: 1px solid var(--oak-border); }",
  "  .oak-site-nav a { color: inherit; text-decoration: none; font-size: 0.8125rem; font-weight: 500; }",
  "  .oak-site-nav a.active { color: #2563eb; font-weight: 700; }",
  "  .oak-page { position: relative; inline-size: 100%; margin-inline: auto; min-block-size: 33.75rem; container-type: inline-size; }",
  "  .oak-input { background: var(--oak-bg); border: 1px solid var(--oak-border); border-radius: 0.4375rem; padding: 0.4375rem 0.625rem; font-size: 0.75rem; font-family: inherit; color: var(--oak-fg); }",
  "  .oak-check input { accent-color: var(--oak-primary, #2563eb); }",
  "  .oak-table { border-collapse: separate; border-spacing: 0; table-layout: fixed; background: var(--oak-bg); border: 1px solid var(--oak-border); border-radius: 0.375rem; font-size: 0.6875rem; color: var(--oak-text); overflow: hidden; }",
  "  .oak-table th, .oak-table td { border-inline-end: 1px solid var(--oak-border); border-block-end: 1px solid var(--oak-border); padding: 0.25rem 0.5rem; text-align: left; }",
  "  .oak-table tr > :last-child { border-inline-end: none; }",
  "  .oak-table tbody tr:last-child td { border-block-end: none; }",
  "  .oak-table th { background: var(--oak-surface); color: var(--oak-fg); }",
  "  .oak-table--striped th { background: var(--oak-surface); }",
  "  .oak-table--striped tbody tr:nth-child(even) { background: var(--oak-surface); }",
  "  .oak-table--accent { border-color: #93c5fd; }",
  "  .oak-table--accent th { background: #2563eb; color: #ffffff; border-color: #dbeafe; }",
  "  .oak-table--accent td { border-color: #dbeafe; }",
  "  .oak-table--accent tbody tr:nth-child(even) { background: #eff6ff; }",
  "  .oak-table--dark { background: #18181b; color: #e4e4e7; border-color: #3f3f46; }",
  "  .oak-table--dark th { background: #27272a; color: #ffffff; border-color: #3f3f46; }",
  "  .oak-table--dark td { border-color: #3f3f46; }",
  "  .oak-table--dark tbody tr:nth-child(even) { background: #202024; }",
  "  .oak-table--bordered { border: 2px solid #475569; }",
  "  .oak-table--bordered th { background: #e2e8f0; color: #0f172a; border-color: #64748b; }",
  "  .oak-table--bordered td { border-color: #64748b; }",
  "  .oak-nav-theme { border: 1px solid var(--oak-border); background: var(--oak-surface); color: var(--oak-fg); border-radius: 999px; padding: 0.375rem 0.75rem; font-size: 0.75rem; font-weight: 600; cursor: pointer; min-block-size: 44px; min-inline-size: 44px; white-space: nowrap; }",
  "  .oak-link-wrap { display: contents; }",
  "  .oak-form-status { margin-block-start: 0.5rem; padding: 0.5rem 0.75rem; border-radius: 0.375rem; background: #dcfce7; color: #166534; font-size: 0.8125rem; }",
  "  .oak-hover-lift { transition: transform 0.2s ease, box-shadow 0.2s ease; }",
  "  .oak-hover-lift:hover { transform: translateY(-4px); box-shadow: 0 14px 28px rgba(0,0,0,0.14); }",
  "  .oak-hover-zoom { transition: transform 0.22s ease; }",
  "  .oak-hover-zoom:hover { transform: scale(1.03); }",
  "  .oak-hover-fade { transition: opacity 0.2s ease; }",
  "  .oak-hover-fade:hover { opacity: 0.82; }",
  "  .oak-hover-border { transition: border-color 0.2s ease; }",
  "  .oak-hover-border:hover { border-color: #3b82f6; }",
  "  .oak-lb-trigger { cursor: zoom-in; }",
  "  .oak-lightbox { position: fixed; inset: 0; background: rgba(9,9,11,0.92); z-index: 300; display: none; align-items: center; justify-content: center; flex-direction: column; gap: 0.75rem; padding: 1.5rem; color: #fff; border: none; inline-size: 100%; max-inline-size: 100%; block-size: 100%; max-block-size: 100%; margin: 0; }",
  "  .oak-lightbox.open, .oak-lightbox[open] { display: flex; }",
  "  .oak-lightbox::backdrop { background: rgba(9,9,11,0.9); }",
  "  .oak-lightbox img { max-inline-size: 90%; max-block-size: 76dvh; border-radius: 0.5rem; object-fit: contain; }",
  "  .oak-accordion { background: var(--oak-bg); border: 1px solid var(--oak-border); padding: 0.5rem 0.75rem; }",
  "  .oak-acc-item { border-bottom: 1px solid var(--oak-border); padding: 0.375rem 0; overflow: clip; }",
  "  .oak-acc-item summary { cursor: pointer; font-weight: 600; font-size: 0.8125rem; list-style: none; }",
  "  .oak-acc-item::details-content { block-size: 0; opacity: 0; transition: block-size 0.24s ease, opacity 0.2s ease, content-visibility 0.24s allow-discrete; }",
  "  .oak-acc-item[open]::details-content { block-size: auto; opacity: 1; }",
  "  .oak-btn { display: flex; align-items: center; justify-content: center; gap: 0.375rem; text-decoration: none; cursor: pointer; }",
  "  .oak-img { display: block; object-fit: cover; }",
  "  .oak-beforeafter { position: relative; overflow: clip; border: 1px solid var(--oak-border); }",
  "  .oak-ba-after, .oak-ba-before { inline-size: 100%; block-size: 100%; object-fit: cover; display: block; }",
  "  .oak-ba-before-wrap { position: absolute; inset: 0 50% 0 0; overflow: hidden; border-inline-end: 2px solid #fff; }",
  "  .oak-ba-range { position: absolute; inset: 0; inline-size: 100%; block-size: 100%; opacity: 0; cursor: ew-resize; margin: 0; }",
  "  .oak-ba-tag { position: absolute; inset-block-start: 0.5rem; background: rgba(0,0,0,0.65); color: #fff; font-size: 0.6875rem; padding: 0.125rem 0.375rem; border-radius: 0.25rem; pointer-events: none; }",
  "  .oak-ba-tag.left { inset-inline-start: 0.5rem; } .oak-ba-tag.right { inset-inline-end: 0.5rem; }",
  "  .oak-carousel { position: relative; overflow: clip; }",
  "  .oak-carousel-track { display: flex; inline-size: 100%; block-size: 100%; overflow-x: auto; overflow-y: clip; scroll-snap-type: x mandatory; scroll-behavior: smooth; scrollbar-width: none; }",
  "  .oak-carousel-track::-webkit-scrollbar { display: none; }",
  "  .oak-carousel-track::scroll-button(left), .oak-carousel-track::scroll-button(right) { background: rgba(0,0,0,0.55); color: #fff; border: none; border-radius: 50%; inline-size: 2rem; block-size: 2rem; cursor: pointer; }",
  "  .oak-carousel-track::scroll-marker-group { display: flex; gap: 0.25rem; justify-content: center; }",
  "  .oak-carousel-slide { flex: 0 0 100%; scroll-snap-align: center; margin: 0; inline-size: 100%; block-size: 100%; position: relative; overflow: clip; }",
  "  .oak-carousel-slide::scroll-marker { content: ''; inline-size: 0.5rem; block-size: 0.5rem; border-radius: 50%; background: rgba(255,255,255,0.45); }",
  "  .oak-carousel-slide::scroll-marker:target-current { background: #fff; }",
  "  .oak-carousel-slide img { inline-size: 100%; block-size: 100%; object-fit: cover; display: block; }",
  "  .oak-carousel-slide figcaption { position: absolute; inset-inline: 0; inset-block-end: 0; background: linear-gradient(transparent, rgba(0,0,0,0.75)); color: #fff; padding: 0.75rem; display: flex; flex-direction: column; }",
  "  .oak-car-prev, .oak-car-next { position: absolute; inset-block-start: 50%; transform: translateY(-50%); background: rgba(0,0,0,0.55); color: #fff; border: none; border-radius: 50%; inline-size: 2rem; block-size: 2rem; cursor: pointer; z-index: 2; }",
  "  .oak-car-prev { inset-inline-start: 0.5rem; } .oak-car-next { inset-inline-end: 0.5rem; }",
  "  .oak-car-dots { position: absolute; inset-block-end: 0.5rem; inset-inline-end: 0.75rem; display: flex; gap: 0.25rem; z-index: 2; }",
  "  .oak-car-dot { inline-size: 0.5rem; block-size: 0.5rem; border-radius: 50%; border: none; background: rgba(255,255,255,0.45); cursor: pointer; padding: 0; }",
  "  .oak-car-dot.is-active { background: #fff; }",
  "  .oak-theme-toggle { border: none; cursor: pointer; font-weight: 600; }",
  "  .oak-product { border: 1px solid var(--oak-border); display: flex; flex-direction: column; overflow: clip; }",
  "  .oak-product-img { inline-size: 100%; flex: 1 1 0%; min-block-size: 0; object-fit: cover; display: block; }",
  "  .oak-product-body { padding: 0.625rem; display: flex; flex-direction: column; gap: 0.375rem; }",
  "  .oak-product-head { display: flex; justify-content: space-between; align-items: center; font-size: 0.8125rem; font-weight: 700; }",
  "  .oak-product-head h3 { margin: 0; font-size: 0.8125rem; }",
  "  .oak-product-add { background: #2563eb; color: #fff; border: none; border-radius: 0.375rem; padding: 0.4375rem; font-weight: 600; cursor: pointer; }",
  "  .oak-bag-drawer { position: fixed; inset-block: 0; inset-inline-end: 0; inline-size: 20rem; max-inline-size: 90%; background: var(--oak-bg); color: var(--oak-fg); border-inline-start: 1px solid var(--oak-border); z-index: 250; transform: translateX(100%); transition: transform 0.22s ease; padding: 1rem; display: flex; flex-direction: column; gap: 0.75rem; }",
  "  .oak-bag-drawer.open { transform: translateX(0); }",
  "  .oak-tabs { background: var(--oak-bg); border: 1px solid var(--oak-border); border-radius: 0.5rem; display: flex; flex-direction: column; overflow: hidden; }",
  "  .oak-tab-list { display: flex; gap: 0.25rem; padding: 0.5rem 0.625rem; border-bottom: 1px solid var(--oak-border); background: var(--oak-surface); flex-wrap: wrap; }",
  "  .oak-tab-btn { border: none; background: transparent; color: var(--oak-fg); padding: 0.375rem 0.75rem; border-radius: 0.375rem; font-size: 0.8125rem; font-weight: 600; cursor: pointer; }",
  "  .oak-tab-btn.is-active { background: #2563eb; color: #ffffff; }",
  "  .oak-tab-panel { padding: 0.75rem; display: flex; flex-direction: column; gap: 0.5rem; }",
  "  .oak-tab-panel[hidden] { display: none; }",
  "  .oak-pricing, .oak-testimonials { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: 0.75rem; padding: 0.75rem; }",
  "  .oak-pricing-card, .oak-testimonial-card { background: var(--oak-bg); border: 1px solid var(--oak-border); border-radius: 0.625rem; padding: 0.875rem; display: flex; flex-direction: column; gap: 0.5rem; }",
  "  .oak-countdown { background: #09090b; color: #ffffff; border-radius: 0.625rem; padding: 0.875rem; display: flex; flex-direction: column; justify-content: center; gap: 0.625rem; }",
  "  .oak-cd-title { text-align: center; font-weight: 700; font-size: 0.875rem; }",
  "  .oak-cd-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0.5rem; text-align: center; }",
  "  .oak-cd-box { background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14); border-radius: 0.5rem; padding: 0.5rem 0.25rem; display: flex; flex-direction: column; align-items: center; }",
  "  .oak-cd-val { font-size: 1.375rem; font-weight: 800; font-variant-numeric: tabular-nums; }",
  "  .oak-cd-lbl { font-size: 0.625rem; opacity: 0.75; text-transform: uppercase; }",
  "  .oak-alert { background: var(--oak-accent-soft); border: 1px solid #bfdbfe; border-radius: 0.5rem; color: var(--oak-fg); }",
  "  :root[data-theme='dark'] .oak-alert, :root.oak-dark .oak-alert { border-color: #3b82f6; }",
  "  .oak-nav { padding: 0 0.875rem; border: 1px solid var(--oak-border); color: var(--oak-fg); }",
  "  .oak-nav--horizontal { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: clamp(0.75rem, 2vw, 1.5rem); }",
  "  .oak-nav--sticky { position: sticky; inset-block-start: 0; z-index: 50; backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); box-shadow: 0 4px 16px rgba(0,0,0,0.08); }",
  "  .oak-nav--vertical { display: flex; flex-direction: column; align-items: stretch; justify-content: flex-start; gap: 0.75rem; padding: 0.875rem 0.75rem; }",
  "  .oak-nav-start { display: flex; align-items: center; gap: 0.75rem; min-inline-size: 0; }",
  "  .oak-nav-end { display: flex; align-items: center; gap: 0.5rem; justify-self: end; }",
  "  .oak-nav--vertical .oak-nav-end { justify-self: stretch; flex-direction: column; align-items: stretch; }",
  "  .oak-nav-brand { font-weight: 700; font-size: 0.9375rem; white-space: nowrap; }",
  "  dialog.oak-nav-drawer { color: inherit; font: inherit; margin: 0; border: none; padding: 0; background: transparent; }",
  "  .oak-nav--vertical dialog.oak-nav-drawer { position: static; display: flex; flex-direction: column; align-items: stretch; gap: 0.75rem; inline-size: 100%; max-inline-size: none; overflow: visible; }",
  "  .oak-nav-drawer-head { display: none; align-items: center; justify-content: space-between; gap: 0.75rem; }",
  "  .oak-nav-list { list-style: none; margin: 0; padding: 0; display: flex; align-items: center; gap: 1rem; flex-wrap: wrap; }",
  "  .oak-nav--vertical .oak-nav-list { flex-direction: column; align-items: stretch; gap: 0.5rem; }",
  "  .oak-nav-link { color: inherit; text-decoration: none; font-size: 0.8125rem; font-weight: 500; cursor: pointer; list-style: none; min-block-size: 44px; min-inline-size: 44px; display: inline-flex; align-items: center; justify-content: center; background: transparent; border: none; padding: 0 0.375rem; font-family: inherit; }",
  "  .oak-nav-link.is-active { color: #2563eb; font-weight: 700; text-decoration: underline; text-underline-offset: 4px; }",
  "  .oak-nav-cta { background: #2563eb; color: #fff; padding: 0.375rem 0.75rem; border-radius: 0.375rem; text-decoration: none; font-size: 0.75rem; font-weight: 600; white-space: nowrap; text-align: center; min-block-size: 44px; min-inline-size: 44px; display: inline-flex; align-items: center; justify-content: center; }",
  "  .oak-nav-dropdown { position: relative; }",
  "  .oak-nav-submenu[popover] { position: fixed; inset: auto; inset-block-start: anchor(bottom); inset-inline-start: anchor(left); position-try-fallbacks: flip-block, flip-inline; margin: 0.25rem 0 0; padding: 0.375rem; min-inline-size: 10rem; list-style: none; background: var(--oak-bg); color: var(--oak-fg); border: 1px solid var(--oak-border); border-radius: 0.5rem; box-shadow: 0 10px 24px rgba(0,0,0,0.12); z-index: 60; }",
  "  @supports not (anchor-name: --oak-a) { .oak-nav-submenu[popover] { inset-block-start: 100%; inset-inline-start: 0; } }",
  "  .oak-nav-sublink { display: flex; align-items: center; padding: 0.5rem 0.625rem; color: inherit; text-decoration: none; font-size: 0.75rem; border-radius: 0.25rem; min-block-size: 44px; min-inline-size: 44px; }",
  "  .oak-nav-sublink:hover { background: var(--oak-surface); }",
  "  .oak-nav-toggle, .oak-nav-drawer-close, .oak-nav-search-btn { display: none; align-items: center; justify-content: center; border: 1px solid var(--oak-border); background: var(--oak-bg); color: var(--oak-fg); border-radius: 0.375rem; min-inline-size: 44px; min-block-size: 44px; cursor: pointer; font-weight: 700; }",
  "  .oak-nav-search { display: flex; align-items: center; }",
  "  .oak-nav-search-form { display: flex; align-items: center; inline-size: 100%; margin: 0; }",
  "  .oak-nav-search-input { border: 1px solid var(--oak-border); background: var(--oak-surface); color: var(--oak-fg); border-radius: 999px; padding: 0.375rem 0.75rem; font-size: 0.75rem; min-block-size: 36px; inline-size: 100%; font-family: inherit; }",
  "  .oak-svg { display: flex; align-items: center; justify-content: center; }",
  "  .oak-svg svg { inline-size: 100%; block-size: 100%; max-block-size: 100%; display: block; }",
  "  [data-oak-reveal] { opacity: 0; transition: opacity 0.45s ease, transform 0.45s ease; }",
  "  [data-oak-reveal='fade-up'] { transform: translateY(18px); }",
  "  [data-oak-reveal='slide-left'] { transform: translateX(22px); }",
  "  [data-oak-reveal].is-revealed { opacity: 1; transform: none; }",
  "  @keyframes oak-sd-reveal { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; } }",
  "  @supports (animation-timeline: view()) {",
  "    [data-oak-reveal] { opacity: 1; transform: none; animation: oak-sd-reveal 0.5s ease both; animation-timeline: view(); animation-range: entry 0% cover 28%; }",
  "  }"
];

/**
 * Stage 3a of the Oak Compiler:
 * Emit one human-readable CSS file organized strictly with `@layer`.
 */
export function emitStylesCss(ir) {
  const chunks = [];
  chunks.push("/* Compiled by Oak Compiler v1 — Typed OakIR, Layered Modern CSS */");
  chunks.push("@layer reset, tokens, base, components, responsive, overrides;");
  chunks.push("");

  // 1. Reset Layer
  chunks.push("@layer reset {");
  chunks.push("  *, *::before, *::after { box-sizing: border-box; }");
  chunks.push("  body, h1, h2, h3, h4, h5, h6, p, pre, figure, blockquote, ul, ol, dl, dd { margin: 0; }");
  chunks.push("  :root { interpolate-size: allow-keywords; }");
  chunks.push("  dialog.oak-dialog { border: none; padding: 0; background: transparent; color: inherit; }");
  chunks.push("  dialog.oak-dialog::backdrop { background: rgba(9, 9, 11, 0.55); backdrop-filter: blur(4px); }");
  chunks.push("}");
  chunks.push("");

  // 2. Tokens Layer
  chunks.push("@layer tokens {");
  chunks.push(formatBlock(":root", ir.tokens?.cssVars || {}, "  "));
  chunks.push("  :root[data-theme='dark'], :root.oak-dark { --oak-bg: #0f172a; --oak-fg: #f8fafc; --oak-text: #f8fafc; --oak-surface: #1e293b; --oak-border: #334155; --oak-accent-soft: #1e293b; }");
  if (ir.hasAnyStickyNav) chunks.push("  :root { scroll-padding-top: 5rem; }");
  if (ir.smoothScroll) chunks.push("  html { scroll-behavior: smooth; }");
  chunks.push("}");
  chunks.push("");

  // 3. Base Layer (Typography, Page containers, Per-node Base Geometry & Anchor names)
  chunks.push("@layer base {");
  chunks.push("  html { min-block-size: 100%; }");
  chunks.push("  body { font-family: var(--oak-font-body), -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif; color: var(--oak-text); background: var(--oak-bg); min-block-size: 100%; transition: background 0.2s, color 0.2s; }");
  chunks.push("  h1, h2, h3, h4, h5, h6 { font-family: var(--oak-font-heading), inherit; }");

  const baseGeomRules = [];
  const navAnchorRules = [];
  const navBreakpoints = new Set();
  const mobileDiffs = [];
  const wideDiffs = [];
  const xwideDiffs = [];

  const isNodeEmitted = (node) => Boolean(
    node.isModalTarget || ["mobile", "normal", "wide", "xwide"].some(
      vk => node.viewStates?.[vk]?.present && node.viewStates[vk].visible !== false
    )
  );

  const collectNodeRules = (list, forceEmit = false) => {
    for (const node of list || []) {
      const active = forceEmit || isNodeEmitted(node);
      if (!active) continue;
      const sel = `.${node.instanceClass || `acorn-${node.instanceId}`}`;
      const baseLine = formatBlock(sel, node.instanceOverrides?.base || {}, "  ");
      if (baseLine) baseGeomRules.push(baseLine);

      const views = node.instanceOverrides?.views || {};
      if (views.mobile && Object.keys(views.mobile).length) {
        mobileDiffs.push(formatBlock(sel, views.mobile, "    "));
      }
      if (views.wide && Object.keys(views.wide).length) {
        wideDiffs.push(formatBlock(sel, views.wide, "    "));
      }
      if (views.xwide && Object.keys(views.xwide).length) {
        xwideDiffs.push(formatBlock(sel, views.xwide, "    "));
      }

      if (node.type === "nav" || node.widgetRole === "nav") {
        const navId = node.instanceId;
        const menus = ir.navigation?.menus || [];
        const menuId = node.menuId || node.attrs?.menuId || ir.navigation?.activeMenuId;
        const menu = menus.find(m => m.id === menuId) || menus[0];
        const collapseAt = [640, 768, 960, 1024].includes(Number(menu?.collapseAt)) ? Number(menu.collapseAt) : 768;
        navBreakpoints.add(collapseAt);
        (menu?.items || []).forEach((item, idx) => {
          if (Array.isArray(item.children) && item.children.length > 0) {
            navAnchorRules.push(`  .oak-nav-anchor-${navId}-${idx} { anchor-name: --oak-anchor-${navId}-${idx}; }`);
            navAnchorRules.push(`  .oak-nav-sub-${navId}-${idx} { position-anchor: --oak-anchor-${navId}-${idx}; }`);
          }
        });
      }

      if (node.children) {
        const role = node.widgetRole || "";
        // Semantic composite widgets replace their internal child nodes with dedicated HTML markup
        if (["beforeafter", "carousel", "product", "countdown"].includes(role)) {
          continue;
        } else if (role === "nav") {
          const visKids = node.children.filter(isNodeEmitted);
          const brandChild = visKids.find(c => c.widgetPart === "nav-brand");
          const linkChildren = visKids.filter(c => c.type === "navlink");
          const themeChild = visKids.find(c => c.type === "themetoggle");
          const ctaChild = visKids.find(c => c.widgetPart === "nav-cta");
          const otherKids = visKids.filter(c => c !== brandChild && !linkChildren.includes(c) && c !== themeChild && c !== ctaChild);
          collectNodeRules(otherKids, Boolean(node.isModalTarget) || forceEmit);
        } else if (role === "accordion") {
          const visKids = node.children.filter(isNodeEmitted);
          const subGroups = visKids.filter(c => c.kind === "container");
          for (const ig of subGroups) {
            const kids = (ig.children || []).filter(isNodeEmitted)
              .sort((a, b) => (a.viewStates?.normal?.zIndex || 0) - (b.viewStates?.normal?.zIndex || 0));
            const sumIdx = kids.findIndex(c => ["heading", "button", "text"].includes(c.type));
            collectNodeRules(kids.filter((_, ki) => ki !== sumIdx), Boolean(node.isModalTarget) || forceEmit);
          }
        } else if (role === "tabs") {
          const visKids = node.children.filter(isNodeEmitted);
          const subGroups = visKids.filter(c => c.kind === "container");
          if (subGroups.length > 0) {
            for (const tg of subGroups) {
              const kids = (tg.children || []).filter(isNodeEmitted)
                .sort((a, b) => (a.viewStates?.normal?.zIndex || 0) - (b.viewStates?.normal?.zIndex || 0));
              const hIdx = kids.findIndex(c => ["heading", "button"].includes(c.type));
              const bodyKids = hIdx >= 0 ? kids.filter((_, ki) => ki !== hIdx) : kids;
              collectNodeRules(bodyKids.length ? bodyKids : kids, Boolean(node.isModalTarget) || forceEmit);
            }
          } else {
            collectNodeRules(visKids, Boolean(node.isModalTarget) || forceEmit);
          }
        } else {
          collectNodeRules(node.children, Boolean(node.isModalTarget) || forceEmit);
        }
      }
    }
  };

  for (const page of ir.pages || []) {
    chunks.push(...buildPageRule(page));
    collectNodeRules(page.children);
  }
  chunks.push(...COMPONENT_RULES);
  chunks.push(...baseGeomRules);
  chunks.push(...navAnchorRules);
  chunks.push("}");
  chunks.push("");

  // 4. Components Layer (Deduplicated appearance classes from OakIR — no structural display overrides)
  chunks.push("@layer components {");
  for (const cls of ir.styles?.classes || []) {
    const line = formatBlock(`.${cls.className}`, cls.decls, "  ");
    if (line) chunks.push(line);
  }
  chunks.push("}");
  chunks.push("");

  // 5. Responsive Layer (Per-nav Hybrid Grid/Drawer breakpoints + Sparse VIEW diffs)
  chunks.push("@layer responsive {");
  for (const bp of [...navBreakpoints].sort((a, b) => a - b)) {
    const scope = `.oak-nav--horizontal.oak-nav-bp-${bp}`;
    chunks.push(`  @media (min-width: ${bp + 1}px) {`);
    chunks.push(`    ${scope} { overflow: visible; }`);
    chunks.push(`    ${scope} dialog.oak-nav-drawer { position: static; inset: auto; display: flex; align-items: center; justify-content: center; gap: 1rem; border: none; background: transparent; padding: 0; margin: 0; inline-size: auto; max-inline-size: none; block-size: auto; max-block-size: none; overflow: visible; transition: none; }`);
    chunks.push(`    ${scope} .oak-nav-drawer-head, ${scope} .oak-nav-toggle, ${scope} .oak-nav-search-btn { display: none; }`);
    chunks.push("  }");
    chunks.push(`  @media (max-width: ${bp}px) {`);
    chunks.push(`    ${scope} .oak-nav-toggle, ${scope} .oak-nav-search-btn { display: inline-flex; }`);
    chunks.push(`    ${scope} .oak-nav-cta--drawer-only { display: none; }`);
    chunks.push(`    ${scope} .oak-nav-search { display: none; }`);
    chunks.push(`    ${scope} dialog.oak-nav-drawer:not([open]):not(.is-open) { display: none; }`);
    chunks.push(`    ${scope}.is-search-open dialog.oak-nav-drawer:not([open]):not(.is-open) { display: block; position: absolute; inset-block-start: 100%; inset-inline: 0; inline-size: 100%; padding: 0.5rem 0.75rem; background: var(--oak-bg); border: none; border-block-end: 1px solid var(--oak-border); margin: 0; z-index: 60; }`);
    chunks.push(`    ${scope}.is-search-open dialog.oak-nav-drawer:not([open]):not(.is-open) > :not(.oak-nav-search) { display: none; }`);
    chunks.push(`    ${scope}.is-search-open dialog.oak-nav-drawer:not([open]):not(.is-open) .oak-nav-search { display: flex; inline-size: 100%; }`);
    chunks.push(`    ${scope} dialog.oak-nav-drawer[open], ${scope} dialog.oak-nav-drawer.is-open { position: fixed; inset-block: 0; inset-inline-end: 0; inset-inline-start: auto; inline-size: min(20rem, 86vw); max-inline-size: 86vw; block-size: 100dvh; max-block-size: 100dvh; margin: 0; display: flex; flex-direction: column; align-items: stretch; gap: 0.75rem; padding: 1.25rem; background: var(--oak-bg); color: var(--oak-fg); border: none; border-inline-start: 1px solid var(--oak-border); transform: translateX(0); transition: transform 0.24s ease, overlay 0.24s allow-discrete, display 0.24s allow-discrete; z-index: 220; }`);
    chunks.push(`    @starting-style { ${scope} dialog.oak-nav-drawer[open] { transform: translateX(100%); } }`);
    chunks.push(`    ${scope} dialog.oak-nav-drawer::backdrop { background: rgba(9, 9, 11, 0.55); backdrop-filter: blur(4px); }`);
    chunks.push(`    ${scope} dialog.oak-nav-drawer[open] .oak-nav-drawer-head, ${scope} dialog.oak-nav-drawer.is-open .oak-nav-drawer-head { display: flex; }`);
    chunks.push(`    ${scope} dialog.oak-nav-drawer[open] .oak-nav-drawer-close, ${scope} dialog.oak-nav-drawer.is-open .oak-nav-drawer-close { display: inline-flex; }`);
    chunks.push(`    ${scope} dialog.oak-nav-drawer[open] .oak-nav-list, ${scope} dialog.oak-nav-drawer.is-open .oak-nav-list { flex-direction: column; align-items: stretch; gap: 0.35rem; }`);
    chunks.push(`    ${scope} dialog.oak-nav-drawer[open] .oak-nav-search, ${scope} dialog.oak-nav-drawer.is-open .oak-nav-search { display: flex; inline-size: 100%; }`);
    chunks.push(`    ${scope}.oak-nav--mobile-bottom-tabs .oak-nav-toggle { display: none; }`);
    chunks.push(`    ${scope}.oak-nav--mobile-bottom-tabs dialog.oak-nav-drawer { position: fixed; inset-inline: 0; inset-block-end: 0; inset-block-start: auto; inline-size: 100%; max-inline-size: 100%; block-size: auto; max-block-size: none; display: flex; flex-direction: row; border: none; border-block-start: 1px solid var(--oak-border); border-radius: 0; background: var(--oak-bg); padding: 0.375rem; margin: 0; z-index: 90; }`);
    chunks.push(`    ${scope}.oak-nav--mobile-bottom-tabs .oak-nav-list { flex-direction: row; justify-content: space-around; inline-size: 100%; }`);
    chunks.push("  }");
  }
  chunks.push("  @media (max-width: 640px) {");
  chunks.push(...mobileDiffs.filter(Boolean));
  chunks.push("  }");
  chunks.push("  @media (min-width: 1120px) and (max-width: 1359px) {");
  if (wideDiffs.length > 0) {
    chunks.push(...wideDiffs.filter(Boolean));
  }
  chunks.push("  }");
  chunks.push("  @media (min-width: 1360px) {");
  if (xwideDiffs.length > 0) {
    chunks.push(...xwideDiffs.filter(Boolean));
  }
  chunks.push("  }");
  chunks.push("}");
  chunks.push("");

  // 6. Overrides Layer (Interactive states, target modals, reduced-motion accessibility)
  chunks.push("@layer overrides {");
  for (const cls of ir.styles?.classes || []) {
    if (cls.hoverDecls) chunks.push(formatBlock(`.${cls.className}:hover`, cls.hoverDecls, "  "));
    if (cls.focusDecls) chunks.push(formatBlock(`.${cls.className}:focus-visible`, cls.focusDecls, "  "));
  }
  chunks.push("  .oak-target-backdrop { position: fixed; inset: 0; background: rgba(9,9,11,0.55); backdrop-filter: blur(3px); z-index: 9990; display: none; }");
  chunks.push("  .oak-target-backdrop.open { display: block; }");
  chunks.push("  [data-oak-acorn-id]:not(dialog):not(.oak-target-modal-open) { display: none !important; }");
  chunks.push("  dialog.oak-dialog[open] { display: flex !important; flex-direction: column; margin: auto; max-inline-size: 92%; max-block-size: 88dvh; overflow: auto; box-shadow: 0 24px 60px rgba(0,0,0,0.35); }");
  chunks.push("  .oak-target-modal-open { display: flex !important; flex-direction: column; position: fixed !important; inset-block-start: 50% !important; inset-inline-start: 50% !important; transform: translate(-50%, -50%) !important; z-index: 9995 !important; max-inline-size: 92% !important; max-block-size: 88dvh !important; overflow: auto !important; box-shadow: 0 24px 60px rgba(0,0,0,0.35) !important; background: var(--oak-bg); color: var(--oak-fg); }");
  chunks.push("  :root[data-theme='dark'] .oak-alert, :root.oak-dark .oak-alert { background: #1e293b; border-color: #3b82f6; color: #e0f2fe; }");
  chunks.push("  :root[data-theme='dark'] .oak-alert h1, :root[data-theme='dark'] .oak-alert h2, :root[data-theme='dark'] .oak-alert h3, :root[data-theme='dark'] .oak-alert h4, :root[data-theme='dark'] .oak-alert h5, :root[data-theme='dark'] .oak-alert h6, :root[data-theme='dark'] .oak-alert p, :root[data-theme='dark'] .oak-alert span, :root[data-theme='dark'] .oak-alert li, :root[data-theme='dark'] .oak-alert a:not(.oak-btn), :root.oak-dark .oak-alert h1, :root.oak-dark .oak-alert h2, :root.oak-dark .oak-alert h3, :root.oak-dark .oak-alert h4, :root.oak-dark .oak-alert h5, :root.oak-dark .oak-alert h6, :root.oak-dark .oak-alert p, :root.oak-dark .oak-alert span, :root.oak-dark .oak-alert li, :root.oak-dark .oak-alert a:not(.oak-btn) { color: #e0f2fe; }");
  chunks.push("  :root[data-theme='dark'] .oak-alert .oak-btn--ghost, :root[data-theme='dark'] .oak-alert .oak-btn--outline, :root.oak-dark .oak-alert .oak-btn--ghost, :root.oak-dark .oak-alert .oak-btn--outline { color: #93c5fd; border-color: #60a5fa; }");
  chunks.push("  @media (prefers-reduced-motion: reduce) {");
  chunks.push("    *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }");
  chunks.push("    [data-oak-reveal] { opacity: 1 !important; transform: none !important; transition: none !important; animation: none !important; }");
  chunks.push("  }");
  chunks.push("}");

  return chunks.join("\n") + "\n";
}
