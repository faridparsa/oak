import test from "node:test";
import assert from "node:assert/strict";

import { getPageAcorns, getViewAcorn } from "../src/core/schema.js";
import { createStudioState } from "../src/core/state.js";
import {
  isBehavioralOverflowScope,
  renderCanvasStage,
  renderContainerInnerChildren
} from "../src/ui/canvasStage.js";
import { renderInspector } from "../src/ui/inspector.js";

function createFakeDom(ids = []) {
  const byId = new Map();
  class FakeClassList {
    constructor(el) { this.el = el; }
    _set() { return new Set(String(this.el.className || "").split(/\s+/).filter(Boolean)); }
    add(...cls) { const s = this._set(); cls.forEach(c => s.add(c)); this.el.className = [...s].join(" "); }
    remove(...cls) { const s = this._set(); cls.forEach(c => s.delete(c)); this.el.className = [...s].join(" "); }
    toggle(c, force) {
      const has = this._set().has(c);
      const next = force === undefined ? !has : Boolean(force);
      if (next) this.add(c); else this.remove(c);
      return next;
    }
    contains(c) { return this._set().has(c); }
  }
  class FakeEl {
    constructor(tag = "div") {
      this.tagName = tag.toUpperCase();
      this.id = "";
      this.className = "";
      this.children = [];
      this.style = {};
      this.dataset = {};
      this._textContent = "";
      this._innerHTML = "";
      this.title = "";
      this.disabled = false;
      this.value = "";
      this.classList = new FakeClassList(this);
    }
    set innerHTML(v) {
      this._innerHTML = String(v);
      this.children = [];
      // Lightweight parse for id="..." and data-* attributes in rendered inspector HTML
      const tagRx = /<(input|select|textarea|button|div|span)\b([^>]*)>/gi;
      let m;
      while ((m = tagRx.exec(this._innerHTML)) !== null) {
        const attrs = m[2];
        const idM = attrs.match(/\bid="([^"]+)"/);
        const actM = attrs.match(/\bdata-item-act="([^"]+)"/);
        if (!idM && !actM) continue;
        const ch = new FakeEl(m[1]);
        if (idM) ch.id = idM[1];
        if (actM) ch.dataset.itemAct = actM[1];
        const itemIdM = attrs.match(/\bdata-item-id="([^"]+)"/);
        if (itemIdM) ch.dataset.itemId = itemIdM[1];
        const idxM = attrs.match(/\bdata-item-idx="([^"]+)"/);
        if (idxM) ch.dataset.itemIdx = idxM[1];
        const ordM = attrs.match(/\bdata-order="([^"]+)"/);
        if (ordM) ch.dataset.order = ordM[1];
        const alM = attrs.match(/\bdata-align="([^"]+)"/);
        if (alM) ch.dataset.align = alM[1];
        this.children.push(ch);
      }
    }
    get innerHTML() {
      if (this.children.length === 0) return this._innerHTML;
      return this._innerHTML + this.children.map(c => c.outerHTML).join("");
    }
    set textContent(v) { this._textContent = String(v); }
    get textContent() {
      return this._textContent + this.children.map(c => c.textContent).join("");
    }
    get outerHTML() {
      const cls = this.className ? ` class="${this.className}"` : "";
      const id = this.id ? ` id="${this.id}"` : "";
      return `<${this.tagName.toLowerCase()}${id}${cls}>${this._textContent}${this.innerHTML}</${this.tagName.toLowerCase()}>`;
    }
    appendChild(ch) { this.children.push(ch); return ch; }
    append(...chs) { chs.forEach(c => this.appendChild(c)); }
    querySelectorAll(sel) {
      const out = [];
      const visit = (n) => {
        for (const c of n.children || []) {
          if (matchesSel(c, sel)) out.push(c);
          visit(c);
        }
      };
      visit(this);
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  }
  function matchesSel(el, sel) {
    if (sel.startsWith("#")) return el.id === sel.slice(1);
    if (sel.startsWith(".")) {
      return sel.slice(1).split(".").every(c => el.classList.contains(c));
    }
    if (sel.startsWith("[")) {
      const key = sel.slice(1, -1).replace(/-([a-z])/g, (_, c) => c.toUpperCase()).replace(/^data/, "");
      const camel = key.charAt(0).toLowerCase() + key.slice(1);
      return Boolean(el.dataset && el.dataset[camel] !== undefined);
    }
    return el.tagName.toLowerCase() === sel.toLowerCase();
  }
  const fakeDoc = {
    createElement: (tag) => new FakeEl(tag),
    getElementById: (id) => byId.get(id) || null
  };
  ids.forEach(id => {
    const el = new FakeEl("div");
    el.id = id;
    byId.set(id, el);
  });
  return { fakeDoc, byId, FakeEl };
}

function collectText(el) {
  let txt = el._textContent || "";
  if (el._innerHTML) txt += " " + el._innerHTML.replace(/<[^>]+>/g, " ");
  for (const ch of el.children || []) txt += " " + collectText(ch);
  return txt;
}

test("Recursive renderContainerInnerChildren renders inner leaves for all 7 nested widgets and active slide/tab preview", () => {
  const { fakeDoc, FakeEl } = createFakeDom();
  const prevDoc = globalThis.document;
  globalThis.document = fakeDoc;
  try {
    const studio = createStudioState();

    // 1. Carousel renders active slide only (default 0, switches on _previewIdx = 1) plus arrows & dots
    const car = studio.addHtmlElementAcorn("carousel", { x: 40, y: 40, isClick: true });
    const wrap = new FakeEl("div");
    renderContainerInnerChildren(wrap, car, { navigation: studio.state.navigation, viewport: "normal" });
    let carTxt = collectText(wrap);
    assert.match(carTxt, /Featured Work/);
    assert.doesNotMatch(carTxt, /Studio Detail/);
    assert.ok(wrap.querySelector(".oak-canvas-car-arrow.prev"));
    assert.ok(wrap.querySelector(".oak-canvas-car-arrow.next"));
    assert.equal(wrap.querySelectorAll(".oak-canvas-car-dot").length, 2);

    car._previewIdx = 1;
    renderContainerInnerChildren(wrap, car, { navigation: studio.state.navigation, viewport: "normal" });
    carTxt = collectText(wrap);
    assert.match(carTxt, /Studio Detail/);
    assert.doesNotMatch(carTxt, /Featured Work/);

    // 2. Tabs renders tab-bar header with both labels and active panel content only
    const tabs = studio.addHtmlElementAcorn("tabs", { x: 40, y: 280, isClick: true });
    renderContainerInnerChildren(wrap, tabs, { navigation: studio.state.navigation, viewport: "normal" });
    const tabBtns = wrap.querySelectorAll(".oak-canvas-tabbtn");
    assert.equal(tabBtns.length, 2);
    assert.equal(tabBtns[0].classList.contains("is-active"), true);
    let tabsTxt = collectText(wrap.querySelector(".oak-canvas-tabpanel"));
    assert.match(tabsTxt, /Switch cleanly/);
    assert.doesNotMatch(tabsTxt, /Edit or add child Acorns/);

    tabs._previewIdx = 1;
    renderContainerInnerChildren(wrap, tabs, { navigation: studio.state.navigation, viewport: "normal" });
    assert.equal(wrap.querySelectorAll(".oak-canvas-tabbtn")[1].classList.contains("is-active"), true);
    tabsTxt = collectText(wrap.querySelector(".oak-canvas-tabpanel"));
    assert.match(tabsTxt, /Edit or add child Acorns/);

    // 3. Accordion, Pricing, Testimonials, Countdown, Before/After recursively render nested leaves
    const checks = [
      ["accordion", /Frequently Asked Question 1/],
      ["pricing", /Starter/],
      ["testimonials", /Maya Lin/],
      ["countdown", /Days/],
      ["beforeafter", /Before/]
    ];
    for (const [type, expectedRx] of checks) {
      const node = studio.addHtmlElementAcorn(type, { x: 40, y: 40, isClick: true });
      renderContainerInnerChildren(wrap, node, { navigation: studio.state.navigation, viewport: "normal" });
      assert.match(collectText(wrap), expectedRx, `${type} must recursively render nested leaf content`);
    }
  } finally {
    globalThis.document = prevDoc;
  }
});

test("Focused Container renders its own Properties (Widget Guide & Items + Layout/Box/HTML) when selectedIds is empty", () => {
  const { fakeDoc, byId } = createFakeDom(["inspector"]);
  const prevDoc = globalThis.document;
  globalThis.document = fakeDoc;
  try {
    const studio = createStudioState();
    const acc = studio.addHtmlElementAcorn("accordion", { x: 40, y: 40, isClick: true });
    const plain = studio.addBlankContainerAcorn(40, 320, 260, 160);
    const page = getPageAcorns(studio.state.project.root)[0];

    // Focus inside Accordion with nothing selected inside
    studio.state.focusStack = [page.id, acc.viewSyncId || acc.id];
    studio.state.selectedIds = [];
    renderInspector(studio, null, () => {});
    const inspEl = byId.get("inspector");
    const accHtml = inspEl._innerHTML;
    assert.match(accHtml, /Container: Accordion/);
    assert.match(accHtml, /Focused/);
    assert.match(accHtml, /Widget Guide &amp; Items \(2\)/);
    assert.match(accHtml, /Layout &amp; Units/);
    assert.match(accHtml, /Box &amp; Effects/);

    // Clicking top "+ Add Item" inside focused Accordion adds Item 3 cleanly
    inspEl.querySelector("#insp-add-widget-item").onclick();
    assert.equal(acc.children.length, 3);

    // Focus inside plain blank Container with nothing selected inside
    studio.state.focusStack = [page.id, plain.viewSyncId || plain.id];
    studio.state.selectedIds = [];
    renderInspector(studio, null, () => {});
    const plainHtml = inspEl._innerHTML;
    assert.match(plainHtml, /Container: Acorn 2/);
    assert.match(plainHtml, /Focused/);
    assert.match(plainHtml, /Layout &amp; Units/);
  } finally {
    globalThis.document = prevDoc;
  }
});

test("Container item management actions (reorder, rename, duplicate, visibility, lock, delete, add) sync across VIEWs", () => {
  const studio = createStudioState();
  const car = studio.addHtmlElementAcorn("carousel", { x: 40, y: 40, isClick: true });
  const page = getPageAcorns(studio.state.project.root)[0];
  const slide1Id = car.children[0].id;
  const slide2Vs = car.children[1].viewSyncId;

  // Reorder Slide 1 down -> Slide 2 becomes first across all 4 VIEWs
  assert.equal(studio.reorderChildItem(car.id, slide1Id, 1), true);
  assert.equal(car.children[0].viewSyncId, slide2Vs);
  const mobileCar = getViewAcorn(page, "mobile").children[0];
  assert.equal(mobileCar.children[0].viewSyncId, slide2Vs);

  // Rename works across VIEWs
  assert.equal(studio.renameAcorn(slide1Id, "Hero Feature Slide"), true);
  assert.equal(mobileCar.children[1].name, "Hero Feature Slide");

  // Duplicate syncs across VIEWs
  const dup = studio.duplicateChildItem(car.id, slide1Id);
  assert.ok(dup);
  assert.equal(car.children.length, 3);
  assert.equal(mobileCar.children.length, 3);

  // Visibility & Lock toggles
  assert.equal(studio.toggleChildItemProp(car.id, dup.id, "visible"), true);
  assert.equal(dup.visible, false);
  assert.equal(studio.toggleChildItemProp(car.id, dup.id, "locked"), true);
  assert.equal(dup.locked, true);

  // Delete syncs across VIEWs
  assert.equal(studio.deleteChildItem(car.id, dup.id), true);
  assert.equal(car.children.length, 2);
  assert.equal(mobileCar.children.length, 2);
});

test("Overflow indicators use light-blue info mode inside behavioral Containers and overflow hidden/auto, staying yellow on VIEWs", () => {
  const ids = [
    "sitemap-view", "tm-stack", "canvas", "browser-frame", "canvas-container",
    "btn-goback", "btn-focus", "btn-preview", "btn-sync-toggle", "schema-crumb",
    "btn-expand-page", "overflow-alert-badge", "ruler-top", "ruler-left", "ruler-corner"
  ];
  const { fakeDoc, byId } = createFakeDom(ids);
  const prevDoc = globalThis.document;
  globalThis.document = fakeDoc;
  try {
    const studio = createStudioState();
    const page = getPageAcorns(studio.state.project.root)[0];
    const normalView = getViewAcorn(page, "normal");
    const car = studio.addHtmlElementAcorn("carousel", { x: 40, y: 40, isClick: true });
    const plain = studio.addBlankContainerAcorn(40, 320, 260, 140);

    // Check predicate directly
    assert.equal(isBehavioralOverflowScope(normalView), false);
    assert.equal(isBehavioralOverflowScope(car), true);
    assert.equal(isBehavioralOverflowScope(plain), false);
    plain.overflow = "hidden";
    assert.equal(isBehavioralOverflowScope(plain), true);
    plain.overflow = "visible";

    // Focused inside Carousel where Slide 2 sits below Carousel's 220px height -> light-blue info boundary
    studio.state.focusStack = [page.id, car.viewSyncId || car.id];
    renderCanvasStage(studio, () => {});
    const badge = byId.get("overflow-alert-badge");
    const canvas = byId.get("canvas");
    const bound = canvas.querySelector(".acorn-overflow-boundary");
    assert.ok(bound, "Carousel child extending below container height should show boundary");
    assert.equal(bound.classList.contains("is-info"), true);
    assert.match(bound._innerHTML, /off-bounds \(renders in widget\)/);
    assert.equal(badge.classList.contains("is-info"), true);
    assert.match(badge.textContent, /off-bounds \(renders in widget\)/);

    // Focused on Normal VIEW with an off-view node -> yellow warning boundary
    studio.state.focusStack = [page.id];
    car.x = 920; // Extends beyond 960px canvas
    renderCanvasStage(studio, () => {});
    const viewBound = canvas.querySelector(".acorn-overflow-boundary");
    assert.ok(viewBound);
    assert.equal(viewBound.classList.contains("is-info"), false);
    assert.match(viewBound._innerHTML, /outside view/);
    assert.equal(badge.classList.contains("is-info"), false);
  } finally {
    globalThis.document = prevDoc;
  }
});
