import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { VP_ORDER } from "../src/core/constants.js";
import { getViewAcorn, validateOakProject } from "../src/core/schema.js";
import { createStudioState } from "../src/core/state.js";
import { buildPreviewTabHtml } from "../src/compiler/previewBuilder.js";
import { compileProjectToStaticFiles } from "../src/compiler/staticExporter.js";
import { buildZipBytes } from "../src/compiler/zipWriter.js";

test("adding and deleting an Acorn immediately syncs across all 4 VIEWs with independent visibility", () => {
  const studio = createStudioState();
  const home = studio.state.pages[0];
  const heading = studio.addHtmlElementAcorn("heading", { x: 48, y: 32, isClick: true });

  for (const vk of VP_ORDER) {
    const view = getViewAcorn(home, vk);
    assert.equal(view.children.length, 1);
    assert.equal(view.children[0].viewSyncId, heading.viewSyncId);
  }

  // Per-VIEW independent visibility
  const mobileItem = getViewAcorn(home, "mobile").children[0];
  mobileItem.visible = false;
  assert.equal(getViewAcorn(home, "normal").children[0].visible, true);

  studio.state.selectedIds = [heading.id];
  studio.deleteSelected();
  for (const vk of VP_ORDER) {
    assert.equal(getViewAcorn(home, vk).children.length, 0);
  }
});

test("Sync from NORMAL VIEW stacks on Mobile and expands on Wide/Extra Wide while preserving visibility", () => {
  const studio = createStudioState();
  const home = studio.state.pages[0];
  const leftCard = studio.addHtmlElementAcorn("shape", { x: 32, y: 120, width: 400, height: 120, isClick: false });
  const rightCard = studio.addHtmlElementAcorn("shape", { x: 480, y: 120, width: 400, height: 120, isClick: false });
  const hiddenMobCard = studio.addHtmlElementAcorn("text", { x: 32, y: 300, width: 200, height: 40, isClick: false });

  // Hide hiddenMobCard on mobile prior to Sync
  getViewAcorn(home, "mobile").children.find(c => c.viewSyncId === hiddenMobCard.viewSyncId).visible = false;

  studio.syncAllPagesFromView("normal");

  const mobItems = getViewAcorn(home, "mobile").children;
  assert.equal(mobItems.length, 3);
  // Narrowing stacks vertically
  assert.ok(mobItems[1].y > mobItems[0].y);
  // Per-VIEW visibility preserved
  assert.equal(mobItems.find(c => c.viewSyncId === hiddenMobCard.viewSyncId).visible, false);
  assert.equal(mobItems.find(c => c.viewSyncId === leftCard.viewSyncId).visible, true);

  const xwideItems = getViewAcorn(home, "xwide").children;
  assert.ok(xwideItems[1].x > xwideItems[0].x);

  const analysis = studio.buildResponsiveSiteAnalysis();
  assert.equal(analysis.items.length, 3);
  assert.equal(analysis.reflowRows.length, 1);
  assert.equal(validateOakProject(studio.state.project).valid, true);
});

test("Synced Components stay linked across PAGEs and support Unlink", () => {
  const studio = createStudioState();
  const navBtn = studio.addHtmlElementAcorn("button", { x: 32, y: 24, isClick: true });
  const tpl = studio.saveSelectedAsComponent();
  assert.ok(tpl.syncId);

  const about = studio.createPageAcorn("About");
  const inserted = studio.insertComponent(tpl.syncId);
  assert.ok(inserted);
  assert.equal(inserted.syncId, tpl.syncId);

  // Edit button text on About and sync across pages
  inserted.children[0].text = "Updated CTA";
  studio.syncComponentInstances(inserted);

  const homeBtn = getViewAcorn(studio.state.pages[0], "normal").children.find(c => c.id === navBtn.id);
  assert.equal(homeBtn.children[0].text, "Updated CTA");

  // Unlink detaches instance
  studio.state.selectedIds = [inserted.id];
  studio.unlinkSelectedAcorn();
  assert.equal(inserted.syncId, undefined);

  homeBtn.children[0].text = "Home Only";
  studio.syncComponentInstances(homeBtn);
  assert.equal(inserted.children[0].text, "Updated CTA");
  assert.equal(about.id, studio.state.pages[1].id);
});

test("live preview, static multi-page HTML/CSS compilation, and .zip packaging work end-to-end", () => {
  const studio = createStudioState();
  const home = studio.state.pages[0];
  const cta = studio.addHtmlElementAcorn("button", { x: 48, y: 64, isClick: true });
  const about = studio.createPageAcorn("About Us");
  studio.addHtmlElementAcorn("heading", { x: 48, y: 48, isClick: true });

  // Dual Page Linking: link Home CTA to About Us
  cta.linkTo = about.id;

  const previewHtml = buildPreviewTabHtml(studio.state.project, home.id);
  assert.ok(previewHtml.includes("oak Live Preview"));
  assert.ok(previewHtml.includes("About Us"));
  assert.equal(previewHtml.toLowerCase().includes("freehand"), false);

  const files = compileProjectToStaticFiles(studio.state.project);
  const paths = files.map(f => f.path);
  assert.deepEqual(paths, ["index.html", "about-us.html", "styles.css"]);

  const indexHtml = files.find(f => f.path === "index.html").content;
  assert.ok(indexHtml.includes('href="about-us.html"'));
  assert.ok(indexHtml.includes("<main"));

  const css = files.find(f => f.path === "styles.css").content;
  assert.ok(css.includes("@media (max-width: 640px)"));
  assert.ok(css.includes("@media (min-width: 1120px) and (max-width: 1359px)"));
  assert.ok(css.includes("@media (min-width: 1360px)"));

  const zipBytes = buildZipBytes(files);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "oak-zip-"));
  const zipPath = path.join(tmpDir, "site.zip");
  fs.writeFileSync(zipPath, zipBytes);
  try {
    const listed = execFileSync("python3", [
      "-c",
      `import zipfile, sys; z = zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(",".join(z.namelist()))`,
      zipPath
    ], { encoding: "utf8" }).trim();
    assert.equal(listed, "index.html,about-us.html,styles.css");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
