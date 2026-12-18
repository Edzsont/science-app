window.registerTopic({
  id: "sqrt-explorer",
  categoryKey: "algebra",
  category: "Mathematics • Algebra",
  title: "Square Root Function Explorer",
  get defaultColor() {
    return window.getLabThemeColors().presetPlots[7];
  },
  genericFormula: String.raw`f(x) = \pm a\sqrt{\pm x + b} + c`,
  description: "Adjust parameters a, b, and c and toggle ±a or ±x to explore f(x) = ±a√(±x + b) + c, reflections, shifts, endpoint, and domain/range.",
  animated: false,
  sliders: [
    {
      id: "signA",
      type: "toggle",
      label: "sign of a - vertical reflection",
      default: 1,
      options: [
        { label: "-a", value: -1 },
        { label: "+a", value: 1 }
      ]
    },
    { id: "a", label: "a - vertical stretch", min: -5, max: 5, step: 0.05, default: 1, unit: "" },
    {
      id: "signX",
      type: "toggle",
      label: "sign of x - horizontal reflection",
      default: 1,
      options: [
        { label: "-x", value: -1 },
        { label: "+x", value: 1 }
      ]
    },
    { id: "b", label: "b - horizontal shift", min: -8, max: 8, step: 0.5, default: 0, unit: "" },
    { id: "c", label: "c - vertical shift", min: -8, max: 8, step: 0.5, default: 0, unit: "" }
  ],
  onParamChange(p) {
    if (p._lastSignA === undefined) p._lastSignA = 1;
    if (p._lastA === undefined) p._lastA = 1;

    if (p.signA !== p._lastSignA) {
      // User toggled -a / +a: flip 'a' to match the selected sign
      if (p.signA < 0 && p.a > 0) p.a = -p.a;
      else if (p.signA > 0 && p.a < 0) p.a = -p.a;
    } else if (p.a !== p._lastA) {
      // User moved slider or typed a number for 'a': sync the toggle
      if (p.a < 0) p.signA = -1;
      else if (p.a > 0) p.signA = 1;
    }

    p._lastSignA = p.signA;
    p._lastA = p.a;
  },
  getGenericFormulaLatex(_p, context) {
    const fnCall = context && context.graphName && context.graphName.latexCall ? context.graphName.latexCall : "f(x)";
    return String.raw`${fnCall} = \pm a\sqrt{\pm x + b} + c`;
  },
  getFormulaLatex(p, context) {
    const fmt = (n) => {
      if (window.formatLabNum) return window.formatLabNum(n);
      const clean = Number(Number(n).toPrecision(8));
      return clean === 0 ? 0 : clean;
    };
    const ltx = (key, opts) => (window.formatLabLatexVal ? window.formatLabLatexVal(p, key, opts) : String(fmt(p[key])));
    const fnCall = context && context.graphName && context.graphName.latexCall ? context.graphName.latexCall : "f(x)";
    const effA = fmt(p.a);
    const b = fmt(p.b);
    const c = fmt(p.c);
    if (effA === 0) {
      return String.raw`${fnCall} = ${ltx("c")}`;
    }
    const coeffA = effA === 1 ? "" : effA === -1 ? "-" : ltx("a");
    const xTerm = p.signX === -1 ? "-x" : "x";
    const signB = b >= 0 ? "+" : "-";
    const signC = c >= 0 ? "+" : "-";
    const inner = b === 0 ? xTerm : `${xTerm} ${signB} ${ltx("b", { abs: true })}`;
    const outer = c === 0 ? "" : ` ${signC} ${ltx("c", { abs: true })}`;
    return String.raw`${fnCall} = ${coeffA}\sqrt{${inner}}${outer}`;
  },
  getLiveDetailItems(p) {
    const fix = (n) => (window.formatLabFixed ? window.formatLabFixed(n, 2) : Number(n).toFixed(2));
    const live = (key, d, opts) => (window.formatLabLiveVal ? window.formatLabLiveVal(p, key, d, opts) : fix(p[key]));
    const effA = p.a;
    const startXHtml = live("b", 2, { negate: p.signX > 0 });
    const startYHtml = live("c", 2);

    const domainText = p.signX > 0
      ? `[${startXHtml}, +∞)`
      : `(-∞, ${startXHtml}]`;

    const rangeText = effA > 0
      ? `[${startYHtml}, +∞)`
      : effA < 0
      ? `(-∞, ${startYHtml}]`
      : `{${startYHtml}}`;

    let xInterceptText = window.t("math.noXIntercept");
    let hasXInt = false;
    if (Math.abs(effA) >= 1e-6) {
      const target = -p.c / effA;
      if (target >= 0) {
        const xInt = (target * target - p.b) / p.signX;
        xInterceptText = window.t("math.xIntercept", { x: fix(xInt) });
        hasXInt = true;
      }
    } else if (Math.abs(p.c) < 1e-6) {
      xInterceptText = window.t("math.allXInDomain", { domain: domainText });
    }

    const hasYInt = p.b >= 0;
    const yInterceptText = hasYInt
      ? window.t("math.yIntercept", { y: Math.abs(p.b) < 1e-9 ? startYHtml : fix(effA * Math.sqrt(p.b) + p.c) })
      : window.t("math.noRealYInterceptSqrt");

    return [
      { id: "endpoint", plottable: true, defaultVisible: true, html: window.t("math.endpoint", { x: startXHtml, y: startYHtml }) },
      { id: "domain", plottable: false, html: window.t("math.domain", { val: domainText }) },
      { id: "range", plottable: false, html: window.t("math.range", { val: rangeText }) },
      { id: "xIntercept", plottable: hasXInt, defaultVisible: false, html: xInterceptText },
      { id: "yIntercept", plottable: hasYInt, defaultVisible: false, html: yInterceptText }
    ];
  },
  getLiveValuesHTML(p) {
    return this.getLiveDetailItems(p).map(item => item.html).join("<br>");
  },
  getDefaultTrackerX(p) {
    return -p.b / p.signX;
  },
  clampTrackerX(x, p) {
    const startX = -p.b / p.signX;
    if (!Number.isFinite(x)) return startX;
    return p.signX > 0 ? Math.max(startX, x) : Math.min(startX, x);
  },
  validateTrackerX(x, p) {
    if (!Number.isFinite(x)) return { valid: false };
    const rad = p.signX * x + p.b;
    if (rad < -1e-9) return { valid: false };
    const cleanX = rad < 0 ? -p.b / p.signX : x;
    return { valid: true, x: cleanX };
  },
  solveXForY(y, p, currentX) {
    if (!Number.isFinite(y)) return { valid: false };
    if (Math.abs(p.a) < 1e-9) {
      if (Math.abs(y - p.c) <= 1e-6) {
        return {
          valid: true,
          x: Number.isFinite(currentX) ? this.clampTrackerX(currentX, p) : this.getDefaultTrackerX(p)
        };
      }
      return { valid: false };
    }
    const t = (y - p.c) / p.a;
    if (t < -1e-9) return { valid: false };
    const rootTerm = Math.max(0, t);
    const rad = rootTerm * rootTerm;
    return { valid: true, x: (rad - p.b) / p.signX };
  },
  transformTrackerX(x, prevP, nextP) {
    const prevX = Number.isFinite(x) ? x : this.getDefaultTrackerX(prevP);
    const u = prevP.signX * prevX + prevP.b;
    const nextX = (u - nextP.b) / nextP.signX;
    return this.clampTrackerX(nextX, nextP);
  },
  evaluateAtX(x, p) {
    const rad = p.signX * x + p.b;
    if (rad < 0) return p.c;
    return p.a * Math.sqrt(rad) + p.c;
  },
  getTransformGizmo(p) {
    const fix = (n) => (window.formatLabFixed ? window.formatLabFixed(n, 2) : Number(n).toFixed(2));
    const cVal = (key, d, opts) => (window.formatLabCanvasVal ? window.formatLabCanvasVal(p, key, d, opts) : fix(p[key]));
    const sx = -p.b / (p.signX || 1);
    const sy = p.c;
    return {
      anchor: { x: sx, y: sy },
      controls: [
        { id: "anchor", kind: "anchor", readout: ["(", cVal("b", 2, { negate: (p.signX || 1) > 0 }), "; ", cVal("c", 2), ")"] },
        { id: "shiftX", kind: "shiftX", readout: ["b = ", cVal("b", 2)] },
        { id: "shiftY", kind: "shiftY", readout: ["c = ", cVal("c", 2)] },
        { id: "stretchY", kind: "stretchY", offsetX: -44, offsetY: 0, readout: ["a = ", cVal("a", 2)] }
      ]
    };
  },
  applyTransformGizmo(handleId, info, p) {
    const signX = Number(info.startParams.signX) || 1;
    const startAx = -(Number(info.startParams.b) || 0) / signX;
    const startAy = Number(info.startParams.c) || 0;
    if (handleId === "anchor") {
      const nextAx = info.snapShiftX(startAx + info.dxWorld);
      p.b = nextAx === 0 ? 0 : Number((-signX * nextAx).toFixed(6));
      p.c = info.snapShiftY(startAy + info.dyWorld);
      return { paramsChanged: true };
    }
    if (handleId === "shiftX") {
      const nextAx = info.snapShiftX(startAx + info.dxWorld);
      p.b = nextAx === 0 ? 0 : Number((-signX * nextAx).toFixed(6));
      return { paramsChanged: true };
    }
    if (handleId === "shiftY") {
      p.c = info.snapShiftY(startAy + info.dyWorld);
      return { paramsChanged: true };
    }
    if (handleId === "stretchY") {
      p.a = info.snapCoord(info.startParams.a + info.dyPx / 45, 0.05);
      if (typeof this.onParamChange === "function") {
        this.onParamChange(p);
      }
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
    const effA = p.a;
    const view = options && options.view;
    const metrics = window.getCoordinateMetrics
      ? window.getCoordinateMetrics(width, height, view)
      : { scale: 32, cx: width / 2, cy: height / 2 };
    const { scale, cx, cy } = metrics;
    const isActive = !options || options.isActive !== false;
    const isHovered = Boolean(options && options.isHovered);
    const isDragging = Boolean(options && options.isDragging);

    const plotColor = (p && p.plotColor) || this.defaultColor;

    // Plot f(x) = effA * sqrt(signX * x + b) + c
    const startX = -p.b / p.signX;
    const endPx = cx + startX * scale;
    const endPy = cy - p.c * scale;

    ctx.save();
    ctx.strokeStyle = plotColor;
    ctx.lineWidth = isActive ? 3 : 2.5;
    ctx.globalAlpha = isActive ? 1 : 0.82;
    ctx.beginPath();

    if (p.signX > 0) {
      let started = false;
      if (endPx >= 0 && endPx <= width) {
        ctx.moveTo(endPx, endPy);
        started = true;
      }
      const minPx = Math.max(0, Math.ceil(endPx));
      for (let px = minPx; px <= width; px += 1.5) {
        const x = (px - cx) / scale;
        const rad = x + p.b;
        if (rad < 0) continue;
        const y = effA * Math.sqrt(rad) + p.c;
        const py = Math.max(-10000, Math.min(height + 10000, cy - y * scale));
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
    } else {
      let started = false;
      const maxPx = Math.min(width, Math.floor(endPx));
      for (let px = 0; px <= maxPx; px += 1.5) {
        const x = (px - cx) / scale;
        const rad = -x + p.b;
        if (rad < 0) continue;
        const y = effA * Math.sqrt(rad) + p.c;
        const py = Math.max(-10000, Math.min(height + 10000, cy - y * scale));
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      if (endPx >= 0 && endPx <= width) {
        if (!started) ctx.moveTo(endPx, endPy);
        else ctx.lineTo(endPx, endPy);
      }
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

    if (canvasEngine && typeof canvasEngine.renderKeyMarker === "function") {
      if (isDetailVis("endpoint", true)) {
        const sxTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "b", 2, { negate: p.signX > 0 }) : fix(startX);
        const syTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "c", 2) : fix(p.c);
        canvasEngine.renderKeyMarker(ctx, width, height, {
          x: startX,
          y: p.c,
          label: ["(", sxTok, "; ", syTok, ")"],
          color: tc.accentPoint || plotColor,
          align: p.signX > 0 ? "left" : "right",
          valign: effA >= 0 ? "below" : "above",
          view
        });
      }
      if (isDetailVis("xIntercept", false) && Math.abs(effA) >= 1e-6) {
        const target = -p.c / effA;
        if (target >= 0) {
          const xInt = (target * target - p.b) / p.signX;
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
      }
      if (isDetailVis("yIntercept", false) && p.b >= 0) {
        const yInt = effA * Math.sqrt(p.b) + p.c;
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

    const dirSymbol = p.signX > 0 ? "≥" : "≤";
    return window.t("math.pointWithDomain", {
      x: fix(tx),
      y: fix(ty),
      domain: `x ${dirSymbol} ${fix(startX)}`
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