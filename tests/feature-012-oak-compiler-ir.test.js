import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";

import { createDefaultOakProject, createHtmlElementNode, getPageAcorns, getViewAcorn, wrapInLeafAcorn } from "../src/core/schema.js";
import { createStudioState } from "../src/core/state.js";
import { parseOakProject } from "../src/core/oakFile.js";
import {
  buildOakIR,
  compileProject,
  emitPagesAndRuntime,
  emitStylesCss,
  reconcileProject
} from "../src/compiler/index.js";
import { buildPreviewTabHtml } from "../src/compiler/previewBuilder.js";
import { compileProjectToStaticFiles } from "../src/compiler/staticExporter.js";

function checkJsSyntax(code, tag) {
  const tmp = path.join(os.tmpdir(), `oak-compiler-${tag}-${Date.now()}.js`);
  fs.writeFileSync(tmp, code, "utf8");
  try {
    execFileSync(process.execPath, ["--check", tmp], { stdio: "pipe" });
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

test("Stage 1-3 OakCompiler produces valid OakIR v1, layered CSS, and runtime for default project", () => {
  const project = createDefaultOakProject("Blank.oak");
  const reconciled = reconcileProject(project);
  assert.equal(reconciled.pages.length, 1);

  const ir = buildOakIR(reconciled);
  assert.equal(ir.irVersion, 1);
  assert.equal(ir.pages.length, 1);
  assert.equal(ir.pages[0].filename, "index.html");

  const css = emitStylesCss(ir);
  assert.ok(css.includes("@layer reset, tokens, base, components, responsive, overrides;"));
  assert.ok(css.includes("@layer reset {"));
  assert.ok(css.includes("@layer tokens {"));
  assert.ok(css.includes("@layer base {"));
  assert.ok(css.includes("@layer components {"));
  assert.ok(css.includes("@layer responsive {"));
  assert.ok(css.includes("@layer overrides {"));
  assert.ok(!css.includes("100vw"));

  const { pages, js } = emitPagesAndRuntime(ir);
  assert.equal(pages.length, 1);
  assert.ok(pages[0].html.includes('<link rel="stylesheet" href="styles.css" />'));
  assert.ok(pages[0].html.includes('<script defer src="oak.js"></script>'));
  checkJsSyntax(js, "default-oak-js");

  const direct = compileProject(project);
  assert.equal(direct.ir.irVersion, 1);
  assert.equal(direct.css, css);
  assert.equal(direct.js, js);
});

test("Reconciler presentIn tracks MOBILE-only and NORMAL-only ACORNs without orphaned CSS selectors", () => {
  const studio = createStudioState();
  const page = getPageAcorns(studio.state.project.root)[0];
  const normalView = getViewAcorn(page, "normal");
  const mobileView = getViewAcorn(page, "mobile");

  // 1. Add a synced Heading (present in all 4 VIEWs), then remove from mobile VIEW => NORMAL-only
  const normOnly = studio.addHtmlElementAcorn("heading", { x: 40, y: 40, overrides: { text: "Desktop Banner" }, isClick: false });
  mobileView.children = mobileView.children.filter(c => c.viewSyncId !== normOnly.viewSyncId);

  // 2. Add a shared paragraph so mobile is NOT empty, plus a MOBILE-only Button directly to mobile VIEW
  studio.addHtmlElementAcorn("text", { x: 40, y: 120, overrides: { text: "Shared Text" }, isClick: false });
  const mobHtml = createHtmlElementNode("button", { text: "Call Mobile", fill: "#16a34a" });
  const mobOnly = wrapInLeafAcorn(mobHtml, mobileView, { id: "acorn_mobile_only_cta", x: 24, y: 220, width: 180, height: 44 });
  mobileView.children.push(mobOnly);

  const compiled = compileProject(studio.state.project);
  const irNodes = compiled.ir.pages[0].children;

  const recNorm = irNodes.find(n => n.id === normOnly.id);
  const recMob = irNodes.find(n => n.id === mobOnly.id);
  assert.ok(recNorm);
  assert.ok(recMob);

  assert.deepEqual(recNorm.presentIn, { mobile: false, normal: true, wide: true, xwide: true });
  assert.deepEqual(recMob.presentIn, { mobile: true, normal: false, wide: false, xwide: false });

  // NORMAL-only: visible in base, hidden inside mobile responsive diff
  assert.notEqual(recNorm.instanceOverrides.base.display, "none");
  assert.equal(recNorm.instanceOverrides.views.mobile.display, "none");

  // MOBILE-only: hidden in base (`display: none`), unhidden + positioned inside mobile responsive diff
  assert.equal(recMob.instanceOverrides.base.display, "none");
  assert.equal(recMob.instanceOverrides.views.mobile.display, "flex");
  assert.equal(recMob.instanceOverrides.views.mobile.position, "absolute");

  // Unified HTML contains BOTH elements using semantic kebab-case classes -> ZERO orphaned instance classes or .acorn-* selectors in styles.css
  const html = compiled.pages[0].html;
  assert.ok(recNorm.instanceClass && !recNorm.instanceClass.startsWith("acorn-"));
  assert.ok(recMob.instanceClass && !recMob.instanceClass.startsWith("acorn-"));
  assert.ok(html.includes(recNorm.instanceClass));
  assert.ok(html.includes(recMob.instanceClass));
  assert.equal(html.includes("oak-acorn"), false);
  assert.equal(html.includes("oak-container"), false);
  assert.equal(html.includes("data-oak-acorn-id"), false);
  assert.ok(compiled.css.includes(`.${recNorm.instanceClass}`));
  assert.ok(compiled.css.includes(`.${recMob.instanceClass}`));
});

test("OakIR deduplicates appearance classes, extracts tokens, preserves freeform parity, and emits Baseline 2026 primitives", () => {
  const studio = createStudioState();

  // Two identical headings -> deduplicated to ONE semantic .oak-heading-1 class + repeated #0f766e token
  const hOne = studio.addHtmlElementAcorn("heading", { x: 40, y: 20, overrides: { text: "Heading One", color: "#0f766e", fontSize: 28 }, isClick: false });
  const hTwo = studio.addHtmlElementAcorn("heading", { x: 40, y: 80, overrides: { text: "Heading Two", color: "#0f766e", fontSize: 28 }, isClick: false });

  // Freeform container keeps deterministic absolute coordinates; grid container with subgrid child
  const freeBox = studio.addBlankContainerAcorn(80, 140, 320, 140);
  studio.addAcornInsideContainer(freeBox, "text", { x: 16, y: 24, width: 180, height: 32 });

  const outerGrid = studio.addBlankContainerAcorn(440, 140, 420, 220);
  studio.updateContainerLayout(outerGrid, { mode: "grid", gridCols: 2, padding: 12, gap: 12 });
  const subGrid = studio.addBlankContainerAcorn(0, 0, 400, 100);
  subGrid.gridColSpan = 2;
  studio.updateContainerLayout(subGrid, { mode: "grid", subgrid: true, gridCols: 2 });
  // Move subGrid inside outerGrid
  const view = getViewAcorn(getPageAcorns(studio.state.project.root)[0], "normal");
  view.children = view.children.filter(c => c.id !== subGrid.id);
  subGrid.parentId = outerGrid.id;
  outerGrid.children.push(subGrid);

  // Baseline 2024-2026 widgets: accordion, carousel, lightbox image, nav dropdowns
  studio.state.navigation.menus[0].items[0].children = [{ id: "sub_1", label: "Subpage", linkTo: "", href: "#sub" }];
  studio.addNavPreset("dropdown");
  studio.addHtmlElementAcorn("accordion", { x: 40, y: 380, isClick: false });
  studio.addHtmlElementAcorn("carousel", { x: 440, y: 380, isClick: false });
  studio.addHtmlElementAcorn("image", { x: 40, y: 600, overrides: { onClickAction: "lightbox", caption: "Gallery" }, isClick: false });

  const { ir, css, pages } = compileProject(studio.state.project);
  const html = pages[0].html;

  // Deduplicated heading classes: identical headings share the exact same `.oak-heading-*` class
  const irH1 = ir.pages[0].children.find(c => c.id === hOne.id);
  const irH2 = ir.pages[0].children.find(c => c.id === hTwo.id);
  const clsH1 = irH1.classRefs.find(c => c.startsWith("oak-heading-"));
  const clsH2 = irH2.classRefs.find(c => c.startsWith("oak-heading-"));
  assert.ok(clsH1 && clsH1 === clsH2);
  assert.equal(css.includes("#0f766e"), true);
  assert.equal(Object.values(ir.tokens.palette).includes("#0f766e"), true);

  // Deterministic freeform + subgrid + logical properties
  assert.ok(css.includes("position: absolute;"));
  assert.ok(css.includes("inset-inline-start:"));
  assert.ok(css.includes("inset-block-start:"));
  assert.ok(css.includes("grid-template-columns: subgrid;"));

  // Baseline 2024-2026 HTML & CSS primitives
  assert.ok(css.includes("interpolate-size: allow-keywords;"));
  assert.ok(css.includes("scroll-snap-type: x mandatory;"));
  assert.ok(css.includes("::scroll-button("));
  assert.ok(css.includes("position-try-fallbacks: flip-block, flip-inline;"));
  assert.ok(css.includes("animation-timeline: view();"));
  assert.match(html, /<details class="oak-acc-item" name="oak-acc-/);
  assert.match(html, /popover="auto"/);
  assert.match(html, /popovertarget="/);
  assert.match(html, /<dialog class="oak-lightbox oak-dialog" id="oak-lightbox"/);
});

test("Sample project aetheris-abyssal compiles cleanly across previewBuilder and staticExporter", () => {
  const samplePath = "/Volumes/es/Projects/oakTest/sample/Aetheris Abyssal Observatory.oak";
  if (!fs.existsSync(samplePath)) return;

  const project = parseOakProject(fs.readFileSync(samplePath, "utf8"));
  const { ir, pages, css, js } = compileProject(project);

  assert.equal(ir.irVersion, 1);
  assert.equal(pages.length, 3);
  assert.ok(css.includes("@layer reset, tokens, base, components, responsive, overrides;"));
  checkJsSyntax(js, "sample-oak-js");

  // Verify zero orphaned instance classes across the 3-page project
  const allHtml = pages.map(p => p.html).join("\n");
  const collectIrClasses = (list) => (list || []).flatMap(n => [n.instanceClass, ...collectIrClasses(n.children)]).filter(Boolean);
  for (const pg of ir.pages) {
    for (const clsName of collectIrClasses(pg.children)) {
      if (css.includes(`.${clsName} {`)) {
        assert.ok(allHtml.includes(clsName), `Orphaned sample CSS selector .${clsName}`);
      }
    }
  }

  // Secondary unsynced views (`Specimens` has 0 items on mobile/wide/xwide) stay visible (do NOT hide all normal items)
  const specimensIr = ir.pages.find(p => p.name === "Specimens");
  assert.ok(specimensIr && specimensIr.emptyViews.mobile === true);
  assert.ok(specimensIr.children.every(c => c.instanceOverrides.views.mobile.display !== "none"));

  // Preview iframe shell + Static ZIP file entries
  const previewHtml = buildPreviewTabHtml(project);
  assert.ok(previewHtml.includes('<iframe id="pv-frame"'));
  assert.ok(previewHtml.includes("sandbox=\"allow-scripts allow-forms allow-modals allow-popups\""));
  const scriptMatch = previewHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch);
  checkJsSyntax(scriptMatch[1], "sample-preview");

  const staticFiles = compileProjectToStaticFiles(project);
  assert.ok(staticFiles.some(f => f.path === "index.html"));
  assert.ok(staticFiles.some(f => f.path === "styles.css"));
  assert.ok(staticFiles.some(f => f.path === "oak.js"));
  assert.ok(staticFiles.some(f => f.path === "sitemap.xml"));

  // Parity fixes verified on sample compilation:
  // 1. Sticky nav appears BEFORE later visual blocks in DOM despite high zIndex, and overflow-x uses `clip`
  const obsHtml = pages[0].html;
  const obsIr = ir.pages[0].children;
  const navCls = obsIr.find(c => c.id === "ac_hn_nav")?.instanceClass;
  const heroCls = obsIr.find(c => c.id === "grp_hn_hero")?.instanceClass;
  assert.ok(navCls && heroCls);
  assert.ok(obsHtml.indexOf(navCls) < obsHtml.indexOf(heroCls));
  assert.ok(css.includes("overflow-x: clip;"));
  assert.equal(css.includes("overflow-x: hidden;"), false);

  // 2. Complete margin reset
  assert.ok(css.includes("body, h1, h2, h3, h4, h5, h6, p, pre, figure, blockquote, ul, ol, dl, dd { margin: 0; }"));

  // 3. Freeform clamping + clipped media widgets + structural rules in @layer base before @layer components
  assert.ok(css.includes(".oak-carousel { position: relative; overflow: clip; }"));
  assert.ok(css.includes(".oak-beforeafter { position: relative; overflow: clip;"));
  assert.ok(css.includes(".oak-product { border: 1px solid var(--oak-border); display: flex; flex-direction: column; overflow: clip; }"));
  assert.ok(css.includes(`.${heroCls} {`) && css.includes("block-size: 23.125rem;"));

  // 4. Mobile-only button stays `display: none` in base layer and is not overridden by `.oak-button-*` in @layer components
  const btnCompCls = ir.styles.classes.filter(c => c.role === "button");
  assert.ok(btnCompCls.every(c => c.decls.display === undefined));
});

test("Bounding-box parity fixes keep sticky nav first in DOM even when zIndex=99 and overflowX=hidden", () => {
  const studio = createStudioState();
  const below = studio.addHtmlElementAcorn("code", { x: 40, y: 120, width: 320, height: 100, isClick: false });
  below.zIndex = 1;
  const stickyNav = studio.addBlankContainerAcorn(0, 0, 960, 64);
  stickyNav.positionMode = "sticky";
  stickyNav.zIndex = 99;
  stickyNav.widgetRole = "nav";

  const { pages, css, ir } = compileProject(studio.state.project);
  const html = pages[0].html;
  const stickyCls = ir.pages[0].children.find(c => c.id === stickyNav.id)?.instanceClass;
  const belowCls = ir.pages[0].children.find(c => c.id === below.id)?.instanceClass;
  assert.ok(html.indexOf(stickyCls) < html.indexOf(belowCls));
  assert.ok(css.includes("overflow-x: clip;"));
  assert.ok(css.includes(`block-size: ${(100 / 16).toFixed(3).replace(/0+$/, "").replace(/\.$/, "")}rem;`));
});

test("Full-bleed viewport >1440px, Studio-to-Browser parity rules, and accessible keyboard tabs compile cleanly", () => {
  const studio = createStudioState();
  const page = getPageAcorns(studio.state.project.root)[0];
  page.background = { color: "#0f172a" };
  studio.addHtmlElementAcorn("heading", { x: 40, y: 40, overrides: { name: "Hero Banner Section", text: "Hello" }, isClick: false });
  studio.addHtmlElementAcorn("image", { x: 40, y: 120, overrides: { name: "Hero Image", shadow: true }, isClick: false });
  studio.addHtmlElementAcorn("tabs", { x: 40, y: 240, isClick: false });

  const { pages, css, js, ir } = compileProject(studio.state.project);
  const html = pages[0].html;
  assert.ok(!css.includes("max-inline-size: 90rem"));
  assert.ok(css.includes("body:has(> .page-"));
  assert.ok(css.includes(".hero-banner-section"));
  assert.ok(css.includes(".oak-tab-panel[hidden] { display: none; }"));
  assert.ok(css.includes("box-shadow: 0 12px 28px rgba(0, 0, 0, 0.18);"));
  assert.ok(css.includes("line-height: 1.2;"));
  assert.ok(js.includes("ArrowRight") && js.includes("ArrowLeft") && js.includes("Home") && js.includes("End"));
  assert.equal(html.includes("data-oak-acorn-id"), false);
  assert.ok(ir.pages[0].children.some(c => c.instanceClass === "hero-banner-section"));
});
