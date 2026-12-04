import { ensureProjectNavigation, getPageAcorns } from "../core/schema.js";

/**
 * Build a self-contained HTML string for the live new-tab PREVIEW window.
 */
export function buildPreviewTabHtml(project, startPageId = null) {
  const pages = getPageAcorns(project.root);
  const navigation = ensureProjectNavigation(project);
  const startId = startPageId && pages.some(p => p.id === startPageId) ? startPageId : pages[0]?.id;
  const closeScript = "<" + "/script>";
  const payload = JSON.stringify({ pages, startId, navigation }).replace(new RegExp("<" + "/script", "gi"), "<\\/script");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>oak Live Preview</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif; background: #ffffff; color: #18181b; min-height: 100vh; width: 100%; overflow-x: hidden; }
    .pv-bar { width: 100%; background: #18181b; color: #f4f4f5; padding: 8px 16px; display: flex; align-items: center; justify-content: space-between; gap: 12px; position: sticky; top: 0; z-index: 100; border-bottom: 1px solid #27272a; }
    .pv-pills { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .pv-pill { border: 1px solid #3f3f46; background: #27272a; color: #e4e4e7; padding: 5px 11px; border-radius: 6px; font-size: 12px; font-weight: 500; cursor: pointer; }
    .pv-pill:hover { background: #3f3f46; }
    .pv-pill.active { background: #2563eb; border-color: #3b82f6; color: #fff; }
    .pv-url { font-size: 12px; color: #a1a1aa; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .pv-stage { position: relative; width: 100%; min-height: calc(100vh - 44px); background: #ffffff; overflow-x: hidden; container-type: inline-size; }
    .pv-toast { position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%); background: #18181b; color: #fff; padding: 9px 18px; border-radius: 999px; font-size: 12.5px; font-weight: 500; box-shadow: 0 10px 28px rgba(0,0,0,0.35); display: none; z-index: 200; }
    .pv-toast.show { display: block; }
  </style>
</head>
<body>
  <div class="pv-bar">
    <div class="pv-pills" id="pv-pills"></div>
    <div class="pv-url" id="pv-url"></div>
  </div>
  <div class="pv-stage" id="pv-stage"></div>
  <div class="pv-toast" id="pv-toast"></div>
  <script>
    const DATA = ${payload};
    let currentPageId = DATA.startId;
    function showToast(msg) {
      const t = document.getElementById("pv-toast");
      t.textContent = msg;
      t.classList.add("show");
      clearTimeout(t._timer);
      t._timer = setTimeout(() => t.classList.remove("show"), 2600);
    }
    function activeVpKey(w) {
      if (w <= 640) return "mobile";
      if (w < 1120) return "normal";
      if (w < 1360) return "wide";
      return "xwide";
    }
    function applyBoxEffects(el, node) {
      if (node.fontFamily) el.style.fontFamily = node.fontFamily;
      if (node.textAlign) el.style.textAlign = node.textAlign;
      if (node.lineHeight) el.style.lineHeight = String(node.lineHeight);
      if (node.letterSpacing) el.style.letterSpacing = node.letterSpacing + "px";
      if (node.borderWidth) el.style.border = node.borderWidth + "px solid " + (node.borderColor || "#cbd5e1");
      if (node.overflow) el.style.overflow = node.overflow;
      const sh = { sm: "0 2px 8px rgba(0,0,0,0.1)", md: "0 8px 20px rgba(0,0,0,0.16)", lg: "0 16px 36px rgba(0,0,0,0.22)" };
      if (node.boxShadow && sh[node.boxShadow]) el.style.boxShadow = sh[node.boxShadow];
    }
    function buildNavNode(el, node, pageW) {
      const menus = DATA.navigation?.menus || [];
      const menu = menus.find(m => m.id === (node.menuId || DATA.navigation?.activeMenuId)) || menus[0] || { brandLabel: "oak Site", orientation: "horizontal", mobileMode: "dots", items: [] };
      const isVertical = menu.orientation === "vertical";
      const isMobile = pageW <= 640;
      el.style.background = node.fill || "#ffffff";
      el.style.color = node.color || "#18181b";
      el.style.borderRadius = (node.radius ?? 8) + "px";
      el.style.border = "1px solid #e2e8f0";
      el.style.display = "flex";
      el.style.flexDirection = isVertical ? "column" : "row";
      el.style.alignItems = isVertical ? "stretch" : "center";
      el.style.justifyContent = isVertical ? "flex-start" : "space-between";
      el.style.padding = isVertical ? "14px 12px" : "0 16px";
      el.style.gap = "12px";

      const brand = document.createElement("strong");
      brand.textContent = menu.brandLabel || "oak Site";
      brand.style.fontSize = "14px";
      el.appendChild(brand);

      const listWrap = document.createElement("div");
      listWrap.style.cssText = "display:flex;flex-direction:" + (isVertical ? "column" : "row") + ";gap:" + (isVertical ? "8px" : "14px") + ";align-items:" + (isVertical ? "flex-start" : "center") + ";flex:1;justify-content:" + (isVertical ? "flex-start" : "center") + ";";
      const items = menu.items || [];
      const shown = (isMobile && !isVertical && menu.mobileMode !== "bottom-tabs") ? items.slice(0, 2) : items;
      shown.forEach(it => {
        const a = document.createElement("a");
        a.textContent = it.label + (it.children && it.children.length ? " ▾" : "");
        a.href = it.href || "#";
        a.style.cssText = "color:inherit;text-decoration:none;font-size:" + (node.fontSize || 13) + "px;font-weight:" + (node.fontWeight || "500") + ";cursor:pointer;";
        a.onclick = (ev) => {
          if (it.linkTo) { ev.preventDefault(); renderPage(it.linkTo); }
        };
        listWrap.appendChild(a);
      });
      if (isMobile && !isVertical && items.length > 2) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = menu.mobileMode === "hamburger" ? "☰" : "⋯";
        btn.style.cssText = "border:1px solid #cbd5e1;background:#fff;border-radius:6px;padding:2px 8px;cursor:pointer;font-weight:700;";
        btn.onclick = () => showToast("Menu: " + items.map(i => i.label).join(" · "));
        listWrap.appendChild(btn);
      }
      el.appendChild(listWrap);

      if (menu.cta && menu.cta.label) {
        const cta = document.createElement("button");
        cta.type = "button";
        cta.textContent = menu.cta.label;
        cta.style.cssText = "background:#2563eb;color:#fff;border:none;border-radius:6px;padding:6px 12px;font-size:12px;font-weight:600;cursor:pointer;";
        cta.onclick = () => { if (menu.cta.linkTo) renderPage(menu.cta.linkTo); else showToast(menu.cta.label); };
        el.appendChild(cta);
      }
    }
    function buildNode(node, box, scaleX, pageW, inFlow = false) {
      if (!node || !box || node.visible === false) return null;
      const el = document.createElement("div");
      if (inFlow) {
        el.style.position = "relative";
        el.style.width = node.sizing?.widthMode === "fill" ? "100%" : (Math.round(box.width) + "px");
        el.style.minHeight = Math.round(box.height) + "px";
      } else {
        el.style.position = "absolute";
        el.style.left = Math.round(box.x) + "px";
        el.style.top = Math.round(box.y) + "px";
        el.style.width = Math.round(box.width) + "px";
        el.style.height = Math.round(box.height) + "px";
      }
      el.style.zIndex = node.zIndex || 1;
      el.style.opacity = node.opacity ?? 1;
      if (node.rotation) el.style.transform = "rotate(" + node.rotation + "deg)";
      if (node.type === "group") {
        el.style.containerType = "inline-size";
        const layout = node.layout || { mode: "freeform", padding: 12, gap: 12, alignItems: "stretch", justifyContent: "flex-start", gridCols: 2 };
        const isFlowContainer = layout.mode && layout.mode !== "freeform" && !(node.children && node.children.length === 1 && node.children[0].type !== "group");
        if (isFlowContainer) {
          if (layout.mode === "grid") {
            el.style.display = "grid";
            el.style.gridTemplateColumns = "repeat(" + (pageW <= 640 ? 1 : (layout.gridCols || 2)) + ", minmax(0, 1fr))";
          } else {
            el.style.display = "flex";
            el.style.flexDirection = layout.mode === "flex-col" ? "column" : "row";
            if (layout.mode === "flex-row") el.style.flexWrap = "wrap";
          }
          el.style.padding = (layout.padding ?? 12) + "px";
          el.style.gap = (layout.gap ?? 12) + "px";
          el.style.alignItems = layout.alignItems || "stretch";
          el.style.justifyContent = layout.justifyContent || "flex-start";
        }
        const bw = node.width || 320;
        const bh = node.height || 180;
        const sx = box.width / bw;
        const sy = box.height / bh;
        (node.children || []).filter(c => c.visible !== false).sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0)).forEach(c => {
          const cx = Math.round((c.x || 0) * sx);
          const cy = Math.round((c.y || 0) * sy);
          const cw = Math.round((c.width || 120) * sx);
          const ch = Math.round((c.height || 32) * sy);
          const child = buildNode(c, { x: cx, y: cy, width: Math.max(12, cw), height: Math.max(4, ch) }, sx, pageW, isFlowContainer);
          if (child) el.appendChild(child);
        });
      } else if (node.type === "nav") {
        buildNavNode(el, node, pageW);
      } else if (node.type === "shape" || node.type === "circle") {
        el.style.background = node.fill || "#e2e8f0";
        el.style.border = node.stroke ? "1px solid " + node.stroke : "none";
        el.style.borderRadius = node.type === "circle" ? "50%" : ((node.radius || 0) + "px");
      } else if (node.type === "line") {
        el.style.height = "2px";
        el.style.background = node.fill || "#cbd5e1";
      } else if (node.type === "heading" || node.type === "text" || node.type === "navlink") {
        el.textContent = node.text || "";
        const fs = Math.max(11, Math.round((node.fontSize || (node.type === "heading" ? 28 : 16)) * Math.min(1.15, Math.max(0.82, scaleX))));
        el.style.fontSize = fs + "px";
        el.style.fontWeight = node.fontWeight || (node.type === "heading" ? "700" : "400");
        el.style.color = node.color || "#18181b";
        el.style.lineHeight = String(node.lineHeight || 1.35);
        if (node.type === "navlink") { el.style.textDecoration = "underline"; el.style.textUnderlineOffset = "4px"; }
      } else if (node.type === "list") {
        const items = (node.text || "Item 1\\nItem 2\\nItem 3").split("\\n").filter(Boolean);
        el.style.fontSize = (node.fontSize || 14) + "px";
        el.style.color = node.color || "#18181b";
        const ul = document.createElement("ul");
        ul.style.cssText = "margin:0;padding-left:20px;";
        items.forEach(it => { const li = document.createElement("li"); li.textContent = it; ul.appendChild(li); });
        el.appendChild(ul);
      } else if (node.type === "quote") {
        el.style.fontSize = (node.fontSize || 16) + "px";
        el.style.color = node.color || "#334155";
        el.style.borderLeft = "3px solid " + (node.fill || "#3b82f6");
        el.style.padding = "6px 12px";
        el.style.fontStyle = "italic";
        el.style.background = "#f8fafc";
        el.textContent = node.text || "";
      } else if (node.type === "code") {
        el.style.fontFamily = "ui-monospace, SFMono-Regular, Menlo, monospace";
        el.style.fontSize = (node.fontSize || 12) + "px";
        el.style.background = "#18181b";
        el.style.color = "#e4e4e7";
        el.style.padding = "8px 10px";
        el.style.borderRadius = (node.radius ?? 6) + "px";
        el.style.whiteSpace = "pre-wrap";
        el.textContent = node.text || "";
      } else if (node.type === "image") {
        el.style.backgroundImage = "url('" + (node.src || "") + "')";
        el.style.backgroundSize = node.objectFit === "contain" ? "contain" : (node.objectFit === "fill" ? "100% 100%" : "cover");
        el.style.backgroundRepeat = "no-repeat";
        el.style.backgroundPosition = "50% 50%";
        el.style.borderRadius = (node.radius || 0) + "px";
        el.style.filter = "brightness(" + (node.brightness ?? 100) + "%) contrast(" + (node.contrast ?? 100) + "%) saturate(" + (node.saturate ?? 100) + "%)";
        if (node.shadow) el.style.boxShadow = "0 12px 28px rgba(0,0,0,0.16)";
      } else if (node.type === "video") {
        el.innerHTML = node.src ? '<video src="' + node.src + '" controls style="width:100%;height:100%;border-radius:' + (node.radius ?? 8) + 'px;"></video>' : '<div style="width:100%;height:100%;background:#09090b;color:#e4e4e7;display:flex;align-items:center;justify-content:center;border-radius:' + (node.radius ?? 8) + 'px;font-size:12px;">Video</div>';
      } else if (node.type === "audio") {
        el.innerHTML = '<audio controls ' + (node.src ? 'src="' + node.src + '"' : '') + ' style="width:100%;"></audio>';
      } else if (node.type === "iframe") {
        el.innerHTML = node.src ? '<iframe src="' + node.src + '" style="width:100%;height:100%;border:1px solid #cbd5e1;border-radius:' + (node.radius ?? 6) + 'px;"></iframe>' : '<div style="width:100%;height:100%;border:1px dashed #94a3b8;display:flex;align-items:center;justify-content:center;color:#64748b;font-size:12px;">Embed</div>';
      } else if (["textbox", "email", "password", "number", "textarea", "date"].includes(node.type)) {
        const isMulti = node.type === "textarea" || (node.height || 40) >= 64;
        const inp = document.createElement(isMulti ? "textarea" : "input");
        if (!isMulti) inp.type = node.type === "textbox" ? "text" : node.type;
        inp.placeholder = node.placeholder || "Type here...";
        if (node.required) inp.required = true;
        if (node.disabled) inp.disabled = true;
        inp.style.cssText = "width:100%;height:100%;box-sizing:border-box;background:#fff;border:1px solid #cbd5e1;border-radius:" + (node.radius ?? 7) + "px;padding:8px 10px;font-size:12px;color:#18181b;font-family:inherit;resize:none;";
        el.appendChild(inp);
      } else if (node.type === "checkbox" || node.type === "radio") {
        const lbl = document.createElement("label");
        lbl.style.cssText = "display:flex;align-items:center;gap:6px;font-size:" + (node.fontSize || 13) + "px;color:" + (node.color || "#18181b") + ";cursor:pointer;";
        const inp = document.createElement("input");
        inp.type = node.type;
        const sp = document.createElement("span");
        sp.textContent = node.text || "Option";
        lbl.append(inp, sp);
        el.appendChild(lbl);
      } else if (node.type === "select") {
        const sel = document.createElement("select");
        sel.style.cssText = "width:100%;height:100%;border:1px solid #cbd5e1;border-radius:" + (node.radius ?? 7) + "px;padding:0 8px;font-size:12px;background:#fff;";
        const opt = document.createElement("option");
        opt.textContent = node.text || "Select option...";
        sel.appendChild(opt);
        el.appendChild(sel);
      } else if (node.type === "range") {
        el.innerHTML = '<input type="range" style="width:100%;" />';
      } else if (node.type === "button") {
        const btn = document.createElement("button");
        btn.textContent = node.text || "Button";
        btn.style.cssText = "width:100%;height:100%;border:none;cursor:pointer;background:" + (node.fill || "#2563eb") + ";color:" + (node.color || "#fff") + ";border-radius:" + (node.radius ?? 8) + "px;font-size:" + (node.fontSize || 13) + "px;font-weight:600;font-family:inherit;";
        if (!node.linkTo) {
          btn.onclick = (e) => {
            e.stopPropagation();
            document.getElementById("pv-stage").querySelectorAll("input, textarea").forEach(i => i.value = "");
            showToast("Form submitted!");
          };
        }
        el.appendChild(btn);
      } else if (node.type === "table") {
        el.style.background = "#fff"; el.style.border = "1px solid #cbd5e1"; el.style.borderRadius = "6px"; el.style.overflow = "auto";
        const cols = node.columns || ["Col 1", "Col 2", "Col 3"];
        const rows = node.rows || [["Cell", "Cell", "Cell"]];
        el.innerHTML = '<table style="width:100%;height:100%;border-collapse:collapse;font-size:12px;color:#334155;"><tr>' + cols.map(h => '<th style="border:1px solid #e2e8f0;background:#f8fafc;padding:6px 10px;text-align:left;">' + h + '</th>').join("") + '</tr>' + rows.map(r => '<tr>' + r.map(cell => '<td style="border:1px solid #e2e8f0;padding:6px 10px;">' + cell + '</td>').join("") + '</tr>').join("") + '</table>';
      }
      applyBoxEffects(el, node);
      if (node.linkTo) {
        el.style.cursor = "pointer";
        el.onclick = (e) => { e.stopPropagation(); renderPage(node.linkTo); };
      }
      return el;
    }
    function layoutPageAcorns(page, pageW) {
      const vpKey = activeVpKey(pageW);
      const viewAcorn = (page.children || []).find(v => v.viewKey === vpKey) || (page.children || []).find(v => v.viewKey === "normal") || page;
      const baseW = viewAcorn.width || 960;
      const visible = (viewAcorn.children || []).filter(c => c.visible !== false).sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
      return visible.map(c => {
        const isEdge = (c.x || 0) <= 14 && (c.width || 0) >= baseW - 28;
        if (isEdge) {
          return { node: c, box: { x: 0, y: c.y || 0, width: pageW, height: c.height || 64 } };
        }
        if (pageW !== baseW) {
          const sx = pageW / baseW;
          return { node: c, box: { x: Math.round((c.x || 0) * sx), y: c.y || 0, width: Math.min(pageW - 16, Math.round((c.width || 120) * sx)), height: c.height || 32 } };
        }
        return { node: c, box: { x: c.x || 0, y: c.y || 0, width: c.width || 120, height: c.height || 32 } };
      });
    }
    function renderPage(pageId) {
      const page = DATA.pages.find(p => p.id === pageId) || DATA.pages[0];
      if (!page) return;
      currentPageId = page.id;
      document.title = page.name + " — oak Preview";
      const pills = document.getElementById("pv-pills");
      pills.innerHTML = "";
      DATA.pages.forEach(p => {
        const b = document.createElement("button");
        b.className = "pv-pill" + (p.id === page.id ? " active" : "");
        b.textContent = p.name;
        b.onclick = () => { renderPage(p.id); window.scrollTo({ top: 0, behavior: "smooth" }); };
        pills.appendChild(b);
      });
      const stage = document.getElementById("pv-stage");
      const pageW = stage.clientWidth || document.documentElement.clientWidth || window.innerWidth;
      document.getElementById("pv-url").textContent = "my-site.oak.app/" + page.name.toLowerCase().replace(/\\s+/g, "-") + " · 100% (" + pageW + "px)";
      stage.innerHTML = "";
      const placed = layoutPageAcorns(page, pageW);
      let maxBottom = page.height || 540;
      placed.forEach(({ node, box }) => {
        maxBottom = Math.max(maxBottom, box.y + box.height + 40);
        const dom = buildNode(node, box, box.width / Math.max(1, node.width || 120), pageW, false);
        if (dom) stage.appendChild(dom);
      });
      stage.style.height = maxBottom + "px";
    }
    window.addEventListener("resize", () => renderPage(currentPageId));
    renderPage(DATA.startId);
  ${closeScript}
</body>
</html>`;
}
