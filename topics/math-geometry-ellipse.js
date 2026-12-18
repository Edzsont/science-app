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

  function normalizeDeg(deg) {
    if (!Number.isFinite(deg)) return 0;
    let d = deg % 360;
    if (d < 0) d += 360;
    return Number(d.toFixed(2));
  }

  function angularDiffDeg(a, b) {
    const diff = Math.abs(normalizeDeg(a) - normalizeDeg(b));
    return Math.min(diff, 360 - diff);
  }

  function getAngleUnit(p) {
    return p && p.angleUnit === "rad" ? "rad" : "deg";
  }

  function angleToRad(val, unit) {
    const num = Number.isFinite(Number(val)) ? Number(val) : 0;
    return unit === "rad" ? num : (num * Math.PI) / 180;
  }

  function radToAngle(rad, unit) {
    return unit === "rad" ? rad : (rad * 180) / Math.PI;
  }

  function roundAngleForUnit(val, unit) {
    const clean = Math.abs(val) < 1e-9 ? 0 : val;
    return unit === "rad" ? Number(clean.toFixed(4)) : Number(clean.toFixed(2));
  }

  function getEllipseParams(p) {
    const unit = getAngleUnit(p);
    const h = Number.isFinite(Number(p && p.h)) ? Number(p.h) : 0;
    const k = Number.isFinite(Number(p && p.k)) ? Number(p.k) : 0;
    const a = Number.isFinite(Number(p && p.a)) ? Math.max(0.1, Number(p.a)) : 5;
    const b = Number.isFinite(Number(p && p.b)) ? Math.max(0.1, Number(p.b)) : 3;
    const defaultAngle = unit === "rad" ? Math.PI / 4 : 45;
    const pointAngle = Number.isFinite(Number(p && p.pointAngle)) ? Number(p.pointAngle) : defaultAngle;
    const rad = angleToRad(pointAngle, unit);
    const deg = (rad * 180) / Math.PI;
    return { h, k, a, b, pointAngle, unit, rad, deg };
  }

  function getPointOnEllipse(p) {
    const e = getEllipseParams(p);
    let x = e.h + e.a * Math.cos(e.rad);
    let y = e.k + e.b * Math.sin(e.rad);
    if (Math.abs(x) < 1e-9) x = 0;
    if (Math.abs(y) < 1e-9) y = 0;
    return { x, y, deg: e.deg, rad: e.rad };
  }

  function worldPointToEllipseRad(wx, wy, e) {
    return Math.atan2((wy - e.k) / e.b, (wx - e.h) / e.a);
  }

  function worldPointToEllipseDeg(wx, wy, e) {
    return normalizeDeg((worldPointToEllipseRad(wx, wy, e) * 180) / Math.PI);
  }

  function findClosestPointOnEllipse(wx, wy, e) {
    let bestTheta = 0;
    let bestDistSq = Infinity;
    const samples = 36;
    for (let i = 0; i < samples; i++) {
      const th = (i * Math.PI * 2) / samples;
      const ex = e.h + e.a * Math.cos(th);
      const ey = e.k + e.b * Math.sin(th);
      const dSq = (ex - wx) * (ex - wx) + (ey - wy) * (ey - wy);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestTheta = th;
      }
    }
    let step = (Math.PI * 2) / samples;
    for (let iter = 0; iter < 8; iter++) {
      const candidates = [bestTheta - step, bestTheta, bestTheta + step];
      for (let j = 0; j < candidates.length; j++) {
        const th = candidates[j];
        const ex = e.h + e.a * Math.cos(th);
        const ey = e.k + e.b * Math.sin(th);
        const dSq = (ex - wx) * (ex - wx) + (ey - wy) * (ey - wy);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestTheta = th;
        }
      }
      step *= 0.5;
    }
    const deg = normalizeDeg((bestTheta * 180) / Math.PI);
    const rad = (deg * Math.PI) / 180;
    return {
      x: e.h + e.a * Math.cos(rad),
      y: e.k + e.b * Math.sin(rad),
      deg,
      distWorld: Math.sqrt(bestDistSq)
    };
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

  function drawEllipseMarkerLabel(ctx, width, height, px, py, tokens, color, opts) {
    const canvasEngine = window.LabCore && window.LabCore.canvas;
    if (!canvasEngine || typeof canvasEngine.drawTokenBadge !== "function") return;
    canvasEngine.drawTokenBadge(ctx, width, height, px, py, tokens, color, {
      align: (opts && opts.align) || "right",
      valign: (opts && opts.valign) || "below",
      anchorRadius: (opts && opts.anchorRadius) || 7
    });
  }

  function computeEllipseFoci(e) {
    const c = Math.sqrt(Math.abs(e.a * e.a - e.b * e.b));
    if (Math.abs(e.a - e.b) < 1e-6) {
      return { f1x: e.h, f1y: e.k, f2x: e.h, f2y: e.k, c: 0, isVertical: false };
    }
    if (e.a > e.b) {
      return { f1x: e.h - c, f1y: e.k, f2x: e.h + c, f2y: e.k, c, isVertical: false };
    }
    return { f1x: e.h, f1y: e.k - c, f2x: e.h, f2y: e.k + c, c, isVertical: true };
  }

  function computeEllipseIntercepts(e) {
    const xInts = [];
    const yInts = [];
    if (Math.abs(e.k) < e.b - 1e-6) {
      const dx = e.a * Math.sqrt(Math.max(0, 1 - (e.k * e.k) / (e.b * e.b)));
      xInts.push(e.h - dx, e.h + dx);
    } else if (Math.abs(Math.abs(e.k) - e.b) <= 1e-6) {
      xInts.push(e.h);
    }
    if (Math.abs(e.h) < e.a - 1e-6) {
      const dy = e.b * Math.sqrt(Math.max(0, 1 - (e.h * e.h) / (e.a * e.a)));
      yInts.push(e.k - dy, e.k + dy);
    } else if (Math.abs(Math.abs(e.h) - e.a) <= 1e-6) {
      yInts.push(e.k);
    }
    return { xInts, yInts };
  }

  function syncEllipseState(p) {
    if (!p) return;
    const utils = window.LabCore && window.LabCore.utils;
    if (utils && typeof utils.syncAngleUnitForKey === "function") {
      utils.syncAngleUnitForKey(p, "pointAngle", "angleUnit");
    }
    const e = getEllipseParams(p);
    const hasInit = p._lastH !== undefined;

    if (!hasInit) {
      const f = computeEllipseFoci(e);
      p.f1x = fmtClean(f.f1x);
      p.f1y = fmtClean(f.f1y);
      p.f2x = fmtClean(f.f2x);
      p.f2y = fmtClean(f.f2y);
    } else {
      const hChanged = Math.abs(e.h - p._lastH) > 1e-9;
      const kChanged = Math.abs(e.k - p._lastK) > 1e-9;
      const aChanged = Math.abs(e.a - p._lastA) > 1e-9;
      const bChanged = Math.abs(e.b - p._lastB) > 1e-9;

      const f1xVal = Number.isFinite(Number(p.f1x)) ? Number(p.f1x) : p._lastF1x;
      const f1yVal = Number.isFinite(Number(p.f1y)) ? Number(p.f1y) : p._lastF1y;
      const f2xVal = Number.isFinite(Number(p.f2x)) ? Number(p.f2x) : p._lastF2x;
      const f2yVal = Number.isFinite(Number(p.f2y)) ? Number(p.f2y) : p._lastF2y;

      const f1xChanged = Math.abs(f1xVal - p._lastF1x) > 1e-9;
      const f1yChanged = Math.abs(f1yVal - p._lastF1y) > 1e-9;
      const f2xChanged = Math.abs(f2xVal - p._lastF2x) > 1e-9;
      const f2yChanged = Math.abs(f2yVal - p._lastF2y) > 1e-9;

      if (!hChanged && !kChanged && !aChanged && !bChanged && (f1xChanged || f1yChanged || f2xChanged || f2yChanged)) {
        const wasVertical = p._lastB > p._lastA + 1e-6;
        if (!wasVertical) {
          if (f1yChanged) p.k = fmtClean(f1yVal);
          else if (f2yChanged) p.k = fmtClean(f2yVal);
          if (f1xChanged || f2xChanged) {
            const editedX = f1xChanged ? f1xVal : f2xVal;
            const cTarget = Math.abs(editedX - e.h);
            p.a = fmtClean(Math.max(0.1, Math.hypot(e.b, cTarget)));
          }
        } else {
          if (f1xChanged) p.h = fmtClean(f1xVal);
          else if (f2xChanged) p.h = fmtClean(f2xVal);
          if (f1yChanged || f2yChanged) {
            const editedY = f1yChanged ? f1yVal : f2yVal;
            const cTarget = Math.abs(editedY - e.k);
            if (cTarget < e.b - 0.01) {
              p.a = fmtClean(Math.max(0.1, Math.sqrt(Math.max(0.01, e.b * e.b - cTarget * cTarget))));
            } else {
              p.b = fmtClean(Math.max(0.1, Math.hypot(e.a, cTarget)));
            }
          }
        }
      }

      const updatedE = getEllipseParams(p);
      const f = computeEllipseFoci(updatedE);
      p.f1x = fmtClean(f.f1x);
      p.f1y = fmtClean(f.f1y);
      p.f2x = fmtClean(f.f2x);
      p.f2y = fmtClean(f.f2y);
    }

    const finalE = getEllipseParams(p);
    p._lastH = finalE.h;
    p._lastK = finalE.k;
    p._lastA = finalE.a;
    p._lastB = finalE.b;
    p._lastF1x = Number(p.f1x);
    p._lastF1y = Number(p.f1y);
    p._lastF2x = Number(p.f2x);
    p._lastF2y = Number(p.f2y);
  }

  window.registerTopic({
    id: "ellipse-explorer",
    categoryKey: "algebra",
    category: "Mathematics • Algebra",
    title: "Ellipse (Coordinate Geometry)",
    get defaultColor() {
      return window.getLabThemeColors().presetPlots[7];
    },
    genericFormula: String.raw`\frac{(x - h)^2}{a^2} + \frac{(y - k)^2}{b^2} = 1`,
    description: "Drag center C(h; k), semi-axis handles a and b, or point P(x; y) on the ellipse to explore (x − h)²/a² + (y − k)²/b² = 1, foci, eccentricity, and intercepts.",
    animated: false,
    sliders: [
      { id: "h", label: "h - center x", min: -12, max: 12, step: 0.25, default: 0, unit: "" },
      { id: "k", label: "k - center y", min: -12, max: 12, step: 0.25, default: 0, unit: "" },
      { id: "a", label: "a - horizontal semi-axis", min: 0.5, max: 15, step: 0.25, default: 5, strictMin: 0.1, unit: "" },
      { id: "b", label: "b - vertical semi-axis", min: 0.5, max: 15, step: 0.25, default: 3, strictMin: 0.1, unit: "" },
      { id: "f1x", label: "F₁ₓ - focus 1 x", min: -18, max: 18, step: 0.1, default: -4, unit: "" },
      { id: "f1y", label: "F₁ᵧ - focus 1 y", min: -18, max: 18, step: 0.1, default: 0, unit: "" },
      { id: "f2x", label: "F₂ₓ - focus 2 x", min: -18, max: 18, step: 0.1, default: 4, unit: "" },
      { id: "f2y", label: "F₂ᵧ - focus 2 y", min: -18, max: 18, step: 0.1, default: 0, unit: "" },
      {
        id: "pointAngle",
        label: "φ - parameter angle",
        min: -360,
        max: 360,
        step: 1,
        default: 45,
        unit: "°",
        unitParam: "angleUnit",
        unitDefault: "deg",
        enablePiInput: true,
        formatInputValue(val, p) {
          const utils = window.LabCore && window.LabCore.utils;
          return utils && utils.formatAngleInputDisplay
            ? utils.formatAngleInputDisplay(val, p, "angleUnit")
            : String(val);
        },
        getPresets(p) {
          const utils = window.LabCore && window.LabCore.utils;
          return utils && utils.getAnglePresets ? utils.getAnglePresets(p, "angleUnit") : [];
        },
        getReadoutRows(p) {
          const utils = window.LabCore && window.LabCore.utils;
          return utils && utils.getAngleReadoutRows ? utils.getAngleReadoutRows(p, "pointAngle", "angleUnit") : [];
        },
        unitOptions: [
          { label: "Degrees (°)", shortLabel: "°", value: "deg", min: -360, max: 360, step: 1 },
          {
            label: "Radians (rad)",
            shortLabel: "rad",
            value: "rad",
            min: Number((-2 * Math.PI).toFixed(4)),
            max: Number((2 * Math.PI).toFixed(4)),
            step: 0.05
          }
        ]
      }
    ],
    onParamChange(p) {
      syncEllipseState(p);
    },
    getDefaultView(width, height, pOrList) {
      const list = Array.isArray(pOrList) && pOrList.length > 0 ? pOrList : [pOrList || {}];
      let minX = -5;
      let maxX = 5;
      let minY = -3;
      let maxY = 3;
      list.forEach((item, idx) => {
        const e = getEllipseParams(item);
        const x1 = e.h - e.a;
        const x2 = e.h + e.a;
        const y1 = e.k - e.b;
        const y2 = e.k + e.b;
        if (idx === 0) {
          minX = x1; maxX = x2; minY = y1; maxY = y2;
        } else {
          minX = Math.min(minX, x1);
          maxX = Math.max(maxX, x2);
          minY = Math.min(minY, y1);
          maxY = Math.max(maxY, y2);
        }
      });
      const pad = Math.max(1.5, Math.max(maxX - minX, maxY - minY) * 0.16);
      return window.LabCore.canvas.computeAutoFramedView(
        width,
        height,
        {
          minX: minX - pad,
          maxX: maxX + pad,
          minY: minY - pad,
          maxY: maxY + pad
        },
        { minSpan: 8 }
      );
    },
    getGenericFormulaLatex(_p, context) {
      const prefix = context && context.graphName && context.graphName.latexPrefix
        ? context.graphName.latexPrefix
        : "";
      return String.raw`${prefix}\frac{(x - h)^2}{a^2} + \frac{(y - k)^2}{b^2} = 1`;
    },
    getFormulaLatex(p, context) {
      const e = getEllipseParams(p);
      const xFrac = formatSquaredTermDiv("x", e.h, p, "h", "a", e.a);
      const yFrac = formatSquaredTermDiv("y", e.k, p, "k", "b", e.b);
      const prefix = context && context.graphName && context.graphName.latexPrefix
        ? context.graphName.latexPrefix
        : "";
      return String.raw`${prefix}${xFrac} + ${yFrac} = 1`;
    },
    getLiveDetailItems(p) {
      const e = getEllipseParams(p);
      const pt = getPointOnEllipse(p);
      const lv = (key, digits, fallback) => (window.formatLabLiveVal
        ? window.formatLabLiveVal(p, key, digits)
        : fixNum(fallback, digits));
      const hLive = lv("h", 2, e.h);
      const kLive = lv("k", 2, e.k);
      const aLive = lv("a", 2, e.a);
      const bLive = lv("b", 2, e.b);
      const degLive = e.unit === "rad" ? fixNum(pt.deg, 1) : lv("pointAngle", 1, pt.deg);

      const tc = window.getLabThemeColors ? window.getLabThemeColors() : {};
      const plotColor = (p && p.plotColor) || this.defaultColor || tc.defaultPlot;
      const distColors = window.pickLabDetailColors
        ? window.pickLabDetailColors(plotColor, 3)
        : [tc.detailPrimary || tc.accentPoint || plotColor, tc.detailSecondary || tc.accent || plotColor, tc.detailTertiary || tc.asymptote || plotColor];
      const colorA = distColors[0];
      const colorB = distColors[1];
      const colorC = distColors[2];

      const fInfo = computeEllipseFoci(e);
      const cFocal = fInfo.c;
      const majorHalf = Math.max(e.a, e.b);
      const ecc = majorHalf > 1e-9 ? cFocal / majorHalf : 0;
      const area = Math.PI * e.a * e.b;
      const perim = Math.PI * (3 * (e.a + e.b) - Math.sqrt(Math.max(0, (3 * e.a + e.b) * (e.a + 3 * e.b))));

      let fociLine;
      if (Math.abs(e.a - e.b) < 1e-6) {
        fociLine = window.t("math.ellipseFociCoincident", { h: hLive, k: kLive });
      } else {
        fociLine = window.t("math.ellipseFociTwo", {
          x1: fixNum(fInfo.f1x), y1: fixNum(fInfo.f1y),
          x2: fixNum(fInfo.f2x), y2: fixNum(fInfo.f2y)
        });
      }

      const { xInts, yInts } = computeEllipseIntercepts(e);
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
        { id: "center", plottable: true, defaultVisible: true, html: window.t("math.ellipseCenter", { h: hLive, k: kLive }) },
        {
          id: "semiAxes",
          plottable: true,
          defaultVisible: true,
          html: `<span class="live-detail-swatch" style="background:${colorA}"></span>` +
            `<span class="live-detail-swatch" style="background:${colorB}"></span>` +
            window.t("math.ellipseSemiAxes", {
              a: aLive,
              b: bLive,
              major: fixNum(2 * Math.max(e.a, e.b)),
              minor: fixNum(2 * Math.min(e.a, e.b))
            })
        },
        {
          id: "focalSegment",
          plottable: true,
          defaultVisible: true,
          html: `<span class="live-detail-swatch" style="background:${colorC}"></span>` +
            window.t("math.ellipseFocalEcc", { c: fixNum(cFocal), ecc: fixNum(ecc, 3) })
        },
        { id: "foci", plottable: true, defaultVisible: true, html: fociLine },
        { id: "areaPerim", plottable: false, html: window.t("math.ellipseAreaPerim", { area: fixNum(area), perim: fixNum(perim) }) },
        { id: "pointP", plottable: true, defaultVisible: true, html: window.t("math.ellipsePointOn", { x: fixNum(pt.x), y: fixNum(pt.y), deg: degLive }) },
        { id: "xIntercepts", plottable: true, defaultVisible: false, html: xIntLine },
        { id: "yIntercepts", plottable: true, defaultVisible: false, html: yIntLine }
      ];
    },
    getLiveValuesHTML(p) {
      return this.getLiveDetailItems(p).map(item => item.html).join("<br>");
    },
    getInteractiveHandles(p) {
      const pt = getPointOnEllipse(p);
      return [
        { id: "point", x: pt.x, y: pt.y, hitRadius: 16, editableLabel: true }
      ];
    },
    dragInteractiveHandle(handleId, worldX, worldY, p, view, options) {
      const e = getEllipseParams(p);
      const utils = window.LabCore && window.LabCore.utils;
      if (handleId === "point") {
        let tx = worldX;
        let ty = worldY;
        let precision = e.unit === "rad" ? 2 : 1;
        if (options && options.snapToGrid && typeof this.snapToInteractiveCurve === "function") {
          const snapped = this.snapToInteractiveCurve(worldX, worldY, p, view, { snapToGrid: true });
          if (snapped && Math.hypot(snapped.x - e.h, snapped.y - e.k) > 1e-6) {
            tx = snapped.x;
            ty = snapped.y;
            precision = 4;
          }
        }
        if (Math.hypot((tx - e.h) / e.a, (ty - e.k) / e.b) > 1e-6) {
          const pointerRad = worldPointToEllipseRad(tx, ty, e);
          if (utils && typeof utils.computeContinuousAngleFromPointer === "function") {
            p.pointAngle = utils.computeContinuousAngleFromPointer(e.pointAngle, e.unit, pointerRad, precision);
          } else {
            p.pointAngle = roundAngleForUnit(radToAngle(pointerRad, e.unit), e.unit);
          }
          p._dragDecimalMode = true;
          return { paramsChanged: true };
        }
      }
      return { paramsChanged: false };
    },
    getTransformGizmo(p) {
      const e = getEllipseParams(p);
      const cv = (key, fallback) => (window.formatLabCanvasVal
        ? window.formatLabCanvasVal(p, key, 2)
        : fixNum(fallback));
      const hTok = cv("h", e.h);
      const kTok = cv("k", e.k);
      const aTok = cv("a", e.a);
      const bTok = cv("b", e.b);
      return {
        anchor: { x: e.h, y: e.k },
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
        const startA = Math.max(0.1, Number(info.startParams.a) || 5);
        p.a = Math.max(0.1, info.snapShiftX(startA + info.dxWorld, 0.05));
        this.onParamChange(p);
        return { paramsChanged: true };
      }
      if (handleId === "stretchB") {
        const startB = Math.max(0.1, Number(info.startParams.b) || 3);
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
      const e = getEllipseParams(p);
      const scale = 32 * (view && Number.isFinite(view.zoom) ? view.zoom : 1);
      if (Math.hypot(worldX - e.h, worldY - e.k) < 1e-6) return null;

      const closest = findClosestPointOnEllipse(worldX, worldY, e);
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
          const u = (xg - e.h) / e.a;
          if (Math.abs(u) <= 1 + 1e-7) {
            const dy = e.b * Math.sqrt(Math.max(0, 1 - u * u));
            candidates.push({ x: xg, y: e.k + dy });
            if (dy > 1e-7) candidates.push({ x: xg, y: e.k - dy });
          }
        }
        const kyStart = Math.floor((worldY - searchR) / stepY);
        const kyEnd = Math.ceil((worldY + searchR) / stepY);
        for (let ky = kyStart; ky <= kyEnd; ky++) {
          const yg = ky * stepY;
          const v = (yg - e.k) / e.b;
          if (Math.abs(v) <= 1 + 1e-7) {
            const dx = e.a * Math.sqrt(Math.max(0, 1 - v * v));
            candidates.push({ x: e.h + dx, y: yg });
            if (dx > 1e-7) candidates.push({ x: e.h - dx, y: yg });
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
            deg: Number(worldPointToEllipseDeg(best.x, best.y, e).toFixed(2)),
            dist: pixDist
          };
        }
      }

      const deg = Math.round(closest.deg * 10) / 10;
      const rad = (deg * Math.PI) / 180;
      return {
        handleId: "point",
        x: e.h + e.a * Math.cos(rad),
        y: e.k + e.b * Math.sin(rad),
        deg,
        dist: pixDist
      };
    },
    getEditableHandleCoords(p) {
      const pt = getPointOnEllipse(p);
      return { x: pt.x, y: pt.y };
    },
    validateHandleX(xVal, p) {
      const e = getEllipseParams(p);
      const utils = window.LabCore && window.LabCore.utils;
      if (!Number.isFinite(xVal)) return { valid: false };
      if (Math.abs(xVal - e.h) > e.a + 1e-4) return { valid: false };
      const u = Math.max(-1, Math.min(1, (xVal - e.h) / e.a));
      const baseRad = Math.acos(u);
      const turn = e.unit === "rad" ? 2 * Math.PI : 360;
      const candUp = radToAngle(baseRad, e.unit);
      const candDown = radToAngle(-baseRad, e.unit);
      const shiftUp = utils && utils.closestCoterminalAngle ? utils.closestCoterminalAngle(candUp, e.pointAngle, turn) : candUp;
      const shiftDown = utils && utils.closestCoterminalAngle ? utils.closestCoterminalAngle(candDown, e.pointAngle, turn) : candDown;
      const chosen = Math.abs(shiftUp - e.pointAngle) <= Math.abs(shiftDown - e.pointAngle)
        ? shiftUp
        : shiftDown;
      p.pointAngle = roundAngleForUnit(chosen, e.unit);
      p._dragDecimalMode = false;
      const pt = getPointOnEllipse(p);
      return { valid: true, x: pt.x, y: pt.y, paramsChanged: true };
    },
    validateHandleY(yVal, p) {
      const e = getEllipseParams(p);
      const utils = window.LabCore && window.LabCore.utils;
      if (!Number.isFinite(yVal)) return { valid: false };
      if (Math.abs(yVal - e.k) > e.b + 1e-4) return { valid: false };
      const v = Math.max(-1, Math.min(1, (yVal - e.k) / e.b));
      const baseRad = Math.asin(v);
      const turn = e.unit === "rad" ? 2 * Math.PI : 360;
      const candRight = radToAngle(baseRad, e.unit);
      const candLeft = radToAngle(Math.PI - baseRad, e.unit);
      const shiftRight = utils && utils.closestCoterminalAngle ? utils.closestCoterminalAngle(candRight, e.pointAngle, turn) : candRight;
      const shiftLeft = utils && utils.closestCoterminalAngle ? utils.closestCoterminalAngle(candLeft, e.pointAngle, turn) : candLeft;
      const chosen = Math.abs(shiftRight - e.pointAngle) <= Math.abs(shiftLeft - e.pointAngle)
        ? shiftRight
        : shiftLeft;
      p.pointAngle = roundAngleForUnit(chosen, e.unit);
      p._dragDecimalMode = false;
      const pt = getPointOnEllipse(p);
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

      const e = getEllipseParams(p);
      const pt = getPointOnEllipse(p);

      const centerPx = cx + e.h * scale;
      const centerPy = cy - e.k * scale;
      const rxPx = e.a * scale;
      const ryPx = e.b * scale;

      const distColors = window.pickLabDetailColors
        ? window.pickLabDetailColors(plotColor, 3)
        : [tc.detailPrimary || tc.accentPoint || plotColor, tc.detailSecondary || tc.accent || plotColor, tc.detailTertiary || tc.asymptote || plotColor];
      const colorA = distColors[0];
      const colorB = distColors[1];
      const colorC = distColors[2];

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(centerPx, centerPy, rxPx, ryPx, 0, 0, Math.PI * 2);
      if (isActive) {
        ctx.fillStyle = plotColor;
        ctx.globalAlpha = tc.isLight ? 0.06 : 0.08;
        ctx.fill();
      }
      ctx.strokeStyle = plotColor;
      ctx.globalAlpha = isActive ? 1 : 0.74;
      ctx.lineWidth = isActive ? 3 : 2.1;
      ctx.stroke();
      ctx.restore();

      const fInfo = computeEllipseFoci(e);
      const cFocal = fInfo.c;
      const hasDistinctFoci = cFocal > 1e-5;

      const showCenter = isDetailVis("center", true);
      const showSemiAxes = isDetailVis("semiAxes", true);
      const showFocalSegment = isDetailVis("focalSegment", true);
      const showFoci = isDetailVis("foci", true);
      const showPointP = isDetailVis("pointP", true);
      const showXInts = isDetailVis("xIntercepts", false);
      const showYInts = isDetailVis("yIntercepts", false);

      // Colored semi-axes a and b
      if (showSemiAxes) {
        ctx.save();
        ctx.strokeStyle = tc.asymptote || plotColor;
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = 1.25;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(centerPx - rxPx, centerPy);
        ctx.lineTo(centerPx, centerPy);
        ctx.moveTo(centerPx, centerPy + ryPx);
        ctx.lineTo(centerPx, centerPy);
        ctx.stroke();
        ctx.restore();

        // Solid colored semi-axis a (horizontal C -> right vertex)
        ctx.save();
        ctx.strokeStyle = colorA;
        ctx.globalAlpha = 0.92;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(centerPx, centerPy);
        ctx.lineTo(centerPx + rxPx, centerPy);
        ctx.moveTo(centerPx + rxPx, centerPy - 4.5);
        ctx.lineTo(centerPx + rxPx, centerPy + 4.5);
        ctx.stroke();

        // Solid colored semi-axis b (vertical C -> top co-vertex)
        ctx.strokeStyle = colorB;
        ctx.beginPath();
        ctx.moveTo(centerPx, centerPy);
        ctx.lineTo(centerPx, centerPy - ryPx);
        ctx.moveTo(centerPx - 4.5, centerPy - ryPx);
        ctx.lineTo(centerPx + 4.5, centerPy - ryPx);
        ctx.stroke();
        ctx.restore();

        if (rxPx >= 42) {
          const aTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "a", 2) : fixNum(e.a);
          drawEllipseMarkerLabel(ctx, width, height, centerPx + rxPx * 0.54, centerPy, ["a = ", aTok], colorA, {
            align: "center",
            valign: "above",
            anchorRadius: 4
          });
        }
        if (ryPx >= 42) {
          const bTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "b", 2) : fixNum(e.b);
          drawEllipseMarkerLabel(ctx, width, height, centerPx, centerPy - ryPx * 0.54, ["b = ", bTok], colorB, {
            align: "left",
            valign: "middle",
            anchorRadius: 5
          });
        }
      }

      // Colored focal distance c inline on the opposite side of C(h; k) from a (horizontal) or b (vertical)
      if (showFocalSegment && hasDistinctFoci) {
        const cPxLen = cFocal * scale;
        ctx.save();
        ctx.strokeStyle = colorC;
        ctx.globalAlpha = 0.94;
        ctx.lineWidth = 2.6;

        if (!fInfo.isVertical) {
          const f1Px = cx + fInfo.f1x * scale;
          ctx.beginPath();
          ctx.moveTo(centerPx, centerPy);
          ctx.lineTo(f1Px, centerPy);
          ctx.moveTo(centerPx, centerPy - 4.5);
          ctx.lineTo(centerPx, centerPy + 4.5);
          ctx.moveTo(f1Px, centerPy - 4.5);
          ctx.lineTo(f1Px, centerPy + 4.5);
          ctx.stroke();

          if (cPxLen >= 26) {
            drawEllipseMarkerLabel(ctx, width, height, (centerPx + f1Px) / 2, centerPy, ["c = ", fixNum(cFocal)], colorC, {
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

          if (cPxLen >= 26) {
            drawEllipseMarkerLabel(ctx, width, height, centerPx, (centerPy + f1Py) / 2, ["c = ", fixNum(cFocal)], colorC, {
              align: "right",
              valign: "middle",
              anchorRadius: 5
            });
          }
        }
        ctx.restore();
      }

      // Focal markers F1 and F2
      if (showFoci && hasDistinctFoci) {
        const foci = [
          { x: fInfo.f1x, y: fInfo.f1y, lbl: "F₁" },
          { x: fInfo.f2x, y: fInfo.f2y, lbl: "F₂" }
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

          drawEllipseMarkerLabel(
            ctx,
            width,
            height,
            fx,
            fy,
            [`${f.lbl}(`, fixNum(f.x), "; ", fixNum(f.y), ")"],
            plotColor,
            {
              align: fInfo.isVertical ? "left" : "center",
              valign: fInfo.isVertical ? "middle" : "above",
              anchorRadius: 6
            }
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
          const hTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "h", 2) : fixNum(e.h);
          const kTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "k", 2) : fixNum(e.k);
          drawEllipseMarkerLabel(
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
        const { xInts, yInts } = computeEllipseIntercepts(e);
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

      // Test point angle arc at center C(h; k) -> P(x; y)
      const pointPx = cx + pt.x * scale;
      const pointPy = cy - pt.y * scale;
      if (isActive && showPointP && canvasEngine && typeof canvasEngine.renderContinuousAngleArc === "function") {
        const utils = window.LabCore && window.LabCore.utils;
        const isCircleCase = Math.abs(e.a - e.b) < 1e-5;
        const polarBase = Math.atan2(pt.y - e.k, pt.x - e.h);
        const remDelta = utils && utils.computeContinuousDeltaRad
          ? utils.computeContinuousDeltaRad(pt.rad, polarBase)
          : 0;
        const visualRad = isCircleCase ? pt.rad : pt.rad + remDelta;
        let labelTokens = null;
        if (vis.showLabels) {
          if (isCircleCase && utils && typeof utils.getAngleBadgeTokens === "function") {
            labelTokens = utils.getAngleBadgeTokens(p, "pointAngle", "φ", "angleUnit");
          } else if (e.unit === "rad") {
            const desc = utils && utils.getRationalPiDescriptor ? utils.getRationalPiDescriptor(visualRad, 5e-5) : null;
            labelTokens = desc
              ? ["θ = ", desc.isFraction ? desc : desc.inline]
              : ["θ = ", fixNum(visualRad, 2), " rad"];
          } else {
            labelTokens = ["θ = ", fixNum((visualRad * 180) / Math.PI, 1), "°"];
          }
        }
        const arcR = Math.min(34, Math.max(18, Math.min(rxPx, ryPx) * 0.36));
        canvasEngine.renderContinuousAngleArc(ctx, width, height, {
          pivotPx: centerPx,
          pivotPy: centerPy,
          targetPx: pointPx,
          targetPy: pointPy,
          rad: visualRad,
          arcRadius: arcR,
          refLength: Math.min(Math.max(28, rxPx * 0.5), arcR + 16),
          rayAlpha: 0.45,
          color: plotColor,
          drawRefRay: true,
          arrow: true,
          labelTokens
        });
      }

      // Draggable curve point P(x; y)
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

      // Always-visible color-matched ellipse sign (e, f, g...) near perimeter
      if (options && options.graphName && canvasEngine && typeof canvasEngine.renderGraphNameSign === "function") {
        const tabIdx = Number.isFinite(options.tabIndex) ? options.tabIndex : 0;
        const prefDeg = normalizeDeg(135 + tabIdx * 55);
        const pDegNorm = normalizeDeg(pt.deg);
        const placedBoxes = typeof canvasEngine.getPlacedLabels === "function"
          ? canvasEngine.getPlacedLabels()
          : [];
        let bestSign = null;
        for (let deg = 0; deg < 360; deg += 15) {
          const rad = (deg * Math.PI) / 180;
          const sx = centerPx + rxPx * Math.cos(rad);
          const sy = centerPy - ryPx * Math.sin(rad);
          const inView = sx >= 28 && sx <= width - 28 && sy >= 36 && sy <= height - 28;
          let score = angularDiffDeg(deg, prefDeg) * 0.4;
          if (!inView) {
            const outX = Math.max(0, 28 - sx, sx - (width - 28));
            const outY = Math.max(0, 36 - sy, sy - (height - 28));
            score += 4000 + (outX + outY) * 20;
          }
          const dP = angularDiffDeg(deg, pDegNorm);
          if (dP < 36) score += (36 - dP) * 35;
          for (let j = 0; j < placedBoxes.length; j++) {
            const b = placedBoxes[j];
            const dBox = Math.hypot(sx - (b.x + b.w / 2), sy - (b.y + b.h / 2));
            if (dBox < 54) score += (54 - dBox) * 20;
          }
          if (!bestSign || score < bestSign.score) {
            bestSign = {
              px: Math.max(24, Math.min(width - 24, sx)),
              py: Math.max(30, Math.min(height - 30, sy)),
              cos: Math.cos(rad),
              sin: Math.sin(rad),
              score
            };
          }
        }
        if (bestSign) {
          canvasEngine.renderGraphNameSign(ctx, width, height, {
            px: bestSign.px,
            py: bestSign.py,
            text: options.graphName.canvasText,
            color: plotColor,
            isActive,
            align: bestSign.cos >= 0.25 ? "right" : bestSign.cos <= -0.25 ? "left" : "center",
            valign: bestSign.sin >= 0 ? "above" : "below",
            anchorRadius: 5,
            drawLeader: true
          });
        }
      }

      return window.t("math.ellipseOverlay", {
        h: fixNum(e.h),
        k: fixNum(e.k),
        a: fixNum(e.a),
        b: fixNum(e.b),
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
