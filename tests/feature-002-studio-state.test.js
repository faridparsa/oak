import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { getLeafHtmlChild, isLeafAcorn, validateOakProject } from "../src/core/schema.js";
import { computeSmartGuides, createStudioState, snapValue } from "../src/core/state.js";

test("snapValue snaps to 16px grid and respects Alt bypass", () => {
  assert.equal(snapValue(23, true, false), 16);
  assert.equal(snapValue(25, true, false), 32);
  assert.equal(snapValue(23, true, true), 23);
  assert.equal(snapValue(23, false, false), 23);
});

test("computeSmartGuides aligns to canvas center and sibling edges", () => {
  const layers = [
    { id: "a", x: 100, y: 100, width: 120, height: 40, visible: true }
  ];
  const res = computeSmartGuides("b", { x: 104, y: 248, width: 120, height: 44 }, layers, 960, 540, true);
  assert.equal(res.x, 100); // snapped to sibling left edge
  assert.ok(res.verticalGuides.includes(100));
  assert.equal(res.y, 248); // center 270 is exact canvas middle 540/2
  assert.ok(res.horizontalGuides.includes(270));
});

test("arrow-key nudging moves selected Acorns 1px / 16px and preserves 1:1 Leaf child", () => {
  const studio = createStudioState();
  const leaf = studio.addHtmlElementAcorn("heading", { x: 64, y: 80, isClick: true });
  assert.ok(isLeafAcorn(leaf));

  assert.equal(studio.nudgeSelectedBy(1, 0), true);
  assert.equal(leaf.x, 65);
  assert.equal(studio.nudgeSelectedBy(0, 16), true);
  assert.equal(leaf.y, 96);
  assert.equal(getLeafHtmlChild(leaf).x, 0);
  assert.equal(getLeafHtmlChild(leaf).y, 0);

  leaf.locked = true;
  assert.equal(studio.nudgeSelectedBy(16, 0), false);
  assert.equal(leaf.x, 65);
});

test("layering order, priority nudging, drag-drop reorder, alignment, and grouping work", () => {
  const studio = createStudioState();
  const a = studio.addHtmlElementAcorn("heading", { x: 40, y: 40, isClick: true });
  const b = studio.addHtmlElementAcorn("button", { x: 200, y: 120, isClick: true });
  const c = studio.addHtmlElementAcorn("text", { x: 300, y: 200, isClick: true });

  assert.deepEqual(studio.getLayers().map(l => l.id), [a.id, b.id, c.id]);
  studio.moveLayerOrder(a.id, "front");
  assert.deepEqual(studio.getLayers().map(l => l.id), [b.id, c.id, a.id]);
  studio.nudgeLayerPriority(a.id, -1);
  assert.deepEqual(studio.getLayers().map(l => l.id), [b.id, a.id, c.id]);
  studio.dropLayerPriority(c.id, b.id, false);
  assert.deepEqual(studio.getLayers().map(l => l.id), [c.id, b.id, a.id]);

  studio.state.selectedIds = [b.id];
  studio.alignSingleLayer("center");
  assert.equal(b.x, Math.round((960 - b.width) / 2));

  studio.state.selectedIds = [a.id, c.id];
  const group = studio.groupSelected();
  assert.ok(group);
  assert.equal(group.type, "group");
  assert.equal(isLeafAcorn(group), false);
  assert.equal(group.children.length, 2);

  const check = validateOakProject(studio.state.project);
  assert.equal(check.valid, true, check.errors.join(", "));

  studio.state.selectedIds = [group.id];
  assert.equal(studio.ungroupSelected(), true);
  assert.equal(studio.getLayers().length, 3);
});

test("history records and jumps undo/redo states cleanly", () => {
  const studio = createStudioState();
  studio.addHtmlElementAcorn("button", { x: 32, y: 32, isClick: true });
  assert.equal(studio.getLayers().length, 1);
  assert.equal(studio.state.historyStates.length, 2);

  assert.equal(studio.jumpHistory(0), true);
  assert.equal(studio.getLayers().length, 0);
  assert.equal(studio.jumpHistory(1), true);
  assert.equal(studio.getLayers().length, 1);
});

test("studio shell HTML matches v1.0 UI polish, omits Quiet Q&A and deferred tools, and keeps Ruler OFF", () => {
  const html = fs.readFileSync(path.resolve("src/index.html"), "utf8");
  assert.equal(html.includes('id="tool-add-acorn"'), false);
  assert.ok(html.includes('id="btn-panel-add-acorn"'));
  assert.ok(html.includes('id="btn-ruler" class="btn"'));
  assert.equal(html.includes('id="btn-ruler" class="btn active"'), false);

  // Left panel tab labels: Acorns | Saved Acorns | History
  assert.ok(html.includes('data-left-tab="layers">Acorns</button>'));
  assert.ok(html.includes('data-left-tab="components">Saved Acorns</button>'));
  assert.ok(html.includes('data-left-tab="history">History</button>'));

  // Header preview button, workflow cue, and sync confirmation modal
  assert.ok(html.includes('id="btn-preview"'));
  assert.ok(html.includes('class="vp-hint-cue"'));
  assert.ok(html.includes('id="sync-confirm-modal"'));
  assert.ok(html.includes('id="btn-sync-confirm"'));

  // Monochrome SVG icons for Select and Media dock tools
  const selectBlock = html.slice(html.indexOf('id="tool-select"'), html.indexOf('id="tool-pan"'));
  assert.ok(selectBlock.includes("<svg"));
  const mediaBlock = html.slice(html.indexOf('data-flyout="fly-photos"'), html.indexOf('id="fly-photos"'));
  assert.ok(mediaBlock.includes("<svg"));

  // No Quiet Q&A
  assert.equal(html.includes("Quiet Suggestions"), false);
  assert.equal(html.includes('id="q-list"'), false);
  assert.equal(html.includes("analyzeCanvas"), false);

  // No deferred v1.0 tools
  assert.equal(html.toLowerCase().includes("freehand"), false);
  assert.equal(html.toLowerCase().includes("eyedropper"), false);
  assert.equal(html.toLowerCase().includes("crop"), false);
});
