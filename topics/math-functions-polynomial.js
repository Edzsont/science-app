window.registerTopic({
  id: "polynomial-explorer",
  categoryKey: "algebra",
  category: "Mathematics • Algebra",
  title: "n-th Polynomial",
  get defaultColor() {
    return window.getLabThemeColors().presetPlots[6];
  },
  genericFormula: String.raw`f(x) = a(x + b)^n + c`,
  description: "Adjust degree n, stretch a, and shifts b and c to explore f(x) = a(x + b)ⁿ + c across odd and even powers.",
  animated: false,
  sliders: [
    { id: "n", label: "n - degree", min: 1, max: 6, step: 1, default: 3, unit: "" },
    { id: "a", label: "a - vertical stretch", min: -3, max: 3, step: 0.05, default: 1, unit: "" },
    { id: "b", label: "b - horizontal shift", min: -8, max: 8, step: 0.1, default: 0, unit: "" },
    { id: "c", label: "c - vertical shift", min: -10, max: 10, step: 0.1, default: 0, unit: "" }
  ],
  onParamChange(p) {
    const rounded = Math.round(Number(p.n));
    p.n = Number.isFinite(rounded) ? Math.max(1, Math.min(12, rounded)) : 3;
  },
  getGenericFormulaLatex(p, context) {
    const fnCall = context && context.graphName && context.graphName.latexCall ? context.graphName.latexCall : "f(x)";
    const n = Math.max(1, Math.round(p && p.n ? p.n : 3));
    return n === 1
      ? String.raw`${fnCall} = a(x + b) + c`
      : String.raw`${fnCall} = a(x + b)^{${n}} + c`;
  },
  getFormulaLatex(p, context) {
    const fmt = (val) => {
      const clean = Number(Number(val).toPrecision(8));
      return clean === 0 ? 0 : clean;
    };
    const ltx = (key, opts) => (window.formatLabLatexVal ? window.formatLabLatexVal(p, key, opts) : String(fmt(p[key])));
    const fnCall = context && context.graphName && context.graphName.latexCall ? context.graphName.latexCall : "f(x)";
    const n = Math.max(1, Math.round(p.n));
    const a = fmt(p.a);
    const b = fmt(p.b);
    const c = fmt(p.c);

    if (a === 0) {
      return String.raw`${fnCall} = ${ltx("c")}`;
    }

    const coeffA = a === 1 ? "" : a === -1 ? "-" : ltx("a");
    const expSuffix = n === 1 ? "" : `^{${n}}`;
    const baseTerm = b === 0
      ? (n === 1 ? "x" : `x${expSuffix}`)
      : (n === 1 && coeffA === ""
        ? `x ${b >= 0 ? "+" : "-"} ${ltx("b", { abs: true })}`
        : `(x ${b >= 0 ? "+" : "-"} ${ltx("b", { abs: true })})${expSuffix}`);
    const outer = c === 0 ? "" : ` ${c >= 0 ? "+" : "-"} ${ltx("c", { abs: true })}`;
    return String.raw`${fnCall} = ${coeffA}${baseTerm}${outer}`;
  },
  getLiveDetailItems(p) {
    const fix = (n) => (window.formatLabFixed ? window.formatLabFixed(n, 2) : Number(n).toFixed(2));
    const live = (key, d, opts) => (window.formatLabLiveVal ? window.formatLabLiveVal(p, key, d, opts) : fix(p[key]));
    const n = Math.max(1, Math.round(p.n));
    const vx = -p.b;
    const vxHtml = live("b", 2, { negate: true });
    const vyHtml = live("c", 2);
    const yInt = p.a * Math.pow(p.b, n) + p.c;
    const yIntHtml = Math.abs(p.b) < 1e-9 ? vyHtml : fix(yInt);
    const parity = n % 2 === 0 ? window.t("math.evenPower") : window.t("math.oddPower");
    const keyLine = n === 1
      ? window.t("math.anchor", { x: vxHtml, y: vyHtml })
      : n % 2 === 0
      ? window.t("math.vertex", { vx: vxHtml, vy: vyHtml })
      : window.t("math.inflectionPoint", { x: vxHtml, y: vyHtml });

    if (Math.abs(p.a) < 1e-6) {
      const rootText = Math.abs(p.c) < 1e-6
        ? window.t("math.xInterceptsAll")
        : window.t("math.noRealRoots");
      return [
        { id: "constant", plottable: false, html: window.t("math.constantLineA0") },
        { id: "constY", plottable: false, html: `y = ${vyHtml}` },
        { id: "roots", plottable: false, html: rootText },
        { id: "yIntercept", plottable: true, defaultVisible: false, html: window.t("math.yIntercept", { y: vyHtml }) }
      ];
    }

    const rhs = -p.c / p.a;
    let rootsText = window.t("math.noRealRoots");
    let hasRoots = false;
    if (n % 2 === 0) {
      if (rhs > 1e-9) {
        const delta = Math.pow(rhs, 1 / n);
        rootsText = window.t("math.rootsTwo", {
          r1: fix(vx - delta),
          r2: fix(vx + delta)
        });
        hasRoots = true;
      } else if (Math.abs(rhs) <= 1e-9) {
        rootsText = window.t("math.multiplicityRoot", { n, x: vxHtml });
        hasRoots = true;
      }
    } else {
      const sign = rhs < 0 ? -1 : 1;
      const root = vx + sign * Math.pow(Math.abs(rhs), 1 / n);
      rootsText = window.t("math.realRoot", { x: fix(root) });
      hasRoots = true;
    }

    return [
      { id: "degree", plottable: false, html: window.t("math.degreeSummary", { n, parity }) },
      { id: "keyPoint", plottable: true, defaultVisible: true, html: keyLine },
      { id: "roots", plottable: hasRoots, defaultVisible: false, html: rootsText },
      { id: "yIntercept", plottable: true, defaultVisible: false, html: window.t("math.yIntercept", { y: yIntHtml }) }
    ];
  },
  getLiveValuesHTML(p) {
    return this.getLiveDetailItems(p).map(item => item.html).join("<br>");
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
    const n = Math.max(1, Math.round(p.n));
    if (Math.abs(p.a) < 1e-9) {
      return Math.abs(y - p.c) <= 1e-6
        ? { valid: true, x: Number.isFinite(currentX) ? currentX : -p.b }
        : { valid: false };
    }
    const rhs = (y - p.c) / p.a;
    if (n % 2 === 0) {
      if (rhs < -1e-9) return { valid: false };
      const delta = Math.pow(Math.max(0, rhs), 1 / n);
      const c1 = -p.b - delta;
      const c2 = -p.b + delta;
      const bestX = Number.isFinite(currentX) && Math.abs(c1 - currentX) < Math.abs(c2 - currentX) ? c1 : c2;
      return { valid: true, x: bestX };
    }
    const sign = rhs < 0 ? -1 : 1;
    return { valid: true, x: -p.b + sign * Math.pow(Math.abs(rhs), 1 / n) };
  },
  transformTrackerX(x, prevP, nextP) {
    const prevX = Number.isFinite(x) ? x : -prevP.b;
    return prevX + prevP.b - nextP.b;
  },
  evaluateAtX(x, p) {
    if (p.a === 0) return p.c;
    const n = Math.max(1, Math.round(p.n));
    return p.a * Math.pow(x + p.b, n) + p.c;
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
    const n = Math.max(1, Math.round(p.n));
    const nonDegenerate = Math.abs(p.a) >= 1e-6;

    if (canvasEngine && typeof canvasEngine.renderKeyMarker === "function") {
      if (nonDegenerate && isDetailVis("keyPoint", true)) {
        const vxTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "b", 2, { negate: true }) : fix(-p.b);
        const vyTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "c", 2) : fix(p.c);
        const prefix = n % 2 === 0 && n > 1 ? "V(" : "(";
        canvasEngine.renderKeyMarker(ctx, width, height, {
          x: -p.b,
          y: p.c,
          label: [prefix, vxTok, "; ", vyTok, ")"],
          color: tc.accentPoint || plotColor,
          align: "center",
          valign: "below",
          view
        });
      }
      if (nonDegenerate && isDetailVis("roots", false)) {
        const rhs = -p.c / p.a;
        if (n % 2 === 0) {
          if (rhs > 1e-9) {
            const delta = Math.pow(rhs, 1 / n);
            [-p.b - delta, -p.b + delta].forEach(rx => {
              canvasEngine.renderKeyMarker(ctx, width, height, {
                x: rx,
                y: 0,
                label: `(${fix(rx)}; 0)`,
                color: tc.accentPoint || plotColor,
                align: "center",
                valign: "below",
                view
              });
            });
          } else if (Math.abs(rhs) <= 1e-9) {
            canvasEngine.renderKeyMarker(ctx, width, height, {
              x: -p.b,
              y: 0,
              label: `(${fix(-p.b)}; 0)`,
              color: tc.accentPoint || plotColor,
              align: "center",
              valign: "below",
              view
            });
          }
        } else {
          const sign = rhs < 0 ? -1 : 1;
          const rx = -p.b + sign * Math.pow(Math.abs(rhs), 1 / n);
          canvasEngine.renderKeyMarker(ctx, width, height, {
            x: rx,
            y: 0,
            label: `(${fix(rx)}; 0)`,
            color: tc.accentPoint || plotColor,
            align: "center",
            valign: "below",
            view
          });
        }
      }
      if (isDetailVis("yIntercept", false)) {
        const yInt = p.a * Math.pow(p.b, n) + p.c;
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
