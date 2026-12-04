import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

import {
  getLeafHtmlChild,
  getPageAcorns,
  getViewAcorn,
  isLeafAcorn,
  wrapInLeafAcorn,
  createHtmlElementNode
} from "../src/core/schema.js";
import { createStudioState } from "../src/core/state.js";
import { buildPreviewTabHtml } from "../src/compiler/previewBuilder.js";
import { compileProjectToStaticFiles, getPageFilename } from "../src/compiler/staticExporter.js";
import {
  applyColorToleranceMask,
  applySpotHealBrush,
  calcAspectCropRect,
  clampCropRect,
  computeAutoEnhance,
  estimateDataUriBytes,
  formatByteSize
} from "../src/ui/imageEditorModal.js";

test("Composite widgets (nav, accordion, beforeafter, carousel, product) are created directly as Container Acorns across all 4 VIEWs", () => {
  const studio = createStudioState();
  const types = ["nav", "accordion", "beforeafter", "carousel", "product"];

  for (const t of types) {
    const c = t === "nav"
      ? studio.addNavPreset("top-bar")
      : studio.addHtmlElementAcorn(t, { x: 48, y: 80, isClick: true });
    assert.ok(c, `Expected created node for ${t}`);
    assert.equal(c.type, "group");
    assert.equal(c.widgetRole, t);
    assert.equal(isLeafAcorn(c), false, `${t} must NOT be a 1:1 Leaf Acorn by default`);
    assert.ok(c.children.length >= 2, `${t} Container should contain editable child Acorns`);
  }

  // Every VIEW has matching Container Acorns with child Acorns
  const home = getPageAcorns(studio.state.project.root)[0];
  const mobileView = getViewAcorn(home, "mobile");
  assert.equal(mobileView.children.length, 5);
  for (const mc of mobileView.children) {
    assert.equal(mc.type, "group");
    assert.equal(isLeafAcorn(mc), false);
    assert.ok(mc.children.length >= 2);
  }

  // Add a themetoggle directly inside the nav Container Acorn across all VIEWs
  const navContainer = getViewAcorn(home, "normal").children[0];
  const addedToggle = studio.addAcornInsideContainer(navContainer, "themetoggle", { width: 112, height: 34 });
  assert.ok(addedToggle);
  assert.equal(getLeafHtmlChild(addedToggle).type, "themetoggle");
  assert.ok(mobileView.children[0].children.some(ch => getLeafHtmlChild(ch)?.type === "themetoggle"));
});

test("Legacy 1:1 Leaf composite Acorns remain backwards compatible and convert cleanly via convertAcornToEditableContainer", () => {
  const studio = createStudioState();
  const page = getPageAcorns(studio.state.project.root)[0];
  const normalView = getViewAcorn(page, "normal");
  const legacyLeaf = wrapInLeafAcorn(createHtmlElementNode("accordion", {}, "#2563eb"), normalView, { x: 40, y: 40 });
  normalView.children.push(legacyLeaf);
  assert.equal(isLeafAcorn(legacyLeaf), true);

  const converted = studio.convertAcornToEditableContainer(legacyLeaf.id);
  assert.ok(converted);
  assert.equal(isLeafAcorn(converted), false);
  assert.equal(converted.widgetRole, "accordion");
  assert.ok(converted.children.length >= 2);
  assert.ok(converted.children.every(item => item.type === "group" && item.children.length >= 2));
});

test("PAGE actions (setHomePageAcorn, copyPageStyle/pastePageStyle) and expanded PAGE properties compile to preview & static HTML/CSS", () => {
  const studio = createStudioState();
  const tinyPngDataUri =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

  const home = getPageAcorns(studio.state.project.root)[0];
  const landing = studio.createPageAcorn("Landing");
  studio.state.focusStack = [landing.id];
  landing.slug = "custom-landing";
  landing.maxWidth = "1200px";
  landing.padding = 24;
  landing.overflowX = "visible";
  landing.smoothScroll = true;
  landing.background = {
    color: "#0f172a",
    gradientEnabled: true,
    gradientDir: "135deg",
    gradientStart: "#1e293b",
    gradientEnd: "#312e81",
    image: tinyPngDataUri,
    size: "cover",
    position: "20% 80%",
    repeat: "no-repeat",
    overlayColor: "#000000",
    overlayOpacity: 0.4
  };
  landing.typography = {
    fontFamily: "Georgia, serif",
    fontSize: 18,
    color: "#f8fafc",
    headingColor: "#93c5fd",
    linkColor: "#38bdf8"
  };
  landing.seo = {
    title: "Landing Studio",
    description: "Custom landing description",
    ogImage: "",
    favicon: tinyPngDataUri,
    lang: "fr",
    noindex: true
  };

  // Add Container with container backgroundImage
  const box = studio.addBlankContainerAcorn(40, 40, 280, 140);
  studio.updateAcornProp(box, "backgroundImage", tinyPngDataUri);

  // Copy & paste page style onto original Home page
  assert.ok(studio.copyPageStyle(landing.id));
  assert.equal(studio.pastePageStyle(home.id), true);
  assert.equal(home.maxWidth, "1200px");
  assert.equal(home.typography.fontFamily, "Georgia, serif");

  // Promote Landing to Home (index 0)
  assert.equal(studio.setHomePageAcorn(landing.id), true);
  assert.equal(studio.state.pages[0].id, landing.id);
  assert.equal(getPageFilename(studio.state.pages, landing.id), "custom-landing.html");

  const pvHtml = buildPreviewTabHtml(studio.state.project);
  assert.match(pvHtml, /custom-landing|Landing/);
  const scriptMatch = pvHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch && scriptMatch[1]);
  const tmpScript = path.join(os.tmpdir(), `oak-preview-f8-${process.pid}.js`);
  fs.writeFileSync(tmpScript, scriptMatch[1], "utf8");
  try {
    execFileSync(process.execPath, ["--check", tmpScript], { stdio: "pipe" });
  } finally {
    fs.unlinkSync(tmpScript);
  }

  const files = compileProjectToStaticFiles(studio.state.project);
  const html = files.find(f => f.path === "custom-landing.html")?.content || "";
  const css = files.find(f => f.path === "styles.css")?.content || "";

  assert.match(html, /<html lang="fr">/);
  assert.match(html, /<meta name="robots" content="noindex, nofollow" \/>/);
  assert.match(html, /<link rel="icon" href="assets\//);
  assert.match(css, /scroll-behavior:\s*smooth/);
  assert.match(css, /max-(?:inline-size|width):\s*1200px/);
  assert.match(css, /linear-gradient\(rgba\(0,0,0,0\.4\)/);
  assert.match(css, /font-family:\s*Georgia, serif/);
});

test("Pure offline image editor helpers clamp crops, estimate bytes, flood-fill mask, heal, and enhance cleanly", () => {
  const ar169 = calcAspectCropRect(800, 600, "16:9");
  assert.equal(ar169.width, 800);
  assert.equal(ar169.height, 450);

  const clamped = clampCropRect({ x: 750, y: 500, width: 200, height: 200 }, 800, 600, 1);
  assert.equal(clamped.width, 200);
  assert.equal(clamped.height, 200);
  assert.equal(clamped.x, 600);
  assert.equal(clamped.y, 400);

  const bytes = estimateDataUriBytes("data:image/png;base64,AAAA");
  assert.equal(bytes, 3);
  assert.equal(formatByteSize(2048), "2.0 KB");

  // 4x4 synthetic RGBA image: white background (255,255,255,255) except center pixel (2,2) red dot (200,20,20,255)
  const W = 5;
  const H = 5;
  const buf = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    buf[i * 4] = 250;
    buf[i * 4 + 1] = 250;
    buf[i * 4 + 2] = 250;
    buf[i * 4 + 3] = 255;
  }
  const cIdx = (2 * W + 2) * 4;
  buf[cIdx] = 200; buf[cIdx + 1] = 20; buf[cIdx + 2] = 20; buf[cIdx + 3] = 255;

  const masked = applyColorToleranceMask(buf, W, H, 0, 0, 15, 0);
  assert.equal(masked[3], 0, "Corner white background should be erased");
  assert.equal(masked[cIdx + 3], 255, "Isolated red dot must stay opaque");

  // Spot-heal center red dot from white ring
  const healed = applySpotHealBrush(buf, W, H, 2, 2, 1);
  assert.ok(healed[cIdx + 1] > 100 && healed[cIdx + 2] > 100, "Spot heal should blend surrounding white ring into center dot");

  // Auto-enhance stretches narrow low-contrast grayscale range
  const lowContrast = new Uint8ClampedArray([
    80, 80, 80, 255,
    120, 120, 120, 255
  ]);
  const stretched = computeAutoEnhance(lowContrast);
  assert.equal(stretched[0], 0);
  assert.equal(stretched[4], 255);
});

test("Studio HTML & modules wire image-editor-modal, showPageContextMenu, and renderImageField cleanly", () => {
  const html = fs.readFileSync(path.resolve("src/index.html"), "utf8");
  assert.match(html, /id="image-editor-modal"/);
  for (const forbidden of ["freehand", "eyedropper", "crop", "Quiet Suggestions", "q-list", "analyzeCanvas"]) {
    assert.equal(html.toLowerCase().includes(forbidden.toLowerCase()), false, `Unexpected reference: ${forbidden}`);
  }
  assert.match(fs.readFileSync(path.resolve("src/ui/contextMenu.js"), "utf8"), /showPageContextMenu/);
  assert.match(fs.readFileSync(path.resolve("src/ui/inspector.js"), "utf8"), /renderImageField/);
});
