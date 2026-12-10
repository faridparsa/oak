import { escapeHtml } from "./renderElement.js";
import { getFlatContentNodes, getPageAcorns, getViewAcorn } from "../core/schema.js";
import { compileProjectToStaticFiles } from "../compiler/staticExporter.js";
import { buildZipBlob } from "../compiler/zipWriter.js";

function hexLum(hex) {
  const s = String(hex || "").trim();
  const full = /^#([0-9a-f]{3})$/i.test(s)
    ? `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`
    : (/^#[0-9a-f]{6}$/i.test(s) ? s : null);
  if (!full) return null;
  const rgb = [1, 3, 5].map(i => parseInt(full.slice(i, i + 2), 16) / 255).map(c =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  );
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrastRatio(hexA, hexB) {
  const l1 = hexLum(hexA);
  const l2 = hexLum(hexB);
  if (l1 === null || l2 === null) return null;
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/**
 * Run pre-export checks across all PAGEs for accessibility, SEO headings,
 * contrast ratios, and broken internal links.
 * Returns `{ warnings: Array<{ level: "warn" | "info", page: string, message: string }> }`.
 */
export function runSiteAudit(project) {
  const pages = getPageAcorns(project?.root);
  const pageIds = new Set(pages.map(p => p.id));
  const warnings = [];

  for (const page of pages) {
    const view = getViewAcorn(page, "normal");
    const nodes = getFlatContentNodes(view?.children || []);
    const pageBg = page.background?.color || "#ffffff";
    let h1Count = 0;

    for (const node of nodes) {
      if (node.visible === false) continue;
      if (node.type === "heading" && (node.headingLevel || "h1") === "h1") {
        h1Count += 1;
      }
      if (node.type === "image" && (!node.alt || !String(node.alt).trim())) {
        warnings.push({ level: "warn", page: page.name, message: `Image "${node.name || "Untitled"}" is missing alt text.` });
      }
      if (node.linkTo && !pageIds.has(node.linkTo)) {
        warnings.push({ level: "warn", page: page.name, message: `"${node.name || "Link"}" points to a deleted or missing Page ID.` });
      }
      if (["heading", "text", "button"].includes(node.type)) {
        const bg = node.type === "button" ? (node.fill || "#2563eb") : (node.fill || pageBg);
        const fg = node.color || (node.type === "button" ? "#ffffff" : "#18181b");
        const ratio = contrastRatio(fg, bg);
        if (ratio !== null && ratio < 3.0) {
          warnings.push({ level: "warn", page: page.name, message: `Low color contrast (${ratio.toFixed(2)}:1) on "${node.name || node.type}".` });
        }
      }
    }

    if (h1Count === 0) {
      warnings.push({ level: "info", page: page.name, message: `Page "${page.name}" has no <h1> heading for SEO structure.` });
    } else if (h1Count > 1) {
      warnings.push({ level: "warn", page: page.name, message: `Page "${page.name}" has ${h1Count} <h1> headings (prefer 1 primary <h1>).` });
    }
  }

  return { warnings };
}

export function openResponsiveMapModal(studio) {
  const { scope, items, reflowRows } = studio.buildResponsiveSiteAnalysis();
  document.getElementById("map-summary").innerHTML = `Analyzing <strong>${escapeHtml(scope?.name || "Page")}</strong> across 4 viewports (390 / 960 / 1280 / 1440px): <strong>${items.length}</strong> Acorns, <strong>${reflowRows.length}</strong> multi-Acorn row(s) detected.`;

  const rowsHtml = items.map(({ layer, samples, visRule, widthRule, anchorRule, aspectLocked }) => {
    const dims = samples.map(s => s.visible ? `${s.width}×${s.height}` : `<span style="color:#fbbf24;">hidden</span>`).join(" / ");
    return `<tr style="border-bottom:1px solid var(--border);">
      <td style="padding:7px 9px;font-weight:600;">${escapeHtml(layer.name)}</td>
      <td style="padding:7px 9px;font-family:monospace;font-size:10.5px;color:var(--text-muted);">${dims}</td>
      <td style="padding:7px 9px;">${escapeHtml(widthRule)}${aspectLocked ? " · Aspect Lock" : ""}</td>
      <td style="padding:7px 9px;">${escapeHtml(anchorRule)}</td>
      <td style="padding:7px 9px;">${escapeHtml(visRule)}</td>
    </tr>`;
  }).join("");

  document.getElementById("map-table-wrap").innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:11px;text-align:left;"><thead><tr style="background:#1c1c21;border-bottom:1px solid var(--border);color:var(--text-muted);"><th style="padding:7px 9px;">Acorn</th><th style="padding:7px 9px;">390 / 960 / 1280 / 1440</th><th style="padding:7px 9px;">Width Rule</th><th style="padding:7px 9px;">Anchor</th><th style="padding:7px 9px;">Visibility</th></tr></thead><tbody>${rowsHtml}</tbody></table>`;

  const cssLines = items.map(({ layer, css }) => `.acorn-${layer.id.replace(/[^a-z0-9_-]/gi, "")} { /* ${layer.name} */ ${css} }`);
  if (reflowRows.length > 0) {
    cssLines.push(`\n/* Detected ${reflowRows.length} horizontal row(s) -> Flex wrap / Mobile stack */`);
    cssLines.push(`.oak-row { display: flex; flex-wrap: wrap; gap: 16px; }\n@media (max-width: 767px) { .oak-row { flex-direction: column; } }`);
  }
  document.getElementById("map-css-code").textContent = cssLines.join("\n");
  document.getElementById("map-modal").classList.add("open");
}

export function closeResponsiveMapModal() {
  document.getElementById("map-modal")?.classList.remove("open");
}

export function openExportModal(studio) {
  const auditBox = document.getElementById("export-audit-box");
  if (auditBox) {
    const { warnings } = runSiteAudit(studio.state.project);
    auditBox.innerHTML = warnings.length === 0
      ? `<div style="background:rgba(16,185,129,0.12);border:1px solid #10b981;color:#a7f3d0;padding:6px 10px;border-radius:6px;font-size:11.5px;">Site Audit Passed &mdash; 0 issues found across all pages.</div>`
      : `<div style="background:rgba(245,158,11,0.12);border:1px solid #f59e0b;color:#fde68a;padding:6px 10px;border-radius:6px;font-size:11px;max-height:96px;overflow:auto;"><strong>Pre-Export Audit (${warnings.length}):</strong><ul style="margin:4px 0 0;padding-left:18px;">${warnings.map(w => `<li>[${escapeHtml(w.page)}] ${escapeHtml(w.message)}</li>`).join("")}</ul></div>`;
  }
  const files = compileProjectToStaticFiles(studio.state.project);
  const previewText = files
    .map(f => typeof f.content === "string"
      ? `/* === ${f.path} === */\n${f.content}`
      : `/* === ${f.path} (binary asset, ${f.content.byteLength} bytes) === */`)
    .join("\n\n");
  document.getElementById("html-code").textContent = previewText;
  const dlBtn = document.getElementById("btn-download-zip");
  if (dlBtn) {
    dlBtn.onclick = () => {
      const blob = buildZipBlob(files);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const base = (studio.state.project.name || "oak-site").replace(/\.oak$/i, "");
      a.href = url;
      a.download = `${base}-static.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
  }
  document.getElementById("export-modal").classList.add("open");
}

export function closeExportModal() {
  document.getElementById("export-modal")?.classList.remove("open");
}

export function openShortcutsModal() {
  document.getElementById("shortcuts-modal")?.classList.add("open");
}

export function closeShortcutsModal() {
  document.getElementById("shortcuts-modal")?.classList.remove("open");
}

export function openSyncConfirmModal(studio, sourceViewKey, onConfirm) {
  const modal = document.getElementById("sync-confirm-modal");
  const titleEl = document.getElementById("sync-confirm-title");
  const bodyEl = document.getElementById("sync-confirm-body");
  const confirmBtn = document.getElementById("btn-sync-confirm");
  if (!modal || !bodyEl || !confirmBtn) return;

  const isNormal = sourceViewKey === "normal";
  const viewLabel = sourceViewKey === "xwide"
    ? "Extra Wide"
    : sourceViewKey.charAt(0).toUpperCase() + sourceViewKey.slice(1);

  if (titleEl) {
    titleEl.textContent = isNormal ? "Confirm Sync (from Normal VIEW)" : `Confirm Sync current view (from ${viewLabel})`;
  }
  bodyEl.innerHTML = `
    <p style="margin:0;"><strong>1. Sync:</strong> Arranges all VIEWs across all PAGEs based on <strong>Normal</strong> VIEW.</p>
    <p style="margin:0;"><strong>2. Sync current view:</strong> Arranges all VIEWs across all PAGEs based on the currently selected VIEW (<strong>${escapeHtml(viewLabel)}</strong>).</p>
    <div class="sync-confirm-warn">
      <strong>Warning:</strong> Proceeding will overwrite and lose any custom layout, position, and size changes previously made in the other VIEWs.
    </div>
  `;

  confirmBtn.onclick = () => {
    closeSyncConfirmModal();
    studio.syncAllPagesFromView(sourceViewKey);
    if (onConfirm) onConfirm();
  };
  modal.classList.add("open");
}

export function closeSyncConfirmModal() {
  document.getElementById("sync-confirm-modal")?.classList.remove("open");
}
