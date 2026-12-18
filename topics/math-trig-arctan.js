(function () {
  const T = window.TrigLabHelpers;

  window.registerTopic({
    id: "arctan-explorer",
    categoryKey: "trigonometry",
    category: "Mathematics • Trigonometry",
    title: "Arctangent (arctan)",
    get defaultColor() {
      return window.getLabThemeColors().presetPlots[6];
    },
    description: "Explore f(x) = A·arctan(ωx + φ) + c (or 2πfx + φ) with bounded range and horizontal asymptotes.",
    animated: false,
    axisUnits: { y: "pi" },
    sliders: T.makeTrigSliders("A_stretch"),
    onParamChange(p) {
      T.syncFreqMode(p);
    },
    getGenericFormulaLatex(p, context) {
      return T.getGenericWaveLatex(String.raw`\arctan`, p, context);
    },
    getFormulaLatex(p, context) {
      return T.formatWaveLatex(String.raw`\arctan`, p, context);
    },
    getLiveDetailItems(p) {
      const fix = (n) => (window.formatLabFixed ? window.formatLabFixed(n, 2) : Number(n).toFixed(2));
      const lv = (key) => (window.formatLabLiveVal ? window.formatLabLiveVal(p, key, 2) : fix(p[key]));
      const halfRange = Math.abs(p.A) * (Math.PI / 2);
      const low = p.c - halfRange;
      const high = p.c + halfRange;
      const hasAsym = Math.abs(p.A) >= 1e-6;
      const asymText = hasAsym
        ? window.t("math.horizAsymptotesTwo", { low: fix(low), high: fix(high) })
        : window.t("math.constantLineY", { y: lv("c") });
      const rangeVal = hasAsym ? `(${fix(low)}, ${fix(high)})` : `{${lv("c")}}`;
      return [
        { id: "scale", plottable: false, html: window.t("math.scaleA", { val: lv("A") }) },
        ...T.formatFreqDetailItems(p),
        { id: "domain", plottable: false, html: window.t("math.domain", { val: "(-∞, +∞)" }) },
        { id: "range", plottable: false, html: window.t("math.range", { val: rangeVal }) },
        { id: "asymptotes", plottable: hasAsym, defaultVisible: true, html: asymText }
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
      const t = (y - p.c) / p.A;
      if (Math.abs(t) >= Math.PI / 2 - 1e-9) return { valid: false };
      if (Math.abs(omega) < 1e-9) {
        const y0 = p.A * Math.atan(p.phi) + p.c;
        return Math.abs(y - y0) <= 1e-6
          ? { valid: true, x: Number.isFinite(currentX) ? currentX : 0 }
          : { valid: false };
      }
      const arg = Math.tan(t);
      return { valid: true, x: (arg - p.phi) / omega };
    },
    transformTrackerX(x, prevP, nextP) {
      return T.transformWaveTrackerX(x, prevP, nextP);
    },
    evaluateAtX(x, p) {
      return p.A * Math.atan(T.getOmega(p) * x + p.phi) + p.c;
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
        window.renderCoordinateGrid(ctx, width, height, view, true, { yAxisUnit: "pi" });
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

      const halfRange = Math.abs(p.A) * (Math.PI / 2);
      if (T.isDetailVisibleForTopic(isActive, "asymptotes", true) && window.renderAsymptotes && Math.abs(p.A) >= 1e-6) {
        window.renderAsymptotes(ctx, width, height, view, {
          horizontal: [p.c - halfRange, p.c + halfRange]
        });
      }

      ctx.save();
      ctx.strokeStyle = plotColor;
      ctx.lineWidth = isActive ? 3 : 2.5;
      ctx.globalAlpha = isActive ? 1 : 0.82;
      ctx.beginPath();
      for (let px = 0; px <= width; px += 1.5) {
        const x = (px - cx) / scale;
        const y = this.evaluateAtX(x, p);
        const py = Math.max(-10000, Math.min(height + 10000, cy - y * scale));
        if (px === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();

      T.renderWaveDetailAnnotations(this, ctx, width, height, p, options, plotColor, "arctan");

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
