import { DEFAULT_RULER_ENABLED, DEFAULT_VIEWPORT, OAK_SCHEMA_VERSION, VP_ORDER } from "./constants.js";
import {
  enforceLeafSizesInTree,
  ensurePageMetadata,
  ensureProjectCustomCode,
  ensureProjectNavigation,
  ensureProjectTokens,
  ensureRootGuides,
  getPageAcorns,
  linkAcornTree,
  makeViewAcorn,
  validateOakProject
} from "./schema.js";

const TRANSIENT_KEYS = new Set(["_display", "_previewIdx"]);

function stripTransientFields(value) {
  if (Array.isArray(value)) return value.map(stripTransientFields);
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (TRANSIENT_KEYS.has(k) || v === undefined) continue;
      out[k] = stripTransientFields(v);
    }
    return out;
  }
  return value;
}

/**
 * Prepare a clean, normalized snapshot of an oak project for storage or `.oak` export.
 */
export function normalizeOakProject(project) {
  if (!project || typeof project !== "object" || !project.root) {
    throw new Error("Invalid oak project: missing root node.");
  }
  const clean = stripTransientFields(project);
  clean.schemaVersion = clean.schemaVersion || OAK_SCHEMA_VERSION;
  clean.name = clean.name || "Untitled.oak";
  clean.settings = {
    currentViewport: clean.settings?.currentViewport || DEFAULT_VIEWPORT,
    rulerEnabled: Boolean(clean.settings?.rulerEnabled ?? DEFAULT_RULER_ENABLED),
    showGrid: clean.settings?.showGrid !== false,
    snapEnabled: clean.settings?.snapEnabled !== false
  };
  clean.components = Array.isArray(clean.components) ? clean.components : [];

  // Ensure every PAGE has all 4 VIEW Acorns and expanded metadata before linking
  for (const page of getPageAcorns(clean.root)) {
    ensurePageMetadata(page);
    page.children = Array.isArray(page.children) ? page.children : [];
    const existingKeys = new Set(page.children.map(v => v.viewKey));
    VP_ORDER.forEach((vk, idx) => {
      if (!existingKeys.has(vk)) {
        page.children.push(makeViewAcorn(page.id, vk, idx + 1));
      }
    });
  }

  linkAcornTree(clean.root, null);
  ensureRootGuides(clean.root);
  enforceLeafSizesInTree(clean.root);
  ensureProjectNavigation(clean);
  ensureProjectTokens(clean);
  ensureProjectCustomCode(clean);
  return clean;
}

/**
 * Serialize an oak project to formatted `.oak` JSON text.
 */
export function serializeOakProject(project) {
  const normalized = normalizeOakProject(project);
  const check = validateOakProject(normalized);
  if (!check.valid) {
    throw new Error(`Cannot serialize invalid oak project: ${check.errors[0]}`);
  }
  return JSON.stringify(normalized, null, 2);
}

/**
 * Parse and validate `.oak` JSON text into a normalized oak project.
 */
export function parseOakProject(jsonText) {
  if (typeof jsonText !== "string" || !jsonText.trim()) {
    throw new Error("Empty .oak file.");
  }
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    throw new Error(`Invalid JSON in .oak file: ${err.message}`);
  }
  const normalized = normalizeOakProject(parsed);
  const check = validateOakProject(normalized);
  if (!check.valid) {
    throw new Error(`Invalid .oak schema: ${check.errors.join("; ")}`);
  }
  return normalized;
}
