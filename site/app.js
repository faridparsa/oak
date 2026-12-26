(function () {
  "use strict";

  var root = document.documentElement;
  var prefersReducedMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* 1. Theme toggle (dark default, light switchable) */
  function initTheme() {
    var saved = localStorage.getItem("oak-site-theme");
    if (saved === "light" || saved === "dark") {
      root.setAttribute("data-theme", saved);
    }
    var buttons = document.querySelectorAll("[data-theme-toggle]");
    function syncLabels() {
      var isDark = root.getAttribute("data-theme") !== "light";
      var label = isDark ? "Light" : "Dark";
      buttons.forEach(function (btn) {
        btn.textContent = label;
        btn.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
      });
    }
    syncLabels();
    buttons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
        root.setAttribute("data-theme", next);
        localStorage.setItem("oak-site-theme", next);
        syncLabels();
        if (window.__oakRedrawCanvas) {
          window.__oakRedrawCanvas();
        }
      });
    });
  }

  /* 2. Mobile slide-out navigation drawer */
  function initDrawer() {
    var openBtn = document.getElementById("drawer-open");
    var closeBtn = document.getElementById("drawer-close");
    var drawer = document.getElementById("mobile-drawer");
    var backdrop = document.getElementById("drawer-backdrop");
    if (!openBtn || !drawer || !backdrop) return;

    function openDrawer() {
      drawer.classList.add("open");
      backdrop.classList.add("open");
      drawer.setAttribute("aria-hidden", "false");
      openBtn.setAttribute("aria-expanded", "true");
      if (closeBtn) closeBtn.focus();
    }

    function closeDrawer(restoreFocus) {
      drawer.classList.remove("open");
      backdrop.classList.remove("open");
      drawer.setAttribute("aria-hidden", "true");
      openBtn.setAttribute("aria-expanded", "false");
      if (restoreFocus) openBtn.focus();
    }

    openBtn.addEventListener("click", openDrawer);
    if (closeBtn) {
      closeBtn.addEventListener("click", function () {
        closeDrawer(true);
      });
    }
    backdrop.addEventListener("click", function () {
      closeDrawer(true);
    });
    drawer.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        closeDrawer(false);
      });
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && drawer.classList.contains("open")) {
        closeDrawer(true);
      }
    });
  }

  /* 3. Accessible ARIA tablist + tabpanel navigation */
  function initTabs() {
    var tablist = document.querySelector('[role="tablist"]');
    if (!tablist) return;

    var tabs = Array.prototype.slice.call(tablist.querySelectorAll('[role="tab"]'));
    var panels = tabs.map(function (tab) {
      return document.getElementById(tab.getAttribute("aria-controls"));
    });

    function activateTab(index, shouldFocus) {
      tabs.forEach(function (tab, i) {
        var selected = i === index;
        tab.setAttribute("aria-selected", selected ? "true" : "false");
        tab.setAttribute("tabindex", selected ? "0" : "-1");
        if (panels[i]) {
          panels[i].hidden = !selected;
        }
      });
      if (shouldFocus) {
        tabs[index].focus();
        tabs[index].scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "nearest", inline: "center" });
      }
    }

    tabs.forEach(function (tab, index) {
      tab.addEventListener("click", function () {
        activateTab(index, false);
      });
      tab.addEventListener("keydown", function (event) {
        var nextIndex = null;
        if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
        else if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === "Home") nextIndex = 0;
        else if (event.key === "End") nextIndex = tabs.length - 1;
        if (nextIndex !== null) {
          event.preventDefault();
          activateTab(nextIndex, true);
        }
      });
    });
  }

  /* 4. Native <dialog> lightbox modal for showcase previews */
  function initLightbox() {
    var dialog = document.getElementById("preview-lightbox");
    if (!dialog || typeof dialog.showModal !== "function") return;

    var titleEl = document.getElementById("lightbox-title");
    var bodyEl = document.getElementById("lightbox-body");
    var captionEl = document.getElementById("lightbox-caption");
    var closeBtn = document.getElementById("lightbox-close");
    var lastTrigger = null;

    document.querySelectorAll(".preview-trigger").forEach(function (trigger) {
      trigger.addEventListener("click", function () {
        var svg = trigger.querySelector("svg");
        if (!svg) return;
        lastTrigger = trigger;
        titleEl.textContent = trigger.getAttribute("data-title") || "Preview";
        captionEl.textContent = trigger.getAttribute("data-caption") || "";
        bodyEl.innerHTML = "";
        bodyEl.appendChild(svg.cloneNode(true));
        dialog.showModal();
      });
    });

    if (closeBtn) {
      closeBtn.addEventListener("click", function () {
        dialog.close();
      });
    }

    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) {
        dialog.close();
      }
    });

    dialog.addEventListener("close", function () {
      if (lastTrigger) {
        lastTrigger.focus();
        lastTrigger = null;
      }
    });
  }

  /* 5. Interactive Oak -> Acorn nested tree background canvas */
  function initOakCanvas() {
    var canvas = document.getElementById("oak-bg-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;

    var width = 0;
    var height = 0;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var nodes = [];
    var hoveredId = -1;
    var pulses = [];
    var rafId = null;

    function buildTree() {
      nodes = [];
      var rootX = width * 0.5;
      var rootY = Math.min(180, height * 0.22);
      var spread = Math.min(width * 0.44, 520);

      function addNode(x, y, r, parentId, depth) {
        var id = nodes.length;
        nodes.push({
          id: id,
          x: x,
          y: y,
          r: r,
          parentId: parentId,
          children: [],
          depth: depth,
          baseAlpha: Math.max(0.06, 0.14 - depth * 0.02),
          glow: 0
        });
        if (parentId >= 0) {
          nodes[parentId].children.push(id);
        }
        return id;
      }

      var oakId = addNode(rootX, rootY, 7.5, -1, 0);
      var branchCount = width < 640 ? 4 : 6;
      var startAngle = Math.PI * 0.18;
      var endAngle = Math.PI * 0.82;

      for (var i = 0; i < branchCount; i++) {
        var t = branchCount === 1 ? 0.5 : i / (branchCount - 1);
        var angle = startAngle + (endAngle - startAngle) * t;
        var len = spread * (0.48 + (i % 2 === 0 ? 0.14 : 0.02));
        var px = rootX + Math.cos(angle) * len;
        var py = rootY + Math.sin(angle) * len * 0.82;
        var pageId = addNode(px, py, 5.2, oakId, 1);

        var childCount = width < 640 ? 2 : 3;
        for (var j = 0; j < childCount; j++) {
          var subSpread = (j - (childCount - 1) / 2) * 0.34;
          var ca = angle + subSpread;
          var clen = spread * (0.28 + (j === 1 ? 0.08 : 0.02));
          var cx = px + Math.cos(ca) * clen;
          var cy = py + Math.sin(ca) * clen * 0.78;
          var childId = addNode(cx, cy, 3.6, pageId, 2);

          if (width >= 768 && j !== 1) {
            var gAngle = ca + (j === 0 ? -0.22 : 0.22);
            var gLen = spread * 0.2;
            var gx = cx + Math.cos(gAngle) * gLen;
            var gy = cy + Math.sin(gAngle) * gLen * 0.75;
            addNode(gx, gy, 2.4, childId, 3);
          }
        }
      }
    }

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildTree();
      if (prefersReducedMotion) {
        drawFrame();
      }
    }

    function getThemeColors() {
      var isLight = root.getAttribute("data-theme") === "light";
      return {
        strokeRGB: isLight ? "71, 85, 105" : "148, 163, 184",
        accentRGB: isLight ? "59, 130, 246" : "96, 165, 250"
      };
    }

    function collectPathSet(nodeId) {
      var highlightedNodes = {};
      var highlightedEdges = {};
      if (nodeId < 0 || !nodes[nodeId]) {
        return { nodes: highlightedNodes, edges: highlightedEdges };
      }

      highlightedNodes[nodeId] = true;
      var cur = nodes[nodeId];
      while (cur.parentId >= 0) {
        highlightedEdges[cur.parentId + "-" + cur.id] = true;
        highlightedNodes[cur.parentId] = true;
        cur = nodes[cur.parentId];
      }

      var queue = [nodeId];
      while (queue.length > 0) {
        var id = queue.shift();
        var n = nodes[id];
        for (var i = 0; i < n.children.length; i++) {
          var cid = n.children[i];
          highlightedEdges[id + "-" + cid] = true;
          highlightedNodes[cid] = true;
          queue.push(cid);
        }
      }

      return { nodes: highlightedNodes, edges: highlightedEdges };
    }

    function findNearestNode(x, y) {
      var bestId = -1;
      var bestDist = 72;
      for (var i = 0; i < nodes.length; i++) {
        var dx = nodes[i].x - x;
        var dy = nodes[i].y - y;
        var d = Math.hypot(dx, dy);
        if (d < bestDist) {
          bestDist = d;
          bestId = i;
        }
      }
      return bestId;
    }

    function triggerPulse(startId) {
      if (startId < 0 || !nodes[startId]) return;
      var now = performance.now();
      var queue = [{ id: startId, delay: 0 }];
      while (queue.length > 0) {
        var item = queue.shift();
        var n = nodes[item.id];
        pulses.push({
          nodeId: item.id,
          start: now + item.delay,
          duration: 680
        });
        for (var i = 0; i < n.children.length; i++) {
          queue.push({ id: n.children[i], delay: item.delay + 120 });
        }
      }
    }

    function drawFrame() {
      var now = performance.now();
      var colors = getThemeColors();
      var path = collectPathSet(hoveredId);

      ctx.clearRect(0, 0, width, height);

      /* Draw hairline branches */
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        if (n.parentId < 0) continue;
        var parent = nodes[n.parentId];
        var edgeKey = parent.id + "-" + n.id;
        var isLit = Boolean(path.edges[edgeKey]);

        ctx.beginPath();
        ctx.moveTo(parent.x, parent.y);
        var midY = parent.y + (n.y - parent.y) * 0.52;
        ctx.bezierCurveTo(parent.x, midY, n.x, midY, n.x, n.y);
        if (isLit) {
          ctx.strokeStyle = "rgba(" + colors.accentRGB + ", 0.34)";
          ctx.lineWidth = 1.25;
        } else {
          ctx.strokeStyle = "rgba(" + colors.strokeRGB + ", " + n.baseAlpha + ")";
          ctx.lineWidth = 0.85;
        }
        ctx.stroke();
      }

      /* Draw recursive pulses */
      var activePulses = [];
      for (var p = 0; p < pulses.length; p++) {
        var pulse = pulses[p];
        var elapsed = now - pulse.start;
        if (elapsed < 0) {
          activePulses.push(pulse);
          continue;
        }
        if (elapsed >= pulse.duration) continue;
        var progress = elapsed / pulse.duration;
        var pn = nodes[pulse.nodeId];
        if (pn) {
          var radius = pn.r + progress * 26;
          var alpha = (1 - progress) * 0.42;
          ctx.beginPath();
          ctx.arc(pn.x, pn.y, radius, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(" + colors.accentRGB + ", " + alpha.toFixed(3) + ")";
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        activePulses.push(pulse);
      }
      pulses = activePulses;

      /* Draw Acorn nodes */
      for (var j = 0; j < nodes.length; j++) {
        var node = nodes[j];
        var active = Boolean(path.nodes[node.id]);
        var isHovered = node.id === hoveredId;

        ctx.beginPath();
        ctx.arc(node.x, node.y, isHovered ? node.r + 1.8 : node.r, 0, Math.PI * 2);
        if (active) {
          ctx.fillStyle = "rgba(" + colors.accentRGB + ", " + (isHovered ? 0.32 : 0.14) + ")";
          ctx.strokeStyle = "rgba(" + colors.accentRGB + ", " + (isHovered ? 0.65 : 0.38) + ")";
          ctx.lineWidth = isHovered ? 1.5 : 1.1;
        } else {
          ctx.fillStyle = "rgba(" + colors.strokeRGB + ", 0.04)";
          ctx.strokeStyle = "rgba(" + colors.strokeRGB + ", " + Math.min(0.14, node.baseAlpha + 0.02) + ")";
          ctx.lineWidth = 0.9;
        }
        ctx.fill();
        ctx.stroke();
      }
    }

    function loop() {
      if (document.hidden || prefersReducedMotion) {
        rafId = null;
        return;
      }
      drawFrame();
      rafId = window.requestAnimationFrame(loop);
    }

    function startLoop() {
      if (prefersReducedMotion) {
        drawFrame();
        return;
      }
      if (!rafId && !document.hidden) {
        rafId = window.requestAnimationFrame(loop);
      }
    }

    window.__oakRedrawCanvas = function () {
      if (prefersReducedMotion || document.hidden) {
        drawFrame();
      }
    };

    window.addEventListener("resize", resize);

    window.addEventListener(
      "pointermove",
      function (event) {
        hoveredId = findNearestNode(event.clientX, event.clientY);
        if (prefersReducedMotion) {
          drawFrame();
        }
      },
      { passive: true }
    );

    window.addEventListener(
      "pointerleave",
      function () {
        hoveredId = -1;
        if (prefersReducedMotion) {
          drawFrame();
        }
      },
      { passive: true }
    );

    function handleInteract(clientX, clientY) {
      if (prefersReducedMotion) return;
      var targetId = findNearestNode(clientX, clientY);
      if (targetId < 0) targetId = 0;
      triggerPulse(targetId);
      startLoop();
    }

    window.addEventListener(
      "mousedown",
      function (event) {
        handleInteract(event.clientX, event.clientY);
      },
      { passive: true }
    );

    window.addEventListener(
      "touchstart",
      function (event) {
        if (event.touches && event.touches.length > 0) {
          handleInteract(event.touches[0].clientX, event.touches[0].clientY);
        }
      },
      { passive: true }
    );

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else {
        startLoop();
      }
    });

    resize();
    startLoop();
  }

  function initAcornInspector() {
    var toggles = document.querySelectorAll("[data-acorn-toggle]");
    var panel = document.getElementById("acorn-inspector");
    var closeBtn = document.getElementById("acorn-inspector-close");
    var breadcrumbEl = document.getElementById("acorn-breadcrumb");
    var vpEl = document.getElementById("acorn-vp");
    var boundsEl = document.getElementById("acorn-bounds");
    var layoutEl = document.getElementById("acorn-layout");
    var childrenEl = document.getElementById("acorn-children");
    var codeEl = document.getElementById("acorn-code");
    var tabBtns = document.querySelectorAll("[data-acorn-view]");
    if (!panel || !toggles.length) return;

    var active = false;
    var viewMode = "ir";
    var hoveredEl = null;
    var selectedEl = null;
    var inspectSelector = "header.site-header, main section, main article, main .card, main .showcase, footer.site-footer";

    function viewportBucket(w) {
      if (w <= 480) return "mobile (390px clamp)";
      if (w <= 900) return "tablet (768px clamp)";
      return "desktop (1440px clamp)";
    }

    function nodeLabel(el) {
      var tag = el.tagName.toLowerCase();
      if (el.id) return "acorn." + tag + "#" + el.id;
      var cls = (el.className && typeof el.className === "string")
        ? el.className.trim().split(/\s+/).filter(function (c) { return c && c.indexOf("acorn-") !== 0; })[0]
        : "";
      return cls ? "acorn." + tag + "." + cls : "acorn." + tag;
    }

    function buildPath(el) {
      var parts = [];
      var cur = el;
      while (cur && cur !== document.body && parts.length < 5) {
        if (cur.matches && cur.matches(inspectSelector)) {
          parts.unshift(nodeLabel(cur));
        }
        cur = cur.parentElement;
      }
      parts.unshift("acorn.root");
      return parts.join(" > ");
    }

    function serializeAcorn(el) {
      var rect = el.getBoundingClientRect();
      var cs = window.getComputedStyle(el);
      var childNodes = Array.prototype.slice.call(el.children || []).slice(0, 6).map(function (c) {
        return nodeLabel(c);
      });
      var ir = {
        id: nodeLabel(el),
        primitive: "Acorn",
        viewport: viewportBucket(window.innerWidth),
        bounds: {
          x: Math.round(rect.left),
          y: Math.round(rect.top + window.scrollY),
          width: Math.round(rect.width),
          height: Math.round(rect.height)
        },
        layout: {
          display: cs.display,
          direction: cs.display.indexOf("flex") >= 0 ? cs.flexDirection : (cs.display.indexOf("grid") >= 0 ? "grid" : "flow"),
          padding: cs.padding,
          radius: cs.borderRadius
        },
        clampRule: "lossless <= 1px drift (390px..1920px)",
        children: childNodes
      };
      return JSON.stringify(ir, null, 2);
    }

    function serializeHtml(el) {
      var clone = el.cloneNode(true);
      clone.removeAttribute("data-acorn-hover");
      clone.removeAttribute("data-acorn-selected");
      var raw = clone.outerHTML.replace(/\s+/g, " ").trim();
      if (raw.length > 520) raw = raw.slice(0, 520) + " ...";
      return raw;
    }

    function renderNode(el) {
      if (!el) return;
      var rect = el.getBoundingClientRect();
      var cs = window.getComputedStyle(el);
      breadcrumbEl.textContent = buildPath(el);
      vpEl.textContent = window.innerWidth + "px (" + viewportBucket(window.innerWidth).split(" ")[0] + ")";
      boundsEl.textContent = Math.round(rect.width) + " x " + Math.round(rect.height) + " px";
      layoutEl.textContent = cs.display;
      childrenEl.textContent = String(el.children ? el.children.length : 0);
      codeEl.textContent = viewMode === "ir" ? serializeAcorn(el) : serializeHtml(el);
    }

    function clearMarks() {
      if (hoveredEl) {
        hoveredEl.removeAttribute("data-acorn-hover");
        hoveredEl = null;
      }
      if (selectedEl) {
        selectedEl.removeAttribute("data-acorn-selected");
        selectedEl = null;
      }
    }

    function setActive(next) {
      active = next;
      document.documentElement.setAttribute("data-acorn-inspect", active ? "on" : "off");
      panel.hidden = !active;
      toggles.forEach(function (btn) {
        btn.setAttribute("aria-pressed", active ? "true" : "false");
        btn.textContent = active ? "Exit Acorn" : "Inspect Acorn";
      });
      if (!active) {
        clearMarks();
      } else {
        var hero = document.querySelector("main section");
        if (hero) {
          selectedEl = hero;
          hero.setAttribute("data-acorn-selected", "true");
          renderNode(hero);
        }
      }
    }

    toggles.forEach(function (btn) {
      btn.addEventListener("click", function () {
        setActive(!active);
      });
    });

    if (closeBtn) {
      closeBtn.addEventListener("click", function () {
        setActive(false);
      });
    }

    tabBtns.forEach(function (tab) {
      tab.addEventListener("click", function () {
        viewMode = tab.getAttribute("data-acorn-view") || "ir";
        tabBtns.forEach(function (t) {
          t.classList.toggle("active", t === tab);
        });
        renderNode(selectedEl || hoveredEl);
      });
    });

    document.addEventListener("mousemove", function (event) {
      if (!active) return;
      if (panel.contains(event.target)) return;
      var target = event.target.closest ? event.target.closest(inspectSelector) : null;
      if (target === hoveredEl) return;
      if (hoveredEl) hoveredEl.removeAttribute("data-acorn-hover");
      hoveredEl = target;
      if (hoveredEl) {
        hoveredEl.setAttribute("data-acorn-hover", "true");
        if (!selectedEl) renderNode(hoveredEl);
      }
    }, { passive: true });

    document.addEventListener("click", function (event) {
      if (!active) return;
      if (panel.contains(event.target)) return;
      if (event.target.closest && event.target.closest("[data-acorn-toggle]")) return;
      var target = event.target.closest ? event.target.closest(inspectSelector) : null;
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      if (selectedEl) selectedEl.removeAttribute("data-acorn-selected");
      selectedEl = target;
      selectedEl.setAttribute("data-acorn-selected", "true");
      renderNode(selectedEl);
    }, true);

    window.addEventListener("keydown", function (event) {
      if (active && event.key === "Escape") {
        setActive(false);
      }
    });

    window.addEventListener("resize", function () {
      if (active && (selectedEl || hoveredEl)) {
        renderNode(selectedEl || hoveredEl);
      }
    }, { passive: true });
  }

  initTheme();
  initDrawer();
  initTabs();
  initLightbox();
  initOakCanvas();
  initAcornInspector();
})();
