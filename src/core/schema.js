import {
  BASE_WIDTH,
  DEFAULT_RULER_ENABLED,
  DEFAULT_VIEW_HEIGHT,
  DEFAULT_VIEWPORT,
  ELEMENT_TYPES,
  OAK_SCHEMA_VERSION,
  VIEWPORTS,
  VP_ORDER,
  getDefaultElementTemplate
} from "./constants.js";

let _idSeq = 0;

/** Generate a unique deterministic-friendly runtime ID. */
export function createId(prefix = "acorn") {
  _idSeq = (_idSeq + 1) % 100000;
  return `${prefix}_${Date.now()}_${_idSeq}_${Math.floor(Math.random() * 1000)}`;
}

/** Create a single VIEW Acorn (mobile, normal, wide, xwide) for a PAGE. */
export function makeViewAcorn(pageId, viewKey, zIndex) {
  const vp = VIEWPORTS[viewKey];
  if (!vp) throw new Error(`Unknown viewport key: ${viewKey}`);
  return {
    id: `${pageId}_view_${viewKey}`,
    name: vp.shortLabel,
    type: "view",
    viewKey,
    parentId: pageId,
    x: 0,
    y: 0,
    width: vp.width,
    height: DEFAULT_VIEW_HEIGHT,
    zIndex,
    children: []
  };
}

/** Create a PAGE Acorn containing all 4 VIEW Acorns. */
export function makePageAcorn(id, name, zIndex = 1) {
  const page = {
    id,
    name,
    type: "page",
    parentId: "oak",
    x: 0,
    y: 0,
    width: BASE_WIDTH,
    height: DEFAULT_VIEW_HEIGHT,
    zIndex,
    children: []
  };
  page.children = VP_ORDER.map((vk, idx) => makeViewAcorn(id, vk, idx + 1));
  return page;
}

/**
 * Recursively enforce `parentId` and `children[]` across the entire Oak tree.
 * Root Oak always has `parentId: null`; every other node tracks `parentId` and `children[]`.
 */
export function linkAcornTree(node, parentId = null) {
  if (!node || typeof node !== "object") return node;
  node.parentId = parentId;
  node.children = Array.isArray(node.children) ? node.children : [];
  for (const child of node.children) {
    linkAcornTree(child, node.id);
  }
  return node;
}

/**
 * Create a fresh default oak project:
 * Root Oak (`parentId: null`) -> one blank `Home` PAGE open in NORMAL VIEW, Ruler OFF.
 */
export function createDefaultOakProject(name = "Untitled.oak") {
  const homePage = makePageAcorn("page_home", "Home", 1);
  const root = linkAcornTree({
    id: "oak",
    name: "Oak",
    type: "root",
    parentId: null,
    children: [homePage]
  }, null);

  return {
    schemaVersion: OAK_SCHEMA_VERSION,
    name,
    settings: {
      currentViewport: DEFAULT_VIEWPORT,
      rulerEnabled: DEFAULT_RULER_ENABLED,
      showGrid: true,
      snapEnabled: true
    },
    root,
    components: []
  };
}

/** Return all PAGE Acorns under the Oak root. */
export function getPageAcorns(root) {
  return root && Array.isArray(root.children) ? root.children : [];
}

/** Return the VIEW Acorn for a given PAGE and viewport key. */
export function getViewAcorn(page, vpKey = DEFAULT_VIEWPORT) {
  if (!page || !Array.isArray(page.children)) return null;
  return page.children.find(v => v.viewKey === vpKey) || page.children[0] || null;
}

/** Resolve the currently active scope Acorn from focusStack ([pageId, ...containerIds]). */
export function getScopeAcorn(root, focusStack, vpKey = DEFAULT_VIEWPORT) {
  if (!root || !Array.isArray(focusStack) || focusStack.length === 0) return null;
  const page = getPageAcorns(root).find(p => p.id === focusStack[0]);
  if (!page) return null;
  let cur = getViewAcorn(page, vpKey);
  for (let i = 1; i < focusStack.length && cur; i++) {
    const target = focusStack[i];
    cur = (cur.children || []).find(c => c.id === target || c.viewSyncId === target) || null;
  }
  return cur;
}

/** Recursively find an Acorn or HTML node by ID within a node list. */
export function findAcornById(id, list) {
  for (const item of list || []) {
    if (item.id === id) return item;
    if (Array.isArray(item.children) && item.children.length > 0) {
      const found = findAcornById(id, item.children);
      if (found) return found;
    }
  }
  return null;
}

/** Collect all leaf HTML elements / non-group content nodes in a list. */
export function getFlatContentNodes(list) {
  const out = [];
  for (const item of list || []) {
    if (item.type === "group" && Array.isArray(item.children)) {
      out.push(...getFlatContentNodes(item.children));
    } else {
      out.push(item);
    }
  }
  return out;
}

/** True when `node` is a 1:1 Leaf ACORN wrapping a single non-group HTML element. */
export function isLeafAcorn(node) {
  return !!(
    node &&
    node.type === "group" &&
    Array.isArray(node.children) &&
    node.children.length === 1 &&
    node.children[0].type !== "group"
  );
}

/** Return the single HTML element child of a 1:1 Leaf ACORN, or null. */
export function getLeafHtmlChild(node) {
  return isLeafAcorn(node) ? node.children[0] : null;
}

/**
 * Enforce the 1:1 Leaf ACORN invariant:
 * the HTML element child always occupies 100% x 100% of its parent Leaf ACORN
 * (`x: 0, y: 0, width: parent.width, height: parent.height`).
 */
export function syncLeafChildSize(acorn) {
  if (!isLeafAcorn(acorn)) return false;
  const child = acorn.children[0];
  child.x = 0;
  child.y = 0;
  child.width = acorn.width || 120;
  child.height = acorn.height || 32;
  child.parentId = acorn.id;
  child.children = Array.isArray(child.children) ? child.children : [];
  return true;
}

/** Recursively enforce 1:1 Leaf ACORN sizes across an entire subtree. */
export function enforceLeafSizesInTree(node) {
  if (!node) return;
  if (isLeafAcorn(node)) {
    syncLeafChildSize(node);
  }
  if (Array.isArray(node.children)) {
    for (const ch of node.children) enforceLeafSizesInTree(ch);
  }
}

/** Update an Acorn's geometry and keep its 1:1 Leaf HTML child synchronized. */
export function setAcornBox(acorn, box) {
  if (!acorn || !box) return;
  Object.assign(acorn, box);
  syncLeafChildSize(acorn);
}

/** Create an HTML element node (always carries `children: []` per tree rule). */
export function createHtmlElementNode(type, overrides = {}, fgColor = "#2563eb") {
  if (!ELEMENT_TYPES.has(type)) {
    throw new Error(`Unsupported v1.0 HTML element type: ${type}`);
  }
  const tpl = getDefaultElementTemplate(type, fgColor);
  const id = overrides.id || createId("el");
  return {
    id,
    type,
    parentId: overrides.parentId || null,
    x: 0,
    y: 0,
    zIndex: overrides.zIndex ?? 1,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    children: [],
    ...tpl,
    ...overrides
  };
}

/**
 * Wrap an HTML element node inside a 1:1 Leaf ACORN (`type: "group"`)
 * positioned at `(x, y)` inside `parentAcorn`, enforcing `100% x 100%` child sizing.
 */
export function wrapInLeafAcorn(htmlNode, parentAcorn, opts = {}) {
  const wrapperId = opts.id || createId("acorn");
  const w = opts.width ?? htmlNode.width ?? 224;
  const h = opts.height ?? htmlNode.height ?? 48;
  const x = opts.x ?? 96;
  const y = opts.y ?? 240;
  const zIndex = opts.zIndex ?? ((parentAcorn?.children?.length || 0) + 1);
  const viewSyncId = opts.viewSyncId || createId("vs");

  const child = linkAcornTree({
    ...htmlNode,
    x: 0,
    y: 0,
    width: w,
    height: h,
    zIndex: 1,
    children: []
  }, wrapperId);

  const wrapper = linkAcornTree({
    id: wrapperId,
    viewSyncId,
    name: opts.name || `${htmlNode.name || htmlNode.type} Acorn`,
    type: "group",
    x,
    y,
    width: w,
    height: h,
    zIndex,
    rotation: opts.rotation ?? 0,
    opacity: opts.opacity ?? 1,
    visible: opts.visible !== false,
    locked: Boolean(opts.locked),
    children: [child]
  }, parentAcorn ? parentAcorn.id : null);

  syncLeafChildSize(wrapper);
  return wrapper;
}

/** Create a blank Container Acorn (`type: "group"`). */
export function createContainerAcorn(opts = {}, parentId = null) {
  const id = opts.id || createId("acorn");
  return linkAcornTree({
    id,
    viewSyncId: opts.viewSyncId || createId("vs"),
    name: opts.name || "Acorn",
    type: "group",
    x: opts.x ?? 96,
    y: opts.y ?? 96,
    width: opts.width ?? 240,
    height: opts.height ?? 140,
    zIndex: opts.zIndex ?? 1,
    rotation: opts.rotation ?? 0,
    opacity: opts.opacity ?? 1,
    visible: opts.visible !== false,
    locked: Boolean(opts.locked),
    collapsed: Boolean(opts.collapsed),
    children: opts.children || []
  }, parentId);
}

/** Add a new PAGE Acorn to the project and return it. */
export function addPageAcornToProject(project, name) {
  const cleanName = String(name || "").trim();
  if (!cleanName) throw new Error("Page name cannot be empty.");
  const pages = getPageAcorns(project.root);
  const page = makePageAcorn(createId("page"), cleanName, pages.length + 1);
  page.parentId = project.root.id;
  pages.push(page);
  return page;
}

/** Delete a PAGE Acorn from the project by ID. Returns true if removed. */
export function deletePageAcornFromProject(project, pageId) {
  const pages = getPageAcorns(project.root);
  const idx = pages.findIndex(p => p.id === pageId);
  if (idx === -1) return false;
  pages.splice(idx, 1);
  pages.forEach((p, i) => { p.zIndex = i + 1; });
  return true;
}

/**
 * Validate an oak project structure against the recursive Oak Tree and 1:1 Leaf ACORN rules.
 * Returns `{ valid: boolean, errors: string[] }`.
 */
export function validateOakProject(project) {
  const errors = [];
  if (!project || typeof project !== "object") {
    return { valid: false, errors: ["Project must be an object."] };
  }
  const root = project.root;
  if (!root || root.type !== "root" || root.id !== "oak") {
    errors.push("Root node must have id 'oak' and type 'root'.");
    return { valid: false, errors };
  }
  if (root.parentId !== null) {
    errors.push("Root Oak node must have parentId: null.");
  }
  if (!Array.isArray(root.children)) {
    errors.push("Root Oak node must have a children array.");
    return { valid: false, errors };
  }

  for (const page of root.children) {
    if (page.type !== "page") {
      errors.push(`Root child '${page?.id}' must have type 'page'.`);
      continue;
    }
    if (page.parentId !== root.id) {
      errors.push(`Page '${page.id}' must have parentId '${root.id}'.`);
    }
    const views = Array.isArray(page.children) ? page.children : [];
    const viewKeys = new Set(views.map(v => v.viewKey));
    for (const vk of VP_ORDER) {
      if (!viewKeys.has(vk)) {
        errors.push(`Page '${page.id}' is missing required VIEW '${vk}'.`);
      }
    }
  }

  const walkNode = (node, expectedParentId) => {
    if (!node || typeof node !== "object") {
      errors.push("Encountered null or non-object node in tree.");
      return;
    }
    if (node.id !== "oak" && node.parentId !== expectedParentId) {
      errors.push(`Node '${node.id}' has parentId '${node.parentId}', expected '${expectedParentId}'.`);
    }
    if (!Array.isArray(node.children)) {
      errors.push(`Node '${node.id}' must have a children array.`);
      return;
    }
    if (isLeafAcorn(node)) {
      const ch = node.children[0];
      if (ch.x !== 0 || ch.y !== 0 || ch.width !== node.width || ch.height !== node.height) {
        errors.push(`Leaf Acorn '${node.id}' violates 1:1 sizing rule.`);
      }
    }
    for (const child of node.children) {
      walkNode(child, node.id);
    }
  };

  walkNode(root, null);
  return { valid: errors.length === 0, errors };
}
