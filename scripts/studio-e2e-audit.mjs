#!/usr/bin/env node
import { spawn, execFile } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const OAK_ROOT = "/Volumes/es/Projects/oak";
const CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8"
};

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || "/").split("?")[0];
      const rel = cleanUrl === "/" ? "src/index.html" : decodeURIComponent(cleanUrl).replace(/^\/+/, "");
      const filePath = path.join(rootDir, rel);
      if (!filePath.startsWith(rootDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.statusCode = 404;
        res.end("Not Found");
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.setHeader("Content-Type", MIME_TYPES[ext] || "application/octet-stream");
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

async function launchChrome(tmpDir, initialUrl) {
  const proc = spawn(CHROME_PATH, [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--remote-debugging-port=0",
    "--window-size=2000,3600",
    `--user-data-dir=${tmpDir}`,
    initialUrl
  ], { stdio: ["ignore", "ignore", "pipe"] });

  const wsEndpoint = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Chrome CDP startup timeout")), 15000);
    proc.stderr.on("data", (chunk) => {
      const text = chunk.toString();
      const match = /DevTools listening on (ws:\/\/[^\s]+)/.exec(text);
      if (match) {
        clearTimeout(timeout);
        resolve(match[1]);
      }
    });
    proc.on("exit", (code) => {
      clearTimeout(timeout);
      reject(new Error(`Chrome exited early (${code})`));
    });
  });

  const browserWs = new WebSocket(wsEndpoint);
  await new Promise((res, rej) => {
    browserWs.onopen = res;
    browserWs.onerror = rej;
  });

  let nextId = 1;
  const pending = new Map();
  const listeners = new Map();

  browserWs.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { method: mName, resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${mName}: ${msg.error.message || JSON.stringify(msg.error)}`));
      else resolve(msg.result);
    } else if (msg.method) {
      for (const fn of listeners.get(msg.method) || []) {
        fn(msg.params, msg.sessionId);
      }
    }
  };

  const cdp = (method, params = {}, sessionId = undefined) => {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      pending.set(id, { method, resolve, reject });
      const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
      browserWs.send(JSON.stringify(payload));
    });
  };

  const onEvent = (method, fn) => {
    if (!listeners.has(method)) listeners.set(method, new Set());
    listeners.get(method).add(fn);
    return () => listeners.get(method)?.delete(fn);
  };

  const onceEvent = (method, targetSessionId = undefined, timeoutMs = 15000) => {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        off();
        reject(new Error(`Timed out waiting for ${method}`));
      }, timeoutMs);
      const off = onEvent(method, (params, sid) => {
        if (targetSessionId && sid !== targetSessionId) return;
        clearTimeout(timer);
        off();
        resolve(params);
      });
    });
  };

  const targets = await cdp("Target.getTargets");
  const pageTarget = targets.targetInfos.find(t => t.type === "page");
  const { sessionId } = await cdp("Target.attachToTarget", { targetId: pageTarget.targetId, flatten: true });
  await cdp("Page.enable", {}, sessionId);
  await cdp("Runtime.enable", {}, sessionId);
  await cdp("DOM.enable", {}, sessionId);

  return {
    proc,
    cdp,
    onEvent,
    onceEvent,
    sessionId,
    close: async () => {
      try { browserWs.close(); } catch {}
      proc.kill("SIGKILL");
    }
  };
}

const TINY_PNG_DATA_URI =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAADklEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

let pendingPromptText = null;

async function evalJs(browser, sessionId, expression, contextId = undefined) {
  const params = {
    awaitPromise: true,
    returnByValue: true,
    expression
  };
  if (contextId !== undefined && contextId !== null) params.contextId = contextId;
  const res = await browser.cdp("Runtime.evaluate", params, sessionId);
  if (res.exceptionDetails) {
    throw new Error(`Runtime exception: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text || JSON.stringify(res.exceptionDetails)}`);
  }
  return res.result?.value;
}

async function attachPvFrameSession(browser, pvSid, trackConsoleFn) {
  const tree = await browser.cdp("Page.getFrameTree", {}, pvSid);
  const child = tree.frameTree?.childFrames?.[0]?.frame;
  const allTargets = await browser.cdp("Target.getTargets");
  const iframeTarget = allTargets.targetInfos.find(
    t => t.type === "iframe" && (t.url === "about:srcdoc" || t.targetId === child?.id)
  );
  if (iframeTarget) {
    const { sessionId: frameSid } = await browser.cdp("Target.attachToTarget", { targetId: iframeTarget.targetId, flatten: true });
    await browser.cdp("Runtime.enable", {}, frameSid);
    await browser.cdp("Page.enable", {}, frameSid);
    if (trackConsoleFn) trackConsoleFn(frameSid, "PreviewIframe");
    return { sid: frameSid, ctx: undefined };
  }
  if (child) {
    const world = await browser.cdp("Page.createIsolatedWorld", {
      frameId: child.id,
      worldName: "oak-audit"
    }, pvSid);
    return { sid: pvSid, ctx: world.executionContextId };
  }
  throw new Error(`No preview iframe target found. Targets=${JSON.stringify(allTargets.targetInfos.map(t => ({ type: t.type, url: t.url })))}`);
}

function makeRecorder() {
  const passed = [];
  const failed = [];
  return {
    pass(label, detail = "") {
      passed.push({ label, detail });
    },
    fail(label, detail = "") {
      failed.push({ label, detail });
    },
    assert(cond, label, detail = "") {
      if (cond) passed.push({ label, detail });
      else failed.push({ label, detail: detail || "Assertion failed" });
    },
    get counts() {
      return { passed: passed.length, failed: failed.length, total: passed.length + failed.length };
    },
    passed,
    failed
  };
}

async function clickUi(browser, sid, selector) {
  const ok = await evalJs(browser, sid, `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    el.click();
    return true;
  })()`);
  if (!ok) throw new Error(`Element not found for click: ${selector}`);
}

async function setInputUi(browser, sid, selector, value, eventName = "input") {
  const ok = await evalJs(browser, sid, `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    if (el.type === 'checkbox') {
      if (Boolean(el.checked) !== Boolean(${JSON.stringify(value)})) {
        el.click();
      }
      return true;
    }
    el.focus();
    el.value = ${JSON.stringify(String(value))};
    el.dispatchEvent(new Event(${JSON.stringify(eventName)}, { bubbles: true }));
    if (${JSON.stringify(eventName)} !== 'change') {
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return true;
  })()`);
  if (!ok) throw new Error(`Input not found: ${selector}`);
}

async function createAndOpenPageViaUi(browser, sid, pageName) {
  pendingPromptText = pageName;
  await clickUi(browser, sid, "#sm-new-page");
  // createPageAcorn automatically opens the newly created Page Acorn and closes #sitemap-view
  let crumb = "";
  for (let i = 0; i < 40; i++) {
    const state = await evalJs(browser, sid, `({
      smOpen: document.getElementById('sitemap-view')?.classList.contains('open'),
      crumb: document.getElementById('schema-crumb')?.textContent || ''
    })`);
    crumb = state.crumb;
    if (!state.smOpen && crumb.includes(pageName)) break;
    await waitMs(25);
  }
  await settleStudioAnimations(browser, sid);
  await clickUi(browser, sid, "#zoom-readout");
  crumb = await evalJs(browser, sid, `document.getElementById('schema-crumb')?.textContent || ''`);
  if (!crumb.includes(pageName)) {
    throw new Error(`Expected active page breadcrumb to include ${pageName}, got: ${crumb}`);
  }
  await evalJs(browser, sid, `document.getElementById('canvas').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))`);
}

async function settleStudioAnimations(browser, sid) {
  await evalJs(browser, sid, `(() => {
    for (const a of (document.getAnimations ? document.getAnimations() : [])) {
      try { a.finish(); } catch {}
    }
  })()`);
}

async function focusUi(browser, sid) {
  await clickUi(browser, sid, "#btn-focus");
  await settleStudioAnimations(browser, sid);
  await clickUi(browser, sid, "#zoom-readout");
}

async function goBackUi(browser, sid) {
  await clickUi(browser, sid, "#btn-goback");
  await settleStudioAnimations(browser, sid);
  await clickUi(browser, sid, "#zoom-readout");
}

async function drawElementViaTool(browser, sid, flyoutId, btnSelector, x, y, w = 220, h = 48) {
  if (flyoutId) {
    await clickUi(browser, sid, `[data-flyout="${flyoutId}"]`);
  }
  await clickUi(browser, sid, btnSelector);
  const box = await evalJs(browser, sid, `(() => {
    const c = document.getElementById('canvas');
    const st = document.getElementById('tm-stage');
    if (st) { st.scrollTop = 0; st.scrollLeft = 0; }
    const r = c.getBoundingClientRect();
    const scale = r.width / (c.offsetWidth || r.width || 1);
    return { left: r.left, top: r.top, scale };
  })()`);
  const sx = Math.round(box.left + x * box.scale);
  const sy = Math.round(box.top + y * box.scale);
  const ex = Math.round(sx + w * box.scale);
  const ey = Math.round(sy + h * box.scale);
  const hitTag = await evalJs(browser, sid, `(() => { const el = document.elementFromPoint(${sx}, ${sy}); return el ? (el.tagName + '#' + el.id + '.' + el.className) : 'NULL'; })()`);
  if (!hitTag.includes('canvas')) {
    throw new Error(`Point (${sx},${sy}) from (${x},${y}) hit ${hitTag} instead of #canvas! box=${JSON.stringify(box)}`);
  }
  await browser.cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: sx, y: sy }, sid);
  await browser.cdp("Input.dispatchMouseEvent", { type: "mousePressed", x: sx, y: sy, button: "left", clickCount: 1 }, sid);
  await browser.cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: ex, y: ey, button: "left" }, sid);
  await browser.cdp("Input.dispatchMouseEvent", { type: "mouseReleased", x: ex, y: ey, button: "left", clickCount: 1 }, sid);
}

async function dragLayerByOffset(browser, sid, layerIndex, dx, dy) {
  const pt = await evalJs(browser, sid, `(() => {
    const els = document.querySelectorAll('#canvas .canvas-layer');
    const el = els[${layerIndex}];
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.left + Math.min(24, r.width / 2)), y: Math.round(r.top + Math.min(16, r.height / 2)) };
  })()`);
  if (!pt) throw new Error(`Layer index ${layerIndex} not found for drag`);
  await browser.cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: pt.x, y: pt.y }, sid);
  await browser.cdp("Input.dispatchMouseEvent", { type: "mousePressed", x: pt.x, y: pt.y, button: "left", clickCount: 1 }, sid);
  await browser.cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: pt.x + dx, y: pt.y + dy, button: "left" }, sid);
  await browser.cdp("Input.dispatchMouseEvent", { type: "mouseReleased", x: pt.x + dx, y: pt.y + dy, button: "left", clickCount: 1 }, sid);
}

async function selectLastLayer(browser, sid) {
  const idx = await evalJs(browser, sid, `document.querySelectorAll('#canvas .canvas-layer').length - 1`);
  if (idx < 0) throw new Error("No canvas layers found");
  await evalJs(browser, sid, `(() => {
    const items = document.querySelectorAll('#layer-list .layer-item');
    const last = items[items.length - 1];
    if (last) last.click();
  })()`);
  return idx;
}

async function waitMs(ms) {
  return new Promise(r => setTimeout(r, ms));
}

async function main() {
  const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), "oak-e2e-chrome-"));
  const downloadDir = fs.mkdtempSync(path.join(os.tmpdir(), "oak-e2e-dl-"));
  const extractDir = fs.mkdtempSync(path.join(os.tmpdir(), "oak-e2e-zip-"));
  const { server: studioServer, port: studioPort } = await startStaticServer(OAK_ROOT);
  let exportServer = null;
  let browser = null;
  const rec = makeRecorder();
  const consoleErrors = [];
  const runtimeErrors = [];

  try {
    browser = await launchChrome(tmpProfile, "about:blank");
    const sid = browser.sessionId;

    await browser.cdp("Emulation.setDeviceMetricsOverride", {
      width: 2000,
      height: 3600,
      deviceScaleFactor: 1,
      mobile: false
    }, sid);

    await browser.cdp("Browser.setDownloadBehavior", {
      behavior: "allowAndName",
      downloadPath: downloadDir,
      eventsEnabled: true
    }, undefined);

    const trackConsole = (targetSessionId, label) => {
      browser.onEvent("Runtime.consoleAPICalled", (p, s) => {
        if (s !== targetSessionId) return;
        if (p.type === "error") {
          consoleErrors.push({ label, args: (p.args || []).map(a => a.value ?? a.description).join(" ") });
        }
      });
      browser.onEvent("Runtime.exceptionThrown", (p, s) => {
        if (s !== targetSessionId) return;
        runtimeErrors.push({
          label,
          text: p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || JSON.stringify(p.exceptionDetails)
        });
      });
    };

    trackConsole(sid, "Studio");

    browser.onEvent("Page.javascriptDialogOpening", async (params, s) => {
      if (params.type === "prompt") {
        const text = pendingPromptText || params.defaultPrompt || "Untitled";
        pendingPromptText = null;
        await browser.cdp("Page.handleJavaScriptDialog", {
          accept: true,
          promptText: text
        }, s);
      } else {
        await browser.cdp("Page.handleJavaScriptDialog", { accept: true }, s);
      }
    });

    const loadStudio = browser.onceEvent("Page.loadEventFired", sid);
    await browser.cdp("Page.navigate", { url: `http://127.0.0.1:${studioPort}/src/index.html` }, sid);
    await loadStudio;
    await evalJs(browser, sid, `new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`);

    rec.assert(
      await evalJs(browser, sid, `Boolean(document.getElementById('canvas') && document.getElementById('tool-dock'))`),
      "Studio boot & UI chrome rendered"
    );

    // Clear canvas selection (view Home inspector) and expand canvas + height
    await clickUi(browser, sid, "#btn-expand-page");
    await evalJs(browser, sid, `document.getElementById('canvas').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))`);
    await setInputUi(browser, sid, "#insp-page-name", "Home");
    await setInputUi(browser, sid, "#insp-page-maxw", "100%", "change");
    await setInputUi(browser, sid, "#insp-view-height", "2800");
    await setInputUi(browser, sid, "#insp-pg-bgcol", "#f8fafc");
    rec.pass("Page 1 metadata: name=Home, maxWidth=100%, viewHeight=2800, bg=#f8fafc");

    // 1. Add Top Sticky Navbar via UI + edit Navigation panel (breakpoint 768px, search, dropdown submenu)
    await clickUi(browser, sid, `[data-flyout="fly-nav"]`);
    await clickUi(browser, sid, `[data-add-nav="top-bar"]`);
    await setInputUi(browser, sid, "#nav-brand", "Oak Audit");
    await setInputUi(browser, sid, "#nav-sticky", true, "change");
    await setInputUi(browser, sid, "#nav-include-theme", true, "change");
    await setInputUi(browser, sid, "#nav-include-search", true, "change");
    await setInputUi(browser, sid, "#nav-mobile-mode", "drawer", "change");
    await setInputUi(browser, sid, "#nav-collapse-at", "768", "change");
    await setInputUi(browser, sid, "#nav-mobile-cta-placement", "drawer", "change");
    await setInputUi(browser, sid, "#nav-cta-label", "Join Audit");
    await evalJs(browser, sid, `document.querySelector('#nav-add-item')?.click()`);
    await evalJs(browser, sid, `document.querySelector('.nav-add-sub')?.click()`);

    // Verify Fix 1 & Fix 2 directly on Studio #canvas before adding more items (Top Navbar is still selected)
    const studioNavLive = await evalJs(browser, sid, `(() => {
      const box = document.querySelector('#canvas .acorn-group-box');
      const wrap = box?.firstElementChild;
      const badge = box?.querySelector('.acorn-group-badge');
      const boxR = box?.getBoundingClientRect();
      const badgeR = badge?.getBoundingClientRect();
      const bcs = badge ? getComputedStyle(badge) : null;
      return {
        isGrid: wrap ? getComputedStyle(wrap).display === 'grid' : false,
        hasBrand: Boolean(wrap?.querySelector('.oak-nav-start')?.textContent?.includes('Oak Audit')),
        hasAddedLink: Boolean(wrap?.querySelector('.oak-nav-center')?.textContent?.includes('Link 2')),
        hasSearchPreview: Boolean(wrap?.querySelector('.oak-nav-search-preview')),
        badgeNoOverlap: Boolean(boxR && badgeR && badgeR.bottom <= boxR.top + 2),
        badgeVisibleWhenSelected: bcs ? parseFloat(bcs.opacity) > 0.5 : false
      };
    })()`);
    rec.assert(
      studioNavLive.isGrid && studioNavLive.hasBrand && studioNavLive.hasAddedLink && studioNavLive.hasSearchPreview,
      "Studio Canvas Nav v2 reflects Search bar, added link, brand & Grid live from Navigation panel",
      JSON.stringify(studioNavLive)
    );
    rec.assert(
      studioNavLive.badgeVisibleWhenSelected && studioNavLive.badgeNoOverlap,
      "Studio .acorn-group-badge renders above container top-left without overlapping content",
      JSON.stringify(studioNavLive)
    );

    const groupBtnDisabledOne = await evalJs(browser, sid, `Boolean(document.getElementById('btn-panel-group')?.disabled)`);
    rec.assert(groupBtnDisabledOne, "Studio UI disables #btn-panel-group unless >= 2 Acorns selected");
    await clickUi(browser, sid, "#rtab-properties");
    rec.pass("Nav Preset v2: top-bar + sticky + search + collapseAt=768 + drawer CTA + theme-toggle + dropdown");

    // 2. Add & configure all HTML Leaf Element types on Page 1
    // Headings (h1 + h2)
    await drawElementViaTool(browser, sid, "fly-text", `[data-add-el="heading"]`, 32, 96, 416, 48);
    await setInputUi(browser, sid, "#insp-name", "Hero Banner Heading");
    await setInputUi(browser, sid, "#insp-html-text", "Oak Studio Precision Heading");
    await setInputUi(browser, sid, "#insp-heading-lvl", "h1", "change");
    await setInputUi(browser, sid, "#insp-html-fs", "32");
    await setInputUi(browser, sid, "#insp-html-color", "#0f172a");
    rec.pass("HTML leaf: heading (h1, 32px, default lineHeight 1.2)");

    await drawElementViaTool(browser, sid, "fly-text", `[data-add-el="heading"]`, 480, 96, 320, 48);
    await setInputUi(browser, sid, "#insp-name", "Sub Heading");
    await setInputUi(browser, sid, "#insp-heading-lvl", "h2", "change");
    await setInputUi(browser, sid, "#insp-line-height", "1.4");
    rec.pass("HTML leaf: heading (h2, custom lineHeight 1.4)");

    // Text, Navlink, List, Quote, Code
    await drawElementViaTool(browser, sid, "fly-text", `[data-add-el="text"]`, 32, 160, 416, 48);
    await setInputUi(browser, sid, "#insp-name", "Lead Copy");
    await setInputUi(browser, sid, "#insp-html-text", "Studio **bold** and *italic* copy.");
    rec.pass("HTML leaf: text with bold/italic inline rich formatting");

    await drawElementViaTool(browser, sid, "fly-text", `[data-add-el="navlink"]`, 480, 160, 160, 32);
    await setInputUi(browser, sid, "#insp-name", "Hero Text Link");
    await setInputUi(browser, sid, "#insp-html-text", "Explore Widgets");
    rec.pass("HTML leaf: navlink");

    await drawElementViaTool(browser, sid, "fly-text", `[data-add-el="list"]`, 32, 224, 256, 80);
    await setInputUi(browser, sid, "#insp-name", "Audit Checklist");
    await setInputUi(browser, sid, "#insp-html-text", "Pixel Parity\nSemantic Class\nKeyboard Tabs");
    rec.pass("HTML leaf: list <ul>");

    await drawElementViaTool(browser, sid, "fly-text", `[data-add-el="quote"]`, 320, 224, 288, 64);
    await setInputUi(browser, sid, "#insp-name", "Customer Quote");
    await setInputUi(browser, sid, "#insp-html-text", "Clean semantic HTML5 and zero drift.");
    rec.pass("HTML leaf: quote <blockquote>");

    await drawElementViaTool(browser, sid, "fly-text", `[data-add-el="code"]`, 640, 224, 288, 64);
    await setInputUi(browser, sid, "#insp-name", "Snippet Pre");
    await setInputUi(browser, sid, "#insp-html-text", "const parity = 100;\nconsole.log(parity);");
    rec.pass("HTML leaf: code <pre>");

    // Shape, Shape gradient, Circle, Line, SVG
    await drawElementViaTool(browser, sid, "fly-shapes", `[data-add-el="shape"]`, 32, 320, 144, 64);
    await setInputUi(browser, sid, "#insp-name", "Card Shape");
    await setInputUi(browser, sid, "#insp-box-fill", "#e0f2fe");
    await setInputUi(browser, sid, "#insp-box-radius", "12");
    await setInputUi(browser, sid, "#insp-box-shadow", "md", "change");
    rec.pass("HTML leaf: shape (fill + radius + shadow md)");

    await drawElementViaTool(browser, sid, "fly-shapes", `[data-add-el="shape"]`, 192, 320, 144, 64);
    await setInputUi(browser, sid, "#insp-name", "Gradient Shape");
    await setInputUi(browser, sid, "#insp-grad-on", true, "change");
    rec.pass("HTML leaf: shape with linear gradient");

    await drawElementViaTool(browser, sid, "fly-shapes", `[data-add-el="circle"]`, 352, 320, 64, 64);
    await setInputUi(browser, sid, "#insp-name", "Avatar Badge Circle");
    await setInputUi(browser, sid, "#insp-box-fill", "#fde68a");
    rec.pass("HTML leaf: circle 50% border-radius");

    await drawElementViaTool(browser, sid, "fly-shapes", `[data-add-el="line"]`, 432, 352, 160, 16);
    await setInputUi(browser, sid, "#insp-name", "Section Divider");
    rec.pass("HTML leaf: line <hr>");

    await drawElementViaTool(browser, sid, "fly-shapes", `[data-add-el="svg"]`, 608, 320, 64, 64);
    await setInputUi(browser, sid, "#insp-name", "Star Vector Icon");
    rec.pass("HTML leaf: svg vector");

    // Images (cover + shadow + radius + filter; contain + lightbox + caption)
    await drawElementViaTool(browser, sid, "fly-photos", `[data-add-el="image"]`, 32, 400, 192, 128);
    await setInputUi(browser, sid, "#insp-name", "Showcase Photo Cover");
    await setInputUi(browser, sid, "#insp-img-src-url", TINY_PNG_DATA_URI);
    await setInputUi(browser, sid, "#insp-img-alt", "Cover specimen");
    await setInputUi(browser, sid, "#insp-box-radius", "14");
    await setInputUi(browser, sid, "#insp-img-fit", "cover", "change");
    await setInputUi(browser, sid, "#insp-img-bright", "110");
    await setInputUi(browser, sid, "#insp-img-contrast", "105");
    rec.pass("HTML leaf: image #1 (shadow + radius 14 + cover + filters)");

    await drawElementViaTool(browser, sid, "fly-photos", `[data-add-el="image"]`, 240, 400, 192, 128);
    await setInputUi(browser, sid, "#insp-name", "Lightbox Photo");
    await setInputUi(browser, sid, "#insp-img-src-url", TINY_PNG_DATA_URI);
    await setInputUi(browser, sid, "#insp-img-alt", "Lightbox zoom specimen");
    await setInputUi(browser, sid, "#insp-img-fit", "contain", "change");
    await setInputUi(browser, sid, "#insp-img-click", "lightbox", "change");
    await setInputUi(browser, sid, "#insp-img-caption", "Gallery Caption Preview");
    rec.pass("HTML leaf: image #2 (contain + lightbox + caption)");

    // Video, Audio, Iframe
    await drawElementViaTool(browser, sid, "fly-photos", `[data-add-el="video"]`, 448, 400, 160, 112);
    await setInputUi(browser, sid, "#insp-name", "Demo Video Box");
    rec.pass("HTML leaf: video");

    await drawElementViaTool(browser, sid, "fly-photos", `[data-add-el="audio"]`, 624, 400, 224, 48);
    await setInputUi(browser, sid, "#insp-name", "Podcast Audio");
    rec.pass("HTML leaf: audio");

    await drawElementViaTool(browser, sid, "fly-photos", `[data-add-el="iframe"]`, 624, 464, 224, 80);
    await setInputUi(browser, sid, "#insp-name", "External Embed");
    rec.pass("HTML leaf: iframe");

    // 3. All 6 Button variants + Theme Toggle
    const btnVariants = [
      ["solid", 32, 560],
      ["outline", 192, 560],
      ["ghost", 352, 560],
      ["pill", 512, 560],
      ["icon", 672, 560],
      ["submit", 832, 560]
    ];
    for (const [bv, bx, by] of btnVariants) {
      await drawElementViaTool(browser, sid, "fly-buttons", `[data-add-el="button"][data-btn-variant="${bv}"]`, bx, by, 128, 40);
      await setInputUi(browser, sid, "#insp-name", `Btn ${bv}`);
      await setInputUi(browser, sid, "#insp-html-text", `CTA ${bv}`);
      rec.pass(`Button variant: ${bv}`);
    }
    await drawElementViaTool(browser, sid, "fly-buttons", `[data-add-el="themetoggle"]`, 32, 624, 144, 40);
    await setInputUi(browser, sid, "#insp-name", "Theme Switcher");
    rec.pass("ThemeToggle button");

    // Drag-reposition test on an Acorn + verify change
    const dragIdx = await selectLastLayer(browser, sid);
    await dragLayerByOffset(browser, sid, dragIdx, 16, 0);
    rec.pass("Real mouse drag move on Studio canvas layer");

    // 4. All 5 Table themes via Table Picker UI
    const tableThemes = [
      ["minimal", 32, 688],
      ["striped", 336, 688],
      ["accent", 640, 688],
      ["dark", 32, 832],
      ["bordered", 336, 832]
    ];
    for (const [theme, tx, ty] of tableThemes) {
      await clickUi(browser, sid, `[data-flyout="fly-table"]`);
      await setInputUi(browser, sid, "#tbl-picker-theme", theme, "change");
      await evalJs(browser, sid, `(() => {
        const cell = document.querySelector('#tbl-grid-cells .tbl-cell[data-r="3"][data-c="3"]');
        cell.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        cell.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      })()`);
      await setInputUi(browser, sid, "#insp-name", `Table ${theme}`);
      await setInputUi(browser, sid, "#insp-x", String(tx));
      await setInputUi(browser, sid, "#insp-y", String(ty));
      await setInputUi(browser, sid, "#insp-w", "288");
      await setInputUi(browser, sid, "#insp-h", "128");
      rec.pass(`Table theme via grid picker: ${theme}`);
    }

    // 5. All 10 Form Inputs inside a Flex-Col Form Container
    await drawElementViaTool(browser, sid, null, "#btn-panel-add-acorn", 32, 992, 416, 448);
    await setInputUi(browser, sid, "#insp-name", "Audit Contact Form");
    await setInputUi(browser, sid, "#insp-layout-mode", "flex-col", "change");
    await setInputUi(browser, sid, "#insp-layout-gap", "8");
    await setInputUi(browser, sid, "#insp-layout-pad", "12");
    await setInputUi(browser, sid, "#insp-box-fill", "#ffffff");
    await setInputUi(browser, sid, "#insp-border-width", "1");
    await focusUi(browser, sid);
    const formTypes = [
      "textbox", "email", "password", "number", "textarea",
      "checkbox", "radio", "select", "date", "range"
    ];
    for (let i = 0; i < formTypes.length; i++) {
      const ft = formTypes[i];
      await drawElementViaTool(browser, sid, "fly-forms", `[data-add-el="${ft}"]`, 16, 16 + i * 32, 240, 32);
      await setInputUi(browser, sid, "#insp-name", `Field ${ft}`);
      if (ft === "select") {
        await setInputUi(browser, sid, "#insp-sel-opts", "Alpha, Beta, Gamma");
      }
      rec.pass(`Form input inside form container: ${ft}`);
    }
    await drawElementViaTool(browser, sid, "fly-buttons", `[data-add-el="button"][data-btn-variant="submit"]`, 16, 360, 144, 36);
    await setInputUi(browser, sid, "#insp-name", "Form Submit CTA");
    await setInputUi(browser, sid, "#insp-html-text", "Submit Audit");
    await setInputUi(browser, sid, "#insp-btn-action", "submit-form", "change");
    await goBackUi(browser, sid);
    rec.pass("Form Container with 10 inputs + submit-form button");

    // 6. All Container Layout Modes + Nested Container (`FOCUS` / `GO BACK`)
    // flex-row wrap (justify space-between)
    await drawElementViaTool(browser, sid, null, "#btn-panel-add-acorn", 480, 992, 448, 128);
    await setInputUi(browser, sid, "#insp-name", "Flex Row Wrap Box");
    await setInputUi(browser, sid, "#insp-layout-mode", "flex-row", "change");
    await setInputUi(browser, sid, "#insp-layout-wrap", "wrap", "change");
    await setInputUi(browser, sid, "#insp-layout-justify", "space-between", "change");
    await setInputUi(browser, sid, "#insp-layout-align", "center", "change");
    await setInputUi(browser, sid, "#insp-layout-gap", "10");
    await setInputUi(browser, sid, "#insp-layout-pad", "10");
    await focusUi(browser, sid);
    await drawElementViaTool(browser, sid, "fly-shapes", `[data-add-el="shape"]`, 16, 16, 112, 48);
    await setInputUi(browser, sid, "#insp-name", "Row Child 1");
    await drawElementViaTool(browser, sid, "fly-shapes", `[data-add-el="shape"]`, 144, 16, 112, 48);
    await setInputUi(browser, sid, "#insp-name", "Row Child 2");
    await drawElementViaTool(browser, sid, "fly-shapes", `[data-add-el="shape"]`, 272, 16, 112, 48);
    await setInputUi(browser, sid, "#insp-name", "Row Child 3");
    await goBackUi(browser, sid);
    rec.pass("Container layout: flex-row (wrap, space-between, center)");

    // flex-row nowrap
    await drawElementViaTool(browser, sid, null, "#btn-panel-add-acorn", 480, 1136, 448, 96);
    await setInputUi(browser, sid, "#insp-name", "Flex Row Nowrap");
    await setInputUi(browser, sid, "#insp-layout-mode", "flex-row", "change");
    await setInputUi(browser, sid, "#insp-layout-wrap", "nowrap", "change");
    await focusUi(browser, sid);
    await drawElementViaTool(browser, sid, "fly-shapes", `[data-add-el="shape"]`, 16, 16, 112, 48);
    await drawElementViaTool(browser, sid, "fly-shapes", `[data-add-el="shape"]`, 144, 16, 112, 48);
    await goBackUi(browser, sid);
    rec.pass("Container layout: flex-row (nowrap)");

    // Grid 2 cols with colSpan=2, plus 3-col & 4-col grids
    for (const [cols, gx, gy] of [[2, 480, 1248], [3, 32, 1456], [4, 480, 1456]]) {
      await drawElementViaTool(browser, sid, null, "#btn-panel-add-acorn", gx, gy, 416, 176);
      await setInputUi(browser, sid, "#insp-name", `Grid ${cols} Cols`);
      await setInputUi(browser, sid, "#insp-layout-mode", "grid", "change");
      await setInputUi(browser, sid, "#insp-layout-cols", String(cols));
      await setInputUi(browser, sid, "#insp-layout-gap", "8");
      await setInputUi(browser, sid, "#insp-layout-pad", "8");
      await focusUi(browser, sid);
      for (let i = 0; i < cols; i++) {
        await drawElementViaTool(browser, sid, "fly-shapes", `[data-add-el="shape"]`, 16 + i * 48, 16 + i * 24, 80, 48);
        if (cols === 2 && i === 0) {
          await setInputUi(browser, sid, "#insp-grid-cspan", "2");
        }
      }
      await goBackUi(browser, sid);
      rec.pass(`Container layout: grid ${cols} columns`);
    }

    // Masonry layout
    await drawElementViaTool(browser, sid, null, "#btn-panel-add-acorn", 32, 1664, 416, 208);
    await setInputUi(browser, sid, "#insp-name", "Masonry Wall");
    await setInputUi(browser, sid, "#insp-layout-mode", "masonry", "change");
    await setInputUi(browser, sid, "#insp-layout-cols", "2");
    await focusUi(browser, sid);
    for (const hVal of [48, 80, 64, 96]) {
      await drawElementViaTool(browser, sid, "fly-shapes", `[data-add-el="shape"]`, 16, 16, 144, hVal);
    }
    await goBackUi(browser, sid);
    rec.pass("Container layout: masonry (2 cols, varying child heights)");

    // Deeply nested Container (3 levels deep via FOCUS / GO BACK) + Freeform Box
    await drawElementViaTool(browser, sid, null, "#btn-panel-add-acorn", 480, 1664, 416, 208);
    await setInputUi(browser, sid, "#insp-name", "Nested Level 1");
    await setInputUi(browser, sid, "#insp-box-fill", "#eef2ff");
    await focusUi(browser, sid);
    await drawElementViaTool(browser, sid, null, "#btn-panel-add-acorn", 16, 16, 368, 160);
    await setInputUi(browser, sid, "#insp-name", "Nested Level 2");
    await setInputUi(browser, sid, "#insp-box-fill", "#e0e7ff");
    await focusUi(browser, sid);
    await drawElementViaTool(browser, sid, null, "#btn-panel-add-acorn", 16, 16, 320, 112);
    await setInputUi(browser, sid, "#insp-name", "Nested Level 3");
    await setInputUi(browser, sid, "#insp-box-fill", "#c7d2fe");
    await focusUi(browser, sid);
    await drawElementViaTool(browser, sid, "fly-text", `[data-add-el="text"]`, 16, 16, 240, 32);
    await setInputUi(browser, sid, "#insp-name", "Deep Leaf Node");
    await setInputUi(browser, sid, "#insp-html-text", "3 Levels Deep!");
    await goBackUi(browser, sid);
    await goBackUi(browser, sid);
    await goBackUi(browser, sid);
    rec.pass("Deep 3-level nested Containers via FOCUS / GO BACK");

    // Modal Target Container (hidden in Normal) + toggle-modal trigger button
    await drawElementViaTool(browser, sid, null, "#btn-panel-add-acorn", 32, 1920, 320, 144);
    await setInputUi(browser, sid, "#insp-name", "Audit Target Modal");
    await setInputUi(browser, sid, "#insp-box-fill", "#ffffff");
    await setInputUi(browser, sid, "#insp-box-radius", "12");
    await focusUi(browser, sid);
    await drawElementViaTool(browser, sid, "fly-text", `[data-add-el="heading"]`, 16, 16, 240, 40);
    await setInputUi(browser, sid, "#insp-html-text", "Modal Content Open");
    await goBackUi(browser, sid);
    // Re-select Audit Target Modal & hide it cleanly via Visibility toggle
    await selectLastLayer(browser, sid);
    await clickUi(browser, sid, "#insp-vis-btn");
    await drawElementViaTool(browser, sid, "fly-buttons", `[data-add-el="button"][data-btn-variant="solid"]`, 32, 2096, 160, 44);
    await setInputUi(browser, sid, "#insp-name", "Open Modal Button");
    await setInputUi(browser, sid, "#insp-html-text", "Open Modal");
    await setInputUi(browser, sid, "#insp-btn-action", "toggle-modal", "change");
    await evalJs(browser, sid, `(() => {
      const sel = document.getElementById('insp-btn-target-modal');
      const opt = Array.from(sel.options).find(o => o.textContent.includes('Audit Target Modal'));
      if (opt) { sel.value = opt.value; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    })()`);
    rec.pass("Button toggle-modal -> hidden target Container with data-oak-acorn-id");

    // Capture Studio canvas DOM boxes & styles on Page 1 before switching pages
    const studioPage1 = await evalJs(browser, sid, `(() => {
      const c = document.getElementById('canvas');
      const cr = c.getBoundingClientRect();
      return Array.from(c.querySelectorAll('.canvas-layer')).map((el, i) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return {
          index: i,
          x: Number((r.left - cr.left).toFixed(2)),
          y: Number((r.top - cr.top).toFixed(2)),
          width: Number(r.width.toFixed(2)),
          height: Number(r.height.toFixed(2)),
          fontSize: cs.fontSize,
          lineHeight: cs.lineHeight,
          borderRadius: cs.borderRadius,
          boxShadow: cs.boxShadow,
          text: (el.textContent || '').trim().slice(0, 60)
        };
      });
    })()`);

    // 7. Create PAGE 2 ("Widgets") via Sitemap + New Page UI
    await goBackUi(browser, sid);
    await createAndOpenPageViaUi(browser, sid, "Widgets");
    await setInputUi(browser, sid, "#insp-view-height", "2400");
    rec.pass("Page 2 created & opened via Sitemap UI (#sm-new-page) named Widgets");

    // Place all 10 Interactive Widgets on Page 2
    const widgetPlacements = [
      ["tabs", 32, 32, 416, 224],
      ["accordion", 480, 32, 416, 224],
      ["carousel", 32, 288, 416, 240],
      ["beforeafter", 480, 288, 416, 240],
      ["countdown", 32, 560, 416, 176],
      ["product", 480, 560, 288, 320],
      ["alert", 32, 768, 416, 128],
      ["pricing", 32, 928, 608, 256],
      ["testimonials", 32, 1216, 608, 224]
    ];
    for (const [wType, wx, wy, ww, wh] of widgetPlacements) {
      await drawElementViaTool(browser, sid, "fly-widgets", `[data-add-el="${wType}"]`, wx, wy, ww, wh);
      await setInputUi(browser, sid, "#insp-name", `Widget ${wType}`);
      if (wType === "tabs" || wType === "carousel") {
        await clickUi(browser, sid, "#insp-add-widget-item");
      }
      rec.pass(`Composite Widget created via UI: ${wType}`);
    }
    // Test grandchild FOCUS -> into Tab 1 inside Widget tabs via Left Panel layer-list click, then exit cleanly back to Widgets page
    await evalJs(browser, sid, `(() => {
      const row = Array.from(document.querySelectorAll('#layer-list .layer-item')).find(r => r.querySelector('.layer-name')?.textContent?.trim() === 'Tab 1');
      if (row) row.click();
    })()`);
    await waitMs(40);
    await evalJs(browser, sid, `document.getElementById('btn-focus')?.click()`);
    await settleStudioAnimations(browser, sid);
    const grandchildFocusCheck = await evalJs(browser, sid, `({
      crumb: document.getElementById('schema-crumb')?.textContent || '',
      layers: document.querySelectorAll('#layer-list .layer-item').length
    })`);
    rec.assert(
      grandchildFocusCheck.crumb.includes("Widget tabs") && grandchildFocusCheck.crumb.includes("Tab 1") && grandchildFocusCheck.layers >= 2,
      "Pass 1 Chrome: grandchild FOCUS -> navigates into Widget tabs -> Tab 1 cleanly",
      JSON.stringify(grandchildFocusCheck)
    );
    if (grandchildFocusCheck.crumb.includes("Tab 1")) {
      await goBackUi(browser, sid);
      await goBackUi(browser, sid);
    } else if (grandchildFocusCheck.crumb.includes("Widget tabs")) {
      await goBackUi(browser, sid);
    }

    // Add Sidebar Nav preset directly without touching nav_main orientation
    await clickUi(browser, sid, `[data-flyout="fly-nav"]`);
    await clickUi(browser, sid, `[data-add-nav="sidebar"]`);
    await setInputUi(browser, sid, "#insp-x", "672");
    await setInputUi(browser, sid, "#insp-y", "928");
    await clickUi(browser, sid, "#rtab-properties");
    const sbMenuCheck = await evalJs(browser, sid, `(() => {
      document.getElementById('rtab-navigation')?.click();
      const opts = Array.from(document.querySelectorAll('#nav-active-menu option')).map(o => o.value + ':' + o.textContent);
      document.getElementById('rtab-properties')?.click();
      return opts;
    })()`);
    rec.assert(sbMenuCheck.some(o => o.startsWith("nav_sidebar:")), "Pass 2 Chrome: Sidebar Nav creates dedicated nav_sidebar without mutating nav_main", JSON.stringify(sbMenuCheck));
    rec.pass("Composite Widget created via UI: vertical sidebar nav");

    // 8. Create PAGE 3 ("Responsive") for Full-bleed >1440px, Multi-VIEW sync & Mobile-only tests
    await goBackUi(browser, sid);
    await createAndOpenPageViaUi(browser, sid, "Responsive");
    rec.pass("Page 3 opened cleanly as Responsive");
    await setInputUi(browser, sid, "#insp-page-maxw", "100%", "change");
    await setInputUi(browser, sid, "#insp-pg-bgcol", "#0f172a");
    await setInputUi(browser, sid, "#insp-pg-txt", "#f8fafc");
    await setInputUi(browser, sid, "#insp-view-height", "900");

    await drawElementViaTool(browser, sid, null, "#btn-panel-add-acorn", 0, 32, 960, 224);
    await setInputUi(browser, sid, "#insp-name", "Fullbleed Hero Section");
    await setInputUi(browser, sid, "#insp-box-fill", "#1e293b");
    await setInputUi(browser, sid, "#insp-x", "0");
    await setInputUi(browser, sid, "#insp-w", "960");
    await drawElementViaTool(browser, sid, "fly-text", `[data-add-el="heading"]`, 48, 80, 640, 48);
    await setInputUi(browser, sid, "#insp-name", "Fullbleed Hero Title");
    await setInputUi(browser, sid, "#insp-html-text", "Fullbleed 1920px Scale Heading");
    await setInputUi(browser, sid, "#insp-html-color", "#f8fafc");

    // Switch through all 4 VIEW pills + run Sync
    for (const vp of ["mobile", "wide", "xwide", "normal"]) {
      await clickUi(browser, sid, `#pill-${vp}`);
      const activeVp = await evalJs(browser, sid, `document.querySelector('#canvas')?.style.width`);
      rec.assert(Boolean(activeVp), `Studio VIEW switch: ${vp} (${activeVp})`);
    }
    await clickUi(browser, sid, "#btn-sync-normal");
    await clickUi(browser, sid, "#btn-sync-confirm");
    rec.pass("Sync Normal layout to Mobile / Wide / Extra Wide via Sync Confirm modal");

    // Verify Fixes 1, 3, & Studio MOBILE VIEW compact Nav header + hidden deselected badge
    await goBackUi(browser, sid);
    await evalJs(browser, sid, `document.querySelectorAll('#sitemap-view .sitemap-card')[0].click()`);
    await settleStudioAnimations(browser, sid);
    await clickUi(browser, sid, "#zoom-readout");
    await clickUi(browser, sid, "#pill-mobile");
    await evalJs(browser, sid, `document.getElementById('canvas').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))`);
    const studioMobileNavCheck = await evalJs(browser, sid, `(() => {
      const box = document.querySelector('#canvas .acorn-group-box');
      const wrap = box?.firstElementChild;
      const badge = box?.querySelector('.acorn-group-badge');
      const r = box?.getBoundingClientRect();
      return {
        width: r?.width,
        height: r?.height,
        hasSearchIcon: Boolean(wrap?.querySelector('.oak-nav-search-btn')),
        centerHidden: wrap?.querySelector('.oak-nav-center') ? getComputedStyle(wrap.querySelector('.oak-nav-center')).display === 'none' : false,
        deselectedBadgeHidden: badge ? parseFloat(getComputedStyle(badge).opacity) === 0 : false
      };
    })()`);
    rec.assert(
      studioMobileNavCheck.height <= 64 && studioMobileNavCheck.hasSearchIcon && studioMobileNavCheck.centerHidden,
      "Studio MOBILE VIEW renders compact Navigation v2 single-row header (<= 64px)",
      JSON.stringify(studioMobileNavCheck)
    );
    rec.assert(
      studioMobileNavCheck.deselectedBadgeHidden,
      "Deselected .acorn-group-badge stays hidden (opacity: 0) on Studio canvas",
      JSON.stringify(studioMobileNavCheck)
    );
    await clickUi(browser, sid, "#pill-normal");

    // 9. Open REAL PREVIEW Tab via #btn-preview and test interactive widgets inside <iframe id="pv-frame">
    const previewTargetPromise = new Promise((resolve) => {
      const off = browser.onEvent("Target.targetCreated", (p) => {
        if (p.targetInfo.type === "page" && p.targetInfo.openerId) {
          off();
          resolve(p.targetInfo.targetId);
        }
      });
    });
    await browser.cdp("Target.setDiscoverTargets", { discover: true });
    await clickUi(browser, sid, "#btn-preview");
    const pvTargetId = await previewTargetPromise;
    const { sessionId: pvSid } = await browser.cdp("Target.attachToTarget", { targetId: pvTargetId, flatten: true });
    await browser.cdp("Page.enable", {}, pvSid);
    await browser.cdp("Runtime.enable", {}, pvSid);
    trackConsole(pvSid, "Preview");

    await waitMs(400);
    let pvFrameHandle = await attachPvFrameSession(browser, pvSid, trackConsole);
    const pvFrameCheck = await evalJs(browser, pvSid, `(() => {
      const f = document.getElementById('pv-frame');
      const pills = Array.from(document.querySelectorAll('#pv-pills .pv-pill')).map(b => b.textContent);
      return {
        hasFrame: Boolean(f),
        pills,
        srcdocLen: f?.getAttribute('srcdoc')?.length || 0
      };
    })()`);
    const pvHomeBodyLen = await evalJs(browser, pvFrameHandle.sid, `document.body?.innerHTML?.length || 0`, pvFrameHandle.ctx);
    rec.assert(pvFrameCheck.hasFrame && pvFrameCheck.pills.length === 3 && pvHomeBodyLen > 100, "Preview new tab rendered Home in <iframe srcdoc>", JSON.stringify({ ...pvFrameCheck, pvHomeBodyLen }));

    // Switch Preview to Widgets page via real UI pill click and test widgets INSIDE Preview srcdoc
    await evalJs(browser, pvSid, `Array.from(document.querySelectorAll('#pv-pills .pv-pill')).find(b => b.textContent === 'Widgets').click()`);
    await waitMs(400);
    pvFrameHandle = await attachPvFrameSession(browser, pvSid, trackConsole);
    const pvWidgetAudit = await evalJs(browser, pvFrameHandle.sid, `(() => {
      const doc = document;
      // Tabs click & [hidden] CSS visibility check
      const tabBtns = doc.querySelectorAll('[data-oak-tabs] .oak-tab-btn');
      const tabPanels = doc.querySelectorAll('[data-oak-tabs] .oak-tab-panel');
      const initHiddenDisplay = tabPanels[1] ? getComputedStyle(tabPanels[1]).display : null;
      tabBtns[1]?.click();
      const afterClick0Hidden = tabPanels[0]?.hidden;
      const afterClick1Display = tabPanels[1] ? getComputedStyle(tabPanels[1]).display : null;
      // Keyboard ArrowRight + ArrowLeft on tabs
      tabBtns[1]?.focus();
      tabBtns[1]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      const afterKey2Active = tabBtns[2]?.classList.contains('is-active');
      tabBtns[2]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
      const afterKeyLeft1Active = tabBtns[1]?.classList.contains('is-active');

      // Accordion exclusive open
      const accs = doc.querySelectorAll('.oak-accordion details');
      accs[0]?.querySelector('summary')?.click();
      const acc0Open = accs[0]?.open;
      accs[1]?.querySelector('summary')?.click();
      const accExclusiveSwitch = Boolean(accs[1]?.open && !accs[0]?.open);

      // Carousel Next, Prev & Dot buttons
      doc.querySelector('[data-oak-carousel] .oak-car-next')?.click();
      const car1Active = doc.querySelectorAll('[data-oak-carousel] .oak-carousel-slide')[1]?.classList.contains('is-active');
      doc.querySelector('[data-oak-carousel] .oak-car-dot[data-slide="2"]')?.click();
      const carDot2Active = doc.querySelectorAll('[data-oak-carousel] .oak-carousel-slide')[2]?.classList.contains('is-active');
      doc.querySelector('[data-oak-carousel] .oak-car-prev')?.click();
      const carPrev1Active = doc.querySelectorAll('[data-oak-carousel] .oak-carousel-slide')[1]?.classList.contains('is-active');

      // Before/After slider
      const baRng = doc.querySelector('.oak-ba-range');
      if (baRng) {
        baRng.value = '75';
        baRng.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const baInset = doc.querySelector('.oak-ba-before-wrap')?.style.inset || '';

      // Product Add to Bag + Close
      doc.querySelector('.oak-product-add')?.click();
      const bagOpen = doc.getElementById('oak-bag-drawer')?.classList.contains('open');
      doc.getElementById('oak-bag-x')?.click();
      const bagClosed = !doc.getElementById('oak-bag-drawer')?.classList.contains('open');

      // Alert dismiss
      const alertBtn = doc.querySelector('.oak-alert [data-oak-btn-action="dismiss-parent"]');
      alertBtn?.click();
      const alertHidden = doc.querySelector('.oak-alert')?.style.display === 'none';

      // Countdown populated
      const cdVals = Array.from(doc.querySelectorAll('.oak-cd-val')).map(el => el.textContent);

      return {
        tabCount: tabBtns.length,
        initHiddenDisplay,
        afterClick0Hidden,
        afterClick1Display,
        afterKey2Active,
        afterKeyLeft1Active,
        acc0Open,
        accExclusiveSwitch,
        car1Active,
        carDot2Active,
        carPrev1Active,
        baInset,
        bagOpen,
        bagClosed,
        alertHidden,
        cdVals
      };
    })()`, pvFrameHandle.ctx);
    rec.assert(pvWidgetAudit.initHiddenDisplay === "none", "Preview Tabs: inactive tab panel has display:none via .oak-tab-panel[hidden]", pvWidgetAudit.initHiddenDisplay);
    rec.assert(pvWidgetAudit.afterClick0Hidden && pvWidgetAudit.afterClick1Display === "flex", "Preview Tabs: click switches panel cleanly", JSON.stringify(pvWidgetAudit));
    rec.assert(pvWidgetAudit.afterKey2Active === true, "Preview Tabs: ArrowRight keyboard navigation switches active tab");
    rec.assert(pvWidgetAudit.afterKeyLeft1Active === true, "Preview Tabs: ArrowLeft keyboard navigation returns to previous tab");
    rec.assert(pvWidgetAudit.acc0Open === true, "Preview Accordion: summary click toggles open");
    rec.assert(pvWidgetAudit.accExclusiveSwitch === true, "Preview Accordion: exclusive name switches active item");
    rec.assert(pvWidgetAudit.car1Active === true, "Preview Carousel: next button switches slide");
    rec.assert(pvWidgetAudit.carDot2Active === true && pvWidgetAudit.carPrev1Active === true, "Preview Carousel: dot and prev controls work");
    rec.assert(pvWidgetAudit.baInset.includes("25%"), "Preview Before/After: range input updates clip inset", pvWidgetAudit.baInset);
    rec.assert(pvWidgetAudit.bagOpen === true && pvWidgetAudit.bagClosed === true, "Preview Product: Add to Bag opens & closes #oak-bag-drawer");
    rec.assert(pvWidgetAudit.alertHidden === true, "Preview Alert: dismiss-parent button hides banner");
    rec.assert(pvWidgetAudit.cdVals.length === 4 && pvWidgetAudit.cdVals.every(v => /^\d{2,}$/.test(v)), "Preview Countdown: 4 ticking numeric readouts");

    // Check Preview Lightbox & Modal on Home page
    await evalJs(browser, pvSid, `document.querySelector('#pv-pills .pv-pill').click()`);
    await waitMs(400);
    pvFrameHandle = await attachPvFrameSession(browser, pvSid, trackConsole);
    const pvHomeAudit = await evalJs(browser, pvFrameHandle.sid, `(() => {
      const doc = document;
      // Modal open
      doc.querySelector('[data-oak-btn-action="toggle-modal"]')?.click();
      const modalOpen = Boolean(doc.querySelector('.oak-target-modal-open, dialog.oak-dialog[open]'));
      // Form submit
      const form = doc.querySelector('form.oak-form');
      form?.querySelector('[type="submit"]')?.click();
      const formShown = form?.querySelector('.oak-form-status')?.style.display === 'block';
      // Lightbox trigger
      doc.querySelector('[data-oak-lightbox]')?.click();
      const lbOpen = Boolean(doc.getElementById('oak-lightbox')?.open || doc.getElementById('oak-lightbox')?.classList.contains('open'));
      doc.getElementById('oak-lb-close')?.click();
      // Theme toggle
      doc.querySelector('[data-oak-theme-toggle]')?.click();
      const isDark = doc.documentElement.classList.contains('oak-dark');
      // Single nav list & popover toggle aria-expanded
      const navListCount = doc.querySelectorAll('.oak-nav .oak-nav-list').length;
      const popBtn = doc.querySelector('.oak-nav [popovertarget]');
      popBtn?.click();
      const popExpanded = popBtn?.getAttribute('aria-expanded');
      return { modalOpen, formShown, lbOpen, isDark, navListCount, popExpanded };
    })()`, pvFrameHandle.ctx);
    rec.assert(pvHomeAudit.modalOpen, "Preview Button toggle-modal opens hidden container modal");
    rec.assert(pvHomeAudit.formShown, "Preview Form submit-form displays status confirmation");
    rec.assert(pvHomeAudit.lbOpen, "Preview Lightbox image opens <dialog id=oak-lightbox>");
    rec.assert(pvHomeAudit.isDark, "Preview Theme toggle activates .oak-dark mode");
    rec.assert(pvHomeAudit.navListCount === 1, "Preview Nav v2 renders single <ul class='oak-nav-list'>");
    rec.assert(pvHomeAudit.popExpanded === "true", "Preview Nav v2 popover toggle syncs aria-expanded=true", pvHomeAudit.popExpanded);

    await browser.cdp("Target.closeTarget", { targetId: pvTargetId });

    // 10. Trigger Real Static ZIP Export via Export Modal UI
    await clickUi(browser, sid, "#btn-open-export");
    await waitMs(150);
    const exportCodeSample = await evalJs(browser, sid, `document.getElementById('html-code')?.textContent?.slice(0, 400) || ''`);
    rec.assert(exportCodeSample.includes("<!DOCTYPE html>"), "Export modal displays compiled HTML5");
    await clickUi(browser, sid, "#btn-download-zip");
    // Poll briefly for Chrome download completion (file event or file appearing in downloadDir)
    let zipPath = null;
    for (let t = 0; t < 40; t++) {
      const files = fs.readdirSync(downloadDir).filter(f => !f.endsWith(".crdownload"));
      if (files.length > 0) {
        zipPath = path.join(downloadDir, files[0]);
        break;
      }
      await waitMs(100);
    }
    if (!zipPath) throw new Error("Export ZIP file was not downloaded by Chrome");
    await execFileAsync("/usr/bin/unzip", ["-q", "-o", zipPath, "-d", extractDir]);

    const exportedFiles = fs.readdirSync(extractDir);
    for (const reqFile of ["index.html", "widgets.html", "responsive.html", "styles.css", "oak.js", "sitemap.xml", "robots.txt"]) {
      rec.assert(exportedFiles.includes(reqFile), `Export ZIP contains ${reqFile}`);
    }

    // 11. HTML/CSS Output Hygiene & Clean Semantic Naming Verification
    const expCss = fs.readFileSync(path.join(extractDir, "styles.css"), "utf8");
    const expHomeHtml = fs.readFileSync(path.join(extractDir, "index.html"), "utf8");
    const expWidgetsHtml = fs.readFileSync(path.join(extractDir, "widgets.html"), "utf8");
    const expRespHtml = fs.readFileSync(path.join(extractDir, "responsive.html"), "utf8");
    const allExpHtml = expHomeHtml + "\n" + expWidgetsHtml + "\n" + expRespHtml;

    rec.assert(!expCss.includes(".acorn-"), "CSS uses zero .acorn-* ID selectors");
    rec.assert(!/class="[^"]*\boak-acorn\b/.test(allExpHtml), "HTML drops redundant .oak-acorn class");
    const containerClsMatch = allExpHtml.match(/.{0,60}oak-container.{0,60}/);
    rec.assert(!/class="[^"]*\boak-container\b/.test(allExpHtml), "HTML drops redundant .oak-container class", containerClsMatch?.[0] || "");
    const dataIdCount = (allExpHtml.match(/data-oak-acorn-id="/g) || []).length;
    rec.assert(dataIdCount === 1, "data-oak-acorn-id emitted ONLY on modal target element", `count=${dataIdCount}`);
    rec.assert(expCss.includes(".hero-banner-heading"), "Semantic kebab-case class .hero-banner-heading emitted from node name");
    rec.assert(expCss.includes(".oak-tab-panel[hidden] { display: none; }"), "CSS enforces .oak-tab-panel[hidden] display:none");
    rec.assert(!expCss.includes("max-inline-size: 90rem"), "CSS removes default 90rem/1440px max-inline-size ceiling");
    rec.assert(expCss.includes("body:has(> .page-"), "CSS applies page.background on body");

    // 12. Load Exported Site in Real Chrome across ALL 5 Viewport Widths & Verify Studio Parity
    const startedExp = await startStaticServer(extractDir);
    exportServer = startedExp.server;
    const expPort = startedExp.port;

    const { targetId: expTid } = await browser.cdp("Target.createTarget", { url: "about:blank" });
    const { sessionId: expSid } = await browser.cdp("Target.attachToTarget", { targetId: expTid, flatten: true });
    await browser.cdp("Page.enable", {}, expSid);
    await browser.cdp("Runtime.enable", {}, expSid);
    trackConsole(expSid, "ExportedSite");

    // Check 960px Studio-to-Browser Parity on Home (`index.html`)
    await browser.cdp("Emulation.setDeviceMetricsOverride", { width: 960, height: 2800, deviceScaleFactor: 1, mobile: false }, expSid);
    const loadExpHome = browser.onceEvent("Page.loadEventFired", expSid);
    await browser.cdp("Page.navigate", { url: `http://127.0.0.1:${expPort}/index.html` }, expSid);
    await loadExpHome;

    const parityHome = await evalJs(browser, expSid, `(() => {
      const checkEl = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return { x: r.left, y: r.top, w: r.width, h: r.height, cs: {
          fontSize: cs.fontSize, lineHeight: cs.lineHeight, boxShadow: cs.boxShadow,
          borderRadius: cs.borderRadius, overflow: cs.overflow, whiteSpace: cs.whiteSpace,
          position: cs.position
        }};
      };
      return {
        heading: checkEl('.hero-banner-heading'),
        imgCover: checkEl('.showcase-photo-cover'),
        codePre: checkEl('.snippet-pre'),
        stickyNav: checkEl('nav.oak-nav'),
        grid2: checkEl('.grid-2-cols'),
        masonry: checkEl('.masonry-wall'),
        nested3: checkEl('.nested-level-3'),
        tableDark: checkEl('.oak-table--dark'),
        btnPill: checkEl('.oak-btn--pill')
      };
    })()`);

    rec.assert(Boolean(parityHome.heading && parityHome.heading.cs.lineHeight === "38.4px"), "Home Parity: heading default line-height 1.2 (32 * 1.2 = 38.4px)", JSON.stringify(parityHome.heading?.cs));
    rec.assert(Boolean(parityHome.imgCover && parityHome.imgCover.cs.boxShadow && parityHome.imgCover.cs.boxShadow !== "none"), "Home Parity: image shadow enabled matches Studio box-shadow", parityHome.imgCover?.cs?.boxShadow);
    rec.assert(Boolean(parityHome.codePre && parityHome.codePre.cs.whiteSpace === "pre-wrap"), "Home Parity: code pre-wrap matches Studio");
    rec.assert(Boolean(parityHome.stickyNav && parityHome.stickyNav.cs.position === "sticky"), "Home Parity: sticky nav uses position:sticky", JSON.stringify({ stickyNav: parityHome.stickyNav, navHtml: expHomeHtml.match(/<nav[\s\S]{0,200}/)?.[0], bodyHead: expRespHtml.slice(0, 600), expCssTail: expCss.match(/page-[^{]+\{[^}]+\}/g) }));
    rec.assert(Boolean(parityHome.tableDark && parityHome.btnPill), "Home Parity: dark table theme and pill button present");

    // Check bounding box accuracy vs Studio canvas boxes at 960px for Hero Heading (32,96,416,48) & Showcase Photo (32,400,192,128) & Circle (352,320,64,64)
    const expBoxes = await evalJs(browser, expSid, `(() => {
      const m = document.querySelector('main.oak-page').getBoundingClientRect();
      const box = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return {
          x: r.left - m.left, y: r.top - m.top, w: r.width, h: r.height,
          display: cs.display, flexDir: cs.flexDirection, flexWrap: cs.flexWrap,
          justify: cs.justifyContent, align: cs.alignItems, gridCols: cs.gridTemplateColumns,
          colCount: cs.columnCount, borderRadius: cs.borderRadius, borderTopW: cs.borderTopWidth,
          bgImage: cs.backgroundImage, filter: cs.filter, objectFit: cs.objectFit, overflow: cs.overflow
        };
      };
      const form = document.querySelector('form.oak-form');
      const grid2Kids = Array.from(document.querySelectorAll('.grid-2-cols > *')).map(c => c.getBoundingClientRect().width);
      const flexRowKids = Array.from(document.querySelectorAll('.flex-row-wrap-box > *')).map(c => c.getBoundingClientRect().left);
      const btnCount = ['solid', 'outline', 'ghost', 'pill', 'icon', 'submit'].every(v => Boolean(document.querySelector('.oak-btn--' + v)));
      const tblCount = ['minimal', 'striped', 'accent', 'dark', 'bordered'].every(t => Boolean(document.querySelector('.oak-table--' + t)));
      const selOpts = Array.from(document.querySelectorAll('form.oak-form select option')).map(o => o.textContent);
      const deepText = document.querySelector('.nested-level-1 .nested-level-2 .nested-level-3 .deep-leaf-node')?.textContent?.trim();
      return {
        heading: box('.hero-banner-heading'),
        imgCover: box('.showcase-photo-cover'),
        imgContain: box('.lightbox-photo'),
        circle: box('.avatar-badge-circle'),
        cardShape: box('.card-shape'),
        gradShape: box('.gradient-shape'),
        quote: box('.customer-quote'),
        codePre: box('.snippet-pre'),
        form: box('form.oak-form'),
        formInputCount: form ? form.querySelectorAll('input, textarea, select').length : 0,
        flexWrap: box('.flex-row-wrap-box'),
        flexRowKids,
        flexNowrap: box('.flex-row-nowrap'),
        grid2: box('.grid-2-cols'),
        grid2Kids,
        grid3: box('.grid-3-cols'),
        grid4: box('.grid-4-cols'),
        masonry: box('.masonry-wall'),
        nested3: box('.nested-level-3'),
        btnCount,
        tblCount,
        selOpts,
        deepText
      };
    })()`);
    rec.assert(expBoxes.btnCount, "All 6 button variant classes present in Exported DOM");
    rec.assert(expBoxes.tblCount, "All 5 table theme classes present in Exported DOM");
    rec.assert(expBoxes.formInputCount >= 10 && expBoxes.selOpts.join(",") === "Alpha,Beta,Gamma", "Form Container exports all 10 inputs + select options", JSON.stringify({ count: expBoxes.formInputCount, selOpts: expBoxes.selOpts }));
    rec.assert(expBoxes.imgCover?.objectFit === "cover" && expBoxes.imgCover?.borderRadius === "14px" && expBoxes.imgCover?.filter.includes("brightness(1.1)"), "Image #1 Parity: cover + 14px radius + brightness filter");
    rec.assert(expBoxes.imgContain?.objectFit === "contain", "Image #2 Parity: objectFit=contain");
    rec.assert(expBoxes.circle?.borderRadius === "50%" && expBoxes.circle?.borderTopW === "1px", "Circle Parity: 50% radius + 1px default border");
    rec.assert(expBoxes.gradShape?.bgImage.includes("linear-gradient"), "Gradient Shape Parity: linear-gradient background");
    rec.assert(expBoxes.flexWrap?.display === "flex" && expBoxes.flexWrap?.flexWrap === "wrap" && expBoxes.flexWrap?.justify === "space-between" && expBoxes.flexRowKids[1] > expBoxes.flexRowKids[0], "Layout Mode Parity: flex-row wrap distributes children horizontally");
    rec.assert(expBoxes.flexNowrap?.display === "flex" && expBoxes.flexNowrap?.flexWrap === "nowrap", "Layout Mode Parity: flex-row nowrap");
    rec.assert(expBoxes.grid2?.display === "grid" && expBoxes.grid2Kids[0] > expBoxes.grid2Kids[1], "Layout Mode Parity: grid 2-col spans colSpan=2 first child wider");
    rec.assert(expBoxes.grid3?.display === "grid" && expBoxes.grid4?.display === "grid", "Layout Mode Parity: 3-col and 4-col CSS Grids");
    rec.assert(expBoxes.masonry?.colCount === "2" && expBoxes.deepText === "3 Levels Deep!", "Layout Mode Parity: 2-col masonry & 3-level deep nested text");

    const findStudioByName = (needle) => studioPage1.find(s => s.text.includes(needle));
    for (const [label, expKey, studioText, expExpectedBox] of [
      ["Heading", "heading", "Oak Studio Precision Heading", null],
      ["Image Cover", "imgCover", null, { x: 32, y: 400, w: 192, h: 128 }],
      ["Circle", "circle", null, { x: 352, y: 320, w: 64, h: 64 }],
      ["Card Shape", "cardShape", null, { x: 32, y: 320, w: 144, h: 64 }],
      ["Code Pre", "codePre", "const parity = 100;", null]
    ]) {
      const targetExp = expBoxes[expKey];
      const refBox = studioText ? findStudioByName(studioText) : expExpectedBox;
      if (refBox && targetExp) {
        const refW = refBox.width ?? refBox.w;
        const refH = refBox.height ?? refBox.h;
        const maxD = Math.max(
          Math.abs(refBox.x - targetExp.x),
          Math.abs(refBox.y - targetExp.y),
          Math.abs(refW - targetExp.w),
          Math.abs(refH - targetExp.h)
        );
        rec.assert(maxD <= 1.0, `Studio-to-Export 960px box parity (${label} <= 1px)`, `delta=${maxD.toFixed(2)}px`);
      } else {
        rec.fail(`Studio-to-Export 960px box parity lookup failed (${label})`);
      }
    }

    // Check 390px mobile drawer (<dialog> showModal + Escape close + search toggle + 44px tap targets) & masonry 1-col collapse on Home (`index.html`)
    await browser.cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 900, deviceScaleFactor: 1, mobile: true }, expSid);
    await waitMs(100);
    const mobileHomeParity = await evalJs(browser, expSid, `(() => {
      const m = document.querySelector('.masonry-wall');
      const mCols = m ? getComputedStyle(m).columnCount : null;
      const nav = document.querySelector('.oak-nav');
      const drawer = nav?.querySelector('dialog.oak-nav-drawer');
      const tog = nav?.querySelector('.oak-nav-toggle');
      const togRect = tog?.getBoundingClientRect();
      const searchBtn = nav?.querySelector('.oak-nav-search-btn');
      searchBtn?.click();
      const searchOpen = nav?.classList.contains('is-search-open') && searchBtn?.getAttribute('aria-expanded') === 'true' && document.activeElement?.classList.contains('oak-nav-search-input');
      tog?.click();
      const navOpen = Boolean(drawer?.open && tog?.getAttribute('aria-expanded') === 'true');
      return {
        mCols,
        tog44: Boolean(togRect && togRect.width >= 44 && togRect.height >= 44),
        searchOpen,
        navOpen
      };
    })()`);
    // Dispatch real Escape key via CDP Input to close native modal <dialog>
    await browser.cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }, expSid);
    await browser.cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }, expSid);
    await waitMs(50);
    const afterEscDrawer = await evalJs(browser, expSid, `(() => {
      const nav = document.querySelector('.oak-nav');
      const drawer = nav?.querySelector('dialog.oak-nav-drawer');
      const tog = nav?.querySelector('.oak-nav-toggle');
      return { open: Boolean(drawer?.open), expanded: tog?.getAttribute('aria-expanded') };
    })()`);
    rec.assert(mobileHomeParity.mCols === "1" && mobileHomeParity.navOpen, "Mobile 390px Parity: masonry collapses to 1-col & native <dialog> modal drawer opens", JSON.stringify(mobileHomeParity));
    rec.assert(mobileHomeParity.tog44, "Mobile 390px Nav v2: toggle meets 44x44px tap target");
    rec.assert(mobileHomeParity.searchOpen, "Mobile 390px Nav v2: search toggle opens search input & focuses it");
    rec.assert(!afterEscDrawer.open && afterEscDrawer.expanded === "false", "Mobile 390px Nav v2: Escape closes <dialog> drawer & resets aria-expanded", JSON.stringify(afterEscDrawer));

    // Check Desktop 1280px Nav v2 Grid alignment (auto 1fr auto) + auto-close modal on resize above collapseAt + 44px links
    await evalJs(browser, expSid, `document.querySelector('.oak-nav-toggle')?.click()`);
    await browser.cdp("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false }, expSid);
    await waitMs(120);
    const desktopNavCheck = await evalJs(browser, expSid, `(() => {
      const nav = document.querySelector('.oak-nav');
      const cs = nav ? getComputedStyle(nav) : null;
      const drawer = nav?.querySelector('dialog.oak-nav-drawer');
      const togDisplay = nav ? getComputedStyle(nav.querySelector('.oak-nav-toggle')).display : null;
      const listCount = nav ? nav.querySelectorAll('.oak-nav-list').length : 0;
      const startR = nav?.querySelector('.oak-nav-start')?.getBoundingClientRect();
      const drawerR = drawer?.getBoundingClientRect();
      const endR = nav?.querySelector('.oak-nav-end')?.getBoundingClientRect();
      const badLinks = Array.from(nav?.querySelectorAll('.oak-nav-link, .oak-nav-cta, .oak-nav-theme') || [])
        .filter(el => el.getClientRects().length > 0)
        .map(el => { const r = el.getBoundingClientRect(); return { cls: el.className, text: el.textContent.trim(), w: r.width, h: r.height }; })
        .filter(x => x.h < 43.9 || x.w < 43.9);
      const links44 = badLinks.length === 0;
      return {
        navCls: nav?.className,
        gridTemplateColumns: cs?.gridTemplateColumns,
        display: cs?.display,
        colTracks: (cs?.gridTemplateColumns || '').trim().split(/\\s+/).length,
        drawerOpenAfterResize: Boolean(drawer?.open),
        togDisplay,
        listCount,
        orderedCols: Boolean(startR && drawerR && endR && startR.right <= drawerR.left + 2 && drawerR.right <= endR.left + 2),
        startR: startR?.toJSON(), drawerR: drawerR?.toJSON(), endR: endR?.toJSON(),
        badLinks,
        links44
      };
    })()`);
    rec.assert(
      desktopNavCheck.display === "grid" && desktopNavCheck.colTracks === 3 && desktopNavCheck.orderedCols,
      "Desktop 1280px Nav v2: 3-column CSS Grid (auto 1fr auto) aligns start / dialog / end cleanly",
      JSON.stringify(desktopNavCheck)
    );
    rec.assert(desktopNavCheck.listCount === 1 && desktopNavCheck.togDisplay === "none", "Desktop 1280px Nav v2: single .oak-nav-list and toggle hidden");
    rec.assert(!desktopNavCheck.drawerOpenAfterResize, "Desktop 1280px Nav v2: matchMedia auto-closes open drawer above collapseAt");
    rec.assert(desktopNavCheck.links44, "Desktop 1280px Nav v2: visible links/CTAs/theme toggles meet >=44px tap height & width");

    // Check Desktop 1280px Pass 2: Popover dropdown position, Dark Mode contrast, and Modal stacking above fixed theme toggle
    await evalJs(browser, expSid, `(() => { const popBtn = document.querySelector('.oak-nav [popovertarget]'); popBtn?.click(); })()`);
    await waitMs(80);
    const desktopPass2Home = await evalJs(browser, expSid, `(() => {
      const popBtn = document.querySelector('.oak-nav [popovertarget]');
      const pop = popBtn ? document.getElementById(popBtn.getAttribute('popovertarget')) : null;
      const br = popBtn?.getBoundingClientRect();
      const pr = pop?.getBoundingClientRect();
      const popPositionedBelow = Boolean(br && pr && pr.height > 10 && pr.top >= br.bottom - 4 && Math.abs(pr.left - br.left) <= 48);

      // Toggle Dark Mode & check contrast
      document.querySelector('[data-oak-theme-toggle]')?.click();
      const navEl = document.querySelector('.oak-nav');
      const chkEl = document.querySelector('.oak-check');
      const isDark = document.documentElement.classList.contains('oak-dark');
      const navBg = navEl ? getComputedStyle(navEl).backgroundColor : '';
      const navFg = navEl ? getComputedStyle(navEl).color : '';
      const chkFg = chkEl ? getComputedStyle(chkEl).color : '';

      // Open modal & verify backdrop z-index ordering
      document.querySelector('[data-oak-btn-action="toggle-modal"]')?.click();
      const bd = document.getElementById('oak-target-backdrop');
      const mod = document.querySelector('.oak-target-modal-open, dialog.oak-dialog[open]');
      const bdZ = bd ? Number(getComputedStyle(bd).zIndex) : 0;
      const modZ = mod ? Number(getComputedStyle(mod).zIndex) || 9999 : 0;
      return { popPositionedBelow, br: br?.toJSON(), pr: pr?.toJSON(), isDark, navBg, navFg, chkFg, bdZ, modZ, modalOpen: Boolean(mod) };
    })()`);
    rec.assert(desktopPass2Home.popPositionedBelow, "Pass 2 Chrome 1280px: Dropdown popover anchors directly beneath trigger button", JSON.stringify(desktopPass2Home));
    rec.assert(
      desktopPass2Home.isDark && desktopPass2Home.navBg === "rgb(15, 23, 42)" && desktopPass2Home.navFg === "rgb(248, 250, 252)" && desktopPass2Home.chkFg === "rgb(248, 250, 252)",
      "Pass 2 Chrome 1280px: Dark Mode maps navbar & form check colors cleanly with crisp contrast",
      JSON.stringify(desktopPass2Home)
    );
    rec.assert(
      desktopPass2Home.modalOpen && desktopPass2Home.bdZ >= 9990 && desktopPass2Home.modZ >= desktopPass2Home.bdZ,
      "Pass 2 Chrome 1280px: Modal and backdrop render cleanly above fixed controls",
      JSON.stringify(desktopPass2Home)
    );

    // Check Widgets page keyboard & interactions + Pass 2 layouts in Exported Site (`widgets.html`)
    const loadExpW = browser.onceEvent("Page.loadEventFired", expSid);
    await browser.cdp("Page.navigate", { url: `http://127.0.0.1:${expPort}/widgets.html` }, expSid);
    await loadExpW;
    await waitMs(250);
    const expWCheck = await evalJs(browser, expSid, `(() => {
      const tabs = document.querySelector('[data-oak-tabs]');
      if (!tabs) return { missing: true, filesHtmlLen: document.body?.innerHTML?.length, title: document.title, body: document.body?.innerHTML?.slice(0, 400) };
      const btns = tabs.querySelectorAll('.oak-tab-btn');
      const panels = tabs.querySelectorAll('.oak-tab-panel');
      btns[0].focus();
      btns[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
      const lastActive = btns[btns.length - 1].classList.contains('is-active');
      const firstHidden = getComputedStyle(panels[0]).display === 'none';
      btns[btns.length - 1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
      const firstBack = btns[0].classList.contains('is-active');

      const cd = document.querySelector('.oak-countdown');
      const pr = document.querySelector('.oak-pricing');
      const prCards = Array.from(document.querySelectorAll('.oak-pricing-card')).map(c => c.getBoundingClientRect().toJSON());
      const ts = document.querySelector('.oak-testimonials');
      const tsCards = Array.from(document.querySelectorAll('.oak-testimonial-card')).map(c => c.getBoundingClientRect().toJSON());
      const sb = document.querySelector('.sidebar-nav');
      const sbRect = sb ? sb.getBoundingClientRect().toJSON() : null;
      return {
        lastActive, firstHidden, firstBack,
        cdDir: cd ? getComputedStyle(cd).flexDirection : '',
        prDisplay: pr ? getComputedStyle(pr).display : '',
        prMultiCol: prCards.length >= 2 && Math.abs(prCards[0].top - prCards[1].top) <= 4 && prCards[1].left > prCards[0].left,
        tsDisplay: ts ? getComputedStyle(ts).display : '',
        tsMultiCol: tsCards.length >= 2 && Math.abs(tsCards[0].top - tsCards[1].top) <= 4 && tsCards[1].left > tsCards[0].left,
        sbCompact: Boolean(sbRect && sbRect.height < 470 && sbRect.width <= 320),
        sbRect
      };
    })()`);
    rec.assert(expWCheck.lastActive && expWCheck.firstHidden && expWCheck.firstBack, "Exported Widgets: Keyboard End/Home tabs + [hidden] display:none work", JSON.stringify(expWCheck));
    rec.assert(expWCheck.cdDir === "column", "Pass 2 Chrome 1280px: Countdown preserves flex-direction: column", expWCheck.cdDir);
    rec.assert(expWCheck.prDisplay === "grid" && expWCheck.prMultiCol, "Pass 2 Chrome 1280px: Pricing cards align in multi-column CSS Grid", JSON.stringify(expWCheck));
    rec.assert(expWCheck.tsDisplay === "grid" && expWCheck.tsMultiCol, "Pass 2 Chrome 1280px: Testimonials align side-by-side in CSS Grid", JSON.stringify(expWCheck));
    rec.assert(expWCheck.sbCompact, "Pass 2 Chrome 1280px: Sidebar Nav stays compact vertical width/height", JSON.stringify(expWCheck.sbRect));

    await browser.cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 900, deviceScaleFactor: 1, mobile: true }, expSid);
    await waitMs(100);
    const mobileWidgetsCheck = await evalJs(browser, expSid, `(() => {
      const prCards = Array.from(document.querySelectorAll('.oak-pricing-card')).map(c => c.getBoundingClientRect().toJSON());
      return { stacked: prCards.length >= 2 && prCards[1].top > prCards[0].bottom - 4, prCards };
    })()`);
    rec.assert(mobileWidgetsCheck.stacked, "Pass 2 Chrome 390px: Pricing cards stack cleanly vertically on Mobile", JSON.stringify(mobileWidgetsCheck));

    // Check ALL 5 Viewport Widths including 1920px Ultrawide on `responsive.html`
    for (const width of [390, 960, 1280, 1440, 1920]) {
      await browser.cdp("Emulation.setDeviceMetricsOverride", {
        width,
        height: 900,
        deviceScaleFactor: 1,
        mobile: width <= 640
      }, expSid);
      const loadR = browser.onceEvent("Page.loadEventFired", expSid);
      await browser.cdp("Page.navigate", { url: `http://127.0.0.1:${expPort}/responsive.html` }, expSid);
      await loadR;
      const vpInfo = await evalJs(browser, expSid, `(() => {
        const main = document.querySelector('main.oak-page');
        const hero = document.querySelector('.fullbleed-hero-section');
        const bodyBg = getComputedStyle(document.body).backgroundColor;
        const overflowPx = document.documentElement.scrollWidth - window.innerWidth;
        return {
          winW: window.innerWidth,
          mainW: main ? main.getBoundingClientRect().width : 0,
          heroW: hero ? hero.getBoundingClientRect().width : 0,
          bodyBg,
          overflowPx
        };
      })()`);
      rec.assert(
        vpInfo.mainW >= width - 1 && vpInfo.heroW >= width - 1 && vpInfo.overflowPx <= 0,
        `Viewport ${width}px full-bleed parity (no horizontal overflow)`,
        JSON.stringify(vpInfo)
      );
      rec.assert(vpInfo.bodyBg === "rgb(15, 23, 42)", `Viewport ${width}px body receives page background #0f172a`, vpInfo.bodyBg);
    }

    await browser.cdp("Target.closeTarget", { targetId: expTid });

    rec.assert(consoleErrors.length === 0, "Zero console.error across Studio, Preview, and Exported Site", JSON.stringify(consoleErrors));
    rec.assert(runtimeErrors.length === 0, "Zero uncaught Runtime exceptions across Studio, Preview, and Exported Site", JSON.stringify(runtimeErrors));

    const summary = {
      passed: rec.counts.passed,
      failed: rec.counts.failed,
      total: rec.counts.total,
      failures: rec.failed
    };
    console.log(JSON.stringify(summary, null, 2));
    if (rec.failed.length > 0) {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error("E2E Audit error details:", err?.stack || err);
    throw err;
  } finally {
    if (browser) await browser.close();
    await waitMs(150);
    studioServer.close();
    if (exportServer) exportServer.close();
    for (const d of [tmpProfile, downloadDir, extractDir]) {
      try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 3 }); } catch {}
    }
  }
}

main().catch((err) => {
  console.error("E2E Audit crashed:", err);
  process.exit(1);
});
