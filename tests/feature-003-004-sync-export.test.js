import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { VP_ORDER } from "../src/core/constants.js";
import { getLeafHtmlChild, getScopeAcorn, getViewAcorn, isLeafAcorn, validateOakProject } from "../src/core/schema.js";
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
  assert.deepEqual(paths, ["index.html", "about-us.html", "styles.css", "oak.js", "sitemap.xml", "robots.txt"]);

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
    assert.equal(listed, "index.html,about-us.html,styles.css,oak.js,sitemap.xml,robots.txt");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Container Acorn children resize and reflow recursively across MOBILE and EXTRA WIDE during VIEW sync", () => {
  const studio = createStudioState();
  const home = studio.state.pages[0];

  // Build two side-by-side Leaf Acorns plus a nested sub-container inside an 800px Container in NORMAL VIEW
  const leftLeaf = studio.addHtmlElementAcorn("heading", { x: 80, y: 100, width: 320, height: 48, isClick: false });
  const rightLeaf = studio.addHtmlElementAcorn("button", { x: 440, y: 100, width: 320, height: 48, isClick: false });
  const innerLeafA = studio.addHtmlElementAcorn("text", { x: 80, y: 180, width: 280, height: 40, isClick: false });
  const innerLeafB = studio.addHtmlElementAcorn("text", { x: 400, y: 180, width: 280, height: 40, isClick: false });

  studio.state.selectedIds = [innerLeafA.id, innerLeafB.id];
  const nestedContainer = studio.groupSelected();
  assert.ok(nestedContainer);

  // Also add an outer-level leaf so outer container is 800px wide (x=80..880)
  const wideLeaf = studio.addHtmlElementAcorn("shape", { x: 80, y: 240, width: 800, height: 40, isClick: false });
  studio.state.selectedIds = [leftLeaf.id, rightLeaf.id, nestedContainer.id, wideLeaf.id];
  const outerContainer = studio.groupSelected();
  assert.ok(outerContainer);
  assert.equal(outerContainer.width, 800);

  // Verify syncAddAcornToOtherViews via duplicateSelected() also reflows container children
  studio.state.selectedIds = [outerContainer.id];
  const dup = studio.duplicateSelected();
  assert.ok(dup);
  const dupMobile = getViewAcorn(home, "mobile").children.find(c => c.viewSyncId === dup.viewSyncId);
  assert.ok(dupMobile.width <= 358);
  for (const ch of dupMobile.children) {
    assert.ok(ch.x + ch.width <= dupMobile.width, `dupMobile child ${ch.name} exceeds container width`);
  }

  // Remove duplicate and run full Sync from NORMAL VIEW
  studio.state.selectedIds = [dup.id];
  studio.deleteSelected();
  studio.syncAllPagesFromView("normal");

  // 1. Check MOBILE (narrowing from 800px -> <= 358px)
  const mobContainer = getViewAcorn(home, "mobile").children.find(c => c.viewSyncId === outerContainer.viewSyncId);
  assert.ok(mobContainer);
  assert.ok(mobContainer.width <= 358);

  const mobSorted = [...mobContainer.children].sort((a, b) => a.y - b.y);
  for (let i = 0; i < mobSorted.length; i++) {
    const ch = mobSorted[i];
    assert.equal(ch.x, 12);
    assert.ok(ch.width <= mobContainer.width - 24, `Mobile child width ${ch.width} exceeds container inner width`);
    assert.ok(ch.x + ch.width <= mobContainer.width);
    if (i > 0) {
      assert.ok(ch.y >= mobSorted[i - 1].y + mobSorted[i - 1].height, "Mobile children must stack vertically without overlap");
    }
    if (isLeafAcorn(ch)) {
      const htmlChild = getLeafHtmlChild(ch);
      assert.equal(htmlChild.x, 0);
      assert.equal(htmlChild.y, 0);
      assert.equal(htmlChild.width, ch.width);
      assert.equal(htmlChild.height, ch.height);
    } else {
      // Nested Container Acorn also recursively reflowed and 1:1 Leaf synced
      for (const grand of ch.children) {
        assert.equal(grand.x, 12);
        assert.ok(grand.width <= ch.width - 24);
        assert.equal(getLeafHtmlChild(grand).width, grand.width);
      }
      assert.ok(ch.height >= Math.max(...ch.children.map(g => g.y + g.height)) + 12);
    }
  }
  assert.ok(mobContainer.height >= Math.max(...mobSorted.map(c => c.y + c.height)) + 12);

  // 2. Check EXTRA WIDE (widening from 800px -> 1200px, factor 1.5)
  const xwContainer = getViewAcorn(home, "xwide").children.find(c => c.viewSyncId === outerContainer.viewSyncId);
  assert.ok(xwContainer);
  assert.equal(xwContainer.width, 1200);
  const xwLeft = xwContainer.children.find(c => c.viewSyncId === leftLeaf.viewSyncId);
  const xwRight = xwContainer.children.find(c => c.viewSyncId === rightLeaf.viewSyncId);
  assert.equal(xwLeft.width, 480);
  assert.equal(xwRight.x, 540); // 360 * 1.5
  assert.equal(xwRight.width, 480);
  assert.equal(getLeafHtmlChild(xwLeft).width, 480);

  for (const ch of xwContainer.children) {
    assert.ok(ch.x + ch.width <= xwContainer.width, `Extra Wide child ${ch.name} exceeds container width`);
    if (!isLeafAcorn(ch)) {
      for (const grand of ch.children) {
        assert.ok(grand.x + grand.width <= ch.width, `Extra Wide nested child ${grand.name} exceeds nested container width`);
        assert.equal(getLeafHtmlChild(grand).width, grand.width);
      }
    }
  }

  assert.equal(validateOakProject(studio.state.project).valid, true);
});

test("non-layout properties sync across all 4 VIEWs while size, position, rotation, and visibility stay independent", () => {
  const studio = createStudioState();
  const home = studio.state.pages[0];
  const btnAcorn = studio.addHtmlElementAcorn("button", { x: 100, y: 80, width: 180, height: 48, isClick: false });
  const about = studio.createPageAcorn("About");
  studio.state.focusStack = [home.id];

  // Give mobile view a custom layout/visibility so we verify it is NOT overwritten
  const mobBtn = getViewAcorn(home, "mobile").children.find(c => c.viewSyncId === btnAcorn.viewSyncId);
  mobBtn.x = 24;
  mobBtn.y = 220;
  mobBtn.width = 340;
  mobBtn.height = 56;
  mobBtn.rotation = 5;
  mobBtn.visible = false;

  // Edit non-layout properties in Normal VIEW
  studio.renameAcorn(btnAcorn.id, "Primary CTA");
  studio.updateAcornProp(btnAcorn, "opacity", 0.85);
  studio.updateAcornProp(btnAcorn, "linkTo", about.id);
  studio.updateHtmlProp(btnAcorn, "text", "Explore Now");
  studio.updateHtmlProp(btnAcorn, "color", "#f8fafc");
  studio.updateHtmlProp(btnAcorn, "fill", "#10b981");
  studio.updateHtmlProp(btnAcorn, "fontSize", 18);

  for (const vk of VP_ORDER) {
    const match = getViewAcorn(home, vk).children.find(c => c.viewSyncId === btnAcorn.viewSyncId);
    assert.ok(match);
    assert.equal(match.name, "Primary CTA");
    assert.equal(match.opacity, 0.85);
    assert.equal(match.linkTo, about.id);
    const child = getLeafHtmlChild(match);
    assert.equal(child.text, "Explore Now");
    assert.equal(child.color, "#f8fafc");
    assert.equal(child.fill, "#10b981");
    assert.equal(child.fontSize, 18);
  }

  // Mobile layout & visibility remained independent
  assert.equal(mobBtn.x, 24);
  assert.equal(mobBtn.y, 220);
  assert.equal(mobBtn.width, 340);
  assert.equal(mobBtn.height, 56);
  assert.equal(mobBtn.rotation, 5);
  assert.equal(mobBtn.visible, false);
});

test("FOCUS mode resolves matching Container Acorn across all 4 VIEWs via viewSyncId", () => {
  const studio = createStudioState();
  const home = studio.state.pages[0];
  const container = studio.addBlankContainerAcorn(80, 64, 480, 240);
  assert.ok(container.viewSyncId);

  // Enter FOCUS mode using viewSyncId (matching focusSelectedAcorn behavior)
  studio.state.focusStack.push(container.viewSyncId);

  // Add a child inside the focused Container Acorn in Normal VIEW
  const child = studio.addHtmlElementAcorn("heading", { x: 16, y: 16, width: 200, height: 40, isClick: false });
  assert.ok(child);

  for (const vk of VP_ORDER) {
    studio.state.currentViewport = vk;
    const scope = studio.getCurrentScopeAcorn();
    const directScope = getScopeAcorn(studio.state.root, studio.state.focusStack, vk);
    assert.ok(scope, `Expected scope Acorn in ${vk} VIEW`);
    assert.equal(scope.id, directScope.id);
    assert.equal(scope.viewSyncId, container.viewSyncId);
    assert.equal(scope.children.length, 1);
    const expectedViewContainer = getViewAcorn(home, vk).children.find(c => c.viewSyncId === container.viewSyncId);
    assert.equal(scope.width, expectedViewContainer.width);
    assert.equal(scope.height, expectedViewContainer.height);
  }
});
