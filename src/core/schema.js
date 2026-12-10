import {
  BASE_WIDTH,
  DEFAULT_CHILD_SIZING,
  DEFAULT_CONTAINER_LAYOUT,
  DEFAULT_PAGE_BACKGROUND,
  DEFAULT_PAGE_TYPOGRAPHY,
  DEFAULT_PROJECT_TOKENS,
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

/** Ensure expanded layout, background, typography, and SEO metadata exist on a PAGE Acorn. */
export function ensurePageMetadata(page) {
  if (!page || typeof page !== "object") return page;
  page.slug = typeof page.slug === "string" ? page.slug : "";
  page.maxWidth = page.maxWidth || "100%";
  page.padding = Number.isFinite(Number(page.padding)) ? Number(page.padding) : 0;
  page.overflowX = page.overflowX === "visible" ? "visible" : "hidden";
  page.smoothScroll = page.smoothScroll !== false;
  page.background = { ...DEFAULT_PAGE_BACKGROUND, ...(page.background || {}) };
  page.typography = { ...DEFAULT_PAGE_TYPOGRAPHY, ...(page.typography || {}) };
  page.seo = {
    title: page.seo?.title ?? page.name ?? "Page",
    description: page.seo?.description ?? "",
    ogImage: page.seo?.ogImage ?? "",
    favicon: page.seo?.favicon ?? "",
    lang: page.seo?.lang || "en",
    noindex: Boolean(page.seo?.noindex),
    canonicalUrl: page.seo?.canonicalUrl ?? "",
    jsonLdType: page.seo?.jsonLdType ?? ""
  };
  page.customCode = {
    head: page.customCode?.head ?? "",
    body: page.customCode?.body ?? ""
  };
  return page;
}

export function ensureProjectTokens(project) {
  if (!project || typeof project !== "object") return { ...DEFAULT_PROJECT_TOKENS };
  project.tokens = {
    ...DEFAULT_PROJECT_TOKENS,
    ...(project.tokens && typeof project.tokens === "object" ? project.tokens : {})
  };
  return project.tokens;
}

export function ensureProjectCustomCode(project) {
  if (!project || typeof project !== "object") return { head: "", body: "" };
  project.customCode = {
    head: project.customCode?.head ?? "",
    body: project.customCode?.body ?? ""
  };
  return project.customCode;
}

/** Create a PAGE Acorn containing all 4 VIEW Acorns. */
export function makePageAcorn(id, name, zIndex = 1) {
  const page = ensurePageMetadata({
    id,
    name,
    type: "page",
    parentId: "oak",
    x: 0,
    y: 0,
    width: BASE_WIDTH,
    height: DEFAULT_VIEW_HEIGHT,
    zIndex,
    seo: { title: name },
    children: []
  });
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

export function createDefaultNavigation(homePageId = "page_home") {
  return {
    activeMenuId: "nav_main",
    menus: [
      {
        id: "nav_main",
        name: "Main Menu",
        orientation: "horizontal",
        sticky: false,
        autoSyncPages: false,
        includeThemeToggle: false,
        mobileMode: "dots",
        collapseAt: 768,
        includeSearch: false,
        searchPlaceholder: "Search...",
        mobileCtaPlacement: "header",
        brandLabel: "oak Site",
        cta: { label: "Get Started", linkTo: "", href: "" },
        items: [
          { id: "nav_item_home", label: "Home", linkTo: homePageId, href: "", children: [] }
        ]
      }
    ]
  };
}

export function ensureProjectNavigation(project) {
  if (!project || typeof project !== "object") return createDefaultNavigation();
  const homeId = getPageAcorns(project.root)?.[0]?.id || "page_home";
  if (!project.navigation || !Array.isArray(project.navigation.menus) || project.navigation.menus.length === 0) {
    project.navigation = createDefaultNavigation(homeId);
    return project.navigation;
  }
  project.navigation.menus = project.navigation.menus.map((m, idx) => {
    const rawMode = m.mobileMode === "hamburger" ? "drawer" : m.mobileMode;
    const parsedCollapse = Number(m.collapseAt);
    m.id = m.id || `nav_${idx + 1}`;
    m.name = m.name || `Menu ${idx + 1}`;
    m.orientation = m.orientation === "vertical" ? "vertical" : "horizontal";
    m.sticky = Boolean(m.sticky);
    m.autoSyncPages = Boolean(m.autoSyncPages);
    m.includeThemeToggle = Boolean(m.includeThemeToggle);
    m.mobileMode = ["drawer", "dots", "bottom-tabs"].includes(rawMode) ? rawMode : "dots";
    m.collapseAt = [640, 768, 960, 1024].includes(parsedCollapse) ? parsedCollapse : 768;
    m.includeSearch = Boolean(m.includeSearch);
    m.searchPlaceholder = typeof m.searchPlaceholder === "string" && m.searchPlaceholder.trim() ? m.searchPlaceholder : "Search...";
    m.mobileCtaPlacement = m.mobileCtaPlacement === "drawer" ? "drawer" : "header";
    m.brandLabel = m.brandLabel ?? "oak Site";
    m.cta = {
      label: m.cta?.label ?? "",
      linkTo: m.cta?.linkTo ?? "",
      href: m.cta?.href ?? ""
    };
    m.items = Array.isArray(m.items)
      ? m.items.map((it, i) => ({
          id: it.id || `nav_item_${i + 1}`,
          label: it.label || "Link",
          linkTo: it.linkTo || "",
          href: it.href || "",
          children: Array.isArray(it.children)
            ? it.children.map((sub, j) => ({
                id: sub.id || `nav_sub_${i + 1}_${j + 1}`,
                label: sub.label || "Sub-link",
                linkTo: sub.linkTo || "",
                href: sub.href || ""
              }))
            : []
        }))
      : [];
    return m;
  });
  if (!project.navigation.menus.some(m => m.id === project.navigation.activeMenuId)) {
    project.navigation.activeMenuId = project.navigation.menus[0].id;
  }
  return project.navigation;
}

/** Sync any navigation menu with `autoSyncPages: true` to match `project.root.children` (PAGEs). */
export function syncAutoMenusWithPages(project) {
  const nav = ensureProjectNavigation(project);
  const pages = getPageAcorns(project.root);
  for (const menu of nav.menus) {
    if (!menu.autoSyncPages) continue;
    const prevByPageId = new Map((menu.items || []).filter(it => it.linkTo).map(it => [it.linkTo, it]));
    menu.items = pages.map((page, idx) => {
      const prev = prevByPageId.get(page.id);
      return {
        id: prev?.id || `nav_page_${page.id}_${idx}`,
        label: page.name,
        linkTo: page.id,
        href: prev?.href || "",
        children: Array.isArray(prev?.children) ? prev.children : []
      };
    });
  }
  reconcileNavContainerChildren(project);
  return nav;
}

/**
 * Reconcile child ACORNs (nav-brand, nav-link, nav-theme, nav-cta) inside all
 * bound `widgetRole === "nav"` container ACORNs across every PAGE and VIEW.
 */
export function reconcileNavContainerChildren(project, targetMenuId = null, fgColor = null) {
  if (!project?.root) return 0;
  const nav = ensureProjectNavigation(project);
  const accent = fgColor || project.tokens?.primaryColor || "#2563eb";
  const pages = getPageAcorns(project.root);
  let reconciledCount = 0;

  const walkContainers = (list, ownerParentId) => {
    for (const node of list || []) {
      if (!node || node.type !== "group" || isLeafAcorn(node)) continue;
      if (node.widgetRole === "nav") {
        const menuId = node.menuId || nav.activeMenuId;
        const menu = nav.menus.find(m => m.id === menuId) || nav.menus[0];
        if (menu && (!targetMenuId || menu.id === targetMenuId)) {
          node.menuId = menu.id;
          const existing = Array.isArray(node.children) ? node.children : [];
          const getPart = (c, idx) => {
            if (c.widgetPart) return c.widgetPart;
            const leafType = getLeafHtmlChild(c)?.type;
            if (leafType === "navlink") return "nav-link";
            if (leafType === "themetoggle") return "nav-theme";
            if (leafType === "button") return "nav-cta";
            if (leafType === "heading" && idx === 0) return "nav-brand";
            return "";
          };
          const existingBrand = existing.find((c, idx) => getPart(c, idx) === "nav-brand");
          const existingLinks = existing.filter((c, idx) => getPart(c, idx) === "nav-link");
          const existingCta = existing.find((c, idx) => getPart(c, idx) === "nav-cta");
          const existingTheme = existing.find((c, idx) => getPart(c, idx) === "nav-theme");
          const customChildren = existing.filter(
            (c, idx) => !["nav-brand", "nav-link", "nav-cta", "nav-theme"].includes(getPart(c, idx))
          );

          const sampleLeaf = existingLinks.length > 0 ? getLeafHtmlChild(existingLinks[0]) : null;
          const linkFontSize = sampleLeaf?.fontSize || 14;
          const linkFontWeight = sampleLeaf?.fontWeight || "500";
          const linkColor = sampleLeaf?.color || getLeafHtmlChild(existingBrand)?.color || "#18181b";
          const linkHeight = existingLinks[0]?.height || 28;

          const nextChildren = [];

          // 1. Brand
          if (existingBrand) {
            const brandLeaf = getLeafHtmlChild(existingBrand);
            if (brandLeaf) brandLeaf.text = menu.brandLabel || "oak Site";
            nextChildren.push(existingBrand);
          } else {
            nextChildren.push(wrapInLeafAcorn(
              createHtmlElementNode("heading", {
                name: "Nav Brand",
                text: menu.brandLabel || "oak Site",
                fontSize: 16,
                fontWeight: "700",
                color: linkColor
              }, accent),
              node,
              {
                x: 0,
                y: 0,
                width: 128,
                height: 30,
                zIndex: 1,
                widgetPart: "nav-brand",
                viewSyncId: `${node.viewSyncId || node.id}_nav_brand`
              }
            ));
          }

          // 2. Nav Links
          const usedLinks = new Set();
          (menu.items || []).forEach((it, idx) => {
            let match = existingLinks.find(c => !usedLinks.has(c) && c.navItemId && c.navItemId === it.id);
            if (!match && it.linkTo) {
              match = existingLinks.find(c => !usedLinks.has(c) && c.linkTo === it.linkTo);
            }
            if (!match) {
              match = existingLinks.find(c => !usedLinks.has(c) && getLeafHtmlChild(c)?.text === it.label);
            }
            if (!match && idx < existingLinks.length && !usedLinks.has(existingLinks[idx])) {
              const cand = existingLinks[idx];
              const reservedElsewhere = cand.linkTo && menu.items.some((other, oi) => oi > idx && other.linkTo === cand.linkTo);
              if (!reservedElsewhere) match = cand;
            }
            if (match) {
              usedLinks.add(match);
              match.navItemId = it.id;
              match.name = it.label || `Nav Link ${idx + 1}`;
              match.linkTo = it.linkTo || "";
              const leaf = getLeafHtmlChild(match);
              if (leaf) {
                leaf.name = match.name;
                leaf.text = it.label || "Link";
                leaf.href = it.href || "";
              }
              nextChildren.push(match);
            } else {
              const createdLink = wrapInLeafAcorn(
                createHtmlElementNode("navlink", {
                  name: it.label || `Nav Link ${idx + 1}`,
                  text: it.label || "Link",
                  fontSize: linkFontSize,
                  fontWeight: linkFontWeight,
                  color: linkColor,
                  href: it.href || ""
                }, accent),
                node,
                {
                  x: 0,
                  y: 0,
                  width: 76,
                  height: linkHeight,
                  zIndex: nextChildren.length + 1,
                  linkTo: it.linkTo || "",
                  widgetPart: "nav-link",
                  viewSyncId: `${node.viewSyncId || node.id}_nav_${it.id || idx}`
                }
              );
              createdLink.navItemId = it.id;
              nextChildren.push(createdLink);
            }
          });

          // 3. Optional CTA Button
          if (menu.cta?.label && String(menu.cta.label).trim()) {
            if (existingCta) {
              existingCta.linkTo = menu.cta.linkTo || "";
              const ctaLeaf = getLeafHtmlChild(existingCta);
              if (ctaLeaf) {
                ctaLeaf.text = menu.cta.label;
                ctaLeaf.href = menu.cta.href || "";
              }
              nextChildren.push(existingCta);
            } else {
              nextChildren.push(wrapInLeafAcorn(
                createHtmlElementNode("button", {
                  name: "Nav CTA",
                  text: menu.cta.label,
                  fill: accent,
                  color: "#ffffff",
                  radius: 6,
                  buttonVariant: "solid",
                  href: menu.cta.href || ""
                }, accent),
                node,
                {
                  x: 0,
                  y: 0,
                  width: 112,
                  height: 34,
                  zIndex: nextChildren.length + 1,
                  linkTo: menu.cta.linkTo || "",
                  widgetPart: "nav-cta",
                  viewSyncId: `${node.viewSyncId || node.id}_nav_cta`
                }
              ));
            }
          }

          // 4. Optional Theme Toggle
          if (menu.includeThemeToggle) {
            if (existingTheme) {
              nextChildren.push(existingTheme);
            } else {
              nextChildren.push(wrapInLeafAcorn(
                createHtmlElementNode("themetoggle", {
                  name: "Nav Theme Toggle",
                  text: "Dark Mode"
                }, accent),
                node,
                {
                  x: 0,
                  y: 0,
                  width: 112,
                  height: 34,
                  zIndex: nextChildren.length + 1,
                  widgetPart: "nav-theme",
                  viewSyncId: `${node.viewSyncId || node.id}_nav_theme`
                }
              ));
            }
          }

          if (node.layout && (node.layout.mode === "flex-row" || node.layout.mode === "flex-col")) {
            const isVertical = menu.orientation === "vertical";
            node.layout.mode = isVertical ? "flex-col" : "flex-row";
            node.layout.alignItems = isVertical ? "stretch" : "center";
            node.layout.justifyContent = isVertical ? "flex-start" : "space-between";
          }

          node.children = [...nextChildren, ...customChildren];
          node.children.forEach((c, idx) => { c.zIndex = idx + 1; });
          linkAcornTree(node, ownerParentId);
          reflowContainerChildren(node);
          reconciledCount++;
        }
      }
      if (Array.isArray(node.children) && node.children.length > 0) {
        walkContainers(node.children, node.id);
      }
    }
  };

  for (const page of pages) {
    for (const view of page.children || []) {
      walkContainers(view.children, view.id);
    }
  }
  return reconciledCount;
}

/** Normalize `root.guidesByView` (cross-PAGE guides keyed by VIEW: mobile, normal, wide, xwide). */
export function ensureRootGuides(root) {
  if (!root || typeof root !== "object") return {};
  const raw = root.guidesByView && typeof root.guidesByView === "object" ? root.guidesByView : {};
  if (raw.extrawide && !raw.xwide) raw.xwide = raw.extrawide;
  const clean = {};
  for (const vk of VP_ORDER) {
    const entry = raw[vk] && typeof raw[vk] === "object" ? raw[vk] : {};
    const normList = (arr) => Array.isArray(arr)
      ? [...new Set(arr.map(v => Math.round(Number(v))).filter(v => Number.isFinite(v) && v >= 0))].sort((a, b) => a - b)
      : [];
    clean[vk] = { h: normList(entry.h), v: normList(entry.v) };
  }
  root.guidesByView = clean;
  return clean;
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
    guidesByView: { mobile: { h: [], v: [] }, normal: { h: [], v: [] }, wide: { h: [], v: [] }, xwide: { h: [], v: [] } },
    children: [homePage]
  }, null);
  ensureRootGuides(root);

  const proj = {
    schemaVersion: OAK_SCHEMA_VERSION,
    name,
    settings: {
      currentViewport: DEFAULT_VIEWPORT,
      rulerEnabled: DEFAULT_RULER_ENABLED,
      showGrid: true,
      snapEnabled: true
    },
    root,
    components: [],
    navigation: createDefaultNavigation(homePage.id),
    tokens: { ...DEFAULT_PROJECT_TOKENS },
    customCode: { head: "", body: "" }
  };
  ensureProjectTokens(proj);
  ensureProjectCustomCode(proj);
  return proj;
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

/** Ensure `layout` and `sizing` metadata exist across Acorn subtrees. */
export function normalizeAcornMetadata(node) {
  if (!node || typeof node !== "object") return;
  if (node.type === "group" && !isLeafAcorn(node)) {
    node.layout = { ...DEFAULT_CONTAINER_LAYOUT, ...(node.layout || {}) };
  }
  if (node.type === "group" || (node.parentId && node.parentId !== "oak")) {
    if (node.type !== "page" && node.type !== "view" && node.type !== "root") {
      node.sizing = { ...DEFAULT_CHILD_SIZING, ...(node.sizing || {}) };
    }
  }
  if (Array.isArray(node.children)) {
    for (const ch of node.children) normalizeAcornMetadata(ch);
  }
}

/** Recursively enforce 1:1 Leaf ACORN sizes across an entire subtree. */
export function enforceLeafSizesInTree(node) {
  if (!node) return;
  normalizeAcornMetadata(node);
  if (isLeafAcorn(node)) {
    syncLeafChildSize(node);
  }
  if (Array.isArray(node.children)) {
    for (const ch of node.children) enforceLeafSizesInTree(ch);
  }
}

/**
 * Recursively resize and reflow children inside a Container Acorn (`type === "group"` and not a 1:1 Leaf)
 * when the container's width changes from `oldW` to `newW` during freeform VIEW sync.
 */
export function layoutContainerChildrenForWidth(container, oldW, newW, isNarrowing = newW < oldW) {
  if (!container) return;
  if (isLeafAcorn(container)) {
    syncLeafChildSize(container);
    return;
  }
  if (container.type !== "group" || !Array.isArray(container.children) || container.children.length === 0) {
    return;
  }

  const baseOldW = Math.max(1, oldW || container.width || 160);
  const targetNewW = Math.max(1, newW || container.width || 160);

  if (isNarrowing) {
    const pad = Math.min(12, Math.floor(targetNewW / 4));
    const maxChildW = Math.max(1, targetNewW - pad * 2);
    const sorted = [...container.children].sort((a, b) => (a.y || 0) - (b.y || 0) || (a.x || 0) - (b.x || 0));
    let cursorY = pad;
    let prevSrcBottom = 0;

    for (const ch of sorted) {
      const childOldW = ch.width || 120;
      const childNewW = Math.min(maxChildW, Math.max(16, childOldW));
      const origY = ch.y || 0;
      const origH = ch.height || 32;

      ch.x = pad;
      ch.y = origY >= prevSrcBottom ? Math.max(cursorY, origY) : cursorY;
      ch.width = childNewW;

      if (ch.type === "group" && !isLeafAcorn(ch)) {
        if ((ch.layout?.mode || "freeform") === "freeform") {
          layoutContainerChildrenForWidth(ch, childOldW, childNewW, true);
        } else {
          reflowContainerChildren(ch, childOldW, origH);
        }
      } else {
        syncLeafChildSize(ch);
      }

      const finalH = ch.height || origH;
      cursorY = ch.y + finalH + 12;
      prevSrcBottom = Math.max(prevSrcBottom, origY + origH);
    }

    container.height = Math.max(container.height || 0, cursorY);
    return;
  }

  const sx = targetNewW / baseOldW;
  for (const ch of container.children) {
    const childOldW = ch.width || 120;
    const childOldH = ch.height || 32;
    const scaledX = Math.min(Math.max(0, targetNewW - 1), Math.max(0, Math.round((ch.x || 0) * sx)));
    const scaledW = Math.min(Math.max(1, targetNewW - scaledX), Math.max(16, Math.round(childOldW * sx)));
    ch.x = scaledX;
    ch.width = scaledW;

    if (ch.type === "group" && !isLeafAcorn(ch)) {
      if ((ch.layout?.mode || "freeform") === "freeform") {
        layoutContainerChildrenForWidth(ch, childOldW, scaledW, false);
      } else {
        reflowContainerChildren(ch, childOldW, childOldH);
      }
    } else {
      syncLeafChildSize(ch);
    }
  }
}

/**
 * Reflow and resize nested children inside a Container Acorn according to its `layout`
 * (`freeform`, `flex-row`, `flex-col`, `grid`) and child `sizing` rules.
 */
export function reflowContainerChildren(container, prevW = null, prevH = null) {
  if (!container) return;
  if (isLeafAcorn(container)) {
    syncLeafChildSize(container);
    return;
  }
  if (container.type !== "group" || !Array.isArray(container.children) || container.children.length === 0) {
    return;
  }

  const layout = { ...DEFAULT_CONTAINER_LAYOUT, ...(container.layout || {}) };
  container.layout = layout;
  const cw = Math.max(40, container.width || 320);
  const ch = Math.max(32, container.height || 180);
  const pad = Math.max(0, Number(layout.padding ?? 12));
  const gap = Math.max(0, Number(layout.gap ?? 12));
  const innerW = Math.max(16, cw - pad * 2);
  const innerH = Math.max(16, ch - pad * 2);
  const alignItems = layout.alignItems || "stretch";
  const justifyContent = layout.justifyContent || "flex-start";
  const children = container.children;

  const recurseChild = (child, oldChildW, oldChildH) => {
    if (child.type === "group" && !isLeafAcorn(child)) {
      reflowContainerChildren(child, oldChildW, oldChildH);
    } else {
      syncLeafChildSize(child);
    }
  };

  if (layout.mode === "freeform") {
    if (prevW !== null && prevW !== cw) {
      layoutContainerChildrenForWidth(container, prevW, cw, cw < prevW);
    }
    for (const child of children) {
      const oldW = child.width || 120;
      const oldH = child.height || 32;
      const sizing = child.sizing || DEFAULT_CHILD_SIZING;
      if (sizing.widthMode === "fill") {
        child.x = pad;
        child.width = innerW;
      } else if ((sizing.widthMode === "percent" || sizing.widthMode === "cqi") && child.widthPercent) {
        child.width = Math.max(16, Math.round(innerW * (Number(child.widthPercent) / 100)));
      }
      if (sizing.heightMode === "fill") {
        child.y = pad;
        child.height = innerH;
      }
      recurseChild(child, oldW, oldH);
    }
    return;
  }

  if (layout.mode === "flex-row") {
    const canWrap = (layout.flexWrap || "wrap") !== "nowrap";
    const rows = [];
    let currentRow = [];
    let currentRowW = 0;

    for (const child of children) {
      const sizing = child.sizing || DEFAULT_CHILD_SIZING;
      let nomW = child.width || 120;
      if ((sizing.widthMode === "percent" || sizing.widthMode === "cqi") && child.widthPercent) {
        nomW = Math.max(16, Math.round(innerW * (Number(child.widthPercent) / 100)));
      } else {
        nomW = Math.min(innerW, Math.max(16, nomW));
      }
      const needed = currentRow.length === 0 ? nomW : nomW + gap;
      if (canWrap && currentRow.length > 0 && currentRowW + needed > innerW) {
        rows.push(currentRow);
        currentRow = [{ child, nomW }];
        currentRowW = nomW;
      } else {
        currentRow.push({ child, nomW });
        currentRowW += needed;
      }
    }
    if (currentRow.length > 0) rows.push(currentRow);

    let cursorY = pad;
    for (const row of rows) {
      const fillItems = row.filter(r => r.child.sizing?.widthMode === "fill");
      const fixedSum = row.reduce((s, r) => s + (r.child.sizing?.widthMode === "fill" ? 0 : r.nomW), 0);
      const totalGap = Math.max(0, row.length - 1) * gap;
      const availForFill = Math.max(16, innerW - fixedSum - totalGap);
      const fillW = fillItems.length > 0 ? Math.max(16, Math.floor(availForFill / fillItems.length)) : 0;

      const resolvedWidths = row.map(r => (r.child.sizing?.widthMode === "fill" ? fillW : r.nomW));
      const usedW = resolvedWidths.reduce((s, w) => s + w, 0) + totalGap;
      const extraW = Math.max(0, innerW - usedW);

      let cursorX = pad;
      let itemGap = gap;
      if (justifyContent === "center") cursorX = pad + Math.round(extraW / 2);
      else if (justifyContent === "flex-end") cursorX = pad + extraW;
      else if (justifyContent === "space-between" && row.length > 1) {
        itemGap = gap + extraW / (row.length - 1);
      }

      const rowBaseH = Math.max(24, ...row.map(r => r.child.height || 32));
      const rowTargetH = rows.length === 1 && row.some(r => r.child.sizing?.heightMode === "fill")
        ? Math.max(rowBaseH, innerH)
        : rowBaseH;

      row.forEach(({ child }, idx) => {
        const oldW = child.width || 120;
        const oldH = child.height || 32;
        const w = resolvedWidths[idx];
        let h = oldH;
        if (alignItems === "stretch" || child.sizing?.heightMode === "fill") {
          h = rowTargetH;
        }
        let y = cursorY;
        if (alignItems === "center") y = cursorY + Math.round((rowTargetH - h) / 2);
        else if (alignItems === "flex-end") y = cursorY + Math.max(0, rowTargetH - h);

        child.x = Math.round(cursorX);
        child.y = Math.round(y);
        child.width = Math.round(w);
        child.height = Math.round(h);
        recurseChild(child, oldW, oldH);
        cursorX += w + itemGap;
      });

      cursorY += rowTargetH + gap;
    }
    return;
  }

  if (layout.mode === "flex-col") {
    const totalGap = Math.max(0, children.length - 1) * gap;
    const fillHeightItems = children.filter(c => c.sizing?.heightMode === "fill");
    const fixedHeightSum = children.reduce((s, c) => s + (c.sizing?.heightMode === "fill" ? 0 : (c.height || 32)), 0);
    const fillH = fillHeightItems.length > 0
      ? Math.max(24, Math.floor((innerH - fixedHeightSum - totalGap) / fillHeightItems.length))
      : 0;
    const totalUsedH = fixedHeightSum + fillHeightItems.length * fillH + totalGap;
    const extraH = Math.max(0, innerH - totalUsedH);

    let cursorY = pad;
    let itemGap = gap;
    if (fillHeightItems.length === 0) {
      if (justifyContent === "center") cursorY = pad + Math.round(extraH / 2);
      else if (justifyContent === "flex-end") cursorY = pad + extraH;
      else if (justifyContent === "space-between" && children.length > 1) {
        itemGap = gap + extraH / (children.length - 1);
      }
    }

    for (const child of children) {
      const oldW = child.width || 120;
      const oldH = child.height || 32;
      const sizing = child.sizing || DEFAULT_CHILD_SIZING;

      let w = oldW;
      if (alignItems === "stretch" || sizing.widthMode === "fill") {
        w = innerW;
      } else if ((sizing.widthMode === "percent" || sizing.widthMode === "cqi") && child.widthPercent) {
        w = Math.max(16, Math.round(innerW * (Number(child.widthPercent) / 100)));
      } else {
        w = Math.min(innerW, Math.max(16, w));
      }

      let x = pad;
      if (alignItems === "center") x = pad + Math.round((innerW - w) / 2);
      else if (alignItems === "flex-end") x = pad + Math.max(0, innerW - w);

      const h = sizing.heightMode === "fill" ? fillH : oldH;

      child.x = Math.round(x);
      child.y = Math.round(cursorY);
      child.width = Math.round(w);
      child.height = Math.round(h);
      recurseChild(child, oldW, oldH);
      cursorY += h + itemGap;
    }
    return;
  }

  if (layout.mode === "grid") {
    const cols = Math.max(1, Number(layout.gridCols || 2));
    const cellW = Math.max(16, Math.floor((innerW - gap * (cols - 1)) / cols));
    const anyRowFill = children.some(c => c.sizing?.heightMode === "fill");
    const rowCountEst = Math.max(1, Math.ceil(children.length / cols));
    const fillRowH = anyRowFill
      ? Math.max(24, Math.floor((innerH - gap * Math.max(0, rowCountEst - 1)) / rowCountEst))
      : 0;

    let colCursor = 0;
    let cursorY = pad;
    let rowMaxH = 24;
    const flushRow = () => {
      cursorY += rowMaxH + gap;
      colCursor = 0;
      rowMaxH = 24;
    };

    for (const child of children) {
      const colSpan = Math.max(1, Math.min(cols, Number(child.gridColSpan) || 1));
      const rowSpan = Math.max(1, Number(child.gridRowSpan) || 1);
      if (colCursor > 0 && colCursor + colSpan > cols) {
        flushRow();
      }
      const oldW = child.width || 120;
      const oldH = child.height || 32;
      const sizing = child.sizing || DEFAULT_CHILD_SIZING;
      const spanW = colSpan * cellW + Math.max(0, colSpan - 1) * gap;

      let w = spanW;
      if (alignItems !== "stretch" && sizing.widthMode === "fixed") {
        w = Math.min(spanW, Math.max(16, oldW));
      }
      let h = oldH;
      if (sizing.heightMode === "fill") {
        h = Math.max(oldH, (anyRowFill ? fillRowH : 48) * rowSpan + Math.max(0, rowSpan - 1) * gap);
      }
      rowMaxH = Math.max(rowMaxH, Math.ceil(h / rowSpan));

      let x = pad + colCursor * (cellW + gap);
      if (alignItems === "center") x += Math.round((spanW - w) / 2);
      else if (alignItems === "flex-end") x += Math.max(0, spanW - w);

      child.x = Math.round(x);
      child.y = Math.round(cursorY);
      child.width = Math.round(w);
      child.height = Math.round(h);
      recurseChild(child, oldW, oldH);
      colCursor += colSpan;
      if (colCursor >= cols) flushRow();
    }
    return;
  }

  if (layout.mode === "masonry") {
    const cols = Math.max(1, Number(layout.gridCols || 2));
    const colW = Math.max(16, Math.floor((innerW - gap * (cols - 1)) / cols));
    const colHeights = Array.from({ length: cols }, () => pad);

    for (const child of children) {
      let shortestIdx = 0;
      for (let i = 1; i < cols; i++) {
        if (colHeights[i] < colHeights[shortestIdx]) shortestIdx = i;
      }
      const oldW = child.width || 120;
      const oldH = child.height || 80;
      child.x = Math.round(pad + shortestIdx * (colW + gap));
      child.y = Math.round(colHeights[shortestIdx]);
      child.width = Math.round(colW);
      recurseChild(child, oldW, oldH);
      colHeights[shortestIdx] += (child.height || oldH) + gap;
    }
  }
}

/** Update an Acorn's geometry and keep nested children (Container) or 1:1 Leaf HTML child synchronized. */
export function setAcornBox(acorn, box) {
  if (!acorn || !box) return;
  const prevW = acorn.width;
  const prevH = acorn.height;
  Object.assign(acorn, box);
  if (isLeafAcorn(acorn)) {
    syncLeafChildSize(acorn);
  } else if (acorn.type === "group" && (box.width !== undefined || box.height !== undefined || box.layout !== undefined)) {
    reflowContainerChildren(acorn, prevW, prevH);
  }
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
    unitMode: opts.unitMode || "px",
    sizing: { ...DEFAULT_CHILD_SIZING, ...(opts.sizing || {}) },
    ...(opts.linkTo ? { linkTo: opts.linkTo } : {}),
    ...(opts.widgetPart ? { widgetPart: opts.widgetPart } : {}),
    ...(opts.navItemId ? { navItemId: opts.navItemId } : {}),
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
    unitMode: opts.unitMode || "px",
    sizing: { ...DEFAULT_CHILD_SIZING, ...(opts.sizing || {}) },
    layout: { ...DEFAULT_CONTAINER_LAYOUT, ...(opts.layout || {}) },
    ...(opts.widgetRole ? { widgetRole: opts.widgetRole } : {}),
    ...(opts.menuId ? { menuId: opts.menuId } : {}),
    ...(opts.backgroundImage ? { backgroundImage: opts.backgroundImage } : {}),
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

/** Duplicate an existing PAGE Acorn with fresh node IDs across all 4 VIEWs. */
export function duplicatePageAcornInProject(project, pageId) {
  const pages = getPageAcorns(project.root);
  const src = pages.find(p => p.id === pageId);
  if (!src) return null;
  const clone = JSON.parse(JSON.stringify(src));
  const newPageId = createId("page");
  const refreshIds = (node, pId) => {
    if (node.type === "page") node.id = newPageId;
    else if (node.type === "view") node.id = `${newPageId}_view_${node.viewKey}`;
    else node.id = createId("acorn");
    node.parentId = pId;
    node.children = node.children || [];
    node.children.forEach(ch => refreshIds(ch, node.id));
  };
  refreshIds(clone, project.root.id);
  clone.name = `${src.name} Copy`;
  clone.slug = "";
  ensurePageMetadata(clone);
  clone.seo.title = clone.name;
  clone.zIndex = pages.length + 1;
  pages.push(clone);
  enforceLeafSizesInTree(clone);
  return clone;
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
