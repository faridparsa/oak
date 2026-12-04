import { DEFAULT_CONTAINER_LAYOUT, VIEWPORTS } from "../core/constants.js";
import {
  ensureProjectNavigation,
  getLeafHtmlChild,
  getPageAcorns,
  getViewAcorn,
  isLeafAcorn
} from "../core/schema.js";
import { escapeHtml } from "../ui/renderElement.js";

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
    let filename = idx === 0 ? "index.html" : `${slugifyPageName(page.name)}.html`;
    if (used.has(filename)) {
      filename = `${slugifyPageName(page.name)}-${idx + 1}.html`;
    }
    used.add(filename);
    map.set(page.id, filename);
  });
  return map;
}

function sanitizeClassId(id) {
  return String(id || "node").replace(/[^a-z0-9_-]/gi, "_");
}

function resolveNavHref(item, pageHrefMap) {
  if (item.linkTo && pageHrefMap.get(item.linkTo)) return pageHrefMap.get(item.linkTo);
  return item.href || "#";
}

function renderNavNodeHtml(node, el, pageHrefMap, navigation, indent) {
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
  const modeCls = ` oak-nav--mobile-${menu.mobileMode || "dots"}`;

  const itemsHtml = (menu.items || []).map((item, idx) => {
    const href = resolveNavHref(item, pageHrefMap);
    const hasSubs = Array.isArray(item.children) && item.children.length > 0;
    if (!hasSubs) {
      return `${indent}      <li><a class="oak-nav-link" href="${escapeHtml(href)}">${escapeHtml(item.label)}</a></li>`;
    }
    const anchorName = `--oak-anchor-${navId}-${idx}`;
    const subs = item.children.map(sub => {
      const shref = resolveNavHref(sub, pageHrefMap);
      return `${indent}            <li><a class="oak-nav-sublink" href="${escapeHtml(shref)}">${escapeHtml(sub.label)}</a></li>`;
    }).join("\n");
    return `${indent}      <li class="oak-nav-dropdown">
${indent}        <details>
${indent}          <summary class="oak-nav-link oak-nav-anchor-${navId}-${idx}">${escapeHtml(item.label)} &#9662;</summary>
${indent}          <ul class="oak-nav-submenu oak-nav-sub-${navId}-${idx}">
${subs}
${indent}          </ul>
${indent}        </details>
${indent}      </li>`;
  }).join("\n");

  const ctaHtml = menu.cta?.label
    ? `\n${indent}    <a class="oak-nav-cta" href="${escapeHtml(resolveNavHref(menu.cta, pageHrefMap))}">${escapeHtml(menu.cta.label)}</a>`
    : "";

  const toggleLabel = menu.mobileMode === "hamburger" ? "&#9776;" : "&middot;&middot;&middot;";

  return `${indent}<nav class="${cls} ${orientCls}${stickyCls}${modeCls}" aria-label="${escapeHtml(menu.name || "Primary navigation")}">
${indent}  <div class="oak-nav-brand">${escapeHtml(menu.brandLabel || "oak Site")}</div>
${indent}  <button type="button" class="oak-nav-toggle oak-nav-ovf-${navId}" aria-expanded="false" aria-controls="nav-panel-${navId}">${toggleLabel}</button>
${indent}  <div class="oak-nav-panel oak-nav-panel-${navId}" id="nav-panel-${navId}">
${indent}    <ul class="oak-nav-list">
${itemsHtml}
${indent}    </ul>${ctaHtml}
${indent}  </div>
${indent}</nav>`;
}

function renderStaticNodeHtml(node, pageHrefMap, navigation, indent = "    ") {
  if (!node || node.visible === false) return "";
  const leafChild = getLeafHtmlChild(node);
  const el = leafChild || node;
  const cls = `oak-acorn acorn-${sanitizeClassId(node.id)}`;
  const linkHref = node.linkTo && pageHrefMap.get(node.linkTo)
    ? pageHrefMap.get(node.linkTo)
    : (el.href || null);

  let inner = "";
  if (node.type === "group" && !leafChild) {
    const childrenHtml = (node.children || [])
      .filter(c => c.visible !== false)
      .sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0))
      .map(c => renderStaticNodeHtml(c, pageHrefMap, navigation, indent + "  "))
      .filter(Boolean)
      .join("\n");
    const tag = (node.y || 0) <= 24 && (node.width || 0) >= 600 ? "header" : "section";
    inner = `${indent}<${tag} class="${cls} oak-container" aria-label="${escapeHtml(node.name)}">\n${childrenHtml}\n${indent}</${tag}>`;
  } else if (el.type === "nav") {
    inner = renderNavNodeHtml(node, el, pageHrefMap, navigation, indent);
  } else if (el.type === "heading") {
    inner = `${indent}<h1 class="${cls}">${escapeHtml(el.text || "Heading")}</h1>`;
  } else if (el.type === "text") {
    inner = `${indent}<p class="${cls}">${escapeHtml(el.text || "")}</p>`;
  } else if (el.type === "navlink") {
    const href = linkHref || "#";
    const tgtAttr = el.target === "_blank" ? ' target="_blank" rel="noopener noreferrer"' : "";
    inner = `${indent}<a class="${cls} oak-link" href="${escapeHtml(href)}"${tgtAttr}>${escapeHtml(el.text || "Link")}</a>`;
  } else if (el.type === "list") {
    const items = (el.text || "Item 1\nItem 2\nItem 3").split("\n").filter(Boolean);
    inner = `${indent}<ul class="${cls}">\n${items.map(it => `${indent}  <li>${escapeHtml(it)}</li>`).join("\n")}\n${indent}</ul>`;
  } else if (el.type === "quote") {
    inner = `${indent}<blockquote class="${cls}">${escapeHtml(el.text || "")}</blockquote>`;
  } else if (el.type === "code") {
    inner = `${indent}<pre class="${cls}"><code>${escapeHtml(el.text || "")}</code></pre>`;
  } else if (el.type === "shape" || el.type === "circle") {
    inner = `${indent}<div class="${cls} oak-shape" aria-hidden="true"></div>`;
  } else if (el.type === "line") {
    inner = `${indent}<hr class="${cls} oak-divider" />`;
  } else if (el.type === "image") {
    inner = `${indent}<img class="${cls} oak-img" src="${escapeHtml(el.src || "")}" alt="${escapeHtml(el.alt || el.name || "Image")}" />`;
  } else if (el.type === "video") {
    inner = el.src
      ? `${indent}<video class="${cls}" src="${escapeHtml(el.src)}" controls></video>`
      : `${indent}<div class="${cls} oak-media-placeholder">Video</div>`;
  } else if (el.type === "audio") {
    inner = `${indent}<audio class="${cls}" ${el.src ? `src="${escapeHtml(el.src)}" ` : ""}controls></audio>`;
  } else if (el.type === "iframe") {
    inner = `${indent}<iframe class="${cls}" src="${escapeHtml(el.src || "about:blank")}" title="${escapeHtml(el.name || "Embed")}"></iframe>`;
  } else if (el.type === "textarea") {
    const req = el.required ? " required" : "";
    const dis = el.disabled ? " disabled" : "";
    inner = `${indent}<textarea class="${cls} oak-input" placeholder="${escapeHtml(el.placeholder || "Write a message...")}"${req}${dis}></textarea>`;
  } else if (["textbox", "email", "password", "number", "date"].includes(el.type)) {
    const htmlType = el.type === "textbox" ? "text" : el.type;
    const req = el.required ? " required" : "";
    const dis = el.disabled ? " disabled" : "";
    inner = `${indent}<input class="${cls} oak-input" type="${htmlType}" placeholder="${escapeHtml(el.placeholder || "")}"${req}${dis} />`;
  } else if (el.type === "checkbox" || el.type === "radio") {
    const req = el.required ? " required" : "";
    const dis = el.disabled ? " disabled" : "";
    inner = `${indent}<label class="${cls} oak-check"><input type="${el.type}"${req}${dis} /> <span>${escapeHtml(el.text || "Option")}</span></label>`;
  } else if (el.type === "select") {
    const req = el.required ? " required" : "";
    const dis = el.disabled ? " disabled" : "";
    inner = `${indent}<select class="${cls} oak-input"${req}${dis}><option>${escapeHtml(el.text || "Select option...")}</option></select>`;
  } else if (el.type === "range") {
    const dis = el.disabled ? " disabled" : "";
    inner = `${indent}<input class="${cls}" type="range"${dis} />`;
  } else if (el.type === "button") {
    if (linkHref) {
      const tgtAttr = el.target === "_blank" ? ' target="_blank" rel="noopener noreferrer"' : "";
      inner = `${indent}<a class="${cls} oak-btn" href="${escapeHtml(linkHref)}"${tgtAttr}>${escapeHtml(el.text || "Button")}</a>`;
    } else {
      const dis = el.disabled ? " disabled" : "";
      inner = `${indent}<button class="${cls} oak-btn" type="button"${dis}>${escapeHtml(el.text || "Button")}</button>`;
    }
  } else if (el.type === "table") {
    const cols = el.columns || ["Col 1", "Col 2", "Col 3"];
    const rows = el.rows || [["Cell", "Cell", "Cell"]];
    inner = `${indent}<table class="${cls} oak-table">\n${indent}  <thead><tr>${cols.map(c => `<th>${escapeHtml(c)}</th>`).join("")}</tr></thead>\n${indent}  <tbody>${rows.map(r => `<tr>${r.map(cell => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody>\n${indent}</table>`;
  }

  if (linkHref && el.type !== "navlink" && el.type !== "button" && el.type !== "nav") {
    return `${indent}<a class="oak-link-wrap" href="${escapeHtml(linkHref)}">\n${inner}\n${indent}</a>`;
  }
  return inner;
}

const SHADOW_CSS = {
  sm: "0 2px 8px rgba(0, 0, 0, 0.1)",
  md: "0 8px 20px rgba(0, 0, 0, 0.16)",
  lg: "0 16px 36px rgba(0, 0, 0, 0.22)"
};

function buildNodeRuleCss(node, baseW, parentLayoutMode = "freeform", vpKey = "normal") {
  const leafChild = getLeafHtmlChild(node);
  const el = leafChild || node;
  const isContainer = node.type === "group" && !leafChild;
  const cls = `.acorn-${sanitizeClassId(node.id)}`;
  const props = [];
  const inFlow = parentLayoutMode && parentLayoutMode !== "freeform";
  const unitMode = node.unitMode || "px";
  const sizing = node.sizing || { widthMode: "fixed", heightMode: "fixed" };

  if (inFlow) {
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

  props.push(`z-index: ${node.zIndex || 1};`);
  if ((node.opacity ?? 1) < 1) props.push(`opacity: ${node.opacity};`);
  if (node.rotation) props.push(`transform: rotate(${node.rotation}deg);`);
  if (node.visible === false) props.push("display: none;");
  if (node.overflow && node.overflow !== "visible") props.push(`overflow: ${node.overflow};`);

  if (isContainer) {
    const layout = { ...DEFAULT_CONTAINER_LAYOUT, ...(node.layout || {}) };
    props.push("container-type: inline-size;");
    if (layout.mode === "flex-row" || layout.mode === "flex-col") {
      props.push("display: flex;");
      props.push(`flex-direction: ${layout.mode === "flex-col" ? "column" : "row"};`);
      if (layout.mode === "flex-row") props.push("flex-wrap: wrap;");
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
    if (node.fill) props.push(`background: ${node.fill};`);
    if (node.borderWidth && Number(node.borderWidth) > 0) {
      props.push(`border: ${node.borderWidth}px solid ${node.borderColor || "#cbd5e1"};`);
    }
    if (node.radius) props.push(`border-radius: ${pxToRem(node.radius)};`);
    if (node.boxShadow && SHADOW_CSS[node.boxShadow]) props.push(`box-shadow: ${SHADOW_CSS[node.boxShadow]};`);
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
    props.push(`background: ${el.fill || "#e2e8f0"};`);
    if (!el.borderWidth && el.stroke) props.push(`border: 1px solid ${el.stroke};`);
    props.push(`border-radius: ${el.type === "circle" ? "50%" : pxToRem(el.radius || 0)};`);
  } else if (el.type === "line") {
    props.push(`height: 2px; border: none; background: ${el.fill || "#cbd5e1"};`);
  } else if (["heading", "text", "navlink"].includes(el.type)) {
    const fs = el.fontSize || (el.type === "heading" ? 28 : 16);
    if (unitMode === "clamp") {
      const minFs = Math.max(12, Math.round(fs * 0.72));
      props.push(`font-size: clamp(${pxToRem(minFs)}, 2.5vw, ${pxToRem(fs)});`);
    } else {
      props.push(`font-size: ${pxToRem(fs)};`);
    }
    props.push(`font-weight: ${el.fontWeight || (el.type === "heading" ? "700" : "400")};`);
    props.push(`color: ${el.color || "#18181b"};`);
  } else if (el.type === "button") {
    props.push(`background: ${el.fill || "#2563eb"}; color: ${el.color || "#ffffff"}; border-radius: ${pxToRem(el.radius ?? 8)}; font-size: ${pxToRem(el.fontSize || 13)}; font-weight: ${el.fontWeight || 600}; display: flex; align-items: center; justify-content: center; text-decoration: none; border: none; cursor: pointer;`);
  } else if (el.type === "image") {
    props.push(`object-fit: ${el.objectFit || "cover"}; border-radius: ${pxToRem(el.radius || 0)};`);
    props.push(`filter: brightness(${el.brightness ?? 100}%) contrast(${el.contrast ?? 100}%) saturate(${el.saturate ?? 100}%);`);
  } else if (el.type === "quote") {
    props.push(`border-left: 3px solid ${el.fill || "#3b82f6"}; padding: 0.375rem 0.75rem; font-style: italic; background: #f8fafc; color: ${el.color || "#334155"};`);
  } else if (el.type === "code") {
    props.push(`font-family: ${el.fontFamily || "ui-monospace, SFMono-Regular, Menlo, monospace"}; font-size: ${pxToRem(el.fontSize || 12)}; background: ${el.fill || "#18181b"}; color: ${el.color || "#e4e4e7"}; padding: 0.5rem 0.625rem; border-radius: ${pxToRem(el.radius ?? 6)};`);
  } else if (el.type === "nav") {
    props.push(`background: ${el.fill || "#ffffff"}; color: ${el.color || "#18181b"}; border-radius: ${pxToRem(el.radius ?? 8)};`);
  }

  return `${cls} { ${props.join(" ")} }`;
}

function collectViewCss(page, vpKey, navigation) {
  const view = getViewAcorn(page, vpKey);
  if (!view) return [];
  const baseW = VIEWPORTS[vpKey].width;
  const rules = [];
  const walk = (list, parentW, parentLayoutMode) => {
    for (const node of list || []) {
      rules.push(buildNodeRuleCss(node, parentW, parentLayoutMode, vpKey));
      const leafChild = getLeafHtmlChild(node);
      const el = leafChild || node;
      if (el.type === "nav" && vpKey === "normal") {
        const navId = sanitizeClassId(node.id);
        const menus = navigation?.menus || [];
        const menu = menus.find(m => m.id === (el.menuId || navigation?.activeMenuId)) || menus[0];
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
  "/* Compiled by oak Studio — Modern Responsive CSS (Flex, Grid, Container Queries, Anchor Positioning, 390/960/1280/1440px) */",
  "* { box-sizing: border-box; }",
  "body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif; color: #18181b; background: #ffffff; }",
  ".oak-site-nav { display: flex; gap: 0.75rem; padding: 0.625rem 1.25rem; background: #f8fafc; border-bottom: 1px solid #e2e8f0; }",
  ".oak-site-nav a { color: #334155; text-decoration: none; font-size: 0.8125rem; font-weight: 500; }",
  ".oak-site-nav a.active { color: #2563eb; font-weight: 700; }",
  ".oak-page { position: relative; width: 100%; max-width: 90rem; margin: 0 auto; min-height: 33.75rem; container-type: inline-size; }",
  ".oak-container { position: relative; container-type: inline-size; }",
  ".oak-input { background: #fff; border: 1px solid #cbd5e1; border-radius: 0.4375rem; padding: 0.4375rem 0.625rem; font-size: 0.75rem; font-family: inherit; }",
  ".oak-table { border-collapse: collapse; background: #fff; border: 1px solid #cbd5e1; font-size: 0.75rem; }",
  ".oak-table th, .oak-table td { border: 1px solid #e2e8f0; padding: 0.375rem 0.625rem; text-align: left; }",
  ".oak-table th { background: #f8fafc; }",
  ".oak-link-wrap { display: contents; }",
  "/* Dedicated Navigation System */",
  ".oak-nav { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; padding: 0.5rem 1rem; border: 1px solid #e2e8f0; }",
  ".oak-nav--sticky { position: sticky; top: 0; z-index: 50; }",
  ".oak-nav--vertical { flex-direction: column; align-items: stretch; justify-content: flex-start; padding: 1rem 0.75rem; }",
  ".oak-nav-brand { font-weight: 700; font-size: 0.9375rem; white-space: nowrap; }",
  ".oak-nav-panel { display: flex; align-items: center; gap: 1rem; flex: 1; justify-content: space-between; }",
  ".oak-nav--vertical .oak-nav-panel { flex-direction: column; align-items: stretch; }",
  ".oak-nav-list { list-style: none; margin: 0; padding: 0; display: flex; align-items: center; gap: 1rem; flex-wrap: wrap; }",
  ".oak-nav--vertical .oak-nav-list { flex-direction: column; align-items: stretch; gap: 0.5rem; }",
  ".oak-nav-link { color: inherit; text-decoration: none; font-size: 0.8125rem; font-weight: 500; cursor: pointer; list-style: none; }",
  ".oak-nav-cta { background: #2563eb; color: #fff; padding: 0.375rem 0.75rem; border-radius: 0.375rem; text-decoration: none; font-size: 0.75rem; font-weight: 600; white-space: nowrap; text-align: center; }",
  ".oak-nav-dropdown { position: relative; }",
  ".oak-nav-submenu { position: absolute; top: anchor(bottom); left: anchor(left); margin: 0.25rem 0 0; padding: 0.375rem; min-width: 10rem; list-style: none; background: #fff; border: 1px solid #e2e8f0; border-radius: 0.5rem; box-shadow: 0 10px 24px rgba(0,0,0,0.12); z-index: 60; }",
  "@supports not (anchor-name: --oak-a) { .oak-nav-submenu { top: 100%; left: 0; } }",
  ".oak-nav-sublink { display: block; padding: 0.3125rem 0.5rem; color: #334155; text-decoration: none; font-size: 0.75rem; border-radius: 0.25rem; }",
  ".oak-nav-sublink:hover { background: #f1f5f9; }",
  ".oak-nav-toggle { display: none; border: 1px solid #cbd5e1; background: #fff; color: #18181b; border-radius: 0.375rem; padding: 0.25rem 0.5rem; cursor: pointer; font-weight: 700; }",
  "@media (max-width: 640px) {",
  "  .oak-nav--horizontal .oak-nav-toggle { display: inline-flex; align-items: center; justify-content: center; }",
  "  .oak-nav--horizontal .oak-nav-panel { display: none; position: absolute; top: anchor(bottom); right: anchor(right); background: #fff; border: 1px solid #cbd5e1; border-radius: 0.5rem; padding: 0.75rem; flex-direction: column; align-items: stretch; min-width: 12rem; box-shadow: 0 12px 28px rgba(0,0,0,0.18); z-index: 80; }",
  "  @supports not (anchor-name: --oak-a) { .oak-nav--horizontal .oak-nav-panel { top: 100%; right: 0; } }",
  "  .oak-nav--horizontal.is-open .oak-nav-panel { display: flex; }",
  "  .oak-nav--horizontal .oak-nav-list { flex-direction: column; align-items: stretch; gap: 0.5rem; }",
  "  .oak-nav--mobile-bottom-tabs .oak-nav-toggle { display: none; }",
  "  .oak-nav--mobile-bottom-tabs .oak-nav-panel { display: flex; position: fixed; left: 0; right: 0; bottom: 0; top: auto; flex-direction: row; border-radius: 0; border-top: 1px solid #cbd5e1; background: #fff; padding: 0.5rem; z-index: 90; }",
  "  .oak-nav--mobile-bottom-tabs .oak-nav-list { flex-direction: row; justify-content: space-around; width: 100%; }",
  "}"
];

/**
 * Compile an oak project into static multi-page HTML + modern responsive CSS files.
 * Returns `{ path: string, content: string }[]`.
 */
export function compileProjectToStaticFiles(project) {
  const pages = getPageAcorns(project.root);
  const navigation = ensureProjectNavigation(project);
  const pageHrefMap = buildPageFilenameMap(pages);
  const files = [];
  const cssChunks = [...BASE_STYLESHEET];

  pages.forEach(page => {
    const normView = getViewAcorn(page, "normal");
    const normHeight = Math.max(540, normView?.height || 540, ...(normView?.children || []).map(c => (c.y || 0) + (c.height || 32) + 32));
    cssChunks.push(`.page-${sanitizeClassId(page.id)} { min-height: ${pxToRem(normHeight)}; }`);
    cssChunks.push(...collectViewCss(page, "normal", navigation));

    const mediaMap = [
      { vp: "mobile", query: "@media (max-width: 640px)" },
      { vp: "wide", query: "@media (min-width: 1120px) and (max-width: 1359px)" },
      { vp: "xwide", query: "@media (min-width: 1360px)" }
    ];
    for (const { vp, query } of mediaMap) {
      const vpView = getViewAcorn(page, vp);
      if (!vpView) continue;
      const vpRules = collectViewCss(page, vp, navigation);
      if (vpRules.length > 0) {
        cssChunks.push(`${query} {\n  ${vpRules.join("\n  ")}\n}`);
      }
    }

    const hasNavAcorn = (normView?.children || []).some(c => {
      const ch = getLeafHtmlChild(c) || c;
      return ch.type === "nav" && c.visible !== false;
    });

    const navHtml = (!hasNavAcorn && pages.length > 1)
      ? `  <nav class="oak-site-nav" aria-label="Site navigation">\n${pages.map(p => {
          const href = pageHrefMap.get(p.id);
          return `    <a href="${escapeHtml(href)}"${p.id === page.id ? ' class="active"' : ""}>${escapeHtml(p.name)}</a>`;
        }).join("\n")}\n  </nav>\n`
      : "";

    const bodyNodes = (normView?.children || [])
      .filter(c => c.visible !== false)
      .sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0))
      .map(c => renderStaticNodeHtml(c, pageHrefMap, navigation, "    "))
      .filter(Boolean)
      .join("\n");

    const navScript = hasNavAcorn
      ? `\n  <script>\n    document.querySelectorAll('.oak-nav-toggle').forEach(function (btn) {\n      btn.addEventListener('click', function () {\n        var nav = btn.closest('.oak-nav');\n        if (!nav) return;\n        var open = nav.classList.toggle('is-open');\n        btn.setAttribute('aria-expanded', open ? 'true' : 'false');\n      });\n    });\n  </script>`
      : "";

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(page.name)} — ${escapeHtml((project.name || "oak Site").replace(/\.oak$/i, ""))}</title>
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
${navHtml}  <main class="oak-page page-${sanitizeClassId(page.id)}">
${bodyNodes}
  </main>${navScript}
</body>
</html>
`;

    files.push({ path: pageHrefMap.get(page.id), content: html });
  });

  files.push({ path: "styles.css", content: cssChunks.join("\n") + "\n" });
  return files;
}
