import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";

import { CURATED_GOOGLE_FONTS, DEFAULT_PROJECT_TOKENS } from "../src/core/constants.js";
import { createStudioState } from "../src/core/state.js";
import { getPageAcorns, getViewAcorn, isLeafAcorn } from "../src/core/schema.js";
import { buildPreviewTabHtml } from "../src/compiler/previewBuilder.js";
import { compileProjectToStaticFiles } from "../src/compiler/staticExporter.js";
import { ICONS } from "../src/ui/icons.js";
import { runSiteAudit } from "../src/ui/modals.js";

function checkInlineScriptsSyntax(html, label) {
  const scripts = [...html.matchAll(/<script\b(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.ok(scripts.length >= 1, `Expected executable <script> in ${label}`);
  scripts.forEach((m, idx) => {
    const tmp = path.join(os.tmpdir(), `oak-f011-${label}-${idx}-${Date.now()}.js`);
    fs.writeFileSync(tmp, m[1], "utf8");
    try {
      execFileSync(process.execPath, ["--check", tmp], { stdio: "pipe" });
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  });
}

test("1. Fix Sync ACORNs preserves instance layout bounds and nested child placement across instances", () => {
  const studio = createStudioState();

  // Build a Container Acorn with two child Acorns
  const h1 = studio.addHtmlElementAcorn("heading", { x: 40, y: 40, width: 220, height: 40, isClick: false });
  const btn = studio.addHtmlElementAcorn("button", { x: 40, y: 96, width: 140, height: 36, isClick: false });
  studio.state.selectedIds = [h1.id, btn.id];
  const card = studio.groupSelected();
  assert.ok(card && !isLeafAcorn(card));

  // Save as Synced Acorn and place a second instance at custom size & position
  studio.state.selectedIds = [card.id];
  const tpl = studio.saveSelectedAsComponent();
  assert.ok(tpl && tpl.syncId);
  const inst2 = studio.insertComponent(tpl.syncId);
  assert.ok(inst2);
  Object.assign(inst2, { x: 520, y: 210, width: 340, height: 260, rotation: 4, unitMode: "%" });
  const inst2Child0 = inst2.children[0];
  const origInst2Id = inst2.id;
  const origInst2ParentId = inst2.parentId;
  const origInst2Vs = inst2.viewSyncId;
  const customChildBox = { x: 32, y: 28, width: 280, height: 52, rotation: 2 };
  Object.assign(inst2Child0, customChildBox);

  // Modify source content & style, then run syncComponentInstances
  const srcHeadingLeaf = card.children[0];
  studio.updateHtmlProp(srcHeadingLeaf, "text", "Updated Headline");
  studio.updateAcornProp(card, "fill", "#f1f5f9");
  studio.syncComponentInstances(card);

  assert.equal(inst2.id, origInst2Id);
  assert.equal(inst2.parentId, origInst2ParentId);
  assert.equal(inst2.viewSyncId, origInst2Vs);
  assert.equal(inst2.x, 520);
  assert.equal(inst2.y, 210);
  assert.equal(inst2.width, 340);
  assert.equal(inst2.height, 260);
  assert.equal(inst2.rotation, 4);
  assert.equal(inst2.unitMode, "%");

  // Non-layout style and child content synced
  assert.equal(inst2.fill, "#f1f5f9");
  assert.equal(inst2.children[0].children[0].text, "Updated Headline");

  // Nested child keeps its custom layout placement
  assert.equal(inst2.children[0].x, customChildBox.x);
  assert.equal(inst2.children[0].y, customChildBox.y);
  assert.equal(inst2.children[0].width, customChildBox.width);
  assert.equal(inst2.children[0].height, customChildBox.height);
  assert.equal(inst2.children[0].rotation, customChildBox.rotation);
});

test("2. Unified monochrome SVG icons module & clean studio HTML shell", () => {
  const requiredKeys = [
    "selectCursor", "panHand", "focusOpen", "previewDot", "arrowUp", "arrowDown", "help",
    "eyeOpen", "eyeClosed", "lockClosed", "lockOpen", "edit", "duplicate", "trash",
    "container", "nav", "widget", "sections", "text", "heading", "link", "shape",
    "circle", "line", "svgIcon", "image", "media", "forms", "button", "table", "product"
  ];
  for (const k of requiredKeys) {
    assert.ok(typeof ICONS[k] === "string" && ICONS[k].includes("<svg"), `Expected SVG icon for ICONS.${k}`);
    assert.ok(ICONS[k].includes("stroke-width=\"1.8\""), `Expected 1.8px uniform stroke on ICONS.${k}`);
  }

  const indexHtml = fs.readFileSync(path.resolve("src/index.html"), "utf8");
  const bannedEmojis = ["📐", "🧭", "⚡", "▶", "🖼", "📝", "⬜", "⭕", "➖", "▭", "📊", "🌗", "🎛", "📦", "🖱", "⌨", "📅", "🔓", "🔒", "📁"];
  const dockSlice = indexHtml.slice(indexHtml.indexOf('id="tool-dock"'), indexHtml.indexOf('id="workspace"'));
  for (const em of bannedEmojis) {
    assert.equal(dockSlice.includes(em), false, `Tool dock must not contain emoji ${em}`);
  }
  assert.ok(indexHtml.includes('id="fly-sections"'));
  assert.ok(indexHtml.includes('data-add-el="svg"'));
  assert.ok(indexHtml.includes('id="btn-shortcuts"'));
  assert.ok(indexHtml.includes('id="shortcuts-modal"'));
  assert.ok(indexHtml.includes('id="export-audit-box"'));
  assert.equal(indexHtml.toLowerCase().includes("quiet suggestions"), false);
});

test("3-6. Visual states, glassmorphism, gradients, positioning, design tokens, semantic HTML, Google Fonts, SVG, sections & modal trigger", () => {
  const studio = createStudioState();
  const page = studio.state.pages[0];

  // Design Tokens + Google Fonts
  studio.updateProjectToken("primary", "#0f766e");
  studio.updateProjectToken("accent", "#f97316");
  studio.updateProjectToken("headingFont", CURATED_GOOGLE_FONTS[2]); // Playfair Display
  studio.updateProjectToken("bodyFont", CURATED_GOOGLE_FONTS[0]);    // Inter

  // Modal Target Container with semanticTag, glassmorphism, gradient, hoverState, padding, layout bounds
  const modalBox = studio.addBlankContainerAcorn(200, 120, 420, 240);
  Object.assign(modalBox, {
    name: "Promo Modal",
    fill: "#ffffff",
    semanticTag: "article",
    ariaLabel: "Promo Dialog",
    backdropBlur: 10,
    filterGrayscale: 15,
    gradientEnabled: true,
    gradientStart: "#0f766e",
    gradientEnd: "#2563eb",
    gradientDir: "135deg",
    padTop: 24,
    padRight: 20,
    padBottom: 24,
    padLeft: 20,
    minWidth: 280,
    maxWidth: 560,
    aspectRatio: "4/3",
    transitionMs: 250,
    transitionEase: "ease-out",
    hoverState: { fill: "#134e4a", scale: 1.02, translateY: -4 },
    focusState: { borderColor: "#f97316" },
    layout: { mode: "flex-row", flexWrap: "wrap", padding: 16, gap: 12, alignItems: "center", justifyContent: "space-between", gridCols: 2 },
    gridColSpan: 2
  });
  studio.syncNonLayoutToOtherViews(modalBox);

  // Heading with H2 level
  const h2 = studio.addHtmlElementAcorn("heading", { x: 40, y: 30, overrides: { text: "Design System Heading", headingLevel: "h2" }, isClick: false });
  assert.equal(h2.children[0].headingLevel, "h2");

  // Sticky bar
  const stickyEl = studio.addBlankContainerAcorn(0, 0, 960, 48);
  stickyEl.name = "Sticky Strip";
  stickyEl.positionMode = "sticky";
  stickyEl.stickyTop = 8;
  assert.equal(stickyEl.positionMode, "sticky");

  // Button with toggle-modal trigger
  const triggerBtn = studio.addHtmlElementAcorn("button", { x: 40, y: 100, overrides: { text: "Open Modal", onClickAction: "toggle-modal", targetAcornId: modalBox.id }, isClick: false });
  assert.equal(triggerBtn.children[0].onClickAction, "toggle-modal");
  assert.equal(triggerBtn.children[0].targetAcornId, modalBox.id);

  // Inline SVG primitive
  const svgAcorn = studio.addHtmlElementAcorn("svg", { x: 40, y: 160, width: 48, height: 48, isClick: false });
  assert.equal(svgAcorn.children[0].type, "svg");

  // Section Snippet insertion
  const heroSection = studio.insertSectionSnippet("hero");
  assert.ok(heroSection && !isLeafAcorn(heroSection) && heroSection.children.length >= 2);
  const normalView = getViewAcorn(page, "normal");
  assert.ok(normalView.children.some(c => c.id === heroSection.id));

  // Preview output & JS script syntax check
  const pvHtml = buildPreviewTabHtml(studio.state.project, page.id);
  checkInlineScriptsSyntax(pvHtml, "preview-f011");
  assert.ok(pvHtml.includes("fonts.googleapis.com/css2"));
  assert.ok(pvHtml.includes("--oak-primary: #0f766e"));
  assert.ok(pvHtml.includes("prefers-reduced-motion: reduce"));
  assert.ok(pvHtml.includes("oak-target-modal-open"));
  assert.ok(pvHtml.includes("<article"));
  assert.ok(pvHtml.includes("<h2"));

  // Static export output & oak.js runtime syntax check
  const files = compileProjectToStaticFiles(studio.state.project);
  const indexHtml = files.find(f => f.path === "index.html").content;
  const oakJs = files.find(f => f.path === "oak.js").content;
  const css = files.find(f => f.path === "styles.css").content;
  const tmpOakJs = path.join(os.tmpdir(), `oak-f011-js-${Date.now()}.js`);
  fs.writeFileSync(tmpOakJs, oakJs, "utf8");
  try {
    execFileSync(process.execPath, ["--check", tmpOakJs], { stdio: "pipe" });
  } finally {
    fs.rmSync(tmpOakJs, { force: true });
  }
  assert.ok(indexHtml.includes('<script defer src="oak.js"></script>'));

  assert.ok(indexHtml.includes("fonts.googleapis.com/css2"));
  assert.ok(indexHtml.includes("<h2"));
  assert.ok(indexHtml.includes("<article"));
  assert.ok(indexHtml.includes('aria-label="Promo Dialog"'));
  assert.ok(indexHtml.includes('data-oak-btn-action="toggle-modal"'));
  assert.ok(indexHtml.includes(`data-oak-target="${modalBox.id}"`));
  assert.ok(indexHtml.includes("oak-svg"));

  assert.ok(css.includes("--oak-primary: #0f766e"));
  assert.ok(css.includes(":hover"));
  assert.ok(css.includes(":focus-visible"));
  assert.ok(css.includes("backdrop-filter: blur(10px)"));
  assert.ok(css.includes("aspect-ratio: 4/3"));
  assert.ok(css.includes("position: sticky;"));
  assert.ok(css.includes("flex-wrap: wrap;"));
  assert.ok(css.includes("prefers-reduced-motion: reduce"));
});

test("7. SEO canonicalUrl, JSON-LD, Custom Code injection, robots.txt, and Pre-Export runSiteAudit", () => {
  const studio = createStudioState();
  const page = studio.state.pages[0];

  // Fresh page with empty image alt + no H1 flags 2 warnings
  const badImg = studio.addHtmlElementAcorn("image", { x: 40, y: 200, overrides: { alt: "" }, isClick: false });
  const initialAudit = runSiteAudit(studio.state.project);
  assert.ok(initialAudit.warnings.length >= 2);
  badImg.children[0].alt = "Fixed landscape";

  // Add H1 + valid alt text -> clean audit
  studio.addHtmlElementAcorn("heading", { x: 40, y: 40, overrides: { headingLevel: "h1", text: "Welcome" }, isClick: false });
  page.seo.title = "Home | Studio";
  page.seo.description = "Clean studio built websites.";
  page.seo.canonicalUrl = "https://example.com/";
  page.seo.jsonLdType = "WebSite";

  studio.updateProjectCustomCode("head", '<meta name="theme-color" content="#0f766e" />');
  studio.updateProjectCustomCode("body", "<!-- site-analytics -->");
  page.customCode = { head: "<!-- page-head -->", body: "<!-- page-body -->" };

  const cleanAudit = runSiteAudit(studio.state.project);
  assert.equal(cleanAudit.warnings.length, 0);

  const files = compileProjectToStaticFiles(studio.state.project);
  const indexHtml = files.find(f => f.path === "index.html").content;
  const robotsTxt = files.find(f => f.path === "robots.txt");

  assert.ok(indexHtml.includes('<link rel="canonical" href="https://example.com/" />'));
  assert.ok(indexHtml.includes('<script type="application/ld+json">'));
  assert.ok(indexHtml.includes('"@type":"WebSite"'));
  assert.ok(indexHtml.includes('<meta name="theme-color" content="#0f766e" />'));
  assert.ok(indexHtml.includes("<!-- page-head -->"));
  assert.ok(indexHtml.includes("<!-- site-analytics -->"));
  assert.ok(indexHtml.includes("<!-- page-body -->"));
  assert.ok(robotsTxt && robotsTxt.content.includes("Sitemap: /sitemap.xml"));
});
