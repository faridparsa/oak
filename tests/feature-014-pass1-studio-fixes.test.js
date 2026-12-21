import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { SEMANTIC_TAGS } from "../src/core/constants.js";
import {
  getLeafHtmlChild,
  getPageAcorns,
  getScopeAcorn,
  getViewAcorn
} from "../src/core/schema.js";
import { createStudioState } from "../src/core/state.js";
import { focusSelectedAcorn } from "../src/ui/canvasStage.js";
import { normalizeCssImageUrl } from "../src/ui/renderElement.js";
import { compileProjectToStaticFiles } from "../src/compiler/staticExporter.js";

test("Pass 1.1: focusSelectedAcorn pushes intermediate ancestors for grandchild containers (Tabs Panel -> Tab 1)", () => {
  const studio = createStudioState();
  const home = getPageAcorns(studio.state.project.root)[0];
  const tabsPanel = studio.addHtmlElementAcorn("tabs", { x: 40, y: 80, isClick: true });
  assert.ok(tabsPanel);
  const tab1 = tabsPanel.children.find(c => c.type === "group");
  assert.ok(tab1, "expected nested Tab 1 sub-group");

  studio.state.selectedIds = [tab1.id];

  const prevDoc = globalThis.document;
  globalThis.document = { getElementById: () => null };
  let rendered = false;
  try {
    const ok = focusSelectedAcorn(studio, () => { rendered = true; });
    assert.equal(ok, true);
  } finally {
    globalThis.document = prevDoc;
  }

  assert.equal(rendered, true);
  assert.equal(studio.state.focusStack.length, 3);
  assert.equal(studio.state.focusStack[0], home.id);
  assert.equal(studio.state.focusStack[1], tabsPanel.viewSyncId || tabsPanel.id);
  assert.equal(studio.state.focusStack[2], tab1.viewSyncId || tab1.id);

  const scope = getScopeAcorn(studio.state.project.root, studio.state.focusStack, studio.state.currentViewport);
  assert.equal(scope?.id, tab1.id);
  assert.ok(studio.getLayers().length >= 2, "focused Tab 1 layers should remain intact");
});

test("Pass 1.2: bound nav containers reconcile child Acorns across PAGEs and VIEWs when navigation or pages change", () => {
  const studio = createStudioState();
  studio.state.navigation.menus[0].autoSyncPages = true;
  const navContainer = studio.addHtmlElementAcorn("nav", { x: 0, y: 0, width: 1200, height: 64, isClick: true });
  assert.ok(navContainer);
  studio.updateAcornProp(navContainer, "isGlobal", true);
  studio.syncGlobalAcornAcrossPages(navContainer);

  // Add a second page -> autoSyncPages should reconcile nav-link children across all VIEWs and PAGEs
  const catalogPage = studio.createPageAcorn("Catalog", "blank");
  assert.ok(catalogPage);

  const homePage = getPageAcorns(studio.state.project.root)[0];
  for (const vp of ["mobile", "normal", "wide", "xwide"]) {
    const viewNav = getViewAcorn(homePage, vp).children.find(c => c.widgetRole === "nav");
    const linkTexts = viewNav.children.filter(c => c.widgetPart === "nav-link").map(c => getLeafHtmlChild(c)?.text);
    assert.deepEqual(linkTexts, ["Home", "Catalog"], `expected reconciled links on home ${vp}`);
  }

  // Update menu properties (brandLabel, cta, includeThemeToggle) and notify("navigation")
  const menu = studio.state.navigation.menus.find(m => m.id === (navContainer.menuId || "nav_main"));
  menu.brandLabel = "Kestrel";
  menu.includeThemeToggle = true;
  menu.cta = { label: "Shop Coffee", linkTo: catalogPage.id, href: "" };
  studio.notify("navigation");

  const homeNormalNav = getViewAcorn(homePage, "normal").children.find(c => c.widgetRole === "nav");
  assert.equal(getLeafHtmlChild(homeNormalNav.children.find(c => c.widgetPart === "nav-brand"))?.text, "Kestrel");
  assert.ok(homeNormalNav.children.some(c => c.widgetPart === "nav-theme"), "expected Nav Theme Toggle child");
  const ctaAcorn = homeNormalNav.children.find(c => c.widgetPart === "nav-cta");
  assert.equal(getLeafHtmlChild(ctaAcorn)?.text, "Shop Coffee");

  // Rename and delete Catalog page
  studio.renamePageAcorn(catalogPage.id, "Beans");
  const afterRenameLinks = homeNormalNav.children.filter(c => c.widgetPart === "nav-link").map(c => getLeafHtmlChild(c)?.text);
  assert.deepEqual(afterRenameLinks, ["Home", "Beans"]);

  studio.deletePageAcorn(catalogPage.id);
  const afterDeleteLinks = homeNormalNav.children.filter(c => c.widgetPart === "nav-link").map(c => getLeafHtmlChild(c)?.text);
  assert.deepEqual(afterDeleteLinks, ["Home"]);
});

test("Pass 1.3: addHtmlElementAcorn reflows children immediately inside focused flex-col Container", () => {
  const studio = createStudioState();
  const box = studio.addBlankContainerAcorn(40, 40, 360, 300);
  studio.updateContainerLayout(box, { mode: "flex-col", padding: 16, gap: 12, alignItems: "stretch", justifyContent: "flex-start" });
  studio.state.focusStack.push(box.viewSyncId || box.id);

  const first = studio.addHtmlElementAcorn("heading", { isClick: true });
  const second = studio.addHtmlElementAcorn("text", { isClick: true });
  assert.equal(first.x, 16);
  assert.equal(first.y, 16);
  assert.equal(second.x, 16);
  assert.equal(second.y, 16 + first.height + 12, "second child should reflow below first instead of hardcoded y=240");

  // Sibling VIEW container also gets reflowed children
  const home = getPageAcorns(studio.state.project.root)[0];
  const wideBox = getViewAcorn(home, "wide").children.find(c => c.viewSyncId === box.viewSyncId);
  assert.equal(wideBox.children.length, 2);
  assert.equal(wideBox.children[1].y, 16 + wideBox.children[0].height + 12);
});

test("Pass 1.4: SEMANTIC_TAGS includes form and compiler emits semantic <form> container tag", () => {
  assert.ok(SEMANTIC_TAGS.includes("form"));
  const studio = createStudioState();
  const formBox = studio.addBlankContainerAcorn(32, 32, 420, 260);
  studio.updateAcornProp(formBox, "semanticTag", "form");
  studio.addAcornInsideContainer(formBox.id, "email", { width: 320, height: 40 });
  const files = compileProjectToStaticFiles(studio.state.project);
  const html = files.find(f => f.path === "index.html")?.content || "";
  assert.match(html, /<form\b[^>]*class="[^"]*oak-form/);
});

test("Pass 1.5: global footer y clamps to target VIEW height, SVG data URI normalizes, and + Group disabled logic is wired", () => {
  const studio = createStudioState();
  const home = getPageAcorns(studio.state.project.root)[0];
  const homeNormal = getViewAcorn(home, "normal");
  homeNormal.height = 1400;

  const footer = studio.addBlankContainerAcorn(0, 1280, 1200, 120);
  studio.updateAcornProp(footer, "name", "Site Footer");
  studio.updateAcornProp(footer, "semanticTag", "footer");
  studio.updateAcornProp(footer, "isGlobal", true);

  const shortPage = studio.createPageAcorn("Short Page", "blank");
  const shortNormal = getViewAcorn(shortPage, "normal");
  shortNormal.height = 900;

  studio.state.focusStack = [home.id];
  studio.syncGlobalAcornAcrossPages(footer);

  const syncedFooter = shortNormal.children.find(c => c.globalId === footer.globalId);
  assert.ok(syncedFooter, "expected synced footer on second page");
  assert.equal(syncedFooter.y, 780, "expected bottom-anchored y=780 (900 - 120) on shorter 900px VIEW");

  const normalized = normalizeCssImageUrl(`data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg"><circle fill="#2563eb"/></svg>`);
  assert.ok(normalized.startsWith("data:image/svg+xml;charset=utf-8,%3Csvg"));

  const mainSrc = fs.readFileSync(path.resolve("src/main.js"), "utf8");
  assert.match(mainSrc, /btn-panel-group[\s\S]*groupBtn\.disabled = !canGroup/);
});
