/**
 * Shared HTML element visual renderer for Canvas Acorns and nested Container previews.
 * Note: Freehand Brush is deferred post-v1.0.
 */

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function applyHtmlNodeVisual(targetEl, node) {
  if (!targetEl || !node) return;

  if (node.type === "shape" || node.type === "circle") {
    targetEl.style.background = node.fill || "#e2e8f0";
    targetEl.style.border = `1px solid ${node.stroke || "#94a3b8"}`;
    targetEl.style.borderRadius = node.type === "circle" ? "50%" : ((node.radius || 0) + "px");
  } else if (node.type === "line") {
    targetEl.style.height = "2px";
    targetEl.style.background = node.fill || "#cbd5e1";
  } else if (node.type === "heading") {
    targetEl.textContent = node.text || "Heading";
    targetEl.style.fontSize = (node.fontSize || 28) + "px";
    targetEl.style.fontWeight = node.fontWeight || "700";
    targetEl.style.color = node.color || "#18181b";
    targetEl.style.lineHeight = "1.2";
  } else if (node.type === "text" || node.type === "navlink") {
    targetEl.textContent = node.text || "";
    targetEl.style.fontSize = (node.fontSize || 16) + "px";
    targetEl.style.fontWeight = node.fontWeight || "400";
    targetEl.style.color = node.color || "#18181b";
    if (node.type === "navlink") {
      targetEl.style.textDecoration = "underline";
      targetEl.style.textUnderlineOffset = "4px";
    }
  } else if (node.type === "list") {
    const items = (node.text || "Item 1\nItem 2\nItem 3").split("\n").filter(Boolean);
    targetEl.style.fontSize = (node.fontSize || 14) + "px";
    targetEl.style.color = node.color || "#18181b";
    targetEl.innerHTML = `<ul style="margin:0;padding-left:20px;">${items.map(it => `<li>${escapeHtml(it)}</li>`).join("")}</ul>`;
  } else if (node.type === "quote") {
    targetEl.style.fontSize = (node.fontSize || 16) + "px";
    targetEl.style.color = node.color || "#334155";
    targetEl.style.borderLeft = `3px solid ${node.fill || "#3b82f6"}`;
    targetEl.style.padding = "6px 12px";
    targetEl.style.fontStyle = "italic";
    targetEl.style.background = "#f8fafc";
    targetEl.textContent = node.text || "A meaningful quote...";
  } else if (node.type === "code") {
    targetEl.style.fontFamily = "ui-monospace, SFMono-Regular, Menlo, monospace";
    targetEl.style.fontSize = (node.fontSize || 12) + "px";
    targetEl.style.background = "#18181b";
    targetEl.style.color = "#e4e4e7";
    targetEl.style.padding = "8px 10px";
    targetEl.style.borderRadius = (node.radius ?? 6) + "px";
    targetEl.style.whiteSpace = "pre-wrap";
    targetEl.textContent = node.text || "console.log('hello oak');";
  } else if (node.type === "image") {
    targetEl.style.backgroundImage = `url('${node.src || ""}')`;
    targetEl.style.backgroundSize = "cover";
    targetEl.style.backgroundPosition = "50% 50%";
    targetEl.style.borderRadius = (node.radius || 0) + "px";
    targetEl.style.filter = `brightness(${node.brightness ?? 100}%) contrast(${node.contrast ?? 100}%) saturate(${node.saturate ?? 100}%)`;
    if (node.shadow) targetEl.style.boxShadow = "0 12px 28px rgba(0,0,0,0.18)";
  } else if (node.type === "video") {
    targetEl.style.background = "#09090b";
    targetEl.style.borderRadius = (node.radius ?? 8) + "px";
    targetEl.style.color = "#e4e4e7";
    targetEl.style.display = "flex";
    targetEl.style.alignItems = "center";
    targetEl.style.justifyContent = "center";
    targetEl.style.fontSize = "12px";
    targetEl.innerHTML = node.src
      ? `<video src="${escapeHtml(node.src)}" controls style="width:100%;height:100%;border-radius:inherit;pointer-events:none;"></video>`
      : `<span>&#9654; Video &lt;video&gt;</span>`;
  } else if (node.type === "audio") {
    targetEl.style.background = "#f1f5f9";
    targetEl.style.border = "1px solid #cbd5e1";
    targetEl.style.borderRadius = (node.radius ?? 8) + "px";
    targetEl.style.display = "flex";
    targetEl.style.alignItems = "center";
    targetEl.style.padding = "0 10px";
    targetEl.style.color = "#334155";
    targetEl.style.fontSize = "12px";
    targetEl.innerHTML = `<span>&#128266; Audio Player &lt;audio&gt;</span>`;
  } else if (node.type === "iframe") {
    targetEl.style.background = "#f8fafc";
    targetEl.style.border = "1.5px dashed #94a3b8";
    targetEl.style.borderRadius = (node.radius ?? 6) + "px";
    targetEl.style.display = "flex";
    targetEl.style.alignItems = "center";
    targetEl.style.justifyContent = "center";
    targetEl.style.color = "#475569";
    targetEl.style.fontSize = "11.5px";
    targetEl.textContent = node.src ? `Embed: ${node.src}` : "Embed <iframe>";
  } else if (["textbox", "email", "password", "number", "textarea", "date"].includes(node.type)) {
    targetEl.style.background = "#fff";
    targetEl.style.border = "1px solid #cbd5e1";
    targetEl.style.borderRadius = (node.radius ?? 7) + "px";
    targetEl.style.padding = "7px 10px";
    targetEl.style.fontSize = "12px";
    targetEl.style.color = "#64748b";
    const defPh = node.type === "email"
      ? "you@example.com"
      : node.type === "password"
        ? "••••••••"
        : node.type === "number"
          ? "0"
          : node.type === "date"
            ? "YYYY-MM-DD"
            : node.type === "textarea"
              ? "Write a message..."
              : "Type here...";
    targetEl.textContent = node.placeholder || defPh;
  } else if (node.type === "checkbox" || node.type === "radio") {
    targetEl.style.display = "flex";
    targetEl.style.alignItems = "center";
    targetEl.style.gap = "7px";
    targetEl.style.fontSize = (node.fontSize || 13) + "px";
    targetEl.style.color = node.color || "#18181b";
    const boxShape = node.type === "radio" ? "border-radius:50%;" : "border-radius:4px;";
    targetEl.innerHTML = `<span style="width:15px;height:15px;border:1.5px solid #64748b;${boxShape}display:inline-block;background:#fff;flex-shrink:0;"></span><span>${escapeHtml(node.text || (node.type === "radio" ? "Option A" : "Check me"))}</span>`;
  } else if (node.type === "select") {
    targetEl.style.background = "#fff";
    targetEl.style.border = "1px solid #cbd5e1";
    targetEl.style.borderRadius = (node.radius ?? 7) + "px";
    targetEl.style.padding = "0 10px";
    targetEl.style.display = "flex";
    targetEl.style.alignItems = "center";
    targetEl.style.justifyContent = "space-between";
    targetEl.style.fontSize = "12px";
    targetEl.style.color = "#334155";
    targetEl.innerHTML = `<span>${escapeHtml(node.text || "Select option...")}</span><span>&#9662;</span>`;
  } else if (node.type === "range") {
    targetEl.style.display = "flex";
    targetEl.style.alignItems = "center";
    targetEl.style.padding = "0 6px";
    targetEl.innerHTML = `<div style="width:100%;height:4px;background:#cbd5e1;border-radius:999px;position:relative;"><div style="width:50%;height:100%;background:${escapeHtml(node.fill || "#2563eb")};border-radius:999px;"></div><div style="width:14px;height:14px;background:#2563eb;border:2px solid #fff;border-radius:50%;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);box-shadow:0 1px 4px rgba(0,0,0,0.3);"></div></div>`;
  } else if (node.type === "button") {
    targetEl.style.background = node.fill || "#2563eb";
    targetEl.style.color = node.color || "#fff";
    targetEl.style.borderRadius = (node.radius ?? 8) + "px";
    targetEl.style.display = "flex";
    targetEl.style.alignItems = "center";
    targetEl.style.justifyContent = "center";
    targetEl.style.fontSize = (node.fontSize || 13) + "px";
    targetEl.style.fontWeight = "600";
    targetEl.textContent = node.text || "Button";
  } else if (node.type === "table") {
    targetEl.style.background = "#ffffff";
    targetEl.style.border = "1px solid #cbd5e1";
    targetEl.style.borderRadius = "6px";
    targetEl.style.overflow = "hidden";
    const cols = node.columns || ["Col 1", "Col 2", "Col 3"];
    const rows = node.rows || [["Cell", "Cell", "Cell"]];
    targetEl.innerHTML = `<table style="width:100%;height:100%;border-collapse:collapse;font-size:11px;color:#334155;"><tr>${cols.map(h => `<th style="border:1px solid #e2e8f0;background:#f8fafc;padding:4px 8px;text-align:left;">${escapeHtml(h)}</th>`).join("")}</tr>${rows.map(r => `<tr>${r.map(cell => `<td style="border:1px solid #e2e8f0;padding:4px 8px;">${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</table>`;
  }
}
