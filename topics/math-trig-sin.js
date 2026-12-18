(function () {
  const T = window.TrigLabHelpers;

  window.registerTopic({
    id: "sin-explorer",
    categoryKey: "trigonometry",
    category: "Mathematics • Trigonometry",
    title: "Sine (sin)",
    get defaultColor() {
      return window.getLabThemeColors().presetPlots[0];
    },
    description: "Explore f(x) = A·sin(ωx + φ) + c (or 2πfx + φ) with amplitude A, frequency mode ω / f, phase φ, and vertical shift c.",
    animated: false,
    axisUnits: { x: "pi" },
    sliders: T.makeTrigSliders("A_amp"),
    onParamChange(p) {
      T.syncFreqMode(p);
    },
    getGenericFormulaLatex(p, context) {
      return T.getGenericWaveLatex(String.raw`\sin`, p, context);
    },
    getFormulaLatex(p, context) {
      return T.formatWaveLatex(String.raw`\sin`, p, context);
    },
    getLiveDetailItems(p) {
      const fix = (n) => (window.formatLabFixed ? window.formatLabFixed(n, 2) : Number(n).toFixed(2));
      const lv = (key, opts) => (window.formatLabLiveVal ? window.formatLabLiveVal(p, key, 2, opts) : fix(p[key]));
      const omega = T.getOmega(p);
      const amp = Math.abs(p.A);
      const ampLive = lv("A", { negate: Number(p.A) < 0 });
      const rangeStr = amp < 1e-9
        ? `[${lv("c")}, ${lv("c")}]`
        : `[${fix(p.c - amp)}, ${fix(p.c + amp)}]`;
      const hasOmega = Math.abs(omega) >= 1e-6;
      const periodText = hasOmega
        ? window.t("math.period", { T: fix((2 * Math.PI) / Math.abs(omega)) })
        : window.t("math.constantOmegaZero");
      return [
        { id: "amplitude", plottable: amp >= 1e-6, defaultVisible: true, html: window.t("math.amplitude", { val: ampLive }) },
        ...T.formatFreqDetailItems(p),
        { id: "period", plottable: hasOmega, defaultVisible: true, html: periodText },
        { id: "range", plottable: false, html: window.t("math.range", { val: rangeStr }) }
      ];
    },
    getLiveValuesHTML(p) {
      return this.getLiveDetailItems(p).map(item => item.html).join("<br>");
    },
    getDefaultTrackerX(p) {
      return T.getDefaultWaveTrackerX(p);
    },
    clampTrackerX(x) {
      return Number.isFinite(x) ? x : 0;
    },
    validateTrackerX(x) {
      return Number.isFinite(x) ? { valid: true, x } : { valid: false };
    },
    solveXForY(y, p, currentX) {
      if (!Number.isFinite(y)) return { valid: false };
      const omega = T.getOmega(p);
      if (Math.abs(p.A) < 1e-9) {
        return Math.abs(y - p.c) <= 1e-6
          ? { valid: true, x: Number.isFinite(currentX) ? currentX : T.getDefaultWaveTrackerX(p) }
          : { valid: false };
      }
      const ratio = (y - p.c) / p.A;
      if (Math.abs(ratio) > 1 + 1e-9) return { valid: false };
      const clamped = Math.max(-1, Math.min(1, ratio));
      if (Math.abs(omega) < 1e-9) {
        const y0 = p.A * Math.sin(p.phi) + p.c;
        return Math.abs(y - y0) <= 1e-6
          ? { valid: true, x: Number.isFinite(currentX) ? currentX : 0 }
          : { valid: false };
      }
      const arg = Math.asin(clamped);
      if (!Number.isFinite(currentX)) {
        return { valid: true, x: (arg - p.phi) / omega };
      }
      const uCur = omega * currentX + p.phi;
      const twoPi = 2 * Math.PI;
      const cand1 = arg + Math.round((uCur - arg) / twoPi) * twoPi;
      const cand2 = (Math.PI - arg) + Math.round((uCur - (Math.PI - arg)) / twoPi) * twoPi;
      const bestU = Math.abs(cand1 - uCur) <= Math.abs(cand2 - uCur) ? cand1 : cand2;
      return { valid: true, x: (bestU - p.phi) / omega };
    },
    transformTrackerX(x, prevP, nextP) {
      return T.transformWaveTrackerX(x, prevP, nextP);
    },
    evaluateAtX(x, p) {
      return p.A * Math.sin(T.getOmega(p) * x + p.phi) + p.c;
    },
    getTransformGizmo(p) {
      return T.getWaveTransformGizmo(p);
    },
    applyTransformGizmo(handleId, info, p) {
      return T.applyWaveTransformGizmo(handleId, info, p);
    },
    resetTransformAnchor(p) {
      return T.resetWaveTransformAnchor(p);
    },
    getDefaultView(width) {
      return T.getDefaultWaveView(width);
    },
    renderBackground(ctx, width, height, view) {
      if (window.renderCoordinateGrid) {
        window.renderCoordinateGrid(ctx, width, height, view, true, { xAxisUnit: "pi" });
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

      const pxStep = window.LabCore && window.LabCore.canvas
        ? window.LabCore.canvas.getWavePixelStep(T.getOmega(p), scale)
        : 1.5;
      ctx.save();
      ctx.strokeStyle = plotColor;
      ctx.lineWidth = isActive ? 3 : 2.5;
      ctx.globalAlpha = isActive ? 1 : 0.82;
      ctx.beginPath();
      for (let px = 0; px <= width; px += pxStep) {
        const x = (px - cx) / scale;
        const y = this.evaluateAtX(x, p);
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

      T.renderWaveDetailAnnotations(this, ctx, width, height, p, options, plotColor, "sin");

      T.renderWaveNameSign(this, ctx, width, height, p, options, tx, ty, plotColor);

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
