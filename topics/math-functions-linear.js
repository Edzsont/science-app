(function () {
  function cleanB(val) {
    const c = Number(Number(val).toFixed(4));
    return Object.is(c, -0) || Math.abs(c) < 1e-9 ? 0 : c;
  }

  function syncFromSlope(p) {
    const rawM = Number.isFinite(Number(p.m)) ? Number(p.m) : 0;
    p.m = Object.is(rawM, -0) || Math.abs(rawM) < 1e-12 ? 0 : Number(rawM.toPrecision(8));
    const deg = (Math.atan(p.m) * 180) / Math.PI;
    p.phi = Math.abs(deg) < 1e-9 ? 0 : Number(deg.toFixed(2));
    p._lastM = p.m;
    p._lastPhi = p.phi;
  }

  function syncFromAngle(p) {
    const rawPhi = Number.isFinite(Number(p.phi)) ? Number(p.phi) : 0;
    const clampedPhi = Math.max(-89.9, Math.min(89.9, rawPhi));
    p.phi = Math.abs(clampedPhi) < 1e-9 ? 0 : Number(clampedPhi.toFixed(2));
    const mVal = Math.tan((p.phi * Math.PI) / 180);
    p.m = Math.abs(mVal) < 1e-9 ? 0 : Number(mVal.toFixed(4));
    p._lastM = p.m;
    p._lastPhi = p.phi;
  }

  function syncCoupledParams(p) {
    if (!p) return;
    if (p._lastM === undefined) {
      syncFromSlope(p);
      return;
    }
    const mChanged = Math.abs((Number(p.m) || 0) - p._lastM) > 1e-9;
    const phiChanged = Math.abs((Number(p.phi) || 0) - p._lastPhi) > 1e-9;
    if (mChanged) {
      syncFromSlope(p);
    } else if (phiChanged) {
      syncFromAngle(p);
    }
  }

  window.registerTopic({
    id: "linear-explorer",
    categoryKey: "algebra",
    category: "Mathematics • Algebra",
    title: "Linear Function",
    genericFormula: String.raw`f(x) = mx + b`,
    description: "Adjust slope m = tan(φ), angle φ, and y-intercept b to explore f(x) = mx + b, rate of change, intercepts, and monotonicity.",
    animated: false,
    sliders: [
      { id: "m", label: "m - slope", min: -10, max: 10, step: 0.1, default: 1, unit: "" },
      { id: "phi", label: "φ - slope angle", min: -85, max: 85, step: 0.5, default: 45, strictMin: -89.9, strictMax: 89.9, unit: "°" },
      { id: "b", label: "b - y-intercept", min: -10, max: 10, step: 0.1, default: 0, unit: "" }
    ],
    onParamChange(p) {
      syncCoupledParams(p);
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
      const fmt = (n) => {
        const clean = Number(Number(n).toPrecision(8));
        return clean === 0 ? 0 : clean;
      };
      const ltx = (key, opts) => (window.formatLabLatexVal ? window.formatLabLatexVal(p, key, opts) : String(fmt(p[key])));
      const gn = context && context.graphName;
      const isEq = Boolean(context && context.formulaStyle === "equation");
      const lhs = isEq
        ? `${gn && gn.latexPrefix ? gn.latexPrefix : ""}y`
        : (gn && gn.latexCall ? gn.latexCall : "f(x)");
      const m = fmt(p.m);
      const b = fmt(p.b);
      if (m === 0) {
        return String.raw`${lhs} = ${ltx("b")}`;
      }
      const slopeTerm = ltx("m", { coeffFor: "x" });
      const interceptTerm = b === 0 ? "" : ` ${b >= 0 ? "+" : "-"} ${ltx("b", { abs: true })}`;
      return String.raw`${lhs} = ${slopeTerm}${interceptTerm}`;
    },
    getLiveValuesHTML(p) {
      const fix = (n, d) => (window.formatLabFixed ? window.formatLabFixed(n, d === undefined ? 2 : d) : Number(n).toFixed(d === undefined ? 2 : d));
      const live = (key, d, opts) => (window.formatLabLiveVal ? window.formatLabLiveVal(p, key, d, opts) : fix(p[key], d));
      const rad = Math.atan(p.m);
      const deg = Number.isFinite(Number(p.phi)) ? Number(p.phi) : (rad * 180) / Math.PI;
      let xIntText = window.t("math.noXIntercept");
      if (Math.abs(p.m) >= 1e-6) {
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
      return `${window.t("math.slopeTangent", { m: live("m") })}<br>` +
             `${window.t("math.inclinationAngle", { deg: live("phi", 1), rad: fix(rad, 3) })}<br>` +
             `${window.t("math.yIntercept", { y: live("b") })}<br>` +
             `${xIntText}<br>` +
             `${trend}`;
    },
    getDefaultTrackerX(p) {
      return Number.isFinite(Number(p && p._gizmoAnchorX)) ? Number(p._gizmoAnchorX) : 0;
    },
    clampTrackerX(x) {
      return Number.isFinite(x) ? x : 0;
    },
    validateTrackerX(x) {
      return Number.isFinite(x) ? { valid: true, x } : { valid: false };
    },
    solveXForY(y, p, currentX) {
      if (!Number.isFinite(y)) return { valid: false };
      if (Math.abs(p.m) < 1e-9) {
        return Math.abs(y - p.b) <= 1e-6
          ? { valid: true, x: Number.isFinite(currentX) ? currentX : 0 }
          : { valid: false };
      }
      return { valid: true, x: (y - p.b) / p.m };
    },
    transformTrackerX(x, prevP, nextP) {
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
      return p.m * x + p.b;
    },
    getTransformGizmo(p) {
      const fix = (n, d) => (window.formatLabFixed ? window.formatLabFixed(n, d === undefined ? 2 : d) : Number(n).toFixed(d === undefined ? 2 : d));
      const cVal = (key, d, opts) => (window.formatLabCanvasVal ? window.formatLabCanvasVal(p, key, d, opts) : fix(p[key], d));
      const ax = Number.isFinite(Number(p && p._gizmoAnchorX)) ? Number(p._gizmoAnchorX) : 0;
      const ay = p.m * ax + p.b;
      const angleRad = Math.atan(p.m);
      const deg = Number.isFinite(Number(p && p.phi)) ? Number(p.phi) : (angleRad * 180) / Math.PI;
      const ayTok = Math.abs(ax) < 1e-9 ? cVal("b", 2) : fix(ay);
      return {
        anchor: { x: ax, y: ay },
        controls: [
          { id: "anchor", kind: "anchor", readout: ["(", fix(ax), "; ", ayTok, ")"] },
          { id: "shiftX", kind: "shiftX", readout: ["x = ", fix(ax), " | b = ", cVal("b", 2)] },
          { id: "shiftY", kind: "shiftY", readout: ["b = ", cVal("b", 2)] },
          { id: "stretchY", kind: "stretchY", offsetX: -44, offsetY: 0, readout: ["m = tan(φ) = ", cVal("m", 2), " (", cVal("phi", 1), "°)"] },
          {
            id: "rotate",
            kind: "rotate",
            pivotX: ax,
            pivotY: ay,
            angleRad,
            radiusPx: 72,
            showAngleFromZero: true,
            readout: ["φ = ", cVal("phi", 1), "° | m = tan(φ) = ", cVal("m", 2)]
          }
        ]
      };
    },
    applyTransformGizmo(handleId, info, p) {
      const startXA = Number.isFinite(Number(info.startParams._gizmoAnchorX))
        ? Number(info.startParams._gizmoAnchorX)
        : 0;
      const startM = Number(info.startParams.m) || 0;
      const startB = Number(info.startParams.b) || 0;
      const startYA = startM * startXA + startB;

      if (handleId === "anchor") {
        const nextXA = info.snapShiftX(startXA + info.dxWorld);
        const nextYA = info.snapShiftY(startYA + info.dyWorld);
        p._gizmoAnchorX = nextXA;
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
          p.b = cleanB(nextYA - startM * startXA);
        } else {
          p.b = info.snapCoord(startB + info.dyWorld);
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
        const dx = info.worldX - startXA;
        const dy = info.worldY - startYA;
        if (Math.hypot(dx, dy) < 1e-6) return { paramsChanged: false };
        let rad = Math.atan2(dy, dx);
        if (rad > Math.PI / 2) rad -= Math.PI;
        else if (rad < -Math.PI / 2) rad += Math.PI;
        let deg = (rad * 180) / Math.PI;
        deg = Math.max(-85, Math.min(85, deg));
        const degStep = info.zoom >= 8 ? 0.1 : info.zoom >= 3 ? 0.5 : 1;
        p.phi = info.snapCoord(deg, degStep);
        syncFromAngle(p);
        p._gizmoAnchorX = startXA;
        p.b = cleanB(startYA - p.m * startXA);
        return { paramsChanged: true };
      }
      return { paramsChanged: false };
    },
    resetTransformAnchor(p) {
      p.b = 0;
      p._gizmoAnchorX = 0;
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
      const plotColor = (p && p.plotColor) || this.defaultColor;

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
        options && options.trackerX !== undefined ? options.trackerX : this.getDefaultTrackerX(p)
      );
      const ty = this.evaluateAtX(tx, p);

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

      if (options && options.graphName && window.LabCore && window.LabCore.canvas && window.LabCore.canvas.renderGraphNameSign) {
        let signAnchor = window.LabCore.canvas.findCurveSignAnchor(this, p, width, height, view, {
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
          window.LabCore.canvas.renderGraphNameSign(ctx, width, height, {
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

      const fix = (n) => (window.formatLabFixed ? window.formatLabFixed(n, 2) : Number(n).toFixed(2));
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
