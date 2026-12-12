(function () {
  window.LabCore = window.LabCore || {};

  function t(key, vars) {
    return typeof window.t === "function" ? window.t(key, vars) : key;
  }

  function translateOrFallback(key, fallback) {
    if (!key) return fallback || "";
    const val = t(key);
    return val !== key ? val : (fallback || "");
  }

  function fmt(n) {
    const num = Number(n);
    if (!Number.isFinite(num)) return 0;
    const clean = Number(num.toPrecision(8));
    return Object.is(clean, -0) || clean === 0 ? 0 : clean;
  }

  function formatFixed(n, digits) {
    const d = Number.isInteger(digits) && digits >= 0 ? digits : 2;
    const num = Number(n);
    if (!Number.isFinite(num)) return (0).toFixed(d);
    const threshold = Math.pow(10, -d) * 0.5;
    const clean = Math.abs(num) < threshold ? 0 : num;
    return clean.toFixed(d);
  }

  function normalizeMathExpression(raw) {
    let s = String(raw || "").trim().replace(/,/g, ".").replace(/π/g, "pi");
    if (!s) return "";
    s = s.replace(/\bpi\b/gi, "pi");
    // Insert implicit '*' between number/decimal/closing-paren and 'pi'/'(', or after 'pi' before digit/'('/'pi'
    s = s.replace(/(\d|\.)\s*(pi|\()/gi, "$1*$2");
    s = s.replace(/\)\s*(pi|\(|\d)/gi, ")*$1");
    s = s.replace(/\bpi\s*(?=\d|\(|pi\b)/gi, "pi*");
    return s;
  }

  function parseNumericInput(raw) {
    const normalized = normalizeMathExpression(raw);
    if (!normalized) return NaN;
    let parsed = Number(normalized);
    if (Number.isNaN(parsed) && window.math) {
      try {
        const evaluated = window.math.evaluate(normalized);
        if (typeof evaluated === "number" && Number.isFinite(evaluated)) {
          parsed = evaluated;
        }
      } catch (_) {}
    }
    return Number.isFinite(parsed) ? parsed : NaN;
  }

  function getThemeColors() {
    const isLight =
      typeof document !== "undefined" &&
      document.documentElement.dataset.theme === "light";
    return isLight
      ? {
          isLight: true,
          grid: "#e2e8f0",
          axes: "#64748b",
          ticks: "#475569",
          accentPoint: "#059669",
          ground: "#94a3b8",
          fieldStroke: "rgba(71, 85, 105, 0.32)",
          fieldFill: "rgba(71, 85, 105, 0.45)"
        }
      : {
          isLight: false,
          grid: "#1e293b",
          axes: "#64748b",
          ticks: "#64748b",
          accentPoint: "#34d399",
          ground: "#475569",
          fieldStroke: "rgba(148, 163, 184, 0.25)",
          fieldFill: "rgba(148, 163, 184, 0.35)"
        };
  }

  function renderMathTo(el, latex) {
    if (!el) return;
    const rows = (Array.isArray(latex) ? latex : String(latex || "").split(/\r?\n/))
      .map(s => String(s || "").trim())
      .filter(Boolean);
    const normalized = rows.join("\n");
    const katexReady = Boolean(window.katex);
    const cacheKey = `${katexReady ? "1" : "0"}|${normalized}`;
    if (el.dataset.lastMathKey === cacheKey) return;
    el.dataset.lastMathKey = cacheKey;

    if (rows.length === 0) {
      el.textContent = "";
      return;
    }

    el.textContent = "";
    rows.forEach(rowLatex => {
      const lineEl = document.createElement("div");
      lineEl.className = "formula-line";
      if (window.katex) {
        window.katex.render(rowLatex, lineEl, { throwOnError: false });
      } else {
        lineEl.textContent = rowLatex;
      }
      el.appendChild(lineEl);
    });
  }

  function upgradePhiTextNodes(rootEl) {
    if (!rootEl || typeof document === "undefined" || typeof document.createTreeWalker !== "function") return;
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null);
    const targets = [];
    let node;
    while ((node = walker.nextNode())) {
      if (!node.nodeValue || !node.nodeValue.includes("φ")) continue;
      const parent = node.parentElement;
      if (parent && (parent.classList.contains("sym-phi") || (typeof parent.closest === "function" && parent.closest(".katex")))) {
        continue;
      }
      targets.push(node);
    }
    targets.forEach(textNode => {
      const parts = textNode.nodeValue.split(/(φ)/g);
      const frag = document.createDocumentFragment();
      parts.forEach(part => {
        if (!part) return;
        if (part === "φ") {
          const span = document.createElement("span");
          span.className = "sym-phi";
          span.textContent = "φ";
          frag.appendChild(span);
        } else {
          frag.appendChild(document.createTextNode(part));
        }
      });
      if (textNode.parentNode) {
        textNode.parentNode.replaceChild(frag, textNode);
      }
    });
  }

  function setTextWithPhi(el, text) {
    if (!el) return;
    const str = String(text === undefined || text === null ? "" : text);
    if (el.dataset && el.dataset.lastPhiRaw === str) return;
    if (el.dataset) el.dataset.lastPhiRaw = str;
    if (!str.includes("φ") || typeof document === "undefined") {
      el.textContent = str;
      return;
    }
    el.textContent = "";
    const parts = str.split(/(φ)/g);
    parts.forEach(part => {
      if (!part) return;
      if (part === "φ") {
        const span = document.createElement("span");
        span.className = "sym-phi";
        span.textContent = "φ";
        el.appendChild(span);
      } else {
        el.appendChild(document.createTextNode(part));
      }
    });
  }

  window.getLabThemeColors = getThemeColors;
  window.formatLabFixed = formatFixed;
  window.formatLabNum = fmt;

  window.LabCore.utils = {
    t,
    translateOrFallback,
    fmt,
    formatFixed,
    parseNumericInput,
    getThemeColors,
    renderMathTo,
    upgradePhiTextNodes,
    setTextWithPhi
  };
})();
