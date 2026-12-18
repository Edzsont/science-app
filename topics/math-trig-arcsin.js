(function () {
  const T = window.TrigLabHelpers;

  function getDomainBounds(p) {
    const omega = T.getOmega(p);
    if (Math.abs(omega) < 1e-9) {
      return Math.abs(p.phi) <= 1 ? { bounded: false, empty: false } : { bounded: false, empty: true };
    }
    const a = (-1 - p.phi) / omega;
    const b = (1 - p.phi) / omega;
    return { bounded: true, empty: false, min: Math.min(a, b), max: Math.max(a, b) };
  }

  window.registerTopic({
    id: "arcsin-explorer",
    categoryKey: "trigonometry",
    category: "Mathematics • Trigonometry",
    title: "Arcsine (arcsin)",
    get defaultColor() {
      return window.getLabThemeColors().presetPlots[4];
    },
    description: "Explore f(x) = A·arcsin(ωx + φ) + c (or 2πfx + φ) with bounded domain, range, and inverse point solving.",
    animated: false,
    axisUnits: { y: "pi" },
    sliders: T.makeTrigSliders("A_stretch"),
    onParamChange(p) {
      T.syncFreqMode(p);
    },
    getGenericFormulaLatex(p, context) {
      return T.getGenericWaveLatex(String.raw`\arcsin`, p, context);
    },
    getFormulaLatex(p, context) {
      return T.formatWaveLatex(String.raw`\arcsin`, p, context);
    },
    getLiveDetailItems(p) {
      const fix = (n) => (window.formatLabFixed ? window.formatLabFixed(n, 2) : Number(n).toFixed(2));
      const lv = (key) => (window.formatLabLiveVal ? window.formatLabLiveVal(p, key, 2) : fix(p[key]));
      const dom = getDomainBounds(p);
      const halfRange = Math.abs(p.A) * (Math.PI / 2);
      const domText = dom.empty
        ? window.t("math.domainEmptyPhi")
        : dom.bounded
        ? `[${fix(dom.min)}, ${fix(dom.max)}]`
        : "(-∞, +∞)";
      const rangeText = dom.empty
        ? window.t("math.empty")
        : (Math.abs(p.A) < 1e-9
            ? `[${lv("c")}, ${lv("c")}]`
            : `[${fix(p.c - halfRange)}, ${fix(p.c + halfRange)}]`);
      return [
        { id: "scale", plottable: false, html: window.t("math.scaleA", { val: lv("A") }) },
        ...T.formatFreqDetailItems(p),
        { id: "domain", plottable: false, html: window.t("math.domain", { val: domText }) },
        { id: "range", plottable: false, html: window.t("math.range", { val: rangeText }) }
      ];
    },
    getLiveValuesHTML(p) {
      return this.getLiveDetailItems(p).map(item => item.html).join("<br>");
    },
    getDefaultTrackerX(p) {
      const dom = getDomainBounds(p);
      if (dom.empty) return 0;
      return T.getDefaultWaveTrackerX(p);
    },
    clampTrackerX(x, p) {
      const dom = getDomainBounds(p);
      if (dom.empty) return 0;
      if (!Number.isFinite(x)) return T.getDefaultWaveTrackerX(p);
      if (!dom.bounded) return x;
      return Math.max(dom.min, Math.min(dom.max, x));
    },
    validateTrackerX(x, p) {
      if (!Number.isFinite(x)) return { valid: false };
      const arg = T.getOmega(p) * x + p.phi;
      if (Math.abs(arg) > 1 + 1e-9) return { valid: false };
      return { valid: true, x: this.clampTrackerX(x, p) };
    },
    solveXForY(y, p, currentX) {
      if (!Number.isFinite(y)) return { valid: false };
      const dom = getDomainBounds(p);
      if (dom.empty) return { valid: false };
      const omega = T.getOmega(p);
      if (Math.abs(p.A) < 1e-9) {
        return Math.abs(y - p.c) <= 1e-6
          ? { valid: true, x: Number.isFinite(currentX) ? this.clampTrackerX(currentX, p) : this.getDefaultTrackerX(p) }
          : { valid: false };
      }
      const t = (y - p.c) / p.A;
      if (Math.abs(t) > Math.PI / 2 + 1e-9) return { valid: false };
      const clampedT = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, t));
      if (Math.abs(omega) < 1e-9) {
        const y0 = p.A * Math.asin(Math.max(-1, Math.min(1, p.phi))) + p.c;
        return Math.abs(y - y0) <= 1e-6
          ? { valid: true, x: Number.isFinite(currentX) ? currentX : 0 }
          : { valid: false };
      }
      const arg = Math.sin(clampedT);
      return { valid: true, x: (arg - p.phi) / omega };
    },
    transformTrackerX(x, prevP, nextP) {
      return this.clampTrackerX(T.transformWaveTrackerX(x, prevP, nextP), nextP);
    },
    evaluateAtX(x, p) {
      const arg = T.getOmega(p) * x + p.phi;
      const clamped = Math.max(-1, Math.min(1, arg));
      return p.A * Math.asin(clamped) + p.c;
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

      const dom = getDomainBounds(p);
      if (!dom.empty) {
        ctx.save();
        ctx.strokeStyle = plotColor;
        ctx.lineWidth = isActive ? 3 : 2.5;
        ctx.globalAlpha = isActive ? 1 : 0.82;
        ctx.beginPath();

        if (dom.bounded) {
          const viewMinX = (0 - cx) / scale;
          const viewMaxX = (width - cx) / scale;
          const sMin = Math.max(dom.min, viewMinX);
          const sMax = Math.min(dom.max, viewMaxX);
          if (sMax >= sMin) {
            const steps = 180;
            for (let i = 0; i <= steps; i++) {
              const frac = 0.5 * (1 - Math.cos((Math.PI * i) / steps));
              const x = sMin + (sMax - sMin) * frac;
              const y = this.evaluateAtX(x, p);
              const px = cx + x * scale;
              const py = cy - y * scale;
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
          }
        } else {
          const yVal = this.evaluateAtX(0, p);
          const py = cy - yVal * scale;
          ctx.moveTo(0, py);
          ctx.lineTo(width, py);
        }
        ctx.stroke();
        ctx.restore();
        T.renderWaveDetailAnnotations(this, ctx, width, height, p, options, plotColor, "arcsin");
      }

      const tx = this.clampTrackerX(
        options && options.trackerX !== undefined ? options.trackerX : this.getDefaultTrackerX(p),
        p
      );
      const ty = this.evaluateAtX(tx, p);

      if (!dom.empty && window.renderCurvePoint) {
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

      if (!dom.empty) {
        const fallbackX = dom.bounded ? (dom.min + dom.max) / 2 : tx;
        T.renderWaveNameSign(this, ctx, width, height, p, options, tx, ty, plotColor, fallbackX);
      }

      const fix = (n) => (window.formatLabFixed ? window.formatLabFixed(n, 2) : Number(n).toFixed(2));
      return dom.empty
        ? window.t("math.undefinedPhiGt1")
        : window.t("math.pointReadout", { x: fix(tx), y: fix(ty) });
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
