window.registerTopic({
  id: "reciprocal-explorer",
  categoryKey: "algebra",
  category: "Mathematics • Algebra",
  title: "Reciprocal (1/x)",
  get defaultColor() {
    return window.getLabThemeColors().presetPlots[2];
  },
  genericFormula: String.raw`f(x) = \frac{a}{x + b} + c`,
  description: "Adjust numerator scale a and shifts b and c to explore hyperbola branches, asymptotes, and excluded domain/range values.",
  animated: false,
  sliders: [
    { id: "a", label: "a - vertical stretch", min: -6, max: 6, step: 0.1, default: 1, unit: "" },
    { id: "b", label: "b - horizontal shift", min: -8, max: 8, step: 0.1, default: 0, unit: "" },
    { id: "c", label: "c - vertical shift", min: -8, max: 8, step: 0.1, default: 0, unit: "" }
  ],
  getGenericFormulaLatex(_p, context) {
    const fnCall = context && context.graphName && context.graphName.latexCall ? context.graphName.latexCall : "f(x)";
    return String.raw`${fnCall} = \frac{a}{x + b} + c`;
  },
  getFormulaLatex(p, context) {
    const fmt = (n) => {
      const clean = Number(Number(n).toPrecision(8));
      return clean === 0 ? 0 : clean;
    };
    const ltx = (key, opts) => (window.formatLabLatexVal ? window.formatLabLatexVal(p, key, opts) : String(fmt(p[key])));
    const fnCall = context && context.graphName && context.graphName.latexCall ? context.graphName.latexCall : "f(x)";
    const a = fmt(p.a);
    const b = fmt(p.b);
    const c = fmt(p.c);
    if (a === 0) {
      return String.raw`${fnCall} = ${ltx("c")}`;
    }
    const signStr = a < 0 ? "-" : "";
    const denom = b === 0 ? "x" : `x ${b >= 0 ? "+" : "-"} ${ltx("b", { abs: true })}`;
    const outer = c === 0 ? "" : ` ${c >= 0 ? "+" : "-"} ${ltx("c", { abs: true })}`;
    return String.raw`${fnCall} = ${signStr}\frac{${ltx("a", { abs: true })}}{${denom}}${outer}`;
  },
  getLiveDetailItems(p) {
    const fix = (n) => (window.formatLabFixed ? window.formatLabFixed(n, 2) : Number(n).toFixed(2));
    const live = (key, d, opts) => (window.formatLabLiveVal ? window.formatLabLiveVal(p, key, d, opts) : fix(p[key]));
    const vxHtml = live("b", 2, { negate: true });
    const hyHtml = live("c", 2);
    if (Math.abs(p.a) < 1e-6) {
      return [
        { id: "degenerate", plottable: false, html: window.t("math.degenerateLine", { vx: vxHtml }) },
        { id: "constY", plottable: false, html: `y = ${hyHtml}` }
      ];
    }
    const hasXInt = Math.abs(p.c) >= 1e-6;
    const xInt = hasXInt
      ? window.t("math.xIntercept", { x: fix(-p.a / p.c - p.b) })
      : window.t("math.noXIntHorizAsym");
    const hasYInt = Math.abs(p.b) >= 1e-6;
    const yInt = hasYInt
      ? window.t("math.yIntercept", { y: fix(p.a / p.b + p.c) })
      : window.t("math.noYIntVertAsym");
    return [
      { id: "vertAsymptote", plottable: true, defaultVisible: true, html: window.t("math.verticalAsymptote", { x: vxHtml }) },
      { id: "horizAsymptote", plottable: true, defaultVisible: true, html: window.t("math.horizontalAsymptote", { y: hyHtml }) },
      { id: "domain", plottable: false, html: window.t("math.domain", { val: `x ≠ ${vxHtml}` }) },
      { id: "range", plottable: false, html: window.t("math.range", { val: `y ≠ ${hyHtml}` }) },
      { id: "xIntercept", plottable: hasXInt, defaultVisible: false, html: xInt },
      { id: "yIntercept", plottable: hasYInt, defaultVisible: false, html: yInt }
    ];
  },
  getLiveValuesHTML(p) {
    return this.getLiveDetailItems(p).map(item => item.html).join("<br>");
  },
  getDefaultTrackerX(p) {
    return 1 - p.b;
  },
  clampTrackerX(x, p) {
    if (!Number.isFinite(x)) return 1 - p.b;
    const dx = x + p.b;
    if (Math.abs(dx) < 1e-4) {
      return -p.b + (dx >= 0 ? 1e-4 : -1e-4);
    }
    return x;
  },
  validateTrackerX(x, p) {
    if (!Number.isFinite(x) || Math.abs(x + p.b) < 1e-6) {
      return { valid: false };
    }
    return { valid: true, x };
  },
  solveXForY(y, p, currentX) {
    if (!Number.isFinite(y)) return { valid: false };
    if (Math.abs(p.a) < 1e-9) {
      if (Math.abs(y - p.c) <= 1e-6) {
        return { valid: true, x: Number.isFinite(currentX) ? this.clampTrackerX(currentX, p) : 1 - p.b };
      }
      return { valid: false };
    }
    if (Math.abs(y - p.c) < 1e-7) {
      return { valid: false };
    }
    return { valid: true, x: p.a / (y - p.c) - p.b };
  },
  transformTrackerX(x, prevP, nextP) {
    const prevX = Number.isFinite(x) ? x : 1 - prevP.b;
    return this.clampTrackerX(prevX + prevP.b - nextP.b, nextP);
  },
  evaluateAtX(x, p) {
    if (p.a === 0) return p.c;
    const dx = x + p.b;
    if (Math.abs(dx) < 1e-6) return p.c;
    return p.a / dx + p.c;
  },
  getTransformGizmo(p) {
    const fix = (n) => (window.formatLabFixed ? window.formatLabFixed(n, 2) : Number(n).toFixed(2));
    const cVal = (key, d, opts) => (window.formatLabCanvasVal ? window.formatLabCanvasVal(p, key, d, opts) : fix(p[key]));
    const ax = -p.b;
    const ay = p.c;
    return {
      anchor: { x: ax, y: ay },
      controls: [
        { id: "anchor", kind: "anchor", readout: ["(", cVal("b", 2, { negate: true }), "; ", cVal("c", 2), ")"] },
        { id: "shiftX", kind: "shiftX", readout: ["b = ", cVal("b", 2)] },
        { id: "shiftY", kind: "shiftY", readout: ["c = ", cVal("c", 2)] },
        { id: "stretchY", kind: "stretchY", offsetX: -44, offsetY: 0, readout: ["a = ", cVal("a", 2)] }
      ]
    };
  },
  applyTransformGizmo(handleId, info, p) {
    const startAx = -(Number(info.startParams.b) || 0);
    const startAy = Number(info.startParams.c) || 0;
    if (handleId === "anchor") {
      const nextAx = info.snapShiftX(startAx + info.dxWorld);
      p.b = nextAx === 0 ? 0 : Number((-nextAx).toFixed(6));
      p.c = info.snapShiftY(startAy + info.dyWorld);
      return { paramsChanged: true };
    }
    if (handleId === "shiftX") {
      const nextAx = info.snapShiftX(startAx + info.dxWorld);
      p.b = nextAx === 0 ? 0 : Number((-nextAx).toFixed(6));
      return { paramsChanged: true };
    }
    if (handleId === "shiftY") {
      p.c = info.snapShiftY(startAy + info.dyWorld);
      return { paramsChanged: true };
    }
    if (handleId === "stretchY") {
      p.a = info.snapCoord(info.startParams.a + info.dyPx / 45, 0.05);
      return { paramsChanged: true };
    }
    return { paramsChanged: false };
  },
  resetTransformAnchor(p) {
    p.b = 0;
    p.c = 0;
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
    const fix = (n) => (window.formatLabFixed ? window.formatLabFixed(n, 2) : Number(n).toFixed(2));
    const nonDegenerate = Math.abs(p.a) >= 1e-6;

    if (nonDegenerate && window.renderAsymptotes) {
      const asymCfg = {};
      if (isDetailVis("vertAsymptote", true)) asymCfg.vertical = [-p.b];
      if (isDetailVis("horizAsymptote", true)) asymCfg.horizontal = [p.c];
      if (asymCfg.vertical || asymCfg.horizontal) {
        window.renderAsymptotes(ctx, width, height, view, asymCfg);
      }
    }

    const asymPx = cx - p.b * scale;
    ctx.save();
    ctx.strokeStyle = plotColor;
    ctx.lineWidth = isActive ? 3 : 2.5;
    ctx.globalAlpha = isActive ? 1 : 0.82;
    ctx.beginPath();

    let started = false;
    let prevSign = 0;
    let prevPy = null;
    for (let px = 0; px <= width; px += 1.5) {
      const x = (px - cx) / scale;
      const dx = x + p.b;
      const sign = dx >= 0 ? 1 : -1;
      if (Math.abs(px - asymPx) < 0.75 || Math.abs(dx) < 1e-5) {
        started = false;
        prevSign = sign;
        prevPy = null;
        continue;
      }
      const y = p.a === 0 ? p.c : p.a / dx + p.c;
      const clampedY = Number.isFinite(y) ? y : (y > 0 ? 1e6 : -1e6);
      const py = Math.max(-10000, Math.min(height + 10000, cy - clampedY * scale));
      if (!started || (prevSign !== 0 && sign !== prevSign) || (prevPy !== null && Math.abs(py - prevPy) > height * 1.25)) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
      prevSign = sign;
      prevPy = py;
    }
    ctx.stroke();
    ctx.restore();

    if (nonDegenerate && canvasEngine && typeof canvasEngine.renderKeyMarker === "function") {
      if (isDetailVis("xIntercept", false) && Math.abs(p.c) >= 1e-6) {
        const xInt = -p.a / p.c - p.b;
        canvasEngine.renderKeyMarker(ctx, width, height, {
          x: xInt,
          y: 0,
          label: `(${fix(xInt)}; 0)`,
          color: tc.accentPoint || plotColor,
          align: "center",
          valign: "below",
          view
        });
      }
      if (isDetailVis("yIntercept", false) && Math.abs(p.b) >= 1e-6) {
        const yInt = p.a / p.b + p.c;
        canvasEngine.renderKeyMarker(ctx, width, height, {
          x: 0,
          y: yInt,
          label: `(0; ${fix(yInt)})`,
          color: tc.accentPoint || plotColor,
          align: "right",
          valign: "middle",
          view
        });
      }
    }

    const tx = this.clampTrackerX(
      options && options.trackerX !== undefined ? options.trackerX : this.getDefaultTrackerX(p),
      p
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
      const signAnchor = window.LabCore.canvas.findCurveSignAnchor(this, p, width, height, view, {
        tabIndex: options.tabIndex,
        trackerX: tx,
        trackerY: ty
      });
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

    return window.t("math.pointExcludingX", {
      x: fix(tx),
      y: fix(ty),
      vx: fix(-p.b)
    });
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
