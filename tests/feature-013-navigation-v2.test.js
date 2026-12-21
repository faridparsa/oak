import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  createDefaultNavigation,
  ensureProjectNavigation
} from "../src/core/schema.js";
import { createStudioState } from "../src/core/state.js";
import { applyHtmlNodeVisual } from "../src/ui/renderElement.js";
import { renderNavigationPanel } from "../src/ui/navigationPanel.js";
import { compileProjectToStaticFiles } from "../src/compiler/staticExporter.js";
import { buildPreviewTabHtml } from "../src/compiler/previewBuilder.js";

function makeFakeElement() {
  return {
    style: {},
    innerHTML: "",
    textContent: ""
  };
}

function makeFakeDoc() {
  const created = [];
  return {
    getElementById() {
      return null;
    },
    created
  };
}

test("Navigation v2 schema defaults and backward compatibility normalize cleanly", () => {
  const def = createDefaultNavigation("page_home");
  assert.equal(def.menus[0].collapseAt, 768);
  assert.equal(def.menus[0].includeSearch, false);
  assert.equal(def.menus[0].searchPlaceholder, "Search...");
  assert.equal(def.menus[0].mobileCtaPlacement, "header");

  const legacyProject = {
    root: { id: "root", type: "oak", children: [{ id: "page_a", type: "page", name: "Home", children: [] }] },
    navigation: {
      activeMenuId: "nav_1",
      menus: [
        {
          id: "nav_1",
          name: "Legacy",
          mobileMode: "hamburger",
          collapseAt: 9999,
          includeSearch: 1,
          searchPlaceholder: "",
          mobileCtaPlacement: "unknown",
          brandLabel: "Legacy Brand",
          cta: { label: "Go", linkTo: "page_a" },
          items: [{ label: "Home", linkTo: "page_a" }]
        }
      ]
    }
  };
  const norm = ensureProjectNavigation(legacyProject);
  const m = norm.menus[0];
  assert.equal(m.mobileMode, "drawer");
  assert.equal(m.collapseAt, 768);
  assert.equal(m.includeSearch, true);
  assert.equal(m.searchPlaceholder, "Search...");
  assert.equal(m.mobileCtaPlacement, "header");
});

test("Compiled HTML emits single <ul class='oak-nav-list'>, hybrid Grid+Flexbox, and native <dialog> drawer", () => {
  const studio = createStudioState();
  const menu = studio.state.navigation.menus[0];
  menu.sticky = true;
  menu.mobileMode = "drawer";
  menu.collapseAt = 960;
  menu.includeSearch = true;
  menu.searchPlaceholder = "Find docs...";
  menu.includeThemeToggle = true;
  menu.mobileCtaPlacement = "drawer";
  menu.cta = { label: "Start Free", linkTo: "", href: "#start" };
  menu.items = [
    {
      id: "i1",
      label: "Products",
      linkTo: "",
      href: "#products",
      children: [{ id: "s1", label: "Studio", linkTo: "", href: "#studio" }]
    },
    { id: "i2", label: "Pricing", linkTo: "", href: "#pricing", children: [] }
  ];

  studio.addNavPreset("top-bar");

  const files = compileProjectToStaticFiles(studio.state.project);
  const indexHtml = files.find(f => f.path === "index.html").content;
  const css = files.find(f => f.path === "styles.css").content;
  const js = files.find(f => f.path === "oak.js").content;

  // Single-source HTML check: exactly ONE <ul class="oak-nav-list">
  const listMatches = indexHtml.match(/class="oak-nav-list"/g) || [];
  assert.equal(listMatches.length, 1);

  // Hybrid Grid + <dialog> drawer + .oak-nav-start + .oak-nav-end
  assert.match(indexHtml, /class="[^"]*\boak-nav--horizontal\b[^"]*\boak-nav-bp-960\b/);
  assert.ok(indexHtml.includes('data-oak-collapse-at="960"'));
  assert.ok(indexHtml.includes('<div class="oak-nav-start">'));
  assert.ok(indexHtml.includes('<dialog class="oak-nav-drawer" id="nav-drawer-'));
  assert.ok(indexHtml.includes('<div class="oak-nav-drawer-head">'));
  assert.ok(indexHtml.includes('<button type="button" class="oak-nav-drawer-close"'));
  assert.ok(indexHtml.includes('<search class="oak-nav-search">'));
  assert.ok(indexHtml.includes('placeholder="Find docs..."'));
  assert.ok(indexHtml.includes('class="oak-nav-search-btn"'));
  assert.ok(indexHtml.includes('<div class="oak-nav-end">'));
  assert.ok(indexHtml.includes('oak-nav-cta--header oak-nav-cta--drawer-only'));
  assert.ok(indexHtml.includes('oak-nav-cta--drawer'));
  assert.ok(indexHtml.includes('popover="auto"'));
  assert.ok(indexHtml.includes('popovertarget="oak-nav-sub-'));

  // CSS Grid + Flexbox + dynamic 960px breakpoint + 44px touch targets + backdrop/sticky elevation
  assert.ok(css.includes(".oak-nav--horizontal { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: clamp(0.75rem, 2vw, 1.5rem); }"));
  assert.ok(css.includes("@media (min-width: 961px)"));
  assert.ok(css.includes("@media (max-width: 960px)"));
  assert.ok(css.includes("min-block-size: 44px; min-inline-size: 44px;"));
  assert.ok(css.includes("dialog.oak-nav-drawer[open]"));
  assert.ok(css.includes("backdrop-filter: blur(10px)"));

  // Runtime progressive enhancement
  assert.ok(js.includes("drawer.showModal"));
  assert.ok(js.includes("window.matchMedia"));
  assert.ok(js.includes("is-search-open"));
  assert.ok(js.includes("addEventListener('toggle'"));
});

test("Custom collapseAt (768px, 1024px), header CTA placement, and search toggle emit expected CSS & HTML", () => {
  for (const bp of [768, 1024]) {
    const studio = createStudioState();
    const menu = studio.state.navigation.menus[0];
    menu.collapseAt = bp;
    menu.includeSearch = false;
    menu.mobileCtaPlacement = "header";
    studio.addNavPreset("top-bar");

    const files = compileProjectToStaticFiles(studio.state.project);
    const html = files.find(f => f.path === "index.html").content;
    const css = files.find(f => f.path === "styles.css").content;

    assert.ok(css.includes(`@media (min-width: ${bp + 1}px)`));
    assert.ok(css.includes(`@media (max-width: ${bp}px)`));
    assert.equal(html.includes("oak-nav-search"), false);
    assert.equal(html.includes("oak-nav-cta--drawer-only"), false);
    assert.equal(html.includes("oak-nav-cta--drawer"), false);
    assert.ok(html.includes('oak-nav-cta--header"'));
  }

  // Live preview compiles single-source Nav v2 into <iframe srcdoc>
  const studio = createStudioState();
  studio.state.navigation.menus[0].collapseAt = 1024;
  studio.state.navigation.menus[0].includeSearch = true;
  studio.addNavPreset("top-bar");
  const pv = buildPreviewTabHtml(studio.state.project);
  assert.ok(pv.includes("oak-nav-bp-1024"));
  assert.ok(pv.includes("oak-nav-drawer"));
});

test("Studio renderNavVisual mirrors 3-column CSS Grid (auto 1fr auto) on desktop and collapses at <= collapseAt", () => {
  const studio = createStudioState();
  const nav = studio.state.navigation;
  nav.menus[0].collapseAt = 960;
  nav.menus[0].includeSearch = true;
  nav.menus[0].mobileCtaPlacement = "drawer";
  nav.menus[0].cta = { label: "Join", linkTo: "" };

  const desktopEl = makeFakeElement();
  applyHtmlNodeVisual(desktopEl, { type: "nav", width: 960, height: 56 }, { navigation: nav, viewport: "wide" });
  assert.equal(desktopEl.style.display, "grid");
  assert.equal(desktopEl.style.gridTemplateColumns, "auto 1fr auto");
  assert.ok(desktopEl.innerHTML.includes("oak-nav-start"));
  assert.ok(desktopEl.innerHTML.includes("oak-nav-center"));
  assert.ok(desktopEl.innerHTML.includes("oak-nav-search-preview"));
  assert.ok(desktopEl.innerHTML.includes("oak-nav-end"));
  assert.ok(desktopEl.innerHTML.includes("Join"));

  // Normal viewport (960px) <= collapseAt (960px) -> collapses center, hides header CTA (mobileCtaPlacement: drawer), shows search btn & toggle
  const collapsedEl = makeFakeElement();
  applyHtmlNodeVisual(collapsedEl, { type: "nav", width: 960, height: 56 }, { navigation: nav, viewport: "normal" });
  assert.equal(collapsedEl.style.display, "grid");
  assert.ok(collapsedEl.innerHTML.includes('class="oak-nav-center" style="display:none;"'));
  assert.ok(collapsedEl.innerHTML.includes("oak-nav-search-btn"));
  assert.ok(collapsedEl.innerHTML.includes("&#9776;"));
  assert.equal(collapsedEl.innerHTML.includes(">Join<"), false);
});

import { renderContainerInnerChildren } from "../src/ui/canvasStage.js";

test("Navigation panel source exposes breakpoint selector, Include Search Bar, Mobile CTA Placement, and >6 link warning", () => {
  const src = fs.readFileSync(path.resolve("src/ui/navigationPanel.js"), "utf8");
  assert.ok(src.includes('id="nav-collapse-at"'));
  assert.ok(src.includes('id="nav-include-search"'));
  assert.ok(src.includes('id="nav-mobile-cta-placement"'));
  assert.ok(src.includes("Inside Drawer"));
  assert.ok(src.includes("Keep in Header"));
  assert.ok(src.includes("menu.items.length > 6"));
});

test("Issue 1: .acorn-group-badge is hidden by default, positioned above top-left, and uses no inline overlap styles", () => {
  const studioCss = fs.readFileSync(path.resolve("src/styles/studio.css"), "utf8");
  const canvasSrc = fs.readFileSync(path.resolve("src/ui/canvasStage.js"), "utf8");

  assert.match(studioCss, /\.acorn-group-badge\s*\{[^}]*top:\s*-20px;\s*left:\s*0;[^}]*pointer-events:\s*none;[^}]*opacity:\s*0;/s);
  assert.match(studioCss, /\.acorn-group-box\.selected\s*>\s*\.acorn-group-badge[\s\S]*?opacity:\s*0\.95;/);
  assert.equal(canvasSrc.includes('badge.style.cssText'), false);
});

test("Issue 2: Studio renderContainerInnerChildren delegates widgetRole nav to renderNavVisual reflecting panel edits live", () => {
  const studio = createStudioState();
  const navBar = studio.addNavPreset("top-bar");
  const menu = studio.state.navigation.menus[0];
  menu.brandLabel = "Live Brand";
  menu.includeSearch = true;
  menu.searchPlaceholder = "Find docs...";
  menu.cta = { label: "Sign Up", linkTo: "", href: "" };
  menu.items.push({ id: "i2", label: "Blog", linkTo: "", href: "", children: [] });

  const innerWrap = makeFakeElement();
  renderContainerInnerChildren(innerWrap, navBar, { navigation: studio.state.navigation, viewport: "normal" });
  assert.equal(innerWrap.style.display, "grid");
  assert.equal(innerWrap.style.gridTemplateColumns, "auto 1fr auto");
  assert.ok(innerWrap.innerHTML.includes("Live Brand"));
  assert.ok(innerWrap.innerHTML.includes("Blog"));
  assert.ok(innerWrap.innerHTML.includes("Find docs..."));
  assert.ok(innerWrap.innerHTML.includes("Sign Up"));
});

test("Issues 3 & 4: Sync keeps horizontal Top Navbar <= 64px in MOBILE and preserves two-column clustering order", () => {
  const studio = createStudioState();
  studio.state.navigation.menus[0].includeSearch = true;
  studio.addNavPreset("top-bar");

  // Left column (x=40, w=420): Main Heading (y=355), Paragraph (y=420), Get Started (y=520)
  // Right column (x=500, w=420): Tabs Panel starting higher at y=350
  studio.addHtmlElementAcorn("tabs", { x: 500, y: 350, width: 420, height: 240, isClick: false, overrides: { name: "Tabs Panel" } });
  studio.addHtmlElementAcorn("heading", { x: 40, y: 355, width: 420, height: 56, isClick: false, overrides: { name: "Main Heading" } });
  studio.addHtmlElementAcorn("text", { x: 40, y: 420, width: 420, height: 80, isClick: false, overrides: { name: "Paragraph text" } });
  studio.addHtmlElementAcorn("button", { x: 40, y: 520, width: 160, height: 44, isClick: false, overrides: { name: "Get Started" } });

  studio.syncAllPagesFromView("normal");

  const homePage = studio.state.pages[0];
  const mobView = homePage.children.find(v => v.viewKey === "mobile");
  const mobKids = [...mobView.children].sort((a, b) => (a.y || 0) - (b.y || 0));

  // Horizontal nav stays compact horizontal bar (height <= 64, width 390) and renders mobile compact header
  const mobNav = mobKids.find(c => c.widgetRole === "nav");
  assert.ok(mobNav);
  assert.equal(mobNav.width, 390);
  assert.ok(mobNav.height <= 64, `Expected compact mobile nav height <= 64, got ${mobNav.height}`);

  const mobNavEl = makeFakeElement();
  renderContainerInnerChildren(mobNavEl, mobNav, { navigation: studio.state.navigation, viewport: "mobile" });
  assert.equal(mobNavEl.style.display, "grid");
  assert.ok(mobNavEl.innerHTML.includes('class="oak-nav-center" style="display:none;"'));
  assert.ok(mobNavEl.innerHTML.includes("oak-nav-search-btn"));

  // Two-column preservation: Main Heading -> Paragraph text -> Get Started stay grouped BEFORE Tabs Panel
  const orderNames = mobKids.map(c => c.name);
  assert.ok(orderNames.indexOf("Main Heading Acorn") < orderNames.indexOf("Paragraph text Acorn"));
  assert.ok(orderNames.indexOf("Paragraph text Acorn") < orderNames.indexOf("Get Started Acorn"));
  assert.ok(orderNames.indexOf("Get Started Acorn") < orderNames.indexOf("Widget Tabs Panel") || orderNames.indexOf("Get Started Acorn") < orderNames.indexOf("Tabs Panel"));
});
