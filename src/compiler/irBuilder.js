import {
  CURATED_GOOGLE_FONTS,
  DEFAULT_CONTAINER_LAYOUT,
  DEFAULT_PROJECT_TOKENS,
  VIEWPORTS
} from "../core/constants.js";

export const SHADOW_CSS = {
  sm: "0 2px 8px rgba(0, 0, 0, 0.1)",
  md: "0 8px 20px rgba(0, 0, 0, 0.16)",
  lg: "0 16px 36px rgba(0, 0, 0, 0.22)"
};

export function pxToRem(px) {
  const val = Number(px || 0) / 16;
  return `${Number(val.toFixed(3))}rem`;
}

export function slugifyName(name) {
  return String(name || "page")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "page";
}

export function sanitizeClassId(id) {
  return String(id || "node").replace(/[^a-z0-9_-]/gi, "_");
}

const RESERVED_INSTANCE_SLUGS = new Set([
  "nav", "alert", "main", "header", "footer", "page", "body", "container"
]);

function allocateInstanceClass(node, usedSet) {
  const rawName = String(node?.name || node?.type || "element").replace(/\s+acorn$/i, "").trim();
  let base = slugifyName(rawName || node?.type || "element");
  if (/^[0-9-]/.test(base) || base.startsWith("oak-") || base.startsWith("page-") || RESERVED_INSTANCE_SLUGS.has(base)) {
    base = `el-${base}`;
  }
  let candidate = base;
  let seq = 2;
  while (usedSet.has(candidate)) {
    candidate = `${base}-${seq}`;
    seq += 1;
  }
  usedSet.add(candidate);
  return candidate;
}

export function buildPageFilenameMap(pages) {
  const map = new Map();
  const used = new Set();
  (pages || []).forEach((page, idx) => {
    const customSlug = page.slug ? slugifyName(page.slug) : "";
    let filename = customSlug
      ? `${customSlug}.html`
      : (idx === 0 ? "index.html" : `${slugifyName(page.name)}.html`);
    if (used.has(filename)) {
      const base = customSlug || slugifyName(page.name);
      filename = `${base}-${idx + 1}.html`;
    }
    used.add(filename);
    map.set(page.id, filename);
  });
  return map;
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

function createAssetRegistry() {
  const byUri = new Map();
  const assets = [];
  let seq = 0;

  const bundleUrl = (url, hintName = "asset") => {
    const val = String(url || "");
    if (!val.startsWith("data:")) return val;
    if (byUri.has(val)) return byUri.get(val);
    const decoded = decodeDataUri(val);
    if (!decoded) return val;
    seq += 1;
    const slug = slugifyName(hintName).slice(0, 24);
    const relPath = `assets/${slug}-${seq}.${decoded.ext}`;
    byUri.set(val, relPath);
    assets.push({ path: relPath, content: decoded.bytes, dataUri: val });
    return relPath;
  };

  return { bundleUrl, assets };
}

function collectDesignTokens(reconciledProject) {
  const rawTokens = { ...DEFAULT_PROJECT_TOKENS, ...(reconciledProject.tokens || {}) };
  const baseColorSet = new Set([
    rawTokens.primary, rawTokens.secondary, rawTokens.surface, rawTokens.text, rawTokens.accent
  ].filter(Boolean).map(c => String(c).toLowerCase()));

  const colorCounts = new Map();
  const fontCounts = new Map();
  const radiusCounts = new Map();
  const shadowCounts = new Map();
  const googleFonts = new Set();

  const scanFont = (f) => {
    if (!f) return;
    const fs = String(f).trim();
    fontCounts.set(fs, (fontCounts.get(fs) || 0) + 1);
    for (const gf of CURATED_GOOGLE_FONTS) {
      if (fs.toLowerCase().includes(gf.toLowerCase())) googleFonts.add(gf);
    }
  };

  scanFont(rawTokens.headingFont);
  scanFont(rawTokens.bodyFont);

  const countVal = (map, val) => {
    if (val === undefined || val === null || val === "" || val === "none") return;
    map.set(val, (map.get(val) || 0) + 1);
  };

  const walk = (nodes) => {
    for (const n of nodes || []) {
      const fx = n.effects || {};
      for (const ck of ["fill", "color", "borderColor", "stroke"]) {
        if (typeof fx[ck] === "string" && fx[ck].startsWith("#")) {
          const hex = fx[ck].toLowerCase();
          if (!baseColorSet.has(hex)) countVal(colorCounts, hex);
        }
      }
      if (fx.fontFamily) scanFont(fx.fontFamily);
      if (Number(fx.radius) > 0) countVal(radiusCounts, Number(fx.radius));
      if (fx.boxShadow && SHADOW_CSS[fx.boxShadow]) countVal(shadowCounts, fx.boxShadow);
      if (n.children) walk(n.children);
    }
  };

  for (const p of reconciledProject.pages || []) {
    if (p.typography?.fontFamily) scanFont(p.typography.fontFamily);
    walk(p.children);
  }

  const palette = {
    primary: rawTokens.primary,
    secondary: rawTokens.secondary,
    surface: rawTokens.surface,
    text: rawTokens.text,
    accent: rawTokens.accent
  };
  const cssVars = {
    "--oak-bg": "#ffffff",
    "--oak-fg": rawTokens.text,
    "--oak-border": "#e2e8f0",
    "--oak-primary": rawTokens.primary,
    "--oak-secondary": rawTokens.secondary,
    "--oak-surface": rawTokens.surface,
    "--oak-text": rawTokens.text,
    "--oak-accent": rawTokens.accent,
    "--oak-accent-soft": "#eff6ff",
    "--oak-radius": `${rawTokens.radius ?? 8}px`,
    "--oak-font-heading": `'${rawTokens.headingFont || "Inter"}', sans-serif`,
    "--oak-font-body": `'${rawTokens.bodyFont || "Inter"}', sans-serif`
  };

  const repeatedColors = [...colorCounts.entries()].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]);
  repeatedColors.forEach(([hex], i) => {
    const varName = `--oak-palette-${i + 1}`;
    palette[`palette${i + 1}`] = hex;
    cssVars[varName] = hex;
  });

  const repeatedRadii = {};
  [...radiusCounts.entries()].filter(([, c]) => c >= 2).forEach(([r], i) => {
    repeatedRadii[`r${i + 1}`] = `${r}px`;
    cssVars[`--oak-radius-${i + 1}`] = `${r}px`;
  });

  const repeatedShadows = {};
  [...shadowCounts.entries()].filter(([, c]) => c >= 2).forEach(([k], i) => {
    repeatedShadows[`s${i + 1}`] = SHADOW_CSS[k];
    cssVars[`--oak-shadow-${i + 1}`] = SHADOW_CSS[k];
  });

  const gfList = CURATED_GOOGLE_FONTS.filter(f => googleFonts.has(f));
  const googleFontsHref = gfList.length
    ? `https://fonts.googleapis.com/css2?${gfList.map(f => `family=${encodeURIComponent(f).replace(/%20/g, "+")}:wght@400;500;600;700`).join("&")}&display=swap`
    : "";

  return {
    raw: rawTokens,
    palette,
    radii: repeatedRadii,
    shadows: repeatedShadows,
    fonts: {
      heading: rawTokens.headingFont || "Inter",
      body: rawTokens.bodyFont || "Inter",
      googleFonts: gfList
    },
    cssVars,
    googleFontsHref
  };
}

function mapThemeAutoColor(val, role = "fg") {
  if (!val || typeof val !== "string") return val;
  const norm = val.trim().toLowerCase();
  if (role === "bg") {
    if (norm === "#ffffff" || norm === "#fff") return "var(--oak-bg)";
    if (norm === "#f8fafc" || norm === "#f1f5f9") return "var(--oak-surface)";
    if (norm === "#eff6ff") return "var(--oak-accent-soft)";
  } else if (role === "border") {
    if (norm === "#e2e8f0" || norm === "#cbd5e1") return "var(--oak-border)";
  } else {
    if (["#18181b", "#0f172a", "#09090b", "#111827", "#000000"].includes(norm)) return "var(--oak-fg)";
    if (["#334155", "#475569", "#1e293b"].includes(norm)) return "var(--oak-text)";
  }
  return val;
}

function buildAppearanceDecls(node, bundler) {
  const isContainer = node.kind === "container";
  const fx = node.effects || {};
  const attrs = node.attrs || {};
  const unitMode = node.viewStates?.normal?.unitMode || node.viewStates?.mobile?.unitMode || "px";
  const decls = {};

  if ((fx.opacity ?? 1) < 1) decls["opacity"] = String(fx.opacity);
  const defaultLayoutMode = isContainer ? (node.viewStates?.normal?.layout?.mode || "freeform") : "";
  if (fx.overflow && fx.overflow !== "visible") {
    if (!(isContainer && defaultLayoutMode !== "freeform" && fx.overflow === "hidden")) {
      decls["overflow"] = (isContainer && fx.overflow === "hidden") ? "clip" : fx.overflow;
    }
  } else if (isContainer && !node.widgetRole && !fx.overflow && defaultLayoutMode === "freeform") {
    decls["overflow"] = "clip";
  }
  if (fx.backdropBlur && Number(fx.backdropBlur) > 0) {
    decls["backdrop-filter"] = `blur(${Number(fx.backdropBlur)}px)`;
    decls["-webkit-backdrop-filter"] = `blur(${Number(fx.backdropBlur)}px)`;
  }

  const nodeFilters = [];
  if (fx.filterBlur && Number(fx.filterBlur) > 0) nodeFilters.push(`blur(${Number(fx.filterBlur)}px)`);
  if (fx.filterGrayscale && Number(fx.filterGrayscale) > 0) nodeFilters.push(`grayscale(${Number(fx.filterGrayscale)}%)`);
  if (nodeFilters.length && node.type !== "image") {
    decls["filter"] = nodeFilters.join(" ");
  }

  if (fx.hoverState || fx.focusState) {
    decls["transition"] = `all ${fx.transitionMs ?? 200}ms ${fx.transitionEase || "ease"}`;
  }

  if (isContainer) {
    if (fx.fill) decls["background-color"] = mapThemeAutoColor(fx.fill, "bg");
    if (fx.gradientEnabled && !fx.backgroundImage) {
      decls["background-image"] = `linear-gradient(${fx.gradientDir || "135deg"}, ${fx.gradientStart || "#2563eb"}, ${fx.gradientEnd || "#8b5cf6"})`;
    }
    if (fx.backgroundImage) {
      const bgUrl = bundler.bundleUrl(fx.backgroundImage, `${node.name || "container"}-bg`);
      decls["background-image"] = `url('${bgUrl}')`;
      decls["background-size"] = fx.backgroundSize || "cover";
      decls["background-position"] = fx.backgroundPosition || "50% 50%";
      decls["background-repeat"] = "no-repeat";
    }
    if (fx.borderWidth && Number(fx.borderWidth) > 0) {
      decls["border"] = `${fx.borderWidth}px solid ${mapThemeAutoColor(fx.borderColor || "#cbd5e1", "border")}`;
    }
    if (fx.radius) decls["border-radius"] = pxToRem(fx.radius);
    if (fx.boxShadow && SHADOW_CSS[fx.boxShadow]) decls["box-shadow"] = SHADOW_CSS[fx.boxShadow];
  }

  if ([fx.padTop, fx.padRight, fx.padBottom, fx.padLeft].some(v => v !== undefined && v !== "")) {
    decls["padding"] = `${pxToRem(fx.padTop ?? 0)} ${pxToRem(fx.padRight ?? 0)} ${pxToRem(fx.padBottom ?? 0)} ${pxToRem(fx.padLeft ?? 0)}`;
  }

  if (fx.fontFamily) decls["font-family"] = fx.fontFamily;
  if (fx.textAlign) decls["text-align"] = fx.textAlign;
  if (fx.lineHeight) decls["line-height"] = String(fx.lineHeight);
  if (fx.letterSpacing) decls["letter-spacing"] = `${fx.letterSpacing}px`;
  if (fx.borderWidth && Number(fx.borderWidth) > 0 && !isContainer) {
    decls["border"] = `${fx.borderWidth}px solid ${mapThemeAutoColor(fx.borderColor || fx.stroke || "#94a3b8", "border")}`;
  }
  if (fx.boxShadow && SHADOW_CSS[fx.boxShadow] && !isContainer) {
    decls["box-shadow"] = SHADOW_CSS[fx.boxShadow];
  }

  const t = isContainer && node.widgetRole ? node.widgetRole : node.type;
  if (node.type === "shape" || node.type === "circle") {
    if (fx.gradientEnabled) {
      decls["background"] = `linear-gradient(${fx.gradientDir || "135deg"}, ${fx.gradientStart || fx.fill || "#2563eb"}, ${fx.gradientEnd || "#8b5cf6"})`;
    } else {
      decls["background"] = mapThemeAutoColor(fx.fill || "#e2e8f0", "bg");
    }
    if (!fx.borderWidth || Number(fx.borderWidth) <= 0) {
      decls["border"] = `1px solid ${mapThemeAutoColor(fx.borderColor || fx.stroke || "#94a3b8", "border")}`;
    }
    decls["border-radius"] = node.type === "circle" ? "50%" : pxToRem(fx.radius || 0);
  } else if (node.type === "line") {
    decls["block-size"] = "2px";
    decls["border"] = "none";
    decls["background"] = mapThemeAutoColor(fx.fill || "#cbd5e1", "border");
  } else if (node.type === "svg") {
    decls["color"] = fx.color || "#2563eb";
  } else if (["heading", "text", "navlink"].includes(node.type)) {
    const fs = fx.fontSize || (node.type === "heading" ? 28 : 16);
    if (unitMode === "clamp") {
      const minFs = Math.max(12, Math.round(fs * 0.72));
      decls["font-size"] = `clamp(${pxToRem(minFs)}, 2.5vw, ${pxToRem(fs)})`;
    } else {
      decls["font-size"] = pxToRem(fs);
    }
    decls["font-weight"] = String(fx.fontWeight || (node.type === "heading" ? "700" : "400"));
    if (node.type === "heading" && !fx.lineHeight) decls["line-height"] = "1.2";
    if (node.type === "navlink") {
      decls["text-decoration"] = "underline";
      decls["text-underline-offset"] = "4px";
    }
    decls["color"] = mapThemeAutoColor(fx.color, "fg") || "var(--oak-fg)";
  } else if (node.type === "list") {
    decls["font-size"] = pxToRem(fx.fontSize || 14);
    decls["color"] = mapThemeAutoColor(fx.color, "fg") || "var(--oak-fg)";
    decls["padding-inline-start"] = "1.25rem";
  } else if (node.type === "button") {
    const variant = attrs.buttonVariant || "solid";
    const baseFill = fx.fill || "#2563eb";
    const bgCss = variant === "outline" || variant === "ghost" ? "transparent" : baseFill;
    const fgCss = variant === "outline" || variant === "ghost"
      ? (fx.color && fx.color !== "#ffffff" ? mapThemeAutoColor(fx.color, "fg") : baseFill)
      : (fx.color || "#ffffff");
    const brdCss = variant === "outline" ? `2px solid ${baseFill}` : "none";
    const radCss = pxToRem(variant === "pill" ? 999 : (fx.radius ?? 8));
    decls["background"] = bgCss;
    decls["color"] = fgCss;
    decls["border-radius"] = radCss;
    decls["font-size"] = pxToRem(fx.fontSize || 13);
    decls["font-weight"] = String(fx.fontWeight || 600);
    decls["align-items"] = "center";
    decls["justify-content"] = "center";
    decls["gap"] = "0.375rem";
    decls["text-decoration"] = "none";
    decls["border"] = brdCss;
    decls["cursor"] = "pointer";
  } else if (node.type === "image") {
    decls["object-fit"] = fx.objectFit || "cover";
    decls["object-position"] = fx.objectPosition || "50% 50%";
    decls["border-radius"] = pxToRem(fx.radius || 0);
    const imgFilters = [
      `brightness(${fx.brightness ?? 100}%)`,
      `contrast(${fx.contrast ?? 100}%)`,
      `saturate(${fx.saturate ?? 100}%)`,
      ...nodeFilters
    ];
    decls["filter"] = imgFilters.join(" ");
    if (fx.shadow && !decls["box-shadow"]) {
      decls["box-shadow"] = "0 12px 28px rgba(0, 0, 0, 0.18)";
    }
  } else if (node.type === "video") {
    decls["border-radius"] = pxToRem(fx.radius ?? 8);
    decls["background"] = "#09090b";
    decls["overflow"] = "hidden";
  } else if (node.type === "audio") {
    decls["border-radius"] = pxToRem(fx.radius ?? 8);
  } else if (node.type === "iframe") {
    decls["border-radius"] = pxToRem(fx.radius ?? 6);
    if (!fx.borderWidth) decls["border"] = "1.5px dashed #94a3b8";
  } else if (["textbox", "email", "password", "number", "textarea", "date", "select"].includes(node.type)) {
    if (fx.fill) decls["background"] = mapThemeAutoColor(fx.fill, "bg");
    if (fx.color) decls["color"] = mapThemeAutoColor(fx.color, "fg");
    if (fx.radius !== undefined) decls["border-radius"] = pxToRem(fx.radius);
    if (fx.fontSize) decls["font-size"] = pxToRem(fx.fontSize);
    if (node.type === "select") decls["padding"] = "0 0.625rem";
  } else if (node.type === "checkbox" || node.type === "radio") {
    decls["display"] = "flex";
    decls["align-items"] = "center";
    decls["gap"] = "0.4375rem";
    decls["font-size"] = pxToRem(fx.fontSize || 13);
    decls["color"] = mapThemeAutoColor(fx.color, "fg") || "var(--oak-fg)";
  } else if (node.type === "table") {
    decls["border-radius"] = pxToRem(fx.radius ?? 6);
    decls["overflow"] = "hidden";
  } else if (node.type === "quote") {
    decls["border-inline-start"] = `3px solid ${fx.fill || "#3b82f6"}`;
    decls["padding"] = "0.375rem 0.75rem";
    decls["font-size"] = pxToRem(fx.fontSize || 16);
    decls["font-style"] = "italic";
    decls["background"] = "var(--oak-surface)";
    decls["color"] = mapThemeAutoColor(fx.color, "fg") || "var(--oak-text)";
  } else if (node.type === "code") {
    decls["font-family"] = fx.fontFamily || "ui-monospace, SFMono-Regular, Menlo, monospace";
    decls["font-size"] = pxToRem(fx.fontSize || 12);
    decls["background"] = fx.fill || "#18181b";
    decls["color"] = fx.color || "#e4e4e7";
    decls["padding"] = "0.5rem 0.625rem";
    decls["border-radius"] = pxToRem(fx.radius ?? 6);
    decls["white-space"] = "pre-wrap";
  } else if (node.type === "themetoggle") {
    decls["background"] = fx.fill || "#27272a";
    decls["color"] = fx.color || "#f4f4f5";
    decls["border-radius"] = pxToRem(fx.radius ?? 999);
    decls["font-size"] = pxToRem(fx.fontSize || 12);
    decls["font-weight"] = "600";
    decls["display"] = "flex";
    decls["align-items"] = "center";
    decls["justify-content"] = "center";
    decls["gap"] = "0.375rem";
  } else if (!isContainer && ["accordion", "beforeafter", "carousel", "product"].includes(node.type)) {
    if (fx.fill) decls["background"] = mapThemeAutoColor(fx.fill, "bg");
    if (fx.color) decls["color"] = mapThemeAutoColor(fx.color, "fg");
    decls["border-radius"] = pxToRem(fx.radius ?? (node.type === "carousel" || node.type === "product" ? 10 : 8));
  } else if (node.type === "nav" || t === "nav") {
    decls["background"] = mapThemeAutoColor(fx.fill, "bg") || "var(--oak-bg)";
    decls["color"] = mapThemeAutoColor(fx.color, "fg") || "var(--oak-fg)";
    decls["border-radius"] = pxToRem(fx.radius ?? 8);
  }

  const buildPseudoDecls = (st) => {
    if (!st || typeof st !== "object") return null;
    const p = {};
    if (st.fill) p["background"] = `${st.fill} !important`;
    if (st.color) p["color"] = `${st.color} !important`;
    if (st.borderColor) p["border-color"] = `${st.borderColor} !important`;
    if (st.boxShadow && SHADOW_CSS[st.boxShadow]) p["box-shadow"] = `${SHADOW_CSS[st.boxShadow]} !important`;
    const tf = [];
    if (st.scale && Number(st.scale) !== 1) tf.push(`scale(${st.scale})`);
    if (st.translateY && Number(st.translateY) !== 0) tf.push(`translateY(${st.translateY}px)`);
    if (tf.length) p["transform"] = `${tf.join(" ")} !important`;
    return Object.keys(p).length ? p : null;
  };

  return {
    decls,
    hoverDecls: buildPseudoDecls(fx.hoverState),
    focusDecls: buildPseudoDecls(fx.focusState)
  };
}

function resolveContainerNaturalDisplay(layoutMode) {
  if (layoutMode === "flex-row" || layoutMode === "flex-col") return "flex";
  if (layoutMode === "grid") return "grid";
  return "block";
}

function buildGeometryProps(node, vs, { parentLayoutMode, parentWidth, vpKey, needsContainerContext, parentWidgetRole = "", isVerticalNav = false, allowHiddenModal = false }) {
  if (!vs || !vs.present || (!vs.visible && !allowHiddenModal)) {
    return { display: "none" };
  }

  const isContainer = node.kind === "container";
  const baseW = Math.max(1, parentWidth || VIEWPORTS[vpKey].width);
  const inFlow = parentLayoutMode && parentLayoutMode !== "freeform";
  const inWidgetGrid = parentWidgetRole === "pricing" || parentWidgetRole === "testimonials";
  const unitMode = vs.unitMode || "px";
  const sizing = vs.sizing || { widthMode: "fixed", heightMode: "fixed" };
  const layout = isContainer ? { ...DEFAULT_CONTAINER_LAYOUT, ...(vs.layout || {}) } : null;
  const geom = {};

  // Positioning & inline geometry using logical properties
  if (vs.positionMode === "sticky") {
    geom["position"] = "sticky";
    geom["inset-block-start"] = pxToRem(vs.stickyTop ?? 0);
    geom["inline-size"] = isVerticalNav ? `min(100%, ${vs.width || 224}px)` : "100%";
  } else if (vs.positionMode === "fixed") {
    geom["position"] = "fixed";
    const anc = vs.fixedAnchor || "bottom-right";
    geom[anc.includes("top") ? "inset-block-start" : "inset-block-end"] = "1rem";
    geom[anc.includes("left") ? "inset-inline-start" : "inset-inline-end"] = "1rem";
    geom["inline-size"] = pxToRem(vs.width || 120);
  } else if (parentLayoutMode === "masonry") {
    geom["position"] = "relative";
    geom["inline-size"] = "100%";
    geom["break-inside"] = "avoid";
    geom["margin-block-end"] = "0.75rem";
  } else if (inFlow) {
    geom["position"] = "relative";
    if (inWidgetGrid) {
      // Suppress child inline-size: 100% / flex overrides inside pricing & testimonials grid tracks
    } else if (sizing.widthMode === "fill") {
      geom["inline-size"] = "100%";
      geom["flex"] = "1 1 0%";
    } else if (sizing.widthMode === "cqi" || unitMode === "cqi") {
      geom["inline-size"] = `${vs.widthPercent || Math.round(((vs.width || 120) / baseW) * 100)}cqi`;
    } else if (sizing.widthMode === "percent" || unitMode === "%") {
      geom["inline-size"] = `${vs.widthPercent || ((vs.width || 120) / baseW * 100).toFixed(2)}%`;
    } else {
      geom["inline-size"] = `min(100%, ${vs.width || 120}px)`;
    }
    if (parentLayoutMode === "grid") {
      if (vs.gridColSpan > 1) {
        geom["grid-column"] = `span ${vs.gridColSpan}`;
        if (!["percent", "cqi"].includes(sizing.widthMode) && !["%", "cqi"].includes(unitMode)) {
          geom["inline-size"] = "100%";
        }
      }
      if (vs.gridRowSpan > 1) geom["grid-row"] = `span ${vs.gridRowSpan}`;
    }
  } else {
    // Freeform containers and root VIEW always use deterministic absolute studio coordinates
    geom["position"] = "absolute";
    geom["inset-inline-start"] = `${((vs.x || 0) / baseW * 100).toFixed(2)}%`;
    geom["inset-block-start"] = pxToRem(vs.y || 0);
    if (isVerticalNav) {
      geom["inline-size"] = `min(100%, ${vs.width || 224}px)`;
    } else if (unitMode === "cqi" || sizing.widthMode === "cqi") {
      geom["inline-size"] = `${vs.widthPercent || Math.round(((vs.width || 120) / baseW) * 100)}cqi`;
    } else if (unitMode === "clamp") {
      const maxPx = vs.width || 120;
      const minPx = Math.max(120, Math.round(maxPx * 0.6));
      geom["inline-size"] = `clamp(${pxToRem(minPx)}, ${((maxPx / baseW) * 100).toFixed(1)}cqi, ${pxToRem(maxPx)})`;
    } else {
      geom["inline-size"] = `${((vs.width || 120) / baseW * 100).toFixed(2)}%`;
    }
  }

  // Block sizing & bounds
  const isFlowContainer = isContainer && (node.widgetRole || (layout && layout.mode !== "freeform"));
  if (unitMode === "dvh" || sizing.heightMode === "dvh") {
    const vh = Math.max(10, Math.min(100, Math.round(((vs.height || 540) / 600) * 100)));
    geom["min-block-size"] = `${vh}dvh`;
  } else if (sizing.heightMode === "fill" && inFlow && !inWidgetGrid) {
    geom["block-size"] = "100%";
  } else if (isVerticalNav) {
    geom["min-block-size"] = "auto";
  } else if (node.type !== "line") {
    const fixedLeafHeight = node.type === "image" || node.type === "svg" || (!inFlow && !isFlowContainer);
    if (fixedLeafHeight && vs.height && Number(vs.height) > 0) {
      geom["block-size"] = pxToRem(vs.height);
      if (node.type === "svg") geom["max-block-size"] = pxToRem(vs.height);
    } else if (!inWidgetGrid && vs.height && Number(vs.height) > 0) {
      geom["min-block-size"] = pxToRem(vs.height);
    }
  }
  if (vs.minWidth) geom["min-inline-size"] = pxToRem(vs.minWidth);
  if (vs.maxWidth) geom["max-inline-size"] = pxToRem(vs.maxWidth);
  if (vs.minHeight) geom["min-block-size"] = pxToRem(vs.minHeight);
  if (vs.maxHeight) geom["max-block-size"] = pxToRem(vs.maxHeight);
  if (vs.aspectRatio && vs.aspectRatio !== "auto") geom["aspect-ratio"] = vs.aspectRatio;

  const baseZ = vs.positionMode === "fixed"
    ? Math.max(90, vs.zIndex || 90)
    : (vs.positionMode === "sticky" ? Math.max(40, vs.zIndex || 40) : (vs.zIndex || 1));
  geom["z-index"] = String(baseZ);
  if (vs.rotation) geom["transform"] = `rotate(${vs.rotation}deg)`;

  if (isContainer && layout) {
    if (needsContainerContext || isContainer) {
      geom["container-type"] = "inline-size";
    }
    const role = node.widgetRole || "";
    const isNavContainer = role === "nav";
    const isDedicatedWidgetLayout = ["countdown", "pricing", "testimonials"].includes(role);
    if (isNavContainer) {
      geom["display"] = "block";
    } else if (isDedicatedWidgetLayout) {
      // Dedicated component rules handle Countdown (column) and Pricing/Testimonials (grid)
    } else if (layout.mode === "masonry") {
      const cols = vpKey === "mobile" ? 1 : Math.max(1, Number(layout.gridCols || 2));
      geom["display"] = "block";
      geom["column-count"] = String(cols);
      geom["column-gap"] = pxToRem(layout.gap ?? 12);
      if (node.effects?.padTop === undefined) geom["padding"] = pxToRem(layout.padding ?? 12);
    } else if (layout.mode === "flex-row" || layout.mode === "flex-col") {
      geom["display"] = "flex";
      geom["flex-direction"] = layout.mode === "flex-col" ? "column" : "row";
      geom["flex-wrap"] = layout.flexWrap || (layout.mode === "flex-row" ? "wrap" : "nowrap");
      if (node.effects?.padTop === undefined) geom["padding"] = pxToRem(layout.padding ?? 12);
      geom["gap"] = pxToRem(layout.gap ?? 12);
      geom["align-items"] = layout.alignItems || "stretch";
      geom["justify-content"] = layout.justifyContent || "flex-start";
    } else if (layout.mode === "grid") {
      geom["display"] = "grid";
      if (parentLayoutMode === "grid" && (vs.gridColSpan > 1 || layout.subgrid)) {
        geom["grid-template-columns"] = "subgrid";
      } else {
        const cols = vpKey === "mobile" ? 1 : Math.max(1, Number(layout.gridCols || 2));
        geom["grid-template-columns"] = `repeat(${cols}, minmax(0, 1fr))`;
      }
      if (node.effects?.padTop === undefined) geom["padding"] = pxToRem(layout.padding ?? 12);
      geom["gap"] = pxToRem(layout.gap ?? 12);
      geom["align-items"] = layout.alignItems || "stretch";
    } else {
      geom["display"] = "block";
    }
  } else if (node.type === "button") {
    geom["display"] = "flex";
  } else {
    geom["display"] = "block";
  }

  if (!vs.visible && allowHiddenModal) {
    geom["display"] = "none";
  }

  return geom;
}

function diffGeometry(baseGeom, vpGeom) {
  const diff = {};
  if (vpGeom.display === "none") {
    if (baseGeom.display !== "none") diff.display = "none";
    return diff;
  }
  const allKeys = new Set([...Object.keys(baseGeom), ...Object.keys(vpGeom)]);
  for (const k of allKeys) {
    if (vpGeom[k] !== baseGeom[k]) {
      if (vpGeom[k] !== undefined) diff[k] = vpGeom[k];
      else if (k === "display" && baseGeom.display === "none") diff.display = "block";
    }
  }
  return diff;
}

/**
 * Stage 2 of the Oak Compiler:
 * Convert a reconciled project into a Typed UI Intermediate Representation (`OakIR`),
 * separating shared appearance classes from per-instance spatial geometry and computing
 * sparse breakpoint diffs.
 */
export function buildOakIR(reconciledProject) {
  const bundler = createAssetRegistry();
  const tokens = collectDesignTokens(reconciledProject);
  const pageFilenameMap = buildPageFilenameMap(reconciledProject.pages);

  const classes = [];
  const signatureMap = new Map();
  const roleCounters = {};

  const registerAppearanceClass = (node) => {
    const roleRaw = (node.kind === "container" && node.widgetRole) ? node.widgetRole : node.type;
    const roleSlug = slugifyName(roleRaw === "group" ? "box" : (roleRaw === "navlink" ? "link" : roleRaw));
    const { decls, hoverDecls, focusDecls } = buildAppearanceDecls(node, bundler);
    const sig = JSON.stringify({
      roleSlug,
      decls: Object.entries(decls).sort(([a], [b]) => a.localeCompare(b)),
      hover: hoverDecls ? Object.entries(hoverDecls).sort(([a], [b]) => a.localeCompare(b)) : null,
      focus: focusDecls ? Object.entries(focusDecls).sort(([a], [b]) => a.localeCompare(b)) : null
    });
    if (signatureMap.has(sig)) {
      return signatureMap.get(sig);
    }
    roleCounters[roleSlug] = (roleCounters[roleSlug] || 0) + 1;
    const className = `oak-${roleSlug}-${roleCounters[roleSlug]}`;
    signatureMap.set(sig, className);
    classes.push({ className, role: roleSlug, decls, hoverDecls, focusDecls });
    return className;
  };

  const bundleNodeAssets = (node) => {
    if (node.src) node.src = bundler.bundleUrl(node.src, node.name || node.type);
    if (node.attrs?.downloadUrl) {
      node.attrs.downloadUrl = bundler.bundleUrl(node.attrs.downloadUrl, node.name || "file");
    }
    if (node.attrs?.beforeSrc) node.attrs.beforeSrc = bundler.bundleUrl(node.attrs.beforeSrc, "before");
    if (node.attrs?.afterSrc) node.attrs.afterSrc = bundler.bundleUrl(node.attrs.afterSrc, "after");
    if (Array.isArray(node.attrs?.slides)) {
      node.attrs.slides = node.attrs.slides.map((s, idx) => ({
        ...s,
        src: bundler.bundleUrl(s.src || "", `slide-${idx + 1}`)
      }));
    }
  };

  const collectModalTargets = (nodes, out = new Set()) => {
    for (const n of nodes || []) {
      if (n.type === "button" && n.attrs?.onClickAction === "toggle-modal" && n.attrs?.targetAcornId) {
        out.add(n.attrs.targetAcornId);
      }
      if (n.children) collectModalTargets(n.children, out);
    }
    return out;
  };

  const usedInstanceClasses = new Set();

  const buildIrNodes = (nodes, parentNode = null, page = null, modalTargetIds = new Set()) => {
    const menus = reconciledProject.navigation?.menus || [];
    return (nodes || []).map((node) => {
      bundleNodeAssets(node);
      const appearanceClass = registerAppearanceClass(node);
      const fx = node.effects || {};
      const hoverCls = fx.hoverEffect && fx.hoverEffect !== "none" ? `oak-hover-${fx.hoverEffect}` : null;
      const instanceClass = allocateInstanceClass(node, usedInstanceClasses);
      const isModalTarget = modalTargetIds.has(node.id);
      const classRefs = [instanceClass, appearanceClass, hoverCls].filter(Boolean);
      const isNav = node.type === "nav" || node.widgetRole === "nav";
      const navMenu = isNav
        ? (menus.find(m => m.id === (node.menuId || node.attrs?.menuId || reconciledProject.navigation?.activeMenuId)) || menus[0])
        : null;

      const vpGeoms = {};
      for (const vk of ["normal", "mobile", "wide", "xwide"]) {
        const useFallbackToNormal = vk !== "normal" && page?.emptyViews?.[vk] && node.presentIn.normal;
        const effectiveVk = useFallbackToNormal ? "normal" : vk;
        const pVs = parentNode ? parentNode.viewStates?.[effectiveVk] : null;
        const parentLayoutMode = pVs?.present ? (pVs.layout?.mode || "freeform") : "freeform";
        const parentWidth = pVs?.present ? (pVs.width || VIEWPORTS[effectiveVk].width) : VIEWPORTS[effectiveVk].width;
        const needsContainerContext = (node.children || []).some(
          c => c.viewStates?.[effectiveVk]?.unitMode === "cqi" || c.viewStates?.[effectiveVk]?.sizing?.widthMode === "cqi"
        );
        const rawVs = node.viewStates?.[effectiveVk];
        const effectiveVs = (rawVs && navMenu?.sticky && rawVs.positionMode !== "fixed")
          ? { ...rawVs, positionMode: "sticky" }
          : rawVs;
        const isVerticalNav = isNav && navMenu?.orientation === "vertical";
        vpGeoms[vk] = buildGeometryProps(node, effectiveVs, {
          parentLayoutMode,
          parentWidth,
          vpKey: effectiveVk,
          needsContainerContext,
          parentWidgetRole: parentNode?.widgetRole || "",
          isVerticalNav,
          allowHiddenModal: isModalTarget
        });
      }

      const base = vpGeoms.normal;
      // Avoid emitting natural `display` in `base` unless hidden (`none`) so component/layout classes dictate display cleanly
      const baseClean = { ...base };
      if (baseClean.display && baseClean.display !== "none" && node.kind !== "container" && node.type !== "button") {
        delete baseClean.display;
      } else if (baseClean.display === "block" && node.kind === "container" && (isNav || !node.viewStates?.normal?.layout?.mode || node.viewStates.normal.layout.mode === "freeform")) {
        delete baseClean.display;
      }

      const views = {
        mobile: diffGeometry(base, vpGeoms.mobile),
        wide: diffGeometry(base, vpGeoms.wide),
        xwide: diffGeometry(base, vpGeoms.xwide)
      };

      if (!node.presentIn.normal && node.presentIn.mobile && !views.mobile.display) {
        const mobLayout = node.viewStates?.mobile?.layout?.mode;
        views.mobile.display = isNav
          ? (navMenu?.orientation === "vertical" ? "flex" : "grid")
          : (node.kind === "container" ? resolveContainerNaturalDisplay(mobLayout) : (node.type === "button" ? "flex" : "block"));
      }

      return {
        ...node,
        isModalTarget,
        instanceId: sanitizeClassId(node.id),
        instanceClass,
        classRefs,
        instanceOverrides: { base: baseClean, views },
        children: node.children ? buildIrNodes(node.children, node, page, modalTargetIds) : undefined
      };
    });
  };

  const hasAnyStickyNav = (reconciledProject.navigation?.menus || []).some(m => m.sticky);
  let smoothScroll = false;

  const irPages = (reconciledProject.pages || []).map((page) => {
    if (page.smoothScroll !== false) smoothScroll = true;
    const bg = structuredClone(page.background || {});
    if (bg.image) bg.image = bundler.bundleUrl(bg.image, `${page.name}-bg`);

    const seo = structuredClone(page.seo || {});
    if (seo.ogImage) seo.ogImage = bundler.bundleUrl(seo.ogImage, `og-${page.name}`);
    if (seo.favicon) seo.favicon = bundler.bundleUrl(seo.favicon, `favicon-${page.name}`);

    const modalTargetIds = collectModalTargets(page.children);
    const children = buildIrNodes(page.children, null, page, modalTargetIds);
    const hasNavAcorn = children.some(
      c => (c.type === "nav" || c.widgetRole === "nav") && (c.viewStates?.normal?.visible !== false)
    );

    return {
      ...page,
      filename: pageFilenameMap.get(page.id) || "index.html",
      background: bg,
      seo,
      hasNavAcorn,
      children
    };
  });

  return {
    irVersion: 1,
    projectName: reconciledProject.projectName,
    smoothScroll,
    hasAnyStickyNav,
    googleFontsHref: tokens.googleFontsHref,
    tokens,
    styles: { classes },
    navigation: reconciledProject.navigation,
    customCode: reconciledProject.customCode,
    pages: irPages,
    assets: bundler.assets
  };
}
