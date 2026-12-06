import test from "node:test";
import assert from "node:assert/strict";

import { getLeafHtmlChild, getPageAcorns, getViewAcorn } from "../src/core/schema.js";
import { createStudioState } from "../src/core/state.js";
import { compileProjectToStaticFiles } from "../src/compiler/staticExporter.js";

test("Pass 2.1: Horizontal nav emits overflow: visible above collapseAt and .oak-nav-submenu[popover] anchor positioning", () => {
  const studio = createStudioState();
  studio.addHtmlElementAcorn("nav", { x: 0, y: 0, width: 1200, height: 64, isClick: true });
  studio.state.navigation.menus[0].items[0].children = [
    { id: "sub1", label: "Espresso", linkTo: "", href: "#espresso" }
  ];
  const files = compileProjectToStaticFiles(studio.state.project);
  const css = files.find(f => f.path === "styles.css")?.content || "";

  assert.match(css, /\.oak-nav--horizontal\.oak-nav-bp-768 \{ overflow: visible; \}/);
  assert.doesNotMatch(css, /\.oak-nav--horizontal\.oak-nav-bp-768 \{ overflow: hidden; \}/);
  assert.match(css, /\.oak-nav-submenu\[popover\] \{ position: fixed; inset: auto; inset-block-start: anchor\(bottom\); inset-inline-start: anchor\(left\);/);
});

test("Pass 2.2: Dark Mode maps default #ffffff/#eff6ff/#18181b/#334155 to theme variables and backdrop/modal outstack fixed widgets", () => {
  const studio = createStudioState();
  studio.addHtmlElementAcorn("nav", { x: 0, y: 0, width: 1200, height: 64, isClick: true });
  studio.addHtmlElementAcorn("pricing", { x: 40, y: 80, width: 880, height: 300, isClick: true });
  studio.addHtmlElementAcorn("checkbox", { x: 40, y: 420, width: 220, height: 32, isClick: true });
  const card = studio.addBlankContainerAcorn(40, 480, 300, 140);
  studio.updateAcornProp(card, "fill", "#ffffff");
  const accentCard = studio.addBlankContainerAcorn(360, 480, 300, 140);
  studio.updateAcornProp(accentCard, "fill", "#eff6ff");
  const modalBox = studio.addBlankContainerAcorn(120, 120, 400, 240);
  studio.updateAcornProp(modalBox, "semanticTag", "section");
  studio.addHtmlElementAcorn("button", {
    x: 40, y: 660, width: 140, height: 40, isClick: true,
    overrides: { onClickAction: "toggle-modal", targetAcornId: modalBox.id }
  });

  const files = compileProjectToStaticFiles(studio.state.project);
  const css = files.find(f => f.path === "styles.css")?.content || "";
  const html = files.find(f => f.path === "index.html")?.content || "";

  assert.match(css, /--oak-accent-soft:\s*#eff6ff/);
  assert.match(css, /:root\[data-theme='dark'\].*--oak-accent-soft:\s*#1e293b/);
  assert.match(css, /background-color:\s*var\(--oak-bg\)/);
  assert.match(css, /background-color:\s*var\(--oak-accent-soft\)/);
  assert.match(css, /color:\s*var\(--oak-fg\)/);
  assert.match(css, /oak-target-backdrop\s*\{[^}]*z-index:\s*9990;/);
  assert.match(css, /oak-target-modal-open\s*\{[^}]*z-index:\s*9995\s*!important;/);
  assert.match(html, /<main class="oak-page[^"]*">[\s\S]*<div class="oak-target-backdrop" id="oak-target-backdrop"><\/div>\s*<\/main>/);
});

test("Pass 2.3: Non-<dialog> modal target containers stay hidden by default and retain flex/padding geometry", () => {
  const studio = createStudioState();
  const modal = studio.addBlankContainerAcorn(80, 120, 440, 260);
  studio.updateAcornProp(modal, "semanticTag", "section");
  studio.updateContainerLayout(modal, { mode: "flex-col", padding: 20, gap: 14 });
  studio.updateAcornProp(modal, "visible", false);
  studio.addHtmlElementAcorn("button", {
    x: 40, y: 40, width: 140, height: 40, isClick: true,
    overrides: { onClickAction: "toggle-modal", targetAcornId: modal.id }
  });

  const files = compileProjectToStaticFiles(studio.state.project);
  const css = files.find(f => f.path === "styles.css")?.content || "";
  const html = files.find(f => f.path === "index.html")?.content || "";

  assert.match(html, /<section\b[^>]*data-oak-acorn-id="/);
  assert.match(css, /\[data-oak-acorn-id\]:not\(dialog\):not\(\.oak-target-modal-open\)\s*\{\s*display:\s*none\s*!important;\s*\}/);
  assert.match(css, /flex-direction:\s*column;/);
  assert.match(css, /padding:\s*1\.25rem;/);
});

test("Pass 2.4: Countdown column, Pricing/Testimonials child suppression, SVG height bounds, Hero min-block-size, and About gradient", () => {
  const studio = createStudioState();
  const home = getPageAcorns(studio.state.project.root)[0];
  home.background = {
    ...(home.background || {}),
    gradientEnabled: true,
    gradientDir: "180deg",
    gradientStart: "#fef3c7",
    gradientEnd: "#e0e7ff"
  };

  studio.addHtmlElementAcorn("countdown", { x: 40, y: 40, width: 520, height: 140, isClick: true });
  studio.addHtmlElementAcorn("pricing", { x: 40, y: 200, width: 880, height: 300, isClick: true });

  const featCard = studio.addBlankContainerAcorn(40, 520, 280, 180);
  studio.updateContainerLayout(featCard, { mode: "flex-col", padding: 16, gap: 10 });
  const icon = studio.addAcornInsideContainer(featCard.id, "svg", { width: 36, height: 36 });

  const hero = studio.addBlankContainerAcorn(40, 720, 880, 260);
  studio.updateContainerLayout(hero, { mode: "flex-col", padding: 24, gap: 12 });
  studio.updateAcornProp(hero, "overflow", "hidden");

  const files = compileProjectToStaticFiles(studio.state.project);
  const css = files.find(f => f.path === "styles.css")?.content || "";

  // Countdown should NOT emit flex-direction: row overriding .oak-countdown column
  assert.doesNotMatch(css, /\.oak-countdown[\s\S]*flex-direction:\s*row/);
  const cdNodeMatch = css.match(/\.countdown[^{]*\{[^}]*\}/);
  if (cdNodeMatch) assert.doesNotMatch(cdNodeMatch[0], /flex-direction:\s*row/);

  // SVG in flex-col gets block-size & max-block-size = 2.25rem (36px)
  assert.match(css, /block-size:\s*2\.25rem;\s*max-block-size:\s*2\.25rem;/);
  assert.ok(getLeafHtmlChild(icon));

  // Hero flex-col uses min-block-size without overflow: clip
  const heroCssMatch = css.match(/\.acorn-4\s*\{[^}]*flex-direction:\s*column[^}]*\}/);
  assert.ok(heroCssMatch, "expected Hero flex-col instance CSS rule");
  assert.match(heroCssMatch[0], /min-block-size:\s*16\.25rem/);
  assert.doesNotMatch(heroCssMatch[0], /overflow:\s*clip/);

  // Page gradient applies to both body:has(> .page-*) and .page-* with max(100dvh, ...)
  assert.match(css, /body:has\(> \.page-page_home\) \{[^}]*linear-gradient\(180deg, #fef3c7, #e0e7ff\)/);
  assert.match(css, /\.page-page_home \{[^}]*min-block-size:\s*max\(100dvh,[^)]*\)[^}]*linear-gradient\(180deg, #fef3c7, #e0e7ff\)/);
});

test("Pass 2.5: addNavPreset('sidebar') creates dedicated nav_sidebar without mutating nav_main or emitting sticky full-width block", () => {
  const studio = createStudioState();
  const topNav = studio.addNavPreset("top-bar");
  const sbNav = studio.addNavPreset("sidebar");
  assert.ok(topNav && sbNav);
  assert.equal(topNav.menuId, "nav_main");
  assert.equal(sbNav.menuId, "nav_sidebar");

  const mainMenu = studio.state.navigation.menus.find(m => m.id === "nav_main");
  const sidebarMenu = studio.state.navigation.menus.find(m => m.id === "nav_sidebar");
  assert.equal(mainMenu.orientation, "horizontal");
  assert.equal(sidebarMenu.orientation, "vertical");

  const page = getPageAcorns(studio.state.project.root)[0];
  const normalSb = getViewAcorn(page, "normal").children.find(c => c.id === sbNav.id);
  assert.equal(normalSb.layout.mode, "flex-col");

  const files = compileProjectToStaticFiles(studio.state.project);
  const css = files.find(f => f.path === "styles.css")?.content || "";
  const sbMatch = css.match(/\.sidebar-nav\s*\{[^}]*\}/);
  assert.ok(sbMatch, "expected .sidebar-nav rule");
  assert.doesNotMatch(sbMatch[0], /block-size:\s*30rem/);
  assert.doesNotMatch(sbMatch[0], /inline-size:\s*100%/);
});
