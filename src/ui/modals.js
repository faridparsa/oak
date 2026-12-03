import { escapeHtml } from "./renderElement.js";
import { compileProjectToStaticFiles } from "../compiler/staticExporter.js";
import { buildZipBlob } from "../compiler/zipWriter.js";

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
  const files = compileProjectToStaticFiles(studio.state.project);
  const previewText = files
    .map(f => `/* === ${f.path} === */\n${f.content}`)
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
