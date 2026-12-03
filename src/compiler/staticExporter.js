import { VIEWPORTS, VP_ORDER } from "../core/constants.js";
import { getLeafHtmlChild, getPageAcorns, getViewAcorn, isLeafAcorn } from "../core/schema.js";
import { escapeHtml } from "../ui/renderElement.js";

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

function renderStaticNodeHtml(node, pageHrefMap, indent = "      ") {
  if (!node || node.visible === false) return "";
  const leafChild = getLeafHtmlChild(node);
  const el = leafChild || node;
  const cls = `oak-acorn acorn-${sanitizeClassId(node.id)}`;
  const linkHref = node.linkTo && pageHrefMap.get(node.linkTo) ? pageHrefMap.get(node.linkTo) : null;

  let inner = "";
  if (node.type === "group" && !leafChild) {
    const childrenHtml = (node.children || [])
      .filter(c => c.visible !== false)
      .sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0))
      .map(c => renderStaticNodeHtml(c, pageHrefMap, indent + "  "))
      .filter(Boolean)
      .join("\n");
    const tag = (node.y || 0) <= 24 && (node.width || 0) >= 600 ? "header" : "section";
    inner = `${indent}<${tag} class="${cls} oak-container" aria-label="${escapeHtml(node.name)}">\n${childrenHtml}\n${indent}</${tag}>`;
  } else if (el.type === "heading") {
    inner = `${indent}<h1 class="${cls}">${escapeHtml(el.text || "Heading")}</h1>`;
  } else if (el.type === "text") {
    inner = `${indent}<p class="${cls}">${escapeHtml(el.text || "")}</p>`;
  } else if (el.type === "navlink") {
    const href = linkHref || "#";
    inner = `${indent}<a class="${cls} oak-link" href="${escapeHtml(href)}">${escapeHtml(el.text || "Link")}</a>`;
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
    inner = `${indent}<img class="${cls} oak-img" src="${escapeHtml(el.src || "")}" alt="${escapeHtml(el.name || "Image")}" />`;
  } else if (el.type === "video") {
    inner = el.src
      ? `${indent}<video class="${cls}" src="${escapeHtml(el.src)}" controls></video>`
      : `${indent}<div class="${cls} oak-media-placeholder">Video</div>`;
  } else if (el.type === "audio") {
    inner = `${indent}<audio class="${cls}" ${el.src ? `src="${escapeHtml(el.src)}" ` : ""}controls></audio>`;
  } else if (el.type === "iframe") {
    inner = `${indent}<iframe class="${cls}" src="${escapeHtml(el.src || "about:blank")}" title="${escapeHtml(el.name || "Embed")}"></iframe>`;
  } else if (el.type === "textarea") {
    inner = `${indent}<textarea class="${cls} oak-input" placeholder="${escapeHtml(el.placeholder || "Write a message...")}"></textarea>`;
  } else if (["textbox", "email", "password", "number", "date"].includes(el.type)) {
    const htmlType = el.type === "textbox" ? "text" : el.type;
    inner = `${indent}<input class="${cls} oak-input" type="${htmlType}" placeholder="${escapeHtml(el.placeholder || "")}" />`;
  } else if (el.type === "checkbox" || el.type === "radio") {
    inner = `${indent}<label class="${cls} oak-check"><input type="${el.type}" /> <span>${escapeHtml(el.text || "Option")}</span></label>`;
  } else if (el.type === "select") {
    inner = `${indent}<select class="${cls} oak-input"><option>${escapeHtml(el.text || "Select option...")}</option></select>`;
  } else if (el.type === "range") {
    inner = `${indent}<input class="${cls}" type="range" />`;
  } else if (el.type === "button") {
    if (linkHref) {
      inner = `${indent}<a class="${cls} oak-btn" href="${escapeHtml(linkHref)}">${escapeHtml(el.text || "Button")}</a>`;
    } else {
      inner = `${indent}<button class="${cls} oak-btn" type="button">${escapeHtml(el.text || "Button")}</button>`;
    }
  } else if (el.type === "table") {
    const cols = el.columns || ["Col 1", "Col 2", "Col 3"];
    const rows = el.rows || [["Cell", "Cell", "Cell"]];
    inner = `${indent}<table class="${cls} oak-table">\n${indent}  <thead><tr>${cols.map(c => `<th>${escapeHtml(c)}</th>`).join("")}</tr></thead>\n${indent}  <tbody>${rows.map(r => `<tr>${r.map(cell => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody>\n${indent}</table>`;
  }

  if (linkHref && el.type !== "navlink" && el.type !== "button") {
    return `${indent}<a class="oak-link-wrap" href="${escapeHtml(linkHref)}">\n${inner}\n${indent}</a>`;
  }
  return inner;
}

function buildNodeRuleCss(node, baseW) {
  const leafChild = getLeafHtmlChild(node);
  const el = leafChild || node;
  const cls = `.acorn-${sanitizeClassId(node.id)}`;
  const props = [
    "position: absolute;",
    `left: ${((node.x || 0) / baseW * 100).toFixed(2)}%;`,
    `top: ${node.y || 0}px;`,
    `width: ${((node.width || 120) / baseW * 100).toFixed(2)}%;`,
    `height: ${node.height || 32}px;`,
    `z-index: ${node.zIndex || 1};`
  ];
  if ((node.opacity ?? 1) < 1) props.push(`opacity: ${node.opacity};`);
  if (node.rotation) props.push(`transform: rotate(${node.rotation}deg);`);
  if (node.visible === false) props.push("display: none;");

  if (el.type === "shape" || el.type === "circle") {
    props.push(`background: ${el.fill || "#e2e8f0"};`);
    if (el.stroke) props.push(`border: 1px solid ${el.stroke};`);
    props.push(`border-radius: ${el.type === "circle" ? "50%" : `${el.radius || 0}px`};`);
  } else if (el.type === "line") {
    props.push(`height: 2px; border: none; background: ${el.fill || "#cbd5e1"};`);
  } else if (["heading", "text", "navlink"].includes(el.type)) {
    props.push(`font-size: ${el.fontSize || (el.type === "heading" ? 28 : 16)}px;`);
    props.push(`font-weight: ${el.fontWeight || (el.type === "heading" ? "700" : "400")};`);
    props.push(`color: ${el.color || "#18181b"};`);
  } else if (el.type === "button") {
    props.push(`background: ${el.fill || "#2563eb"}; color: ${el.color || "#ffffff"}; border-radius: ${el.radius ?? 8}px; font-size: ${el.fontSize || 13}px; font-weight: 600; display: flex; align-items: center; justify-content: center; text-decoration: none; border: none; cursor: pointer;`);
  } else if (el.type === "image") {
    props.push(`object-fit: cover; border-radius: ${el.radius || 0}px;`);
    props.push(`filter: brightness(${el.brightness ?? 100}%) contrast(${el.contrast ?? 100}%) saturate(${el.saturate ?? 100}%);`);
  } else if (el.type === "quote") {
    props.push(`border-left: 3px solid ${el.fill || "#3b82f6"}; padding: 6px 12px; font-style: italic; background: #f8fafc; color: ${el.color || "#334155"};`);
  } else if (el.type === "code") {
    props.push(`font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: ${el.fontSize || 12}px; background: #18181b; color: #e4e4e7; padding: 8px 10px; border-radius: ${el.radius ?? 6}px;`);
  }

  return `${cls} { ${props.join(" ")} }`;
}

function collectViewCss(page, vpKey) {
  const view = getViewAcorn(page, vpKey);
  if (!view) return [];
  const baseW = VIEWPORTS[vpKey].width;
  const rules = [];
  const walk = (list, parentW) => {
    for (const node of list || []) {
      rules.push(buildNodeRuleCss(node, parentW));
      if (node.type === "group" && !isLeafAcorn(node) && Array.isArray(node.children)) {
        walk(node.children, node.width || parentW);
      }
    }
  };
  walk(view.children, baseW);
  return rules;
}

/**
 * Compile an oak project into static multi-page HTML + responsive CSS files.
 * Returns `{ path: string, content: string }[]`.
 */
export function compileProjectToStaticFiles(project) {
  const pages = getPageAcorns(project.root);
  const pageHrefMap = buildPageFilenameMap(pages);
  const files = [];

  const cssChunks = [
    "/* Compiled by oak Studio — Responsive 4-VIEW Stylesheet (390px / 960px / 1280px / 1440px) */",
    "* { box-sizing: border-box; }",
    "body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif; color: #18181b; background: #ffffff; }",
    ".oak-site-nav { display: flex; gap: 12px; padding: 10px 20px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; }",
    ".oak-site-nav a { color: #334155; text-decoration: none; font-size: 13px; font-weight: 500; }",
    ".oak-site-nav a.active { color: #2563eb; font-weight: 700; }",
    ".oak-page { position: relative; width: 100%; max-width: 1440px; margin: 0 auto; min-height: 540px; }",
    ".oak-container { position: relative; }",
    ".oak-input { background: #fff; border: 1px solid #cbd5e1; border-radius: 7px; padding: 7px 10px; font-size: 12px; font-family: inherit; }",
    ".oak-table { border-collapse: collapse; background: #fff; border: 1px solid #cbd5e1; font-size: 12px; }",
    ".oak-table th, .oak-table td { border: 1px solid #e2e8f0; padding: 6px 10px; text-align: left; }",
    ".oak-table th { background: #f8fafc; }",
    ".oak-link-wrap { display: contents; }"
  ];

  pages.forEach(page => {
    const normView = getViewAcorn(page, "normal");
    const normHeight = Math.max(540, normView?.height || 540, ...(normView?.children || []).map(c => (c.y || 0) + (c.height || 32) + 32));
    cssChunks.push(`.page-${sanitizeClassId(page.id)} { min-height: ${normHeight}px; }`);
    cssChunks.push(...collectViewCss(page, "normal"));

    const mediaMap = [
      { vp: "mobile", query: "@media (max-width: 640px)" },
      { vp: "wide", query: "@media (min-width: 1120px) and (max-width: 1359px)" },
      { vp: "xwide", query: "@media (min-width: 1360px)" }
    ];
    for (const { vp, query } of mediaMap) {
      const vpView = getViewAcorn(page, vp);
      if (!vpView) continue;
      const vpRules = collectViewCss(page, vp);
      if (vpRules.length > 0) {
        cssChunks.push(`${query} {\n  ${vpRules.join("\n  ")}\n}`);
      }
    }

    const navHtml = pages.length > 1
      ? `  <nav class="oak-site-nav" aria-label="Site navigation">\n${pages.map(p => {
          const href = pageHrefMap.get(p.id);
          return `    <a href="${escapeHtml(href)}"${p.id === page.id ? ' class="active"' : ""}>${escapeHtml(p.name)}</a>`;
        }).join("\n")}\n  </nav>\n`
      : "";

    const bodyNodes = (normView?.children || [])
      .filter(c => c.visible !== false)
      .sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0))
      .map(c => renderStaticNodeHtml(c, pageHrefMap, "    "))
      .filter(Boolean)
      .join("\n");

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
  </main>
</body>
</html>
`;

    files.push({ path: pageHrefMap.get(page.id), content: html });
  });

  files.push({ path: "styles.css", content: cssChunks.join("\n") + "\n" });
  return files;
}
