import {
  DEFAULT_CHILD_SIZING,
  DEFAULT_CONTAINER_LAYOUT,
  VIEWPORTS,
  VP_ORDER
} from "../core/constants.js";
import {
  ensurePageMetadata,
  ensureProjectCustomCode,
  ensureProjectNavigation,
  ensureProjectTokens,
  getLeafHtmlChild,
  getPageAcorns,
  isLeafAcorn
} from "../core/schema.js";

const APPEARANCE_KEYS = [
  "fill", "color", "stroke", "borderWidth", "borderColor", "radius", "boxShadow", "shadow", "opacity",
  "backdropBlur", "filterBlur", "filterGrayscale", "gradientEnabled", "gradientStart",
  "gradientEnd", "gradientDir", "fontFamily", "fontSize", "fontWeight", "textAlign",
  "lineHeight", "letterSpacing", "objectFit", "objectPosition", "brightness", "contrast",
  "saturate", "backgroundImage", "backgroundSize", "backgroundPosition", "hoverEffect",
  "scrollReveal", "hoverState", "focusState", "transitionMs", "transitionEase", "overflow",
  "padTop", "padRight", "padBottom", "padLeft"
];

const ATTR_KEYS = [
  "href", "target", "downloadUrl", "placeholder", "required", "disabled",
  "options", "columns", "rows", "tableTheme", "buttonVariant", "icon",
  "onClickAction", "targetAcornId", "menuId", "headingLevel", "ariaLabel",
  "svgMarkup", "svgPreset", "beforeSrc", "afterSrc", "beforeLabel", "afterLabel",
  "items", "slides", "title", "price", "currency", "variants", "checkoutUrl", "widgetMeta"
];

function pickFields(source, keys) {
  const out = {};
  if (!source || typeof source !== "object") return out;
  for (const k of keys) {
    if (source[k] !== undefined) out[k] = structuredClone(source[k]);
  }
  return out;
}

function buildViewStateGeometry(node, htmlEl = null, isContainer = false) {
  if (!node) return { present: false, visible: false };
  const el = htmlEl || node;
  return {
    present: true,
    visible: node.visible !== false,
    x: Number(node.x ?? 0),
    y: Number(node.y ?? 0),
    width: Number(node.width ?? el.width ?? 120),
    height: Number(node.height ?? el.height ?? 32),
    zIndex: Number(node.zIndex ?? 1),
    rotation: Number(node.rotation ?? 0),
    opacity: node.opacity ?? 1,
    unitMode: node.unitMode || el.unitMode || "px",
    sizing: { ...DEFAULT_CHILD_SIZING, ...(node.sizing || {}) },
    widthPercent: node.widthPercent,
    minWidth: node.minWidth,
    maxWidth: node.maxWidth,
    minHeight: node.minHeight,
    maxHeight: node.maxHeight,
    aspectRatio: node.aspectRatio || "auto",
    gridColSpan: node.gridColSpan ? Number(node.gridColSpan) : 1,
    gridRowSpan: node.gridRowSpan ? Number(node.gridRowSpan) : 1,
    positionMode: node.positionMode || "flow",
    stickyTop: node.stickyTop,
    fixedAnchor: node.fixedAnchor || "bottom-right",
    ...(isContainer ? { layout: { ...DEFAULT_CONTAINER_LAYOUT, ...(node.layout || {}) } } : {})
  };
}

function indexSiblings(list, depthPath) {
  const entries = [];
  const keyCounts = new Map();
  (list || []).forEach((node, idx) => {
    const rawKey = node?.viewSyncId ? `vs:${node.viewSyncId}` : `path:${depthPath ? `${depthPath}.${idx}` : idx}`;
    const seen = keyCounts.get(rawKey) || 0;
    keyCounts.set(rawKey, seen + 1);
    const key = seen > 0 ? `${rawKey}#${seen}` : rawKey;
    entries.push({ key, node, idx });
  });
  return entries;
}

function reconcileNodeLists(listsByView, depthPath = "") {
  const indexedByView = {};
  const orderedKeys = [];
  const seenKeys = new Set();

  // Order keys with `normal` first, then `mobile`, `wide`, `xwide` so secondary-only nodes stay deterministic
  const orderScan = ["normal", "mobile", "wide", "xwide"];
  for (const vk of VP_ORDER) {
    const entries = indexSiblings(listsByView[vk] || [], depthPath);
    indexedByView[vk] = new Map(entries.map(e => [e.key, e]));
  }

  for (const vk of orderScan) {
    for (const [key] of indexedByView[vk]) {
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        orderedKeys.push(key);
      }
    }
  }

  return orderedKeys.map((key, outIdx) => {
    const byVp = {};
    for (const vk of VP_ORDER) {
      byVp[vk] = indexedByView[vk].get(key)?.node || null;
    }

    const presentIn = {
      mobile: Boolean(byVp.mobile),
      normal: Boolean(byVp.normal),
      wide: Boolean(byVp.wide),
      xwide: Boolean(byVp.xwide)
    };

    const primary = byVp.normal || byVp.mobile || byVp.wide || byVp.xwide;
    const htmlChild = getLeafHtmlChild(primary);
    const isContainer = Boolean(primary && primary.type === "group" && !htmlChild);
    const el = htmlChild || primary;

    const viewStates = {};
    for (const vk of VP_ORDER) {
      const vpNode = byVp[vk];
      const vpHtml = vpNode ? (getLeafHtmlChild(vpNode) || vpNode) : null;
      viewStates[vk] = buildViewStateGeometry(vpNode, vpHtml, isContainer);
    }

    // Merge wrapper + HTML element appearance and attributes, preferring leaf HTML properties when present
    const effects = {
      ...pickFields(primary, APPEARANCE_KEYS),
      ...(htmlChild ? pickFields(htmlChild, APPEARANCE_KEYS) : {})
    };
    const attrs = {
      ...pickFields(primary, ATTR_KEYS),
      ...(htmlChild ? pickFields(htmlChild, ATTR_KEYS) : {})
    };

    if (!isContainer) {
      return {
        kind: "leaf",
        matchKey: key,
        id: primary.id,
        viewSyncId: primary.viewSyncId || null,
        name: primary.name || el.name || el.type,
        type: el.type,
        linkTo: primary.linkTo || el.linkTo || null,
        widgetPart: primary.widgetPart || el.widgetPart || null,
        isGlobal: Boolean(primary.isGlobal),
        presentIn,
        text: el.text ?? null,
        src: el.src ?? null,
        alt: el.alt ?? "",
        attrs,
        effects,
        viewStates
      };
    }

    const childListsByView = {};
    for (const vk of VP_ORDER) {
      childListsByView[vk] = byVp[vk]?.children || [];
    }
    const nextPath = depthPath ? `${depthPath}.${outIdx}` : String(outIdx);

    return {
      kind: "container",
      matchKey: key,
      id: primary.id,
      viewSyncId: primary.viewSyncId || null,
      name: primary.name || "Container",
      type: "group",
      widgetRole: primary.widgetRole || "",
      menuId: primary.menuId || null,
      semanticTag: primary.semanticTag || "",
      targetDate: primary.targetDate || "",
      formAction: primary.formAction || "",
      formMethod: primary.formMethod || "POST",
      formSuccessMsg: primary.formSuccessMsg || "Thank you! Submission received.",
      linkTo: primary.linkTo || null,
      widgetPart: primary.widgetPart || null,
      isGlobal: Boolean(primary.isGlobal),
      ariaLabel: primary.ariaLabel || "",
      presentIn,
      attrs,
      effects,
      viewStates,
      children: reconcileNodeLists(childListsByView, nextPath)
    };
  });
}

function computeViewHeight(viewAcorn) {
  const children = viewAcorn?.children || [];
  const maxBottom = children.reduce(
    (max, c) => Math.max(max, Number(c.y || 0) + Number(c.height || 32) + 32),
    0
  );
  return Math.max(540, Number(viewAcorn?.height || 540), maxBottom);
}

/**
 * Stage 1 of the Oak Compiler:
 * Reconcile all 4 VIEW trees per PAGE into unified cross-VIEW trees, unwrapping
 * 1:1 Leaf ACORNs and recording `presentIn` per viewport.
 */
export function reconcileProject(project) {
  if (!project || typeof project !== "object") {
    throw new Error("reconcileProject requires a valid oak project object.");
  }
  const tokens = ensureProjectTokens(project);
  const navigation = ensureProjectNavigation(project);
  const customCode = ensureProjectCustomCode(project);
  const rawPages = getPageAcorns(project.root);

  const pages = rawPages.map((rawPage) => {
    ensurePageMetadata(rawPage);
    const viewsByKey = {};
    const listsByView = {};
    const emptyViews = {};
    const viewHeights = {};

    for (const vk of VP_ORDER) {
      const vpAcorn = (rawPage.children || []).find(v => v.viewKey === vk) || null;
      viewsByKey[vk] = vpAcorn;
      listsByView[vk] = vpAcorn?.children || [];
      emptyViews[vk] = !(vpAcorn?.children?.length);
      viewHeights[vk] = computeViewHeight(vpAcorn);
    }
    for (const vk of VP_ORDER) {
      if (vk !== "normal" && emptyViews[vk]) {
        viewHeights[vk] = viewHeights.normal;
      }
    }

    const children = reconcileNodeLists(listsByView, "");

    return {
      id: rawPage.id,
      name: rawPage.name || "Page",
      slug: rawPage.slug || "",
      maxWidth: rawPage.maxWidth || "100%",
      padding: Number(rawPage.padding || 0),
      overflowX: rawPage.overflowX || "hidden",
      smoothScroll: rawPage.smoothScroll !== false,
      background: structuredClone(rawPage.background || {}),
      typography: structuredClone(rawPage.typography || {}),
      seo: structuredClone(rawPage.seo || {}),
      customCode: structuredClone(rawPage.customCode || { head: "", body: "" }),
      viewportWidths: Object.fromEntries(VP_ORDER.map(vk => [vk, VIEWPORTS[vk].width])),
      viewHeights,
      emptyViews,
      children
    };
  });

  return {
    projectName: project.name || "oak Site",
    tokens: structuredClone(tokens),
    navigation: structuredClone(navigation),
    customCode: structuredClone(customCode),
    pages
  };
}
