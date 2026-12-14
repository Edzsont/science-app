window.registerTopic({
  id: "quadratic-explorer",
  categoryKey: "algebra",
  category: "Mathematics • Algebra",
  title: "Quadratic Function Explorer",
  genericFormula: String.raw`f(x) = a(x + b)^2 + c`,
  description: "Adjust parameters a, b, and c to explore f(x) = a(x + b)² + c, vertex shifts, vertical stretch, and reflections.",
  animated: false,
  sliders: [
    { id: "a", label: "a - vertical stretch", min: -3, max: 3, step: 0.05, default: 1, unit: "" },
    { id: "b", label: "b - horizontal shift", min: -8, max: 8, step: 0.1, default: 0, unit: "" },
    { id: "c", label: "c - vertical shift", min: -10, max: 10, step: 0.1, default: 0, unit: "" }
  ],
  getGenericFormulaLatex(_p, context) {
    const fnCall = context && context.graphName && context.graphName.latexCall ? context.graphName.latexCall : "f(x)";
    return String.raw`${fnCall} = a(x + b)^2 + c`;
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

    const coeffA = a === 1 ? "" : a === -1 ? "-" : ltx("a");
    const quadTerm = b === 0
      ? "x^2"
      : `(x ${b >= 0 ? "+" : "-"} ${ltx("b", { abs: true })})^2`;
    const outer = c === 0 ? "" : ` ${c >= 0 ? "+" : "-"} ${ltx("c", { abs: true })}`;
    return String.raw`${fnCall} = ${coeffA}${quadTerm}${outer}`;
  },
  getLiveValuesHTML(p) {
    const fix = (n) => (window.formatLabFixed ? window.formatLabFixed(n, 2) : Number(n).toFixed(2));
    const live = (key, d, opts) => (window.formatLabLiveVal ? window.formatLabLiveVal(p, key, d, opts) : fix(p[key]));
    const vx = -p.b;
    const vxHtml = live("b", 2, { negate: true });
    const vyHtml = live("c", 2);
    const yInt = p.a * p.b * p.b + p.c;
    const yIntHtml = Math.abs(p.b) < 1e-9 ? vyHtml : fix(yInt);

    if (Math.abs(p.a) < 1e-6) {
      const rootText = Math.abs(p.c) < 1e-6
        ? window.t("math.xInterceptsAll")
        : window.t("math.noRealRoots");
      return `${window.t("math.constantLineA0")}<br>` +
             `y = ${vyHtml}<br>` +
             `${rootText}<br>` +
             `${window.t("math.yIntercept", { y: vyHtml })}`;
    }

    const rhs = -p.c / p.a;
    let rootsText = window.t("math.noRealRoots");
    if (rhs > 1e-9) {
      const delta = Math.sqrt(rhs);
      const r1 = vx - delta;
      const r2 = vx + delta;
      rootsText = window.t("math.rootsTwo", { r1: fix(r1), r2: fix(r2) });
    } else if (Math.abs(rhs) <= 1e-9) {
      rootsText = window.t("math.doubleRoot", { x: vxHtml });
    }

    return `${window.t("math.vertex", { vx: vxHtml, vy: vyHtml })}<br>` +
           `${window.t("math.axisOfSymmetry", { vx: vxHtml })}<br>` +
           `${rootsText}<br>` +
           `${window.t("math.yIntercept", { y: yIntHtml })}`;
  },
  getDefaultTrackerX(p) {
    return -p.b;
  },
  clampTrackerX(x) {
    return Number.isFinite(x) ? x : 0;
  },
  validateTrackerX(x) {
    if (!Number.isFinite(x)) return { valid: false };
    return { valid: true, x };
  },
  solveXForY(y, p, currentX) {
    if (!Number.isFinite(y)) return { valid: false };
    if (Math.abs(p.a) < 1e-9) {
      if (Math.abs(y - p.c) <= 1e-6) {
        return { valid: true, x: Number.isFinite(currentX) ? currentX : -p.b };
      }
      return { valid: false };
    }
    const rhs = (y - p.c) / p.a;
    if (rhs < -1e-9) return { valid: false };
    const delta = Math.sqrt(Math.max(0, rhs));
    return { valid: true, x: -p.b + delta };
  },
  transformTrackerX(x, prevP, nextP) {
    const prevX = Number.isFinite(x) ? x : -prevP.b;
    return prevX + prevP.b - nextP.b;
  },
  evaluateAtX(x, p) {
    const dx = x + p.b;
    return p.a * dx * dx + p.c;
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
      p.a = info.snapCoord(info.startParams.a + info.dyPx / 50, 0.05);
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

    // Plot Parabola: f(x) = a(x + b)^2 + c
    ctx.save();
    ctx.strokeStyle = plotColor;
    ctx.lineWidth = isActive ? 3 : 2.5;
    ctx.globalAlpha = isActive ? 1 : 0.82;
    ctx.beginPath();
    for (let px = 0; px <= width; px += 2) {
      const x = (px - cx) / scale;
      const dx = x + p.b;
      const y = p.a * dx * dx + p.c;
      const py = Math.max(-10000, Math.min(height + 10000, cy - y * scale));
      if (px === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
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