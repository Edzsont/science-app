(function () {
  function cleanB(val) {
    const c = Number(Number(val).toFixed(4));
    return Object.is(c, -0) || Math.abs(c) < 1e-9 ? 0 : c;
  }

  function cleanNum(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return 0;
    const c = Number(n.toPrecision(8));
    return Object.is(c, -0) || Math.abs(c) < 1e-12 ? 0 : c;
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

  function isAngleVertical(rad) {
    return Number.isFinite(rad) && Math.abs(Math.cos(rad)) < 1e-6;
  }

  function syncFromSlope(p) {
    const utils = window.LabCore && window.LabCore.utils;
    const unit = getAngleUnit(p);
    const halfTurn = unit === "rad" ? Math.PI : 180;
    const rawM = Number.isFinite(Number(p.m)) ? Number(p.m) : 0;
    p.m = Object.is(rawM, -0) || Math.abs(rawM) < 1e-12 ? 0 : Number(rawM.toPrecision(8));
    p._isVertical = false;
    const basePhi = radToAngle(Math.atan(p.m), unit);
    const refPhi = Number.isFinite(Number(p._lastPhi))
      ? Number(p._lastPhi)
      : (Number.isFinite(Number(p.phi)) ? Number(p.phi) : basePhi);
    const contPhi = utils && typeof utils.closestCoterminalAngle === "function"
      ? utils.closestCoterminalAngle(basePhi, refPhi, halfTurn)
      : basePhi;
    p.phi = roundAngleForUnit(contPhi, unit);
    p._lastM = p.m;
    p._lastPhi = p.phi;
  }

  function syncFromAngle(p) {
    const unit = getAngleUnit(p);
    let rawPhi = Number.isFinite(Number(p.phi)) ? Number(p.phi) : 0;
    let rad = angleToRad(rawPhi, unit);
    const allowVertical = Boolean(p && p._allowVertical);

    if (isAngleVertical(rad)) {
      if (allowVertical) {
        p._isVertical = true;
        if (p._verticalX === undefined || !Number.isFinite(Number(p._verticalX))) {
          p._verticalX = cleanB(Number.isFinite(Number(p._gizmoAnchorX)) ? Number(p._gizmoAnchorX) : 0);
        }
        p._gizmoAnchorX = p._verticalX;
        p.phi = roundAngleForUnit(rawPhi, unit);
        p._lastM = p.m;
        p._lastPhi = p.phi;
        return;
      }
      // Step smoothly past exact vertical singularity when vertical lines are disallowed
      const prevPhi = Number.isFinite(Number(p._lastPhi)) ? Number(p._lastPhi) : rawPhi;
      const stepDeg = rawPhi >= prevPhi ? 0.1 : -0.1;
      rawPhi += unit === "rad" ? (stepDeg * Math.PI) / 180 : stepDeg;
      rad = angleToRad(rawPhi, unit);
    }

    const wasVertical = Boolean(p._isVertical);
    p._isVertical = false;
    p.phi = roundAngleForUnit(rawPhi, unit);
    const mVal = Math.tan(rad);
    p.m = Math.abs(mVal) < 1e-9 ? 0 : Number(mVal.toFixed(4));
    if (wasVertical) {
      const vx = Number.isFinite(Number(p._verticalX)) ? Number(p._verticalX) : 0;
      const vy = Number.isFinite(Number(p._gizmoAnchorY)) ? Number(p._gizmoAnchorY) : 0;
      p._gizmoAnchorX = vx;
      p.b = cleanB(vy - p.m * vx);
    }
    p._lastM = p.m;
    p._lastPhi = p.phi;
  }

  function syncCoupledParams(p) {
    if (!p) return;
    const utils = window.LabCore && window.LabCore.utils;
    if (utils && typeof utils.syncAngleUnitForKey === "function") {
      if (utils.syncAngleUnitForKey(p, "phi", "angleUnit")) {
        p._lastPhi = p.phi;
      }
    }
    if (p._lastM === undefined) {
      if (p._allowVertical && isAngleVertical(angleToRad(p.phi, getAngleUnit(p)))) {
        syncFromAngle(p);
      } else {
        syncFromSlope(p);
      }
      return;
    }
    const mChanged = !p._isVertical && Math.abs((Number(p.m) || 0) - p._lastM) > 1e-9;
    const phiChanged = Math.abs((Number(p.phi) || 0) - p._lastPhi) > 1e-9;
    if (mChanged) {
      syncFromSlope(p);
    } else if (phiChanged) {
      syncFromAngle(p);
    }
  }

  function getLineAngleState(p) {
    const unit = getAngleUnit(p);
    const isVert = Boolean(p && p._isVertical);
    const rawPhi = Number.isFinite(Number(p && p.phi)) ? Number(p.phi) : 45;
    const rad = isVert
      ? angleToRad(rawPhi, unit)
      : (p && p.phi !== undefined && Number.isFinite(Number(p.phi))
        ? angleToRad(rawPhi, unit)
        : Math.atan(Number(p && p.m) || 0));
    const deg = (rad * 180) / Math.PI;
    const vx = Number.isFinite(Number(p && p._verticalX)) ? Number(p._verticalX) : 0;
    return { unit, isVert, rawPhi, rad, deg, vx };
  }

  window.registerTopic({
    id: "linear-explorer",
    categoryKey: "algebra",
    category: "Mathematics • Algebra",
    title: "Linear Function",
    get defaultColor() {
      return window.getLabThemeColors().presetPlots[0];
    },
    getDefaultColor(context) {
      const presets = window.getLabThemeColors().presetPlots;
      const isEquation = Boolean(context && context.formulaStyle === "equation");
      return isEquation ? (presets[1] || presets[0]) : presets[0];
    },
    genericFormula: String.raw`f(x) = mx + b`,
    description: "Adjust slope m = tan(φ), angle φ, and y-intercept b to explore f(x) = mx + b, rate of change, intercepts, and monotonicity.",
    animated: false,
    sliders: [
      { id: "m", label: "m - slope", min: -10, max: 10, step: 0.1, default: 1, unit: "" },
      {
        id: "phi",
        label: "φ - slope angle",
        min: -180,
        max: 180,
        step: 0.5,
        default: 45,
        unit: "°",
        unitParam: "angleUnit",
        unitDefault: "deg",
        enablePiInput: true,
        validateParamValue(val, p, ctx) {
          if (!Number.isFinite(val)) return false;
          const allowVertical = Boolean((p && p._allowVertical) || (ctx && ctx.formulaStyle === "equation"));
          if (allowVertical) return true;
          const rad = angleToRad(val, getAngleUnit(p));
          return !isAngleVertical(rad);
        },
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
          return utils && utils.getAngleReadoutRows ? utils.getAngleReadoutRows(p, "phi", "angleUnit") : [];
        },
        unitOptions: [
          { label: "Degrees (°)", shortLabel: "°", value: "deg", min: -180, max: 180, step: 0.5 },
          {
            label: "Radians (rad)",
            shortLabel: "rad",
            value: "rad",
            min: Number((-Math.PI).toFixed(4)),
            max: Number(Math.PI.toFixed(4)),
            step: 0.01
          }
        ]
      },
      { id: "b", label: "b - y-intercept", min: -10, max: 10, step: 0.1, default: 0, unit: "" }
    ],
    onParamChange(p) {
      syncCoupledParams(p);
    },
    isVerticalCurve(p) {
      return Boolean(p && p._allowVertical && p._isVertical);
    },
    getVerticalX(p) {
      return Number.isFinite(Number(p && p._verticalX)) ? Number(p._verticalX) : 0;
    },
    getGenericFormulaLatex(_p, context) {
      const gn = context && context.graphName;
      if (context && context.formulaStyle === "equation") {
        const prefix = gn && gn.latexPrefix ? gn.latexPrefix : "";
        return String.raw`${prefix}y = mx + b`;
      }
      const fnCall = gn && gn.latexCall ? gn.latexCall : "f(x)";
      return String.raw`${fnCall} = mx + b`;
    },
    getFormulaLatex(p, context) {
      const ltx = (key, opts) => (window.formatLabLatexVal ? window.formatLabLatexVal(p, key, opts) : String(cleanNum(p[key])));
      const gn = context && context.graphName;
      const isEq = Boolean((context && context.formulaStyle === "equation") || (p && p._allowVertical));
      const prefix = gn && gn.latexPrefix ? gn.latexPrefix : "";
      if (p && p._allowVertical && p._isVertical) {
        const vx = cleanNum(Number.isFinite(Number(p._verticalX)) ? Number(p._verticalX) : 0);
        return String.raw`${isEq ? prefix : ""}x = ${vx}`;
      }
      const lhs = isEq
        ? `${prefix}y`
        : (gn && gn.latexCall ? gn.latexCall : "f(x)");
      const m = cleanNum(p.m);
      const b = cleanNum(p.b);
      if (m === 0) {
        return String.raw`${lhs} = ${ltx("b")}`;
      }
      const slopeTerm = ltx("m", { coeffFor: "x" });
      const interceptTerm = b === 0 ? "" : ` ${b >= 0 ? "+" : "-"} ${ltx("b", { abs: true })}`;
      return String.raw`${lhs} = ${slopeTerm}${interceptTerm}`;
    },
    getLiveDetailItems(p) {
      const fix = (n, d) => (window.formatLabFixed ? window.formatLabFixed(n, d === undefined ? 2 : d) : Number(n).toFixed(d === undefined ? 2 : d));
      const live = (key, d, opts) => (window.formatLabLiveVal ? window.formatLabLiveVal(p, key, d, opts) : fix(p[key], d));
      const ang = getLineAngleState(p);
      const degLive = ang.unit === "deg" && window.getLabParamFraction && window.getLabParamFraction(p, "phi") && window.formatLabLiveVal
        ? window.formatLabLiveVal(p, "phi", 1)
        : fix(ang.deg, 1);

      if (this.isVerticalCurve(p)) {
        const vx = this.getVerticalX(p);
        const onYAxis = Math.abs(vx) < 1e-6;
        return [
          { id: "slope", plottable: false, html: window.t("math.verticalLineSlope") },
          { id: "angle", plottable: true, defaultVisible: true, html: window.t("math.inclinationAngle", { deg: degLive, rad: fix(ang.rad, 3) }) },
          { id: "yIntercept", plottable: false, html: onYAxis ? window.t("math.yInterceptAll") : window.t("math.noYIntercept") },
          { id: "xIntercept", plottable: true, defaultVisible: false, html: window.t("math.xIntercept", { x: fix(vx) }) }
        ];
      }

      const hasSlopeXInt = Math.abs(p.m) >= 1e-6;
      let xIntText = window.t("math.noXIntercept");
      if (hasSlopeXInt) {
        const xIntVal = Math.abs(p.m - 1) < 1e-9
          ? live("b", 2, { negate: true })
          : Math.abs(p.m + 1) < 1e-9
          ? live("b", 2)
          : fix(-p.b / p.m);
        xIntText = window.t("math.xIntercept", { x: xIntVal });
      } else if (Math.abs(p.b) < 1e-6) {
        xIntText = window.t("math.xInterceptAll");
      }
      const trend = p.m > 1e-6
        ? window.t("math.strictlyIncreasing")
        : p.m < -1e-6
        ? window.t("math.strictlyDecreasing")
        : window.t("math.constantHorizontal");
      return [
        { id: "slope", plottable: true, defaultVisible: true, html: window.t("math.slopeTangent", { m: live("m") }) },
        { id: "angle", plottable: true, defaultVisible: true, html: window.t("math.inclinationAngle", { deg: degLive, rad: fix(ang.rad, 3) }) },
        { id: "yIntercept", plottable: true, defaultVisible: true, html: window.t("math.yIntercept", { y: live("b") }) },
        { id: "xIntercept", plottable: hasSlopeXInt, defaultVisible: false, html: xIntText },
        { id: "monotonicity", plottable: false, html: trend }
      ];
    },
    getLiveValuesHTML(p) {
      return this.getLiveDetailItems(p).map(item => item.html).join("<br>");
    },
    getDefaultTrackerX(p) {
      if (this.isVerticalCurve(p)) return this.getVerticalX(p);
      return Number.isFinite(Number(p && p._gizmoAnchorX)) ? Number(p._gizmoAnchorX) : 0;
    },
    clampTrackerX(x, p) {
      if (this.isVerticalCurve(p)) return this.getVerticalX(p);
      return Number.isFinite(x) ? x : 0;
    },
    validateTrackerX(x, p) {
      if (!Number.isFinite(x)) return { valid: false };
      if (this.isVerticalCurve(p)) {
        const vx = this.getVerticalX(p);
        return Math.abs(x - vx) <= 1e-4 ? { valid: true, x: vx } : { valid: false };
      }
      return { valid: true, x };
    },
    solveXForY(y, p, currentX) {
      if (!Number.isFinite(y)) return { valid: false };
      if (this.isVerticalCurve(p)) {
        return { valid: true, x: this.getVerticalX(p) };
      }
      if (Math.abs(p.m) < 1e-9) {
        return Math.abs(y - p.b) <= 1e-6
          ? { valid: true, x: Number.isFinite(currentX) ? currentX : 0 }
          : { valid: false };
      }
      return { valid: true, x: (y - p.b) / p.m };
    },
    transformTrackerX(x, prevP, nextP) {
      if (this.isVerticalCurve(nextP)) return this.getVerticalX(nextP);
      const prevAx = Number.isFinite(Number(prevP && prevP._gizmoAnchorX))
        ? Number(prevP._gizmoAnchorX)
        : 0;
      const nextAx = Number.isFinite(Number(nextP && nextP._gizmoAnchorX))
        ? Number(nextP._gizmoAnchorX)
        : 0;
      const prevX = Number.isFinite(x) ? x : prevAx;
      return prevX + (nextAx - prevAx);
    },
    evaluateAtX(x, p) {
      if (this.isVerticalCurve(p)) return NaN;
      return p.m * x + p.b;
    },
    getTransformGizmo(p) {
      const fix = (n, d) => (window.formatLabFixed ? window.formatLabFixed(n, d === undefined ? 2 : d) : Number(n).toFixed(d === undefined ? 2 : d));
      const cVal = (key, d, opts) => (window.formatLabCanvasVal ? window.formatLabCanvasVal(p, key, d, opts) : fix(p[key], d));
      const utils = window.LabCore && window.LabCore.utils;
      const ang = getLineAngleState(p);
      const phiTokens = utils && typeof utils.getAngleBadgeTokens === "function"
        ? utils.getAngleBadgeTokens(p, "phi", "φ", "angleUnit")
        : ["φ = ", fix(ang.deg, 1), "°"];
      const phiCore = phiTokens.slice(1);

      if (this.isVerticalCurve(p)) {
        const ax = this.getVerticalX(p);
        const ay = Number.isFinite(Number(p && p._gizmoAnchorY)) ? Number(p._gizmoAnchorY) : 0;
        return {
          anchor: { x: ax, y: ay },
          controls: [
            { id: "anchor", kind: "anchor", readout: ["(", fix(ax), "; ", fix(ay), ")"] },
            { id: "shiftX", kind: "shiftX", readout: ["x = ", fix(ax)] },
            { id: "shiftY", kind: "shiftY", readout: ["y = ", fix(ay)] },
            {
              id: "rotate",
              kind: "rotate",
              pivotX: ax,
              pivotY: ay,
              angleRad: ang.rad,
              radiusPx: 72,
              showAngleFromZero: true,
              readout: phiTokens
            }
          ]
        };
      }

      const ax = Number.isFinite(Number(p && p._gizmoAnchorX)) ? Number(p._gizmoAnchorX) : 0;
      const ay = p.m * ax + p.b;
      const ayTok = Math.abs(ax) < 1e-9 ? cVal("b", 2) : fix(ay);
      return {
        anchor: { x: ax, y: ay },
        controls: [
          { id: "anchor", kind: "anchor", readout: ["(", fix(ax), "; ", ayTok, ")"] },
          { id: "shiftX", kind: "shiftX", readout: ["x = ", fix(ax), " | b = ", cVal("b", 2)] },
          { id: "shiftY", kind: "shiftY", readout: ["b = ", cVal("b", 2)] },
          { id: "stretchY", kind: "stretchY", offsetX: -44, offsetY: 0, readout: ["m = tan(φ) = ", cVal("m", 2), " (", ...phiCore, ")"] },
          {
            id: "rotate",
            kind: "rotate",
            pivotX: ax,
            pivotY: ay,
            angleRad: ang.rad,
            radiusPx: 72,
            showAngleFromZero: true,
            readout: [...phiTokens, " | m = tan(φ) = ", cVal("m", 2)]
          }
        ]
      };
    },
    applyTransformGizmo(handleId, info, p) {
      const wasVert = Boolean(info.startParams && info.startParams._isVertical);
      const startXA = wasVert
        ? (Number.isFinite(Number(info.startParams._verticalX)) ? Number(info.startParams._verticalX) : 0)
        : (Number.isFinite(Number(info.startParams._gizmoAnchorX)) ? Number(info.startParams._gizmoAnchorX) : 0);
      const startM = Number(info.startParams.m) || 0;
      const startB = Number(info.startParams.b) || 0;
      const startYA = wasVert
        ? (Number.isFinite(Number(info.startParams._gizmoAnchorY)) ? Number(info.startParams._gizmoAnchorY) : 0)
        : startM * startXA + startB;

      if (this.isVerticalCurve(p)) {
        if (handleId === "anchor") {
          const nextXA = info.snapShiftX(startXA + info.dxWorld);
          const nextYA = info.snapShiftY(startYA + info.dyWorld);
          p._verticalX = nextXA;
          p._gizmoAnchorX = nextXA;
          p._gizmoAnchorY = nextYA;
          return { paramsChanged: true };
        }
        if (handleId === "shiftX") {
          const nextXA = info.snapShiftX(startXA + info.dxWorld);
          p._verticalX = nextXA;
          p._gizmoAnchorX = nextXA;
          return { paramsChanged: true };
        }
        if (handleId === "shiftY") {
          const nextYA = info.snapShiftY(startYA + info.dyWorld);
          p._gizmoAnchorY = nextYA;
          return { paramsChanged: true };
        }
      }

      if (handleId === "anchor") {
        const nextXA = info.snapShiftX(startXA + info.dxWorld);
        const nextYA = info.snapShiftY(startYA + info.dyWorld);
        p._gizmoAnchorX = nextXA;
        p._gizmoAnchorY = nextYA;
        p.b = cleanB(nextYA - startM * nextXA);
        return { paramsChanged: true };
      }
      if (handleId === "shiftX") {
        const nextXA = info.snapShiftX(startXA + info.dxWorld);
        p._gizmoAnchorX = nextXA;
        p.b = cleanB(startYA - startM * nextXA);
        return { paramsChanged: true };
      }
      if (handleId === "shiftY") {
        p._gizmoAnchorX = startXA;
        if (info.snapToGrid) {
          const nextYA = info.snapGridY(startYA + info.dyWorld);
          p._gizmoAnchorY = nextYA;
          p.b = cleanB(nextYA - startM * startXA);
        } else {
          p.b = info.snapCoord(startB + info.dyWorld);
          p._gizmoAnchorY = cleanB(startM * startXA + p.b);
        }
        return { paramsChanged: true };
      }
      if (handleId === "stretchY") {
        p.m = info.snapCoord(startM + info.dyPx / 45, 0.1);
        syncFromSlope(p);
        p._gizmoAnchorX = startXA;
        p.b = cleanB(startYA - p.m * startXA);
        return { paramsChanged: true };
      }
      if (handleId === "rotate") {
        const unit = getAngleUnit(p);
        const rawRad = Number.isFinite(info.angleRad)
          ? info.angleRad
          : Math.atan2(info.worldY - startYA, info.worldX - startXA);
        let deg = (rawRad * 180) / Math.PI;
        const degStep = info.zoom >= 8 ? 0.1 : info.zoom >= 3 ? 0.5 : 1;
        deg = info.snapCoord(deg, degStep);
        const nearestRight = Math.round((deg - 90) / 180) * 180 + 90;

        if (p._allowVertical) {
          if (Math.abs(deg - nearestRight) <= 1.25) {
            deg = nearestRight;
          }
        } else if (Math.abs(Math.cos((deg * Math.PI) / 180)) < 2e-3) {
          const prevDeg = radToAngle(angleToRad(Number(p._lastPhi) || 0, unit), "deg");
          deg = nearestRight + (deg >= prevDeg ? 0.2 : -0.2);
        }

        p.phi = unit === "rad"
          ? Number(((deg * Math.PI) / 180).toFixed(4))
          : Number(deg.toFixed(2));
        p._verticalX = startXA;
        p._gizmoAnchorX = startXA;
        p._gizmoAnchorY = startYA;
        p._dragDecimalMode = true;
        syncFromAngle(p);
        if (!p._isVertical) {
          p._gizmoAnchorX = startXA;
          p.b = cleanB(startYA - p.m * startXA);
        }
        return { paramsChanged: true };
      }
      return { paramsChanged: false };
    },
    resetTransformAnchor(p) {
      p.b = 0;
      p._gizmoAnchorX = 0;
      p._gizmoAnchorY = 0;
      p._verticalX = 0;
      return { paramsChanged: true };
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
      const isHovered = Boolean(options && options.isHovered);
      const isDragging = Boolean(options && options.isDragging);
      const fallbackDefault = typeof this.getDefaultColor === "function"
        ? this.getDefaultColor(p && p._allowVertical ? { formulaStyle: "equation" } : null)
        : this.defaultColor;
      const plotColor = (p && p.plotColor) || fallbackDefault;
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
      const tc = window.getLabThemeColors();
      const utils = window.LabCore && window.LabCore.utils;
      const fix = (n) => (window.formatLabFixed ? window.formatLabFixed(n, 2) : Number(n).toFixed(2));
      const ang = getLineAngleState(p);
      const showAngle = isDetailVis("angle", true);
      const showXInt = isDetailVis("xIntercept", false);
      const phiBadgeTokens = utils && typeof utils.getAngleBadgeTokens === "function"
        ? utils.getAngleBadgeTokens(p, "phi", "φ", "angleUnit")
        : ["φ = ", fix(ang.deg), "°"];

      if (this.isVerticalCurve(p)) {
        const vx = this.getVerticalX(p);
        const vxPx = cx + vx * scale;
        const ty = Number.isFinite(options && options.trackerY)
          ? options.trackerY
          : (Number.isFinite(Number(p && p._gizmoAnchorY)) ? Number(p._gizmoAnchorY) : 0);

        ctx.save();
        ctx.strokeStyle = plotColor;
        ctx.lineWidth = isActive ? 3 : 2.5;
        ctx.globalAlpha = isActive ? 1 : 0.82;
        ctx.beginPath();
        ctx.moveTo(vxPx, 0);
        ctx.lineTo(vxPx, height);
        ctx.stroke();
        ctx.restore();

        if (showAngle && vxPx >= -40 && vxPx <= width + 40 && cy >= -40 && cy <= height + 40) {
          if (canvasEngine && typeof canvasEngine.renderContinuousAngleArc === "function") {
            canvasEngine.renderContinuousAngleArc(ctx, width, height, {
              pivotPx: vxPx,
              pivotPy: cy,
              rad: ang.rad,
              arcRadius: 28,
              drawRefRay: false,
              color: tc.accentPoint || plotColor,
              labelTokens: phiBadgeTokens
            });
          }
        }

        if (showXInt && canvasEngine && typeof canvasEngine.renderKeyMarker === "function") {
          canvasEngine.renderKeyMarker(ctx, width, height, {
            x: vx,
            y: 0,
            label: `(${fix(vx)}; 0)`,
            color: tc.accentPoint || plotColor,
            align: "center",
            valign: "below",
            view
          });
        }

        if (window.renderCurvePoint) {
          window.renderCurvePoint(ctx, width, height, {
            x: vx,
            y: ty,
            color: plotColor,
            isActive,
            isHovered,
            isDragging,
            isLabelHovered: Boolean(options && options.isLabelHovered),
            hideLabel: Boolean(options && options.hideLabel),
            tabIndex: options && options.tabIndex,
            view
          });
        }

        if (options && options.graphName && canvasEngine && canvasEngine.renderGraphNameSign) {
          const tabIdx = Number.isFinite(options.tabIndex) ? options.tabIndex : 0;
          const fracs = [0.24, 0.76, 0.38, 0.62, 0.16, 0.84];
          const pyPoint = cy - ty * scale;
          let signPy = height * fracs[Math.abs(tabIdx) % fracs.length];
          if (Math.abs(signPy - pyPoint) < 36) {
            signPy = pyPoint > height * 0.5 ? height * 0.25 : height * 0.75;
          }
          if (vxPx >= 12 && vxPx <= width - 12) {
            canvasEngine.renderGraphNameSign(ctx, width, height, {
              px: vxPx,
              py: signPy,
              text: options.graphName.canvasText,
              color: plotColor,
              isActive,
              align: vxPx > width * 0.7 ? "left" : "right",
              valign: "middle",
              anchorRadius: 6
            });
          }
        }

        return window.t("math.pointReadout", { x: fix(vx), y: fix(ty) });
      }

      const x0 = (0 - cx) / scale;
      const x1 = (width - cx) / scale;
      const py0 = cy - this.evaluateAtX(x0, p) * scale;
      const py1 = cy - this.evaluateAtX(x1, p) * scale;

      ctx.save();
      ctx.strokeStyle = plotColor;
      ctx.lineWidth = isActive ? 3 : 2.5;
      ctx.globalAlpha = isActive ? 1 : 0.82;
      ctx.beginPath();
      ctx.moveTo(0, py0);
      ctx.lineTo(width, py1);
      ctx.stroke();
      ctx.restore();

      const tx = this.clampTrackerX(
        options && options.trackerX !== undefined ? options.trackerX : this.getDefaultTrackerX(p),
        p
      );
      const ty = this.evaluateAtX(tx, p);

      const showSlope = isDetailVis("slope", true);
      const showYInt = isDetailVis("yIntercept", true);

      // Slope rise/run triangle at tracker/anchor
      if (showSlope) {
        const ax = Number.isFinite(Number(p && p._gizmoAnchorX)) ? Number(p._gizmoAnchorX) : 0;
        const ay = p.m * ax + p.b;
        const p0x = cx + ax * scale;
        const p0y = cy - ay * scale;
        const p1x = cx + (ax + 1) * scale;
        const p1y = p0y;
        const p2y = cy - (ay + p.m) * scale;
        const slopeColor = window.pickLabDetailColors
          ? window.pickLabDetailColors(plotColor, 1)[0]
          : (tc.detailPrimary || tc.accentPoint || plotColor);
        ctx.save();
        ctx.strokeStyle = slopeColor;
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(p0x, p0y);
        ctx.lineTo(p1x, p1y);
        ctx.lineTo(p1x, p2y);
        ctx.stroke();
        ctx.restore();

        if (canvasEngine && typeof canvasEngine.drawTokenBadge === "function") {
          const mTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "m", 2) : fix(p.m);
          if (Math.abs(p.m) >= 1e-6) {
            canvasEngine.drawTokenBadge(ctx, width, height, p1x, (p1y + p2y) / 2, ["m = ", mTok], slopeColor, {
              align: "right",
              valign: "middle",
              anchorRadius: 5
            });
          } else {
            canvasEngine.drawTokenBadge(ctx, width, height, (p0x + p1x) / 2, p0y, ["m = ", mTok], slopeColor, {
              align: "center",
              valign: "below",
              anchorRadius: 5
            });
          }
        }
      }

      // Inclination angle arc at x-intercept (or at (0; b) when horizontal)
      if (showAngle) {
        const hasX = Math.abs(p.m) >= 1e-6;
        const vx = hasX ? -p.b / p.m : 0;
        const vy = hasX ? 0 : p.b;
        const vpx = cx + vx * scale;
        const vpy = cy - vy * scale;
        if (vpx >= -40 && vpx <= width + 40 && vpy >= -40 && vpy <= height + 40) {
          if (canvasEngine && typeof canvasEngine.renderContinuousAngleArc === "function") {
            canvasEngine.renderContinuousAngleArc(ctx, width, height, {
              pivotPx: vpx,
              pivotPy: vpy,
              rad: ang.rad,
              arcRadius: 30,
              drawRefRay: !hasX,
              refLength: 40,
              color: tc.accentPoint || plotColor,
              labelTokens: phiBadgeTokens
            });
          }
        }
      }

      // y-intercept & x-intercept markers
      if (canvasEngine && typeof canvasEngine.renderKeyMarker === "function") {
        if (showYInt) {
          const bTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "b", 2) : fix(p.b);
          canvasEngine.renderKeyMarker(ctx, width, height, {
            x: 0,
            y: p.b,
            label: ["(0; ", bTok, ")"],
            color: tc.accentPoint || plotColor,
            align: "left",
            valign: "above",
            view
          });
        }
        if (showXInt && Math.abs(p.m) >= 1e-6) {
          const xi = -p.b / p.m;
          canvasEngine.renderKeyMarker(ctx, width, height, {
            x: xi,
            y: 0,
            label: `(${fix(xi)}; 0)`,
            color: tc.accentPoint || plotColor,
            align: "center",
            valign: "below",
            view
          });
        }
      }

      if (window.renderCurvePoint) {
        window.renderCurvePoint(ctx, width, height, {
          x: tx,
          y: ty,
          color: plotColor,
          isActive,
          isHovered,
          isDragging,
          isLabelHovered: Boolean(options && options.isLabelHovered),
          hideLabel: Boolean(options && options.hideLabel),
          tabIndex: options && options.tabIndex,
          view
        });
      }

      if (options && options.graphName && canvasEngine && canvasEngine.renderGraphNameSign) {
        let signAnchor = canvasEngine.findCurveSignAnchor(this, p, width, height, view, {
          tabIndex: options.tabIndex,
          trackerX: tx,
          trackerY: ty
        });
        if (!signAnchor && Math.abs(p.m) > 1e-6) {
          const midPy = height * 0.45;
          const midY = (cy - midPy) / scale;
          const midX = (midY - p.b) / p.m;
          const midPx = cx + midX * scale;
          if (midPx >= 20 && midPx <= width - 20) {
            signAnchor = {
              px: midPx,
              py: midPy,
              align: midPx > width * 0.7 ? "left" : "right",
              valign: "above"
            };
          }
        }
        if (signAnchor) {
          canvasEngine.renderGraphNameSign(ctx, width, height, {
            px: signAnchor.px,
            py: signAnchor.py,
            text: options.graphName.canvasText,
            color: plotColor,
            isActive,
            align: signAnchor.align,
            valign: signAnchor.valign,
            anchorRadius: 5,
            drawLeader: true
          });
        }
      }

      return window.t("math.pointReadout", { x: fix(tx), y: fix(ty) });
    },
    render(ctx, width, height, p, _simState, view) {
      this.renderBackground(ctx, width, height, view);
      return this.renderCurve(ctx, width, height, p, {
        isActive: true,
        multi: false,
        view,
        trackerX: this.getDefaultTrackerX(p)
      });
    }
  });
})();
