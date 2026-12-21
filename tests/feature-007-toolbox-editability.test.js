import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

import {
  buildTableData,
  EDITABLE_TEXT_TYPES,
  getButtonVariantOverrides
} from "../src/core/constants.js";
import { getLeafHtmlChild, getPageAcorns, getViewAcorn, isLeafAcorn } from "../src/core/schema.js";
import { createStudioState } from "../src/core/state.js";
import { buildPreviewTabHtml } from "../src/compiler/previewBuilder.js";
import { compileProjectToStaticFiles } from "../src/compiler/staticExporter.js";
import {
  generateColorHarmonies,
  hexToRgb,
  mixHexColors,
  rgbToHex
} from "../src/ui/colorPalette.js";

test("Left dock HTML cleanup & ordering places Nav and Widgets above Text and includes Buttons, Table, and Color flyouts", () => {
  const html = fs.readFileSync(path.resolve("src/index.html"), "utf8");
  const navIdx = html.indexOf('id="fly-nav"');
  const widIdx = html.indexOf('id="fly-widgets"');
  const txtIdx = html.indexOf('id="fly-text"');
  assert.ok(navIdx > 0 && widIdx > navIdx && txtIdx > widIdx, "Nav and Widgets must appear above Text");

  // Standalone Link tool button deleted from top-level dock (link only inside fly-text)
  assert.equal(/<button class="tool-btn" data-add-el="navlink"/.test(html), false);

  // Buttons flyout contains variants + moved themetoggle; widgets no longer has themetoggle
  const buttonsMatch = html.match(/id="fly-buttons"[\s\S]*?<\/div>\s*<\/div>/);
  assert.ok(buttonsMatch && buttonsMatch[0].includes('data-btn-variant="submit"'));
  assert.ok(buttonsMatch[0].includes('data-add-el="themetoggle"'));
  const widgetsMatch = html.match(/id="fly-widgets"[\s\S]*?<\/div>\s*<\/div>/);
  assert.equal(widgetsMatch[0].includes('data-add-el="themetoggle"'), false);

  assert.match(html, /id="fly-table"/);
  assert.match(html, /id="tbl-grid-cells"/);
  assert.match(html, /id="tbl-picker-theme"/);
  assert.match(html, /id="fly-colors"/);

  for (const forbidden of ["freehand", "eyedropper", "crop", "Quiet Suggestions", "q-list", "analyzeCanvas"]) {
    assert.equal(html.toLowerCase().includes(forbidden.toLowerCase()), false, `Unexpected reference: ${forbidden}`);
  }
});

test("Color mixing math helpers blend RGB ratios and generate 5-step harmonies cleanly", () => {
  assert.deepEqual(hexToRgb("#2563eb"), { r: 37, g: 99, b: 235 });
  assert.equal(rgbToHex(37, 99, 235), "#2563eb");
  assert.equal(mixHexColors("#000000", "#ffffff", 0), "#000000");
  assert.equal(mixHexColors("#000000", "#ffffff", 100), "#ffffff");
  assert.equal(mixHexColors("#ff0000", "#0000ff", 50), "#800080");

  const harm = generateColorHarmonies("#2563eb");
  assert.equal(harm.tints.length, 5);
  assert.equal(harm.tints[2], "#2563eb");
  assert.match(harm.complement, /^#[0-9a-f]{6}$/);
});

test("Button variants and themetoggle render and export with expected semantic HTML & CSS", () => {
  const studio = createStudioState();
  const variants = ["solid", "outline", "ghost", "pill", "icon", "submit"];
  variants.forEach((v, idx) => {
    studio.addHtmlElementAcorn("button", {
      x: 40,
      y: 40 + idx * 56,
      isClick: true,
      overrides: getButtonVariantOverrides(v, "#2563eb")
    });
  });
  studio.addHtmlElementAcorn("themetoggle", { x: 240, y: 40, isClick: true });

  const files = compileProjectToStaticFiles(studio.state.project);
  const indexHtml = files.find(f => f.path === "index.html").content;
  const css = files.find(f => f.path === "styles.css").content;

  for (const v of variants) {
    assert.match(indexHtml, new RegExp(`oak-btn--${v}`));
  }
  assert.match(indexHtml, /type="submit"/);
  assert.match(indexHtml, /oak-btn-icon/);
  assert.match(indexHtml, /oak-theme-toggle/);
  assert.match(css, /border-radius:\s*62\.4375rem|border-radius:\s*999/);
  assert.match(css, /border:\s*2px solid #2563eb/);
  assert.match(css, /background:\s*transparent/);

  const pvHtml = buildPreviewTabHtml(studio.state.project);
  assert.match(pvHtml, /Dark Mode/);
});

test("Table grid dimension builder and tableTheme presets render in preview and static export", () => {
  const tblData = buildTableData(3, 4);
  assert.equal(tblData.columns.length, 4);
  assert.equal(tblData.rows.length, 2);

  const studio = createStudioState();
  const tableAcorn = studio.addHtmlElementAcorn("table", {
    x: 48,
    y: 80,
    width: tblData.width,
    height: tblData.height,
    isClick: false,
    overrides: { columns: tblData.columns, rows: tblData.rows, tableTheme: "accent" }
  });

  // Changing theme propagates across VIEWs
  studio.updateHtmlProp(tableAcorn, "tableTheme", "dark");
  const mobileView = getViewAcorn(getPageAcorns(studio.state.project.root)[0], "mobile");
  assert.equal(getLeafHtmlChild(mobileView.children[0]).tableTheme, "dark");

  const pvHtml = buildPreviewTabHtml(studio.state.project);
  assert.match(pvHtml, /oak-table--dark/);

  const files = compileProjectToStaticFiles(studio.state.project);
  const indexHtml = files.find(f => f.path === "index.html").content;
  const css = files.find(f => f.path === "styles.css").content;
  assert.match(indexHtml, /oak-table oak-table--dark/);
  assert.match(css, /\.oak-table--dark/);
  assert.match(css, /\.oak-table--striped/);
  assert.match(css, /\.oak-table--accent/);
  assert.match(css, /\.oak-table--bordered/);
});

test("convertAcornToEditableContainer turns nav (with themetoggle) and composite widgets into real Containers across VIEWs", () => {
  const studio = createStudioState();
  studio.state.navigation.menus[0].includeThemeToggle = true;
  studio.state.navigation.menus[0].cta = { label: "Contact", linkTo: "", href: "#contact" };

  const navAcorn = studio.addNavPreset("top-bar");
  const convertedNav = studio.convertAcornToEditableContainer(navAcorn.id);
  assert.ok(convertedNav);
  assert.equal(convertedNav.type, "group");
  assert.equal(isLeafAcorn(convertedNav), false);
  assert.equal(convertedNav.layout.mode, "flex-row");

  const childTypes = convertedNav.children.map(ch => getLeafHtmlChild(ch)?.type);
  assert.ok(childTypes.includes("heading"));
  assert.ok(childTypes.includes("navlink"));
  assert.ok(childTypes.includes("button"));
  assert.ok(childTypes.includes("themetoggle"));

  // Other VIEWs also receive converted children
  const mobileNav = getViewAcorn(getPageAcorns(studio.state.project.root)[0], "mobile").children[0];
  assert.equal(isLeafAcorn(mobileNav), false);
  assert.equal(mobileNav.children.length, convertedNav.children.length);

  // Accordion conversion (FEATURE-009 uses nested Item Container sub-groups)
  const accAcorn = studio.addHtmlElementAcorn("accordion", { x: 48, y: 120, isClick: true });
  const convertedAcc = studio.convertAcornToEditableContainer(accAcorn.id);
  assert.ok(convertedAcc);
  assert.equal(convertedAcc.layout.mode, "flex-col");
  assert.ok(convertedAcc.children.length >= 2);
  assert.ok(convertedAcc.children.every(item => item.type === "group" && item.children.length >= 2));

  // Check editable inline support list includes composite types
  assert.equal(EDITABLE_TEXT_TYPES.has("accordion"), true);
  assert.equal(EDITABLE_TEXT_TYPES.has("product"), true);
  assert.equal(EDITABLE_TEXT_TYPES.has("button"), true);
  assert.equal(EDITABLE_TEXT_TYPES.has("themetoggle"), true);
});

test("menu.includeThemeToggle renders working Dark Mode toggle in structured nav preview and static export", () => {
  const studio = createStudioState();
  studio.state.navigation.menus[0].includeThemeToggle = true;
  studio.addNavPreset("top-bar");

  const pvHtml = buildPreviewTabHtml(studio.state.project);
  assert.match(pvHtml, /oak-theme-toggle/);

  // Programmatically verify generated preview <script> syntax
  const match = pvHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(match && match[1]);
  const tmpScript = path.join(os.tmpdir(), `oak-preview-f7-${process.pid}.js`);
  fs.writeFileSync(tmpScript, match[1], "utf8");
  try {
    execFileSync(process.execPath, ["--check", tmpScript], { stdio: "pipe" });
  } finally {
    fs.unlinkSync(tmpScript);
  }

  const files = compileProjectToStaticFiles(studio.state.project);
  const indexHtml = files.find(f => f.path === "index.html").content;
  const oakJs = files.find(f => f.path === "oak.js").content;
  assert.match(indexHtml, /class="oak-nav-theme oak-theme-toggle"/);
  assert.match(oakJs, /oak-dark/);
});
