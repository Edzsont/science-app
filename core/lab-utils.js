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
    let s = String(raw || "")
      .trim()
      .replace(/[\u2212\u2013]/g, "-")
      .replace(/,/g, ".")
      .replace(/π/g, "pi");
    if (!s) return "";
    s = s.replace(/\bpi\b/gi, "pi");
    // Insert implicit '*' between number/decimal/closing-paren and 'pi'/'(', or after 'pi' before digit/'('/'pi'
    s = s.replace(/(\d|\.)\s*(pi|\()/gi, "$1*$2");
    s = s.replace(/\)\s*(pi|\(|\d)/gi, ")*$1");
    s = s.replace(/\bpi\s*(?=\d|\(|pi\b)/gi, "pi*");
    return s;
  }

  function gcdBigInt(a, b) {
    let x = a < 0n ? -a : a;
    let y = b < 0n ? -b : b;
    while (y !== 0n) {
      const r = x % y;
      x = y;
      y = r;
    }
    return x === 0n ? 1n : x;
  }

  function decimalStrToBigRational(numStr) {
    const m = /^(\d+)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$|^\.(\d+)(?:[eE]([+-]?\d+))?$/.exec(numStr);
    if (!m) return null;
    const intPart = m[1] !== undefined ? m[1] : "";
    const fracPart = m[2] !== undefined ? m[2] : (m[4] !== undefined ? m[4] : "");
    const expStr = m[3] !== undefined ? m[3] : m[5];
    const exp = expStr !== undefined ? parseInt(expStr, 10) : 0;
    if (!Number.isFinite(exp) || Math.abs(exp) > 15) return null;

    const digits = (intPart + fracPart).replace(/^0+/, "") || "0";
    if (digits === "0") return { num: 0n, den: 1n, piPow: 0 };

    const shift = exp - fracPart.length;
    let num = BigInt(digits);
    let den = 1n;
    if (shift >= 0) {
      num *= 10n ** BigInt(shift);
    } else {
      den *= 10n ** BigInt(-shift);
    }
    const g = gcdBigInt(num, den);
    return { num: num / g, den: den / g, piPow: 0 };
  }

  function reduceSymVal(num, den, piPow) {
    if (den === 0n) return null;
    let n = num;
    let d = den;
    if (d < 0n) {
      n = -n;
      d = -d;
    }
    if (n === 0n) return { num: 0n, den: 1n, piPow: 0 };
    const g = gcdBigInt(n, d);
    const rn = n / g;
    const rd = d / g;
    if (rd > 1000000n) return null;
    return { num: rn, den: rd, piPow };
  }

  function tokenizeSymbolic(expr) {
    const tokens = [];
    let i = 0;
    while (i < expr.length) {
      const ch = expr[i];
      if (/\s/.test(ch)) {
        i++;
        continue;
      }
      if (/\d|\./.test(ch)) {
        const sub = expr.slice(i);
        const m = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(sub);
        if (!m) return null;
        tokens.push({ type: "num", raw: m[0] });
        i += m[0].length;
        continue;
      }
      if (/[a-zA-Z_]/.test(ch)) {
        const sub = expr.slice(i);
        const m = /^[a-zA-Z_]+/.exec(sub);
        if (!m) return null;
        if (m[0].toLowerCase() !== "pi") return null;
        tokens.push({ type: "pi" });
        i += m[0].length;
        continue;
      }
      if ("+-*/^()".includes(ch)) {
        tokens.push({ type: ch });
        i++;
        continue;
      }
      return null;
    }
    return tokens;
  }

  function evaluateSymbolicAST(expr) {
    const tokens = tokenizeSymbolic(expr);
    if (!tokens || tokens.length === 0) return null;
    let pos = 0;

    function peek() {
      return tokens[pos] || null;
    }

    function consume() {
      return tokens[pos++] || null;
    }

    function parseExpr() {
      let left = parseTerm();
      if (!left) return null;
      while (peek() && (peek().type === "+" || peek().type === "-")) {
        const op = consume().type;
        const right = parseTerm();
        if (!right) return null;
        if (left.num !== 0n && right.num !== 0n && left.piPow !== right.piPow) {
          return null;
        }
        const piPow = left.num === 0n ? right.piPow : left.piPow;
        const rNum = op === "-" ? -right.num : right.num;
        left = reduceSymVal(left.num * right.den + rNum * left.den, left.den * right.den, piPow);
        if (!left) return null;
      }
      return left;
    }

    function parseTerm() {
      let left = parseUnary();
      if (!left) return null;
      while (peek()) {
        const nextType = peek().type;
        if (nextType === "*" || nextType === "/") {
          const op = consume().type;
          const right = parseUnary();
          if (!right) return null;
          if (op === "*") {
            const nextPi = (left.num === 0n || right.num === 0n) ? 0 : left.piPow + right.piPow;
            if (nextPi > 1) return null;
            left = reduceSymVal(left.num * right.num, left.den * right.den, nextPi);
          } else {
            if (right.num === 0n) return null;
            const nextPi = left.num === 0n ? 0 : left.piPow - right.piPow;
            if (nextPi < 0 || nextPi > 1) return null;
            left = reduceSymVal(left.num * right.den, left.den * right.num, nextPi);
          }
          if (!left) return null;
        } else if (nextType === "(" || nextType === "pi" || nextType === "num") {
          const right = parseUnary();
          if (!right) return null;
          const nextPi = (left.num === 0n || right.num === 0n) ? 0 : left.piPow + right.piPow;
          if (nextPi > 1) return null;
          left = reduceSymVal(left.num * right.num, left.den * right.den, nextPi);
          if (!left) return null;
        } else {
          break;
        }
      }
      return left;
    }

    function parseUnary() {
      if (peek() && (peek().type === "+" || peek().type === "-")) {
        const op = consume().type;
        const inner = parseUnary();
        if (!inner) return null;
        return op === "-"
          ? reduceSymVal(-inner.num, inner.den, inner.piPow)
          : inner;
      }
      return parsePower();
    }

    function parsePower() {
      const base = parsePrimary();
      if (!base) return null;
      if (peek() && peek().type === "^") {
        consume();
        const exp = parseUnary();
        if (!exp || exp.piPow !== 0 || exp.den !== 1n) return null;
        const eVal = Number(exp.num);
        if (!Number.isInteger(eVal) || Math.abs(eVal) > 20) return null;
        if (eVal === 0) return { num: 1n, den: 1n, piPow: 0 };
        if (base.piPow !== 0) return null;
        if (eVal > 0) {
          return reduceSymVal(base.num ** BigInt(eVal), base.den ** BigInt(eVal), 0);
        }
        if (base.num === 0n) return null;
        return reduceSymVal(base.den ** BigInt(-eVal), base.num ** BigInt(-eVal), 0);
      }
      return base;
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) return null;
      if (tok.type === "num") {
        consume();
        return decimalStrToBigRational(tok.raw);
      }
      if (tok.type === "pi") {
        consume();
        return { num: 1n, den: 1n, piPow: 1 };
      }
      if (tok.type === "(") {
        consume();
        const inner = parseExpr();
        if (!inner || !peek() || peek().type !== ")") return null;
        consume();
        return inner;
      }
      return null;
    }

    const res = parseExpr();
    if (!res || pos !== tokens.length) return null;
    if (res.den > 1000n) return null;
    return res;
  }

  function buildFractionDescriptor(numInput, denInput, kind) {
    const num = typeof numInput === "bigint" ? numInput : BigInt(Math.round(numInput));
    const den = typeof denInput === "bigint" ? denInput : BigInt(Math.round(denInput));
    if (den === 0n) return null;
    const reduced = reduceSymVal(num, den, kind === "pi" ? 1 : 0);
    if (!reduced) return null;
    if (reduced.num === 0n) return null;

    const sign = reduced.num < 0n ? "-" : "";
    const absN = reduced.num < 0n ? -reduced.num : reduced.num;
    const isPi = kind === "pi";
    const isFraction = reduced.den > 1n;

    if (!isPi && !isFraction) {
      return null;
    }

    const numText = isPi ? (absN === 1n ? "π" : `${absN}π`) : String(absN);
    const denText = isFraction ? String(reduced.den) : "";
    const latexNum = isPi ? (absN === 1n ? "\\pi" : `${absN}\\pi`) : String(absN);
    const absLatex = isFraction ? `\\frac{${latexNum}}{${denText}}` : latexNum;
    const latex = `${sign}${absLatex}`;
    const inline = isFraction ? `${sign}${numText}/${denText}` : `${sign}${numText}`;
    const value = isPi
      ? (Number(reduced.num) * Math.PI) / Number(reduced.den)
      : Number(reduced.num) / Number(reduced.den);

    return {
      kind: isPi ? "pi" : "rat",
      isFraction,
      sign,
      num: Number(absN),
      den: Number(reduced.den),
      numText,
      denText,
      inline,
      latex,
      absLatex,
      value
    };
  }

  const MATHJS_CDN_URL = "https://cdn.jsdelivr.net/npm/mathjs@13.0.3/lib/browser/math.min.js";
  let mathJsLoadPromise = null;

  function ensureMathJs() {
    if (window.math && typeof window.math.evaluate === "function") {
      return Promise.resolve(window.math);
    }
    if (mathJsLoadPromise) return mathJsLoadPromise;
    mathJsLoadPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector('script[data-lab-mathjs="true"]');
      if (existing) {
        existing.addEventListener("load", () => resolve(window.math), { once: true });
        existing.addEventListener("error", () => {
          mathJsLoadPromise = null;
          reject(new Error("mathjs load failed"));
        }, { once: true });
        return;
      }
      const script = document.createElement("script");
      script.src = MATHJS_CDN_URL;
      script.async = true;
      script.dataset.labMathjs = "true";
      script.onload = () => {
        if (window.math && typeof window.math.evaluate === "function") {
          resolve(window.math);
        } else {
          mathJsLoadPromise = null;
          reject(new Error("mathjs unavailable"));
        }
      };
      script.onerror = () => {
        mathJsLoadPromise = null;
        reject(new Error("mathjs load failed"));
      };
      document.head.appendChild(script);
    });
    return mathJsLoadPromise;
  }

  function parseNormalizedNumeric(normalized, skipSymbolicAst) {
    if (!normalized) return NaN;
    let parsed = Number(normalized);
    if (Number.isNaN(parsed) && !skipSymbolicAst) {
      const sym = evaluateSymbolicAST(normalized);
      if (sym) {
        parsed = sym.piPow === 1
          ? (Number(sym.num) * Math.PI) / Number(sym.den)
          : Number(sym.num) / Number(sym.den);
      }
    }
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

  function parseNumericInput(raw) {
    return parseNormalizedNumeric(normalizeMathExpression(raw), false);
  }
  
  const themeColorCache = {};

  function parseSymbolicInput(raw) {
    const normalized = normalizeMathExpression(raw);
    if (!normalized) {
      return { value: NaN, descriptor: null, simplifiedText: null };
    }

    const hasDivisionOrPi = normalized.includes("/") || /\bpi\b/i.test(normalized);
    const sym = hasDivisionOrPi ? evaluateSymbolicAST(normalized) : null;

    if (sym) {
      const val = sym.piPow === 1
        ? (Number(sym.num) * Math.PI) / Number(sym.den)
        : Number(sym.num) / Number(sym.den);
      if (!Number.isFinite(val)) {
        return { value: NaN, descriptor: null, simplifiedText: null };
      }
      if (sym.num === 0n) {
        return { value: 0, descriptor: null, simplifiedText: "0" };
      }
      const desc = buildFractionDescriptor(sym.num, sym.den, sym.piPow === 1 ? "pi" : "rat");
      const simplifiedText = desc ? desc.inline : String(Number(sym.num));
      return {
        value: val,
        descriptor: desc,
        simplifiedText
      };
    }

    const numericVal = parseNormalizedNumeric(normalized, hasDivisionOrPi);
    return {
      value: numericVal,
      descriptor: null,
      simplifiedText: null
    };
  }

  function cloneDescriptor(desc) {
    if (!desc || typeof desc !== "object") return null;
    return { ...desc };
  }

  function getParamFraction(p, key) {
    if (!p || !p._paramFractions || !key) return null;
    const desc = p._paramFractions[key];
    return desc && typeof desc === "object" ? desc : null;
  }

  function setParamFraction(p, key, desc) {
    if (!p || !key) return;
    if (!p._paramFractions || typeof p._paramFractions !== "object") {
      p._paramFractions = {};
    }
    if (desc) {
      p._paramFractions[key] = cloneDescriptor(desc);
    } else {
      delete p._paramFractions[key];
    }
  }

  function clearParamFraction(p, key) {
    if (p && p._paramFractions && key) {
      delete p._paramFractions[key];
    }
  }

  function clearAllParamFractions(p) {
    if (p && p._paramFractions) {
      p._paramFractions = {};
    }
  }

  function escapeHtmlText(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatFractionHTML(desc) {
    if (!desc) return "";
    if (!desc.isFraction) {
      return escapeHtmlText(desc.inline);
    }
    const signHtml = desc.sign ? `<span class="math-frac-sign">${escapeHtmlText(desc.sign)}</span>` : "";
    return `<span class="math-frac">${signHtml}<span class="math-frac-body"><span class="math-frac-num">${escapeHtmlText(desc.numText)}</span><span class="math-frac-bar" aria-hidden="true"></span><span class="math-frac-den">${escapeHtmlText(desc.denText)}</span></span></span>`;
  }

  function negateFractionDescriptor(desc) {
    if (!desc) return null;
    const nextSign = desc.sign === "-" ? "" : "-";
    const coreInline = desc.isFraction ? `${desc.numText}/${desc.denText}` : desc.numText;
    return {
      ...desc,
      sign: nextSign,
      inline: `${nextSign}${coreInline}`,
      latex: `${nextSign}${desc.absLatex}`,
      value: -desc.value
    };
  }

  function formatLiveVal(p, key, digits, opts) {
    const negate = Boolean(opts && opts.negate);
    const rawDesc = getParamFraction(p, key);
    const desc = rawDesc ? (negate ? negateFractionDescriptor(rawDesc) : rawDesc) : null;
    if (desc) {
      return formatFractionHTML(desc);
    }
    const rawVal = p && p[key] !== undefined ? Number(p[key]) : 0;
    return formatFixed(negate ? -rawVal : rawVal, digits === undefined ? 2 : digits);
  }

  function formatLatexVal(p, key, opts) {
    const raw = p && p[key] !== undefined ? Number(p[key]) : 0;
    const val = fmt(raw);
    const desc = getParamFraction(p, key);
    const useAbs = Boolean(opts && opts.abs);
    const coeffVar = opts && opts.coeffFor;

    if (coeffVar) {
      if (val === 0) return "0";
      if (val === 1) return coeffVar;
      if (val === -1) return `-${coeffVar}`;
      if (desc) {
        const term = useAbs ? desc.absLatex : desc.latex;
        return `${term}${coeffVar}`;
      }
      const numVal = useAbs ? fmt(Math.abs(val)) : val;
      return `${numVal}${coeffVar}`;
    }

    if (desc) {
      return useAbs ? desc.absLatex : desc.latex;
    }
    return String(useAbs ? fmt(Math.abs(val)) : val);
  }

  function readCssVar(styles, name) {
    return styles ? styles.getPropertyValue(name).trim() : "";
  }

  function formatCanvasVal(p, key, digits, opts) {
    const negate = Boolean(opts && opts.negate);
    const rawDesc = getParamFraction(p, key);
    const desc = rawDesc ? (negate ? negateFractionDescriptor(rawDesc) : rawDesc) : null;
    if (desc) return desc;
    const rawVal = p && p[key] !== undefined ? Number(p[key]) : 0;
    return formatFixed(negate ? -rawVal : rawVal, digits === undefined ? 2 : digits);
  }

  function getThemeColors() {
    const isLight =
      typeof document !== "undefined" &&
      document.documentElement.dataset.theme === "light";
    const cacheKey = isLight ? "light" : "dark";
    if (themeColorCache[cacheKey]) {
      return themeColorCache[cacheKey];
    }

    const styles =
      typeof window !== "undefined" &&
        typeof window.getComputedStyle === "function" &&
        typeof document !== "undefined"
        ? window.getComputedStyle(document.documentElement)
        : null;

    const presets = [
      readCssVar(styles, "--plot-color-1"),
      readCssVar(styles, "--plot-color-2"),
      readCssVar(styles, "--plot-color-3"),
      readCssVar(styles, "--plot-color-4"),
      readCssVar(styles, "--plot-color-5"),
      readCssVar(styles, "--plot-color-6"),
      readCssVar(styles, "--plot-color-7"),
      readCssVar(styles, "--plot-color-8"),
      readCssVar(styles, "--plot-color-9"),
      readCssVar(styles, "--plot-color-10")
    ].filter(Boolean);

    const detailPrimary = readCssVar(styles, "--detail-primary") || readCssVar(styles, "--accent");
    const detailSecondary = readCssVar(styles, "--detail-secondary") || readCssVar(styles, "--danger");
    const detailTertiary = readCssVar(styles, "--detail-tertiary") || readCssVar(styles, "--canvas-ticks");

    const resolved = {
      isLight,
      grid: readCssVar(styles, "--canvas-grid"),
      axes: readCssVar(styles, "--canvas-axes"),
      ticks: readCssVar(styles, "--canvas-ticks"),
      asymptote: readCssVar(styles, "--canvas-asymptote"),
      detailPrimary,
      detailSecondary,
      detailTertiary,
      accent: detailSecondary,
      accentPoint: detailPrimary,
      ground: readCssVar(styles, "--canvas-ground"),
      fieldStroke: readCssVar(styles, "--canvas-field-stroke"),
      fieldFill: readCssVar(styles, "--canvas-field-fill"),
      pointHalo: readCssVar(styles, "--canvas-point-halo"),
      pointStroke: readCssVar(styles, "--canvas-point-stroke"),
      pillBg: readCssVar(styles, "--canvas-pill-bg"),
      pillBgMuted: readCssVar(styles, "--canvas-pill-bg-muted"),
      pillText: readCssVar(styles, "--canvas-pill-text"),
      pillTextMuted: readCssVar(styles, "--canvas-pill-text-muted"),
      gizmoCutout: readCssVar(styles, "--canvas-gizmo-cutout"),
      defaultPlot: presets[0] || readCssVar(styles, "--primary"),
      presetPlots: presets
    };

    if (styles && resolved.grid) {
      themeColorCache[cacheKey] = resolved;
    }
    return resolved;
  }

  function getPresetColors() {
    return getThemeColors().presetPlots.slice();
  }

  function hexToRgb(hex) {
    const clean = String(hex || "").trim().replace(/^#/, "");
    if (/^[0-9a-f]{3}$/i.test(clean)) {
      return [
        parseInt(clean[0] + clean[0], 16),
        parseInt(clean[1] + clean[1], 16),
        parseInt(clean[2] + clean[2], 16)
      ];
    }
    if (/^[0-9a-f]{6}$/i.test(clean)) {
      return [
        parseInt(clean.slice(0, 2), 16),
        parseInt(clean.slice(2, 4), 16),
        parseInt(clean.slice(4, 6), 16)
      ];
    }
    return null;
  }

  function colorDistanceSq(hexA, hexB) {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    if (!a || !b) return String(hexA).toLowerCase() === String(hexB).toLowerCase() ? 0 : 999999;
    const dr = a[0] - b[0];
    const dg = a[1] - b[1];
    const db = a[2] - b[2];
    return dr * dr + dg * dg + db * db;
  }

  function normalizeExcludeList(excludeHexOrList) {
    const raw = Array.isArray(excludeHexOrList) ? excludeHexOrList : [excludeHexOrList];
    const out = [];
    raw.forEach(hex => {
      if (!hex) return;
      const norm = String(hex).trim();
      if (norm && !out.some(a => a.toLowerCase() === norm.toLowerCase())) {
        out.push(norm);
      }
    });
    return out;
  }

  function pickDistinctPlotColors(excludeHexOrList, count) {
    const tc = getThemeColors();
    const candidates = [];
    const pushUnique = (hex) => {
      if (!hex) return;
      const norm = String(hex).trim();
      if (!norm) return;
      if (!candidates.some(c => c.toLowerCase() === norm.toLowerCase())) {
        candidates.push(norm);
      }
    };
    (tc.presetPlots || []).forEach(pushUnique);

    const chosen = [];
    const avoid = normalizeExcludeList(excludeHexOrList);
    const needed = Math.max(1, Number(count) || 1);

    for (let i = 0; i < needed; i++) {
      let best = null;
      let bestMinDist = -1;
      for (let j = 0; j < candidates.length; j++) {
        const cand = candidates[j];
        if (avoid.some(a => a.toLowerCase() === cand.toLowerCase())) continue;
        let minDist = Infinity;
        for (let k = 0; k < avoid.length; k++) {
          const d = colorDistanceSq(cand, avoid[k]);
          if (d < minDist) minDist = d;
        }
        // Threshold to avoid near-identical hues when another distinct hue is free
        const effectiveDist = minDist < 6500 ? minDist * 0.5 : minDist;
        if (effectiveDist > bestMinDist) {
          bestMinDist = effectiveDist;
          best = cand;
        }
      }
      if (!best && candidates.length > 0) {
        best = candidates[i % candidates.length];
      }
      if (best) {
        chosen.push(best);
        avoid.push(best);
      }
    }
    return chosen;
  }

  function pickDistinctDetailColors(excludeHexOrList, count) {
    const tc = getThemeColors();
    const pool = [];
    [tc.detailPrimary, tc.detailSecondary, tc.detailTertiary].forEach(hex => {
      if (!hex) return;
      const norm = String(hex).trim();
      if (norm && !pool.some(c => c.toLowerCase() === norm.toLowerCase())) {
        pool.push(norm);
      }
    });

    const avoid = normalizeExcludeList(excludeHexOrList);
    const chosen = [];
    const needed = Math.max(1, Number(count) || 1);

    for (let i = 0; i < needed; i++) {
      // Preserve semantic priority (detailPrimary -> detailSecondary -> detailTertiary)
      // while skipping candidates already chosen or too close to excluded plot colors.
      let pick = pool.find(cand => {
        if (chosen.some(c => c.toLowerCase() === cand.toLowerCase())) return false;
        return !avoid.some(a => a.toLowerCase() === cand.toLowerCase() || colorDistanceSq(cand, a) < 3600);
      });
      if (!pick && pool.length > 0) {
        let best = null;
        let bestScore = -1;
        for (let j = 0; j < pool.length; j++) {
          const cand = pool[j];
          if (chosen.some(c => c.toLowerCase() === cand.toLowerCase())) continue;
          let minDist = Infinity;
          for (let k = 0; k < avoid.length; k++) {
            const d = colorDistanceSq(cand, avoid[k]);
            if (d < minDist) minDist = d;
          }
          if (minDist > bestScore) {
            bestScore = minDist;
            best = cand;
          }
        }
        pick = best || pool[i % pool.length];
      }
      if (pick) {
        chosen.push(pick);
        avoid.push(pick);
      }
    }
    return chosen;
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
    const isBox = el.classList && (el.classList.contains("formula-box") || el.classList.contains("generic-formula-box"));
    const boxStyle = isBox && typeof window !== "undefined" && window.getComputedStyle ? window.getComputedStyle(el) : null;
    const padX = boxStyle ? (parseFloat(boxStyle.paddingLeft) || 0) + (parseFloat(boxStyle.paddingRight) || 0) : 20;
    const availW = isBox && el.clientWidth > padX + 40 ? el.clientWidth - padX : 0;
    rows.forEach(rowLatex => {
      const lineEl = document.createElement("div");
      lineEl.className = "formula-line";
      if (window.katex) {
        window.katex.render(rowLatex, lineEl, { throwOnError: false });
      } else {
        lineEl.textContent = rowLatex;
      }
      el.appendChild(lineEl);
      if (availW > 0 && lineEl.scrollWidth > availW) {
        const ratio = Math.max(0.72, availW / lineEl.scrollWidth);
        lineEl.style.fontSize = `${ratio.toFixed(3)}em`;
      }
    });
  }

  function upgradePhiTextNodes(rootEl) {
    if (!rootEl || typeof document === "undefined" || typeof document.createTreeWalker !== "function") return;
    const fullText = rootEl.textContent;
    if (!fullText || !fullText.includes("φ")) return;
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
    if (el._lastPhiRaw === str) return;
    el._lastPhiRaw = str;
    if (!str.includes("φ") || typeof document === "undefined") {
      el._phiNodes = null;
      el.textContent = str;
      return;
    }
    const parts = str.split(/(φ)/g).filter(Boolean);
    const prevNodes = el._phiNodes;
    if (
      prevNodes &&
      prevNodes.length === parts.length &&
      prevNodes.every((entry, idx) => (entry.isPhi ? parts[idx] === "φ" : parts[idx] !== "φ"))
    ) {
      for (let i = 0; i < parts.length; i++) {
        if (!prevNodes[i].isPhi && prevNodes[i].node.nodeValue !== parts[i]) {
          prevNodes[i].node.nodeValue = parts[i];
        }
      }
      return;
    }
    el.textContent = "";
    const cachedNodes = [];
    parts.forEach(part => {
      if (part === "φ") {
        const span = document.createElement("span");
        span.className = "sym-phi";
        span.textContent = "φ";
        el.appendChild(span);
        cachedNodes.push({ isPhi: true, node: span });
      } else {
        const tn = document.createTextNode(part);
        el.appendChild(tn);
        cachedNodes.push({ isPhi: false, node: tn });
      }
    });
    el._phiNodes = cachedNodes;
  }

  const GRAPH_NAME_SEQUENCES = {
    function: ["f", "g", "h", "k", "l", "m", "n", "o", "p", "q", "r", "s", "t", "u", "v", "w"],
    line: ["e", "f", "g", "h", "k", "l", "m", "n", "p", "q", "r", "s", "t"],
    circle: ["c", "d", "e", "f", "g", "h", "k", "l", "m", "n", "p", "q"],
    ellipse: ["e", "f", "g", "h", "k", "l", "m", "n", "p", "q"],
    parabola: ["q", "r", "s", "t", "u", "v", "w", "k", "l", "m", "n"],
    hyperbola: ["h", "k", "l", "m", "n", "p", "q", "r", "s", "t"],
    vector: ["a", "b", "c", "d", "e", "f", "g", "h", "k", "l", "m", "n", "p", "q"]
  };

  const UNICODE_SUBSCRIPT_MAP = {
    "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄",
    "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉"
  };

  function toUnicodeSubscript(digits) {
    return String(digits || "").replace(/[0-9]/g, ch => UNICODE_SUBSCRIPT_MAP[ch] || ch);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function escapeLatexText(str) {
    return String(str || "")
      .replace(/\\/g, "")
      .replace(/([{}#$%&_])/g, "\\$1")
      .replace(/\^/g, "\\^{}")
      .replace(/~/g, "\\~{}");
  }

  function getGraphNamingKind(topic, context) {
    if (!topic) return "function";
    if (topic.id === "linear-explorer" && context && context.formulaStyle === "equation") {
      return "line";
    }
    if (topic.id === "circle-explorer") return "circle";
    if (topic.id === "ellipse-explorer") return "ellipse";
    if (topic.id === "parabola-explorer") return "parabola";
    if (topic.id === "hyperbola-explorer") return "hyperbola";
    if (topic.id === "vector-explorer") return "vector";
    if (topic.animated) return "sim";
    return "function";
  }

  function parseMathIdentifier(rawSym) {
    const trimmed = String(rawSym || "").trim();
    const subDigits = /^([a-zA-Z\u0370-\u03FF])_?(\d+)$/.exec(trimmed);
    if (subDigits) {
      return {
        display: `${subDigits[1]}${toUnicodeSubscript(subDigits[2])}`,
        latex: `${subDigits[1]}_{${subDigits[2]}}`,
        baseKey: `${subDigits[1]}_${subDigits[2]}`
      };
    }
    const subWord = /^([a-zA-Z\u0370-\u03FF])_([a-zA-Z0-9]+)$/.exec(trimmed);
    if (subWord) {
      const subDisplay = /^\d+$/.test(subWord[2]) ? toUnicodeSubscript(subWord[2]) : `_${subWord[2]}`;
      return {
        display: `${subWord[1]}${subDisplay}`,
        latex: `${subWord[1]}_{${subWord[2]}}`,
        baseKey: `${subWord[1]}_${subWord[2]}`
      };
    }
    if (/^[a-zA-Z\u0370-\u03FF]$/.test(trimmed)) {
      return {
        display: trimmed,
        latex: trimmed,
        baseKey: trimmed
      };
    }
    if (/^[a-zA-Z\u0370-\u03FF][a-zA-Z0-9_']*$/.test(trimmed)) {
      return {
        display: trimmed,
        latex: String.raw`\operatorname{${escapeLatexText(trimmed)}}`,
        baseKey: trimmed
      };
    }
    return null;
  }

  function pickNextDefaultSymbol(topic, context, existingTabs) {
    const kind = getGraphNamingKind(topic, context);
    const seq = GRAPH_NAME_SEQUENCES[kind];
    if (!seq) return null;
    const used = new Set();
    (Array.isArray(existingTabs) ? existingTabs : []).forEach(tab => {
      if (!tab) return;
      if (tab.defaultSymbol) used.add(tab.defaultSymbol);
      if (tab.customName) {
        const info = resolveGraphName(topic, context, tab);
        if (info && info.baseKey) used.add(info.baseKey);
      }
    });
    const unused = seq.find(sym => !used.has(sym));
    if (unused) return unused;
    const prefix = seq[0];
    let n = 1;
    while (used.has(`${prefix}_${n}`)) n++;
    return `${prefix}_${n}`;
  }

  function resolveGraphName(topic, context, tab) {
    const kind = getGraphNamingKind(topic, context);
    const seq = GRAPH_NAME_SEQUENCES[kind];
    const isCustom = Boolean(tab && typeof tab.customName === "string" && tab.customName.trim());
    const rawCustom = isCustom ? tab.customName.trim() : "";

    if (kind === "sim") {
      const n = tab && tab.id !== undefined ? tab.id : 1;
      const labelKey = (topic && topic.simTabLabelKey) || "ui.simTabLabel";
      const defaultText = t(labelKey, { n });
      const labelText = isCustom ? rawCustom : defaultText;
      return {
        kind,
        isVector: false,
        isCustom,
        baseKey: labelText,
        displaySymbol: labelText,
        tabText: labelText,
        canvasText: labelText,
        latexSymbol: String.raw`\text{${escapeLatexText(labelText)}}`,
        latexCall: String.raw`\text{${escapeLatexText(labelText)}}`,
        latexPrefix: String.raw`\text{${escapeLatexText(labelText)}}:\; `,
        latexVector: String.raw`\text{${escapeLatexText(labelText)}}`,
        htmlName: escapeHtml(labelText)
      };
    }

    const defaultSym = (tab && tab.defaultSymbol) || (seq ? seq[0] : "f");
    const rawInput = isCustom ? rawCustom : defaultSym;

    if (kind === "function") {
      const callMatch = /^([a-zA-Z\u0370-\u03FF][a-zA-Z0-9_']*)\s*\(\s*([a-zA-Z\u0370-\u03FF][a-zA-Z0-9_']*)\s*\)$/.exec(rawInput);
      const symCandidate = callMatch ? callMatch[1] : rawInput;
      const argVar = callMatch ? callMatch[2] : "x";
      const parsed = parseMathIdentifier(symCandidate);
      if (parsed) {
        const callText = `${parsed.display}(${argVar})`;
        return {
          kind,
          isVector: false,
          isCustom,
          baseKey: parsed.baseKey,
          displaySymbol: parsed.display,
          tabText: callText,
          canvasText: callText,
          latexSymbol: parsed.latex,
          latexCall: `${parsed.latex}(${argVar})`,
          latexPrefix: `${parsed.latex}(${argVar})`,
          latexVector: parsed.latex,
          htmlName: escapeHtml(callText)
        };
      }
      const safeText = rawInput;
      return {
        kind,
        isVector: false,
        isCustom,
        baseKey: safeText,
        displaySymbol: safeText,
        tabText: safeText,
        canvasText: safeText,
        latexSymbol: String.raw`\text{${escapeLatexText(safeText)}}`,
        latexCall: String.raw`\text{${escapeLatexText(safeText)}}(x)`,
        latexPrefix: String.raw`\text{${escapeLatexText(safeText)}}(x)`,
        latexVector: String.raw`\text{${escapeLatexText(safeText)}}`,
        htmlName: escapeHtml(safeText)
      };
    }

    const parsed = parseMathIdentifier(rawInput);
    const disp = parsed ? parsed.display : rawInput;
    const latexSym = parsed ? parsed.latex : String.raw`\text{${escapeLatexText(rawInput)}}`;
    const isVector = kind === "vector";
    const latexVector = isVector ? String.raw`\underline{${latexSym}}` : latexSym;
    return {
      kind,
      isVector,
      isCustom,
      baseKey: parsed ? parsed.baseKey : rawInput,
      displaySymbol: disp,
      tabText: disp,
      canvasText: disp,
      latexSymbol: latexSym,
      latexCall: latexSym,
      latexPrefix: isVector ? latexVector : String.raw`${latexSym}:\; `,
      latexVector,
      htmlName: isVector
        ? `<span class="vector-name">${escapeHtml(disp)}</span>`
        : escapeHtml(disp)
    };
  }

  function gcdInt(a, b) {
    let x = Math.abs(Math.round(a));
    let y = Math.abs(Math.round(b));
    while (y !== 0) {
      const rem = x % y;
      x = y;
      y = rem;
    }
    return x || 1;
  }

  function normalizeDeg(deg) {
    if (!Number.isFinite(deg)) return 0;
    let d = deg % 360;
    if (d < 0) d += 360;
    if (Math.abs(d - 360) < 1e-7) d = 0;
    return d;
  }

  function normalizeRad(rad) {
    if (!Number.isFinite(rad)) return 0;
    const twoPi = 2 * Math.PI;
    let r = rad % twoPi;
    if (r < 0) r += twoPi;
    if (Math.abs(r - twoPi) < 1e-7) r = 0;
    return r;
  }

  function computeContinuousDeltaRad(prevRad, pointerRad) {
    const p = Number.isFinite(prevRad) ? prevRad : 0;
    const q = Number.isFinite(pointerRad) ? pointerRad : 0;
    return Math.atan2(Math.sin(q - p), Math.cos(q - p));
  }

  function computeContinuousAngleFromPointer(curValue, unit, pointerRad, precision) {
    const isRad = unit === "rad";
    const cur = Number.isFinite(Number(curValue)) ? Number(curValue) : 0;
    const prevRad = isRad ? cur : (cur * Math.PI) / 180;
    const delta = computeContinuousDeltaRad(prevRad, pointerRad);
    let nextRad = prevRad + delta;
    if (Math.abs(nextRad) < 1e-4) nextRad = 0;
    if (isRad) {
      const dec = precision !== undefined ? precision : 2;
      const factor = Math.pow(10, dec);
      return Number((Math.round(nextRad * factor) / factor).toFixed(dec));
    }
    const nextDeg = (nextRad * 180) / Math.PI;
    const dec = precision !== undefined ? precision : 1;
    const factor = Math.pow(10, dec);
    return Number((Math.round(nextDeg * factor) / factor).toFixed(dec));
  }

  function closestCoterminalAngle(candidateVal, referenceVal, turn) {
    const t = turn || 360;
    const cand = Number.isFinite(candidateVal) ? candidateVal : 0;
    const ref = Number.isFinite(referenceVal) ? referenceVal : 0;
    const shifted = cand + Math.round((ref - cand) / t) * t;
    return Math.abs(shifted) < 1e-9 ? 0 : shifted;
  }

  function syncAngleUnitForKey(p, key, unitKey) {
    if (!p) return false;
    const uKey = unitKey || "angleUnit";
    const lastKey = `_lastAngleUnit_${key}`;
    const curUnit = p[uKey] === "rad" ? "rad" : "deg";
    if (p[lastKey] === undefined) {
      p[lastKey] = curUnit;
      if (uKey === "angleUnit") p._lastAngleUnit = curUnit;
      return false;
    }
    if (curUnit !== p[lastKey]) {
      const val = Number(p[key]);
      const safeVal = Number.isFinite(val) ? val : 0;
      if (curUnit === "rad") {
        const radVal = (safeVal * Math.PI) / 180;
        p[key] = Math.abs(radVal) < 1e-9 ? 0 : Number(radVal.toFixed(6));
      } else {
        const degVal = (safeVal * 180) / Math.PI;
        p[key] = Math.abs(degVal) < 1e-9 ? 0 : Number(degVal.toFixed(2));
      }
      p[lastKey] = curUnit;
      if (uKey === "angleUnit") p._lastAngleUnit = curUnit;
      p._dragDecimalMode = false;
      return true;
    }
    return false;
  }

  function getRationalPiDescriptor(rad, tolerance) {
    if (!Number.isFinite(rad)) return null;
    const tol = tolerance !== undefined ? tolerance : 5e-5;
    if (Math.abs(rad) <= tol) {
      return {
        isZero: true,
        isFraction: false,
        sign: "",
        num: 0,
        den: 1,
        numText: "0",
        denText: "",
        inline: "0"
      };
    }

    const nearest = Math.round((rad / Math.PI) * 12);
    if (nearest === 0) return null;
    if (Math.abs(rad - (nearest * Math.PI) / 12) > tol) return null;

    const g = gcdInt(nearest, 12);
    const n = nearest / g;
    const den = 12 / g;
    const sign = n < 0 ? "-" : "";
    const absN = Math.abs(n);
    const numText = absN === 1 ? "π" : `${absN}π`;
    const denText = den > 1 ? String(den) : "";
    const isFraction = den > 1;
    const inline = isFraction ? `${sign}${numText}/${denText}` : `${sign}${numText}`;
    return {
      isZero: false,
      isFraction,
      sign,
      num: absN,
      den,
      numText,
      denText,
      inline
    };
  }

  function makePiPreset(num, den) {
    const value = Number(((num * Math.PI) / den).toPrecision(8));
    const desc = getRationalPiDescriptor(value, 5e-5);
    return {
      label: desc ? desc.inline : "",
      value,
      fraction: desc && desc.isFraction
        ? { sign: desc.sign, num: desc.numText, den: desc.denText }
        : null
    };
  }

  function getAnglePresets(p, unitKey) {
    const unit = p && p[unitKey || "angleUnit"] === "rad" ? "rad" : "deg";
    if (unit !== "rad") return [];
    return [
      makePiPreset(-1, 1),
      makePiPreset(-1, 2),
      makePiPreset(1, 6),
      makePiPreset(1, 4),
      makePiPreset(1, 3),
      makePiPreset(1, 2),
      makePiPreset(1, 1),
      makePiPreset(3, 2),
      makePiPreset(2, 1)
    ];
  }

  function formatExactAngleEcho(val) {
    if (!Number.isFinite(val)) return "0";
    if (Math.abs(val) < 1e-7) return "0";
    const rounded = Number(val.toFixed(6));
    if (Object.is(rounded, -0) || rounded === 0) return "0";
    return String(rounded);
  }

  function formatAngleInputDisplay(val, p, unitKey) {
    const unit = p && p[unitKey || "angleUnit"] === "rad" ? "rad" : "deg";
    if (unit === "rad" && !(p && p._dragDecimalMode)) {
      const desc = getRationalPiDescriptor(val, 5e-5);
      if (desc && desc.inline) return desc.inline;
    }
    return formatExactAngleEcho(val);
  }

  function getAngleBadgeTokens(p, key, sym, unitKey) {
    const k = key || "angle";
    const s = sym || "φ";
    const unit = p && p[unitKey || "angleUnit"] === "rad" ? "rad" : "deg";
    const raw = Number.isFinite(Number(p && p[k])) ? Number(p[k]) : 0;
    const preferDecimal = Boolean(p && p._dragDecimalMode);
    const userFrac = !preferDecimal ? getParamFraction(p, k) : null;
    if (unit === "rad") {
      if (preferDecimal) {
        const txt = Math.abs(raw) < 1e-7 ? "0" : formatFixed(raw, 2);
        return [`${s} = `, txt, " rad"];
      }
      if (userFrac) {
        if (userFrac.kind === "pi") {
          return [`${s} = `, userFrac.isFraction ? userFrac : userFrac.inline];
        }
        return [`${s} = `, userFrac.isFraction ? userFrac : userFrac.inline, " rad"];
      }
      const desc = getRationalPiDescriptor(raw, 5e-5);
      if (desc) {
        return [`${s} = `, desc.isFraction ? desc : desc.inline];
      }
      return [`${s} = `, formatExactAngleEcho(raw), " rad"];
    }
    if (userFrac && !preferDecimal) {
      return [`${s} = `, userFrac.isFraction ? userFrac : userFrac.inline, "°"];
    }
    return [`${s} = `, formatFixed(raw, 1), "°"];
  }

  function formatAngleReadoutValue(val, unit, isInput, preferDecimal, userFrac) {
    if (isInput && !preferDecimal && userFrac) {
      if (unit === "rad") {
        const dec = `(${formatFixed(val, 2)} rad)`;
        if (userFrac.kind === "pi") {
          if (userFrac.isFraction) {
            return {
              value: `${userFrac.inline} ${dec}`,
              fraction: { sign: userFrac.sign, num: userFrac.numText, den: userFrac.denText },
              suffix: dec
            };
          }
          return { value: `${userFrac.inline} ${dec}`, fraction: null, suffix: "" };
        }
        if (userFrac.isFraction) {
          return {
            value: `${userFrac.inline} rad ${dec}`,
            fraction: { sign: userFrac.sign, num: userFrac.numText, den: userFrac.denText },
            suffix: `rad ${dec}`
          };
        }
      } else if (userFrac.isFraction) {
        return {
          value: `${userFrac.inline}°`,
          fraction: { sign: userFrac.sign, num: userFrac.numText, den: userFrac.denText },
          suffix: "°"
        };
      }
    }
    if (unit === "rad") {
      if (preferDecimal) {
        if (Math.abs(val) < 1e-7) {
          return { value: "0 rad", fraction: null, suffix: "" };
        }
        return { value: `${formatFixed(val, 2)} rad`, fraction: null, suffix: "" };
      }
      const desc = getRationalPiDescriptor(val, 5e-5);
      if (desc && desc.isZero) {
        return { value: "0 rad", fraction: null, suffix: "" };
      }
      if (desc) {
        const dec = `(${formatFixed(val, 2)} rad)`;
        if (desc.isFraction) {
          return {
            value: `${desc.inline} ${dec}`,
            fraction: { sign: desc.sign, num: desc.numText, den: desc.denText },
            suffix: dec
          };
        }
        return { value: `${desc.inline} ${dec}`, fraction: null, suffix: "" };
      }
      const numTxt = isInput ? formatExactAngleEcho(val) : formatFixed(val, 2);
      return { value: `${numTxt} rad`, fraction: null, suffix: "" };
    }
    return { value: `${formatExactAngleEcho(val)}°`, fraction: null, suffix: "" };
  }

  function getAngleReadoutRows(p, key, unitKey) {
    const k = key || "angle";
    const uKey = unitKey || "angleUnit";
    const unit = p && p[uKey] === "rad" ? "rad" : "deg";
    const turn = unit === "rad" ? 2 * Math.PI : 360;
    const tol = unit === "rad" ? 1e-4 : 1e-3;
    const preferDecimal = Boolean(p && p._dragDecimalMode);
    let actual = Number.isFinite(Number(p && p[k])) ? Number(p[k]) : 0;
    if (Math.abs(actual) <= tol) actual = 0;

    let smallest = ((actual % turn) + turn) % turn;
    if (Math.abs(smallest) <= tol || Math.abs(smallest - turn) <= tol) {
      smallest = 0;
    }

    const oppositeVal = actual >= 0
      ? (smallest === 0 ? -turn : smallest - turn)
      : (smallest === 0 ? turn : smallest);
    const oppositeKey = actual >= 0 ? "negative" : "positive";
    const oppositeLabel = actual >= 0
      ? translateOrFallback("math.unitCircleReadoutNegative", "Negative")
      : translateOrFallback("math.unitCircleReadoutPositive", "Positive");

    const userFrac = !preferDecimal ? getParamFraction(p, k) : null;
    const inputFormatted = formatAngleReadoutValue(actual, unit, true, preferDecimal, userFrac);
    const oppositeFormatted = formatAngleReadoutValue(oppositeVal, unit, false, preferDecimal, null);
    const smallestFormatted = formatAngleReadoutValue(smallest, unit, false, preferDecimal, null);

    return [
      {
        key: "input",
        label: translateOrFallback("math.unitCircleReadoutInput", "Input"),
        value: inputFormatted.value,
        fraction: inputFormatted.fraction,
        suffix: inputFormatted.suffix
      },
      {
        key: oppositeKey,
        label: oppositeLabel,
        value: oppositeFormatted.value,
        fraction: oppositeFormatted.fraction,
        suffix: oppositeFormatted.suffix
      },
      {
        key: "smallest",
        label: unit === "rad"
          ? translateOrFallback("math.unitCircleReadoutSmallestRad", "Smallest (0–2π)")
          : translateOrFallback("math.unitCircleReadoutSmallestDeg", "Smallest (0°–360°)"),
        value: smallestFormatted.value,
        fraction: smallestFormatted.fraction,
        suffix: smallestFormatted.suffix
      }
    ];
  }

  window.getLabThemeColors = getThemeColors;
  window.formatLabFixed = formatFixed;
  window.formatLabNum = fmt;
  window.formatLabLatexVal = formatLatexVal;
  window.formatLabLiveVal = formatLiveVal;
  window.formatLabCanvasVal = formatCanvasVal;
  window.getLabParamFraction = getParamFraction;
  window.getLabGraphNamingKind = getGraphNamingKind;
  window.resolveLabGraphName = resolveGraphName;

  window.LabCore.utils = {
    t,
    translateOrFallback,
    fmt,
    formatFixed,
    ensureMathJs,
    parseNumericInput,
    parseSymbolicInput,
    buildFractionDescriptor,
    getParamFraction,
    setParamFraction,
    clearParamFraction,
    clearAllParamFractions,
    formatFractionHTML,
    formatLiveVal,
    formatLatexVal,
    formatCanvasVal,
    getThemeColors,
    getPresetColors,
    pickDistinctPlotColors,
    pickDistinctDetailColors,
    renderMathTo,
    upgradePhiTextNodes,
    setTextWithPhi,
    getGraphNamingKind,
    pickNextDefaultSymbol,
    resolveGraphName,
    normalizeDeg,
    normalizeRad,
    computeContinuousDeltaRad,
    computeContinuousAngleFromPointer,
    closestCoterminalAngle,
    syncAngleUnitForKey,
    getRationalPiDescriptor,
    makePiPreset,
    getAnglePresets,
    formatExactAngleEcho,
    formatAngleInputDisplay,
    getAngleBadgeTokens,
    getAngleReadoutRows
  };
  window.pickLabPlotColors = pickDistinctPlotColors;
  window.pickLabDetailColors = pickDistinctDetailColors;
  window.pickLabDistinctColors = pickDistinctDetailColors;
})();
