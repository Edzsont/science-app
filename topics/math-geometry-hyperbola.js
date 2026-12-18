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

  function getHyperbolaParams(p) {
    const orientation = Number(p && p.orientation) === -1 ? -1 : 1;
    const h = Number.isFinite(Number(p && p.h)) ? Number(p.h) : 0;
    const k = Number.isFinite(Number(p && p.k)) ? Number(p.k) : 0;
    const a = Number.isFinite(Number(p && p.a)) ? Math.max(0.1, Number(p.a)) : 3;
    const b = Number.isFinite(Number(p && p.b)) ? Math.max(0.1, Number(p.b)) : 2;
    const branch = Number(p && p.branch) === -1 ? -1 : 1;
    const pointS = Number.isFinite(Number(p && p.pointS)) ? Number(p.pointS) : 0.8;
    return { orientation, h, k, a, b, branch, pointS };
  }

  function evalHyperbolaPoint(hyp, branch, s) {
    let x;
    let y;
    if (hyp.orientation === 1) {
      x = hyp.h + branch * hyp.a * Math.cosh(s);
      y = hyp.k + hyp.b * Math.sinh(s);
    } else {
      x = hyp.h + hyp.a * Math.sinh(s);
      y = hyp.k + branch * hyp.b * Math.cosh(s);
    }
    if (Math.abs(x) < 1e-9) x = 0;
    if (Math.abs(y) < 1e-9) y = 0;
    return { x, y, branch, s };
  }

  function getPointOnHyperbola(p) {
    const hyp = getHyperbolaParams(p);
    return evalHyperbolaPoint(hyp, hyp.branch, hyp.pointS);
  }

  function findClosestPointOnHyperbola(wx, wy, hyp) {
    const dx = Math.abs(wx - hyp.h) / hyp.a;
    const dy = Math.abs(wy - hyp.k) / hyp.b;
    const estS = Math.min(4.5, Math.max(1.8, Math.asinh(Math.max(dx, dy)) + 0.8));
    let best = null;
    let bestDistSq = Infinity;

    const branches = [-1, 1];
    for (let bi = 0; bi < branches.length; bi++) {
      const br = branches[bi];
      const samples = 44;
      let localS = 0;
      let localBestSq = Infinity;
      for (let i = 0; i <= samples; i++) {
        const s = -estS + (2 * estS * i) / samples;
        const pt = evalHyperbolaPoint(hyp, br, s);
        const dSq = (pt.x - wx) * (pt.x - wx) + (pt.y - wy) * (pt.y - wy);
        if (dSq < localBestSq) {
          localBestSq = dSq;
          localS = s;
        }
      }
      let step = (2 * estS) / samples;
      for (let iter = 0; iter < 9; iter++) {
        const cands = [localS - step, localS, localS + step];
        for (let j = 0; j < cands.length; j++) {
          const pt = evalHyperbolaPoint(hyp, br, cands[j]);
          const dSq = (pt.x - wx) * (pt.x - wx) + (pt.y - wy) * (pt.y - wy);
          if (dSq < localBestSq) {
            localBestSq = dSq;
            localS = cands[j];
          }
        }
        step *= 0.5;
      }
      if (localBestSq < bestDistSq) {
        bestDistSq = localBestSq;
        const pt = evalHyperbolaPoint(hyp, br, localS);
        best = {
          x: pt.x,
          y: pt.y,
          branch: br,
          s: localS,
          distWorld: Math.sqrt(localBestSq)
        };
      }
    }
    return best;
  }

  function formatSquareShiftTerm(varName, shift, p, key) {
    const s = fmtClean(shift);
    if (s === 0) return `${varName}^2`;
    const absLatex = window.formatLabLatexVal
      ? window.formatLabLatexVal(p, key, { abs: true })
      : String(fmtClean(Math.abs(s)));
    return s > 0
      ? `(${varName} - ${absLatex})^2`
      : `(${varName} + ${absLatex})^2`;
  }

  function formatSquaredTermDiv(varName, shift, p, shiftKey, denomKey, denomVal) {
    const numTerm = formatSquareShiftTerm(varName, shift, p, shiftKey);
    const desc = window.getLabParamFraction ? window.getLabParamFraction(p, denomKey) : null;
    if (!desc && fmtClean(denomVal) === 1) {
      return numTerm;
    }
    const base = window.formatLabLatexVal ? window.formatLabLatexVal(p, denomKey) : String(fmtClean(denomVal));
    const needsParens = Boolean(desc && (desc.isFraction || desc.kind === "pi")) || denomVal < 0;
    const sqLatex = needsParens ? String.raw`\left(${base}\right)^2` : `${base}^2`;
    return String.raw`\frac{${numTerm}}{${sqLatex}}`;
  }

  function drawHyperbolaMarkerLabel(ctx, width, height, px, py, tokens, color, opts) {
    const canvasEngine = window.LabCore && window.LabCore.canvas;
    if (!canvasEngine || typeof canvasEngine.drawTokenBadge !== "function") return;
    canvasEngine.drawTokenBadge(ctx, width, height, px, py, tokens, color, {
      align: (opts && opts.align) || "right",
      valign: (opts && opts.valign) || "below",
      anchorRadius: (opts && opts.anchorRadius) || 7
    });
  }

  function computeHyperbolaFoci(hyp) {
    const c = Math.hypot(hyp.a, hyp.b);
    if (hyp.orientation === 1) {
      return { f1x: hyp.h - c, f1y: hyp.k, f2x: hyp.h + c, f2y: hyp.k, c };
    }
    return { f1x: hyp.h, f1y: hyp.k - c, f2x: hyp.h, f2y: hyp.k + c, c };
  }

  function computeHyperbolaIntercepts(hyp) {
    const xInts = [];
    const yInts = [];
    if (hyp.orientation === 1) {
      const dx = hyp.a * Math.sqrt(1 + (hyp.k * hyp.k) / (hyp.b * hyp.b));
      xInts.push(hyp.h - dx, hyp.h + dx);
      const ratioSq = (hyp.h * hyp.h) / (hyp.a * hyp.a) - 1;
      if (ratioSq > 1e-6) {
        const dy = hyp.b * Math.sqrt(ratioSq);
        yInts.push(hyp.k - dy, hyp.k + dy);
      } else if (Math.abs(ratioSq) <= 1e-6) {
        yInts.push(hyp.k);
      }
    } else {
      const ratioSq = (hyp.k * hyp.k) / (hyp.b * hyp.b) - 1;
      if (ratioSq > 1e-6) {
        const dx = hyp.a * Math.sqrt(ratioSq);
        xInts.push(hyp.h - dx, hyp.h + dx);
      } else if (Math.abs(ratioSq) <= 1e-6) {
        xInts.push(hyp.h);
      }
      const dy = hyp.b * Math.sqrt(1 + (hyp.h * hyp.h) / (hyp.a * hyp.a));
      yInts.push(hyp.k - dy, hyp.k + dy);
    }
    return { xInts, yInts };
  }

  function syncHyperbolaState(p) {
    if (!p) return;
    const hyp = getHyperbolaParams(p);
    const hasInit = p._lastOrient !== undefined;

    if (!hasInit) {
      const f = computeHyperbolaFoci(hyp);
      p.f1x = fmtClean(f.f1x);
      p.f1y = fmtClean(f.f1y);
      p.f2x = fmtClean(f.f2x);
      p.f2y = fmtClean(f.f2y);
    } else {
      const orientChanged = hyp.orientation !== p._lastOrient;
      const hChanged = Math.abs(hyp.h - p._lastH) > 1e-9;
      const kChanged = Math.abs(hyp.k - p._lastK) > 1e-9;
      const aChanged = Math.abs(hyp.a - p._lastA) > 1e-9;
      const bChanged = Math.abs(hyp.b - p._lastB) > 1e-9;

      const f1xVal = Number.isFinite(Number(p.f1x)) ? Number(p.f1x) : p._lastF1x;
      const f1yVal = Number.isFinite(Number(p.f1y)) ? Number(p.f1y) : p._lastF1y;
      const f2xVal = Number.isFinite(Number(p.f2x)) ? Number(p.f2x) : p._lastF2x;
      const f2yVal = Number.isFinite(Number(p.f2y)) ? Number(p.f2y) : p._lastF2y;

      const f1xChanged = Math.abs(f1xVal - p._lastF1x) > 1e-9;
      const f1yChanged = Math.abs(f1yVal - p._lastF1y) > 1e-9;
      const f2xChanged = Math.abs(f2xVal - p._lastF2x) > 1e-9;
      const f2yChanged = Math.abs(f2yVal - p._lastF2y) > 1e-9;

      if (!orientChanged && !hChanged && !kChanged && !aChanged && !bChanged && (f1xChanged || f1yChanged || f2xChanged || f2yChanged)) {
        if (hyp.orientation === 1) {
          if (f1yChanged) p.k = fmtClean(f1yVal);
          else if (f2yChanged) p.k = fmtClean(f2yVal);
          if (f1xChanged || f2xChanged) {
            const editedX = f1xChanged ? f1xVal : f2xVal;
            const cTarget = Math.abs(editedX - hyp.h);
            if (cTarget > hyp.b + 0.01) {
              p.a = fmtClean(Math.max(0.1, Math.sqrt(cTarget * cTarget - hyp.b * hyp.b)));
            } else if (cTarget > 0.14) {
              p.a = 0.1;
              p.b = fmtClean(Math.max(0.1, Math.sqrt(Math.max(0.01, cTarget * cTarget - 0.01))));
            } else {
              p.a = 0.1;
            }
          }
        } else {
          if (f1xChanged) p.h = fmtClean(f1xVal);
          else if (f2xChanged) p.h = fmtClean(f2xVal);
          if (f1yChanged || f2yChanged) {
            const editedY = f1yChanged ? f1yVal : f2yVal;
            const cTarget = Math.abs(editedY - hyp.k);
            if (cTarget > hyp.b + 0.01) {
              p.a = fmtClean(Math.max(0.1, Math.sqrt(cTarget * cTarget - hyp.b * hyp.b)));
            } else if (cTarget > 0.14) {
              p.a = 0.1;
              p.b = fmtClean(Math.max(0.1, Math.sqrt(Math.max(0.01, cTarget * cTarget - 0.01))));
            } else {
              p.a = 0.1;
            }
          }
        }
      }

      const updatedHyp = getHyperbolaParams(p);
      const f = computeHyperbolaFoci(updatedHyp);
      p.f1x = fmtClean(f.f1x);
      p.f1y = fmtClean(f.f1y);
      p.f2x = fmtClean(f.f2x);
      p.f2y = fmtClean(f.f2y);
    }

    const finalHyp = getHyperbolaParams(p);
    p._lastOrient = finalHyp.orientation;
    p._lastH = finalHyp.h;
    p._lastK = finalHyp.k;
    p._lastA = finalHyp.a;
    p._lastB = finalHyp.b;
    p._lastF1x = Number(p.f1x);
    p._lastF1y = Number(p.f1y);
    p._lastF2x = Number(p.f2x);
    p._lastF2y = Number(p.f2y);
  }

  window.registerTopic({
    id: "hyperbola-explorer",
    categoryKey: "algebra",
    category: "Mathematics • Algebra",
    title: "Hyperbola (Coordinate Geometry)",
    get defaultColor() {
      return window.getLabThemeColors().presetPlots[4];
    },
    genericFormula: String.raw`\frac{(x - h)^2}{a^2} - \frac{(y - k)^2}{b^2} = 1`,
    description: "Drag center C(h; k), semi-axis handles a and b, or point P(x; y) on the hyperbola to explore both orientations, vertices, foci, eccentricity, and asymptotes.",
    animated: false,
    sliders: [
      {
        id: "orientation",
        type: "toggle",
        label: "transverse axis",
        default: 1,
        options: [
          { label: "y²−x²", value: -1 },
          { label: "x²−y²", value: 1 }
        ]
      },
      { id: "h", label: "h - center x", min: -12, max: 12, step: 0.25, default: 0, unit: "" },
      { id: "k", label: "k - center y", min: -12, max: 12, step: 0.25, default: 0, unit: "" },
      { id: "a", label: "a - x semi-axis", min: 0.5, max: 12, step: 0.25, default: 3, strictMin: 0.1, unit: "" },
      { id: "b", label: "b - y semi-axis", min: 0.5, max: 12, step: 0.25, default: 2, strictMin: 0.1, unit: "" },
      { id: "f1x", label: "F₁ₓ - focus 1 x", min: -18, max: 18, step: 0.1, default: -3.6056, unit: "" },
      { id: "f1y", label: "F₁ᵧ - focus 1 y", min: -18, max: 18, step: 0.1, default: 0, unit: "" },
      { id: "f2x", label: "F₂ₓ - focus 2 x", min: -18, max: 18, step: 0.1, default: 3.6056, unit: "" },
      { id: "f2y", label: "F₂ᵧ - focus 2 y", min: -18, max: 18, step: 0.1, default: 0, unit: "" },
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
      { id: "pointS", label: "s - branch parameter", min: -2.5, max: 2.5, step: 0.05, default: 0.8, unit: "" }
    ],
    onParamChange(p) {
      syncHyperbolaState(p);
    },
    getDefaultView(width, height, pOrList) {
      const list = Array.isArray(pOrList) && pOrList.length > 0 ? pOrList : [pOrList || {}];
      let minX = -6;
      let maxX = 6;
      let minY = -5;
      let maxY = 5;
      list.forEach((item, idx) => {
        const hyp = getHyperbolaParams(item);
        const spanX = Math.max(5, hyp.a * 2.6);
        const spanY = Math.max(5, hyp.b * 2.6);
        const x1 = hyp.h - spanX;
        const x2 = hyp.h + spanX;
        const y1 = hyp.k - spanY;
        const y2 = hyp.k + spanY;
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
      const hyp = getHyperbolaParams(p);
      const prefix = context && context.graphName && context.graphName.latexPrefix
        ? context.graphName.latexPrefix
        : "";
      if (hyp.orientation === -1) {
        return String.raw`${prefix}\frac{(y - k)^2}{b^2} - \frac{(x - h)^2}{a^2} = 1`;
      }
      return String.raw`${prefix}\frac{(x - h)^2}{a^2} - \frac{(y - k)^2}{b^2} = 1`;
    },
    getFormulaLatex(p, context) {
      const hyp = getHyperbolaParams(p);
      const xFrac = formatSquaredTermDiv("x", hyp.h, p, "h", "a", hyp.a);
      const yFrac = formatSquaredTermDiv("y", hyp.k, p, "k", "b", hyp.b);
      const prefix = context && context.graphName && context.graphName.latexPrefix
        ? context.graphName.latexPrefix
        : "";
      if (hyp.orientation === -1) {
        return String.raw`${prefix}${yFrac} - ${xFrac} = 1`;
      }
      return String.raw`${prefix}${xFrac} - ${yFrac} = 1`;
    },
    getLiveDetailItems(p) {
      const hyp = getHyperbolaParams(p);
      const pt = getPointOnHyperbola(p);
      const lv = (key, digits, fallback) => (window.formatLabLiveVal
        ? window.formatLabLiveVal(p, key, digits)
        : fixNum(fallback, digits));
      const hLive = lv("h", 2, hyp.h);
      const kLive = lv("k", 2, hyp.k);
      const aLive = lv("a", 2, hyp.a);
      const bLive = lv("b", 2, hyp.b);

      const tc = window.getLabThemeColors ? window.getLabThemeColors() : {};
      const plotColor = (p && p.plotColor) || this.defaultColor || tc.defaultPlot;
      const distColors = window.pickLabDetailColors
        ? window.pickLabDetailColors(plotColor, 3)
        : [tc.detailPrimary || tc.accentPoint || plotColor, tc.detailSecondary || tc.accent || plotColor, tc.detailTertiary || tc.asymptote || plotColor];
      const colorA = distColors[0];
      const colorB = distColors[1];
      const colorC = distColors[2];

      const fInfo = computeHyperbolaFoci(hyp);
      const cFocal = fInfo.c;
      const transHalf = hyp.orientation === 1 ? hyp.a : hyp.b;
      const conjHalf = hyp.orientation === 1 ? hyp.b : hyp.a;
      const ecc = cFocal / transHalf;

      const orientKey = hyp.orientation === 1
        ? "math.hyperbolaOrientHoriz"
        : "math.hyperbolaOrientVert";

      const verticesLine = hyp.orientation === 1
        ? window.t("math.hyperbolaVertices", {
            x1: fixNum(hyp.h - hyp.a), y1: kLive,
            x2: fixNum(hyp.h + hyp.a), y2: kLive
          })
        : window.t("math.hyperbolaVertices", {
            x1: hLive, y1: fixNum(hyp.k - hyp.b),
            x2: hLive, y2: fixNum(hyp.k + hyp.b)
          });

      const fociLine = window.t("math.hyperbolaFoci", {
        x1: fixNum(fInfo.f1x), y1: fixNum(fInfo.f1y),
        x2: fixNum(fInfo.f2x), y2: fixNum(fInfo.f2y)
      });

      const slopeVal = fixNum(hyp.b / hyp.a);
      const xShiftStr = fmtClean(hyp.h) === 0
        ? "x"
        : (hyp.h > 0 ? `(x - ${fixNum(hyp.h)})` : `(x + ${fixNum(Math.abs(hyp.h))})`);
      const kShiftPrefix = fmtClean(hyp.k) === 0 ? "" : `${kLive} `;
      const asymptotesExpr = fmtClean(hyp.k) === 0
        ? `y = ±${slopeVal}${xShiftStr}`
        : `y = ${kShiftPrefix}± ${slopeVal}${xShiftStr}`;

      const { xInts, yInts } = computeHyperbolaIntercepts(hyp);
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
        { id: "orientation", plottable: false, html: window.t(orientKey) },
        { id: "center", plottable: true, defaultVisible: true, html: window.t("math.hyperbolaCenter", { h: hLive, k: kLive }) },
        {
          id: "semiAxes",
          plottable: true,
          defaultVisible: true,
          html: `<span class="live-detail-swatch" style="background:${colorA}"></span>` +
            `<span class="live-detail-swatch" style="background:${colorB}"></span>` +
            window.t("math.hyperbolaAxes", {
              a: aLive,
              b: bLive,
              trans: fixNum(2 * transHalf),
              conj: fixNum(2 * conjHalf)
            })
        },
        {
          id: "focalSegment",
          plottable: true,
          defaultVisible: true,
          html: `<span class="live-detail-swatch" style="background:${colorC}"></span>` +
            window.t("math.hyperbolaFocalEcc", { c: fixNum(cFocal), ecc: fixNum(ecc, 3) })
        },
        { id: "vertices", plottable: true, defaultVisible: true, html: verticesLine },
        { id: "foci", plottable: true, defaultVisible: true, html: fociLine },
        { id: "asymptotes", plottable: true, defaultVisible: true, html: window.t("math.hyperbolaAsymptotes", { expr: asymptotesExpr }) },
        { id: "pointP", plottable: true, defaultVisible: true, html: window.t("math.hyperbolaPointOn", { x: fixNum(pt.x), y: fixNum(pt.y), s: fixNum(pt.s, 2) }) },
        { id: "xIntercepts", plottable: true, defaultVisible: false, html: xIntLine },
        { id: "yIntercepts", plottable: true, defaultVisible: false, html: yIntLine }
      ];
    },
    getLiveValuesHTML(p) {
      return this.getLiveDetailItems(p).map(item => item.html).join("<br>");
    },
    getInteractiveHandles(p) {
      const pt = getPointOnHyperbola(p);
      return [
        { id: "point", x: pt.x, y: pt.y, hitRadius: 16, editableLabel: true }
      ];
    },
    dragInteractiveHandle(handleId, worldX, worldY, p, view, options) {
      const hyp = getHyperbolaParams(p);
      if (handleId === "point") {
        if (options && options.snapToGrid && typeof this.snapToInteractiveCurve === "function") {
          const snapped = this.snapToInteractiveCurve(worldX, worldY, p, view, { snapToGrid: true });
          if (snapped && Number.isFinite(snapped.s)) {
            p.branch = snapped.branch;
            p.pointS = Number(snapped.s.toFixed(4));
            return { paramsChanged: true };
          }
        }
        const closest = findClosestPointOnHyperbola(worldX, worldY, hyp);
        if (closest) {
          p.branch = closest.branch;
          p.pointS = Number(closest.s.toFixed(3));
          return { paramsChanged: true };
        }
      }
      return { paramsChanged: false };
    },
    getTransformGizmo(p) {
      const hyp = getHyperbolaParams(p);
      const cv = (key, fallback) => (window.formatLabCanvasVal
        ? window.formatLabCanvasVal(p, key, 2)
        : fixNum(fallback));
      const hTok = cv("h", hyp.h);
      const kTok = cv("k", hyp.k);
      const aTok = cv("a", hyp.a);
      const bTok = cv("b", hyp.b);
      return {
        anchor: { x: hyp.h, y: hyp.k },
        controls: [
          { id: "anchor", kind: "anchor", readout: ["C(", hTok, "; ", kTok, ")"] },
          { id: "shiftX", kind: "shiftX", readout: ["h = ", hTok] },
          { id: "shiftY", kind: "shiftY", readout: ["k = ", kTok] },
          { id: "stretchA", kind: "stretchX", offsetX: 0, offsetY: 46, readout: ["a = ", aTok] },
          { id: "stretchB", kind: "stretchY", offsetX: -46, offsetY: 0, readout: ["b = ", bTok] }
        ]
      };
    },
    applyTransformGizmo(handleId, info, p) {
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
      if (handleId === "stretchA") {
        const startA = Math.max(0.1, Number(info.startParams.a) || 3);
        p.a = Math.max(0.1, info.snapShiftX(startA + info.dxWorld, 0.05));
        this.onParamChange(p);
        return { paramsChanged: true };
      }
      if (handleId === "stretchB") {
        const startB = Math.max(0.1, Number(info.startParams.b) || 2);
        p.b = Math.max(0.1, info.snapShiftY(startB + info.dyWorld, 0.05));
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
      const hyp = getHyperbolaParams(p);
      const scale = 32 * (view && Number.isFinite(view.zoom) ? view.zoom : 1);

      const closest = findClosestPointOnHyperbola(worldX, worldY, hyp);
      if (!closest) return null;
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
          const u = (xg - hyp.h) / hyp.a;
          if (hyp.orientation === 1) {
            if (Math.abs(u) >= 1 - 1e-7) {
              const br = u >= 0 ? 1 : -1;
              const coshVal = Math.max(1, Math.abs(u));
              const sAbs = Math.acosh(coshVal);
              const dy = hyp.b * Math.sqrt(Math.max(0, coshVal * coshVal - 1));
              candidates.push({ x: xg, y: hyp.k + dy, branch: br, s: sAbs });
              if (dy > 1e-7) candidates.push({ x: xg, y: hyp.k - dy, branch: br, s: -sAbs });
            }
          } else {
            const dy = hyp.b * Math.sqrt(1 + u * u);
            const s = Math.asinh(u);
            candidates.push({ x: xg, y: hyp.k + dy, branch: 1, s });
            candidates.push({ x: xg, y: hyp.k - dy, branch: -1, s });
          }
        }

        const kyStart = Math.floor((worldY - searchR) / stepY);
        const kyEnd = Math.ceil((worldY + searchR) / stepY);
        for (let ky = kyStart; ky <= kyEnd; ky++) {
          const yg = ky * stepY;
          const v = (yg - hyp.k) / hyp.b;
          if (hyp.orientation === 1) {
            const dx = hyp.a * Math.sqrt(1 + v * v);
            const s = Math.asinh(v);
            candidates.push({ x: hyp.h + dx, y: yg, branch: 1, s });
            candidates.push({ x: hyp.h - dx, y: yg, branch: -1, s });
          } else {
            if (Math.abs(v) >= 1 - 1e-7) {
              const br = v >= 0 ? 1 : -1;
              const coshVal = Math.max(1, Math.abs(v));
              const sAbs = Math.acosh(coshVal);
              const dx = hyp.a * Math.sqrt(Math.max(0, coshVal * coshVal - 1));
              candidates.push({ x: hyp.h + dx, y: yg, branch: br, s: sAbs });
              if (dx > 1e-7) candidates.push({ x: hyp.h - dx, y: yg, branch: br, s: -sAbs });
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
            branch: best.branch,
            s: best.s,
            dist: pixDist
          };
        }
      }

      const sRounded = Number(closest.s.toFixed(2));
      const pt = evalHyperbolaPoint(hyp, closest.branch, sRounded);
      return {
        handleId: "point",
        x: pt.x,
        y: pt.y,
        branch: closest.branch,
        s: sRounded,
        dist: pixDist
      };
    },
    getEditableHandleCoords(p) {
      const pt = getPointOnHyperbola(p);
      return { x: pt.x, y: pt.y };
    },
    validateHandleX(xVal, p) {
      const hyp = getHyperbolaParams(p);
      if (!Number.isFinite(xVal)) return { valid: false };
      if (hyp.orientation === 1) {
        if (Math.abs(xVal - hyp.h) < hyp.a - 1e-4) return { valid: false };
        const br = xVal >= hyp.h ? 1 : -1;
        const coshVal = Math.max(1, Math.abs(xVal - hyp.h) / hyp.a);
        const sAbs = Math.acosh(coshVal);
        p.branch = br;
        p.pointS = hyp.pointS < 0 ? -sAbs : sAbs;
      } else {
        p.pointS = Math.asinh((xVal - hyp.h) / hyp.a);
      }
      const pt = getPointOnHyperbola(p);
      return { valid: true, x: pt.x, y: pt.y, paramsChanged: true };
    },
    validateHandleY(yVal, p) {
      const hyp = getHyperbolaParams(p);
      if (!Number.isFinite(yVal)) return { valid: false };
      if (hyp.orientation === 1) {
        p.pointS = Math.asinh((yVal - hyp.k) / hyp.b);
      } else {
        if (Math.abs(yVal - hyp.k) < hyp.b - 1e-4) return { valid: false };
        const br = yVal >= hyp.k ? 1 : -1;
        const coshVal = Math.max(1, Math.abs(yVal - hyp.k) / hyp.b);
        const sAbs = Math.acosh(coshVal);
        p.branch = br;
        p.pointS = hyp.pointS < 0 ? -sAbs : sAbs;
      }
      const pt = getPointOnHyperbola(p);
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

      const hyp = getHyperbolaParams(p);
      const pt = getPointOnHyperbola(p);
      const centerPx = cx + hyp.h * scale;
      const centerPy = cy - hyp.k * scale;

      const distColors = window.pickLabDetailColors
        ? window.pickLabDetailColors(plotColor, 3)
        : [tc.detailPrimary || tc.accentPoint || plotColor, tc.detailSecondary || tc.accent || plotColor, tc.detailTertiary || tc.asymptote || plotColor];
      const colorA = distColors[0];
      const colorB = distColors[1];
      const colorC = distColors[2];

      const worldMinX = (0 - cx) / scale - 2;
      const worldMaxX = (width - cx) / scale + 2;
      const worldMinY = (cy - height) / scale - 2;
      const worldMaxY = cy / scale + 2;

      const showCenter = isDetailVis("center", true);
      const showSemiAxes = isDetailVis("semiAxes", true);
      const showFocalSegment = isDetailVis("focalSegment", true);
      const showVertices = isDetailVis("vertices", true);
      const showFoci = isDetailVis("foci", true);
      const showAsymptotes = isDetailVis("asymptotes", true);
      const showPointP = isDetailVis("pointP", true);
      const showXInts = isDetailVis("xIntercepts", false);
      const showYInts = isDetailVis("yIntercepts", false);

      // Render tilted asymptotes
      if (isActive && showAsymptotes) {
        const slope = hyp.b / hyp.a;
        ctx.save();
        ctx.strokeStyle = tc.asymptote || plotColor;
        ctx.globalAlpha = 0.65;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        const yLeftPos = hyp.k + slope * (worldMinX - hyp.h);
        const yRightPos = hyp.k + slope * (worldMaxX - hyp.h);
        ctx.moveTo(cx + worldMinX * scale, cy - yLeftPos * scale);
        ctx.lineTo(cx + worldMaxX * scale, cy - yRightPos * scale);

        const yLeftNeg = hyp.k - slope * (worldMinX - hyp.h);
        const yRightNeg = hyp.k - slope * (worldMaxX - hyp.h);
        ctx.moveTo(cx + worldMinX * scale, cy - yLeftNeg * scale);
        ctx.lineTo(cx + worldMaxX * scale, cy - yRightNeg * scale);
        ctx.stroke();
        ctx.restore();
      }

      // Colored semi-axes a, b and bounding box
      if (showSemiAxes) {
        const aPx = hyp.a * scale;
        const bPx = hyp.b * scale;
        const boxLeft = cx + (hyp.h - hyp.a) * scale;
        const boxTop = cy - (hyp.k + hyp.b) * scale;
        const boxW = 2 * aPx;
        const boxH = 2 * bPx;

        ctx.save();
        ctx.strokeStyle = tc.asymptote || plotColor;
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(boxLeft, boxTop, boxW, boxH);
        ctx.setLineDash([]);

        // Solid colored semi-axis a (horizontal C -> (h+a, k))
        ctx.strokeStyle = colorA;
        ctx.globalAlpha = 0.92;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(centerPx, centerPy);
        ctx.lineTo(centerPx + aPx, centerPy);
        ctx.moveTo(centerPx + aPx, centerPy - 4.5);
        ctx.lineTo(centerPx + aPx, centerPy + 4.5);
        ctx.stroke();

        // Solid colored semi-axis b (vertical C -> (h, k+b))
        ctx.strokeStyle = colorB;
        ctx.beginPath();
        ctx.moveTo(centerPx, centerPy);
        ctx.lineTo(centerPx, centerPy - bPx);
        ctx.moveTo(centerPx - 4.5, centerPy - bPx);
        ctx.lineTo(centerPx + 4.5, centerPy - bPx);
        ctx.stroke();
        ctx.restore();

        if (aPx >= 34) {
          const aTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "a", 2) : fixNum(hyp.a);
          drawHyperbolaMarkerLabel(ctx, width, height, centerPx + aPx * 0.54, centerPy, ["a = ", aTok], colorA, {
            align: "center",
            valign: "above",
            anchorRadius: 4
          });
        }
        if (bPx >= 34) {
          const bTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "b", 2) : fixNum(hyp.b);
          drawHyperbolaMarkerLabel(ctx, width, height, centerPx, centerPy - bPx * 0.54, ["b = ", bTok], colorB, {
            align: "left",
            valign: "middle",
            anchorRadius: 5
          });
        }
      }

      // Compute parameter limit covering visible viewport
      const maxRatioX = Math.max(Math.abs(worldMinX - hyp.h), Math.abs(worldMaxX - hyp.h)) / hyp.a;
      const maxRatioY = Math.max(Math.abs(worldMinY - hyp.k), Math.abs(worldMaxY - hyp.k)) / hyp.b;
      const sLim = Math.min(7.5, Math.max(2.6, Math.asinh(Math.max(maxRatioX, maxRatioY)) + 0.4));

      // Draw both branches
      const branches = [-1, 1];
      const samples = 180;
      const signCandidates = [];

      ctx.save();
      ctx.strokeStyle = plotColor;
      ctx.globalAlpha = isActive ? 1 : 0.74;
      ctx.lineWidth = isActive ? 3 : 2.1;
      branches.forEach(br => {
        ctx.beginPath();
        for (let i = 0; i <= samples; i++) {
          const s = -sLim + (2 * sLim * i) / samples;
          const bPt = evalHyperbolaPoint(hyp, br, s);
          const sx = cx + bPt.x * scale;
          const sy = cy - bPt.y * scale;
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
          if (i % 6 === 0 && sx >= 28 && sx <= width - 28 && sy >= 36 && sy <= height - 28) {
            signCandidates.push({ px: sx, py: sy, branch: br, s });
          }
        }
        ctx.stroke();
      });
      ctx.restore();

      const fInfo = computeHyperbolaFoci(hyp);
      const cFocal = fInfo.c;

      // Colored focal distance c inline on opposite side of C(h; k) from a (horizontal) or b (vertical)
      if (showFocalSegment) {
        ctx.save();
        ctx.strokeStyle = colorC;
        ctx.globalAlpha = 0.94;
        ctx.lineWidth = 2.6;

        if (hyp.orientation === 1) {
          const f1Px = cx + fInfo.f1x * scale;
          ctx.beginPath();
          ctx.moveTo(centerPx, centerPy);
          ctx.lineTo(f1Px, centerPy);
          ctx.moveTo(centerPx, centerPy - 4.5);
          ctx.lineTo(centerPx, centerPy + 4.5);
          ctx.moveTo(f1Px, centerPy - 4.5);
          ctx.lineTo(f1Px, centerPy + 4.5);
          ctx.stroke();

          if (cFocal * scale >= 28) {
            drawHyperbolaMarkerLabel(ctx, width, height, (centerPx + f1Px) / 2, centerPy, ["c = ", fixNum(cFocal)], colorC, {
              align: "center",
              valign: "below",
              anchorRadius: 5
            });
          }
        } else {
          const f1Py = cy - fInfo.f1y * scale;
          ctx.beginPath();
          ctx.moveTo(centerPx, centerPy);
          ctx.lineTo(centerPx, f1Py);
          ctx.moveTo(centerPx - 4.5, centerPy);
          ctx.lineTo(centerPx + 4.5, centerPy);
          ctx.moveTo(centerPx - 4.5, f1Py);
          ctx.lineTo(centerPx + 4.5, f1Py);
          ctx.stroke();

          if (cFocal * scale >= 28) {
            drawHyperbolaMarkerLabel(ctx, width, height, centerPx, (centerPy + f1Py) / 2, ["c = ", fixNum(cFocal)], colorC, {
              align: "right",
              valign: "middle",
              anchorRadius: 5
            });
          }
        }
        ctx.restore();
      }

      // Vertices V1, V2
      if (showVertices) {
        const vertices = hyp.orientation === 1
          ? [
              { x: hyp.h - hyp.a, y: hyp.k, lbl: "V₁", align: "left", valign: "above" },
              { x: hyp.h + hyp.a, y: hyp.k, lbl: "V₂", align: "right", valign: "above" }
            ]
          : [
              { x: hyp.h, y: hyp.k - hyp.b, lbl: "V₁", align: "left", valign: "above" },
              { x: hyp.h, y: hyp.k + hyp.b, lbl: "V₂", align: "left", valign: "below" }
            ];

        vertices.forEach(v => {
          const vx = cx + v.x * scale;
          const vy = cy - v.y * scale;
          if (vx < -20 || vx > width + 20 || vy < -20 || vy > height + 20) return;
          ctx.save();
          ctx.fillStyle = tc.pointHalo;
          ctx.beginPath();
          ctx.arc(vx, vy, 4.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = plotColor;
          ctx.beginPath();
          ctx.arc(vx, vy, 2.7, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          drawHyperbolaMarkerLabel(
            ctx,
            width,
            height,
            vx,
            vy,
            [`${v.lbl}(`, fixNum(v.x), "; ", fixNum(v.y), ")"],
            plotColor,
            { align: v.align, valign: v.valign, anchorRadius: 6 }
          );
        });
      }

      // Foci F1, F2
      if (showFoci) {
        const foci = hyp.orientation === 1
          ? [
              { x: fInfo.f1x, y: fInfo.f1y, lbl: "F₁", align: "left", valign: "below" },
              { x: fInfo.f2x, y: fInfo.f2y, lbl: "F₂", align: "right", valign: "below" }
            ]
          : [
              { x: fInfo.f1x, y: fInfo.f1y, lbl: "F₁", align: "left", valign: "below" },
              { x: fInfo.f2x, y: fInfo.f2y, lbl: "F₂", align: "left", valign: "above" }
            ];

        foci.forEach(f => {
          const fx = cx + f.x * scale;
          const fy = cy - f.y * scale;
          if (fx < -20 || fx > width + 20 || fy < -20 || fy > height + 20) return;
          ctx.save();
          ctx.fillStyle = tc.pointHalo;
          ctx.beginPath();
          ctx.arc(fx, fy, 4.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = plotColor;
          ctx.beginPath();
          ctx.arc(fx, fy, 3.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          drawHyperbolaMarkerLabel(
            ctx,
            width,
            height,
            fx,
            fy,
            [`${f.lbl}(`, fixNum(f.x), "; ", fixNum(f.y), ")"],
            plotColor,
            { align: f.align, valign: f.valign, anchorRadius: 6 }
          );
        });
      }

      // Center marker C(h; k)
      if (!isActive || showCenter) {
        const cRad = isActive ? 4.8 : 3.8;
        ctx.save();
        ctx.globalAlpha = isActive ? 1 : 0.74;
        ctx.fillStyle = tc.pointHalo;
        ctx.beginPath();
        ctx.arc(centerPx, centerPy, cRad + 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = plotColor;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(centerPx, centerPy, cRad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = plotColor;
        ctx.beginPath();
        ctx.arc(centerPx, centerPy, 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (showCenter) {
          const hTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "h", 2) : fixNum(hyp.h);
          const kTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "k", 2) : fixNum(hyp.k);
          drawHyperbolaMarkerLabel(
            ctx,
            width,
            height,
            centerPx,
            centerPy,
            ["C(", hTok, "; ", kTok, ")"],
            plotColor,
            { align: "right", valign: "below", anchorRadius: cRad + 4 }
          );
        }
      }

      // Intercept markers (when checked)
      if (canvasEngine && typeof canvasEngine.renderKeyMarker === "function") {
        const { xInts, yInts } = computeHyperbolaIntercepts(hyp);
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
      if ((!isActive || showPointP) && window.renderCurvePoint) {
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

      // Always-visible color-matched hyperbola sign (h, k, l...)
      if (options && options.graphName && canvasEngine && typeof canvasEngine.renderGraphNameSign === "function") {
        const tabIdx = Number.isFinite(options.tabIndex) ? options.tabIndex : 0;
        const placedBoxes = typeof canvasEngine.getPlacedLabels === "function"
          ? canvasEngine.getPlacedLabels()
          : [];
        const ptPx = cx + pt.x * scale;
        const ptPy = cy - pt.y * scale;
        const prefBranch = tabIdx % 2 === 0 ? 1 : -1;
        let bestSign = null;
        const pool = signCandidates.length > 0
          ? signCandidates
          : [{ px: Math.max(28, Math.min(width - 28, centerPx + hyp.a * scale)), py: Math.max(36, Math.min(height - 30, centerPy)), branch: 1, s: 0.6 }];

        pool.forEach(c => {
          let score = (c.branch === prefBranch ? 0 : 120) + Math.abs(Math.abs(c.s) - 0.9) * 35;
          const dP = Math.hypot(c.px - ptPx, c.py - ptPy);
          if (dP < 58) score += (58 - dP) * 28;
          const dC = Math.hypot(c.px - centerPx, c.py - centerPy);
          if (dC < 44) score += (44 - dC) * 18;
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
            align: hyp.orientation === 1 ? (bestSign.branch > 0 ? "right" : "left") : (bestSign.s >= 0 ? "right" : "left"),
            valign: bestSign.s >= 0 ? "above" : "below",
            anchorRadius: 6,
            drawLeader: true
          });
        }
      }

      return window.t("math.hyperbolaOverlay", {
        h: fixNum(hyp.h),
        k: fixNum(hyp.k),
        a: fixNum(hyp.a),
        b: fixNum(hyp.b),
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
