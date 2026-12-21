import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { execFileSync, spawn } from "node:child_process";
import { pathToFileURL } from "node:url";

import { VIEWPORTS, VP_ORDER } from "../src/core/constants.js";
import { parseOakProject } from "../src/core/oakFile.js";
import { createDefaultOakProject, getLeafHtmlChild } from "../src/core/schema.js";
import { createStudioState } from "../src/core/state.js";
import { compileProject } from "../src/compiler/index.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const SAMPLE_OAK_PATH = process.env.OAK_SAMPLE_PATH || path.resolve(REPO_ROOT, "..", "oakTest/sample/Aetheris Abyssal Observatory.oak");
const ARTIST_OAK_PATH = process.env.OAK_ARTIST_PATH || path.resolve(REPO_ROOT, "..", "oakTest/sample/artist.oak");
const OUT_DIR = process.env.OAK_BENCHMARK_OUT_DIR || path.resolve(REPO_ROOT, "..", "oakTest/academic");
const CHROME_PATH = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const MIME_MAP = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml"
};

async function loadLegacyExporter() {
  const legacySrc = execFileSync("git", ["show", "9e350eb~1:src/compiler/staticExporter.js"], {
    cwd: REPO_ROOT,
    encoding: "utf8"
  });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "oak-legacy-comp-"));
  const constantsUrl = pathToFileURL(path.join(REPO_ROOT, "src/core/constants.js")).href;
  const schemaUrl = pathToFileURL(path.join(REPO_ROOT, "src/core/schema.js")).href;
  const renderUrl = pathToFileURL(path.join(REPO_ROOT, "src/ui/renderElement.js")).href;

  const rewritten = legacySrc
    .replace("../core/constants.js", constantsUrl)
    .replace("../core/schema.js", schemaUrl)
    .replace("../ui/renderElement.js", renderUrl);

  const legacyPath = path.join(tmpDir, "staticExporter.legacy.mjs");
  fs.writeFileSync(legacyPath, rewritten, "utf8");
  const mod = await import(pathToFileURL(legacyPath).href);
  return {
    compileLegacy: mod.compileProjectToStaticFiles,
    cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true })
  };
}

function measureCssStructure(cssText) {
  const clean = String(cssText || "").replace(/\/\*[\s\S]*?\*\//g, "");
  // Count leaf rule blocks (`selector { decls }`) ignoring `@layer` / `@media` / `@supports` outer wrappers
  const ruleMatches = [...clean.matchAll(/([^{}@]+)\{([^{}]*)\}/g)];
  let ruleCount = 0;
  let selectorCount = 0;
  let sharedSemanticClasses = new Set();
  let instanceClasses = new Set();

  for (const m of ruleMatches) {
    const selStr = m[1].trim();
    if (!selStr || selStr.startsWith("@") || /^(from|to|\d+%)$/.test(selStr)) continue;
    ruleCount += 1;
    const parts = selStr.split(",").map(s => s.trim()).filter(Boolean);
    selectorCount += parts.length;
    for (const p of parts) {
      const clsMatches = [...p.matchAll(/\.(oak-[a-z0-9-]+-\d+)/gi)];
      clsMatches.forEach(cm => sharedSemanticClasses.add(cm[1]));
      const instMatches = [...p.matchAll(/\.(acorn-[a-z0-9_-]+)/gi)];
      instMatches.forEach(im => instanceClasses.add(im[1]));
    }
  }
  return {
    ruleCount,
    selectorCount,
    sharedSemanticClassCount: sharedSemanticClasses.size,
    instanceSelectorCount: instanceClasses.size
  };
}

function summarizeFiles(files) {
  let htmlBytes = 0;
  let inlineScriptBytes = 0;
  let cssBytes = 0;
  let jsBytes = 0;
  let totalRawBytes = 0;
  let totalGzipBytes = 0;
  let cssContent = "";

  for (const f of files) {
    const buf = typeof f.content === "string" ? Buffer.from(f.content, "utf8") : Buffer.from(f.content);
    const gz = zlib.gzipSync(buf, { level: 9 }).byteLength;
    totalRawBytes += buf.byteLength;
    totalGzipBytes += gz;
    if (f.path.endsWith(".html")) {
      htmlBytes += buf.byteLength;
      const scripts = [...String(f.content).matchAll(/<script\b(?![^>]*application\/ld\+json)(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
      for (const s of scripts) inlineScriptBytes += Buffer.byteLength(s[1], "utf8");
    } else if (f.path.endsWith(".css")) {
      cssBytes += buf.byteLength;
      cssContent += String(f.content) + "\n";
    } else if (f.path.endsWith(".js")) {
      jsBytes += buf.byteLength;
    }
  }

  const cssMetrics = measureCssStructure(cssContent);
  return {
    fileCount: files.length,
    htmlBytes,
    cssBytes,
    jsBytes,
    inlineScriptBytes,
    totalScriptBytes: jsBytes + inlineScriptBytes,
    totalRawBytes,
    totalGzipBytes,
    ...cssMetrics
  };
}

function pctReduction(legacyVal, newVal) {
  if (!legacyVal) return 0;
  return Number((((legacyVal - newVal) / legacyVal) * 100).toFixed(2));
}

function runOutputEconomyBenchmark(project, label, compileLegacy) {
  const legacyFiles = compileLegacy(structuredClone(project));
  const compiledNew = compileProject(structuredClone(project));
  const newFiles = [
    ...compiledNew.pages.map(p => ({ path: p.filename, content: p.html })),
    { path: "styles.css", content: compiledNew.css },
    { path: "oak.js", content: compiledNew.js },
    { path: "sitemap.xml", content: "<?xml version=\"1.0\"?><urlset/>" },
    { path: "robots.txt", content: "User-agent: *\nAllow: /\nSitemap: /sitemap.xml\n" },
    ...(compiledNew.assets || []).map(a => ({ path: a.path, content: a.content }))
  ];

  // Ensure canonical sitemap bytes are counted cleanly matching staticExporter
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${compiledNew.pages.map(p => `  <url><loc>/${p.filename}</loc></url>`).join("\n")}\n</urlset>\n`;
  newFiles.find(f => f.path === "sitemap.xml").content = sitemapXml;

  const leg = summarizeFiles(legacyFiles);
  const modern = summarizeFiles(newFiles);

  return {
    project: label,
    legacy: leg,
    newCompiler: {
      ...modern,
      irClassCount: compiledNew.ir.styles.classes.length,
      irTokenCount: Object.keys(compiledNew.ir.tokens.cssVars).length
    },
    reductionPct: {
      htmlBytes: pctReduction(leg.htmlBytes, modern.htmlBytes),
      cssBytes: pctReduction(leg.cssBytes, modern.cssBytes),
      scriptBytes: pctReduction(leg.totalScriptBytes, modern.totalScriptBytes),
      totalRawBytes: pctReduction(leg.totalRawBytes, modern.totalRawBytes),
      totalGzipBytes: pctReduction(leg.totalGzipBytes, modern.totalGzipBytes),
      cssSelectors: pctReduction(leg.selectorCount, modern.selectorCount)
    }
  };
}

function startStaticServer(compiled) {
  const fileMap = new Map();
  for (const p of compiled.pages) fileMap.set(`/${p.filename}`, { buf: Buffer.from(p.html, "utf8"), ext: ".html" });
  fileMap.set("/", fileMap.get("/index.html"));
  fileMap.set("/styles.css", { buf: Buffer.from(compiled.css, "utf8"), ext: ".css" });
  fileMap.set("/oak.js", { buf: Buffer.from(compiled.js, "utf8"), ext: ".js" });
  for (const a of compiled.assets || []) {
    fileMap.set(`/${a.path}`, { buf: Buffer.from(a.content), ext: path.extname(a.path) });
  }

  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || "/").split("?")[0];
      const entry = fileMap.get(reqPath);
      if (!entry) {
        res.writeHead(404);
        res.end("Not Found");
        return;
      }
      res.writeHead(200, { "Content-Type": MIME_MAP[entry.ext] || "application/octet-stream" });
      res.end(entry.buf);
    });
    server.listen(0, "127.0.0.1", () => {
      resolve({ server, port: server.address().port });
    });
  });
}

async function launchChromeCdp() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "oak-chrome-cdp-"));
  const proc = spawn(CHROME_PATH, [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--remote-debugging-port=0",
    `--user-data-dir=${userDataDir}`,
    "about:blank"
  ], { stdio: ["ignore", "pipe", "pipe"] });

  const wsUrl = await new Promise((resolve, reject) => {
    let stderr = "";
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for Chrome DevTools WS. stderr:\n${stderr}`)), 15000);
    proc.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    proc.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited early (${code}): ${stderr}`));
    });
  });

  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    ws.addEventListener("open", res, { once: true });
    ws.addEventListener("error", rej, { once: true });
  });

  let nextId = 1;
  const pending = new Map();
  const listeners = new Map();

  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${msg.error.message} (${msg.error.code})`));
      else resolve(msg.result);
    } else if (msg.method && listeners.has(msg.method)) {
      for (const fn of listeners.get(msg.method)) fn(msg.params, msg.sessionId);
    }
  });

  const cdp = (method, params = {}, sessionId = undefined) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
    ws.send(JSON.stringify(payload));
  });

  const onceEvent = (method, sessionId = undefined, timeoutMs = 15000) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${method}`)), timeoutMs);
    const handler = (params, sid) => {
      if (sessionId && sid !== sessionId) return;
      clearTimeout(timer);
      const list = listeners.get(method) || [];
      listeners.set(method, list.filter(f => f !== handler));
      resolve(params);
    };
    listeners.set(method, [...(listeners.get(method) || []), handler]);
  });

  const targets = await cdp("Target.getTargets");
  let pageTarget = targets.targetInfos.find(t => t.type === "page");
  if (!pageTarget) {
    const created = await cdp("Target.createTarget", { url: "about:blank" });
    pageTarget = { targetId: created.targetId };
  }
  const { sessionId } = await cdp("Target.attachToTarget", { targetId: pageTarget.targetId, flatten: true });
  await cdp("Page.enable", {}, sessionId);
  await cdp("Runtime.enable", {}, sessionId);

  return {
    cdp,
    onceEvent,
    sessionId,
    close: async () => {
      try { ws.close(); } catch {}
      const exited = new Promise(res => proc.once("exit", res));
      proc.kill("SIGKILL");
      await Promise.race([exited, new Promise(res => setTimeout(res, 1000))]);
      try { fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {}
    }
  };
}

function collectExpectedBoxes(page, vpKey, irPage) {
  const emptyFallback = vpKey !== "normal" && irPage.emptyViews?.[vpKey];
  const srcViewKey = emptyFallback ? "normal" : vpKey;
  const viewAcorn = (page.children || []).find(v => v.viewKey === srcViewKey);
  const srcBaseW = VIEWPORTS[srcViewKey].width;
  const targetVpW = VIEWPORTS[vpKey].width;
  const scaleX = targetVpW / srcBaseW;
  const out = new Map();

  // Map ID from canonical IR (note emptyFallback renders normal node IDs; non-empty uses synced viewSyncId -> IR id)
  const irByMatchKey = new Map();
  const indexIr = (list, pathPrefix = "") => {
    (list || []).forEach((n, i) => {
      const mk = n.viewSyncId ? `vs:${n.viewSyncId}` : `path:${pathPrefix ? `${pathPrefix}.${i}` : i}`;
      irByMatchKey.set(mk, n);
      if (n.children) indexIr(n.children, pathPrefix ? `${pathPrefix}.${i}` : String(i));
    });
  };
  indexIr(irPage.children);

  const walkView = (list, pathPrefix = "", parentMode = "freeform", parentOrigin = { x: 0, y: 0 }, parentScaleX = scaleX) => {
    (list || []).forEach((node, idx) => {
      if (node.visible === false) return;
      const leafChild = getLeafHtmlChild(node);
      const isContainer = node.type === "group" && !leafChild;
      const mk = node.viewSyncId ? `vs:${node.viewSyncId}` : `path:${pathPrefix ? `${pathPrefix}.${idx}` : idx}`;
      const irNode = irByMatchKey.get(mk);
      const uid = irNode?.id || node.id;

      const absX = parentMode === "freeform" ? parentOrigin.x + (node.x || 0) * parentScaleX : null;
      const absY = parentMode === "freeform" ? parentOrigin.y + (node.y || 0) : null;
      const expW = (node.width || 120) * parentScaleX;
      const expH = node.height || 32;

      out.set(uid, {
        uid,
        instanceClass: irNode?.instanceClass || null,
        name: node.name || uid,
        type: leafChild ? leafChild.type : (node.widgetRole || node.type),
        layoutMode: isContainer ? (node.layout?.mode || "freeform") : "leaf",
        parentLayoutMode: parentMode,
        inFreeform: parentMode === "freeform",
        fallbackScaled: emptyFallback,
        expected: { x: absX, y: absY, width: expW, height: expH }
      });

      if (isContainer && Array.isArray(node.children)) {
        const mode = node.layout?.mode || "freeform";
        const childScaleX = mode === "freeform" && !emptyFallback ? 1 : parentScaleX;
        walkView(
          node.children,
          pathPrefix ? `${pathPrefix}.${idx}` : String(idx),
          mode,
          { x: absX ?? 0, y: absY ?? 0 },
          childScaleX
        );
      }
    });
  };

  walkView(viewAcorn?.children || []);
  return out;
}

function classifyOutlierReason(expMeta, domRect, deltas) {
  const reasons = [];
  if (expMeta.fallbackScaled) reasons.push("unsynced VIEW falling back from normal 960px");
  if (!expMeta.inFreeform) reasons.push(`flow-container child (${expMeta.parentLayoutMode})`);
  if (domRect.position === "sticky") {
    reasons.push("sticky nav sorted last in DOM by high zIndex");
  }
  if (deltas.dy > 1 && ["text", "heading", "quote", "list", "code", "carousel", "image"].includes(expMeta.type)) {
    reasons.push("UA default block margin on typography/media element");
  }
  if (deltas.dh > 1) {
    reasons.push("intrinsic content height exceeds CSS min-block-size (min-height allows expansion)");
  }
  if (reasons.length === 0) reasons.push("CSS layout/subpixel box difference");
  return reasons.join("; ");
}

async function runBoundingBoxParityBenchmark(project, label) {
  const compiled = compileProject(structuredClone(project));
  const { server, port } = await startStaticServer(compiled);
  const browser = await launchChromeCdp();

  const perViewport = [];
  const outliers = [];
  let totalChecked = 0;
  let totalWithin1px = 0;
  let freeformChecked = 0;
  let freeformWithin1px = 0;
  let sumMaxDelta = 0;
  let globalMaxDelta = 0;

  try {
    for (let pIdx = 0; pIdx < compiled.pages.length; pIdx++) {
      const compPage = compiled.pages[pIdx];
      const irPage = compiled.ir.pages[pIdx];
      const rawPage = project.root.children[pIdx];

      for (const vpKey of VP_ORDER) {
        const vp = VIEWPORTS[vpKey];
        await browser.cdp("Emulation.setDeviceMetricsOverride", {
          width: vp.width,
          height: 2600,
          deviceScaleFactor: 1,
          mobile: vpKey === "mobile"
        }, browser.sessionId);

        const loadPromise = browser.onceEvent("Page.loadEventFired", browser.sessionId);
        await browser.cdp("Page.navigate", { url: `http://127.0.0.1:${port}/${compPage.filename}` }, browser.sessionId);
        await loadPromise;

        const expectedMap = collectExpectedBoxes(rawPage, vpKey, irPage);
        const classLookup = Array.from(expectedMap.entries()).map(([uid, meta]) => ({
          uid,
          cls: meta.instanceClass
        })).filter(x => x.cls);

        const evalRes = await browser.cdp("Runtime.evaluate", {
          awaitPromise: true,
          returnByValue: true,
          expression: `(async () => {
            if (document.fonts && document.fonts.ready) await document.fonts.ready;
            await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
            const pageEl = document.querySelector(".oak-page");
            const pr = pageEl ? pageEl.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth, height: 0 };
            const targets = ${JSON.stringify(classLookup)};
            const nodes = targets.map(({ uid, cls }) => {
              const el = document.querySelector('.' + cls);
              if (!el) return null;
              const cs = getComputedStyle(el);
              if (cs.display === "none") return null;
              const r = el.getBoundingClientRect();
              return {
                uid,
                tag: el.tagName.toLowerCase(),
                position: cs.position,
                marginTop: parseFloat(cs.marginTop) || 0,
                x: r.left - pr.left,
                y: r.top - pr.top,
                width: r.width,
                height: r.height
              };
            }).filter(Boolean);
            return { pageRect: { x: pr.left, y: pr.top, width: pr.width, height: pr.height }, nodes };
          })()`
        }, browser.sessionId);

        const measured = evalRes.result.value;
        let vpChecked = 0;
        let vpWithin1px = 0;
        let vpMaxDelta = 0;

        for (const dom of measured.nodes) {
          const expMeta = expectedMap.get(dom.uid);
          if (!expMeta) continue;
          const exp = expMeta.expected;
          // For flow children (`inFreeform === false`), compare dimensions + top/left only when freeform; report all deltas cleanly
          const dx = exp.x !== null ? Math.abs(dom.x - exp.x) : 0;
          const dy = exp.y !== null ? Math.abs(dom.y - exp.y) : 0;
          const dw = Math.abs(dom.width - exp.width);
          const dh = Math.abs(dom.height - exp.height);
          const maxD = Number(Math.max(dx, dy, dw, dh).toFixed(2));

          totalChecked += 1;
          vpChecked += 1;
          sumMaxDelta += maxD;
          if (maxD > globalMaxDelta) globalMaxDelta = maxD;
          if (maxD > vpMaxDelta) vpMaxDelta = maxD;

          const pass = maxD <= 1.0;
          if (pass) {
            totalWithin1px += 1;
            vpWithin1px += 1;
          } else {
            outliers.push({
              page: irPage.name,
              viewport: vpKey,
              viewportWidth: vp.width,
              uid: dom.uid,
              name: expMeta.name,
              type: expMeta.type,
              inFreeform: expMeta.inFreeform,
              expected: {
                x: exp.x !== null ? Number(exp.x.toFixed(2)) : null,
                y: exp.y !== null ? Number(exp.y.toFixed(2)) : null,
                width: Number(exp.width.toFixed(2)),
                height: Number(exp.height.toFixed(2))
              },
              actual: {
                x: Number(dom.x.toFixed(2)),
                y: Number(dom.y.toFixed(2)),
                width: Number(dom.width.toFixed(2)),
                height: Number(dom.height.toFixed(2))
              },
              deltas: {
                dx: Number(dx.toFixed(2)),
                dy: Number(dy.toFixed(2)),
                dw: Number(dw.toFixed(2)),
                dh: Number(dh.toFixed(2)),
                max: maxD
              },
              reason: classifyOutlierReason(expMeta, dom, { dx, dy, dw, dh })
            });
          }

          if (expMeta.inFreeform) {
            freeformChecked += 1;
            if (pass) freeformWithin1px += 1;
          }
        }

        perViewport.push({
          page: irPage.name,
          filename: compPage.filename,
          viewport: vpKey,
          width: vp.width,
          fallbackFromNormal: Boolean(vpKey !== "normal" && irPage.emptyViews?.[vpKey]),
          elementsChecked: vpChecked,
          within1px: vpWithin1px,
          within1pxPct: vpChecked ? Number(((vpWithin1px / vpChecked) * 100).toFixed(1)) : 100,
          maxDeltaPx: vpMaxDelta
        });
      }
    }
  } finally {
    await browser.close();
    server.close();
  }

  return {
    project: label,
    totalChecked,
    within1px: totalWithin1px,
    within1pxPct: totalChecked ? Number(((totalWithin1px / totalChecked) * 100).toFixed(2)) : 100,
    freeformChecked,
    freeformWithin1px,
    freeformWithin1pxPct: freeformChecked ? Number(((freeformWithin1px / freeformChecked) * 100).toFixed(2)) : 100,
    meanMaxDeltaPx: totalChecked ? Number((sumMaxDelta / totalChecked).toFixed(2)) : 0,
    maxDeltaPx: globalMaxDelta,
    perViewport,
    outliers
  };
}

async function runLighthouseAudit(url, preset = "mobile") {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "oak-lh-json-"));
  const outFile = path.join(outDir, "lhr.json");
  const args = [
    "--yes",
    "lighthouse",
    url,
    "--output=json",
    `--output-path=${outFile}`,
    "--quiet",
    "--only-categories=performance,accessibility,best-practices,seo",
    "--chrome-flags=--headless=new --no-sandbox --disable-gpu"
  ];
  if (preset === "desktop") args.push("--preset=desktop");

  try {
    await new Promise((resolve, reject) => {
      const proc = spawn("npx", args, {
        env: { ...process.env, CHROME_PATH },
        stdio: ["ignore", "pipe", "pipe"]
      });
      let stderr = "";
      proc.stderr.on("data", d => { stderr += d.toString(); });
      const timer = setTimeout(() => {
        proc.kill("SIGKILL");
        reject(new Error(`Lighthouse ${preset} timed out. stderr: ${stderr.slice(-400)}`));
      }, 90000);
      proc.on("exit", (code) => {
        clearTimeout(timer);
        if (fs.existsSync(outFile)) resolve();
        else reject(new Error(`Lighthouse ${preset} exited ${code}: ${stderr.slice(-400)}`));
      });
    });

    const lhr = JSON.parse(fs.readFileSync(outFile, "utf8"));
    const scorePct = (k) => lhr.categories?.[k]?.score != null ? Math.round(lhr.categories[k].score * 100) : null;

    const auditFindings = [];
    for (const catKey of ["performance", "accessibility", "best-practices", "seo"]) {
      for (const ref of lhr.categories?.[catKey]?.auditRefs || []) {
        const a = lhr.audits?.[ref.id];
        if (a && a.score !== null && a.score < 1 && (ref.weight || 0) > 0) {
          auditFindings.push({
            category: catKey,
            id: ref.id,
            title: a.title,
            score: Number(a.score.toFixed(2)),
            displayValue: a.displayValue || ""
          });
        }
      }
    }

    return {
      preset,
      lighthouseVersion: lhr.lighthouseVersion,
      runtimeError: lhr.runtimeError ? { code: lhr.runtimeError.code, message: lhr.runtimeError.message } : null,
      scores: {
        performance: scorePct("performance"),
        accessibility: scorePct("accessibility"),
        bestPractices: scorePct("best-practices"),
        seo: scorePct("seo")
      },
      failingWeightedAudits: auditFindings.slice(0, 12)
    };
  } finally {
    try { fs.rmSync(outDir, { recursive: true, force: true, maxRetries: 5 }); } catch {}
  }
}

async function runLighthouseSuite(project, label) {
  const compiled = compileProject(structuredClone(project));
  const { server, port } = await startStaticServer(compiled);
  try {
    const url = `http://127.0.0.1:${port}/index.html`;
    const mobile = await runLighthouseAudit(url, "mobile");
    const desktop = await runLighthouseAudit(url, "desktop");
    return { project: label, mobile, desktop };
  } finally {
    server.close();
  }
}

function formatMarkdownReport(results) {
  const lines = [];
  lines.push(`# Oak Compiler (Oak-Fluid \`${results.commit}\`) Empirical Benchmark Report`);
  lines.push("");
  lines.push(`Generated: ${results.timestamp}`);
  lines.push(`Runtime: Node ${results.environment.nodeVersion}, ${results.environment.chromeVersion}, Lighthouse ${results.environment.lighthouseVersion}`);
  lines.push("");
  lines.push(`## 1. Output Economy (Oak-Fluid \`${results.commit}\` vs. Legacy \`${results.baselineCommit}\`)`);
  lines.push("");
  lines.push(`| Project | Metric | Legacy (\`${results.baselineCommit}\`) | Oak-Fluid (\`${results.commit}\`) | Change |`);
  lines.push("|---|---:|---:|---:|---:|");
  const fmtDeltaPct = (r) => r > 0 ? `-${r}%` : (r < 0 ? `+${Math.abs(r)}%` : "0%");
  for (const e of results.outputEconomy) {
    lines.push(`| ${e.project} | HTML Bytes (raw) | ${e.legacy.htmlBytes} | ${e.newCompiler.htmlBytes} | ${fmtDeltaPct(e.reductionPct.htmlBytes)} |`);
    lines.push(`| ${e.project} | CSS Bytes (raw) | ${e.legacy.cssBytes} | ${e.newCompiler.cssBytes} | ${fmtDeltaPct(e.reductionPct.cssBytes)} |`);
    lines.push(`| ${e.project} | JS Bytes (inline / oak.js) | ${e.legacy.totalScriptBytes} | ${e.newCompiler.totalScriptBytes} | ${fmtDeltaPct(e.reductionPct.scriptBytes)} |`);
    lines.push(`| ${e.project} | Total Bundle (raw bytes) | ${e.legacy.totalRawBytes} | ${e.newCompiler.totalRawBytes} | ${fmtDeltaPct(e.reductionPct.totalRawBytes)} |`);
    lines.push(`| ${e.project} | Total Bundle (gzip-9 bytes) | ${e.legacy.totalGzipBytes} | ${e.newCompiler.totalGzipBytes} | ${fmtDeltaPct(e.reductionPct.totalGzipBytes)} |`);
    lines.push(`| ${e.project} | CSS Rule / Selector Count | ${e.legacy.ruleCount} / ${e.legacy.selectorCount} | ${e.newCompiler.ruleCount} / ${e.newCompiler.selectorCount} | ${fmtDeltaPct(e.reductionPct.cssSelectors)} selectors |`);
    lines.push(`| ${e.project} | Shared \`.oak-*\` Classes | 0 | ${e.newCompiler.sharedSemanticClassCount} | deduplicated |`);
  }
  lines.push("");
  lines.push("## 2. Cross-VIEW Bounding-Box Parity (`getBoundingClientRect()` vs. `.oak` Canvas)");
  lines.push("");
  for (const bp of results.boundingBoxParity) {
    lines.push(`### ${bp.project}`);
    lines.push(`- **Elements Checked:** ${bp.totalChecked} (${bp.within1px} within <= 1px = **${bp.within1pxPct}%**)`);
    lines.push(`- **Freeform Root Elements:** ${bp.freeformWithin1px}/${bp.freeformChecked} within <= 1px (**${bp.freeformWithin1pxPct}%**)`);
    lines.push(`- **Mean / Max Pixel Delta:** ${bp.meanMaxDeltaPx}px / ${bp.maxDeltaPx}px`);
    lines.push("");
    lines.push("| Page | Viewport (px) | Fallback | Checked | Within <= 1px | Max Delta |");
    lines.push("|---|---:|---|---:|---:|---:|");
    for (const r of bp.perViewport) {
      lines.push(`| ${r.page} | ${r.viewport} (${r.width}) | ${r.fallbackFromNormal ? "normal" : "-"} | ${r.elementsChecked} | ${r.within1px} (${r.within1pxPct}%) | ${r.maxDeltaPx}px |`);
    }
    if (bp.outliers.length > 0) {
      lines.push("");
      lines.push(`#### Outliers > 1px (${bp.outliers.length})`);
      lines.push("");
      lines.push("| Page | VIEW | UID (`type`) | Expected (`x,y,w,h`) | Actual (`x,y,w,h`) | Max Delta | Root Cause |");
      lines.push("|---|---|---|---|---|---:|---|");
      for (const o of bp.outliers) {
        const expS = `${o.expected.x ?? "flow"},${o.expected.y ?? "flow"},${o.expected.width},${o.expected.height}`;
        const actS = `${o.actual.x},${o.actual.y},${o.actual.width},${o.actual.height}`;
        lines.push(`| ${o.page} | ${o.viewport} | \`${o.uid}\` (${o.type}) | ${expS} | ${actS} | ${o.deltas.max}px | ${o.reason} |`);
      }
    }
    lines.push("");
  }
  lines.push("## 3. Lighthouse Standards Audit (`index.html`)");
  lines.push("");
  lines.push("| Project | Preset | Performance | Accessibility | Best Practices | SEO |");
  lines.push("|---|---|---:|---:|---:|---:|");
  for (const lh of results.lighthouse) {
    for (const presetKey of ["mobile", "desktop"]) {
      const entry = lh[presetKey];
      const s = entry.scores;
      const fmt = (v) => v == null ? `N/A (${entry.runtimeError?.code || "err"})` : String(v);
      lines.push(`| ${lh.project} | ${presetKey} | ${fmt(s.performance)} | ${fmt(s.accessibility)} | ${fmt(s.bestPractices)} | ${fmt(s.seo)} |`);
    }
  }
  lines.push("");
  for (const lh of results.lighthouse) {
    const mobFindings = lh.mobile.failingWeightedAudits;
    if (mobFindings.length) {
      lines.push(`- **${lh.project} (mobile) audit notes:** ${mobFindings.map(a => `\`${a.id}\` (${a.score}${a.displayValue ? `, ${a.displayValue}` : ""})`).join("; ")}`);
    }
  }
  return lines.join("\n") + "\n";
}

function buildBistroBenchmarkProject() {
  const studio = createStudioState(createDefaultOakProject("Culinary Bistro"));
  const home = studio.state.pages[0];
  home.name = "Home";
  studio.state.focusStack = [home.id];
  studio.applyPageTemplate(home, "restaurant");
  studio.insertSectionSnippet("hero");
  studio.insertSectionSnippet("footer");
  studio.createPageAcorn("Gallery", "portfolio");
  studio.createPageAcorn("Contact", "contact");
  studio.syncAllPagesFromView("normal");
  return studio.state.project;
}

function buildSaasBenchmarkProject() {
  const studio = createStudioState(createDefaultOakProject("Nebula SaaS"));
  const home = studio.state.pages[0];
  home.name = "Home";
  studio.state.focusStack = [home.id];
  studio.addNavPreset("top-bar");
  studio.insertSectionSnippet("hero");
  studio.insertSectionSnippet("features");
  studio.addHtmlElementAcorn("testimonials", { x: 32, y: 660, width: 896, height: 240, isClick: false });
  studio.insertSectionSnippet("footer");

  const pricing = studio.createPageAcorn("Pricing", "blank");
  studio.state.focusStack = [pricing.id];
  studio.addNavPreset("top-bar");
  studio.addHtmlElementAcorn("pricing", { x: 32, y: 96, width: 896, height: 300, isClick: false });
  studio.insertSectionSnippet("faq");
  studio.insertSectionSnippet("footer");

  studio.createPageAcorn("Contact", "contact");
  studio.syncAllPagesFromView("normal");
  return studio.state.project;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const headCommit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: REPO_ROOT, encoding: "utf8" }).trim();
  const projects = [
    { label: "Default Blank Project", project: createDefaultOakProject("Blank.oak") },
    { label: "Aetheris Abyssal Observatory", project: parseOakProject(fs.readFileSync(SAMPLE_OAK_PATH, "utf8")) },
    { label: "Artist Portfolio", project: parseOakProject(fs.readFileSync(ARTIST_OAK_PATH, "utf8")) },
    { label: "Culinary Bistro (3-Page)", project: buildBistroBenchmarkProject() },
    { label: "Nebula SaaS (3-Page)", project: buildSaasBenchmarkProject() }
  ];

  const chromeVersion = execFileSync(CHROME_PATH, ["--version"], { encoding: "utf8" }).trim();
  const { compileLegacy, cleanup } = await loadLegacyExporter();

  let outputEconomy;
  try {
    outputEconomy = projects.map(({ project, label }) => runOutputEconomyBenchmark(project, label, compileLegacy));
  } finally {
    cleanup();
  }

  const boundingBoxParity = [];
  const lighthouse = [];
  for (const { project, label } of projects) {
    boundingBoxParity.push(await runBoundingBoxParityBenchmark(project, label));
    lighthouse.push(await runLighthouseSuite(project, label));
  }

  const results = {
    timestamp: new Date().toISOString(),
    commit: headCommit,
    baselineCommit: "9e350eb~1",
    environment: {
      nodeVersion: process.version,
      chromeVersion,
      lighthouseVersion: lighthouse.find(l => l.mobile?.lighthouseVersion && l.mobile.lighthouseVersion !== "unknown")?.mobile?.lighthouseVersion || "unknown"
    },
    outputEconomy,
    boundingBoxParity,
    lighthouse
  };

  const jsonPath = path.join(OUT_DIR, "benchmark-results.json");
  const mdPath = path.join(OUT_DIR, "BENCHMARK_REPORT.md");
  fs.writeFileSync(jsonPath, JSON.stringify(results, null, 2) + "\n", "utf8");
  fs.writeFileSync(mdPath, formatMarkdownReport(results), "utf8");
  console.log("Benchmark complete:", jsonPath, mdPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
