import { compileProject } from "./index.js";

function inlineDocForSrcdoc(html, css, js, assets) {
  let resolvedCss = css;
  let resolvedHtml = html;
  for (const asset of assets || []) {
    if (asset.path && asset.dataUri) {
      resolvedCss = resolvedCss.split(asset.path).join(asset.dataUri);
      resolvedHtml = resolvedHtml.split(asset.path).join(asset.dataUri);
    }
  }
  const safeCss = resolvedCss.replace(/<\/style/gi, "<\\/style");
  const bridgeJs = [
    js,
    "document.addEventListener('click', function (e) {",
    "  var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;",
    "  if (!a || a.hasAttribute('download')) return;",
    "  var href = a.getAttribute('href') || '';",
    "  if (!href || href.startsWith('#') || /^(https?:|mailto:|tel:|data:)/i.test(href)) return;",
    "  e.preventDefault();",
    "  window.parent.postMessage({ type: 'oak-preview-nav', href: href }, '*');",
    "});"
  ].join("\n");
  const safeJs = bridgeJs.replace(new RegExp("<" + "/script", "gi"), "<\\/script");

  resolvedHtml = resolvedHtml.replace(
    '<link rel="stylesheet" href="styles.css" />',
    () => `<style>\n${safeCss}\n  </style>`
  );
  resolvedHtml = resolvedHtml.replace(
    '<script defer src="oak.js"></script>',
    () => `<script>\n${safeJs}\n  <` + `/script>`
  );
  return resolvedHtml;
}

/**
 * Build a self-contained HTML string for the live new-tab PREVIEW window,
 * rendering the exact compiled HTML/CSS/JS output from `compileProject(project)`
 * inside a sandboxed `<iframe srcdoc>`.
 */
export function buildPreviewTabHtml(project, startPageId = null) {
  const { ir, pages, css, js, assets } = compileProject(project);
  const startId = startPageId && pages.some(p => p.id === startPageId) ? startPageId : pages[0]?.id;
  const irPageById = new Map((ir.pages || []).map(p => [p.id, p]));

  const compiledPages = pages.map((page) => {
    const irPage = irPageById.get(page.id);
    return {
      id: page.id,
      name: irPage?.name || page.slug,
      filename: page.filename,
      emptyViews: irPage?.emptyViews || {},
      srcdoc: inlineDocForSrcdoc(page.html, css, js, assets)
    };
  });

  const payload = JSON.stringify({
    pages: compiledPages,
    startId,
    fontsHref: ir.googleFontsHref || ""
  }).replace(new RegExp("<" + "/script", "gi"), "<\\/script");

  const closeScript = "<" + "/script>";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>oak Live Preview</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif; background: #09090b; color: #f4f4f5; min-height: 100dvh; display: flex; flex-direction: column; }
    .pv-bar { width: 100%; background: #18181b; color: #f4f4f5; padding: 8px 16px; display: flex; align-items: center; justify-content: space-between; gap: 12px; position: sticky; top: 0; z-index: 100; border-bottom: 1px solid #27272a; flex-wrap: wrap; }
    .pv-pills, .pv-vp-bar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .pv-pill, .pv-vp-btn { border: 1px solid #3f3f46; background: #27272a; color: #e4e4e7; padding: 5px 11px; border-radius: 6px; font-size: 12px; font-weight: 500; cursor: pointer; }
    .pv-pill:hover, .pv-vp-btn:hover { background: #3f3f46; }
    .pv-pill.active, .pv-vp-btn.active { background: #2563eb; border-color: #3b82f6; color: #fff; }
    .pv-url { font-size: 12px; color: #a1a1aa; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .pv-fallback { display: none; align-items: center; justify-content: space-between; gap: 10px; background: #fef9c3; color: #713f12; border-bottom: 1px solid #fde047; padding: 6px 16px; font-size: 12px; }
    .pv-fallback.show { display: flex; }
    .pv-frame-wrap { flex: 1; display: flex; justify-content: center; background: #121216; padding: 0; min-height: calc(100dvh - 46px); }
    .pv-frame { border: none; width: 100%; min-height: calc(100dvh - 46px); background: #ffffff; transition: width 0.2s ease; }
  </style>
</head>
<body>
  <div class="pv-bar">
    <div class="pv-pills" id="pv-pills"></div>
    <div class="pv-vp-bar" id="pv-vp-bar">
      <button type="button" class="pv-vp-btn active" data-vp="auto">Auto (100%)</button>
      <button type="button" class="pv-vp-btn" data-vp="390">Mobile (390)</button>
      <button type="button" class="pv-vp-btn" data-vp="960">Normal (960)</button>
      <button type="button" class="pv-vp-btn" data-vp="1280">Wide (1280)</button>
      <button type="button" class="pv-vp-btn" data-vp="1440">XWide (1440)</button>
    </div>
    <div class="pv-url" id="pv-url">oak preview</div>
  </div>
  <div class="pv-fallback" id="pv-fallback">
    <span id="pv-fallback-msg">Notice: active viewport falls back to Normal layout.</span>
    <button type="button" id="pv-fallback-close" style="background:none;border:none;font-weight:700;cursor:pointer;color:inherit;">Dismiss</button>
  </div>
  <div class="pv-frame-wrap">
    <iframe id="pv-frame" class="pv-frame" sandbox="allow-scripts allow-forms allow-modals allow-popups" title="oak Compiled Preview"></iframe>
  </div>
  <script>
    const PREVIEW_DATA = ${payload};
    let currentPageId = PREVIEW_DATA.startId;
    let forcedWidth = null;
    let dismissedFallback = false;

    function activeVpKey(w) {
      if (w <= 640) return "mobile";
      if (w < 1120) return "normal";
      if (w < 1360) return "wide";
      return "xwide";
    }

    function updateFallbackBanner(page) {
      const frame = document.getElementById("pv-frame");
      const w = forcedWidth || frame.clientWidth || document.documentElement.clientWidth || window.innerWidth;
      const vpKey = activeVpKey(w);
      const fellBackFrom = (vpKey !== "normal" && page.emptyViews && page.emptyViews[vpKey]) ? vpKey : null;
      const fbBanner = document.getElementById("pv-fallback");
      if (fellBackFrom && !dismissedFallback) {
        document.getElementById("pv-fallback-msg").textContent = "Showing Normal layout because " + fellBackFrom + " VIEW has no synced Acorns yet.";
        fbBanner.classList.add("show");
      } else {
        fbBanner.classList.remove("show");
      }
      document.getElementById("pv-url").textContent = "oak-preview/" + page.filename + " · " + w + "px (" + vpKey + ")";
    }

    function renderPage(pageId) {
      const page = PREVIEW_DATA.pages.find(p => p.id === pageId) || PREVIEW_DATA.pages[0];
      if (!page) return;
      currentPageId = page.id;
      document.title = page.name + " — oak Live Preview";

      const pills = document.getElementById("pv-pills");
      pills.innerHTML = "";
      PREVIEW_DATA.pages.forEach(p => {
        const b = document.createElement("button");
        b.className = "pv-pill" + (p.id === page.id ? " active" : "");
        b.textContent = p.name;
        b.onclick = () => renderPage(p.id);
        pills.appendChild(b);
      });

      const frame = document.getElementById("pv-frame");
      frame.style.width = forcedWidth ? (forcedWidth + "px") : "100%";
      frame.srcdoc = page.srcdoc;
      updateFallbackBanner(page);
    }

    document.querySelectorAll(".pv-vp-btn").forEach(btn => {
      btn.onclick = () => {
        document.querySelectorAll(".pv-vp-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        const val = btn.getAttribute("data-vp");
        forcedWidth = val === "auto" ? null : Number(val);
        const frame = document.getElementById("pv-frame");
        frame.style.width = forcedWidth ? (forcedWidth + "px") : "100%";
        const cur = PREVIEW_DATA.pages.find(p => p.id === currentPageId) || PREVIEW_DATA.pages[0];
        if (cur) updateFallbackBanner(cur);
      };
    });

    document.getElementById("pv-fallback-close").onclick = () => {
      dismissedFallback = true;
      document.getElementById("pv-fallback").classList.remove("show");
    };

    window.addEventListener("message", (ev) => {
      if (ev.data && ev.data.type === "oak-preview-nav") {
        const target = PREVIEW_DATA.pages.find(p => p.filename === ev.data.href);
        if (target) renderPage(target.id);
      }
    });

    window.addEventListener("resize", () => {
      const cur = PREVIEW_DATA.pages.find(p => p.id === currentPageId) || PREVIEW_DATA.pages[0];
      if (cur) updateFallbackBanner(cur);
    });

    renderPage(PREVIEW_DATA.startId);
  ${closeScript}
</body>
</html>`;
}
