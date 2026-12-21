import { emitPagesAndRuntime } from "./htmlEmitter.js";
import { buildOakIR, buildPageFilenameMap } from "./irBuilder.js";
import { emitStylesCss } from "./cssEmitter.js";
import { reconcileProject } from "./reconciler.js";

export { reconcileProject, buildOakIR, emitStylesCss, emitPagesAndRuntime };

export function getPageFilename(pages, pageId) {
  return buildPageFilenameMap(pages).get(pageId) || "index.html";
}

/**
 * Unified 3-Stage Oak Compiler Entrypoint:
 * Stage 1 (`reconciler`): Merge 4 VIEW trees per PAGE into unified cross-VIEW trees.
 * Stage 2 (`irBuilder`): Build typed `OakIR` with extracted `:root` tokens, deduplicated
 *   semantic classes, and sparse breakpoint diffs.
 * Stage 3 (`cssEmitter` + `htmlEmitter`): Emit `@layer` CSS + Semantic HTML5 + `oak.js`.
 */
export function compileProject(project) {
  const reconciled = reconcileProject(project);
  const ir = buildOakIR(reconciled);
  const css = emitStylesCss(ir);
  const { pages, js } = emitPagesAndRuntime(ir);
  return {
    ir,
    pages,
    css,
    js,
    assets: ir.assets || []
  };
}
