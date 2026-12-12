window.registerTopic({
  id: "exponential-explorer",
  categoryKey: "expLog",
  category: "Mathematics • Exp & Log",
  title: "Exponential Function",
  genericFormula: String.raw`f(x) = a \cdot d^{x + b} + c`,
  description: "Adjust base d, stretch a, and shifts b and c to explore exponential growth, decay, and horizontal asymptotes.",
  animated: false,
  sliders: [
    { id: "d", label: "d - base", min: 0.2, max: 5, step: 0.05, default: 2, unit: "" },
    { id: "a", label: "a - vertical stretch", min: -4, max: 4, step: 0.1, default: 1, unit: "" },
    { id: "b", label: "b - horizontal shift", min: -8, max: 8, step: 0.1, default: 0, unit: "" },
    { id: "c", label: "c - vertical shift", min: -8, max: 8, step: 0.1, default: 0, unit: "" }
  ],
  onParamChange(p) {
    if (!Number.isFinite(p.d) || p.d <= 0) p.d = 0.1;
  },
  getFormulaLatex(p) {
    const fmt = (n) => {
      const clean = Number(Number(n).toPrecision(8));
      return clean === 0 ? 0 : clean;
    };
    const d = fmt(Math.max(1e-4, p.d));
    const a = fmt(p.a);
    const b = fmt(p.b);
    const c = fmt(p.c);

    const expStr = b === 0 ? "x" : `x ${b >= 0 ? "+" : "-"} ${fmt(Math.abs(b))}`;
    const coeffA = a === 1 ? "" : a === -1 ? "-" : `${a} \\cdot `;
    const outer = c === 0 ? "" : ` ${c >= 0 ? "+" : "-"} ${fmt(Math.abs(c))}`;
    return String.raw`f(x) = ${coeffA}${d}^{${expStr}}${outer}`;
  },
  getLiveValuesHTML(p) {
    const fix = (n) => (window.formatLabFixed ? window.formatLabFixed(n, 2) : Number(n).toFixed(2));
    const d = Math.max(1e-4, p.d);
    let behavior = window.t("math.expConstant");
    if (Math.abs(p.a) >= 1e-6 && Math.abs(d - 1) >= 1e-6) {
      const growing = (d > 1 && p.a > 0) || (d < 1 && p.a < 0);
      behavior = growing ? window.t("math.expGrowth") : window.t("math.expDecay");
    }
    const rangeText = p.a > 1e-6
      ? `(${fix(p.c)}, +∞)`
      : p.a < -1e-6
      ? `(-∞, ${fix(p.c)})`
      : `{${fix(p.c)}}`;

    let xIntText = window.t("math.noXIntercept");
    if (Math.abs(p.a) >= 1e-6 && Math.abs(d - 1) >= 1e-6 && -p.c / p.a > 1e-12) {
      const xInt = Math.log(-p.c / p.a) / Math.log(d) - p.b;
      xIntText = window.t("math.xIntercept", { x: fix(xInt) });
    }
    const yInt = p.a * Math.pow(d, p.b) + p.c;

    return `${window.t("math.horizontalAsymptote", { y: fix(p.c) })}<br>` +
           `${window.t("math.domain", { val: "(-∞, +∞)" })}<br>` +
           `${window.t("math.range", { val: rangeText })}<br>` +
           `${behavior}<br>` +
           `${xIntText}<br>` +
           `${window.t("math.yIntercept", { y: fix(yInt) })}`;
  },
  getDefaultTrackerX(p) {
    return -p.b;
  },
  clampTrackerX(x) {
    return Number.isFinite(x) ? x : 0;
  },
  validateTrackerX(x) {
    return Number.isFinite(x) ? { valid: true, x } : { valid: false };
  },
  solveXForY(y, p, currentX) {
    if (!Number.isFinite(y)) return { valid: false };
    const d = Math.max(1e-4, p.d);
    if (Math.abs(p.a) < 1e-9) {
      return Math.abs(y - p.c) <= 1e-6
        ? { valid: true, x: Number.isFinite(currentX) ? currentX : -p.b }
        : { valid: false };
    }
    if (Math.abs(d - 1) < 1e-9) {
      return Math.abs(y - (p.a + p.c)) <= 1e-6
        ? { valid: true, x: Number.isFinite(currentX) ? currentX : -p.b }
        : { valid: false };
    }
    const ratio = (y - p.c) / p.a;
    if (ratio <= 1e-12) return { valid: false };
    return { valid: true, x: Math.log(ratio) / Math.log(d) - p.b };
  },
  transformTrackerX(x, prevP, nextP) {
    const prevX = Number.isFinite(x) ? x : -prevP.b;
    return prevX + prevP.b - nextP.b;
  },
  evaluateAtX(x, p) {
    const d = Math.max(1e-4, p.d);
    return p.a * Math.pow(d, x + p.b) + p.c;
  },
  getTransformGizmo(p) {
    const fix = (n) => (window.formatLabFixed ? window.formatLabFixed(n, 2) : Number(n).toFixed(2));
    const ax = -p.b;
    const ay = p.c;
    return {
      anchor: { x: ax, y: ay },
      controls: [
        { id: "anchor", kind: "anchor", readout: `(${fix(ax)}; ${fix(ay)})` },
        { id: "shiftX", kind: "shiftX", readout: `b = ${fix(p.b)}` },
        { id: "shiftY", kind: "shiftY", readout: `c = ${fix(p.c)}` },
        { id: "stretchY", kind: "stretchY", offsetX: -44, offsetY: 0, readout: `a = ${fix(p.a)}` }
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
    const plotColor = p.plotColor || "#38bdf8";

    if (window.renderAsymptotes) {
      window.renderAsymptotes(ctx, width, height, view, { horizontal: [p.c] });
    }

    ctx.save();
    ctx.strokeStyle = plotColor;
    ctx.lineWidth = isActive ? 3 : 2.5;
    ctx.globalAlpha = isActive ? 1 : 0.82;
    ctx.beginPath();
    for (let px = 0; px <= width; px += 1.5) {
      const x = (px - cx) / scale;
      const y = this.evaluateAtX(x, p);
      const clampedY = Number.isFinite(y) ? y : (y > 0 ? 1e6 : -1e6);
      const py = Math.max(-10000, Math.min(height + 10000, cy - clampedY * scale));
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
