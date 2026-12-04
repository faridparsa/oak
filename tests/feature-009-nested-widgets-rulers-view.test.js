import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

import { getLeafHtmlChild, getPageAcorns, getViewAcorn, isLeafAcorn } from "../src/core/schema.js";
import { computeSmartGuides, createStudioState } from "../src/core/state.js";
import { parseOakProject, serializeOakProject } from "../src/core/oakFile.js";
import { buildPreviewTabHtml } from "../src/compiler/previewBuilder.js";
import { compileProjectToStaticFiles } from "../src/compiler/staticExporter.js";
import { showGuideContextMenu, showViewContextMenu } from "../src/ui/contextMenu.js";

test("Repetitive composite widgets use nested sub-group Containers and product contains real select Acorn", () => {
  const studio = createStudioState();
  const car = studio.addHtmlElementAcorn("carousel", { x: 40, y: 40, isClick: true });
  assert.equal(car.widgetRole, "carousel");
  assert.equal(isLeafAcorn(car), false);
  assert.ok(car.children.length >= 2);
  assert.ok(car.children.every(sg => sg.type === "group" && !isLeafAcorn(sg) && sg.children.length >= 3));

  const acc = studio.addHtmlElementAcorn("accordion", { x: 40, y: 300, isClick: true });
  assert.equal(acc.widgetRole, "accordion");
  assert.ok(acc.children.length >= 2);
  assert.ok(acc.children.every(ig => ig.type === "group" && !isLeafAcorn(ig) && ig.children.length >= 2));

  const ba = studio.addHtmlElementAcorn("beforeafter", { x: 420, y: 40, isClick: true });
  assert.equal(ba.widgetRole, "beforeafter");
  assert.equal(ba.children.length, 2);
  assert.ok(ba.children.every(g => g.type === "group" && !isLeafAcorn(g) && g.children.length >= 2));

  const prod = studio.addHtmlElementAcorn("product", { x: 420, y: 300, isClick: true });
  const selChild = prod.children.find(c => getLeafHtmlChild(c)?.type === "select");
  assert.ok(selChild, "product must contain a real select Acorn");
  studio.updateHtmlProp(selChild, "options", ["Small", "Large", "XL"]);

  const files = compileProjectToStaticFiles(studio.state.project);
  const indexHtml = files.find(f => f.path === "index.html").content;
  assert.match(indexHtml, /class="[^"]*oak-carousel/);
  assert.match(indexHtml, /<details class="oak-acc-item" name="oak-acc-/);
  assert.match(indexHtml, /class="[^"]*oak-beforeafter/);
  assert.match(indexHtml, /<select class="oak-product-variant"><option>Small<\/option><option>Large<\/option><option>XL<\/option><\/select>/);
});

test("appendCompositeItem appends new nested items across all 4 VIEWs", () => {
  const studio = createStudioState();
  const car = studio.addHtmlElementAcorn("carousel", { x: 40, y: 40, isClick: true });
  const tabs = studio.addHtmlElementAcorn("tabs", { x: 40, y: 320, isClick: true });

  assert.equal(car.children.length, 2);
  assert.equal(tabs.children.length, 2);

  studio.appendCompositeItem(car.id);
  studio.appendCompositeItem(tabs.id);

  assert.equal(car.children.length, 3);
  assert.equal(tabs.children.length, 3);

  const page = getPageAcorns(studio.state.project.root)[0];
  const mobileView = getViewAcorn(page, "mobile");
  assert.equal(mobileView.children[0].children.length, 3);
  assert.equal(mobileView.children[1].children.length, 3);
});

test("Full reconstructability: plain Container + base Acorns convert via setContainerWidgetRole; select options and button actions export", () => {
  const studio = createStudioState();
  const h = studio.addHtmlElementAcorn("heading", { x: 40, y: 40, isClick: true });
  const p = studio.addHtmlElementAcorn("text", { x: 40, y: 80, isClick: true });
  studio.updateHtmlProp(h, "text", "Custom Section Title");
  studio.updateHtmlProp(p, "text", "Custom revealable body paragraph.");
  studio.state.selectedIds = [h.id, p.id];
  const grp = studio.groupSelected();
  assert.ok(grp);

  studio.setContainerWidgetRole(grp.id, "accordion");
  assert.equal(grp.widgetRole, "accordion");

  const sel = studio.addHtmlElementAcorn("select", { x: 40, y: 200, isClick: true });
  studio.updateHtmlProp(sel, "options", ["Red", "Green", "Blue"]);

  const btn = studio.addHtmlElementAcorn("button", { x: 40, y: 260, isClick: true });
  studio.updateHtmlProp(btn, "onClickAction", "toggle-theme");

  const files = compileProjectToStaticFiles(studio.state.project);
  const indexHtml = files.find(f => f.path === "index.html").content;
  assert.match(indexHtml, /<option>Red<\/option><option>Green<\/option><option>Blue<\/option>/);
  assert.match(indexHtml, /data-oak-btn-action="toggle-theme"/);
  assert.match(indexHtml, /oak-accordion/);
});

test("5 new widgets (tabs, pricing, testimonials, countdown, alert) create Containers across VIEWs and compile cleanly", () => {
  const studio = createStudioState();
  const widgets = ["tabs", "pricing", "testimonials", "countdown", "alert"];
  widgets.forEach((w, idx) => {
    const node = studio.addHtmlElementAcorn(w, { x: 40, y: 40 + idx * 140, isClick: true });
    assert.equal(node.type, "group");
    assert.equal(node.widgetRole, w);
    assert.equal(isLeafAcorn(node), false);
    assert.ok(node.children.length >= 2);
  });

  const pvHtml = buildPreviewTabHtml(studio.state.project);
  assert.match(pvHtml, /oak-tabs/);
  assert.match(pvHtml, /oak-pricing/);
  assert.match(pvHtml, /oak-testimonials/);
  assert.match(pvHtml, /oak-countdown/);
  assert.match(pvHtml, /oak-alert/);

  // Programmatically syntax-check embedded preview script
  const match = pvHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(match);
  const tmpPv = path.join(os.tmpdir(), `oak-f009-pv-${Date.now()}.js`);
  fs.writeFileSync(tmpPv, match[1], "utf8");
  execFileSync(process.execPath, ["--check", tmpPv]);
  fs.unlinkSync(tmpPv);

  const files = compileProjectToStaticFiles(studio.state.project);
  const indexHtml = files.find(f => f.path === "index.html").content;
  const stylesCss = files.find(f => f.path === "styles.css").content;

  assert.match(indexHtml, /data-oak-tabs="true"/);
  assert.match(indexHtml, /oak-pricing-card/);
  assert.match(indexHtml, /oak-testimonial-card/);
  assert.match(indexHtml, /data-oak-countdown=/);
  assert.match(indexHtml, /role="alert"/);
  assert.match(indexHtml, /data-oak-btn-action="dismiss-parent"/);
  assert.match(stylesCss, /\.oak-tabs/);
  assert.match(stylesCss, /\.oak-pricing-card/);
  assert.match(stylesCss, /\.oak-countdown/);

  // Programmatically syntax-check static exporter runtime script (oak.js)
  const oakJs = files.find(f => f.path === "oak.js")?.content || "";
  assert.ok(oakJs.length > 0);
  assert.match(indexHtml, /<script defer src="oak\.js"><\/script>/);
  const tmpExp = path.join(os.tmpdir(), `oak-f009-exp-${Date.now()}.js`);
  fs.writeFileSync(tmpExp, oakJs, "utf8");
  execFileSync(process.execPath, ["--check", tmpExp]);
  fs.unlinkSync(tmpExp);
});

test("Cross-page per-VIEW ruler guides persist in root.guidesByView, snap via computeSmartGuides, and round-trip .oak", () => {
  const studio = createStudioState();
  const secondPage = studio.createPageAcorn("About");
  assert.ok(secondPage);

  // Add guides on NORMAL VIEW (default)
  studio.addGuide("h", 120);
  studio.addGuide("v", 240);
  assert.deepEqual(studio.getGuides("normal"), { h: [120], v: [240] });

  // Same guides visible when viewing a second PAGE in NORMAL VIEW
  studio.state.focusStack = [secondPage.id];
  assert.deepEqual(studio.getGuides(), { h: [120], v: [240] });

  // Mobile VIEW maintains independent guides
  studio.state.currentViewport = "mobile";
  assert.deepEqual(studio.getGuides(), { h: [], v: [] });
  studio.addGuide("v", 160);
  assert.deepEqual(studio.getGuides("mobile"), { h: [], v: [160] });
  assert.deepEqual(studio.getGuides("normal"), { h: [120], v: [240] });

  // Update & snap to persisted guides
  studio.state.currentViewport = "normal";
  studio.updateGuide("v", 0, 250);
  const snapRes = computeSmartGuides("ac_test", { x: 246, y: 117, width: 100, height: 40 }, [], 960, 540, true, studio.getGuides("normal"));
  assert.equal(snapRes.x, 250);
  assert.equal(snapRes.y, 120);
  assert.ok(snapRes.verticalGuides.includes(250));
  assert.ok(snapRes.horizontalGuides.includes(120));

  // Round-trip via .oak file preserves guidesByView
  const raw = serializeOakProject(studio.state.project);
  const reloaded = parseOakProject(raw);
  assert.deepEqual(reloaded.root.guidesByView.normal, { h: [120], v: [250] });
  assert.deepEqual(reloaded.root.guidesByView.mobile, { h: [], v: [160] });

  // Clear all guides only clears the active VIEW
  studio.clearAllGuides("normal");
  assert.deepEqual(studio.getGuides("normal"), { h: [], v: [] });
  assert.deepEqual(studio.getGuides("mobile"), { h: [], v: [160] });
});

test("Studio shell includes 5 new widget buttons, exports VIEW & Guide menus, and keeps deferred tools excluded", () => {
  const html = fs.readFileSync(new URL("../src/index.html", import.meta.url), "utf8");
  ["tabs", "pricing", "testimonials", "countdown", "alert"].forEach(w => {
    assert.ok(html.includes(`data-add-el="${w}"`), `Missing widget tool button: ${w}`);
  });
  ["eyedropper", "crop", "freehand", "Quiet Suggestions"].forEach(bad => {
    assert.equal(html.toLowerCase().includes(bad.toLowerCase()), false, `Forbidden tool string found: ${bad}`);
  });
  assert.equal(typeof showViewContextMenu, "function");
  assert.equal(typeof showGuideContextMenu, "function");
});
