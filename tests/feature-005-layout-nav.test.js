import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { VP_ORDER } from "../src/core/constants.js";
import { getLeafHtmlChild, getViewAcorn, setAcornBox } from "../src/core/schema.js";
import { createStudioState } from "../src/core/state.js";
import { compileProjectToStaticFiles } from "../src/compiler/staticExporter.js";
import { buildPreviewTabHtml } from "../src/compiler/previewBuilder.js";

test("manual resizing of a Container Acorn reflows nested children in freeform, flex-row, and grid modes", () => {
  const studio = createStudioState();
  const a = studio.addHtmlElementAcorn("shape", { x: 40, y: 40, width: 160, height: 64, isClick: false });
  const b = studio.addHtmlElementAcorn("button", { x: 240, y: 40, width: 160, height: 64, isClick: false });
  const c = studio.addHtmlElementAcorn("text", { x: 40, y: 140, width: 160, height: 48, isClick: false });

  studio.state.selectedIds = [a.id, b.id, c.id];
  const container = studio.groupSelected();
  assert.ok(container);
  assert.equal(container.layout.mode, "freeform");

  // 1. Freeform resize: scaling container down narrows children proportionally & updates 1:1 Leaf HTML child
  const oldW = container.width;
  setAcornBox(container, { width: Math.round(oldW / 2) });
  for (const ch of container.children) {
    assert.ok(ch.x + ch.width <= container.width);
    assert.equal(getLeafHtmlChild(ch).width, ch.width);
    assert.equal(getLeafHtmlChild(ch).height, ch.height);
  }

  // 2. Flex Row resize: children wrap/reflow cleanly inside container padding & gap
  studio.updateContainerLayout(container, { mode: "flex-row", padding: 12, gap: 12, alignItems: "stretch" });
  studio.updateChildSizing(a, { widthMode: "fill" });
  studio.updateAcornProp(container, "width", 520);
  studio.updateAcornProp(container, "height", 260);
  assert.equal(a.x, 12);
  assert.ok(b.x >= a.x + a.width);
  assert.equal(getLeafHtmlChild(a).width, a.width);

  // 3. CSS Grid resize: 2 columns compute exact equal cell widths on container resize
  studio.updateChildSizing(a, { widthMode: "fixed" });
  studio.updateContainerLayout(container, { mode: "grid", gridCols: 2, padding: 16, gap: 16 });
  setAcornBox(container, { width: 448, height: 240 });
  // innerW = 448 - 32 = 416; cellW = (416 - 16) / 2 = 200
  assert.equal(a.x, 16);
  assert.equal(a.width, 200);
  assert.equal(b.x, 16 + 200 + 16);
  assert.equal(b.width, 200);
  assert.equal(c.x, 16);
  assert.ok(c.y > a.y);
  assert.equal(getLeafHtmlChild(b).width, 200);
});

test("right-panel property updates sync non-layout CSS & HTML attributes across all 4 VIEWs", () => {
  const studio = createStudioState();
  const home = studio.state.pages[0];
  const imgAcorn = studio.addHtmlElementAcorn("image", { x: 48, y: 48, width: 240, height: 160, isClick: false });
  const inputAcorn = studio.addHtmlElementAcorn("email", { x: 48, y: 240, width: 240, height: 36, isClick: false });

  // Custom mobile geometry should stay independent
  const mobImg = getViewAcorn(home, "mobile").children.find(c => c.viewSyncId === imgAcorn.viewSyncId);
  mobImg.x = 12;
  mobImg.width = 350;
  mobImg.visible = false;

  studio.updateAcornProp(imgAcorn, "unitMode", "cqi");
  studio.updateAcornProp(imgAcorn, "overflow", "hidden");
  studio.updateHtmlProp(imgAcorn, "alt", "Studio Hero");
  studio.updateHtmlProp(imgAcorn, "objectFit", "contain");
  studio.updateHtmlProp(imgAcorn, "borderWidth", 2);
  studio.updateHtmlProp(imgAcorn, "borderColor", "#3b82f6");
  studio.updateHtmlProp(imgAcorn, "boxShadow", "md");

  studio.updateHtmlProp(inputAcorn, "fontFamily", "Inter, sans-serif");
  studio.updateHtmlProp(inputAcorn, "textAlign", "center");
  studio.updateHtmlProp(inputAcorn, "lineHeight", 1.5);
  studio.updateHtmlProp(inputAcorn, "letterSpacing", 0.6);
  studio.updateHtmlProp(inputAcorn, "required", true);
  studio.updateHtmlProp(inputAcorn, "disabled", true);

  for (const vk of VP_ORDER) {
    const viewImg = getViewAcorn(home, vk).children.find(c => c.viewSyncId === imgAcorn.viewSyncId);
    assert.equal(viewImg.unitMode, "cqi");
    assert.equal(viewImg.overflow, "hidden");
    const imgEl = getLeafHtmlChild(viewImg);
    assert.equal(imgEl.alt, "Studio Hero");
    assert.equal(imgEl.objectFit, "contain");
    assert.equal(imgEl.borderWidth, 2);
    assert.equal(imgEl.borderColor, "#3b82f6");
    assert.equal(imgEl.boxShadow, "md");

    const viewInput = getViewAcorn(home, vk).children.find(c => c.viewSyncId === inputAcorn.viewSyncId);
    const inpEl = getLeafHtmlChild(viewInput);
    assert.equal(inpEl.fontFamily, "Inter, sans-serif");
    assert.equal(inpEl.textAlign, "center");
    assert.equal(inpEl.lineHeight, 1.5);
    assert.equal(inpEl.letterSpacing, 0.6);
    assert.equal(inpEl.required, true);
    assert.equal(inpEl.disabled, true);
  }

  assert.equal(mobImg.x, 12);
  assert.equal(mobImg.width, 350);
  assert.equal(mobImg.visible, false);
});

test("staticExporter emits modern CSS (flex, grid, container-type, rem, clamp, cqi, dvh) and semantic <nav>", () => {
  const studio = createStudioState();
  const about = studio.createPageAcorn("About");
  const home = studio.state.pages[0];
  studio.state.focusStack = [home.id];

  // Configure single-source-of-truth navigation with 1-level dropdown and mobile dots
  const menu = studio.state.navigation.menus[0];
  menu.brandLabel = "Oak Studio";
  menu.sticky = true;
  menu.mobileMode = "dots";
  menu.items.push({
    id: "nav_about",
    label: "Company",
    linkTo: about.id,
    href: "",
    children: [{ id: "nav_sub_1", label: "Team", linkTo: about.id, href: "" }]
  });
  studio.addNavPreset("top-bar");

  // Add Flex container and Grid container with modern unit modes
  const card1 = studio.addHtmlElementAcorn("heading", { x: 40, y: 96, width: 280, height: 48, isClick: false });
  studio.updateAcornProp(card1, "unitMode", "clamp");
  const card2 = studio.addHtmlElementAcorn("shape", { x: 360, y: 96, width: 280, height: 120, isClick: false });
  studio.updateAcornProp(card2, "unitMode", "cqi");
  studio.state.selectedIds = [card1.id, card2.id];
  const gridContainer = studio.groupSelected();
  studio.updateContainerLayout(gridContainer, { mode: "grid", gridCols: 2, padding: 16, gap: 16 });
  studio.updateAcornProp(gridContainer, "unitMode", "dvh");

  const files = compileProjectToStaticFiles(studio.state.project);
  const indexHtml = files.find(f => f.path === "index.html").content;
  const css = files.find(f => f.path === "styles.css").content;

  // Modern CSS assertions
  assert.ok(css.includes("container-type: inline-size;"));
  assert.ok(css.includes("display: grid;"));
  assert.ok(css.includes("grid-template-columns: repeat(2, minmax(0, 1fr));"));
  assert.ok(css.includes("rem;"));
  assert.ok(css.includes("clamp("));
  assert.ok(css.includes("cqi;"));
  assert.ok(css.includes("dvh;"));
  assert.ok(css.includes("anchor-name:"));
  assert.ok(css.includes("position-anchor:"));

  // Semantic <nav> with dropdown & mobile toggle
  assert.ok(indexHtml.includes("<nav class="));
  assert.ok(indexHtml.includes("oak-nav--sticky"));
  assert.ok(indexHtml.includes("oak-nav--mobile-dots"));
  assert.ok(indexHtml.includes("Oak Studio"));
  assert.ok(indexHtml.includes('href="about.html"'));
  assert.ok(indexHtml.includes("oak-nav-toggle"));

  // Live preview includes compiled container-type CSS in srcdoc payload
  const previewHtml = buildPreviewTabHtml(studio.state.project, home.id);
  assert.ok(previewHtml.includes("Oak Studio"));
  assert.ok(previewHtml.includes("container-type: inline-size;"));
});

test("studio HTML includes tabbed Right Panel (Properties | Navigation) and Navigation dock flyout", () => {
  const html = fs.readFileSync(path.resolve("src/index.html"), "utf8");
  assert.ok(html.includes('data-right-tab="properties">Properties</button>'));
  assert.ok(html.includes('data-right-tab="navigation">Navigation</button>'));
  assert.ok(html.includes('id="pane-navigation"'));
  assert.ok(html.includes('id="fly-nav"'));
  assert.ok(html.includes('data-add-nav="top-bar"'));
  assert.ok(html.includes('data-add-nav="sidebar"'));
  assert.ok(html.includes('data-add-nav="footer"'));
});
