import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_RULER_ENABLED,
  DEFAULT_VIEWPORT,
  ELEMENT_TYPES,
  VP_ORDER
} from "../src/core/constants.js";
import {
  addPageAcornToProject,
  createContainerAcorn,
  createDefaultOakProject,
  createHtmlElementNode,
  deletePageAcornFromProject,
  getLeafHtmlChild,
  getPageAcorns,
  getScopeAcorn,
  getViewAcorn,
  isLeafAcorn,
  setAcornBox,
  validateOakProject,
  wrapInLeafAcorn
} from "../src/core/schema.js";
import { parseOakProject, serializeOakProject } from "../src/core/oakFile.js";
import {
  clearProjectInIndexedDB,
  createDebouncedAutoSaver,
  loadProjectFromIndexedDB,
  saveProjectToIndexedDB
} from "../src/storage/indexedDbStore.js";

function createMockIndexedDB() {
  const stores = new Map();
  return {
    open() {
      const req = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null };
      queueMicrotask(() => {
        const db = {
          objectStoreNames: {
            contains: (name) => stores.has(name)
          },
          createObjectStore: (name) => {
            if (!stores.has(name)) stores.set(name, new Map());
          },
          transaction: (name) => {
            const dataMap = stores.get(name) || new Map();
            return {
              objectStore: () => ({
                put: (rec) => {
                  const r = { result: rec, error: null, onsuccess: null, onerror: null };
                  queueMicrotask(() => {
                    dataMap.set(rec.key, structuredClone(rec));
                    if (r.onsuccess) r.onsuccess();
                  });
                  return r;
                },
                get: (key) => {
                  const r = { result: undefined, error: null, onsuccess: null, onerror: null };
                  queueMicrotask(() => {
                    r.result = dataMap.has(key) ? structuredClone(dataMap.get(key)) : undefined;
                    if (r.onsuccess) r.onsuccess();
                  });
                  return r;
                },
                delete: (key) => {
                  const r = { result: undefined, error: null, onsuccess: null, onerror: null };
                  queueMicrotask(() => {
                    dataMap.delete(key);
                    if (r.onsuccess) r.onsuccess();
                  });
                  return r;
                }
              })
            };
          },
          close: () => {}
        };
        req.result = db;
        if (!stores.has("projects") && req.onupgradeneeded) req.onupgradeneeded();
        if (req.onsuccess) req.onsuccess();
      });
      return req;
    }
  };
}

test("default project starts with blank Home PAGE in NORMAL VIEW and Ruler OFF", () => {
  const project = createDefaultOakProject();
  assert.equal(project.root.id, "oak");
  assert.equal(project.root.parentId, null);
  assert.equal(project.settings.currentViewport, DEFAULT_VIEWPORT);
  assert.equal(project.settings.currentViewport, "normal");
  assert.equal(project.settings.rulerEnabled, DEFAULT_RULER_ENABLED);
  assert.equal(project.settings.rulerEnabled, false);

  const pages = getPageAcorns(project.root);
  assert.equal(pages.length, 1);
  assert.equal(pages[0].name, "Home");
  assert.equal(pages[0].parentId, "oak");
  assert.deepEqual(pages[0].children.map(v => v.viewKey), VP_ORDER);
  for (const view of pages[0].children) {
    assert.equal(view.parentId, pages[0].id);
    assert.deepEqual(view.children, []);
  }
  const check = validateOakProject(project);
  assert.equal(check.valid, true, check.errors.join(", "));
});

test("deferred v1.0 tools (crop, eyedropper, freehand) are excluded", () => {
  assert.equal(ELEMENT_TYPES.has("crop"), false);
  assert.equal(ELEMENT_TYPES.has("eyedropper"), false);
  assert.equal(ELEMENT_TYPES.has("freehand"), false);
  assert.equal(ELEMENT_TYPES.has("heading"), true);
  assert.equal(ELEMENT_TYPES.has("button"), true);
  assert.equal(ELEMENT_TYPES.has("table"), true);
});

test("1:1 Leaf ACORN rule enforces 100% x 100% child dimensions on creation and resize", () => {
  const project = createDefaultOakProject();
  const home = getPageAcorns(project.root)[0];
  const normalView = getViewAcorn(home, "normal");
  const btn = createHtmlElementNode("button", { text: "Sign Up" });
  const leaf = wrapInLeafAcorn(btn, normalView, { x: 64, y: 80, width: 192, height: 48 });
  normalView.children.push(leaf);

  assert.equal(isLeafAcorn(leaf), true);
  const child = getLeafHtmlChild(leaf);
  assert.ok(child);
  assert.equal(child.parentId, leaf.id);
  assert.equal(child.x, 0);
  assert.equal(child.y, 0);
  assert.equal(child.width, 192);
  assert.equal(child.height, 48);
  assert.deepEqual(child.children, []);

  setAcornBox(leaf, { x: 128, y: 112, width: 256, height: 64 });
  assert.equal(child.x, 0);
  assert.equal(child.y, 0);
  assert.equal(child.width, 256);
  assert.equal(child.height, 64);

  const check = validateOakProject(project);
  assert.equal(check.valid, true, check.errors.join(", "));
});

test("PAGEs can be added/deleted and Container Acorns preserve parentId/children", () => {
  const project = createDefaultOakProject();
  const about = addPageAcornToProject(project, "About");
  assert.equal(getPageAcorns(project.root).length, 2);
  assert.equal(about.parentId, "oak");
  assert.equal(about.children.length, 4);

  const aboutNormal = getViewAcorn(about, "normal");
  const container = createContainerAcorn({ name: "Hero Container", x: 32, y: 32, width: 480, height: 240 }, aboutNormal.id);
  const heading = createHtmlElementNode("heading", { text: "About Us" });
  const leaf = wrapInLeafAcorn(heading, container, { x: 16, y: 16, width: 240, height: 48 });
  container.children.push(leaf);
  aboutNormal.children.push(container);

  assert.equal(isLeafAcorn(container), false);
  assert.equal(isLeafAcorn(leaf), true);
  assert.equal(leaf.parentId, container.id);
  assert.equal(getScopeAcorn(project.root, [about.id, container.id], "normal")?.id, container.id);

  assert.equal(deletePageAcornFromProject(project, about.id), true);
  assert.equal(getPageAcorns(project.root).length, 1);
});

test(".oak JSON serialize and parse roundtrip strips transient fields and re-links tree", () => {
  const project = createDefaultOakProject("Portfolio.oak");
  const home = getPageAcorns(project.root)[0];
  const normalView = getViewAcorn(home, "normal");
  const heading = createHtmlElementNode("heading", { text: "Elena Vance" });
  const leaf = wrapInLeafAcorn(heading, normalView, { x: 48, y: 48, width: 320, height: 64 });
  leaf._display = { x: 48, y: 48, width: 320, height: 64 };
  // Simulate stale child size & missing parentId before serialize/parse
  leaf.children[0].width = 10;
  leaf.parentId = "wrong_parent";
  normalView.children.push(leaf);

  const json = serializeOakProject(project);
  assert.equal(json.includes("_display"), false);

  const restored = parseOakProject(json);
  const restoredView = getViewAcorn(getPageAcorns(restored.root)[0], "normal");
  const restoredLeaf = restoredView.children[0];
  assert.equal(restoredLeaf.parentId, restoredView.id);
  assert.equal(restoredLeaf.children[0].width, 320);
  assert.equal(restoredLeaf.children[0].height, 64);

  assert.throws(() => parseOakProject(""), /Empty \.oak file/);
  assert.throws(() => parseOakProject("{not valid"), /Invalid JSON/);
  assert.throws(() => parseOakProject(JSON.stringify({ root: { id: "bad", type: "other" } })), /Root node/);
});

test("IndexedDB auto-save store saves, loads, clears, and debounces updates", async () => {
  const mockIdb = createMockIndexedDB();
  const project = createDefaultOakProject("LocalSite.oak");

  assert.equal(await loadProjectFromIndexedDB(mockIdb), null);
  await saveProjectToIndexedDB(project, mockIdb);
  const loaded = await loadProjectFromIndexedDB(mockIdb);
  assert.equal(loaded.name, "LocalSite.oak");
  assert.equal(loaded.root.parentId, null);

  let saveCount = 0;
  const statuses = [];
  const saver = createDebouncedAutoSaver(async (p) => {
    saveCount += 1;
    return saveProjectToIndexedDB(p, mockIdb);
  }, 20, (s) => statuses.push(s));

  saver.schedule(project);
  saver.schedule(project);
  await new Promise(r => setTimeout(r, 50));
  assert.equal(saveCount, 1);
  assert.ok(statuses.includes("saved"));

  await clearProjectInIndexedDB(mockIdb);
  assert.equal(await loadProjectFromIndexedDB(mockIdb), null);
});
