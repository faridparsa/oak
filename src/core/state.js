import {
  COMPOSITE_EDITABLE_TYPES,
  DEFAULT_CHILD_SIZING,
  DEFAULT_CONTAINER_LAYOUT,
  DEFAULT_RULER_ENABLED,
  DEFAULT_VIEW_HEIGHT,
  DEFAULT_VIEWPORT,
  GRID_SIZE,
  VIEWPORTS,
  VP_ORDER
} from "./constants.js";
import {
  addPageAcornToProject,
  createContainerAcorn,
  createDefaultOakProject,
  createHtmlElementNode,
  createId,
  deletePageAcornFromProject,
  duplicatePageAcornInProject,
  ensurePageMetadata,
  ensureProjectCustomCode,
  ensureProjectNavigation,
  ensureProjectTokens,
  ensureRootGuides,
  findAcornById,
  getFlatContentNodes,
  getLeafHtmlChild,
  getPageAcorns,
  getScopeAcorn,
  getViewAcorn,
  isLeafAcorn,
  layoutContainerChildrenForWidth,
  linkAcornTree,
  reflowContainerChildren,
  reconcileNavContainerChildren,
  setAcornBox,
  syncAutoMenusWithPages,
  syncLeafChildSize,
  wrapInLeafAcorn
} from "./schema.js";

export { layoutContainerChildrenForWidth, reflowContainerChildren };

/** Snap a value to the 16px grid when snap is active and Alt bypass is not pressed. */
export function snapValue(val, snapActive, altBypass = false, min = 0) {
  const rounded = Math.round(val);
  if (!snapActive || altBypass) return Math.max(min, rounded);
  return Math.max(min, Math.round(rounded / GRID_SIZE) * GRID_SIZE);
}

/**
 * Compute smart alignment guides and snapped `{ x, y }` against canvas edges/center,
 * sibling Acorns, and active VIEW horizontal/vertical ruler guides.
 */
export function computeSmartGuides(movingId, box, layers, canvasW, canvasH, snapEnabled = true, viewGuides = null) {
  const mL = box.x;
  const mR = box.x + box.width;
  const mCx = box.x + box.width / 2;
  const mT = box.y;
  const mB = box.y + box.height;
  const mCy = box.y + box.height / 2;
  const snapDist = snapEnabled ? 8 : 6;

  const vTargets = [0, canvasW / 2, canvasW];
  const hTargets = [0, canvasH / 2, canvasH];
  if (viewGuides) {
    for (const vx of viewGuides.v || []) if (Number.isFinite(Number(vx))) vTargets.push(Number(vx));
    for (const hy of viewGuides.h || []) if (Number.isFinite(Number(hy))) hTargets.push(Number(hy));
  }
  for (const o of layers || []) {
    if (o.id === movingId || o.visible === false) continue;
    const od = o._display || o;
    vTargets.push(od.x, od.x + od.width, od.x + od.width / 2);
    hTargets.push(od.y, od.y + od.height, od.y + od.height / 2);
  }

  let snappedX = null;
  let bestDx = snapDist + 1;
  let matchV = [];
  for (const v of vTargets) {
    for (const [m, off] of [[mL, 0], [mR, -box.width], [mCx, -box.width / 2]]) {
      const diff = Math.abs(m - v);
      if (diff <= snapDist) {
        if (diff < bestDx) {
          bestDx = diff;
          snappedX = Math.round(v + off);
          matchV = [v];
        } else if (Math.abs(diff - bestDx) < 0.5) {
          matchV.push(v);
        }
      }
    }
  }

  let snappedY = null;
  let bestDy = snapDist + 1;
  let matchH = [];
  for (const v of hTargets) {
    for (const [m, off] of [[mT, 0], [mB, -box.height], [mCy, -box.height / 2]]) {
      const diff = Math.abs(m - v);
      if (diff <= snapDist) {
        if (diff < bestDy) {
          bestDy = diff;
          snappedY = Math.round(v + off);
          matchH = [v];
        } else if (Math.abs(diff - bestDy) < 0.5) {
          matchH.push(v);
        }
      }
    }
  }

  return {
    x: snappedX !== null ? snappedX : box.x,
    y: snappedY !== null ? snappedY : box.y,
    verticalGuides: [...new Set(matchV)],
    horizontalGuides: [...new Set(matchH)]
  };
}

/** Find the containing array + index of a node ID within a recursive layer list. */
export function findContainerList(id, list) {
  const idx = (list || []).findIndex(x => x.id === id);
  if (idx !== -1) return { list, idx };
  for (const item of list || []) {
    if (item.type === "group" && Array.isArray(item.children)) {
      const sub = findContainerList(id, item.children);
      if (sub) return sub;
    }
  }
  return null;
}

/** Recursively sync zIndex values from array order across a tree. */
export function syncZIndices(list) {
  (list || []).forEach((item, i) => {
    item.zIndex = i + 1;
    if (Array.isArray(item.children) && item.children.length > 0) {
      syncZIndices(item.children);
    }
  });
}

/**
 * Infer CSS responsive rule for a single Acorn across all 4 VIEWs of a PAGE.
 */
export function inferAcornResponsiveRule(layer, page) {
  const samples = VP_ORDER.map(vp => {
    const pw = VIEWPORTS[vp].width;
    const vAcorn = page ? getViewAcorn(page, vp) : null;
    const match = vAcorn
      ? (vAcorn.children || []).find(c => (layer.viewSyncId && c.viewSyncId === layer.viewSyncId) || c.id === layer.id)
      : null;
    const b = match || layer;
    const x = b.x || 0;
    const y = b.y || 0;
    const width = b.width || 120;
    const height = b.height || 32;
    return { vp, pw, x, y, width, height, visible: b.visible !== false, rm: pw - (x + width) };
  });

  const visSamples = samples.filter(s => s.visible);
  const hiddenVps = samples.filter(s => !s.visible).map(s => s.vp);
  const visRule = hiddenVps.length === 0
    ? "Always visible"
    : (hiddenVps.includes("mobile") && visSamples.length >= 2 ? "Hidden on Mobile" : "Hidden in: " + hiddenVps.join(", "));

  if (visSamples.length === 0) {
    return { samples, visRule, widthRule: "Hidden everywhere", anchorRule: "—", aspectLocked: false, css: "/* hidden */ display: none;" };
  }

  const edgeToEdge = visSamples.every(s => s.x <= 14 && s.rm <= 14);
  const ws = visSamples.map(s => s.width);
  const wSpan = Math.max(...ws) - Math.min(...ws);
  const avgW = Math.round(ws.reduce((a, b) => a + b, 0) / ws.length);
  const lmConst = Math.max(...visSamples.map(s => s.x)) - Math.min(...visSamples.map(s => s.x)) <= 12;
  const rmConst = Math.max(...visSamples.map(s => s.rm)) - Math.min(...visSamples.map(s => s.rm)) <= 12;
  const centered = visSamples.every(s => Math.abs(s.x - s.rm) <= 16);
  const ratios = visSamples.map(s => s.width / Math.max(1, s.height));
  const aspectLocked = (Math.max(...ratios) - Math.min(...ratios)) <= 0.08 && wSpan > 20;

  let widthRule = `clamp(${(Math.min(...ws) / 16).toFixed(2)}rem, ${Math.round((avgW / 960) * 100)}cqi, ${(Math.max(...ws) / 16).toFixed(2)}rem)`;
  const cssParts = [];
  if (layer.type === "group" && !isLeafAcorn(layer)) {
    const lm = layer.layout?.mode || "freeform";
    cssParts.push("container-type: inline-size;");
    if (lm === "flex-row" || lm === "flex-col") {
      cssParts.push(`display: flex; flex-direction: ${lm === "flex-col" ? "column" : "row"}; gap: ${((layer.layout?.gap ?? 12) / 16).toFixed(2)}rem;`);
    } else if (lm === "grid") {
      cssParts.push(`display: grid; grid-template-columns: repeat(${layer.layout?.gridCols || 2}, minmax(0, 1fr)); gap: ${((layer.layout?.gap ?? 12) / 16).toFixed(2)}rem;`);
    }
  }
  if (edgeToEdge) {
    widthRule = "100% (edge-to-edge)";
    cssParts.push("width: 100%;");
  } else if (lmConst && rmConst && visSamples.length >= 2) {
    const inset = Math.round(visSamples[0].x + visSamples[0].rm);
    widthRule = `calc(100% - ${(inset / 16).toFixed(2)}rem)`;
    cssParts.push(`width: calc(100% - ${(inset / 16).toFixed(2)}rem);`);
  } else if (wSpan <= 8) {
    widthRule = `min(100%, ${avgW}px)`;
    cssParts.push(`width: min(100%, ${(avgW / 16).toFixed(2)}rem);`);
  } else {
    cssParts.push(`width: ${widthRule};`);
  }

  let anchorRule = "Proportional X";
  if (edgeToEdge) {
    anchorRule = "Full-bleed";
  } else if (centered) {
    anchorRule = "Centered";
    cssParts.push("margin-inline: auto;");
  } else if (rmConst && !lmConst) {
    anchorRule = `Pinned Right (${Math.round(visSamples[0].rm)}px)`;
    cssParts.push(`margin-left: auto; margin-right: ${Math.round(visSamples[0].rm)}px;`);
  } else if (lmConst) {
    anchorRule = `Pinned Left (${Math.round(visSamples[0].x)}px)`;
    cssParts.push(`margin-left: ${Math.round(visSamples[0].x)}px;`);
  }

  if (aspectLocked) cssParts.push(`aspect-ratio: ${visSamples[0].width} / ${visSamples[0].height};`);
  if (hiddenVps.includes("mobile")) cssParts.push("@media (max-width: 767px) { display: none; }");

  return { samples, visRule, widthRule, anchorRule, aspectLocked, css: cssParts.join(" ") };
}

const NON_LAYOUT_ACORN_KEYS = new Set([
  "name", "opacity", "linkTo", "unitMode", "overflow", "boxShadow",
  "borderWidth", "borderColor", "fill", "radius", "layout", "sizing", "widthPercent",
  "hoverEffect", "scrollReveal", "isGlobal", "globalId", "formAction", "formMethod", "formSuccessMsg",
  "widgetRole", "menuId", "widgetMeta", "targetDate", "backgroundImage", "backgroundSize", "backgroundPosition",
  "hoverState", "focusState", "transitionMs", "transitionEase", "backdropBlur", "filterBlur", "filterGrayscale",
  "gradientEnabled", "gradientStart", "gradientEnd", "gradientDir",
  "padTop", "padRight", "padBottom", "padLeft",
  "positionMode", "stickyTop", "fixedAnchor",
  "minWidth", "maxWidth", "minHeight", "maxHeight", "aspectRatio", "gridColSpan", "gridRowSpan",
  "headingLevel", "semanticTag", "ariaLabel", "targetAcornId"
]);
const NON_LAYOUT_HTML_KEYS = new Set([
  "name", "text", "placeholder", "fontFamily", "fontSize", "fontWeight",
  "textAlign", "lineHeight", "letterSpacing", "color", "fill", "stroke",
  "borderWidth", "borderColor", "radius", "boxShadow", "overflow", "opacity",
  "src", "alt", "objectFit", "objectPosition", "onClickAction", "caption",
  "href", "target", "downloadUrl", "required", "disabled", "menuId",
  "brightness", "contrast", "saturate", "shadow", "linkTo", "columns", "rows",
  "hoverEffect", "scrollReveal", "items", "beforeSrc", "afterSrc", "beforeLabel", "afterLabel",
  "slides", "title", "price", "currency", "variants", "checkoutUrl",
  "buttonVariant", "icon", "tableTheme", "options",
  "hoverState", "focusState", "transitionMs", "transitionEase", "backdropBlur", "filterBlur", "filterGrayscale",
  "gradientEnabled", "gradientStart", "gradientEnd", "gradientDir",
  "headingLevel", "ariaLabel", "targetAcornId", "svgPreset", "svgMarkup"
]);

const STYLE_COPY_KEYS = [
  "fill", "color", "fontFamily", "fontSize", "fontWeight", "textAlign",
  "lineHeight", "letterSpacing", "borderWidth", "borderColor", "radius",
  "boxShadow", "opacity", "overflow", "hoverEffect", "scrollReveal",
  "buttonVariant", "tableTheme", "hoverState", "focusState", "transitionMs", "transitionEase",
  "backdropBlur", "filterBlur", "filterGrayscale", "gradientEnabled", "gradientStart", "gradientEnd", "gradientDir"
];

/**
 * Create a self-contained StudioState controller managing project tree, selection, history,
 * multi-view sync, components, and auto-save notifications.
 */
export function createStudioState(initialProject = null, onChange = null) {
  let project = initialProject || createDefaultOakProject();
  ensureProjectNavigation(project);
  ensureProjectTokens(project);
  ensureProjectCustomCode(project);
  const initialPage = getPageAcorns(project.root)[0];

  const state = {
    get project() { return project; },
    get root() { return project.root; },
    get pages() { return getPageAcorns(project.root); },
    get components() { return project.components; },
    get navigation() { return ensureProjectNavigation(project); },
    currentViewport: project.settings?.currentViewport || DEFAULT_VIEWPORT,
    pageExpandMode: "scroll",
    activeTool: "select",
    pendingElementType: null,
    pendingElementOverrides: null,
    showGrid: project.settings?.showGrid !== false,
    snapEnabled: project.settings?.snapEnabled !== false,
    rulerEnabled: Boolean(project.settings?.rulerEnabled ?? DEFAULT_RULER_ENABLED),
    selectedIds: [],
    focusStack: initialPage ? [initialPage.id] : [],
    zoom: 1,
    panX: 0,
    panY: 0,
    fgColor: "#2563eb",
    bgColor: "#ffffff",
    leftTab: "layers",
    rightTab: "properties",
    copiedStyle: null,
    copiedPageStyle: null,
    historyStates: [],
    historyIdx: 0,
    lastFocusOrigin: { xPct: 50, yPct: 50 }
  };

  function getCurrentPageAcorn() {
    if (state.focusStack.length === 0) return null;
    return state.pages.find(p => p.id === state.focusStack[0]) || null;
  }

  function getCurrentScopeAcorn() {
    return getScopeAcorn(project.root, state.focusStack, state.currentViewport);
  }

  function getLayers() {
    const sc = getCurrentScopeAcorn();
    if (!sc) return [];
    sc.children = sc.children || [];
    return sc.children;
  }

  function setLayers(val) {
    const sc = getCurrentScopeAcorn();
    if (!sc) return;
    sc.children = val;
    sc.children.forEach(c => linkAcornTree(c, sc.id));
  }

  function findLayerById(id) {
    return findAcornById(id, getLayers());
  }

  function findNodeInActiveView(id) {
    if (!id) return null;
    const direct = findLayerById(id);
    if (direct) return direct;
    const pg = getCurrentPageAcorn();
    const view = pg ? getViewAcorn(pg, state.currentViewport) : null;
    if (!view) return null;
    if (view.id === id) return view;
    return findAcornById(id, view.children || []);
  }

  function resolveAcornRef(acornOrId) {
    if (!acornOrId) return null;
    return typeof acornOrId === "string" ? findNodeInActiveView(acornOrId) : acornOrId;
  }

  function snapshotProjectSettings() {
    project.settings = {
      currentViewport: state.currentViewport,
      rulerEnabled: state.rulerEnabled,
      showGrid: state.showGrid,
      snapEnabled: state.snapEnabled
    };
  }

  function notify(reason = "update") {
    if (reason === "navigation") {
      reconcileNavContainerChildren(project, null, state.fgColor);
    }
    snapshotProjectSettings();
    if (onChange) onChange(reason, state);
  }

  function resetHistory(label = "Initial Canvas") {
    state.historyStates = [{ label, data: JSON.stringify(getLayers()) }];
    state.historyIdx = 0;
  }

  function recordHistory(label) {
    state.historyStates.splice(state.historyIdx + 1);
    state.historyStates.push({ label, data: JSON.stringify(getLayers()) });
    if (state.historyStates.length > 30) state.historyStates.shift();
    state.historyIdx = state.historyStates.length - 1;
    notify("history");
  }

  function jumpHistory(idx) {
    if (idx < 0 || idx >= state.historyStates.length) return false;
    state.historyIdx = idx;
    setLayers(JSON.parse(state.historyStates[idx].data));
    state.selectedIds = [];
    notify("history-jump");
    return true;
  }

  function loadProject(nextProject) {
    project = nextProject;
    ensureRootGuides(project.root);
    ensureProjectNavigation(project);
    ensureProjectTokens(project);
    ensureProjectCustomCode(project);
    reconcileNavContainerChildren(project, null, project.tokens?.primaryColor || "#2563eb");
    const firstPage = getPageAcorns(project.root)[0];
    state.currentViewport = project.settings?.currentViewport || DEFAULT_VIEWPORT;
    state.rulerEnabled = Boolean(project.settings?.rulerEnabled ?? DEFAULT_RULER_ENABLED);
    state.showGrid = project.settings?.showGrid !== false;
    state.snapEnabled = project.settings?.snapEnabled !== false;
    state.focusStack = firstPage ? [firstPage.id] : [];
    state.selectedIds = [];
    state.pendingElementType = null;
    state.activeTool = "select";
    resetHistory("Loaded Project");
    notify("load");
  }

  function clampGlobalFooterY(node, srcView, tgtView) {
    if (!node || !tgtView) return;
    const isFooter = node.semanticTag === "footer" || node.widgetPart === "footer" || /\bfooter\b/i.test(node.name || "");
    if (!isFooter) return;
    const h = Number(node.height) || 64;
    const tgtH = Number(tgtView.height) || DEFAULT_VIEW_HEIGHT;
    const srcH = Number(srcView?.height) || tgtH;
    const srcBottomGap = Math.max(0, srcH - ((Number(node.y) || 0) + h));
    node.y = srcBottomGap <= 160
      ? Math.max(0, tgtH - h - srcBottomGap)
      : Math.min(Math.max(0, Number(node.y) || 0), Math.max(0, tgtH - h));
  }

  function syncAddAcornToOtherViews(sourceAcorn, sourceParent) {
    const page = getCurrentPageAcorn();
    if (!page || !sourceAcorn.viewSyncId) return;
    const srcW = VIEWPORTS[state.currentViewport].width;
    for (const vk of VP_ORDER) {
      if (vk === state.currentViewport) continue;
      const tgtView = getViewAcorn(page, vk);
      if (!tgtView) continue;
      let tgtParent = tgtView;
      if (sourceParent && sourceParent.type !== "view") {
        const walkFind = (list) => {
          for (const item of list || []) {
            if ((sourceParent.viewSyncId && item.viewSyncId === sourceParent.viewSyncId) || item.id === sourceParent.id) return item;
            const f = walkFind(item.children);
            if (f) return f;
          }
          return null;
        };
        tgtParent = walkFind(tgtView.children) || tgtView;
      }
      const clone = JSON.parse(JSON.stringify(sourceAcorn));
      const assignIds = (node, pId) => {
        node.id = createId(`acorn_${vk}`);
        node.parentId = pId;
        node.children = node.children || [];
        node.children.forEach(ch => assignIds(ch, node.id));
      };
      assignIds(clone, tgtParent.id);
      const tgtW = VIEWPORTS[vk].width;
      const srcView = getViewAcorn(page, state.currentViewport);
      const srcParentW = (!sourceParent || sourceParent === srcView) ? srcW : (sourceParent.width || srcW);
      const tgtParentW = tgtParent === tgtView ? tgtW : (tgtParent.width || tgtW);
      const oldCloneW = sourceAcorn.width || 160;
      const sx = tgtParentW / srcParentW;
      const isNarrowing = tgtParentW < srcParentW;

      if (isNarrowing) {
        const pad = tgtParent === tgtView ? 16 : 12;
        clone.x = pad;
        clone.width = Math.min(Math.max(1, tgtParentW - pad * 2), Math.max(tgtParent === tgtView ? 120 : 16, Math.round(oldCloneW * sx)));
      } else {
        clone.x = Math.round((sourceAcorn.x || 0) * sx);
        clone.width = Math.round(oldCloneW * sx);
      }

      if (clone.type === "group" && !isLeafAcorn(clone)) {
        if ((clone.layout?.mode || "freeform") === "freeform") {
          layoutContainerChildrenForWidth(clone, oldCloneW, clone.width, isNarrowing);
        } else {
          reflowContainerChildren(clone, oldCloneW, clone.height);
        }
      } else {
        syncLeafChildSize(clone);
      }
      if (clone.isGlobal && tgtParent === tgtView) {
        clampGlobalFooterY(clone, srcView, tgtView);
      }
      tgtParent.children = tgtParent.children || [];
      tgtParent.children.push(clone);
      if (tgtParent !== tgtView && tgtParent.type === "group" && !isLeafAcorn(tgtParent) && (tgtParent.layout?.mode || "freeform") !== "freeform") {
        reflowContainerChildren(tgtParent);
      }
    }
  }

  function syncNonLayoutToOtherViews(sourceAcorn) {
    const page = getCurrentPageAcorn();
    if (!page || !sourceAcorn || !sourceAcorn.viewSyncId) return false;

    const findByViewSyncId = (list, vsId) => {
      for (const item of list || []) {
        if (item.viewSyncId === vsId) return item;
        if (Array.isArray(item.children) && item.children.length > 0) {
          const found = findByViewSyncId(item.children, vsId);
          if (found) return found;
        }
      }
      return null;
    };

    const srcLeaf = getLeafHtmlChild(sourceAcorn);
    let syncedCount = 0;

    for (const vk of VP_ORDER) {
      if (vk === state.currentViewport) continue;
      const view = getViewAcorn(page, vk);
      if (!view) continue;
      const match = findByViewSyncId(view.children, sourceAcorn.viewSyncId);
      if (!match) continue;

      for (const key of NON_LAYOUT_ACORN_KEYS) {
        if (sourceAcorn[key] !== undefined) {
          match[key] = structuredClone(sourceAcorn[key]);
        } else {
          delete match[key];
        }
      }
      if (match.type === "group" && !isLeafAcorn(match) && match.layout?.mode && match.layout.mode !== "freeform") {
        reflowContainerChildren(match);
      }

      const tgtLeaf = getLeafHtmlChild(match);
      const srcHtml = srcLeaf || (!isLeafAcorn(sourceAcorn) && sourceAcorn.type !== "group" ? sourceAcorn : null);
      const tgtHtml = tgtLeaf || (!isLeafAcorn(match) && match.type !== "group" ? match : null);
      if (srcHtml && tgtHtml) {
        for (const key of NON_LAYOUT_HTML_KEYS) {
          if (srcHtml[key] !== undefined) {
            tgtHtml[key] = structuredClone(srcHtml[key]);
          } else {
            delete tgtHtml[key];
          }
        }
      }
      syncedCount += 1;
    }

    return syncedCount > 0;
  }

  function findParentContainerForId(id, list = getLayers(), parent = null) {
    for (const item of list || []) {
      if (item.id === id) return parent;
      if (item.type === "group" && Array.isArray(item.children)) {
        const found = findParentContainerForId(id, item.children, item);
        if (found) return found;
      }
    }
    return null;
  }

  function syncGlobalAcornAcrossPages(sourceAcorn) {
    if (!sourceAcorn || !sourceAcorn.isGlobal) return false;
    if (!sourceAcorn.globalId) sourceAcorn.globalId = createId("global");
    const curPage = getCurrentPageAcorn();
    const curVp = state.currentViewport;
    const srcView = curPage ? getViewAcorn(curPage, curVp) : null;

    for (const page of state.pages) {
      if (curPage && page.id === curPage.id) continue;
      const tgtView = getViewAcorn(page, curVp);
      if (!tgtView) continue;
      tgtView.children = tgtView.children || [];
      const existing = tgtView.children.find(c => c.globalId === sourceAcorn.globalId);
      if (existing) {
        const keepId = existing.id;
        const keepParent = existing.parentId;
        const keepVs = existing.viewSyncId;
        Object.assign(existing, JSON.parse(JSON.stringify(sourceAcorn)));
        existing.id = keepId;
        existing.viewSyncId = keepVs;
        clampGlobalFooterY(existing, srcView, tgtView);
        linkAcornTree(existing, keepParent);
        syncLeafChildSize(existing);
      } else {
        const clone = JSON.parse(JSON.stringify(sourceAcorn));
        const assignIds = (node, pId) => {
          node.id = createId("acorn_global");
          node.parentId = pId;
          node.viewSyncId = createId("vs");
          node.children = node.children || [];
          node.children.forEach(ch => assignIds(ch, node.id));
        };
        assignIds(clone, tgtView.id);
        clampGlobalFooterY(clone, srcView, tgtView);
        syncLeafChildSize(clone);
        tgtView.children.push(clone);
        const prevPage = curPage;
        const prevStack = [...state.focusStack];
        state.focusStack = [page.id];
        syncAddAcornToOtherViews(clone, tgtView);
        state.focusStack = prevStack;
        void prevPage;
      }
    }
    return true;
  }

  function updateAcornProp(acorn, key, value) {
    if (!acorn) return false;
    if (key === "isGlobal" && value && !acorn.globalId) {
      acorn.globalId = createId("global");
    }
    setAcornBox(acorn, { [key]: value });
    if (key === "width" || key === "height" || key === "sizing" || key === "widthPercent") {
      const parentContainer = findParentContainerForId(acorn.id);
      if (parentContainer && (parentContainer.layout?.mode || "freeform") !== "freeform") {
        reflowContainerChildren(parentContainer);
      }
    }
    if (NON_LAYOUT_ACORN_KEYS.has(key)) {
      syncNonLayoutToOtherViews(acorn);
    }
    if (acorn.syncId) syncComponentInstances(acorn);
    if (acorn.isGlobal) syncGlobalAcornAcrossPages(acorn);
    notify("prop");
    return true;
  }

  function updateContainerLayout(acorn, layoutPatch) {
    if (!acorn || acorn.type !== "group" || isLeafAcorn(acorn)) return false;
    acorn.layout = { ...DEFAULT_CONTAINER_LAYOUT, ...(acorn.layout || {}), ...layoutPatch };
    reflowContainerChildren(acorn);
    syncNonLayoutToOtherViews(acorn);
    if (acorn.syncId) syncComponentInstances(acorn);
    recordHistory(`Updated ${acorn.name} layout`);
    return true;
  }

  function updateChildSizing(acorn, sizingPatch, widthPercent = undefined) {
    if (!acorn) return false;
    acorn.sizing = { ...DEFAULT_CHILD_SIZING, ...(acorn.sizing || {}), ...sizingPatch };
    if (widthPercent !== undefined) acorn.widthPercent = Number(widthPercent) || 50;
    const parentContainer = findParentContainerForId(acorn.id);
    if (parentContainer) {
      reflowContainerChildren(parentContainer);
    }
    syncNonLayoutToOtherViews(acorn);
    if (acorn.syncId) syncComponentInstances(acorn);
    notify("sizing");
    return true;
  }

  function addNavPreset(preset = "top-bar") {
    const sc = getCurrentScopeAcorn();
    if (!sc) return null;
    const nav = ensureProjectNavigation(project);
    const activeMenu = nav.menus.find(m => m.id === nav.activeMenuId) || nav.menus[0];
    const vw = getActiveCanvasDimensions().width;
    let opts = { x: 0, y: 0, width: vw, height: 56, isClick: false, overrides: { menuId: activeMenu.id, name: "Top Navbar" } };
    if (preset === "sidebar") {
      let sidebarMenu = nav.menus.find(m => m.id === "nav_sidebar" || m.orientation === "vertical");
      if (!sidebarMenu) {
        const clonedItems = (activeMenu.items || []).map((it, idx) => ({
          id: createId(`nav_sb_${idx}`),
          label: it.label,
          linkTo: it.linkTo || "",
          href: it.href || "",
          children: Array.isArray(it.children) ? JSON.parse(JSON.stringify(it.children)) : []
        }));
        sidebarMenu = {
          id: "nav_sidebar",
          name: "Sidebar Menu",
          orientation: "vertical",
          sticky: false,
          autoSyncPages: Boolean(activeMenu.autoSyncPages),
          includeThemeToggle: false,
          mobileMode: "dots",
          collapseAt: 768,
          includeSearch: false,
          searchPlaceholder: "Search...",
          mobileCtaPlacement: "header",
          brandLabel: activeMenu.brandLabel || "oak Site",
          cta: { label: "", linkTo: "", href: "" },
          items: clonedItems
        };
        nav.menus.push(sidebarMenu);
      }
      opts = { x: 0, y: 0, width: 224, height: 480, isClick: false, overrides: { menuId: sidebarMenu.id, name: "Sidebar Nav" } };
    } else if (preset === "footer") {
      opts = { x: 0, y: Math.max(0, getActiveCanvasDimensions().height - 64), width: vw, height: 64, isClick: false, overrides: { menuId: activeMenu.id, name: "Footer Nav" } };
    }
    return addHtmlElementAcorn("nav", opts);
  }

  function updateHtmlProp(acorn, key, value) {
    if (!acorn) return false;
    const htmlTarget = getLeafHtmlChild(acorn) || acorn;
    htmlTarget[key] = value;
    if (NON_LAYOUT_HTML_KEYS.has(key)) {
      syncNonLayoutToOtherViews(acorn);
    }
    if (acorn.syncId) syncComponentInstances(acorn);
    if (acorn.isGlobal) syncGlobalAcornAcrossPages(acorn);
    notify("html-prop");
    return true;
  }

  function copySelectedStyle() {
    if (state.selectedIds.length !== 1) return null;
    const l = findLayerById(state.selectedIds[0]);
    if (!l) return null;
    const target = getLeafHtmlChild(l) || l;
    const style = {};
    for (const k of STYLE_COPY_KEYS) {
      if (target[k] !== undefined) style[k] = structuredClone(target[k]);
      else if (l[k] !== undefined) style[k] = structuredClone(l[k]);
    }
    state.copiedStyle = style;
    return style;
  }

  function pasteStyleToSelected() {
    if (!state.copiedStyle || state.selectedIds.length === 0) return false;
    let applied = false;
    for (const id of state.selectedIds) {
      const l = findLayerById(id);
      if (!l) continue;
      const target = getLeafHtmlChild(l) || l;
      for (const [k, v] of Object.entries(state.copiedStyle)) {
        if (["opacity", "overflow", "hoverEffect", "scrollReveal"].includes(k)) {
          l[k] = structuredClone(v);
        } else {
          target[k] = structuredClone(v);
        }
      }
      syncNonLayoutToOtherViews(l);
      if (l.syncId) syncComponentInstances(l);
      if (l.isGlobal) syncGlobalAcornAcrossPages(l);
      applied = true;
    }
    if (applied) recordHistory("Pasted Style");
    return applied;
  }

  function renameAcorn(id, newName) {
    const l = findNodeInActiveView(id);
    const trimmed = String(newName || "").trim();
    if (!l || !trimmed || l.name === trimmed) return false;
    l.name = trimmed;
    syncNonLayoutToOtherViews(l);
    if (l.syncId) syncComponentInstances(l);
    recordHistory(`Renamed ${trimmed}`);
    return true;
  }

  function syncDeleteAcornAcrossViews(removedList) {
    const page = getCurrentPageAcorn();
    if (!page || !removedList.length) return;
    const vsIds = new Set(removedList.map(r => r.viewSyncId).filter(Boolean));
    const rawIds = new Set(removedList.map(r => r.id));
    const filterRec = (list) => (list || [])
      .filter(item => !vsIds.has(item.viewSyncId) && !rawIds.has(item.id))
      .map(item => {
        item.children = filterRec(item.children);
        return item;
      });
    for (const vk of VP_ORDER) {
      if (vk === state.currentViewport) continue;
      const v = getViewAcorn(page, vk);
      if (v) v.children = filterRec(v.children);
    }
  }

  function mergeSyncedNode(targetNode, sourceNode, parentId) {
    const keep = {
      id: targetNode.id,
      parentId,
      viewSyncId: targetNode.viewSyncId,
      x: targetNode.x,
      y: targetNode.y,
      width: targetNode.width,
      height: targetNode.height,
      zIndex: targetNode.zIndex,
      rotation: targetNode.rotation,
      sizing: targetNode.sizing !== undefined ? structuredClone(targetNode.sizing) : undefined,
      widthPercent: targetNode.widthPercent,
      unitMode: targetNode.unitMode
    };
    const oldChildren = Array.isArray(targetNode.children) ? targetNode.children : [];
    const clonedSrc = JSON.parse(JSON.stringify(sourceNode));
    const nextChildren = Array.isArray(clonedSrc.children) ? clonedSrc.children : [];

    Object.assign(targetNode, clonedSrc);
    targetNode.id = keep.id;
    targetNode.parentId = keep.parentId;
    if (keep.viewSyncId) targetNode.viewSyncId = keep.viewSyncId;
    if (keep.x !== undefined) targetNode.x = keep.x;
    if (keep.y !== undefined) targetNode.y = keep.y;
    if (keep.width !== undefined) targetNode.width = keep.width;
    if (keep.height !== undefined) targetNode.height = keep.height;
    if (keep.zIndex !== undefined) targetNode.zIndex = keep.zIndex;
    if (keep.rotation !== undefined) targetNode.rotation = keep.rotation;
    if (keep.sizing !== undefined) targetNode.sizing = keep.sizing;
    if (keep.widthPercent !== undefined) targetNode.widthPercent = keep.widthPercent;
    if (keep.unitMode !== undefined) targetNode.unitMode = keep.unitMode;

    if (nextChildren.length > 0 && oldChildren.length > 0 && !isLeafAcorn(clonedSrc)) {
      const usedOld = new Set();
      targetNode.children = nextChildren.map((srcChild, idx) => {
        let match = null;
        if (srcChild.widgetPart) {
          match = oldChildren.find(oc => !usedOld.has(oc) && oc.widgetPart === srcChild.widgetPart);
        }
        if (!match && srcChild.viewSyncId) {
          match = oldChildren.find(oc => !usedOld.has(oc) && oc.viewSyncId === srcChild.viewSyncId);
        }
        if (!match && idx < oldChildren.length && !usedOld.has(oldChildren[idx])) {
          match = oldChildren[idx];
        }
        if (match) {
          usedOld.add(match);
          return mergeSyncedNode(match, srcChild, targetNode.id);
        }
        const assignFresh = (n, pId) => {
          n.id = createId("acorn");
          n.parentId = pId;
          n.children = (n.children || []).map(ch => assignFresh(ch, n.id));
          return n;
        };
        return assignFresh(srcChild, targetNode.id);
      });
    } else if (isLeafAcorn(clonedSrc) && oldChildren.length === 1 && targetNode.children?.length === 1) {
      targetNode.children[0].id = oldChildren[0].id;
    }

    linkAcornTree(targetNode, parentId);
    syncLeafChildSize(targetNode);
    return targetNode;
  }

  function syncComponentInstances(source) {
    if (!source || !source.syncId || source.syncEnabled === false) return;
    const walk = (list, parentId) => {
      for (const item of list || []) {
        if (item.id !== source.id && item.syncId === source.syncId && item.syncEnabled !== false) {
          mergeSyncedNode(item, source, parentId);
        } else if (item.children) {
          walk(item.children, item.id);
        }
      }
    };
    state.pages.forEach(p => walk(p.children, p.id));
    const tplIdx = project.components.findIndex(c => c.syncId === source.syncId);
    if (tplIdx !== -1) project.components[tplIdx] = JSON.parse(JSON.stringify(source));
  }

  function syncAllActiveComponents() {
    let cur = getCurrentPageAcorn();
    if (!cur) return;
    cur = getViewAcorn(cur, state.currentViewport);
    for (let i = 1; i < state.focusStack.length && cur; i++) {
      cur = (cur.children || []).find(c => c.id === state.focusStack[i] || c.viewSyncId === state.focusStack[i]);
      if (cur && cur.syncId && cur.syncEnabled !== false) {
        syncComponentInstances(cur);
      }
    }
  }

  function makeLeafChildForOwner(ownerAcorn, cType, overrides = {}, opts = {}) {
    const childHtml = createHtmlElementNode(cType, overrides, state.fgColor);
    const wrapped = wrapInLeafAcorn(childHtml, ownerAcorn, {
      x: 0,
      y: 0,
      width: opts.width ?? childHtml.width,
      height: opts.height ?? childHtml.height,
      zIndex: opts.zIndex ?? 1,
      linkTo: opts.linkTo || "",
      sizing: opts.sizing || { widthMode: "fixed", heightMode: "fixed" }
    });
    if (opts.widgetPart) wrapped.widgetPart = opts.widgetPart;
    return wrapped;
  }

  function createWidgetSubGroup(ownerAcorn, opts, buildKidsFn) {
    const sub = createContainerAcorn({
      name: opts.name || "Group",
      x: 0,
      y: 0,
      width: opts.width || 200,
      height: opts.height || 100,
      zIndex: opts.zIndex || 1,
      fill: opts.fill ?? "transparent",
      borderWidth: opts.borderWidth ?? 0,
      borderColor: opts.borderColor || "#e2e8f0",
      radius: opts.radius ?? 8,
      sizing: opts.sizing || { widthMode: "fill", heightMode: "fixed" },
      layout: opts.layout || { mode: "flex-col", padding: 8, gap: 6, alignItems: "stretch", justifyContent: "flex-start", gridCols: 2 }
    }, ownerAcorn.id);
    if (opts.widgetPart) sub.widgetPart = opts.widgetPart;
    sub.children = buildKidsFn(sub) || [];
    linkAcornTree(sub, ownerAcorn.id);
    reflowContainerChildren(sub);
    sub.children.forEach(syncLeafChildSize);
    return sub;
  }

  function createWidgetItemGroup(container, role, index, data = {}) {
    const outerW = container.width || 360;
    const innerW = Math.max(120, outerW - 24);
    const zIndex = (container.children?.length || 0) + 1;

    if (role === "carousel") {
      return createWidgetSubGroup(container, {
        name: data.name || `Slide ${index}`,
        width: innerW,
        height: 196,
        zIndex,
        fill: "#18181b",
        radius: 8,
        widgetPart: "carousel-slide"
      }, (grp) => {
        const gw = Math.max(100, grp.width - 16);
        return [
          makeLeafChildForOwner(grp, "image", { name: `Slide ${index} Image`, src: data.src || "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=500&auto=format&fit=crop", alt: data.title || `Slide ${index}` }, { width: gw, height: 120, zIndex: 1, widgetPart: "slide-img", sizing: { widthMode: "fill", heightMode: "fixed" } }),
          makeLeafChildForOwner(grp, "heading", { name: `Slide ${index} Title`, text: data.title || `Slide ${index}`, fontSize: 15, fontWeight: "700", color: data.color || "#ffffff" }, { width: gw, height: 24, zIndex: 2, widgetPart: "slide-title", sizing: { widthMode: "fill", heightMode: "fixed" } }),
          makeLeafChildForOwner(grp, "text", { name: `Slide ${index} Caption`, text: data.caption ?? "Slide description", fontSize: 12, color: data.color || "#e4e4e7" }, { width: gw, height: 22, zIndex: 3, widgetPart: "slide-caption", sizing: { widthMode: "fill", heightMode: "fixed" } })
        ];
      });
    }

    if (role === "accordion") {
      return createWidgetSubGroup(container, {
        name: data.name || `Item ${index}`,
        width: innerW,
        height: 84,
        zIndex,
        fill: "#f8fafc",
        borderWidth: 1,
        borderColor: "#e2e8f0",
        radius: 6,
        widgetPart: "acc-item"
      }, (grp) => {
        const gw = Math.max(100, grp.width - 16);
        return [
          makeLeafChildForOwner(grp, "heading", { name: `FAQ Title ${index}`, text: data.title || `Frequently Asked Question ${index}`, fontSize: 14, fontWeight: "600", color: data.color || "#18181b" }, { width: gw, height: 26, zIndex: 1, widgetPart: "faq-title", sizing: { widthMode: "fill", heightMode: "fixed" } }),
          makeLeafChildForOwner(grp, "text", { name: `FAQ Answer ${index}`, text: data.body || "Add your detailed answer here.", fontSize: 12, color: "#475569" }, { width: gw, height: 34, zIndex: 2, widgetPart: "faq-body", sizing: { widthMode: "fill", heightMode: "fixed" } })
        ];
      });
    }

    if (role === "tabs") {
      return createWidgetSubGroup(container, {
        name: data.name || `Tab ${index}`,
        width: innerW,
        height: 112,
        zIndex,
        fill: "#f8fafc",
        borderWidth: 1,
        borderColor: "#e2e8f0",
        radius: 8,
        widgetPart: "tab-item"
      }, (grp) => {
        const gw = Math.max(100, grp.width - 16);
        return [
          makeLeafChildForOwner(grp, "heading", { name: `Tab ${index} Label`, text: data.title || `Tab ${index}`, fontSize: 14, fontWeight: "700", color: "#18181b" }, { width: gw, height: 26, zIndex: 1, widgetPart: "tab-label", sizing: { widthMode: "fill", heightMode: "fixed" } }),
          makeLeafChildForOwner(grp, "text", { name: `Tab ${index} Content`, text: data.body || `Content for Tab ${index}. Click tab buttons to switch views.`, fontSize: 13, color: "#334155" }, { width: gw, height: 54, zIndex: 2, widgetPart: "tab-body", sizing: { widthMode: "fill", heightMode: "fixed" } })
        ];
      });
    }

    if (role === "pricing") {
      const cardW = Math.max(160, Math.round((innerW - 24) / 3));
      const defTiers = [
        { name: "Starter", price: "$19/mo", list: "3 Projects\nCommunity Support\n10 GB Assets", cta: "Start Free" },
        { name: "Pro", price: "$49/mo", list: "Unlimited Projects\nPriority Support\n100 GB Assets", cta: "Choose Pro" },
        { name: "Enterprise", price: "$149/mo", list: "Custom Domains\nDedicated SLA\nUnlimited Storage", cta: "Contact Sales" }
      ];
      const tier = data.tier || defTiers[(index - 1) % defTiers.length];
      return createWidgetSubGroup(container, {
        name: tier.name,
        width: cardW,
        height: 268,
        zIndex,
        fill: index === 2 ? "#eff6ff" : "#ffffff",
        borderWidth: index === 2 ? 2 : 1,
        borderColor: index === 2 ? state.fgColor : "#e2e8f0",
        radius: 10,
        sizing: { widthMode: "fill", heightMode: "fixed" },
        widgetPart: "pricing-tier"
      }, (grp) => {
        const gw = Math.max(120, grp.width - 16);
        return [
          makeLeafChildForOwner(grp, "heading", { name: `${tier.name} Heading`, text: tier.name, fontSize: 18, fontWeight: "700", color: "#0f172a" }, { width: gw, height: 28, zIndex: 1, sizing: { widthMode: "fill", heightMode: "fixed" } }),
          makeLeafChildForOwner(grp, "text", { name: `${tier.name} Price`, text: `**${tier.price}**`, fontSize: 22, fontWeight: "700", color: state.fgColor }, { width: gw, height: 32, zIndex: 2, sizing: { widthMode: "fill", heightMode: "fixed" } }),
          makeLeafChildForOwner(grp, "list", { name: `${tier.name} Features`, text: tier.list, fontSize: 12.5, color: "#334155" }, { width: gw, height: 92, zIndex: 3, sizing: { widthMode: "fill", heightMode: "fixed" } }),
          makeLeafChildForOwner(grp, "button", { name: `${tier.name} CTA`, text: tier.cta, fill: state.fgColor, color: "#ffffff", radius: 8 }, { width: gw, height: 36, zIndex: 4, sizing: { widthMode: "fill", heightMode: "fixed" } })
        ];
      });
    }

    if (role === "testimonials") {
      const cardW = Math.max(180, Math.round((innerW - 12) / 2));
      return createWidgetSubGroup(container, {
        name: data.name || `Testimonial ${index}`,
        width: cardW,
        height: 210,
        zIndex,
        fill: "#ffffff",
        borderWidth: 1,
        borderColor: "#e2e8f0",
        radius: 10,
        sizing: { widthMode: "fill", heightMode: "fixed" },
        widgetPart: "testimonial-item"
      }, (grp) => {
        const gw = Math.max(120, grp.width - 16);
        return [
          makeLeafChildForOwner(grp, "image", { name: "Avatar", src: data.src || "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=200&auto=format&fit=crop", alt: data.author || `Client ${index}`, radius: 999 }, { width: 48, height: 48, zIndex: 1 }),
          makeLeafChildForOwner(grp, "quote", { name: "Quote", text: data.quote || "oak Studio made launching our multi-page site effortless.", fontSize: 13 }, { width: gw, height: 64, zIndex: 2, sizing: { widthMode: "fill", heightMode: "fixed" } }),
          makeLeafChildForOwner(grp, "heading", { name: "Author", text: data.author || `Alex Morgan ${index}`, fontSize: 14, fontWeight: "700", color: "#0f172a" }, { width: gw, height: 24, zIndex: 3, sizing: { widthMode: "fill", heightMode: "fixed" } }),
          makeLeafChildForOwner(grp, "text", { name: "Rating", text: data.rating || "★★★★★ 5.0", fontSize: 12, color: "#eab308" }, { width: gw, height: 20, zIndex: 4, sizing: { widthMode: "fill", heightMode: "fixed" } })
        ];
      });
    }

    return null;
  }

  function populateCompositeContainer(container, type, spec) {
    const makeChild = (cType, overrides = {}, opts = {}) => makeLeafChildForOwner(container, cType, overrides, opts);

    let layout = { mode: "flex-col", padding: 12, gap: 10, alignItems: "stretch", justifyContent: "flex-start", gridCols: 2 };
    const newChildren = [];
    const innerW = Math.max(120, (container.width || spec.width || 320) - 24);

    if (type === "nav") {
      const nav = ensureProjectNavigation(project);
      const menu = nav.menus.find(m => m.id === (spec.menuId || nav.activeMenuId)) || nav.menus[0];
      const isVertical = menu?.orientation === "vertical";
      container.menuId = menu?.id || spec.menuId || "nav_main";
      layout = {
        mode: isVertical ? "flex-col" : "flex-row",
        padding: 10,
        gap: 12,
        alignItems: isVertical ? "stretch" : "center",
        justifyContent: isVertical ? "flex-start" : "space-between",
        gridCols: 2
      };
      newChildren.push(makeChild("heading", {
        name: "Nav Brand",
        text: menu?.brandLabel || "oak Site",
        fontSize: 16,
        fontWeight: "700",
        color: spec.color || "#18181b"
      }, { width: 128, height: 30, zIndex: 1, widgetPart: "nav-brand" }));
      (menu?.items || []).forEach((it, idx) => {
        const child = makeChild("navlink", {
          name: it.label || `Nav Link ${idx + 1}`,
          text: it.label || "Link",
          fontSize: spec.fontSize || 14,
          fontWeight: spec.fontWeight || "500",
          color: spec.color || "#18181b",
          href: it.href || ""
        }, { width: 76, height: 28, zIndex: idx + 2, linkTo: it.linkTo || "", widgetPart: "nav-link" });
        child.navItemId = it.id;
        newChildren.push(child);
      });
      if (menu?.cta?.label) {
        newChildren.push(makeChild("button", {
          name: "Nav CTA",
          text: menu.cta.label,
          fill: state.fgColor,
          color: "#ffffff",
          radius: 6,
          buttonVariant: "solid",
          href: menu.cta.href || ""
        }, { width: 112, height: 34, zIndex: newChildren.length + 1, linkTo: menu.cta.linkTo || "", widgetPart: "nav-cta" }));
      }
      if (menu?.includeThemeToggle) {
        newChildren.push(makeChild("themetoggle", {
          name: "Nav Theme Toggle",
          text: "Dark Mode"
        }, { width: 112, height: 34, zIndex: newChildren.length + 1, widgetPart: "nav-theme" }));
      }
    } else if (type === "accordion") {
      const items = Array.isArray(spec.items) && spec.items.length
        ? spec.items
        : [{ title: "Frequently Asked Question 1", body: "Add your detailed answer here." }, { title: "Frequently Asked Question 2", body: "Details expand cleanly on click." }];
      items.forEach((it, idx) => {
        newChildren.push(createWidgetItemGroup(container, "accordion", idx + 1, { title: it.title, body: it.body, color: spec.color }));
      });
    } else if (type === "beforeafter") {
      layout = { mode: "flex-row", padding: 8, gap: 8, alignItems: "stretch", justifyContent: "space-between", gridCols: 2 };
      const halfW = Math.max(100, Math.round((innerW - 8) / 2));
      const groupH = Math.max(160, (container.height || spec.height || 220) - 16);
      newChildren.push(createWidgetSubGroup(container, {
        name: "Before",
        width: halfW,
        height: groupH,
        zIndex: 1,
        sizing: { widthMode: "fill", heightMode: "fixed" },
        widgetPart: "ba-before"
      }, (grp) => [
        makeLeafChildForOwner(grp, "image", { name: "Before Image", src: spec.beforeSrc || "", alt: spec.beforeLabel || "Before" }, { width: Math.max(80, grp.width - 16), height: Math.max(96, groupH - 46), zIndex: 1, widgetPart: "ba-img", sizing: { widthMode: "fill", heightMode: "fixed" } }),
        makeLeafChildForOwner(grp, "text", { name: "Before Label", text: spec.beforeLabel || "Before", fontSize: 12, fontWeight: "600" }, { width: Math.max(80, grp.width - 16), height: 22, zIndex: 2, widgetPart: "ba-label", sizing: { widthMode: "fill", heightMode: "fixed" } })
      ]));
      newChildren.push(createWidgetSubGroup(container, {
        name: "After",
        width: halfW,
        height: groupH,
        zIndex: 2,
        sizing: { widthMode: "fill", heightMode: "fixed" },
        widgetPart: "ba-after"
      }, (grp) => [
        makeLeafChildForOwner(grp, "image", { name: "After Image", src: spec.afterSrc || "", alt: spec.afterLabel || "After" }, { width: Math.max(80, grp.width - 16), height: Math.max(96, groupH - 46), zIndex: 1, widgetPart: "ba-img", sizing: { widthMode: "fill", heightMode: "fixed" } }),
        makeLeafChildForOwner(grp, "text", { name: "After Label", text: spec.afterLabel || "After", fontSize: 12, fontWeight: "600" }, { width: Math.max(80, grp.width - 16), height: 22, zIndex: 2, widgetPart: "ba-label", sizing: { widthMode: "fill", heightMode: "fixed" } })
      ]));
    } else if (type === "carousel") {
      const slides = Array.isArray(spec.slides) && spec.slides.length
        ? spec.slides
        : [{ src: "", title: "Slide 1", caption: "First slide" }, { src: "", title: "Slide 2", caption: "Second slide" }];
      slides.forEach((s, idx) => {
        newChildren.push(createWidgetItemGroup(container, "carousel", idx + 1, { src: s.src, title: s.title, caption: s.caption, color: spec.color }));
      });
    } else if (type === "product") {
      container.widgetMeta = {
        title: spec.title || "Signed Art Print",
        price: Number(spec.price ?? 48),
        currency: spec.currency || "$",
        checkoutUrl: spec.checkoutUrl || ""
      };
      const variants = Array.isArray(spec.variants) && spec.variants.length ? [...spec.variants] : ["8×10", "12×16", "18×24"];
      newChildren.push(makeChild("image", {
        name: "Product Photo",
        src: spec.src || "",
        alt: spec.title || "Product"
      }, { width: innerW, height: 144, zIndex: 1, sizing: { widthMode: "fill", heightMode: "fixed" }, widgetPart: "product-img" }));
      newChildren.push(makeChild("heading", {
        name: "Product Title",
        text: spec.title || "Signed Art Print",
        fontSize: 15,
        fontWeight: "700",
        color: spec.color || "#18181b"
      }, { width: innerW, height: 26, zIndex: 2, sizing: { widthMode: "fill", heightMode: "fixed" }, widgetPart: "product-title" }));
      newChildren.push(makeChild("text", {
        name: "Product Price",
        text: `${spec.currency || "$"}${Number(spec.price ?? 48)}`,
        fontSize: 14,
        fontWeight: "600",
        color: spec.color || "#18181b"
      }, { width: innerW, height: 22, zIndex: 3, sizing: { widthMode: "fill", heightMode: "fixed" }, widgetPart: "product-price" }));
      newChildren.push(makeChild("select", {
        name: "Product Variants",
        text: variants[0] || "Standard",
        options: variants
      }, { width: innerW, height: 34, zIndex: 4, sizing: { widthMode: "fill", heightMode: "fixed" }, widgetPart: "product-variant" }));
      newChildren.push(makeChild("button", {
        name: "Add to Bag Button",
        text: "Add to Bag",
        fill: state.fgColor,
        color: "#ffffff",
        radius: 6
      }, { width: innerW, height: 36, zIndex: 5, sizing: { widthMode: "fill", heightMode: "fixed" }, widgetPart: "product-btn" }));
    } else if (type === "tabs") {
      newChildren.push(
        createWidgetItemGroup(container, "tabs", 1, { title: "Overview", body: "Switch cleanly between Tab 1 and Tab 2 panels." }),
        createWidgetItemGroup(container, "tabs", 2, { title: "Details", body: "Edit or add child Acorns inside any Tab sub-group." })
      );
    } else if (type === "pricing") {
      layout = { mode: "flex-row", padding: 12, gap: 12, alignItems: "stretch", justifyContent: "space-between", gridCols: 3 };
      newChildren.push(
        createWidgetItemGroup(container, "pricing", 1),
        createWidgetItemGroup(container, "pricing", 2),
        createWidgetItemGroup(container, "pricing", 3)
      );
    } else if (type === "testimonials") {
      layout = { mode: "flex-row", padding: 12, gap: 12, alignItems: "stretch", justifyContent: "space-between", gridCols: 2 };
      newChildren.push(
        createWidgetItemGroup(container, "testimonials", 1, { author: "Maya Lin", quote: "Fastest static site builder we have ever used." }),
        createWidgetItemGroup(container, "testimonials", 2, { author: "Jordan Rivera", quote: "Zero backend headaches and clean responsive CSS!" })
      );
    } else if (type === "countdown") {
      layout = { mode: "flex-row", padding: 12, gap: 10, alignItems: "center", justifyContent: "space-between", gridCols: 4 };
      const defTarget = spec.targetDate || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 16);
      container.targetDate = defTarget;
      container.widgetMeta = { targetDate: defTarget };
      const unitW = Math.max(64, Math.round((innerW - 30) / 4));
      ["Days", "Hours", "Minutes", "Seconds"].forEach((unit, idx) => {
        newChildren.push(createWidgetSubGroup(container, {
          name: unit,
          width: unitW,
          height: 84,
          zIndex: idx + 1,
          fill: "#1e293b",
          radius: 8,
          sizing: { widthMode: "fill", heightMode: "fixed" },
          widgetPart: "countdown-unit"
        }, (grp) => [
          makeLeafChildForOwner(grp, "heading", { name: `${unit} Value`, text: "00", fontSize: 26, fontWeight: "700", color: "#ffffff", textAlign: "center" }, { width: Math.max(48, grp.width - 16), height: 34, zIndex: 1, widgetPart: "cd-val", sizing: { widthMode: "fill", heightMode: "fixed" } }),
          makeLeafChildForOwner(grp, "text", { name: `${unit} Label`, text: unit, fontSize: 11, fontWeight: "600", color: "#94a3b8", textAlign: "center" }, { width: Math.max(48, grp.width - 16), height: 20, zIndex: 2, widgetPart: "cd-lbl", sizing: { widthMode: "fill", heightMode: "fixed" } })
        ]));
      });
    } else if (type === "alert") {
      layout = { mode: "flex-row", padding: 12, gap: 10, alignItems: "center", justifyContent: "space-between", gridCols: 2 };
      newChildren.push(makeChild("text", {
        name: "Alert Badge",
        text: "**NEW**",
        fontSize: 11,
        fontWeight: "700",
        color: state.fgColor
      }, { width: 52, height: 22, zIndex: 1, widgetPart: "alert-badge" }));
      newChildren.push(makeChild("heading", {
        name: "Alert Title",
        text: "Limited Release Available",
        fontSize: 15,
        fontWeight: "700",
        color: spec.color || "#1e3a8a"
      }, { width: 180, height: 24, zIndex: 2, widgetPart: "alert-title" }));
      newChildren.push(makeChild("text", {
        name: "Alert Message",
        text: "Save 20% this week on studio prints.",
        fontSize: 13,
        color: spec.color || "#1e40af"
      }, { width: 196, height: 22, zIndex: 3, widgetPart: "alert-body" }));
      newChildren.push(makeChild("button", {
        name: "Dismiss Alert",
        text: "×",
        fill: "transparent",
        color: spec.color || "#1e3a8a",
        radius: 6,
        onClickAction: "dismiss-parent"
      }, { width: 32, height: 32, zIndex: 4, widgetPart: "alert-close" }));
    }

    container.type = "group";
    container.widgetRole = type;
    container.name = spec.name || `${type.charAt(0).toUpperCase() + type.slice(1)} Container`;
    container.fill = spec.fill ?? container.fill ?? "#ffffff";
    container.borderWidth = spec.borderWidth ?? container.borderWidth ?? 1;
    container.borderColor = spec.borderColor || "#e2e8f0";
    container.radius = spec.radius ?? container.radius ?? 8;
    container.layout = layout;
    container.children = newChildren;
    linkAcornTree(container, container.parentId);
    reflowContainerChildren(container);
    newChildren.forEach(syncLeafChildSize);
    return container;
  }

  function appendCompositeItem(containerOrId) {
    const container = resolveAcornRef(containerOrId);
    if (!container || container.type !== "group" || isLeafAcorn(container)) return null;
    const role = container.widgetRole;
    if (!["carousel", "accordion", "tabs", "pricing", "testimonials"].includes(role)) return null;
    container.children = container.children || [];
    const nextIdx = container.children.length + 1;
    const child = createWidgetItemGroup(container, role, nextIdx);
    if (!child) return null;
    container.children.push(child);
    reflowContainerChildren(container);
    syncAddAcornToOtherViews(child, container);
    if (container.syncId) syncComponentInstances(container);
    if (container.isGlobal) syncGlobalAcornAcrossPages(container);
    recordHistory(`Added item to ${container.name}`);
    return child;
  }

  function setContainerWidgetRole(containerOrId, role) {
    const container = resolveAcornRef(containerOrId);
    if (!container || container.type !== "group" || isLeafAcorn(container)) return false;
    if (role) container.widgetRole = role;
    else delete container.widgetRole;
    if (role === "countdown" && !container.widgetMeta?.targetDate) {
      container.widgetMeta = {
        ...(container.widgetMeta || {}),
        targetDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 16)
      };
    }
    syncNonLayoutToOtherViews(container);
    if (container.syncId) syncComponentInstances(container);
    if (container.isGlobal) syncGlobalAcornAcrossPages(container);
    recordHistory(`Set ${container.name} role to ${role || "Standard Container"}`);
    return true;
  }

  function reorderChildItem(containerOrId, itemId, dir) {
    const container = resolveAcornRef(containerOrId);
    if (!container || !Array.isArray(container.children)) return false;
    const idx = container.children.findIndex(c => c.id === itemId);
    const targetIdx = idx + dir;
    if (idx === -1 || targetIdx < 0 || targetIdx >= container.children.length) return false;
    [container.children[idx], container.children[targetIdx]] = [container.children[targetIdx], container.children[idx]];
    syncZIndices(container.children);
    reflowContainerChildren(container);

    // Mirror order into matching containers across the other 3 VIEWs by viewSyncId
    const page = getCurrentPageAcorn();
    if (page && container.viewSyncId) {
      const vsOrder = container.children.map(c => c.viewSyncId).filter(Boolean);
      const findByVs = (list, vs) => {
        for (const it of list || []) {
          if (it.viewSyncId === vs) return it;
          const sub = findByVs(it.children, vs);
          if (sub) return sub;
        }
        return null;
      };
      for (const vk of VP_ORDER) {
        if (vk === state.currentViewport) continue;
        const v = getViewAcorn(page, vk);
        const match = v ? findByVs(v.children, container.viewSyncId) : null;
        if (match && Array.isArray(match.children)) {
          match.children.sort((a, b) => {
            const ia = a.viewSyncId ? vsOrder.indexOf(a.viewSyncId) : 9999;
            const ib = b.viewSyncId ? vsOrder.indexOf(b.viewSyncId) : 9999;
            return (ia === -1 ? 9999 : ia) - (ib === -1 ? 9999 : ib);
          });
          syncZIndices(match.children);
          reflowContainerChildren(match);
        }
      }
    }
    if (container.syncId) syncComponentInstances(container);
    if (container.isGlobal) syncGlobalAcornAcrossPages(container);
    recordHistory(`Reordered ${container.children[targetIdx].name}`);
    return true;
  }

  function duplicateChildItem(containerOrId, itemId) {
    const container = resolveAcornRef(containerOrId);
    if (!container || !Array.isArray(container.children)) return null;
    const orig = container.children.find(c => c.id === itemId);
    if (!orig) return null;
    const copy = JSON.parse(JSON.stringify(orig));
    const refreshIds = (node, pId) => {
      node.id = createId("acorn");
      node.parentId = pId;
      node.viewSyncId = createId("vs");
      node.children = node.children || [];
      node.children.forEach(ch => refreshIds(ch, node.id));
    };
    refreshIds(copy, container.id);
    copy.name = `${orig.name} Copy`;
    copy.x = (orig.x || 0) + 16;
    copy.y = (orig.y || 0) + 16;
    copy.zIndex = container.children.length + 1;
    syncLeafChildSize(copy);
    container.children.push(copy);
    reflowContainerChildren(container);
    syncAddAcornToOtherViews(copy, container);
    if (container.syncId) syncComponentInstances(container);
    if (container.isGlobal) syncGlobalAcornAcrossPages(container);
    recordHistory(`Duplicated ${orig.name}`);
    return copy;
  }

  function deleteChildItem(containerOrId, itemId) {
    const container = resolveAcornRef(containerOrId);
    if (!container || !Array.isArray(container.children)) return false;
    const idx = container.children.findIndex(c => c.id === itemId);
    if (idx === -1) return false;
    const [removed] = container.children.splice(idx, 1);
    syncDeleteAcornAcrossViews([removed]);
    syncZIndices(container.children);
    reflowContainerChildren(container);
    state.selectedIds = state.selectedIds.filter(id => id !== itemId);
    if (container._previewIdx !== undefined && container._previewIdx >= container.children.length) {
      container._previewIdx = Math.max(0, container.children.length - 1);
    }
    if (container.syncId) syncComponentInstances(container);
    if (container.isGlobal) syncGlobalAcornAcrossPages(container);
    recordHistory(`Deleted ${removed.name}`);
    return true;
  }

  function toggleChildItemProp(containerOrId, itemId, prop) {
    const container = resolveAcornRef(containerOrId);
    const item = container?.children?.find(c => c.id === itemId);
    if (!item) return false;
    if (prop === "visible") {
      item.visible = item.visible === false;
      recordHistory(`Toggled ${item.name} in ${state.currentViewport}`);
      return true;
    }
    if (prop === "locked") {
      item.locked = !item.locked;
      recordHistory(`${item.locked ? "Locked" : "Unlocked"} ${item.name}`);
      return true;
    }
    return false;
  }

  function getGuides(vpKey = state.currentViewport) {
    const guides = ensureRootGuides(project.root);
    return guides[vpKey] || { h: [], v: [] };
  }

  function addGuide(axis, pos, vpKey = state.currentViewport) {
    if (axis !== "h" && axis !== "v") return false;
    const g = getGuides(vpKey);
    const val = Math.max(0, Math.round(Number(pos) || 0));
    if (!g[axis].includes(val)) {
      g[axis].push(val);
      g[axis].sort((a, b) => a - b);
    }
    notify("guides");
    return true;
  }

  function updateGuide(axis, index, pos, vpKey = state.currentViewport) {
    if (axis !== "h" && axis !== "v") return false;
    const g = getGuides(vpKey);
    if (index < 0 || index >= g[axis].length) return false;
    g[axis][index] = Math.max(0, Math.round(Number(pos) || 0));
    g[axis] = [...new Set(g[axis])].sort((a, b) => a - b);
    notify("guides");
    return true;
  }

  function removeGuide(axis, index, vpKey = state.currentViewport) {
    if (axis !== "h" && axis !== "v") return false;
    const g = getGuides(vpKey);
    if (index < 0 || index >= g[axis].length) return false;
    g[axis].splice(index, 1);
    notify("guides");
    return true;
  }

  function clearAllGuides(vpKey = state.currentViewport) {
    const g = getGuides(vpKey);
    g.h = [];
    g.v = [];
    notify("guides");
    return true;
  }

  function addHtmlElementAcorn(type, opts = {}) {
    const sc = getCurrentScopeAcorn();
    if (!sc) return null;
    const mergedOverrides = { ...(state.pendingElementOverrides || {}), ...(opts.overrides || {}) };
    const htmlNode = createHtmlElementNode(type, mergedOverrides, state.fgColor);
    const width = opts.isClick ? htmlNode.width : (opts.width ?? htmlNode.width);
    const height = opts.isClick ? htmlNode.height : (opts.height ?? htmlNode.height);

    let created;
    if (COMPOSITE_EDITABLE_TYPES.has(type)) {
      created = createContainerAcorn({
        name: mergedOverrides.name || `${htmlNode.name || type} Container`,
        x: opts.x ?? 96,
        y: opts.y ?? 240,
        width,
        height,
        zIndex: getLayers().length + 1,
        widgetRole: type,
        menuId: htmlNode.menuId
      }, sc.id);
      populateCompositeContainer(created, type, htmlNode);
    } else {
      created = wrapInLeafAcorn(htmlNode, sc, {
        x: opts.x ?? 96,
        y: opts.y ?? 240,
        width,
        height,
        zIndex: getLayers().length + 1
      });
    }

    getLayers().push(created);
    if (sc.type === "group" && !isLeafAcorn(sc) && (sc.layout?.mode || "freeform") !== "freeform") {
      reflowContainerChildren(sc);
    }
    syncAddAcornToOtherViews(created, sc);
    state.selectedIds = [created.id];
    state.pendingElementType = null;
    state.pendingElementOverrides = null;
    state.activeTool = "select";
    recordHistory(`Added ${type}`);
    return created;
  }

  function addAcornInsideContainer(containerOrId, type, opts = {}) {
    const container = resolveAcornRef(containerOrId);
    if (!container || container.type !== "group" || isLeafAcorn(container)) return null;
    const htmlNode = createHtmlElementNode(type, opts.overrides || {}, state.fgColor);
    const width = opts.width ?? htmlNode.width;
    const height = opts.height ?? htmlNode.height;
    const child = wrapInLeafAcorn(htmlNode, container, {
      x: opts.x ?? 0,
      y: opts.y ?? 0,
      width,
      height,
      zIndex: (container.children?.length || 0) + 1
    });
    if (opts.widgetPart) child.widgetPart = opts.widgetPart;
    container.children = container.children || [];
    container.children.push(child);
    reflowContainerChildren(container);
    syncAddAcornToOtherViews(child, container);
    if (container.syncId) syncComponentInstances(container);
    if (container.isGlobal) syncGlobalAcornAcrossPages(container);
    recordHistory(`Added ${type} to ${container.name}`);
    return child;
  }

  function convertAcornToEditableContainer(acornOrId) {
    const l = typeof acornOrId === "string" ? findLayerById(acornOrId) : acornOrId;
    if (!l) return null;
    if (l.type === "group" && !isLeafAcorn(l)) return l;
    const leaf = getLeafHtmlChild(l);
    if (!leaf || !COMPOSITE_EDITABLE_TYPES.has(leaf.type)) return null;

    populateCompositeContainer(l, leaf.type, leaf);

    // Mirror converted container children across other VIEWs of the current PAGE
    const page = getCurrentPageAcorn();
    if (page && l.viewSyncId) {
      const findByVs = (list, vs) => {
        for (const item of list || []) {
          if (item.viewSyncId === vs) return item;
          if (Array.isArray(item.children)) {
            const f = findByVs(item.children, vs);
            if (f) return f;
          }
        }
        return null;
      };
      for (const vk of VP_ORDER) {
        if (vk === state.currentViewport) continue;
        const view = getViewAcorn(page, vk);
        const match = view ? findByVs(view.children, l.viewSyncId) : null;
        if (!match) continue;
        match.name = l.name;
        match.widgetRole = l.widgetRole;
        match.menuId = l.menuId;
        match.widgetMeta = l.widgetMeta ? structuredClone(l.widgetMeta) : undefined;
        match.fill = l.fill;
        match.borderWidth = l.borderWidth;
        match.borderColor = l.borderColor;
        match.radius = l.radius;
        match.layout = structuredClone(l.layout);
        match.children = (l.children || []).map(ch => {
          const clone = JSON.parse(JSON.stringify(ch));
          const assignIds = (n, pId) => {
            n.id = createId(`acorn_${vk}`);
            n.parentId = pId;
            n.children = n.children || [];
            n.children.forEach(c => assignIds(c, n.id));
          };
          assignIds(clone, match.id);
          return clone;
        });
        linkAcornTree(match, match.parentId);
        reflowContainerChildren(match);
        match.children.forEach(syncLeafChildSize);
      }
    }

    state.selectedIds = [l.id];
    if (l.syncId) syncComponentInstances(l);
    if (l.isGlobal) syncGlobalAcornAcrossPages(l);
    recordHistory(`Converted ${l.name} to editable container`);
    return l;
  }

  function insertSectionSnippet(snippetKey = "hero") {
    const sc = getCurrentScopeAcorn();
    if (!sc) return null;
    const vw = getActiveCanvasDimensions().width;
    const tok = ensureProjectTokens(project);
    const prim = tok.primary || state.fgColor || "#2563eb";
    const surf = tok.surface || "#f8fafc";
    const txt = tok.text || "#18181b";
    const nextZ = getLayers().length + 1;
    const nextY = Math.max(24, ...(getLayers().map(c => (c.y || 0) + (c.height || 32) + 20)));

    let sec = null;
    if (snippetKey === "hero") {
      sec = createContainerAcorn({
        name: "Hero Banner Section",
        x: 0, y: nextY, width: vw, height: 280, zIndex: nextZ,
        fill: surf, radius: 12, semanticTag: "section",
        layout: { mode: "flex-col", padding: 32, gap: 12, alignItems: "center", justifyContent: "center", gridCols: 1, flexWrap: "wrap" }
      }, sc.id);
      const iw = Math.min(640, vw - 64);
      sec.children = [
        makeLeafChildForOwner(sec, "heading", { name: "Hero Headline", text: "Design Fast, Publish Everywhere", fontSize: 36, fontWeight: "800", textAlign: "center", headingLevel: "h1", color: txt }, { width: iw, height: 48, zIndex: 1, sizing: { widthMode: "fill", heightMode: "fixed" } }),
        makeLeafChildForOwner(sec, "text", { name: "Hero Subtext", text: "Build responsive static HTML & CSS websites on an intuitive freeform canvas with zero lock-in.", fontSize: 16, textAlign: "center", color: "#475569" }, { width: iw, height: 46, zIndex: 2, sizing: { widthMode: "fill", heightMode: "fixed" } }),
        makeLeafChildForOwner(sec, "button", { name: "Hero CTA", text: "Start Designing", fill: prim, color: "#ffffff", radius: 8, buttonVariant: "pill" }, { width: 168, height: 42, zIndex: 3 })
      ];
    } else if (snippetKey === "features") {
      sec = createContainerAcorn({
        name: "Feature Grid Section",
        x: 32, y: nextY, width: Math.max(300, vw - 64), height: 240, zIndex: nextZ,
        fill: "#ffffff", radius: 12, borderWidth: 1, borderColor: "#e2e8f0", semanticTag: "section",
        layout: { mode: "grid", padding: 20, gap: 16, alignItems: "stretch", justifyContent: "space-between", gridCols: 3, flexWrap: "wrap" }
      }, sc.id);
      const cardW = Math.max(140, Math.round((sec.width - 72) / 3));
      const titles = ["Local-First", "Responsive Views", "Clean Export"];
      const bodies = ["Your designs autosave locally with full .oak portability.", "Customize Mobile, Normal, Wide & Extra Wide breakpoints.", "Export semantic HTML, modern CSS & images in a single zip."];
      sec.children = titles.map((t, i) => createWidgetSubGroup(sec, {
        name: t, width: cardW, height: 180, zIndex: i + 1, fill: surf, borderWidth: 1, borderColor: "#e2e8f0", radius: 10, sizing: { widthMode: "fill", heightMode: "fixed" }
      }, (grp) => [
        makeLeafChildForOwner(grp, "svg", { name: `${t} Icon`, color: prim }, { width: 32, height: 32, zIndex: 1 }),
        makeLeafChildForOwner(grp, "heading", { name: `${t} Heading`, text: t, fontSize: 17, fontWeight: "700", headingLevel: "h3", color: txt }, { width: Math.max(100, grp.width - 16), height: 26, zIndex: 2, sizing: { widthMode: "fill", heightMode: "fixed" } }),
        makeLeafChildForOwner(grp, "text", { name: `${t} Body`, text: bodies[i], fontSize: 13, color: "#475569" }, { width: Math.max(100, grp.width - 16), height: 56, zIndex: 3, sizing: { widthMode: "fill", heightMode: "fixed" } })
      ]));
    } else if (snippetKey === "faq") {
      sec = addHtmlElementAcorn("accordion", { x: 32, y: nextY, width: Math.max(300, vw - 64), height: 220, isClick: false });
      if (sec) sec.name = "FAQ Section";
      return sec;
    } else {
      sec = createContainerAcorn({
        name: "Site Footer Section",
        x: 0, y: nextY, width: vw, height: 120, zIndex: nextZ,
        fill: "#0f172a", radius: 0, semanticTag: "footer",
        layout: { mode: "flex-row", padding: 24, gap: 16, alignItems: "center", justifyContent: "space-between", gridCols: 2, flexWrap: "wrap" }
      }, sc.id);
      sec.children = [
        makeLeafChildForOwner(sec, "heading", { name: "Footer Brand", text: "oak Studio Site", fontSize: 16, fontWeight: "700", headingLevel: "h4", color: "#ffffff" }, { width: 180, height: 28, zIndex: 1 }),
        makeLeafChildForOwner(sec, "text", { name: "Copyright", text: "© 2026 All rights reserved.", fontSize: 13, color: "#94a3b8" }, { width: 220, height: 24, zIndex: 2 }),
        makeLeafChildForOwner(sec, "navlink", { name: "Privacy Link", text: "Privacy Policy", fontSize: 13, color: "#93c5fd" }, { width: 110, height: 24, zIndex: 3 })
      ];
    }

    if (!sec) return null;
    linkAcornTree(sec, sc.id);
    reflowContainerChildren(sec);
    sec.children.forEach(syncLeafChildSize);
    getLayers().push(sec);
    syncAddAcornToOtherViews(sec, sc);
    state.selectedIds = [sec.id];
    recordHistory(`Inserted ${sec.name}`);
    return sec;
  }

  function updateProjectToken(key, value) {
    const tokens = ensureProjectTokens(project);
    tokens[key] = value;
    notify("tokens");
    return tokens;
  }

  function updateProjectCustomCode(key, value) {
    const code = ensureProjectCustomCode(project);
    code[key] = value;
    notify("custom-code");
    return code;
  }

  function addBlankContainerAcorn(x = 96, y = 96, width = 240, height = 140) {
    const sc = getCurrentScopeAcorn();
    if (!sc) return null;
    const count = getLayers().length + 1;
    const acorn = createContainerAcorn({
      name: `Acorn ${count}`,
      x,
      y,
      width,
      height,
      zIndex: count
    }, sc.id);
    getLayers().push(acorn);
    syncAddAcornToOtherViews(acorn, sc);
    state.selectedIds = [acorn.id];
    state.activeTool = "select";
    recordHistory(`Added ${acorn.name}`);
    return acorn;
  }

  function addUploadedOrPastedImage(src, name = "Image", x = 112, y = 160, width = 288, height = 200) {
    const sc = getCurrentScopeAcorn();
    if (!sc) return null;
    const htmlNode = createHtmlElementNode("image", { name, src, width, height }, state.fgColor);
    const wrapper = wrapInLeafAcorn(htmlNode, sc, {
      x, y, width, height,
      name: `${name} Acorn`,
      zIndex: getLayers().length + 1
    });
    getLayers().push(wrapper);
    syncAddAcornToOtherViews(wrapper, sc);
    state.selectedIds = [wrapper.id];
    recordHistory(`Added ${name}`);
    return wrapper;
  }

  function nudgeSelectedBy(dx, dy) {
    if (state.focusStack.length === 0 || state.selectedIds.length === 0) return false;
    let changed = false;
    for (const id of state.selectedIds) {
      const l = findLayerById(id);
      if (!l || l.locked) continue;
      setAcornBox(l, {
        x: Math.max(0, (l.x || 0) + dx),
        y: Math.max(0, (l.y || 0) + dy),
        width: l.width || 120,
        height: l.height || 32
      });
      if (l.syncId) syncComponentInstances(l);
      changed = true;
    }
    if (changed) notify("nudge");
    return changed;
  }

  function moveLayerOrder(id, action) {
    const found = findContainerList(id, getLayers());
    if (!found) return false;
    const { list, idx } = found;
    const layer = list[idx];
    if (action === "forward" && idx < list.length - 1) {
      [list[idx], list[idx + 1]] = [list[idx + 1], list[idx]];
    } else if (action === "backward" && idx > 0) {
      [list[idx], list[idx - 1]] = [list[idx - 1], list[idx]];
    } else if (action === "front") {
      list.splice(idx, 1);
      list.push(layer);
    } else if (action === "back") {
      list.splice(idx, 1);
      list.unshift(layer);
    } else {
      return false;
    }
    syncZIndices(getLayers());
    recordHistory(`Reordered ${layer.name} (${action})`);
    return true;
  }

  function nudgeLayerPriority(id, dir) {
    const found = findContainerList(id, getLayers());
    if (!found) return false;
    const { list, idx } = found;
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= list.length) return false;
    [list[idx], list[targetIdx]] = [list[targetIdx], list[idx]];
    syncZIndices(getLayers());
    recordHistory(`Moved ${list[targetIdx].name} ${dir > 0 ? "up" : "down"}`);
    return true;
  }

  function dropLayerPriority(dragId, targetId, placeAbove) {
    if (!dragId || dragId === targetId) return false;
    const found = findContainerList(dragId, getLayers());
    if (!found) return false;
    const { list } = found;
    const fromIdx = list.findIndex(x => x.id === dragId);
    const toIdx = list.findIndex(x => x.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return false;
    const [moved] = list.splice(fromIdx, 1);
    let insertIdx = list.findIndex(x => x.id === targetId);
    if (placeAbove) insertIdx += 1;
    list.splice(insertIdx, 0, moved);
    syncZIndices(getLayers());
    recordHistory(`Reordered ${moved.name}`);
    return true;
  }

  function getActiveCanvasDimensions() {
    const sc = getCurrentScopeAcorn();
    const isFocusedChild = state.focusStack.length > 1 && sc;
    return {
      width: isFocusedChild ? Math.max(80, sc.width || 320) : VIEWPORTS[state.currentViewport].width,
      height: isFocusedChild ? Math.max(40, sc.height || 180) : (sc?.height || DEFAULT_VIEW_HEIGHT),
      isFocusedChild
    };
  }

  function alignSingleLayer(mode) {
    const l = findLayerById(state.selectedIds[0]);
    if (!l) return false;
    const { width: vw, height: vh } = getActiveCanvasDimensions();
    const w = l.width || 120;
    const h = l.height || 32;
    let nx = l.x || 0;
    let ny = l.y || 0;
    if (mode === "left") nx = 0;
    if (mode === "center") nx = Math.round((vw - w) / 2);
    if (mode === "right") nx = Math.max(0, vw - w);
    if (mode === "top") ny = 0;
    if (mode === "middle") ny = Math.round((vh - h) / 2);
    if (mode === "bottom") ny = Math.max(0, vh - h);
    setAcornBox(l, { x: nx, y: ny, width: w, height: h });
    if (l.syncId) syncComponentInstances(l);
    recordHistory(`Aligned ${l.name} (${mode})`);
    return true;
  }

  function alignSelected(mode) {
    const targets = state.selectedIds.map(id => findLayerById(id)).filter(Boolean);
    if (targets.length < 2) return false;
    if (mode === "left") {
      const minX = Math.min(...targets.map(t => t.x || 0));
      targets.forEach(t => { t.x = minX; });
    } else if (mode === "top") {
      const minY = Math.min(...targets.map(t => t.y || 0));
      targets.forEach(t => { t.y = minY; });
    } else if (mode === "center") {
      const avgCx = targets.reduce((s, t) => s + (t.x || 0) + (t.width || 0) / 2, 0) / targets.length;
      targets.forEach(t => { t.x = Math.max(0, Math.round(avgCx - (t.width || 0) / 2)); });
    }
    recordHistory(`Aligned ${targets.length} Acorns`);
    return true;
  }

  function groupSelected() {
    if (state.selectedIds.length < 2) return null;
    const sc = getCurrentScopeAcorn();
    const selectedSet = new Set(state.selectedIds);
    const children = [];
    const remaining = [];
    for (const l of getLayers()) {
      if (selectedSet.has(l.id)) children.push(l);
      else remaining.push(l);
    }
    if (children.length < 2) return null;

    const minX = Math.min(...children.map(c => c.x || 0));
    const minY = Math.min(...children.map(c => c.y || 0));
    const maxX = Math.max(...children.map(c => (c.x || 0) + (c.width || 120)));
    const maxY = Math.max(...children.map(c => (c.y || 0) + (c.height || 32)));
    children.forEach(c => {
      c.x = (c.x || 0) - minX;
      c.y = (c.y || 0) - minY;
    });

    const container = createContainerAcorn({
      id: createId("group"),
      name: `Folder (${children.length})`,
      x: minX,
      y: minY,
      width: Math.max(40, maxX - minX),
      height: Math.max(32, maxY - minY),
      zIndex: remaining.length + 1,
      children
    }, sc ? sc.id : null);

    remaining.push(container);
    setLayers(remaining);
    syncZIndices(getLayers());
    state.selectedIds = [container.id];
    recordHistory("Grouped Acorns");
    return container;
  }

  function ungroupSelected() {
    const layers = getLayers();
    const g = layers.find(l => l.id === state.selectedIds[0] && l.type === "group" && !isLeafAcorn(l));
    if (!g) return false;
    const gx = g.x || 0;
    const gy = g.y || 0;
    const restored = (g.children || []).map(c => ({
      ...c,
      x: Math.max(0, (c.x || 0) + gx),
      y: Math.max(0, (c.y || 0) + gy)
    }));
    const next = layers.filter(l => l.id !== g.id).concat(restored);
    setLayers(next);
    syncZIndices(getLayers());
    state.selectedIds = restored.map(c => c.id);
    recordHistory("Ungrouped Folder");
    return true;
  }

  function duplicateSelected() {
    const l = findLayerById(state.selectedIds[0]);
    if (!l) return null;
    const sc = getCurrentScopeAcorn();
    const copy = JSON.parse(JSON.stringify(l));
    const refreshIds = (node, pId) => {
      node.id = createId("acorn");
      node.parentId = pId;
      node.viewSyncId = createId("vs");
      node.children = node.children || [];
      node.children.forEach(ch => refreshIds(ch, node.id));
    };
    refreshIds(copy, sc ? sc.id : null);
    copy.name = `${l.name} Copy`;
    copy.x = (l.x || 0) + 24;
    copy.y = (l.y || 0) + 24;
    copy.zIndex = getLayers().length + 1;
    syncLeafChildSize(copy);
    getLayers().push(copy);
    syncAddAcornToOtherViews(copy, sc);
    state.selectedIds = [copy.id];
    recordHistory(`Duplicated ${l.name}`);
    return copy;
  }

  function deleteSelected() {
    if (state.selectedIds.length === 0) return false;
    const selectedSet = new Set(state.selectedIds);
    const removed = [];
    const removeRec = (list) => (list || []).filter(item => {
      if (selectedSet.has(item.id)) {
        removed.push(item);
        return false;
      }
      if (Array.isArray(item.children)) {
        item.children = removeRec(item.children);
      }
      return true;
    });
    setLayers(removeRec(getLayers()));
    syncDeleteAcornAcrossViews(removed);
    syncZIndices(getLayers());
    state.selectedIds = [];
    recordHistory("Deleted Acorn");
    return removed.length > 0;
  }

  /** Order items for narrowing Sync by horizontal bands and left-to-right column clusters. */
  function orderItemsForSync(items, srcW, isNarrowing) {
    const ySorted = [...(items || [])].sort((a, b) => (a.y || 0) - (b.y || 0) || (a.x || 0) - (b.x || 0));
    if (!isNarrowing || ySorted.length <= 1) return ySorted;

    const isBandDivider = (item) => {
      const ix = item.x || 0;
      const iw = item.width || 120;
      return (ix <= 24 && ix + iw >= srcW - 24) || iw >= srcW * 0.72;
    };

    const bands = [];
    let curGroup = [];
    let bandMaxBottom = -1;
    const flushGroup = () => {
      if (curGroup.length > 0) {
        bands.push(curGroup);
        curGroup = [];
        bandMaxBottom = -1;
      }
    };

    for (const item of ySorted) {
      const iy = item.y || 0;
      const ih = item.height || 40;
      if (isBandDivider(item)) {
        flushGroup();
        bands.push([item]);
        continue;
      }
      if (curGroup.length > 0 && iy >= bandMaxBottom + 48) {
        flushGroup();
      }
      curGroup.push(item);
      bandMaxBottom = Math.max(bandMaxBottom, iy + ih);
    }
    flushGroup();

    const ordered = [];
    for (const band of bands) {
      if (band.length <= 1) {
        ordered.push(...band);
        continue;
      }
      const byX = [...band].sort((a, b) => (a.x || 0) - (b.x || 0) || (a.y || 0) - (b.y || 0));
      const clusters = [];
      for (const item of byX) {
        const ix = item.x || 0;
        const iw = item.width || 120;
        const ixEnd = ix + iw;
        let match = null;
        for (const cl of clusters) {
          const overlap = Math.min(cl.maxX, ixEnd) - Math.max(cl.minX, ix);
          const minW = Math.max(1, Math.min(iw, cl.maxX - cl.minX));
          if (overlap > Math.min(12, minW * 0.25) && overlap / minW >= 0.2) {
            match = cl;
            break;
          }
        }
        if (match) {
          match.items.push(item);
          match.minX = Math.min(match.minX, ix);
          match.maxX = Math.max(match.maxX, ixEnd);
        } else {
          clusters.push({ minX: ix, maxX: ixEnd, items: [item] });
        }
      }
      clusters.sort((a, b) => a.minX - b.minX);
      for (const cl of clusters) {
        cl.items.sort((a, b) => (a.y || 0) - (b.y || 0) || (a.x || 0) - (b.x || 0));
        ordered.push(...cl.items);
      }
    }
    return ordered;
  }

  function syncAllPagesFromView(sourceViewKey) {
    const srcW = VIEWPORTS[sourceViewKey].width;
    const navMenus = project.navigation?.menus || [];
    for (const page of state.pages) {
      const srcView = getViewAcorn(page, sourceViewKey);
      if (!srcView) continue;
      for (const vk of VP_ORDER) {
        if (vk === sourceViewKey) continue;
        const tgtView = getViewAcorn(page, vk);
        if (!tgtView) continue;
        const tgtW = VIEWPORTS[vk].width;
        const isNarrowing = tgtW < srcW;
        const srcItems = orderItemsForSync(srcView.children || [], srcW, isNarrowing);
        const prevVis = {};
        (tgtView.children || []).forEach(c => {
          if (c.viewSyncId) prevVis[c.viewSyncId] = c.visible !== false;
        });

        const nextChildren = [];
        let cursorY = 16;
        let prevSrcBottom = 0;
        let cursorX = 24;
        let rowH = 0;

        srcItems.forEach((src, idx) => {
          const clone = JSON.parse(JSON.stringify(src));
          const assignIds = (node, pId) => {
            node.id = createId(`acorn_${vk}_${idx}`);
            node.parentId = pId;
            node.children = node.children || [];
            node.children.forEach(ch => assignIds(ch, node.id));
          };
          assignIds(clone, tgtView.id);
          if (clone.viewSyncId && prevVis[clone.viewSyncId] !== undefined) {
            clone.visible = prevVis[clone.viewSyncId];
          }

          const oldCloneW = src.width || 160;
          const isEdge = (src.x || 0) <= 14 && ((src.x || 0) + (src.width || 0)) >= srcW - 14;
          const cloneMenu = clone.widgetRole === "nav"
            ? (navMenus.find(m => m.id === (clone.menuId || project.navigation?.activeMenuId)) || navMenus[0])
            : null;
          const isHorizontalNav = clone.widgetRole === "nav" && cloneMenu?.orientation !== "vertical";

          if (isEdge) {
            clone.x = 0;
            clone.width = tgtW;
            clone.y = isNarrowing ? Math.max(cursorY, src.y || 0) : (src.y || 0);
          } else if (isNarrowing) {
            clone.x = 16;
            clone.y = (src.y || 0) >= prevSrcBottom ? Math.max(cursorY, src.y || 0) : cursorY;
            clone.width = Math.min(tgtW - 32, Math.max(120, clone.width || 240));
          } else if (srcW <= 640) {
            const w = Math.min(Math.round((tgtW - 64) / 2), Math.max(220, clone.width || 280));
            if (cursorX + w > tgtW - 24) {
              cursorX = 24;
              cursorY += rowH + 20;
              rowH = 0;
            }
            clone.x = cursorX;
            clone.y = cursorY;
            clone.width = w;
            cursorX += w + 20;
          } else {
            const sx = tgtW / srcW;
            clone.x = Math.round((src.x || 0) * sx);
            clone.width = Math.round(oldCloneW * sx);
            clone.y = src.y || 0;
          }

          if (isHorizontalNav && isNarrowing) {
            // Keep horizontal Navigation v2 bars single-row compact at mobile width instead of stacking children
            clone.x = 0;
            clone.width = tgtW;
            clone.height = Math.min(64, Math.max(48, src.height || 56));
          } else if (clone.type === "group" && !isLeafAcorn(clone)) {
            layoutContainerChildrenForWidth(clone, oldCloneW, clone.width, isNarrowing);
          } else {
            syncLeafChildSize(clone);
          }

          if (isEdge && isNarrowing) {
            cursorY = clone.y + (clone.height || 64) + 16;
            prevSrcBottom = (src.y || 0) + (src.height || 64);
          } else if (!isEdge && isNarrowing) {
            cursorY = clone.y + (clone.height || 120) + 16;
            prevSrcBottom = Math.max(prevSrcBottom, (src.y || 0) + (src.height || 120));
          } else if (!isEdge && srcW <= 640) {
            rowH = Math.max(rowH, clone.height || 120);
          }
          nextChildren.push(clone);
        });

        tgtView.children = nextChildren;
        tgtView.height = Math.max(DEFAULT_VIEW_HEIGHT, ...nextChildren.map(c => (c.y || 0) + (c.height || 120) + 32));
      }
    }
    recordHistory(`Synced all PAGES from ${VIEWPORTS[sourceViewKey].shortLabel}`);
  }

  function applyPageTemplate(page, template = "blank") {
    if (!page || template === "blank") return;
    const prevStack = [...state.focusStack];
    const prevVp = state.currentViewport;
    state.focusStack = [page.id];
    state.currentViewport = "normal";

    if (template === "portfolio") {
      addNavPreset("top-bar");
      addHtmlElementAcorn("heading", { x: 48, y: 80, width: 480, height: 48, isClick: false, overrides: { text: "Selected Works & Portfolio" } });
      const img1 = addHtmlElementAcorn("image", { x: 48, y: 152, width: 272, height: 192, isClick: false, overrides: { onClickAction: "lightbox", caption: "Series I — Dawn Light" } });
      const img2 = addHtmlElementAcorn("image", { x: 344, y: 152, width: 272, height: 240, isClick: false, overrides: { onClickAction: "lightbox", caption: "Series II — Coastline" } });
      const img3 = addHtmlElementAcorn("image", { x: 640, y: 152, width: 272, height: 176, isClick: false, overrides: { onClickAction: "lightbox", caption: "Series III — Form" } });
      state.selectedIds = [img1.id, img2.id, img3.id];
      const gallery = groupSelected();
      if (gallery) updateContainerLayout(gallery, { mode: "masonry", gridCols: 3, gap: 16, padding: 12 });
    } else if (template === "restaurant") {
      addNavPreset("top-bar");
      addHtmlElementAcorn("heading", { x: 48, y: 80, width: 420, height: 48, isClick: false, overrides: { text: "Seasonal Kitchen & Menu" } });
      addHtmlElementAcorn("text", { x: 48, y: 136, width: 520, height: 48, isClick: false, overrides: { text: "**Wood-fired plates**, local produce, and natural wines served nightly." } });
      addHtmlElementAcorn("table", {
        x: 48, y: 204, width: 560, height: 160, isClick: false,
        overrides: { columns: ["Dish", "Notes", "Price"], rows: [["Sourdough & Cultured Butter", "House fermented", "$9"], ["Charred Maitake", "Herb emulsion", "$19"], ["Wild Sea Bass", "Fennel & citrus", "$34"]] }
      });
    } else if (template === "contact") {
      addNavPreset("top-bar");
      addHtmlElementAcorn("heading", { x: 48, y: 80, width: 420, height: 48, isClick: false, overrides: { text: "Get in Touch" } });
      const f1 = addHtmlElementAcorn("textbox", { x: 48, y: 156, width: 380, height: 40, isClick: false, overrides: { placeholder: "Your Name", required: true } });
      const f2 = addHtmlElementAcorn("email", { x: 48, y: 212, width: 380, height: 40, isClick: false, overrides: { placeholder: "you@example.com", required: true } });
      const f3 = addHtmlElementAcorn("textarea", { x: 48, y: 268, width: 380, height: 100, isClick: false, overrides: { placeholder: "Tell us about your project..." } });
      const f4 = addHtmlElementAcorn("button", { x: 48, y: 384, width: 160, height: 42, isClick: false, overrides: { text: "Send Message" } });
      state.selectedIds = [f1.id, f2.id, f3.id, f4.id];
      const formBox = groupSelected();
      if (formBox) {
        updateContainerLayout(formBox, { mode: "flex-col", gap: 12, padding: 16 });
        formBox.formSuccessMsg = "Thanks! We will reply within 1 business day.";
        syncNonLayoutToOtherViews(formBox);
      }
    }

    state.focusStack = prevStack;
    state.currentViewport = prevVp;
  }

  function createPageAcorn(name, template = "blank") {
    const page = addPageAcornToProject(project, name);
    state.focusStack = [page.id];
    state.selectedIds = [];
    applyPageTemplate(page, template);
    syncAutoMenusWithPages(project);
    resetHistory(`Created ${page.name}`);
    notify("page-create");
    return page;
  }

  function duplicatePageAcorn(pageId) {
    const copy = duplicatePageAcornInProject(project, pageId);
    if (!copy) return null;
    state.focusStack = [copy.id];
    state.selectedIds = [];
    syncAutoMenusWithPages(project);
    resetHistory(`Duplicated ${copy.name}`);
    notify("page-duplicate");
    return copy;
  }

  function renamePageAcorn(pageId, newName) {
    const page = state.pages.find(p => p.id === pageId);
    const trimmed = String(newName || "").trim();
    if (!page || !trimmed) return false;
    page.name = trimmed;
    syncAutoMenusWithPages(project);
    notify("page-rename");
    return true;
  }

  function deletePageAcorn(pageId) {
    const ok = deletePageAcornFromProject(project, pageId);
    if (!ok) return false;
    if (state.focusStack[0] === pageId) {
      state.focusStack = state.pages.length > 0 ? [state.pages[0].id] : [];
    }
    state.selectedIds = [];
    syncAutoMenusWithPages(project);
    notify("page-delete");
    return true;
  }

  function setHomePageAcorn(pageId) {
    const pages = getPageAcorns(project.root);
    const idx = pages.findIndex(p => p.id === pageId);
    if (idx <= 0) return idx === 0;
    const [target] = pages.splice(idx, 1);
    pages.unshift(target);
    pages.forEach((p, i) => { p.zIndex = i + 1; });
    syncAutoMenusWithPages(project);
    resetHistory(`Set ${target.name} as Home`);
    notify("page-home");
    return true;
  }

  function copyPageStyle(pageId) {
    const page = state.pages.find(p => p.id === pageId);
    if (!page) return null;
    ensurePageMetadata(page);
    const copied = {
      background: structuredClone(page.background),
      typography: structuredClone(page.typography),
      maxWidth: page.maxWidth,
      padding: page.padding,
      overflowX: page.overflowX,
      smoothScroll: page.smoothScroll
    };
    state.copiedPageStyle = copied;
    return copied;
  }

  function pastePageStyle(pageId) {
    if (!state.copiedPageStyle) return false;
    const page = state.pages.find(p => p.id === pageId);
    if (!page) return false;
    ensurePageMetadata(page);
    page.background = structuredClone(state.copiedPageStyle.background);
    page.typography = structuredClone(state.copiedPageStyle.typography);
    page.maxWidth = state.copiedPageStyle.maxWidth;
    page.padding = state.copiedPageStyle.padding;
    page.overflowX = state.copiedPageStyle.overflowX;
    page.smoothScroll = state.copiedPageStyle.smoothScroll;
    notify("page-paste-style");
    return true;
  }

  function saveSelectedAsComponent() {
    if (state.selectedIds.length !== 1) return null;
    const l = findLayerById(state.selectedIds[0]);
    if (!l) return null;
    if (!l.syncId) l.syncId = createId("sync");
    l.syncEnabled = true;
    const tpl = JSON.parse(JSON.stringify(l));
    const idx = project.components.findIndex(c => c.syncId === l.syncId);
    if (idx !== -1) project.components[idx] = tpl;
    else project.components.push(tpl);
    state.leftTab = "components";
    notify("component-save");
    return tpl;
  }

  function insertComponent(syncId) {
    const sc = getCurrentScopeAcorn();
    if (!sc) return null;
    const tpl = project.components.find(c => c.syncId === syncId);
    if (!tpl) return null;
    const inst = JSON.parse(JSON.stringify(tpl));
    const assignIds = (node, pId) => {
      node.id = createId("acorn");
      node.parentId = pId;
      node.children = node.children || [];
      node.children.forEach(ch => assignIds(ch, node.id));
    };
    assignIds(inst, sc.id);
    inst.viewSyncId = createId("vs");
    inst.zIndex = getLayers().length + 1;
    syncLeafChildSize(inst);
    getLayers().push(inst);
    syncAddAcornToOtherViews(inst, sc);
    state.selectedIds = [inst.id];
    recordHistory(`Inserted synced ${inst.name}`);
    return inst;
  }

  function unlinkSelectedAcorn() {
    const l = findLayerById(state.selectedIds[0]);
    if (!l) return false;
    delete l.syncId;
    delete l.syncEnabled;
    recordHistory(`Unlinked ${l.name}`);
    return true;
  }

  function toggleScopeAcornSync() {
    const sc = getCurrentScopeAcorn();
    if (!sc || !sc.syncId) return false;
    sc.syncEnabled = sc.syncEnabled === false;
    if (sc.syncEnabled) syncComponentInstances(sc);
    notify("scope-sync");
    return true;
  }

  function buildResponsiveSiteAnalysis() {
    const page = getCurrentPageAcorn() || state.pages[0];
    const normView = getViewAcorn(page, "normal");
    const list = normView ? (normView.children || []) : getLayers();
    const items = list.map(layer => ({ layer, ...inferAcornResponsiveRule(layer, page) }));
    const rowClusters = [];
    for (const it of items) {
      const norm = it.samples.find(s => s.vp === "normal");
      const mob = it.samples.find(s => s.vp === "mobile");
      if (!norm || !mob || !norm.visible || !mob.visible) continue;
      const yc = norm.y + norm.height / 2;
      let cl = rowClusters.find(c => Math.abs(c.yc - yc) < 36);
      if (!cl) {
        cl = { yc, items: [] };
        rowClusters.push(cl);
      }
      cl.items.push({ it, norm, mob });
    }
    return { scope: page, items, reflowRows: rowClusters.filter(c => c.items.length >= 2), flatCount: getFlatContentNodes(list).length };
  }

  resetHistory("Initial Canvas");

  return {
    state,
    getCurrentPageAcorn,
    getCurrentScopeAcorn,
    getLayers,
    setLayers,
    findLayerById,
    findNodeInActiveView,
    getActiveCanvasDimensions,
    notify,
    recordHistory,
    jumpHistory,
    loadProject,
    addHtmlElementAcorn,
    addAcornInsideContainer,
    appendCompositeItem,
    reorderChildItem,
    duplicateChildItem,
    deleteChildItem,
    toggleChildItemProp,
    setContainerWidgetRole,
    convertAcornToEditableContainer,
    getGuides,
    addGuide,
    updateGuide,
    removeGuide,
    clearAllGuides,
    addBlankContainerAcorn,
    insertSectionSnippet,
    updateProjectToken,
    updateProjectCustomCode,
    addUploadedOrPastedImage,
    nudgeSelectedBy,
    moveLayerOrder,
    nudgeLayerPriority,
    dropLayerPriority,
    alignSingleLayer,
    alignSelected,
    groupSelected,
    ungroupSelected,
    duplicateSelected,
    deleteSelected,
    syncAllPagesFromView,
    syncNonLayoutToOtherViews,
    updateAcornProp,
    updateContainerLayout,
    updateChildSizing,
    addNavPreset,
    updateHtmlProp,
    copySelectedStyle,
    pasteStyleToSelected,
    syncGlobalAcornAcrossPages,
    renameAcorn,
    syncComponentInstances,
    syncAllActiveComponents,
    createPageAcorn,
    duplicatePageAcorn,
    renamePageAcorn,
    deletePageAcorn,
    setHomePageAcorn,
    copyPageStyle,
    pastePageStyle,
    applyPageTemplate,
    saveSelectedAsComponent,
    insertComponent,
    unlinkSelectedAcorn,
    toggleScopeAcornSync,
    buildResponsiveSiteAnalysis
  };
}
