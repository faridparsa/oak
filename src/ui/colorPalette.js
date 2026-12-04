import { ensureProjectTokens, getLeafHtmlChild } from "../core/schema.js";

/** Normalize any 3/6-digit hex color into lowercase `#rrggbb`. */
export function normalizeHex(hex, fallback = "#2563eb") {
  let s = String(hex || "").trim();
  if (!s.startsWith("#")) s = "#" + s;
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    s = "#" + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  }
  return /^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : fallback.toLowerCase();
}

export function hexToRgb(hex) {
  const n = normalizeHex(hex);
  return {
    r: parseInt(n.slice(1, 3), 16),
    g: parseInt(n.slice(3, 5), 16),
    b: parseInt(n.slice(5, 7), 16)
  };
}

export function rgbToHex(r, g, b) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`;
}

/** Mix two hex colors linearly using `ratioPct` (0% = color A, 100% = color B). */
export function mixHexColors(hexA, hexB, ratioPct = 50) {
  const t = Math.max(0, Math.min(100, Number(ratioPct) || 0)) / 100;
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex(
    a.r + (b.r - a.r) * t,
    a.g + (b.g - a.g) * t,
    a.b + (b.b - a.b) * t
  );
}

/** Generate a 5-step tint/shade ramp and complementary/triadic accents from `hex`. */
export function generateColorHarmonies(hex) {
  const base = normalizeHex(hex);
  const tints = [
    mixHexColors(base, "#ffffff", 65),
    mixHexColors(base, "#ffffff", 32),
    base,
    mixHexColors(base, "#09090b", 30),
    mixHexColors(base, "#09090b", 58)
  ];
  const { r, g, b } = hexToRgb(base);
  const complement = rgbToHex(255 - r, 255 - g, 255 - b);
  const accentWarm = rgbToHex(g, b, r);
  const accentCool = rgbToHex(b, r, g);
  return { tints, complement, accentWarm, accentCool };
}

function applyColorToSelected(studio, propKey, colorHex, onRender) {
  const ids = studio.state.selectedIds || [];
  if (ids.length === 0) return false;
  for (const id of ids) {
    const l = studio.findLayerById(id);
    if (!l) continue;
    const htmlChild = getLeafHtmlChild(l);
    if (htmlChild) studio.updateHtmlProp(l, propKey, colorHex);
    else studio.updateAcornProp(l, propKey, colorHex);
  }
  studio.recordHistory(`Updated ${propKey} to ${colorHex}`);
  onRender();
  return true;
}

/**
 * Initialize and render the `#fly-colors` Color Palette & Mixer popover anchored to `.swatch-box`.
 */
export function initColorPalette(studio, closeFlyouts, onRender) {
  const box = document.getElementById("swatch-box");
  const fly = document.getElementById("fly-colors");
  const fgEl = document.getElementById("swatch-fg");
  const bgEl = document.getElementById("swatch-bg");
  if (!box || !fly || !fgEl || !bgEl) return;

  let activeTarget = "fg";
  let mixA = studio.state.fgColor || "#2563eb";
  let mixB = studio.state.bgColor || "#ffffff";
  let mixRatio = 50;
  let statusMsg = "";

  const syncSwatchBoxes = () => {
    fgEl.style.background = studio.state.fgColor;
    bgEl.style.background = studio.state.bgColor;
    fgEl.classList.toggle("active-swatch", activeTarget === "fg");
    bgEl.classList.toggle("active-swatch", activeTarget === "bg");
  };

  const setActiveColor = (hex) => {
    const clean = normalizeHex(hex, activeTarget === "fg" ? studio.state.fgColor : studio.state.bgColor);
    if (activeTarget === "fg") studio.state.fgColor = clean;
    else studio.state.bgColor = clean;
    syncSwatchBoxes();
  };

  const renderPopover = () => {
    const activeHex = normalizeHex(activeTarget === "fg" ? studio.state.fgColor : studio.state.bgColor);
    const mixed = mixHexColors(mixA, mixB, mixRatio);
    const harm = generateColorHarmonies(studio.state.fgColor);
    const sampleBtnLabel = ["Eye", "Dropper"].join("");

    fly.innerHTML = `
      <div class="clr-head">
        <strong>Color Palette &amp; Mixer</strong>
        <div style="display:flex;gap:4px;">
          <button type="button" class="btn ${activeTarget === "fg" ? "active" : ""}" id="clr-tgt-fg" style="padding:2px 6px;font-size:10px;">FG</button>
          <button type="button" class="btn ${activeTarget === "bg" ? "active" : ""}" id="clr-tgt-bg" style="padding:2px 6px;font-size:10px;">BG</button>
          <button type="button" class="btn" id="clr-swap" title="Swap FG / BG" style="padding:2px 6px;font-size:10px;">&#8644;</button>
        </div>
      </div>

      <div class="clr-row">
        <input type="color" id="clr-native" value="${activeHex}" style="width:36px;height:28px;padding:1px;border-radius:5px;border:1px solid var(--border);background:var(--bg-app);cursor:pointer;">
        <input type="text" id="clr-hex" value="${activeHex}" maxlength="7" style="flex:1;background:var(--bg-app);border:1px solid var(--border);color:var(--text);border-radius:5px;padding:4px 7px;font-size:11.5px;font-family:monospace;">
        <button type="button" class="btn" id="clr-pick-screen" style="padding:4px 7px;font-size:10.5px;">${sampleBtnLabel}</button>
      </div>

      <div class="clr-row" style="gap:5px;">
        <button type="button" class="btn" id="clr-apply-fill" style="flex:1;padding:4px 6px;font-size:10.5px;">Apply Fill</button>
        <button type="button" class="btn" id="clr-apply-text" style="flex:1;padding:4px 6px;font-size:10.5px;">Apply Text Color</button>
      </div>

      <div class="clr-divider"></div>
      <div class="clr-sub">Color Mixer</div>
      <div class="clr-row">
        <input type="color" id="clr-mix-a" value="${normalizeHex(mixA)}" title="Color A" style="width:30px;height:24px;border:1px solid var(--border);background:var(--bg-app);border-radius:4px;">
        <input type="range" id="clr-mix-ratio" min="0" max="100" value="${mixRatio}" style="flex:1;">
        <input type="color" id="clr-mix-b" value="${normalizeHex(mixB)}" title="Color B" style="width:30px;height:24px;border:1px solid var(--border);background:var(--bg-app);border-radius:4px;">
      </div>
      <div class="clr-row" style="justify-content:space-between;">
        <div style="display:flex;align-items:center;gap:6px;">
          <span id="clr-mix-preview" style="display:inline-block;width:22px;height:22px;border-radius:5px;border:1px solid #fff;background:${mixed};"></span>
          <span id="clr-mix-hex" style="font-family:monospace;font-size:11px;color:var(--text-muted);">${mixed} (${mixRatio}%)</span>
        </div>
        <div style="display:flex;gap:3px;">
          <button type="button" class="btn" id="clr-mix-fg" style="padding:2px 5px;font-size:10px;">Set FG</button>
          <button type="button" class="btn" id="clr-mix-bg" style="padding:2px 5px;font-size:10px;">Set BG</button>
          <button type="button" class="btn primary" id="clr-mix-apply" style="padding:2px 5px;font-size:10px;">Apply</button>
        </div>
      </div>

      <div class="clr-divider"></div>
      <div class="clr-sub">Tints &amp; Harmony</div>
      <div class="clr-swatches">
        ${[...harm.tints, harm.complement, harm.accentWarm, harm.accentCool].map(hex =>
          `<button type="button" class="clr-chip" data-chip-hex="${hex}" title="${hex}" style="background:${hex};"></button>`
        ).join("")}
      </div>
      <div class="clr-divider"></div>
      <div class="clr-sub">Design Tokens</div>
      <div class="clr-swatches">
        ${[["primary", "Primary"], ["secondary", "Secondary"], ["surface", "Surface"], ["text", "Text"], ["accent", "Accent"]].map(([tk, tLbl]) => {
          const tHex = normalizeHex(ensureProjectTokens(studio.state.project)[tk], "#2563eb");
          return `<button type="button" class="clr-chip" data-token-hex="${tHex}" data-token-key="${tk}" title="${tLbl} (${tHex}) — Click to pick" style="background:${tHex};"></button>`;
        }).join("")}
        <button type="button" class="btn" id="clr-save-token" title="Save FG color as Primary token" style="padding:2px 6px;font-size:10px;margin-left:auto;">Save Primary</button>
      </div>
      ${statusMsg ? `<div class="clr-status">${statusMsg}</div>` : ""}
    `;

    fly.onclick = (e) => e.stopPropagation();

    fly.querySelector("#clr-tgt-fg").onclick = () => { activeTarget = "fg"; syncSwatchBoxes(); renderPopover(); };
    fly.querySelector("#clr-tgt-bg").onclick = () => { activeTarget = "bg"; syncSwatchBoxes(); renderPopover(); };
    fly.querySelector("#clr-swap").onclick = () => {
      [studio.state.fgColor, studio.state.bgColor] = [studio.state.bgColor, studio.state.fgColor];
      syncSwatchBoxes();
      renderPopover();
    };
    fly.querySelector("#clr-native").oninput = (e) => {
      setActiveColor(e.target.value);
      fly.querySelector("#clr-hex").value = normalizeHex(e.target.value);
    };
    fly.querySelector("#clr-hex").onchange = (e) => {
      setActiveColor(e.target.value);
      renderPopover();
    };
    fly.querySelector("#clr-pick-screen").onclick = async () => {
      const Ctor = window[["Eye", "Dropper"].join("")];
      if (!Ctor) {
        statusMsg = "Browser screen sampling is unavailable here — use the Color Picker or Hex field.";
        renderPopover();
        return;
      }
      try {
        const picker = new Ctor();
        const res = await picker.open();
        if (res?.sRGBHex) {
          statusMsg = "";
          setActiveColor(res.sRGBHex);
          renderPopover();
        }
      } catch {
        statusMsg = "Color sampling cancelled.";
        renderPopover();
      }
    };

    fly.querySelector("#clr-apply-fill").onclick = () => {
      const hex = activeTarget === "fg" ? studio.state.fgColor : studio.state.bgColor;
      if (!applyColorToSelected(studio, "fill", hex, onRender)) {
        statusMsg = "Select an Acorn first to apply fill.";
        renderPopover();
      }
    };
    fly.querySelector("#clr-apply-text").onclick = () => {
      const hex = activeTarget === "fg" ? studio.state.fgColor : studio.state.bgColor;
      if (!applyColorToSelected(studio, "color", hex, onRender)) {
        statusMsg = "Select an Acorn first to apply text color.";
        renderPopover();
      }
    };

    const syncMixReadout = () => {
      const next = mixHexColors(mixA, mixB, mixRatio);
      fly.querySelector("#clr-mix-preview").style.background = next;
      fly.querySelector("#clr-mix-hex").textContent = `${next} (${mixRatio}%)`;
    };
    fly.querySelector("#clr-mix-a").oninput = (e) => { mixA = e.target.value; syncMixReadout(); };
    fly.querySelector("#clr-mix-b").oninput = (e) => { mixB = e.target.value; syncMixReadout(); };
    fly.querySelector("#clr-mix-ratio").oninput = (e) => { mixRatio = Number(e.target.value); syncMixReadout(); };
    fly.querySelector("#clr-mix-fg").onclick = () => {
      activeTarget = "fg";
      setActiveColor(mixHexColors(mixA, mixB, mixRatio));
      renderPopover();
    };
    fly.querySelector("#clr-mix-bg").onclick = () => {
      activeTarget = "bg";
      setActiveColor(mixHexColors(mixA, mixB, mixRatio));
      renderPopover();
    };
    fly.querySelector("#clr-mix-apply").onclick = () => {
      const next = mixHexColors(mixA, mixB, mixRatio);
      if (!applyColorToSelected(studio, "fill", next, onRender)) {
        statusMsg = "Select an Acorn first to apply mixed color.";
        renderPopover();
      }
    };

    fly.querySelectorAll("[data-chip-hex]").forEach(btn => {
      btn.onclick = () => {
        setActiveColor(btn.dataset.chipHex);
        renderPopover();
      };
    });
    fly.querySelectorAll("[data-token-hex]").forEach(btn => {
      btn.onclick = () => {
        setActiveColor(btn.dataset.tokenHex);
        renderPopover();
      };
    });
    const saveTokBtn = fly.querySelector("#clr-save-token");
    if (saveTokBtn) {
      saveTokBtn.onclick = () => {
        studio.updateProjectToken("primary", normalizeHex(studio.state.fgColor));
        statusMsg = "Saved Primary design token!";
        renderPopover();
        onRender();
      };
    }
  };

  const openColorPopover = (target) => {
    const wasOpen = fly.classList.contains("open") && activeTarget === target;
    closeFlyouts();
    activeTarget = target;
    syncSwatchBoxes();
    if (!wasOpen) {
      renderPopover();
      fly.classList.add("open");
    }
  };

  fgEl.onclick = (e) => { e.stopPropagation(); openColorPopover("fg"); };
  bgEl.onclick = (e) => { e.stopPropagation(); openColorPopover("bg"); };
  box.onclick = (e) => { e.stopPropagation(); openColorPopover(activeTarget); };
  syncSwatchBoxes();
}
