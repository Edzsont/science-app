window.registerTopic({
  id: "logarithmic-explorer",
  categoryKey: "expLog",
  category: "Mathematics • Exp & Log",
  title: "Logarithmic Function",
  get defaultColor() {
    return window.getLabThemeColors().presetPlots[5];
  },
  genericFormula: String.raw`f(x) = a \cdot \log_d(x + b) + c`,
  description: "Adjust base d, vertical stretch a, and shifts b and c to explore logarithmic curves, vertical asymptotes, and domain constraints.",
  animated: false,
  sliders: [
    { id: "d", label: "d - base", min: 0.2, max: 10, step: 0.1, default: 2, unit: "" },
    { id: "a", label: "a - vertical stretch", min: -4, max: 4, step: 0.1, default: 1, unit: "" },
    { id: "b", label: "b - horizontal shift", min: -8, max: 8, step: 0.1, default: 0, unit: "" },
    { id: "c", label: "c - vertical shift", min: -8, max: 8, step: 0.1, default: 0, unit: "" }
  ],
  onParamChange(p) {
    if (!Number.isFinite(p.d) || p.d <= 0) p.d = 0.1;
  },
  getGenericFormulaLatex(_p, context) {
    const fnCall = context && context.graphName && context.graphName.latexCall ? context.graphName.latexCall : "f(x)";
    return String.raw`${fnCall} = a \cdot \log_d(x + b) + c`;
  },
  getFormulaLatex(p, context) {
    const fmt = (n) => {
      const clean = Number(Number(n).toPrecision(8));
      return clean === 0 ? 0 : clean;
    };
    const ltx = (key, opts) => (window.formatLabLatexVal ? window.formatLabLatexVal(p, key, opts) : String(fmt(p[key])));
    const fnCall = context && context.graphName && context.graphName.latexCall ? context.graphName.latexCall : "f(x)";
    const d = fmt(Math.max(1e-4, p.d));
    const a = fmt(p.a);
    const b = fmt(p.b);
    const c = fmt(p.c);

    if (a === 0) {
      return String.raw`${fnCall} = ${ltx("c")}`;
    }

    const dDesc = window.getLabParamFraction ? window.getLabParamFraction(p, "d") : null;
    const dLatex = dDesc && Math.abs(p.d - dDesc.value) < 1e-6 ? dDesc.latex : String(d);
    const inner = b === 0 ? "x" : `x ${b >= 0 ? "+" : "-"} ${ltx("b", { abs: true })}`;
    const coeffA = a === 1 ? "" : a === -1 ? "-" : ltx("a");
    const outer = c === 0 ? "" : ` ${c >= 0 ? "+" : "-"} ${ltx("c", { abs: true })}`;
    return String.raw`${fnCall} = ${coeffA}\log_{${dLatex}}(${inner})${outer}`;
  },
  getLiveDetailItems(p) {
    const fix = (n) => (window.formatLabFixed ? window.formatLabFixed(n, 2) : Number(n).toFixed(2));
    const live = (key, d, opts) => (window.formatLabLiveVal ? window.formatLabLiveVal(p, key, d, opts) : fix(p[key]));
    const vxHtml = live("b", 2, { negate: true });
    const d = Math.max(1e-4, p.d);
    if (Math.abs(d - 1) < 1e-6) {
      return [
        { id: "undefinedBase", plottable: false, html: window.t("math.undefinedBaseOne") },
        { id: "baseReq", plottable: false, html: window.t("math.logBaseOneReq") }
      ];
    }
    const rangeText = Math.abs(p.a) >= 1e-6 ? "(-∞, +∞)" : `{${live("c", 2)}}`;
    const hasXInt = Math.abs(p.a) >= 1e-6;
    let xIntText = window.t("math.noXIntercept");
    if (hasXInt) {
      const xInt = Math.pow(d, -p.c / p.a) - p.b;
      xIntText = window.t("math.xIntercept", { x: fix(xInt) });
    } else if (Math.abs(p.c) < 1e-6) {
      xIntText = window.t("math.xInterceptRangeAll", { vx: vxHtml });
    }
    const hasYInt = p.b > 1e-9;
    const yIntText = hasYInt
      ? window.t("math.yIntercept", { y: fix(p.a * (Math.log(p.b) / Math.log(d)) + p.c) })
      : window.t("math.noRealYIntercept");

    return [
      { id: "vertAsymptote", plottable: true, defaultVisible: true, html: window.t("math.verticalAsymptote", { x: vxHtml }) },
      { id: "domain", plottable: false, html: window.t("math.domain", { val: `(${vxHtml}, +∞)` }) },
      { id: "range", plottable: false, html: window.t("math.range", { val: rangeText }) },
      { id: "xIntercept", plottable: hasXInt, defaultVisible: false, html: xIntText },
      { id: "yIntercept", plottable: hasYInt, defaultVisible: false, html: yIntText }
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
    return Math.max(-p.b + 1e-4, x);
  },
  validateTrackerX(x, p) {
    if (!Number.isFinite(x) || x + p.b <= 1e-9) {
      return { valid: false };
    }
    return { valid: true, x };
  },
  solveXForY(y, p, currentX) {
    const d = Math.max(1e-4, p.d);
    if (!Number.isFinite(y) || Math.abs(d - 1) < 1e-6) return { valid: false };
    if (Math.abs(p.a) < 1e-9) {
      return Math.abs(y - p.c) <= 1e-6
        ? { valid: true, x: this.clampTrackerX(currentX, p) }
        : { valid: false };
    }
    const exp = (y - p.c) / p.a;
    if (exp > 300 || exp < -300) return { valid: false };
    const x = Math.pow(d, exp) - p.b;
    return Number.isFinite(x) ? { valid: true, x } : { valid: false };
  },
  transformTrackerX(x, prevP, nextP) {
    const prevX = Number.isFinite(x) ? x : 1 - prevP.b;
    return this.clampTrackerX(prevX + prevP.b - nextP.b, nextP);
  },
  evaluateAtX(x, p) {
    if (p.a === 0) return p.c;
    const d = Math.max(1e-4, p.d);
    if (Math.abs(d - 1) < 1e-6) return p.c;
    const arg = x + p.b;
    if (arg <= 1e-12) return p.c;
    return p.a * (Math.log(arg) / Math.log(d)) + p.c;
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
    const d = Math.max(1e-4, p.d);
    const validBase = Math.abs(d - 1) >= 1e-6;

    if (validBase && isDetailVis("vertAsymptote", true) && window.renderAsymptotes) {
      window.renderAsymptotes(ctx, width, height, view, { vertical: [-p.b] });
    }

    if (validBase) {
      const asymPx = cx - p.b * scale;
      ctx.save();
      ctx.strokeStyle = plotColor;
      ctx.lineWidth = isActive ? 3 : 2.5;
      ctx.globalAlpha = isActive ? 1 : 0.82;
      ctx.beginPath();

      let started = false;
      const startPx = Math.max(0, Math.floor(asymPx) + 0.05);
      if (asymPx >= -5 && asymPx <= width) {
        const tinyY = this.evaluateAtX(1e-4 - p.b, p);
        const tinyPy = Math.max(-10000, Math.min(height + 10000, cy - tinyY * scale));
        ctx.moveTo(asymPx + 0.05, tinyPy);
        started = true;
      }
      for (let px = Math.max(0, Math.ceil(startPx)); px <= width; px += 1.5) {
        const x = (px - cx) / scale;
        if (x + p.b <= 0) continue;
        const y = this.evaluateAtX(x, p);
        const py = Math.max(-10000, Math.min(height + 10000, cy - y * scale));
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.stroke();
      ctx.restore();

      if (canvasEngine && typeof canvasEngine.renderKeyMarker === "function") {
        if (isDetailVis("xIntercept", false) && Math.abs(p.a) >= 1e-6) {
          const xInt = Math.pow(d, -p.c / p.a) - p.b;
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
        if (isDetailVis("yIntercept", false) && p.b > 1e-9) {
          const yInt = p.a * (Math.log(p.b) / Math.log(d)) + p.c;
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

    return window.t("math.pointWithDomain", {
      x: fix(tx),
      y: fix(ty),
      domain: `x > ${fix(-p.b)}`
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
