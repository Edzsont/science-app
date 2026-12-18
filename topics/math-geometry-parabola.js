(function () {
  function fmtClean(n) {
    const clean = Number(Number(n).toPrecision(8));
    return clean === 0 ? 0 : clean;
  }

  function fixNum(n, digits) {
    if (window.formatLabFixed) {
      return window.formatLabFixed(n, digits !== undefined ? digits : 2);
    }
    const v = Math.abs(n) < 1e-9 ? 0 : n;
    return Number(v).toFixed(digits !== undefined ? digits : 2);
  }

  function getParabolaParams(p) {
    const orientation = Number(p && p.orientation) === -1 ? -1 : 1;
    const h = Number.isFinite(Number(p && p.h)) ? Number(p.h) : 0;
    const k = Number.isFinite(Number(p && p.k)) ? Number(p.k) : 0;
    const paramP = Number.isFinite(Number(p && p.p)) ? Number(p.p) : 0.5;
    const branch = Number(p && p.branch) === -1 ? -1 : 1;
    const minD = Math.abs(paramP) / 2;
    const rawD = Number.isFinite(Number(p && p.pointD)) ? Number(p.pointD) : Math.max(minD, 1.25);
    const pointD = Math.max(minD, rawD);
    return { orientation, h, k, p: paramP, branch, pointD };
  }

  function isDegenerateP(paramP) {
    return Math.abs(paramP) < 1e-6;
  }

  function getFocusCoords(par) {
    if (par.orientation === 1) {
      return { x: par.h, y: par.k + par.p / 2 };
    }
    return { x: par.h + par.p / 2, y: par.k };
  }

  function getPointOnParabola(params) {
    const par = getParabolaParams(params);
    if (isDegenerateP(par.p)) {
      return { x: par.h, y: par.k, t: 0, d: 0, branch: par.branch };
    }
    const absP = Math.abs(par.p);
    const minD = absP / 2;
    const d = Math.max(minD, par.pointD);
    const tAbs = Math.sqrt(Math.max(0, 2 * absP * (d - minD)));
    const t = par.branch * tAbs;
    const offset = (t * t) / (2 * par.p);
    let x = par.orientation === 1 ? par.h + t : par.h + offset;
    let y = par.orientation === 1 ? par.k + offset : par.k + t;
    if (Math.abs(x) < 1e-9) x = 0;
    if (Math.abs(y) < 1e-9) y = 0;
    return { x, y, t, d, branch: par.branch };
  }

  function distanceFromT(par, t) {
    const absP = Math.abs(par.p);
    if (absP < 1e-6) return 0;
    return absP / 2 + (t * t) / (2 * absP);
  }

  // Solves depressed cubic t^3 + P*t + Q = 0 returning all real roots
  function solveDepressedCubicReal(P, Q) {
    const disc = (Q * Q) / 4 + (P * P * P) / 27;
    const roots = [];
    if (disc >= 0) {
      const sq = Math.sqrt(disc);
      const u = Math.cbrt(-Q / 2 + sq);
      const v = Math.cbrt(-Q / 2 - sq);
      roots.push(u + v);
    } else {
      const r = 2 * Math.sqrt(-P / 3);
      const arg = Math.max(-1, Math.min(1, ((3 * Q) / (2 * P)) * Math.sqrt(-3 / P)));
      const th = Math.acos(arg) / 3;
      roots.push(r * Math.cos(th));
      roots.push(r * Math.cos(th - (2 * Math.PI) / 3));
      roots.push(r * Math.cos(th - (4 * Math.PI) / 3));
    }
    return roots;
  }

  function findClosestPointOnParabola(wx, wy, par) {
    if (isDegenerateP(par.p)) {
      return {
        x: par.orientation === 1 ? par.h : wx,
        y: par.orientation === 1 ? wy : par.k,
        t: 0,
        d: 0,
        branch: par.branch,
        distWorld: par.orientation === 1 ? Math.abs(wx - par.h) : Math.abs(wy - par.k)
      };
    }
    const a = 1 / (2 * par.p);
    const dx = par.orientation === 1 ? wx - par.h : wy - par.k;
    const dy = par.orientation === 1 ? wy - par.k : wx - par.h;

    // Minimize D(t) = (t - dx)^2 + (a*t^2 - dy)^2
    // D'(t)/2 = 2*a^2*t^3 + (1 - 2*a*dy)*t - dx = 0
    const P = (1 - 2 * a * dy) / (2 * a * a);
    const Q = -dx / (2 * a * a);
    const roots = solveDepressedCubicReal(P, Q);
    roots.push(dx);

    let bestT = 0;
    let bestDistSq = Infinity;
    for (let i = 0; i < roots.length; i++) {
      let t = roots[i];
      if (!Number.isFinite(t)) continue;
      for (let it = 0; it < 2; it++) {
        const f = 2 * a * a * t * t * t + (1 - 2 * a * dy) * t - dx;
        const fp = 6 * a * a * t * t + (1 - 2 * a * dy);
        if (Math.abs(fp) > 1e-12) t -= f / fp;
      }
      const pyLocal = a * t * t;
      const dSq = (t - dx) * (t - dx) + (pyLocal - dy) * (pyLocal - dy);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestT = t;
      }
    }

    const offset = (bestT * bestT) / (2 * par.p);
    return {
      x: par.orientation === 1 ? par.h + bestT : par.h + offset,
      y: par.orientation === 1 ? par.k + offset : par.k + bestT,
      t: bestT,
      d: distanceFromT(par, bestT),
      branch: bestT < -1e-6 ? -1 : (bestT > 1e-6 ? 1 : par.branch),
      distWorld: Math.sqrt(bestDistSq)
    };
  }

  function formatShiftExpr(varName, shift, p, key) {
    const s = fmtClean(shift);
    if (s === 0) return varName;
    const absLatex = window.formatLabLatexVal
      ? window.formatLabLatexVal(p, key, { abs: true })
      : String(fmtClean(Math.abs(s)));
    return s > 0 ? `${varName} - ${absLatex}` : `${varName} + ${absLatex}`;
  }

  function formatSquareShiftTerm(varName, shift, p, key) {
    const s = fmtClean(shift);
    if (s === 0) return `${varName}^2`;
    return `(${formatShiftExpr(varName, shift, p, key)})^2`;
  }

  function drawParabolaMarkerLabel(ctx, width, height, px, py, tokens, color, opts) {
    const canvasEngine = window.LabCore && window.LabCore.canvas;
    if (!canvasEngine || typeof canvasEngine.drawTokenBadge !== "function") return;
    canvasEngine.drawTokenBadge(ctx, width, height, px, py, tokens, color, {
      align: (opts && opts.align) || "right",
      valign: (opts && opts.valign) || "below",
      anchorRadius: (opts && opts.anchorRadius) || 7
    });
  }

  function computeParabolaIntercepts(par) {
    const xInts = [];
    const yInts = [];
    if (isDegenerateP(par.p)) {
      if (par.orientation === 1) xInts.push(par.h);
      else yInts.push(par.k);
      return { xInts, yInts };
    }
    if (par.orientation === 1) {
      const rhs = -2 * par.p * par.k;
      if (rhs > 1e-6) {
        const dx = Math.sqrt(rhs);
        xInts.push(par.h - dx, par.h + dx);
      } else if (Math.abs(rhs) <= 1e-6) {
        xInts.push(par.h);
      }
      yInts.push(par.k + (par.h * par.h) / (2 * par.p));
    } else {
      xInts.push(par.h + (par.k * par.k) / (2 * par.p));
      const rhs = -2 * par.p * par.h;
      if (rhs > 1e-6) {
        const dy = Math.sqrt(rhs);
        yInts.push(par.k - dy, par.k + dy);
      } else if (Math.abs(rhs) <= 1e-6) {
        yInts.push(par.k);
      }
    }
    return { xInts, yInts };
  }

  function syncParabolaState(p) {
    const par = getParabolaParams(p);
    const hasInit = p._lastOrient !== undefined;

    if (!hasInit) {
      const f = getFocusCoords(par);
      p.fx = fmtClean(f.x);
      p.fy = fmtClean(f.y);
      p.pointD = fmtClean(Math.max(Math.abs(par.p) / 2, par.pointD));
    } else {
      const orientChanged = par.orientation !== p._lastOrient;
      const hChanged = Math.abs(par.h - p._lastH) > 1e-9;
      const kChanged = Math.abs(par.k - p._lastK) > 1e-9;
      const pChanged = Math.abs(par.p - p._lastP) > 1e-9;
      const fxVal = Number.isFinite(Number(p.fx)) ? Number(p.fx) : (par.orientation === 1 ? par.h : par.h + par.p / 2);
      const fyVal = Number.isFinite(Number(p.fy)) ? Number(p.fy) : (par.orientation === 1 ? par.k + par.p / 2 : par.k);
      const fxChanged = Math.abs(fxVal - p._lastFx) > 1e-9;
      const fyChanged = Math.abs(fyVal - p._lastFy) > 1e-9;

      if (!orientChanged && !hChanged && !kChanged && !pChanged && (fxChanged || fyChanged)) {
        if (par.orientation === 1) {
          if (fxChanged) {
            p.h = fmtClean(fxVal);
          }
          if (fyChanged) {
            p.p = fmtClean(2 * (fyVal - p.k));
          }
        } else {
          if (fyChanged) {
            p.k = fmtClean(fyVal);
          }
          if (fxChanged) {
            p.p = fmtClean(2 * (fxVal - p.h));
          }
        }
      }

      const updatedPar = getParabolaParams(p);
      const f = getFocusCoords(updatedPar);
      p.fx = fmtClean(f.x);
      p.fy = fmtClean(f.y);
      const minD = Math.abs(updatedPar.p) / 2;
      if ((Number(p.pointD) || 0) < minD - 1e-9) {
        p.pointD = Number(minD.toFixed(3));
      }
    }

    const finalPar = getParabolaParams(p);
    p._lastOrient = finalPar.orientation;
    p._lastH = finalPar.h;
    p._lastK = finalPar.k;
    p._lastP = finalPar.p;
    p._lastFx = Number(p.fx);
    p._lastFy = Number(p.fy);
  }

  window.registerTopic({
    id: "parabola-explorer",
    categoryKey: "algebra",
    category: "Mathematics • Algebra",
    title: "Parabola (Coordinate Geometry)",
    get defaultColor() {
      return window.getLabThemeColors().presetPlots[6];
    },
    genericFormula: String.raw`y = \frac{1}{2p}(x - h)^2 + k`,
    description: "Explore y = 1/(2p)(x − h)² + k and x = 1/(2p)(y − k)² + h, where p is the signed distance between focus F and directrix.",
    animated: false,
    sliders: [
      {
        id: "orientation",
        type: "toggle",
        label: "axis orientation",
        default: 1,
        options: [
          { label: "x = …y²", value: -1 },
          { label: "y = …x²", value: 1 }
        ]
      },
      { id: "h", label: "h - vertex x", min: -12, max: 12, step: 0.25, default: 0, unit: "" },
      { id: "k", label: "k - vertex y", min: -12, max: 12, step: 0.25, default: 0, unit: "" },
      { id: "p", label: "p - focus–directrix distance", min: -12, max: 12, step: 0.25, default: 0.5, unit: "" },
      { id: "fx", label: "Fₓ - focus x", min: -15, max: 15, step: 0.25, default: 0, unit: "" },
      { id: "fy", label: "Fᵧ - focus y", min: -15, max: 15, step: 0.25, default: 0.25, unit: "" },
      {
        id: "branch",
        type: "toggle",
        label: "active branch",
        default: 1,
        options: [
          { label: "−", value: -1 },
          { label: "+", value: 1 }
        ]
      },
      { id: "pointD", label: "d - focus/directrix distance", min: 0, max: 20, step: 0.1, default: 1.25, strictMin: 0, unit: "" }
    ],
    onParamChange(p) {
      syncParabolaState(p);
    },
    getDefaultView(width, height, pOrList) {
      const list = Array.isArray(pOrList) && pOrList.length > 0 ? pOrList : [pOrList || {}];
      let minX = -6;
      let maxX = 6;
      let minY = -4;
      let maxY = 8;
      list.forEach((item, idx) => {
        const par = getParabolaParams(item);
        const halfP = par.p / 2;
        const span = Math.max(4, Math.abs(par.p) * 2.2);
        const fx = par.orientation === 1 ? par.h : par.h + halfP;
        const fy = par.orientation === 1 ? par.k + halfP : par.k;
        const dx = par.orientation === 1 ? par.h : par.h - halfP;
        const dy = par.orientation === 1 ? par.k - halfP : par.k;
        const x1 = Math.min(par.h, fx, dx) - span;
        const x2 = Math.max(par.h, fx, dx) + span;
        const y1 = Math.min(par.k, fy, dy) - span;
        const y2 = Math.max(par.k, fy, dy) + span;
        if (idx === 0) {
          minX = x1; maxX = x2; minY = y1; maxY = y2;
        } else {
          minX = Math.min(minX, x1);
          maxX = Math.max(maxX, x2);
          minY = Math.min(minY, y1);
          maxY = Math.max(maxY, y2);
        }
      });
      return window.LabCore.canvas.computeAutoFramedView(
        width,
        height,
        { minX, maxX, minY, maxY },
        { minSpan: 10 }
      );
    },
    getGenericFormulaLatex(p, context) {
      const par = getParabolaParams(p);
      const prefix = context && context.graphName && context.graphName.latexPrefix
        ? context.graphName.latexPrefix
        : "";
      if (par.orientation === -1) {
        return String.raw`${prefix}x = \frac{1}{2p}(y - k)^2 + h`;
      }
      return String.raw`${prefix}y = \frac{1}{2p}(x - h)^2 + k`;
    },
    getFormulaLatex(p, context) {
      const par = getParabolaParams(p);
      const prefix = context && context.graphName && context.graphName.latexPrefix
        ? context.graphName.latexPrefix
        : "";
      if (isDegenerateP(par.p)) {
        if (par.orientation === 1) {
          const hVal = window.formatLabLatexVal ? window.formatLabLatexVal(p, "h") : String(fmtClean(par.h));
          return String.raw`${prefix}x = ${hVal}`;
        }
        const kVal = window.formatLabLatexVal ? window.formatLabLatexVal(p, "k") : String(fmtClean(par.k));
        return String.raw`${prefix}y = ${kVal}`;
      }

      const gcdInt = (x, y) => {
        let a = Math.abs(Math.round(x));
        let b = Math.abs(Math.round(y));
        while (b !== 0) {
          const t = a % b;
          a = b;
          b = t;
        }
        return a || 1;
      };
      const decimalToIntRatio = (val) => {
        const s = fmtClean(Math.abs(val)).toString();
        const m = /^(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(s);
        if (!m) return null;
        const intPart = m[1] || "0";
        const fracPart = m[2] || "";
        const exp = m[3] ? parseInt(m[3], 10) : 0;
        const digits = (intPart + fracPart).replace(/^0+/, "") || "0";
        const shift = exp - fracPart.length;
        let num = Number(digits);
        let den = 1;
        if (shift >= 0) num *= Math.pow(10, shift);
        else den *= Math.pow(10, -shift);
        if (!Number.isSafeInteger(num) || !Number.isSafeInteger(den)) return null;
        const g = gcdInt(num, den);
        return { num: num / g, den: den / g };
      };

      const pFrac = window.getLabParamFraction ? window.getLabParamFraction(p, "p") : null;
      const signStr = par.p < 0 ? "-" : "";
      let coeffLatex;
      if (pFrac && pFrac.kind === "pi") {
        const g = gcdInt(pFrac.den, 2 * pFrac.num);
        const top = pFrac.den / g;
        const bot = (2 * pFrac.num) / g;
        const botLatex = bot === 1 ? String.raw`\pi` : String.raw`${bot}\pi`;
        coeffLatex = String.raw`${signStr}\frac{${top}}{${botLatex}}`;
      } else if (pFrac && pFrac.isFraction) {
        const g = gcdInt(pFrac.den, 2 * pFrac.num);
        const top = pFrac.den / g;
        const bot = (2 * pFrac.num) / g;
        coeffLatex = bot === 1
          ? (top === 1 ? signStr : `${signStr}${top}`)
          : String.raw`${signStr}\frac{${top}}{${bot}}`;
      } else {
        const ratio = decimalToIntRatio(par.p);
        if (ratio && ratio.num > 0) {
          const g = gcdInt(ratio.den, 2 * ratio.num);
          const top = ratio.den / g;
          const bot = (2 * ratio.num) / g;
          coeffLatex = bot === 1
            ? (top === 1 ? signStr : `${signStr}${top}`)
            : String.raw`${signStr}\frac{${top}}{${bot}}`;
        } else {
          const coeffNum = fmtClean(Math.abs(1 / (2 * par.p)));
          coeffLatex = coeffNum === 1 ? signStr : `${signStr}${coeffNum}`;
        }
      }

      if (par.orientation === 1) {
        const sqTerm = formatSquareShiftTerm("x", par.h, p, "h");
        const kClean = fmtClean(par.k);
        const kAbs = window.formatLabLatexVal ? window.formatLabLatexVal(p, "k", { abs: true }) : String(fmtClean(Math.abs(kClean)));
        const kTail = kClean === 0 ? "" : (kClean > 0 ? ` + ${kAbs}` : ` - ${kAbs}`);
        return String.raw`${prefix}y = ${coeffLatex}${sqTerm}${kTail}`;
      }

      const sqTerm = formatSquareShiftTerm("y", par.k, p, "k");
      const hClean = fmtClean(par.h);
      const hAbs = window.formatLabLatexVal ? window.formatLabLatexVal(p, "h", { abs: true }) : String(fmtClean(Math.abs(hClean)));
      const hTail = hClean === 0 ? "" : (hClean > 0 ? ` + ${hAbs}` : ` - ${hAbs}`);
      return String.raw`${prefix}x = ${coeffLatex}${sqTerm}${hTail}`;
    },
    getLiveDetailItems(p) {
      const par = getParabolaParams(p);
      const pt = getPointOnParabola(p);
      const lv = (key, digits, fallback) => (window.formatLabLiveVal
        ? window.formatLabLiveVal(p, key, digits)
        : fixNum(fallback, digits));
      const hLive = lv("h", 2, par.h);
      const kLive = lv("k", 2, par.k);
      const pLive = lv("p", 2, par.p);

      const tc = window.getLabThemeColors ? window.getLabThemeColors() : {};
      const plotColor = (p && p.plotColor) || this.defaultColor || tc.defaultPlot;
      const pColor = window.pickLabDetailColors
        ? window.pickLabDetailColors(plotColor, 1)[0]
        : (tc.detailPrimary || tc.accentPoint || plotColor);

      if (isDegenerateP(par.p)) {
        const degLine = par.orientation === 1
          ? window.t("math.parabolaDegenerateVertical", { h: hLive })
          : window.t("math.parabolaDegenerateHorizontal", { k: kLive });
        return [
          { id: "vertex", plottable: true, defaultVisible: true, html: window.t("math.parabolaVertex", { h: hLive, k: kLive }) },
          { id: "degenerate", plottable: false, html: degLine }
        ];
      }

      const dirKey = par.orientation === 1
        ? (par.p > 0 ? "math.parabolaOpensUp" : "math.parabolaOpensDown")
        : (par.p > 0 ? "math.parabolaOpensRight" : "math.parabolaOpensLeft");

      const focus = getFocusCoords(par);
      const directrixStr = par.orientation === 1
        ? `y = ${fixNum(par.k - par.p / 2)}`
        : `x = ${fixNum(par.h - par.p / 2)}`;
      const axisStr = par.orientation === 1
        ? `x = ${hLive}`
        : `y = ${kLive}`;

      const { xInts, yInts } = computeParabolaIntercepts(par);
      let xIntLine = window.t("math.circleNoXIntercepts");
      if (xInts.length === 2) {
        xIntLine = window.t("math.circleXInterceptsTwo", { x1: fixNum(xInts[0]), x2: fixNum(xInts[1]) });
      } else if (xInts.length === 1) {
        xIntLine = window.t("math.circleXInterceptOne", { x: fixNum(xInts[0]) });
      }

      let yIntLine = window.t("math.circleNoYIntercepts");
      if (yInts.length === 2) {
        yIntLine = window.t("math.circleYInterceptsTwo", { y1: fixNum(yInts[0]), y2: fixNum(yInts[1]) });
      } else if (yInts.length === 1) {
        yIntLine = window.t("math.circleYInterceptOne", { y: fixNum(yInts[0]) });
      }

      return [
        { id: "direction", plottable: false, html: window.t(dirKey) },
        { id: "vertex", plottable: true, defaultVisible: true, html: window.t("math.parabolaVertex", { h: hLive, k: kLive }) },
        { id: "focus", plottable: true, defaultVisible: true, html: window.t("math.parabolaFocus", { x: fixNum(focus.x), y: fixNum(focus.y) }) },
        { id: "directrixAxis", plottable: true, defaultVisible: true, html: window.t("math.parabolaDirectrixAxis", { dir: directrixStr, axis: axisStr }) },
        {
          id: "focalParam",
          plottable: true,
          defaultVisible: true,
          html: `<span class="live-detail-swatch" style="background:${pColor}"></span>` +
            window.t("math.parabolaLatusRectum", { p: pLive, lr: fixNum(Math.abs(2 * par.p)) })
        },
        {
          id: "pointDist",
          plottable: true,
          defaultVisible: true,
          html: window.t("math.parabolaPointOn", { x: fixNum(pt.x), y: fixNum(pt.y), d: fixNum(pt.d) })
        },
        { id: "xIntercepts", plottable: true, defaultVisible: false, html: xIntLine },
        { id: "yIntercepts", plottable: true, defaultVisible: false, html: yIntLine }
      ];
    },
    getLiveValuesHTML(p) {
      return this.getLiveDetailItems(p).map(item => item.html).join("<br>");
    },
    getInteractiveHandles(p) {
      const par = getParabolaParams(p);
      if (isDegenerateP(par.p)) return [];
      const pt = getPointOnParabola(p);
      return [
        { id: "point", x: pt.x, y: pt.y, hitRadius: 16, editableLabel: true }
      ];
    },
    dragInteractiveHandle(handleId, worldX, worldY, p, view, options) {
      const par = getParabolaParams(p);
      if (handleId === "point" && !isDegenerateP(par.p)) {
        if (options && options.snapToGrid && typeof this.snapToInteractiveCurve === "function") {
          const snapped = this.snapToInteractiveCurve(worldX, worldY, p, view, { snapToGrid: true });
          if (snapped && Number.isFinite(snapped.t)) {
            p.branch = snapped.t < -1e-6 ? -1 : (snapped.t > 1e-6 ? 1 : par.branch);
            p.pointD = Number(distanceFromT(par, snapped.t).toFixed(4));
            return { paramsChanged: true };
          }
        }
        const closest = findClosestPointOnParabola(worldX, worldY, par);
        p.branch = closest.branch;
        p.pointD = Number(closest.d.toFixed(3));
        return { paramsChanged: true };
      }
      return { paramsChanged: false };
    },
    getTransformGizmo(p) {
      const par = getParabolaParams(p);
      const cv = (key, fallback) => (window.formatLabCanvasVal
        ? window.formatLabCanvasVal(p, key, 2)
        : fixNum(fallback));
      const hTok = cv("h", par.h);
      const kTok = cv("k", par.k);
      const pTok = cv("p", par.p);
      const stretchCtrl = par.orientation === 1
        ? { id: "stretchP", kind: "stretchY", offsetX: -48, offsetY: 0, readout: ["p = ", pTok] }
        : { id: "stretchP", kind: "stretchX", offsetX: 0, offsetY: 48, readout: ["p = ", pTok] };
      return {
        anchor: { x: par.h, y: par.k },
        controls: [
          { id: "anchor", kind: "anchor", readout: ["V(", hTok, "; ", kTok, ")"] },
          { id: "shiftX", kind: "shiftX", readout: ["h = ", hTok] },
          { id: "shiftY", kind: "shiftY", readout: ["k = ", kTok] },
          stretchCtrl
        ]
      };
    },
    applyTransformGizmo(handleId, info, p) {
      const par = getParabolaParams(p);
      if (handleId === "anchor") {
        p.h = info.snapShiftX((Number(info.startParams.h) || 0) + info.dxWorld, 0.05);
        p.k = info.snapShiftY((Number(info.startParams.k) || 0) + info.dyWorld, 0.05);
        this.onParamChange(p);
        return { paramsChanged: true };
      }
      if (handleId === "shiftX") {
        p.h = info.snapShiftX((Number(info.startParams.h) || 0) + info.dxWorld, 0.05);
        this.onParamChange(p);
        return { paramsChanged: true };
      }
      if (handleId === "shiftY") {
        p.k = info.snapShiftY((Number(info.startParams.k) || 0) + info.dyWorld, 0.05);
        this.onParamChange(p);
        return { paramsChanged: true };
      }
      if (handleId === "stretchP") {
        const startP = Number(info.startParams.p);
        const baseP = Number.isFinite(startP) ? startP : 0.5;
        const delta = par.orientation === 1 ? info.dyWorld : info.dxWorld;
        let nextP = info.snapToGrid
          ? (par.orientation === 1 ? info.snapGridY(baseP + delta) : info.snapGridX(baseP + delta))
          : info.snapCoord(baseP + delta, 0.05);
        if (Math.abs(nextP) < 0.25) {
          nextP = baseP + delta >= 0 ? 0.25 : -0.25;
        }
        p.p = nextP;
        this.onParamChange(p);
        return { paramsChanged: true };
      }
      return { paramsChanged: false };
    },
    resetTransformAnchor(p) {
      p.h = 0;
      p.k = 0;
      this.onParamChange(p);
      return { paramsChanged: true };
    },
    snapToInteractiveCurve(worldX, worldY, p, view, maxPixelDistOrOpts) {
      const opts = maxPixelDistOrOpts && typeof maxPixelDistOrOpts === "object"
        ? maxPixelDistOrOpts
        : { maxPixelDist: maxPixelDistOrOpts };
      const maxPixelDist = opts.maxPixelDist;
      const snapToGrid = Boolean(opts.snapToGrid);
      const par = getParabolaParams(p);
      if (isDegenerateP(par.p)) return null;
      const scale = 32 * (view && Number.isFinite(view.zoom) ? view.zoom : 1);

      const closest = findClosestPointOnParabola(worldX, worldY, par);
      const pixDist = closest.distWorld * scale;
      if (maxPixelDist !== undefined && pixDist > maxPixelDist) return null;

      if (snapToGrid && window.LabCore && window.LabCore.canvas && typeof window.LabCore.canvas.getGridSteps === "function") {
        const { stepX, stepY } = window.LabCore.canvas.getGridSteps(scale, this);
        const searchR = Math.max(stepX, stepY) * 1.5 + (maxPixelDist || 22) / scale;
        const candidates = [];

        const kxStart = Math.floor((worldX - searchR) / stepX);
        const kxEnd = Math.ceil((worldX + searchR) / stepX);
        for (let kx = kxStart; kx <= kxEnd; kx++) {
          const xg = kx * stepX;
          if (par.orientation === 1) {
            const t = xg - par.h;
            candidates.push({ x: xg, y: par.k + (t * t) / (2 * par.p), t });
          } else {
            const rhs = 2 * par.p * (xg - par.h);
            if (rhs >= -1e-7) {
              const dt = Math.sqrt(Math.max(0, rhs));
              candidates.push({ x: xg, y: par.k + dt, t: dt });
              if (dt > 1e-7) candidates.push({ x: xg, y: par.k - dt, t: -dt });
            }
          }
        }

        const kyStart = Math.floor((worldY - searchR) / stepY);
        const kyEnd = Math.ceil((worldY + searchR) / stepY);
        for (let ky = kyStart; ky <= kyEnd; ky++) {
          const yg = ky * stepY;
          if (par.orientation === -1) {
            const t = yg - par.k;
            candidates.push({ x: par.h + (t * t) / (2 * par.p), y: yg, t });
          } else {
            const rhs = 2 * par.p * (yg - par.k);
            if (rhs >= -1e-7) {
              const dt = Math.sqrt(Math.max(0, rhs));
              candidates.push({ x: par.h + dt, y: yg, t: dt });
              if (dt > 1e-7) candidates.push({ x: par.h - dt, y: yg, t: -dt });
            }
          }
        }

        let best = null;
        let bestScore = Infinity;
        candidates.forEach(pt => {
          const distPx = Math.hypot(pt.x - worldX, pt.y - worldY) * scale;
          const onX = Math.abs(pt.x / stepX - Math.round(pt.x / stepX)) < 1e-3;
          const onY = Math.abs(pt.y / stepY - Math.round(pt.y / stepY)) < 1e-3;
          const score = distPx - (onX && onY ? 8 : 0);
          if (score < bestScore) {
            bestScore = score;
            best = pt;
          }
        });
        if (best) {
          return {
            handleId: "point",
            x: best.x,
            y: best.y,
            t: best.t,
            dist: pixDist
          };
        }
      }

      const tRounded = Number(closest.t.toFixed(2));
      const offset = (tRounded * tRounded) / (2 * par.p);
      return {
        handleId: "point",
        x: par.orientation === 1 ? par.h + tRounded : par.h + offset,
        y: par.orientation === 1 ? par.k + offset : par.k + tRounded,
        t: tRounded,
        dist: pixDist
      };
    },
    getEditableHandleCoords(p) {
      const pt = getPointOnParabola(p);
      return { x: pt.x, y: pt.y };
    },
    validateHandleX(xVal, p) {
      const par = getParabolaParams(p);
      if (!Number.isFinite(xVal) || isDegenerateP(par.p)) return { valid: false };
      let t;
      if (par.orientation === 1) {
        t = xVal - par.h;
      } else {
        const rhs = 2 * par.p * (xVal - par.h);
        if (rhs < -1e-4) return { valid: false };
        const tAbs = Math.sqrt(Math.max(0, rhs));
        t = par.branch >= 0 ? tAbs : -tAbs;
      }
      p.branch = t < -1e-6 ? -1 : (t > 1e-6 ? 1 : par.branch);
      p.pointD = Number(distanceFromT(par, t).toFixed(4));
      const pt = getPointOnParabola(p);
      return { valid: true, x: pt.x, y: pt.y, paramsChanged: true };
    },
    validateHandleY(yVal, p) {
      const par = getParabolaParams(p);
      if (!Number.isFinite(yVal) || isDegenerateP(par.p)) return { valid: false };
      let t;
      if (par.orientation === -1) {
        t = yVal - par.k;
      } else {
        const rhs = 2 * par.p * (yVal - par.k);
        if (rhs < -1e-4) return { valid: false };
        const tAbs = Math.sqrt(Math.max(0, rhs));
        t = par.branch >= 0 ? tAbs : -tAbs;
      }
      p.branch = t < -1e-6 ? -1 : (t > 1e-6 ? 1 : par.branch);
      p.pointD = Number(distanceFromT(par, t).toFixed(4));
      const pt = getPointOnParabola(p);
      return { valid: true, x: pt.x, y: pt.y, paramsChanged: true };
    },
    renderBackground(ctx, width, height, view) {
      if (window.renderCoordinateGrid) {
        window.renderCoordinateGrid(ctx, width, height, view, true);
      }
    },
    renderCurve(ctx, width, height, p, options) {
      const view = options && options.view;
      const metrics = window.getCoordinateMetrics
        ? window.getCoordinateMetrics(width, height, view)
        : { scale: 32, cx: width / 2, cy: height / 2 };
      const { scale, cx, cy } = metrics;
      const isActive = !options || options.isActive !== false;
      const hoveredHandleId = options && options.hoveredHandleId;
      const draggingHandleId = options && options.draggingHandleId;
      const tc = window.getLabThemeColors();
      const plotColor = (p && p.plotColor) || this.defaultColor;
      const canvasEngine = window.LabCore && window.LabCore.canvas;
      const vis = canvasEngine && typeof canvasEngine.getAnnotationVisibility === "function"
        ? canvasEngine.getAnnotationVisibility()
        : { showPoint: true, showLabels: true };
      const isDetailVis = (id, def) => {
        if (!isActive) return false;
        if (canvasEngine && typeof canvasEngine.isDetailVisible === "function") {
          return canvasEngine.isDetailVisible(id, def);
        }
        return vis.showLabels && def !== false;
      };

      const par = getParabolaParams(p);
      const pt = getPointOnParabola(p);
      const focus = getFocusCoords(par);
      const vxPx = cx + par.h * scale;
      const vyPx = cy - par.k * scale;

      const worldMinX = (0 - cx) / scale - 2;
      const worldMaxX = (width - cx) / scale + 2;
      const worldMinY = (cy - height) / scale - 2;
      const worldMaxY = cy / scale + 2;

      const showVertex = isDetailVis("vertex", true);
      const showFocus = isDetailVis("focus", true);
      const showDirectrixAxis = isDetailVis("directrixAxis", true);
      const showFocalParam = isDetailVis("focalParam", true);
      const showPointDist = isDetailVis("pointDist", true);
      const showXInts = isDetailVis("xIntercepts", false);
      const showYInts = isDetailVis("yIntercepts", false);

      const pColor = window.pickLabDetailColors
        ? window.pickLabDetailColors(plotColor, 1)[0]
        : (tc.detailPrimary || tc.accentPoint || plotColor);

      // Render directrix & axis of symmetry
      if (!isDegenerateP(par.p) && showDirectrixAxis) {
        ctx.save();
        ctx.strokeStyle = tc.asymptote || plotColor;
        ctx.globalAlpha = 0.65;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        if (par.orientation === 1) {
          const dirPy = cy - (par.k - par.p / 2) * scale;
          if (dirPy >= -10 && dirPy <= height + 10) {
            ctx.moveTo(0, dirPy);
            ctx.lineTo(width, dirPy);
          }
          if (vxPx >= -10 && vxPx <= width + 10) {
            ctx.moveTo(vxPx, 0);
            ctx.lineTo(vxPx, height);
          }
        } else {
          const dirPx = cx + (par.h - par.p / 2) * scale;
          if (dirPx >= -10 && dirPx <= width + 10) {
            ctx.moveTo(dirPx, 0);
            ctx.lineTo(dirPx, height);
          }
          if (vyPx >= -10 && vyPx <= height + 10) {
            ctx.moveTo(0, vyPx);
            ctx.lineTo(width, vyPx);
          }
        }
        ctx.stroke();
        ctx.restore();
      }

      // Draw parabola curve
      ctx.save();
      ctx.strokeStyle = plotColor;
      ctx.globalAlpha = isActive ? 1 : 0.74;
      ctx.lineWidth = isActive ? 3 : 2.1;
      ctx.beginPath();

      const samples = 240;
      const curveAnchors = [];
      if (isDegenerateP(par.p)) {
        if (par.orientation === 1) {
          ctx.moveTo(vxPx, 0);
          ctx.lineTo(vxPx, height);
        } else {
          ctx.moveTo(0, vyPx);
          ctx.lineTo(width, vyPx);
        }
      } else if (par.orientation === 1) {
        const yBound = par.p > 0 ? worldMaxY : worldMinY;
        const maxTFromY = Math.sqrt(Math.max(0, 2 * par.p * (yBound - par.k))) + 1;
        const tMin = Math.max(worldMinX - par.h, -maxTFromY);
        const tMax = Math.min(worldMaxX - par.h, maxTFromY);
        if (tMax > tMin) {
          for (let i = 0; i <= samples; i++) {
            const t = tMin + ((tMax - tMin) * i) / samples;
            const wx = par.h + t;
            const wy = par.k + (t * t) / (2 * par.p);
            const sx = cx + wx * scale;
            const sy = cy - wy * scale;
            if (i === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
            if (i % 6 === 0 && sx >= 28 && sx <= width - 28 && sy >= 36 && sy <= height - 28) {
              curveAnchors.push({ px: sx, py: sy, slope: t / par.p, t });
            }
          }
        }
      } else {
        const xBound = par.p > 0 ? worldMaxX : worldMinX;
        const maxTFromX = Math.sqrt(Math.max(0, 2 * par.p * (xBound - par.h))) + 1;
        const tMin = Math.max(worldMinY - par.k, -maxTFromX);
        const tMax = Math.min(worldMaxY - par.k, maxTFromX);
        if (tMax > tMin) {
          for (let i = 0; i <= samples; i++) {
            const t = tMin + ((tMax - tMin) * i) / samples;
            const wx = par.h + (t * t) / (2 * par.p);
            const wy = par.k + t;
            const sx = cx + wx * scale;
            const sy = cy - wy * scale;
            if (i === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
            if (i % 6 === 0 && sx >= 28 && sx <= width - 28 && sy >= 36 && sy <= height - 28) {
              const dxdy = t / par.p;
              curveAnchors.push({ px: sx, py: sy, slope: Math.abs(dxdy) > 1e-4 ? 1 / dxdy : 99, t });
            }
          }
        }
      }
      ctx.stroke();
      ctx.restore();

      const fPx = cx + focus.x * scale;
      const fPy = cy - focus.y * scale;

      // Colored focal distance p inline along the axis of symmetry crossing V(h; k)
      if (!isDegenerateP(par.p) && showFocalParam) {
        const pTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "p", 2) : fixNum(par.p);
        ctx.save();
        ctx.strokeStyle = pColor;
        ctx.fillStyle = pColor;
        ctx.globalAlpha = 0.95;
        ctx.lineWidth = 2.8;

        if (par.orientation === 1) {
          const dirPy = cy - (par.k - par.p / 2) * scale;
          ctx.beginPath();
          ctx.moveTo(vxPx, dirPy);
          ctx.lineTo(fPx, fPy);
          ctx.moveTo(vxPx - 4.5, dirPy);
          ctx.lineTo(vxPx + 4.5, dirPy);
          ctx.moveTo(fPx - 4.5, fPy);
          ctx.lineTo(fPx + 4.5, fPy);
          ctx.stroke();

          if (Math.abs(fPy - dirPy) >= 14) {
            drawParabolaMarkerLabel(
              ctx,
              width,
              height,
              vxPx,
              (dirPy + fPy) / 2,
              ["p = ", pTok],
              pColor,
              { align: "left", valign: "middle", anchorRadius: 7 }
            );
          }
        } else {
          const dirPx = cx + (par.h - par.p / 2) * scale;
          ctx.beginPath();
          ctx.moveTo(dirPx, vyPx);
          ctx.lineTo(fPx, fPy);
          ctx.moveTo(dirPx, vyPx - 4.5);
          ctx.lineTo(dirPx, vyPx + 4.5);
          ctx.moveTo(fPx, fPy - 4.5);
          ctx.lineTo(fPx, fPy + 4.5);
          ctx.stroke();

          if (Math.abs(fPx - dirPx) >= 14) {
            drawParabolaMarkerLabel(
              ctx,
              width,
              height,
              (dirPx + fPx) / 2,
              vyPx,
              ["p = ", pTok],
              pColor,
              { align: "center", valign: "above", anchorRadius: 7 }
            );
          }
        }
        ctx.restore();
      }

      // Directrix equation badge
      if (!isDegenerateP(par.p) && showDirectrixAxis) {
        if (par.orientation === 1) {
          const dirPy = cy - (par.k - par.p / 2) * scale;
          if (dirPy >= 20 && dirPy <= height - 20) {
            drawParabolaMarkerLabel(
              ctx,
              width,
              height,
              Math.max(70, Math.min(width - 90, vxPx - 95)),
              dirPy,
              ["y = ", fixNum(par.k - par.p / 2)],
              tc.asymptote || plotColor,
              { align: "center", valign: par.p > 0 ? "below" : "above", anchorRadius: 4 }
            );
          }
        } else {
          const dirPx = cx + (par.h - par.p / 2) * scale;
          if (dirPx >= 40 && dirPx <= width - 40) {
            drawParabolaMarkerLabel(
              ctx,
              width,
              height,
              dirPx,
              Math.max(50, Math.min(height - 50, vyPx + 75)),
              ["x = ", fixNum(par.h - par.p / 2)],
              tc.asymptote || plotColor,
              { align: par.p > 0 ? "left" : "right", valign: "middle", anchorRadius: 4 }
            );
          }
        }
      }

      // Equidistant guide |PF| = |PD| = d
      if (!isDegenerateP(par.p) && showPointDist) {
        const ptPx = cx + pt.x * scale;
        const ptPy = cy - pt.y * scale;
        const dPx = par.orientation === 1 ? ptPx : cx + (par.h - par.p / 2) * scale;
        const dPy = par.orientation === 1 ? cy - (par.k - par.p / 2) * scale : ptPy;

        ctx.save();
        ctx.strokeStyle = plotColor;
        ctx.globalAlpha = 0.44;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(fPx, fPy);
        ctx.lineTo(ptPx, ptPy);
        ctx.lineTo(dPx, dPy);
        ctx.stroke();
        ctx.restore();

        if (Math.hypot(ptPx - fPx, ptPy - fPy) >= 48) {
          drawParabolaMarkerLabel(
            ctx,
            width,
            height,
            (fPx + ptPx) / 2,
            (fPy + ptPy) / 2,
            ["d = ", fixNum(pt.d)],
            plotColor,
            { align: "center", valign: "above", anchorRadius: 4 }
          );
        }
      }

      // Focus marker F
      if (!isDegenerateP(par.p) && showFocus) {
        if (fPx >= -20 && fPx <= width + 20 && fPy >= -20 && fPy <= height + 20) {
          ctx.save();
          ctx.fillStyle = tc.pointHalo;
          ctx.beginPath();
          ctx.arc(fPx, fPy, 4.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = plotColor;
          ctx.beginPath();
          ctx.arc(fPx, fPy, 3.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          drawParabolaMarkerLabel(
            ctx,
            width,
            height,
            fPx,
            fPy,
            ["F(", fixNum(focus.x), "; ", fixNum(focus.y), ")"],
            plotColor,
            {
              align: par.orientation === 1 ? "right" : "center",
              valign: par.orientation === 1 ? "middle" : "above",
              anchorRadius: 6
            }
          );
        }
      }

      // Vertex marker V(h; k)
      if (!isActive || showVertex) {
        const vRad = isActive ? 4.8 : 3.8;
        ctx.save();
        ctx.globalAlpha = isActive ? 1 : 0.74;
        ctx.fillStyle = tc.pointHalo;
        ctx.beginPath();
        ctx.arc(vxPx, vyPx, vRad + 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = plotColor;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(vxPx, vyPx, vRad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = plotColor;
        ctx.beginPath();
        ctx.arc(vxPx, vyPx, 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (showVertex) {
          const hTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "h", 2) : fixNum(par.h);
          const kTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "k", 2) : fixNum(par.k);
          drawParabolaMarkerLabel(
            ctx,
            width,
            height,
            vxPx,
            vyPx,
            ["V(", hTok, "; ", kTok, ")"],
            plotColor,
            {
              align: "center",
              valign: par.orientation === 1 ? (par.p >= 0 ? "below" : "above") : "below",
              anchorRadius: vRad + 4
            }
          );
        }
      }

      // Intercept markers (when checked)
      if (canvasEngine && typeof canvasEngine.renderKeyMarker === "function") {
        const { xInts, yInts } = computeParabolaIntercepts(par);
        if (showXInts) {
          xInts.forEach(xi => {
            canvasEngine.renderKeyMarker(ctx, width, height, {
              x: xi,
              y: 0,
              label: `(${fixNum(xi)}; 0)`,
              color: tc.accentPoint || plotColor,
              align: "center",
              valign: "below",
              view
            });
          });
        }
        if (showYInts) {
          yInts.forEach(yi => {
            canvasEngine.renderKeyMarker(ctx, width, height, {
              x: 0,
              y: yi,
              label: `(0; ${fixNum(yi)})`,
              color: tc.accentPoint || plotColor,
              align: "right",
              valign: "middle",
              view
            });
          });
        }
      }

      // Draggable point P(x; y)
      if (!isDegenerateP(par.p) && (!isActive || showPointDist) && window.renderCurvePoint) {
        window.renderCurvePoint(ctx, width, height, {
          x: pt.x,
          y: pt.y,
          color: plotColor,
          isActive,
          isHovered: hoveredHandleId === "point",
          isDragging: draggingHandleId === "point",
          isLabelHovered: Boolean(options && options.isLabelHovered),
          hideLabel: Boolean(options && options.hideLabel),
          tabIndex: options && options.tabIndex,
          view
        });
      }

      // Always-visible color-matched parabola sign (q, r, s...)
      if (options && options.graphName && canvasEngine && typeof canvasEngine.renderGraphNameSign === "function") {
        const tabIdx = Number.isFinite(options.tabIndex) ? options.tabIndex : 0;
        const placedBoxes = typeof canvasEngine.getPlacedLabels === "function"
          ? canvasEngine.getPlacedLabels()
          : [];
        const ptPx = cx + pt.x * scale;
        const ptPy = cy - pt.y * scale;
        let bestSign = null;
        const candidates = curveAnchors.length > 0
          ? curveAnchors
          : [{ px: Math.max(28, Math.min(width - 28, vxPx)), py: Math.max(36, Math.min(height - 30, vyPx)), slope: 0, t: 0 }];

        const prefSide = tabIdx % 2 === 0 ? -1 : 1;
        candidates.forEach(c => {
          let score = Math.abs(c.px - width * (prefSide < 0 ? 0.34 : 0.66)) * 0.35;
          const dP = Math.hypot(c.px - ptPx, c.py - ptPy);
          if (dP < 58) score += (58 - dP) * 28;
          const dV = Math.hypot(c.px - vxPx, c.py - vyPx);
          if (dV < 46) score += (46 - dV) * 20;
          for (let j = 0; j < placedBoxes.length; j++) {
            const b = placedBoxes[j];
            const dBox = Math.hypot(c.px - (b.x + b.w / 2), c.py - (b.y + b.h / 2));
            if (dBox < 56) score += (56 - dBox) * 20;
          }
          if (!bestSign || score < bestSign.score) {
            bestSign = { ...c, score };
          }
        });

        if (bestSign) {
          canvasEngine.renderGraphNameSign(ctx, width, height, {
            px: bestSign.px,
            py: bestSign.py,
            text: options.graphName.canvasText,
            color: plotColor,
            isActive,
            align: par.orientation === 1 ? (bestSign.t < 0 ? "left" : "right") : (par.p >= 0 ? "right" : "left"),
            valign: par.orientation === 1 ? (par.p >= 0 ? "above" : "below") : (bestSign.t < 0 ? "below" : "above"),
            anchorRadius: 6,
            drawLeader: true
          });
        }
      }

      return window.t("math.parabolaOverlay", {
        h: fixNum(par.h),
        k: fixNum(par.k),
        p: fixNum(par.p),
        x: fixNum(pt.x),
        y: fixNum(pt.y)
      });
    },
    render(ctx, width, height, p, _simState, view) {
      this.renderBackground(ctx, width, height, view);
      return this.renderCurve(ctx, width, height, p, {
        isActive: true,
        multi: false,
        view
      });
    }
  });
})();
