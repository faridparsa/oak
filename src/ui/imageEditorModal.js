/**
 * Local-first HTML5 <canvas> Modal Image Editor and pure image math helpers.
 */

export function parseAspectPreset(preset = "free") {
  const map = { "1:1": 1, "16:9": 16 / 9, "4:3": 4 / 3, "3:2": 3 / 2, "9:16": 9 / 16 };
  return map[preset] || 0;
}

/** Calculate a centered crop rect matching `preset` inside `imgW x imgH`. */
export function calcAspectCropRect(imgW, imgH, preset = "free") {
  const w = Math.max(1, Math.round(imgW));
  const h = Math.max(1, Math.round(imgH));
  const ar = typeof preset === "number" ? preset : parseAspectPreset(preset);
  if (!ar || ar <= 0) return { x: 0, y: 0, width: w, height: h };
  let cw = w;
  let ch = Math.round(cw / ar);
  if (ch > h) {
    ch = h;
    cw = Math.round(ch * ar);
  }
  cw = Math.max(1, Math.min(w, cw));
  ch = Math.max(1, Math.min(h, ch));
  return {
    x: Math.round((w - cw) / 2),
    y: Math.round((h - ch) / 2),
    width: cw,
    height: ch
  };
}

/** Clamp `{ x, y, width, height }` inside image bounds `[0..imgW, 0..imgH]` respecting optional `aspectRatio`. */
export function clampCropRect(rect, imgW, imgH, aspectRatio = 0) {
  const W = Math.max(1, Math.round(imgW));
  const H = Math.max(1, Math.round(imgH));
  let x = Math.max(0, Math.round(rect?.x || 0));
  let y = Math.max(0, Math.round(rect?.y || 0));
  let width = Math.max(4, Math.min(W, Math.round(rect?.width || W)));
  let height = Math.max(4, Math.min(H, Math.round(rect?.height || H)));

  if (aspectRatio > 0) {
    height = Math.max(4, Math.round(width / aspectRatio));
    if (height > H) {
      height = H;
      width = Math.max(4, Math.round(height * aspectRatio));
    }
    if (width > W) {
      width = W;
      height = Math.max(4, Math.round(width / aspectRatio));
    }
  }

  if (x + width > W) x = Math.max(0, W - width);
  if (y + height > H) y = Math.max(0, H - height);
  return { x, y, width, height };
}

/** Estimate decoded binary byte size of a `data:` URI (accounting for base64 padding). */
export function estimateDataUriBytes(dataUri) {
  const s = String(dataUri || "");
  const commaIdx = s.indexOf(",");
  if (commaIdx === -1) return s.length;
  const header = s.slice(0, commaIdx);
  const payload = s.slice(commaIdx + 1);
  if (/;base64/i.test(header)) {
    const clean = payload.replace(/\s+/g, "");
    let pad = 0;
    if (clean.endsWith("==")) pad = 2;
    else if (clean.endsWith("=")) pad = 1;
    return Math.max(0, Math.floor((clean.length * 3) / 4) - pad);
  }
  return decodeURIComponent(payload).length;
}

export function formatByteSize(bytes) {
  const b = Math.max(0, Number(bytes) || 0);
  if (b < 1024) return `${b} B`;
  const kb = b / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

/**
 * Iterative BFS flood-fill transparency mask on an RGBA `Uint8ClampedArray` from `(seedX, seedY)`.
 * Returns a new `Uint8ClampedArray` with matched region alpha set to `0` and optional `featherPx` edge soften.
 */
export function applyColorToleranceMask(rgbaData, width, height, seedX, seedY, tolerance = 25, featherPx = 0) {
  const W = Math.max(1, Math.round(width));
  const H = Math.max(1, Math.round(height));
  const out = new Uint8ClampedArray(rgbaData);
  const sx = Math.max(0, Math.min(W - 1, Math.round(seedX)));
  const sy = Math.max(0, Math.min(H - 1, Math.round(seedY)));
  const sIdx = (sy * W + sx) * 4;
  const sr = out[sIdx];
  const sg = out[sIdx + 1];
  const sb = out[sIdx + 2];

  const maxDistSq = Math.pow((Math.max(0, Math.min(100, Number(tolerance) || 0)) / 100) * 442, 2);
  const visited = new Uint8Array(W * H);
  const masked = new Uint8Array(W * H);
  const stack = [sy * W + sx];
  visited[sy * W + sx] = 1;

  while (stack.length > 0) {
    const p = stack.pop();
    const i = p * 4;
    if (out[i + 3] === 0) continue;
    const dr = out[i] - sr;
    const dg = out[i + 1] - sg;
    const db = out[i + 2] - sb;
    if ((dr * dr + dg * dg + db * db) > maxDistSq) continue;

    out[i + 3] = 0;
    masked[p] = 1;

    const px = p % W;
    const py = (p - px) / W;
    if (px > 0 && !visited[p - 1]) { visited[p - 1] = 1; stack.push(p - 1); }
    if (px < W - 1 && !visited[p + 1]) { visited[p + 1] = 1; stack.push(p + 1); }
    if (py > 0 && !visited[p - W]) { visited[p - W] = 1; stack.push(p - W); }
    if (py < H - 1 && !visited[p + W]) { visited[p + W] = 1; stack.push(p + W); }
  }

  const feather = Math.max(0, Math.min(5, Math.round(featherPx)));
  if (feather > 0) {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = y * W + x;
        if (masked[idx]) continue;
        let minDist = feather + 1;
        for (let oy = -feather; oy <= feather; oy++) {
          const ny = y + oy;
          if (ny < 0 || ny >= H) continue;
          for (let ox = -feather; ox <= feather; ox++) {
            const nx = x + ox;
            if (nx < 0 || nx >= W) continue;
            if (masked[ny * W + nx]) {
              const d = Math.hypot(ox, oy);
              if (d < minDist) minDist = d;
            }
          }
        }
        if (minDist <= feather) {
          const factor = minDist / (feather + 1);
          out[idx * 4 + 3] = Math.round(out[idx * 4 + 3] * factor);
        }
      }
    }
  }

  return out;
}

/**
 * Sample surrounding ring pixels and blend over interior `(cx, cy)` circle (`radius`).
 */
export function applySpotHealBrush(rgbaData, width, height, cx, cy, radius = 8) {
  const W = Math.max(1, Math.round(width));
  const H = Math.max(1, Math.round(height));
  const out = new Uint8ClampedArray(rgbaData);
  const r = Math.max(1, Math.round(radius));
  const outerR = Math.round(r * 1.75) + 1;

  const minX = Math.max(0, Math.round(cx - outerR));
  const maxX = Math.min(W - 1, Math.round(cx + outerR));
  const minY = Math.max(0, Math.round(cy - outerR));
  const maxY = Math.min(H - 1, Math.round(cy + outerR));

  const ringPixels = [];
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > r && d <= outerR) {
        const i = (y * W + x) * 4;
        if (out[i + 3] > 10) {
          ringPixels.push({ x, y, r: out[i], g: out[i + 1], b: out[i + 2] });
        }
      }
    }
  }
  if (ringPixels.length === 0) return out;

  for (let y = Math.max(0, Math.round(cy - r)); y <= Math.min(H - 1, Math.round(cy + r)); y++) {
    for (let x = Math.max(0, Math.round(cx - r)); x <= Math.min(W - 1, Math.round(cx + r)); x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > r) continue;
      let wSum = 0;
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      for (const sp of ringPixels) {
        const w = 1 / Math.max(1, Math.pow(Math.hypot(x - sp.x, y - sp.y), 2));
        wSum += w;
        rSum += sp.r * w;
        gSum += sp.g * w;
        bSum += sp.b * w;
      }
      const alpha = Math.max(0.25, 1 - (d / (r + 0.5)) * 0.6);
      const i = (y * W + x) * 4;
      out[i] = Math.round(out[i] * (1 - alpha) + (rSum / wSum) * alpha);
      out[i + 1] = Math.round(out[i + 1] * (1 - alpha) + (gSum / wSum) * alpha);
      out[i + 2] = Math.round(out[i + 2] * (1 - alpha) + (bSum / wSum) * alpha);
    }
  }
  return out;
}

/** Histogram 1%–99% luminance stretch (Auto-Enhance). */
export function computeAutoEnhance(rgbaData) {
  const out = new Uint8ClampedArray(rgbaData);
  const hist = new Uint32Array(256);
  let total = 0;
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] < 8) continue;
    const lum = Math.round(0.299 * out[i] + 0.587 * out[i + 1] + 0.114 * out[i + 2]);
    hist[Math.max(0, Math.min(255, lum))] += 1;
    total += 1;
  }
  if (total === 0) return out;
  const lowThresh = total * 0.01;
  const highThresh = total * 0.99;
  let acc = 0;
  let lo = 0;
  let hi = 255;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= lowThresh) { lo = v; break; }
  }
  acc = 0;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= highThresh) { hi = v; break; }
  }
  const span = Math.max(16, hi - lo);
  const scale = 255 / span;
  for (let i = 0; i < out.length; i += 4) {
    out[i] = Math.max(0, Math.min(255, Math.round((out[i] - lo) * scale)));
    out[i + 1] = Math.max(0, Math.min(255, Math.round((out[i + 1] - lo) * scale)));
    out[i + 2] = Math.max(0, Math.min(255, Math.round((out[i + 2] - lo) * scale)));
  }
  return out;
}

/**
 * Open the full offline HTML5 <canvas> Image Editor modal.
 */
export function openImageEditorModal({ src = "", title = "Image", radius = 0, boxShadow = "none", onApply }) {
  const modal = document.getElementById("image-editor-modal");
  if (!modal) return;

  const state = {
    tool: "view", // view | crop | bg-remove | restore | heal
    aspect: "free",
    cropRect: { x: 0, y: 0, width: 100, height: 100 },
    targetW: 400,
    targetH: 300,
    lockAspect: true,
    straightenDeg: 0,
    rot90Steps: 0,
    flipH: false,
    flipV: false,
    brightness: 100,
    contrast: 100,
    saturate: 100,
    blurPx: 0,
    vignette: 0,
    bakeRadius: Number(radius || 0),
    bakeShadow: boxShadow && boxShadow !== "none",
    syncEffectsToAcorn: false,
    tolerance: 28,
    featherPx: 1,
    brushSize: 12,
    mime: "image/webp",
    quality: 88,
    corsBlocked: false,
    loaded: false,
    undoStack: [],
    redoStack: []
  };

  modal.innerHTML = `
    <div class="modal image-editor-shell">
      <div class="panel-header" style="margin-bottom:0;">
        <h3>Image Studio &middot; ${title.replace(/</g, "&lt;")}</h3>
        <div style="display:flex;align-items:center;gap:6px;">
          <span id="ie-size-badge" class="doc-badge">Loading...</span>
          <button type="button" class="btn" id="ie-undo" disabled>Undo</button>
          <button type="button" class="btn" id="ie-reset">Reset</button>
          <button type="button" class="btn" id="ie-cancel">Cancel</button>
          <button type="button" class="btn primary" id="ie-apply">Save Image</button>
        </div>
      </div>

      <div id="ie-cors-banner" class="nav-warn-badge" style="display:none;margin:0;"></div>

      <div class="ie-workspace">
        <div class="ie-tools">
          <button type="button" class="btn active" data-ie-tool="view">Select / View</button>
          <button type="button" class="btn" data-ie-tool="crop">Crop Frame</button>
          <button type="button" class="btn" data-ie-tool="bg-remove">BG Remover</button>
          <button type="button" class="btn" data-ie-tool="restore">Restore Brush</button>
          <button type="button" class="btn" data-ie-tool="heal">Spot Heal</button>
          <div style="height:1px;background:var(--border);margin:4px 0;"></div>
          <button type="button" class="btn" id="ie-auto-enhance">Auto-Enhance</button>
          <button type="button" class="btn" id="ie-rot-90">Rotate 90&deg;</button>
          <button type="button" class="btn" id="ie-flip-h">Flip H</button>
          <button type="button" class="btn" id="ie-flip-v">Flip V</button>
        </div>

        <div class="ie-stage-wrap" id="ie-stage-wrap">
          <div class="ie-canvas-box">
            <canvas id="ie-preview-canvas"></canvas>
            <div id="ie-crop-overlay" class="ie-crop-overlay" style="display:none;">
              <div class="ie-crop-handle nw" data-ch="nw"></div>
              <div class="ie-crop-handle ne" data-ch="ne"></div>
              <div class="ie-crop-handle sw" data-ch="sw"></div>
              <div class="ie-crop-handle se" data-ch="se"></div>
            </div>
          </div>
          <div class="ie-crop-bar" id="ie-crop-bar" style="display:none;">
            <span>Aspect:</span>
            ${["free", "1:1", "16:9", "4:3", "3:2", "9:16"].map(ar =>
              `<button type="button" class="btn ${ar === "free" ? "active" : ""}" data-ie-ar="${ar}" style="padding:2px 6px;font-size:10px;">${ar}</button>`
            ).join("")}
            <button type="button" class="btn primary" id="ie-apply-crop" style="padding:2px 8px;font-size:10.5px;">Apply Crop</button>
          </div>
        </div>

        <div class="ie-controls">
          <div class="prop-grid">
            <div class="prop-field"><label>Width (px)</label><input type="number" id="ie-w" min="16"></div>
            <div class="prop-field"><label>Height (px)</label><input type="number" id="ie-h" min="16"></div>
            <label class="prop-check" style="grid-column:span 2;"><input type="checkbox" id="ie-lock-ar" checked> Lock Aspect Ratio</label>
            <div class="prop-field" style="grid-column:span 2;"><label>Straighten (<span id="ie-rot-lbl">0</span>&deg;)</label><input type="range" id="ie-straighten" min="-45" max="45" value="0"></div>
          </div>

          <div class="clr-divider"></div>
          <div class="clr-sub">Adjustments &amp; Effects</div>
          <div class="prop-grid">
            <div class="prop-field"><label>Brightness (<span id="ie-b-lbl">100</span>%)</label><input type="range" id="ie-bright" min="50" max="160" value="100"></div>
            <div class="prop-field"><label>Contrast (<span id="ie-c-lbl">100</span>%)</label><input type="range" id="ie-contrast" min="50" max="160" value="100"></div>
            <div class="prop-field"><label>Saturate (<span id="ie-s-lbl">100</span>%)</label><input type="range" id="ie-sat" min="0" max="200" value="100"></div>
            <div class="prop-field"><label>Blur (<span id="ie-bl-lbl">0</span>px)</label><input type="range" id="ie-blur" min="0" max="12" value="0"></div>
            <div class="prop-field"><label>Vignette (<span id="ie-vig-lbl">0</span>%)</label><input type="range" id="ie-vig" min="0" max="100" value="0"></div>
            <div class="prop-field"><label>Corners (<span id="ie-rad-lbl">${state.bakeRadius}</span>px)</label><input type="range" id="ie-rad" min="0" max="64" value="${state.bakeRadius}"></div>
            <label class="prop-check"><input type="checkbox" id="ie-bake-shadow" ${state.bakeShadow ? "checked" : ""}> Drop Shadow</label>
            <label class="prop-check"><input type="checkbox" id="ie-sync-acorn"> Also style Acorn</label>
          </div>

          <div class="clr-divider"></div>
          <div class="clr-sub">Cleanup &amp; Brushes</div>
          <div class="prop-grid">
            <div class="prop-field"><label>BG Tolerance (<span id="ie-tol-lbl">28</span>)</label><input type="range" id="ie-tol" min="1" max="100" value="28"></div>
            <div class="prop-field"><label>Feather (<span id="ie-fea-lbl">1</span>px)</label><input type="range" id="ie-fea" min="0" max="5" value="1"></div>
            <div class="prop-field" style="grid-column:span 2;"><label>Brush Size (<span id="ie-br-lbl">12</span>px)</label><input type="range" id="ie-brush" min="4" max="40" value="12"></div>
          </div>

          <div class="clr-divider"></div>
          <div class="clr-sub">Export Optimization</div>
          <div class="prop-grid">
            <div class="prop-field">
              <label>Format</label>
              <select id="ie-fmt">
                <option value="image/webp" selected>WebP (Smallest)</option>
                <option value="image/png">PNG (Transparent)</option>
                <option value="image/jpeg">JPEG</option>
              </select>
            </div>
            <div class="prop-field"><label>Quality (<span id="ie-q-lbl">88</span>%)</label><input type="range" id="ie-q" min="10" max="100" value="88"></div>
          </div>
        </div>
      </div>
    </div>
  `;

  modal.classList.add("open");

  // Offscreen base working canvas (stores cropped / pixel-painted bitmap) and original backup for Restore brush
  const workCanvas = document.createElement("canvas");
  const workCtx = workCanvas.getContext("2d", { willReadFrequently: true });
  const origCanvas = document.createElement("canvas");
  const origCtx = origCanvas.getContext("2d", { willReadFrequently: true });
  const previewCanvas = modal.querySelector("#ie-preview-canvas");
  const previewCtx = previewCanvas.getContext("2d", { willReadFrequently: true });
  const cropOverlay = modal.querySelector("#ie-crop-overlay");
  const cropBar = modal.querySelector("#ie-crop-bar");
  const sizeBadge = modal.querySelector("#ie-size-badge");
  const corsBanner = modal.querySelector("#ie-cors-banner");
  const undoBtn = modal.querySelector("#ie-undo");

  const closeModal = () => {
    modal.classList.remove("open");
    modal.innerHTML = "";
  };

  const pushUndo = () => {
    if (!workCanvas.width || !workCanvas.height) return;
    try {
      state.undoStack.push({
        w: workCanvas.width,
        h: workCanvas.height,
        data: workCtx.getImageData(0, 0, workCanvas.width, workCanvas.height)
      });
      if (state.undoStack.length > 15) state.undoStack.shift();
      undoBtn.disabled = false;
    } catch {
      state.corsBlocked = true;
    }
  };

  const drawCompositeToCanvas = (targetCanvas) => {
    const outW = Math.max(16, Math.round(state.targetW || workCanvas.width));
    const outH = Math.max(16, Math.round(state.targetH || workCanvas.height));
    targetCanvas.width = outW;
    targetCanvas.height = outH;
    const ctx = targetCanvas.getContext("2d");
    ctx.clearRect(0, 0, outW, outH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    ctx.save();
    if (state.bakeRadius > 0) {
      const r = Math.min(state.bakeRadius, outW / 2, outH / 2);
      ctx.beginPath();
      ctx.moveTo(r, 0);
      ctx.arcTo(outW, 0, outW, outH, r);
      ctx.arcTo(outW, outH, 0, outH, r);
      ctx.arcTo(0, outH, 0, 0, r);
      ctx.arcTo(0, 0, outW, 0, r);
      ctx.closePath();
      ctx.clip();
    }

    ctx.filter = `brightness(${state.brightness}%) contrast(${state.contrast}%) saturate(${state.saturate}%) blur(${state.blurPx}px)`;
    ctx.translate(outW / 2, outH / 2);
    const totalRad = ((state.rot90Steps * 90 + state.straightenDeg) * Math.PI) / 180;
    ctx.rotate(totalRad);
    ctx.scale(state.flipH ? -1 : 1, state.flipV ? -1 : 1);
    const swap = Math.abs(state.rot90Steps % 2) === 1;
    const drawW = swap ? outH : outW;
    const drawH = swap ? outW : outH;
    ctx.drawImage(workCanvas, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    if (state.vignette > 0) {
      const g = ctx.createRadialGradient(outW / 2, outH / 2, Math.min(outW, outH) * 0.28, outW / 2, outH / 2, Math.max(outW, outH) * 0.72);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, `rgba(0,0,0,${(state.vignette / 100) * 0.78})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, outW, outH);
    }
  };

  const refreshSizeReadout = () => {
    if (!state.loaded) return;
    if (state.corsBlocked) {
      sizeBadge.textContent = "Remote CORS Restricted";
      return;
    }
    try {
      const url = previewCanvas.toDataURL(state.mime, state.quality / 100);
      sizeBadge.textContent = `${previewCanvas.width}×${previewCanvas.height} · ${formatByteSize(estimateDataUriBytes(url))}`;
    } catch {
      state.corsBlocked = true;
      corsBanner.style.display = "block";
      corsBanner.textContent = "Remote image URL blocks cross-origin pixel access. Use 'Upload / Replace' with a local file to edit pixels cleanly.";
      sizeBadge.textContent = "CORS Restricted";
    }
  };

  const renderPreview = () => {
    if (!state.loaded) return;
    drawCompositeToCanvas(previewCanvas);
    previewCanvas.style.boxShadow = state.bakeShadow ? "0 12px 28px rgba(0,0,0,0.45)" : "none";
    syncCropOverlayDom();
    refreshSizeReadout();
  };

  const syncCropOverlayDom = () => {
    if (state.tool !== "crop" || !state.loaded) {
      cropOverlay.style.display = "none";
      cropBar.style.display = "none";
      return;
    }
    cropOverlay.style.display = "block";
    cropBar.style.display = "flex";
    const scaleX = previewCanvas.clientWidth / Math.max(1, previewCanvas.width);
    const scaleY = previewCanvas.clientHeight / Math.max(1, previewCanvas.height);
    cropOverlay.style.left = Math.round(state.cropRect.x * scaleX) + "px";
    cropOverlay.style.top = Math.round(state.cropRect.y * scaleY) + "px";
    cropOverlay.style.width = Math.max(8, Math.round(state.cropRect.width * scaleX)) + "px";
    cropOverlay.style.height = Math.max(8, Math.round(state.cropRect.height * scaleY)) + "px";
  };

  const setTool = (t) => {
    state.tool = t;
    modal.querySelectorAll("[data-ie-tool]").forEach(b => b.classList.toggle("active", b.dataset.ieTool === t));
    if (t === "crop" && state.loaded) {
      state.cropRect = calcAspectCropRect(previewCanvas.width, previewCanvas.height, state.aspect);
    }
    syncCropOverlayDom();
  };

  // Load image
  const img = new Image();
  if (!String(src || "").startsWith("data:")) {
    img.crossOrigin = "anonymous";
  }
  img.onload = () => {
    state.loaded = true;
    const nw = Math.max(16, img.naturalWidth || 400);
    const nh = Math.max(16, img.naturalHeight || 300);
    workCanvas.width = nw;
    workCanvas.height = nh;
    origCanvas.width = nw;
    origCanvas.height = nh;
    workCtx.drawImage(img, 0, 0, nw, nh);
    origCtx.drawImage(img, 0, 0, nw, nh);
    state.targetW = nw;
    state.targetH = nh;
    state.cropRect = { x: 0, y: 0, width: nw, height: nh };
    modal.querySelector("#ie-w").value = String(nw);
    modal.querySelector("#ie-h").value = String(nh);
    renderPreview();
  };
  img.onerror = () => {
    corsBanner.style.display = "block";
    corsBanner.textContent = "Could not load image with CORS pixel access. Click Cancel and use 'Upload / Replace' to load a local image file.";
    sizeBadge.textContent = "Load Failed";
  };
  img.src = src || "";

  // Wire controls
  modal.querySelectorAll("[data-ie-tool]").forEach(btn => {
    btn.onclick = () => setTool(btn.dataset.ieTool);
  });

  modal.querySelectorAll("[data-ie-ar]").forEach(btn => {
    btn.onclick = () => {
      state.aspect = btn.dataset.ieAr;
      modal.querySelectorAll("[data-ie-ar]").forEach(b => b.classList.toggle("active", b.dataset.ieAr === state.aspect));
      state.cropRect = calcAspectCropRect(previewCanvas.width, previewCanvas.height, state.aspect);
      syncCropOverlayDom();
    };
  });

  modal.querySelector("#ie-apply-crop").onclick = () => {
    if (!state.loaded || state.corsBlocked) return;
    pushUndo();
    const { x, y, width, height } = clampCropRect(state.cropRect, previewCanvas.width, previewCanvas.height);
    const tmp = document.createElement("canvas");
    tmp.width = width;
    tmp.height = height;
    tmp.getContext("2d").drawImage(workCanvas, Math.round((x / previewCanvas.width) * workCanvas.width), Math.round((y / previewCanvas.height) * workCanvas.height), Math.round((width / previewCanvas.width) * workCanvas.width), Math.round((height / previewCanvas.height) * workCanvas.height), 0, 0, width, height);
    workCanvas.width = width;
    workCanvas.height = height;
    workCtx.clearRect(0, 0, width, height);
    workCtx.drawImage(tmp, 0, 0);
    state.targetW = width;
    state.targetH = height;
    modal.querySelector("#ie-w").value = String(width);
    modal.querySelector("#ie-h").value = String(height);
    setTool("view");
    renderPreview();
  };

  // Crop overlay dragging & handles
  let dragCrop = null;
  cropOverlay.onmousedown = (e) => {
    e.stopPropagation();
    const ch = e.target.dataset.ch || "move";
    dragCrop = { ch, sx: e.clientX, sy: e.clientY, orig: { ...state.cropRect } };
  };
  window.addEventListener("mousemove", (e) => {
    if (!dragCrop || state.tool !== "crop") return;
    const scaleX = previewCanvas.width / Math.max(1, previewCanvas.clientWidth);
    const scaleY = previewCanvas.height / Math.max(1, previewCanvas.clientHeight);
    const dx = Math.round((e.clientX - dragCrop.sx) * scaleX);
    const dy = Math.round((e.clientY - dragCrop.sy) * scaleY);
    const o = dragCrop.orig;
    let next = { ...o };
    if (dragCrop.ch === "move") {
      next.x = o.x + dx;
      next.y = o.y + dy;
    } else {
      if (dragCrop.ch.includes("e")) next.width = Math.max(16, o.width + dx);
      if (dragCrop.ch.includes("s")) next.height = Math.max(16, o.height + dy);
      if (dragCrop.ch.includes("w")) { next.x = o.x + dx; next.width = Math.max(16, o.width - dx); }
      if (dragCrop.ch.includes("n")) { next.y = o.y + dy; next.height = Math.max(16, o.height - dy); }
    }
    state.cropRect = clampCropRect(next, previewCanvas.width, previewCanvas.height, parseAspectPreset(state.aspect));
    syncCropOverlayDom();
  });
  window.addEventListener("mouseup", () => { dragCrop = null; });

  // Pixel canvas tools (BG Remover / Restore / Spot Heal)
  let painting = false;
  const runBrushAt = (ev) => {
    if (!state.loaded || state.corsBlocked) return;
    const rect = previewCanvas.getBoundingClientRect();
    const px = Math.round(((ev.clientX - rect.left) / Math.max(1, rect.width)) * workCanvas.width);
    const py = Math.round(((ev.clientY - rect.top) / Math.max(1, rect.height)) * workCanvas.height);
    if (px < 0 || py < 0 || px >= workCanvas.width || py >= workCanvas.height) return;

    try {
      const imgData = workCtx.getImageData(0, 0, workCanvas.width, workCanvas.height);
      if (state.tool === "bg-remove") {
        const masked = applyColorToleranceMask(imgData.data, workCanvas.width, workCanvas.height, px, py, state.tolerance, state.featherPx);
        imgData.data.set(masked);
        workCtx.putImageData(imgData, 0, 0);
      } else if (state.tool === "heal") {
        const healed = applySpotHealBrush(imgData.data, workCanvas.width, workCanvas.height, px, py, state.brushSize);
        imgData.data.set(healed);
        workCtx.putImageData(imgData, 0, 0);
      } else if (state.tool === "restore") {
        const origData = origCtx.getImageData(0, 0, origCanvas.width, origCanvas.height);
        const r = state.brushSize;
        for (let y = Math.max(0, py - r); y <= Math.min(workCanvas.height - 1, py + r); y++) {
          for (let x = Math.max(0, px - r); x <= Math.min(workCanvas.width - 1, px + r); x++) {
            if (Math.hypot(x - px, y - py) <= r) {
              const i = (y * workCanvas.width + x) * 4;
              const oi = (Math.min(origCanvas.height - 1, y) * origCanvas.width + Math.min(origCanvas.width - 1, x)) * 4;
              imgData.data[i] = origData.data[oi];
              imgData.data[i + 1] = origData.data[oi + 1];
              imgData.data[i + 2] = origData.data[oi + 2];
              imgData.data[i + 3] = origData.data[oi + 3];
            }
          }
        }
        workCtx.putImageData(imgData, 0, 0);
      }
      renderPreview();
    } catch {
      state.corsBlocked = true;
      corsBanner.style.display = "block";
      corsBanner.textContent = "Remote host blocked pixel manipulation. Use 'Upload / Replace' with a local file.";
    }
  };

  previewCanvas.onmousedown = (ev) => {
    if (!["bg-remove", "restore", "heal"].includes(state.tool)) return;
    pushUndo();
    painting = state.tool !== "bg-remove";
    runBrushAt(ev);
  };
  previewCanvas.onmousemove = (ev) => { if (painting) runBrushAt(ev); };
  window.addEventListener("mouseup", () => { painting = false; });

  modal.querySelector("#ie-auto-enhance").onclick = () => {
    if (!state.loaded || state.corsBlocked) return;
    pushUndo();
    const d = workCtx.getImageData(0, 0, workCanvas.width, workCanvas.height);
    d.data.set(computeAutoEnhance(d.data));
    workCtx.putImageData(d, 0, 0);
    renderPreview();
  };

  modal.querySelector("#ie-rot-90").onclick = () => { state.rot90Steps = (state.rot90Steps + 1) % 4; renderPreview(); };
  modal.querySelector("#ie-flip-h").onclick = () => { state.flipH = !state.flipH; renderPreview(); };
  modal.querySelector("#ie-flip-v").onclick = () => { state.flipV = !state.flipV; renderPreview(); };

  undoBtn.onclick = () => {
    const snap = state.undoStack.pop();
    if (!snap) return;
    workCanvas.width = snap.w;
    workCanvas.height = snap.h;
    workCtx.putImageData(snap.data, 0, 0);
    state.targetW = snap.w;
    state.targetH = snap.h;
    modal.querySelector("#ie-w").value = String(snap.w);
    modal.querySelector("#ie-h").value = String(snap.h);
    undoBtn.disabled = state.undoStack.length === 0;
    renderPreview();
  };

  modal.querySelector("#ie-reset").onclick = () => {
    if (!origCanvas.width) return;
    workCanvas.width = origCanvas.width;
    workCanvas.height = origCanvas.height;
    workCtx.drawImage(origCanvas, 0, 0);
    state.targetW = origCanvas.width;
    state.targetH = origCanvas.height;
    state.straightenDeg = 0;
    state.rot90Steps = 0;
    state.flipH = false;
    state.flipV = false;
    state.brightness = 100;
    state.contrast = 100;
    state.saturate = 100;
    state.blurPx = 0;
    state.vignette = 0;
    modal.querySelector("#ie-w").value = String(state.targetW);
    modal.querySelector("#ie-h").value = String(state.targetH);
    renderPreview();
  };

  const wInp = modal.querySelector("#ie-w");
  const hInp = modal.querySelector("#ie-h");
  const lockChk = modal.querySelector("#ie-lock-ar");
  wInp.oninput = () => {
    const nw = Math.max(16, Number(wInp.value) || 16);
    if (lockChk.checked && workCanvas.width) {
      state.targetH = Math.max(16, Math.round((nw / workCanvas.width) * workCanvas.height));
      hInp.value = String(state.targetH);
    }
    state.targetW = nw;
    renderPreview();
  };
  hInp.oninput = () => {
    const nh = Math.max(16, Number(hInp.value) || 16);
    if (lockChk.checked && workCanvas.height) {
      state.targetW = Math.max(16, Math.round((nh / workCanvas.height) * workCanvas.width));
      wInp.value = String(state.targetW);
    }
    state.targetH = nh;
    renderPreview();
  };

  const bindRange = (id, lblId, key) => {
    const el = modal.querySelector(id);
    const lbl = modal.querySelector(lblId);
    el.oninput = () => {
      state[key] = Number(el.value);
      if (lbl) lbl.textContent = el.value;
      renderPreview();
    };
  };
  bindRange("#ie-straighten", "#ie-rot-lbl", "straightenDeg");
  bindRange("#ie-bright", "#ie-b-lbl", "brightness");
  bindRange("#ie-contrast", "#ie-c-lbl", "contrast");
  bindRange("#ie-sat", "#ie-s-lbl", "saturate");
  bindRange("#ie-blur", "#ie-bl-lbl", "blurPx");
  bindRange("#ie-vig", "#ie-vig-lbl", "vignette");
  bindRange("#ie-rad", "#ie-rad-lbl", "bakeRadius");
  bindRange("#ie-tol", "#ie-tol-lbl", "tolerance");
  bindRange("#ie-fea", "#ie-fea-lbl", "featherPx");
  bindRange("#ie-brush", "#ie-br-lbl", "brushSize");

  modal.querySelector("#ie-bake-shadow").onchange = (e) => { state.bakeShadow = Boolean(e.target.checked); renderPreview(); };
  modal.querySelector("#ie-sync-acorn").onchange = (e) => { state.syncEffectsToAcorn = Boolean(e.target.checked); };
  modal.querySelector("#ie-fmt").onchange = (e) => { state.mime = e.target.value; refreshSizeReadout(); };
  modal.querySelector("#ie-q").oninput = (e) => {
    state.quality = Number(e.target.value);
    modal.querySelector("#ie-q-lbl").textContent = e.target.value;
    refreshSizeReadout();
  };

  modal.querySelector("#ie-cancel").onclick = closeModal;
  modal.onclick = (e) => { if (e.target === modal) closeModal(); };
  modal.querySelector("#ie-apply").onclick = () => {
    if (!state.loaded || state.corsBlocked) {
      closeModal();
      return;
    }
    try {
      const dataUri = previewCanvas.toDataURL(state.mime, state.quality / 100);
      if (onApply) {
        onApply(dataUri, {
          radius: state.syncEffectsToAcorn ? state.bakeRadius : undefined,
          boxShadow: state.syncEffectsToAcorn ? (state.bakeShadow ? "md" : "none") : undefined
        });
      }
      closeModal();
    } catch {
      corsBanner.style.display = "block";
      corsBanner.textContent = "Unable to export CORS-tainted canvas. Use Upload / Replace with a local image first.";
    }
  };
}
