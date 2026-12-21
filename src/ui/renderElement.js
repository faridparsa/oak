import { VIEWPORTS } from "../core/constants.js";

/**
 * Shared HTML element visual renderer for Canvas Acorns and nested Container previews.
 * Note: Freehand Brush is deferred post-v1.0.
 */

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Normalize raw data:image/svg+xml URIs so CSS background-image url(...) renders them reliably. */
export function normalizeCssImageUrl(src) {
  const s = String(src || "").trim();
  if (!s) return "";
  if (s.startsWith("data:image/svg+xml") && !s.includes(";base64,")) {
    const commaIdx = s.indexOf(",");
    if (commaIdx !== -1) {
      let raw = s.slice(commaIdx + 1);
      if (raw.includes("<") || raw.includes("#") || raw.includes("'") || raw.includes('"') || raw.includes("\n")) {
        try { raw = decodeURIComponent(raw); } catch {}
        return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(raw)}`;
      }
    }
  }
  return s;
}

function isSafeLinkUrl(url) {
  const s = String(url || "").trim();
  if (!s) return false;
  if (s.startsWith("#") || s.startsWith("/") || s.startsWith("./") || s.startsWith("../")) return true;
  return /^(https?:|mailto:|tel:)/i.test(s);
}

/**
 * Safely convert inline markdown-lite (**bold**, *italic*, [label](url)) into HTML
 * after escaping raw HTML characters.
 */
export function formatRichInlineText(rawText) {
  let safe = escapeHtml(rawText ?? "");
  safe = safe.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
    if (!isSafeLinkUrl(url)) return label;
    return `<a href="${url}" style="color:inherit;text-decoration:underline;">${label}</a>`;
  });
  safe = safe.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  safe = safe.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  return safe;
}

const SHADOW_MAP = {
  none: "none",
  sm: "0 2px 8px rgba(0,0,0,0.1)",
  md: "0 8px 20px rgba(0,0,0,0.16)",
  lg: "0 16px 36px rgba(0,0,0,0.22)"
};

function applySharedBoxAndTypography(targetEl, node) {
  if (node.fontFamily) targetEl.style.fontFamily = node.fontFamily;
  if (node.textAlign) targetEl.style.textAlign = node.textAlign;
  if (node.lineHeight) targetEl.style.lineHeight = String(node.lineHeight);
  if (node.letterSpacing) targetEl.style.letterSpacing = `${node.letterSpacing}px`;
  if (node.borderWidth && Number(node.borderWidth) > 0) {
    targetEl.style.border = `${node.borderWidth}px solid ${node.borderColor || node.stroke || "#94a3b8"}`;
  }
  if (node.boxShadow && SHADOW_MAP[node.boxShadow]) {
    targetEl.style.boxShadow = SHADOW_MAP[node.boxShadow];
  }
  if (node.overflow) {
    targetEl.style.overflow = node.overflow;
  }
  if (node.backdropBlur && Number(node.backdropBlur) > 0) {
    const bf = `blur(${Number(node.backdropBlur)}px)`;
    targetEl.style.backdropFilter = bf;
    targetEl.style.webkitBackdropFilter = bf;
  } else {
    targetEl.style.backdropFilter = "";
    targetEl.style.webkitBackdropFilter = "";
  }
  const fParts = [];
  if (node.filterBlur && Number(node.filterBlur) > 0) fParts.push(`blur(${Number(node.filterBlur)}px)`);
  if (node.filterGrayscale && Number(node.filterGrayscale) > 0) fParts.push(`grayscale(${Number(node.filterGrayscale)}%)`);
  if (fParts.length > 0 && node.type !== "image") {
    targetEl.style.filter = fParts.join(" ");
  }
  if (node.aspectRatio && node.aspectRatio !== "auto") {
    targetEl.style.aspectRatio = node.aspectRatio;
  }
}

function renderNavVisual(targetEl, node, ctx = {}) {
  const nav = ctx.navigation;
  const menus = nav?.menus || [];
  const menu = menus.find(m => m.id === (node.menuId || nav?.activeMenuId)) || menus[0] || {
    brandLabel: "oak Site",
    orientation: "horizontal",
    mobileMode: "dots",
    collapseAt: 768,
    includeSearch: false,
    searchPlaceholder: "Search...",
    mobileCtaPlacement: "header",
    cta: { label: "Get Started" },
    items: [{ label: "Home", children: [] }]
  };
  const isVertical = menu.orientation === "vertical";
  const collapseAt = [640, 768, 960, 1024].includes(Number(menu.collapseAt)) ? Number(menu.collapseAt) : 768;
  const vpWidth = ctx.viewport ? (VIEWPORTS[ctx.viewport]?.width || node.width || 960) : (node.width || 960);
  const isCollapsed = !isVertical && (
    ctx.viewport === "mobile" ||
    vpWidth <= collapseAt ||
    Boolean(node.width && node.width <= Math.min(460, collapseAt))
  );
  const bg = node.fill || "#ffffff";
  const fg = node.color || "#18181b";

  targetEl.style.background = bg;
  targetEl.style.color = fg;
  targetEl.style.borderRadius = (node.radius ?? 8) + "px";
  targetEl.style.border = node.borderWidth
    ? `${node.borderWidth}px solid ${node.borderColor || "#e2e8f0"}`
    : "1px solid #e2e8f0";
  targetEl.style.padding = isVertical ? "14px 12px" : "0 14px";
  targetEl.style.gap = isVertical ? "10px" : "12px";
  targetEl.style.overflow = "hidden";

  if (isVertical) {
    targetEl.style.display = "flex";
    targetEl.style.flexDirection = "column";
    targetEl.style.alignItems = "stretch";
    targetEl.style.justifyContent = "flex-start";
    targetEl.style.gridTemplateColumns = "";
  } else {
    targetEl.style.display = "grid";
    targetEl.style.gridTemplateColumns = "auto 1fr auto";
    targetEl.style.flexDirection = "";
    targetEl.style.alignItems = "center";
    targetEl.style.justifyContent = "";
  }

  const items = menu.items || [];
  const linksHtml = items.map(it => {
    const hasSub = Array.isArray(it.children) && it.children.length > 0;
    return `<span style="font-size:${node.fontSize || 13}px;font-weight:${node.fontWeight || "500"};color:${fg};white-space:nowrap;display:inline-flex;align-items:center;gap:3px;">${escapeHtml(it.label)}${hasSub ? " &#9662;" : ""}</span>`;
  }).join("");

  const searchPreviewHtml = menu.includeSearch
    ? `<span class="oak-nav-search-preview" style="display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border:1px solid #cbd5e1;border-radius:999px;font-size:11px;color:#64748b;background:rgba(148,163,184,0.08);white-space:nowrap;">${escapeHtml(menu.searchPlaceholder || "Search...")}</span>`
    : "";

  const searchBtnPreviewHtml = isCollapsed && menu.includeSearch
    ? `<span class="oak-nav-search-btn" style="padding:3px 7px;border:1px solid #cbd5e1;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;" title="Search"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg></span>`
    : "";

  const showCtaInHeader = Boolean(menu.cta?.label) && (!isCollapsed || menu.mobileCtaPlacement !== "drawer");
  const ctaHtml = showCtaInHeader
    ? `<span style="background:#2563eb;color:#fff;padding:5px 10px;border-radius:6px;font-size:11.5px;font-weight:600;white-space:nowrap;text-align:center;">${escapeHtml(menu.cta.label)}</span>`
    : "";
  const themeHtml = menu.includeThemeToggle
    ? `<span class="oak-nav-theme-pill" style="background:#27272a;color:#f4f4f5;padding:4px 9px;border-radius:999px;font-size:11px;font-weight:600;white-space:nowrap;">&#9790; Dark</span>`
    : "";
  const toggleBadge = isCollapsed
    ? (menu.mobileMode === "bottom-tabs"
      ? `<span style="font-size:10px;color:#2563eb;font-weight:600;">Tabs</span>`
      : `<span style="padding:3px 8px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;">&#9776;</span>`)
    : "";

  const startHtml = `<div class="oak-nav-start" style="display:flex;align-items:center;"><span class="oak-nav-brand-text" style="font-weight:700;font-size:${Math.max(13, (node.fontSize || 13) + 1)}px;color:${fg};white-space:nowrap;">${escapeHtml(menu.brandLabel || "oak Site")}</span></div>`;
  const centerHtml = isCollapsed
    ? `<div class="oak-nav-center" style="display:none;"></div>`
    : `<div class="oak-nav-center" style="display:flex;flex-direction:${isVertical ? "column" : "row"};align-items:${isVertical ? "flex-start" : "center"};gap:${isVertical ? "8px" : "14px"};justify-content:${isVertical ? "flex-start" : "center"};min-width:0;overflow:hidden;">${linksHtml}${searchPreviewHtml}</div>`;
  const endHtml = `<div class="oak-nav-end" style="display:flex;flex-direction:${isVertical ? "column" : "row"};align-items:${isVertical ? "stretch" : "center"};gap:8px;${isVertical ? "" : "justify-self:end;"}">${searchBtnPreviewHtml}${themeHtml}${ctaHtml}${toggleBadge}</div>`;

  targetEl.innerHTML = `${startHtml}${centerHtml}${endHtml}`;
}

export function applyHtmlNodeVisual(targetEl, node, ctx = {}) {
  if (!targetEl || !node) return;

  if (node.type === "nav") {
    renderNavVisual(targetEl, node, ctx);
    applySharedBoxAndTypography(targetEl, node);
    return;
  }

  if (node.type === "shape" || node.type === "circle") {
    if (node.gradientEnabled) {
      targetEl.style.background = `linear-gradient(${node.gradientDir || "135deg"}, ${node.gradientStart || "#2563eb"}, ${node.gradientEnd || "#8b5cf6"})`;
    } else {
      targetEl.style.background = node.fill || "#e2e8f0";
    }
    targetEl.style.border = `1px solid ${node.borderColor || node.stroke || "#94a3b8"}`;
    targetEl.style.borderRadius = node.type === "circle" ? "50%" : ((node.radius || 0) + "px");
  } else if (node.type === "line") {
    targetEl.style.height = "2px";
    targetEl.style.background = node.fill || "#cbd5e1";
  } else if (node.type === "svg") {
    targetEl.style.display = "flex";
    targetEl.style.alignItems = "center";
    targetEl.style.justifyContent = "center";
    targetEl.style.color = node.color || "#2563eb";
    const markup = String(node.svgMarkup || "").replace(/<script[\s\S]*?<\/script>/gi, "").replace(/\bon\w+\s*=/gi, "data-removed=");
    targetEl.innerHTML = markup;
    const svgEl = targetEl.querySelector?.("svg");
    if (svgEl) {
      svgEl.style.width = "100%";
      svgEl.style.height = "100%";
      svgEl.style.display = "block";
    }
  } else if (node.type === "heading") {
    targetEl.textContent = node.text || "Heading";
    targetEl.style.fontSize = (node.fontSize || 28) + "px";
    targetEl.style.fontWeight = node.fontWeight || "700";
    targetEl.style.color = node.color || "#18181b";
    targetEl.style.lineHeight = String(node.lineHeight || 1.2);
  } else if (node.type === "text") {
    targetEl.innerHTML = formatRichInlineText(node.text || "");
    targetEl.style.fontSize = (node.fontSize || 16) + "px";
    targetEl.style.fontWeight = node.fontWeight || "400";
    targetEl.style.color = node.color || "#18181b";
  } else if (node.type === "navlink") {
    targetEl.textContent = node.text || "";
    targetEl.style.fontSize = (node.fontSize || 16) + "px";
    targetEl.style.fontWeight = node.fontWeight || "400";
    targetEl.style.color = node.color || "#18181b";
    targetEl.style.textDecoration = "underline";
    targetEl.style.textUnderlineOffset = "4px";
  } else if (node.type === "list") {
    const items = (node.text || "Item 1\nItem 2\nItem 3").split("\n").filter(Boolean);
    targetEl.style.fontSize = (node.fontSize || 14) + "px";
    targetEl.style.color = node.color || "#18181b";
    targetEl.innerHTML = `<ul style="margin:0;padding-left:20px;">${items.map(it => `<li>${escapeHtml(it)}</li>`).join("")}</ul>`;
  } else if (node.type === "quote") {
    targetEl.style.fontSize = (node.fontSize || 16) + "px";
    targetEl.style.color = node.color || "#334155";
    targetEl.style.borderLeft = `3px solid ${node.fill || "#3b82f6"}`;
    targetEl.style.padding = "6px 12px";
    targetEl.style.fontStyle = "italic";
    targetEl.style.background = "#f8fafc";
    targetEl.innerHTML = formatRichInlineText(node.text || "A meaningful quote...");
  } else if (node.type === "code") {
    targetEl.style.fontFamily = node.fontFamily || "ui-monospace, SFMono-Regular, Menlo, monospace";
    targetEl.style.fontSize = (node.fontSize || 12) + "px";
    targetEl.style.background = node.fill || "#18181b";
    targetEl.style.color = node.color || "#e4e4e7";
    targetEl.style.padding = "8px 10px";
    targetEl.style.borderRadius = (node.radius ?? 6) + "px";
    targetEl.style.whiteSpace = "pre-wrap";
    targetEl.textContent = node.text || "console.log('hello oak');";
  } else if (node.type === "image") {
    const normalizedSrc = normalizeCssImageUrl(node.src || "");
    targetEl.style.backgroundImage = normalizedSrc ? `url("${normalizedSrc.replace(/"/g, "%22")}")` : "";
    targetEl.style.backgroundSize = node.objectFit === "contain" ? "contain" : (node.objectFit === "fill" ? "100% 100%" : "cover");
    targetEl.style.backgroundRepeat = "no-repeat";
    targetEl.style.backgroundPosition = node.objectPosition || "50% 50%";
    targetEl.style.borderRadius = (node.radius || 0) + "px";
    targetEl.style.filter = `brightness(${node.brightness ?? 100}%) contrast(${node.contrast ?? 100}%) saturate(${node.saturate ?? 100}%)`;
    if (node.shadow) targetEl.style.boxShadow = "0 12px 28px rgba(0,0,0,0.18)";
  } else if (node.type === "video") {
    targetEl.style.background = "#09090b";
    targetEl.style.borderRadius = (node.radius ?? 8) + "px";
    targetEl.style.color = "#e4e4e7";
    targetEl.style.display = "flex";
    targetEl.style.alignItems = "center";
    targetEl.style.justifyContent = "center";
    targetEl.style.fontSize = "12px";
    targetEl.innerHTML = node.src
      ? `<video src="${escapeHtml(node.src)}" controls style="width:100%;height:100%;border-radius:inherit;pointer-events:none;"></video>`
      : `<span>&#9654; Video &lt;video&gt;</span>`;
  } else if (node.type === "audio") {
    targetEl.style.background = "#f1f5f9";
    targetEl.style.border = "1px solid #cbd5e1";
    targetEl.style.borderRadius = (node.radius ?? 8) + "px";
    targetEl.style.display = "flex";
    targetEl.style.alignItems = "center";
    targetEl.style.padding = "0 10px";
    targetEl.style.color = "#334155";
    targetEl.style.fontSize = "12px";
    targetEl.innerHTML = `<span>&#128266; Audio Player &lt;audio&gt;</span>`;
  } else if (node.type === "iframe") {
    targetEl.style.background = "#f8fafc";
    targetEl.style.border = "1.5px dashed #94a3b8";
    targetEl.style.borderRadius = (node.radius ?? 6) + "px";
    targetEl.style.display = "flex";
    targetEl.style.alignItems = "center";
    targetEl.style.justifyContent = "center";
    targetEl.style.color = "#475569";
    targetEl.style.fontSize = "11.5px";
    targetEl.textContent = node.src ? `Embed: ${node.src}` : "Embed <iframe>";
  } else if (["textbox", "email", "password", "number", "textarea", "date"].includes(node.type)) {
    targetEl.style.background = node.fill || "#fff";
    targetEl.style.border = "1px solid #cbd5e1";
    targetEl.style.borderRadius = (node.radius ?? 7) + "px";
    targetEl.style.padding = "7px 10px";
    targetEl.style.fontSize = (node.fontSize || 12) + "px";
    targetEl.style.color = node.color || "#64748b";
    targetEl.style.opacity = node.disabled ? "0.55" : "";
    const defPh = node.type === "email"
      ? "you@example.com"
      : node.type === "password"
        ? "••••••••"
        : node.type === "number"
          ? "0"
          : node.type === "date"
            ? "YYYY-MM-DD"
            : node.type === "textarea"
              ? "Write a message..."
              : "Type here...";
    targetEl.textContent = node.placeholder || defPh;
  } else if (node.type === "checkbox" || node.type === "radio") {
    targetEl.style.display = "flex";
    targetEl.style.alignItems = "center";
    targetEl.style.gap = "7px";
    targetEl.style.fontSize = (node.fontSize || 13) + "px";
    targetEl.style.color = node.color || "#18181b";
    const boxShape = node.type === "radio" ? "border-radius:50%;" : "border-radius:4px;";
    targetEl.innerHTML = `<span style="width:15px;height:15px;border:1.5px solid #64748b;${boxShape}display:inline-block;background:#fff;flex-shrink:0;"></span><span>${escapeHtml(node.text || (node.type === "radio" ? "Option A" : "Check me"))}</span>`;
  } else if (node.type === "select") {
    const opts = Array.isArray(node.options) && node.options.length ? node.options : [node.text || "Select option..."];
    targetEl.style.background = "#fff";
    targetEl.style.border = "1px solid #cbd5e1";
    targetEl.style.borderRadius = (node.radius ?? 7) + "px";
    targetEl.style.padding = "0 10px";
    targetEl.style.display = "flex";
    targetEl.style.alignItems = "center";
    targetEl.style.justifyContent = "space-between";
    targetEl.style.fontSize = (node.fontSize || 12) + "px";
    targetEl.style.color = node.color || "#334155";
    targetEl.innerHTML = `<span>${escapeHtml(opts[0] || node.text || "Select option...")}</span><span>&#9662;</span>`;
  } else if (node.type === "range") {
    targetEl.style.display = "flex";
    targetEl.style.alignItems = "center";
    targetEl.style.padding = "0 6px";
    targetEl.innerHTML = `<div style="width:100%;height:4px;background:#cbd5e1;border-radius:999px;position:relative;"><div style="width:50%;height:100%;background:${escapeHtml(node.fill || "#2563eb")};border-radius:999px;"></div><div style="width:14px;height:14px;background:#2563eb;border:2px solid #fff;border-radius:50%;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);box-shadow:0 1px 4px rgba(0,0,0,0.3);"></div></div>`;
  } else if (node.type === "button") {
    const variant = node.buttonVariant || "solid";
    const baseFill = node.fill || "#2563eb";
    const textCol = variant === "outline" || variant === "ghost"
      ? (node.color && node.color !== "#ffffff" ? node.color : baseFill)
      : (node.color || "#fff");
    targetEl.style.background = variant === "outline" || variant === "ghost" ? "transparent" : baseFill;
    targetEl.style.color = textCol;
    targetEl.style.border = variant === "outline" ? `2px solid ${baseFill}` : "none";
    targetEl.style.borderRadius = (variant === "pill" ? 999 : (node.radius ?? 8)) + "px";
    targetEl.style.display = "flex";
    targetEl.style.alignItems = "center";
    targetEl.style.justifyContent = "center";
    targetEl.style.gap = "6px";
    targetEl.style.fontSize = (node.fontSize || 13) + "px";
    targetEl.style.fontWeight = node.fontWeight || "600";
    const iconHtml = variant === "icon" && (node.icon || "✦")
      ? `<span class="oak-btn-icon">${escapeHtml(node.icon || "✦")}</span>`
      : "";
    targetEl.innerHTML = `${iconHtml}<span class="oak-btn-text">${escapeHtml(node.text || "Button")}</span>`;
  } else if (node.type === "table") {
    const theme = node.tableTheme || "minimal";
    const themeMap = {
      minimal:  { bg: "#ffffff", text: "#334155", thBg: "#f8fafc", thText: "#0f172a", border: "#e2e8f0", stripe: "#ffffff",  outerBorder: "1px solid #cbd5e1" },
      striped:  { bg: "#ffffff", text: "#1e293b", thBg: "#f1f5f9", thText: "#0f172a", border: "#e2e8f0", stripe: "#f8fafc",  outerBorder: "1px solid #cbd5e1" },
      accent:   { bg: "#ffffff", text: "#1e293b", thBg: "#2563eb", thText: "#ffffff", border: "#dbeafe", stripe: "#eff6ff",  outerBorder: "1px solid #93c5fd" },
      dark:     { bg: "#18181b", text: "#e4e4e7", thBg: "#27272a", thText: "#ffffff", border: "#3f3f46", stripe: "#202024",  outerBorder: "1px solid #3f3f46" },
      bordered: { bg: "#ffffff", text: "#18181b", thBg: "#e2e8f0", thText: "#0f172a", border: "#64748b", stripe: "#ffffff",  outerBorder: "2px solid #475569" }
    };
    const t = themeMap[theme] || themeMap.minimal;
    targetEl.style.background = t.bg;
    targetEl.style.border = t.outerBorder;
    targetEl.style.borderRadius = (node.radius ?? 6) + "px";
    targetEl.style.overflow = "hidden";
    const cols = node.columns || ["Col 1", "Col 2", "Col 3"];
    const rows = node.rows || [["Cell", "Cell", "Cell"]];
    targetEl.innerHTML = `<table class="oak-table oak-table--${escapeHtml(theme)}" style="width:100%;height:100%;border-collapse:collapse;font-size:11px;color:${t.text};"><tr>${cols.map(h => `<th style="border:1px solid ${t.border};background:${t.thBg};color:${t.thText};padding:4px 8px;text-align:left;">${escapeHtml(h)}</th>`).join("")}</tr>${rows.map((r, ri) => `<tr style="background:${ri % 2 === 1 ? t.stripe : t.bg};">${r.map(cell => `<td style="border:1px solid ${t.border};padding:4px 8px;">${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</table>`;
  } else if (node.type === "accordion") {
    const items = Array.isArray(node.items) ? node.items : [];
    targetEl.style.background = node.fill || "#ffffff";
    targetEl.style.color = node.color || "#18181b";
    targetEl.style.border = "1px solid #cbd5e1";
    targetEl.style.borderRadius = (node.radius ?? 8) + "px";
    targetEl.style.overflow = "hidden";
    targetEl.style.padding = "6px 10px";
    targetEl.innerHTML = items.map((it, idx) => `
      <div style="border-bottom:${idx < items.length - 1 ? "1px solid #e2e8f0" : "none"};padding:6px 0;">
        <div style="display:flex;justify-content:space-between;font-weight:600;font-size:12px;"><span class="oak-acc-title-${idx}">${escapeHtml(it.title)}</span><span>&#9662;</span></div>
        ${idx === 0 ? `<div style="font-size:11px;color:#64748b;margin-top:3px;">${escapeHtml(it.body)}</div>` : ""}
      </div>
    `).join("");
  } else if (node.type === "beforeafter") {
    targetEl.style.borderRadius = (node.radius ?? 8) + "px";
    targetEl.style.overflow = "hidden";
    targetEl.style.border = "1px solid #cbd5e1";
    targetEl.style.position = "relative";
    targetEl.innerHTML = `
      <div style="position:absolute;inset:0;background:url('${escapeHtml(node.afterSrc || "")}') center/cover no-repeat;"></div>
      <div style="position:absolute;inset:0 50% 0 0;background:url('${escapeHtml(node.beforeSrc || "")}') center/cover no-repeat;border-right:2px solid #fff;"></div>
      <span style="position:absolute;left:8px;top:8px;background:rgba(0,0,0,0.65);color:#fff;font-size:10px;padding:2px 6px;border-radius:4px;">${escapeHtml(node.beforeLabel || "Before")}</span>
      <span style="position:absolute;right:8px;top:8px;background:rgba(0,0,0,0.65);color:#fff;font-size:10px;padding:2px 6px;border-radius:4px;">${escapeHtml(node.afterLabel || "After")}</span>
    `;
  } else if (node.type === "carousel") {
    const first = (node.slides && node.slides[0]) || { src: "", title: "Slide 1", caption: "" };
    targetEl.style.borderRadius = (node.radius ?? 10) + "px";
    targetEl.style.overflow = "hidden";
    targetEl.style.background = node.fill || "#18181b";
    targetEl.style.color = node.color || "#ffffff";
    targetEl.innerHTML = `
      <div style="width:100%;height:100%;background:url('${escapeHtml(first.src || "")}') center/cover no-repeat;position:relative;display:flex;align-items:flex-end;">
        <div style="width:100%;background:linear-gradient(transparent,rgba(0,0,0,0.72));padding:10px 12px;">
          <div style="font-weight:700;font-size:13px;">${escapeHtml(first.title || "Slide")}</div>
          <div style="font-size:11px;opacity:0.85;">${escapeHtml(first.caption || "")}</div>
        </div>
        <span style="position:absolute;left:8px;top:50%;transform:translateY(-50%);background:rgba(0,0,0,0.5);color:#fff;width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:11px;">&lsaquo;</span>
        <span style="position:absolute;right:8px;top:50%;transform:translateY(-50%);background:rgba(0,0,0,0.5);color:#fff;width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:11px;">&rsaquo;</span>
      </div>
    `;
  } else if (node.type === "themetoggle") {
    targetEl.style.background = node.fill || "#27272a";
    targetEl.style.color = node.color || "#f4f4f5";
    targetEl.style.borderRadius = (node.radius ?? 999) + "px";
    targetEl.style.display = "flex";
    targetEl.style.alignItems = "center";
    targetEl.style.justifyContent = "center";
    targetEl.style.gap = "6px";
    targetEl.style.fontSize = (node.fontSize || 12) + "px";
    targetEl.style.fontWeight = "600";
    targetEl.innerHTML = `<span>&#9790;</span><span class="oak-theme-text">${escapeHtml(node.text || "Dark Mode")}</span>`;
  } else if (node.type === "product") {
    const variants = Array.isArray(node.variants) ? node.variants : [];
    targetEl.style.background = node.fill || "#ffffff";
    targetEl.style.color = node.color || "#18181b";
    targetEl.style.border = "1px solid #e2e8f0";
    targetEl.style.borderRadius = (node.radius ?? 10) + "px";
    targetEl.style.overflow = "hidden";
    targetEl.style.display = "flex";
    targetEl.style.flexDirection = "column";
    targetEl.innerHTML = `
      <div style="flex:1;min-height:100px;background:url('${escapeHtml(node.src || "")}') center/cover no-repeat;"></div>
      <div style="padding:10px;display:flex;flex-direction:column;gap:5px;">
        <div style="display:flex;justify-content:space-between;font-weight:700;font-size:13px;">
          <span class="oak-prod-title">${escapeHtml(node.title || "Product")}</span>
          <span>${escapeHtml(node.currency || "$")}${Number(node.price ?? 0)}</span>
        </div>
        ${variants.length ? `<div style="font-size:10.5px;color:#64748b;">${variants.map(v => escapeHtml(v)).join(" · ")}</div>` : ""}
        <div style="background:#2563eb;color:#fff;text-align:center;padding:6px;border-radius:6px;font-size:11.5px;font-weight:600;">Add to Bag</div>
      </div>
    `;
  }

  applySharedBoxAndTypography(targetEl, node);
}
