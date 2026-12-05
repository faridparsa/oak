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
  syncAutoMenusWithPages,
  validateOakProject,
} from "../src/core/schema.js";
import { createStudioState } from "../src/core/state.js";
import { parseOakProject, serializeOakProject } from "../src/core/oakFile.js";
import { buildPreviewTabHtml } from "../src/compiler/previewBuilder.js";
import { compileProjectToStaticFiles } from "../src/compiler/staticExporter.js";
import { buildZipBytes } from "../src/compiler/zipWriter.js";
import { formatRichInlineText } from "../src/ui/renderElement.js";

test("Preview falls back to normal VIEW when target VIEW has zero children and renders imported .oak", () => {
  const studio = createStudioState();
  studio.addHtmlElementAcorn("heading", { x: 40, y: 40, width: 320, height: 60 });
  const roundTripped = parseOakProject(serializeOakProject(studio.state.project));
  assert.equal(validateOakProject(roundTripped).valid, true);

  const html = buildPreviewTabHtml(roundTripped);
  assert.match(html, /id="pv-fallback"/);
  assert.match(html, /fellBackFrom/);
  assert.match(html, /Showing Normal layout because/);

  // Extract inline <script> and verify it compiles cleanly with node --check
  const match = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], "Preview HTML should contain a <script> block");
  const tmpScript = path.join(os.tmpdir(), `oak-preview-check-${process.pid}.js`);
  fs.writeFileSync(tmpScript, match[1], "utf8");
  try {
    execFileSync(process.execPath, ["--check", tmpScript], { stdio: "pipe" });
  } finally {
    fs.unlinkSync(tmpScript);
  }
});

test("Navigation autoSyncPages keeps menu items synced on page create, rename, duplicate, and delete", () => {
  const studio = createStudioState();
  const menu = studio.state.navigation.menus[0];
  menu.autoSyncPages = true;
  menu.mobileMode = "drawer";
  menu.sticky = true;

  syncAutoMenusWithPages(studio.state.project);
  assert.equal(menu.items.length, 1);

  const aboutPage = studio.createPageAcorn("About");
  assert.equal(menu.items.length, 2);
  assert.equal(menu.items[1].label, "About");

  studio.renamePageAcorn(aboutPage.id, "Studio About");
  assert.equal(menu.items[1].label, "Studio About");

  const dupPage = studio.duplicatePageAcorn(aboutPage.id);
  assert.ok(dupPage);
  assert.equal(menu.items.length, 3);

  studio.deletePageAcorn(dupPage.id);
  assert.equal(menu.items.length, 2);
});

test("Masonry layout reflows children and exports CSS column-count and break-inside", () => {
  const studio = createStudioState();
  const c = studio.addBlankContainerAcorn({ x: 32, y: 80, width: 520, height: 300 });
  const a1 = studio.addHtmlElementAcorn("image", { x: 48, y: 100, width: 200, height: 120 });
  const a2 = studio.addHtmlElementAcorn("image", { x: 260, y: 100, width: 200, height: 180 });
  const a3 = studio.addHtmlElementAcorn("image", { x: 48, y: 240, width: 200, height: 100 });

  const page = getPageAcorns(studio.state.project.root)[0];
  const normalView = getViewAcorn(page, "normal");
  normalView.children = normalView.children.filter((n) => ![a1.id, a2.id, a3.id].includes(n.id));
  [a1, a2, a3].forEach((node) => {
    node.parentId = c.id;
    c.children.push(node);
  });
  studio.updateContainerLayout(c, { mode: "masonry", padding: 12, gap: 12, gridCols: 2 });

  // a3 should pack into the shorter column (column 0 height 120 vs column 1 height 180)
  assert.equal(a1.x, 12);
  assert.equal(a3.x, 12);
  assert.ok(a3.y > a1.y);

  const files = compileProjectToStaticFiles(studio.state.project);
  const css = files.find((f) => f.path === "styles.css")?.content || "";
  assert.match(css, /column-count:\s*2/);
  assert.match(css, /break-inside:\s*avoid/);
});

test("Copy/Paste style transfers non-layout styling across Acorns and Global Master syncs across VIEWs/PAGEs", () => {
  const studio = createStudioState();
  const srcBtn = studio.addHtmlElementAcorn("button", { x: 40, y: 40, width: 160, height: 48 });
  studio.updateHtmlProp(srcBtn, "fill", "#1d4ed8");
  studio.updateHtmlProp(srcBtn, "color", "#ffffff");
  studio.updateHtmlProp(srcBtn, "radius", 18);

  studio.state.selectedIds = [srcBtn.id];
  assert.ok(studio.copySelectedStyle());

  const targetBtn = studio.addHtmlElementAcorn("button", { x: 240, y: 40, width: 160, height: 48 });
  studio.state.selectedIds = [targetBtn.id];
  assert.equal(studio.pasteStyleToSelected(), true);

  const targetHtml = getLeafHtmlChild(targetBtn);
  assert.equal(targetHtml.fill, "#1d4ed8");
  assert.equal(targetHtml.color, "#ffffff");
  assert.equal(targetHtml.radius, 18);

  // Global Master Acorn sync across PAGEs
  studio.createPageAcorn("Contact");
  const pages = getPageAcorns(studio.state.project.root);
  studio.state.focusStack = [pages[0].id];
  studio.updateAcornProp(srcBtn, "isGlobal", true);
  assert.equal(studio.syncGlobalAcornAcrossPages(srcBtn), true);
  const contactNormal = getViewAcorn(pages[1], "normal");
  assert.ok(contactNormal.children.some((n) => n.globalId && n.globalId === srcBtn.globalId));
});

test("Safe rich inline text escapes HTML and formats bold, italic, and links", () => {
  const rendered = formatRichInlineText("Visit [Oak **Docs** *Now*](https://example.com) <script>alert(1)</script>");
  assert.doesNotMatch(rendered, /<script>alert/);
  assert.match(rendered, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(rendered, /<strong>Docs<\/strong>/);
  assert.match(rendered, /<em>Now<\/em>/);
  assert.match(rendered, /href="https:\/\/example\.com"/);
});

test("Starter templates, SEO, sitemap.xml, lightbox, form, data: URI assets, and Tier B widgets export cleanly", () => {
  const studio = createStudioState();
  const home = getPageAcorns(studio.state.project.root)[0];
  home.seo = {
    title: "Home Studio Gallery",
    description: "Curated artworks and shop.",
    ogImage: "https://example.com/og.png",
  };
  studio.applyPageTemplate(home, "portfolio");
  assert.ok(getViewAcorn(home, "normal").children.length >= 2);

  // Add image with data URI + lightbox + focal point
  const img = studio.addHtmlElementAcorn("image", { x: 40, y: 500, width: 240, height: 180 });
  const tinyPngDataUri =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  studio.updateHtmlProp(img, "src", tinyPngDataUri);
  studio.updateHtmlProp(img, "objectPosition", "25% 75%");
  studio.updateHtmlProp(img, "onClickAction", "lightbox");
  studio.updateHtmlProp(img, "caption", "Studio Study I");

  // Add form container
  const formBox = studio.addBlankContainerAcorn({ x: 40, y: 720, width: 320, height: 160 });
  studio.updateAcornProp(formBox, "formAction", "https://formspree.io/f/example");
  studio.updateAcornProp(formBox, "formSuccessMsg", "Sent!");

  // Add nav acorn + all 5 Tier B widgets + horizontal sticky drawer mode
  studio.state.navigation.menus[0].mobileMode = "drawer";
  studio.state.navigation.menus[0].sticky = true;
  studio.addNavPreset("horizontal");
  const acc = studio.addHtmlElementAcorn("accordion", { x: 400, y: 500, width: 320, height: 180 });
  const ba = studio.addHtmlElementAcorn("beforeafter", { x: 400, y: 700, width: 320, height: 180 });
  const car = studio.addHtmlElementAcorn("carousel", { x: 400, y: 900, width: 320, height: 180 });
  const thm = studio.addHtmlElementAcorn("themetoggle", { x: 760, y: 500, width: 140, height: 42 });
  const prod = studio.addHtmlElementAcorn("product", { x: 760, y: 560, width: 260, height: 320 });
  studio.updateAcornProp(acc, "hoverEffect", "lift");
  studio.updateAcornProp(prod, "scrollReveal", true);
  assert.ok(ba && car && thm);

  // Also test extra starter templates on new pages
  const restPage = studio.createPageAcorn("Menu", "restaurant");
  const contactPage = studio.createPageAcorn("Contact", "contact");
  assert.ok(getViewAcorn(restPage, "normal").children.length >= 3);
  assert.ok(getViewAcorn(contactPage, "normal").children.length >= 2);

  // Preview builds cleanly and has compiled lightbox, bag drawer, IntersectionObserver
  const previewHtml = buildPreviewTabHtml(studio.state.project);
  assert.match(previewHtml, /oak-lightbox/);
  assert.match(previewHtml, /oak-bag-drawer/);
  assert.match(previewHtml, /IntersectionObserver/);

  const files = compileProjectToStaticFiles(studio.state.project);
  const paths = files.map((f) => f.path);
  assert.ok(paths.includes("index.html"));
  assert.ok(paths.includes("menu.html"));
  assert.ok(paths.includes("contact.html"));
  assert.ok(paths.includes("styles.css"));
  assert.ok(paths.includes("sitemap.xml"));
  const assetFile = files.find((f) => f.path.startsWith("assets/") && f.path.endsWith(".png"));
  assert.ok(assetFile, "Expected bundled PNG in assets/");
  assert.ok(assetFile.content instanceof Uint8Array);

  const indexHtml = files.find((f) => f.path === "index.html").content;
  assert.match(indexHtml, /<title>Home Studio Gallery<\/title>/);
  assert.match(indexHtml, /property="og:image"/);
  assert.match(indexHtml, /aria-current="page"/);
  assert.match(indexHtml, /<form class="[^"]*oak-form[^"]*"/);
  assert.match(indexHtml, /data-oak-lightbox=/);
  assert.match(indexHtml, /oak-accordion/);
  assert.match(indexHtml, /oak-beforeafter/);
  assert.match(indexHtml, /oak-carousel/);
  assert.match(indexHtml, /oak-theme-toggle/);
  assert.match(indexHtml, /\boak-product\b/);
  assert.match(indexHtml, /oak-product-add/);
  assert.match(indexHtml, /id="oak-bag-drawer"/);
  assert.match(indexHtml, new RegExp(assetFile.path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));

  const css = files.find((f) => f.path === "styles.css").content;
  assert.match(css, /min-(?:inline-size|width):\s*44px/);
  assert.match(css, /scroll-padding-top:\s*5rem/);
  assert.match(css, /:root\.oak-dark/);

  // Zip export works with mixed string and Uint8Array files
  const zipBytes = buildZipBytes(files);
  assert.ok(zipBytes instanceof Uint8Array && zipBytes.length > 500);
});

test("Studio UI contains context menu module and obeys deferred-tools constraint", () => {
  const html = fs.readFileSync(path.resolve("src/index.html"), "utf8");
  assert.match(html, /id="fly-widgets"/);
  for (const forbidden of ["freehand", "eyedropper", "crop", "Quiet Suggestions", "q-list", "analyzeCanvas"]) {
    assert.equal(html.toLowerCase().includes(forbidden.toLowerCase()), false, `Unexpected reference: ${forbidden}`);
  }
  const ctxJs = fs.readFileSync(path.resolve("src/ui/contextMenu.js"), "utf8");
  assert.match(ctxJs, /showAcornContextMenu/);
  assert.match(ctxJs, /Paste Style/);
});
