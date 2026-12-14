(function () {
  function fmtClean(n) {
    const clean = Number(Number(n).toPrecision(8));
    return clean === 0 ? 0 : clean;
  }

  function fixNum(n, digits) {
    if (window.formatLabFixed) {
      return window.formatLabFixed(n, digits !== undefined ? digits : 2);
    }
    const v = Math.abs(n) < 1e-9 ? 0 : n;
    return Number(v).toFixed(digits !== undefined ? digits : 2);
  }

  function normalizeDeg(deg) {
    if (!Number.isFinite(deg)) return 0;
    let d = deg % 360;
    if (d < 0) d += 360;
    return Number(d.toFixed(2));
  }

  function angularDiffDeg(a, b) {
    const diff = Math.abs(normalizeDeg(a) - normalizeDeg(b));
    return Math.min(diff, 360 - diff);
  }

  function getCircleParams(p) {
    const h = Number.isFinite(Number(p && p.h)) ? Number(p.h) : 0;
    const k = Number.isFinite(Number(p && p.k)) ? Number(p.k) : 0;
    const r = Number.isFinite(Number(p && p.r)) ? Math.max(0.1, Number(p.r)) : 4;
    const pointAngle = Number.isFinite(Number(p && p.pointAngle)) ? normalizeDeg(Number(p.pointAngle)) : 45;
    return { h, k, r, pointAngle };
  }

  function getPointOnCircle(p) {
    const c = getCircleParams(p);
    const rad = (c.pointAngle * Math.PI) / 180;
    let x = c.h + c.r * Math.cos(rad);
    let y = c.k + c.r * Math.sin(rad);
    if (Math.abs(x) < 1e-9) x = 0;
    if (Math.abs(y) < 1e-9) y = 0;
    return { x, y, deg: c.pointAngle };
  }

  function snapCoord(val, zoom) {
    const step = zoom >= 10 ? 0.005 : zoom >= 3 ? 0.02 : 0.05;
    const snapped = Math.round(val / step) * step;
    return Number(snapped.toFixed(4));
  }

  function formatSquareShiftTerm(varName, shift, p, key) {
    const s = fmtClean(shift);
    if (s === 0) return `${varName}^2`;
    const absLatex = window.formatLabLatexVal
      ? window.formatLabLatexVal(p, key, { abs: true })
      : String(fmtClean(Math.abs(s)));
    return s > 0
      ? `(${varName} - ${absLatex})^2`
      : `(${varName} + ${absLatex})^2`;
  }

  function formatInterceptPair(axisVal, r, isXAxis) {
    const dist = Math.abs(axisVal);
    if (dist > r + 1e-6) {
      return isXAxis
        ? window.t("math.circleNoXIntercepts")
        : window.t("math.circleNoYIntercepts");
    }
    const otherCenter = isXAxis ? "h" : "k";
    return { dist, otherCenter };
  }

  function drawCircleMarkerLabel(ctx, width, height, px, py, tokens, color, opts) {
    const canvasEngine = window.LabCore && window.LabCore.canvas;
    if (!canvasEngine) return;
    if (typeof canvasEngine.drawTokenBadge === "function") {
      canvasEngine.drawTokenBadge(ctx, width, height, px, py, tokens, color, {
        align: (opts && opts.align) || "right",
        valign: (opts && opts.valign) || "below",
        anchorRadius: (opts && opts.anchorRadius) || 7
      });
    }
  }

  window.registerTopic({
    id: "circle-explorer",
    categoryKey: "algebra",
    category: "Mathematics • Algebra",
    title: "Circle (Coordinate Geometry)",
    get defaultColor() {
      return window.getLabThemeColors().presetPlots[1];
    },
    genericFormula: String.raw`(x - h)^2 + (y - k)^2 = r^2`,
    description: "Drag center C(h; k), radius handle r, or point P(x; y) on the circle to explore (x − h)² + (y − k)² = r² and compare multiple circles.",
    animated: false,
    sliders: [
      { id: "h", label: "h - center x", min: -12, max: 12, step: 0.25, default: 0, unit: "" },
      { id: "k", label: "k - center y", min: -12, max: 12, step: 0.25, default: 0, unit: "" },
      { id: "r", label: "r - radius", min: 0.5, max: 15, step: 0.25, default: 4, strictMin: 0.1, unit: "" },
      { id: "pointAngle", label: "φ - point angle", min: 0, max: 360, step: 1, default: 45, strictMin: 0, strictMax: 360, unit: "°" }
    ],
    getDefaultView(width, height, pOrList) {
      const list = Array.isArray(pOrList) && pOrList.length > 0 ? pOrList : [pOrList || {}];
      let minX = -4;
      let maxX = 4;
      let minY = -4;
      let maxY = 4;
      list.forEach((item, idx) => {
        const c = getCircleParams(item);
        const x1 = c.h - c.r;
        const x2 = c.h + c.r;
        const y1 = c.k - c.r;
        const y2 = c.k + c.r;
        if (idx === 0) {
          minX = x1; maxX = x2; minY = y1; maxY = y2;
        } else {
          minX = Math.min(minX, x1);
          maxX = Math.max(maxX, x2);
          minY = Math.min(minY, y1);
          maxY = Math.max(maxY, y2);
        }
      });
      const pad = Math.max(1.5, Math.max(maxX - minX, maxY - minY) * 0.15);
      return window.LabCore.canvas.computeAutoFramedView(
        width,
        height,
        {
          minX: minX - pad,
          maxX: maxX + pad,
          minY: minY - pad,
          maxY: maxY + pad
        },
        { minSpan: 8 }
      );
    },
    getGenericFormulaLatex(_p, context) {
      const prefix = context && context.graphName && context.graphName.latexPrefix
        ? context.graphName.latexPrefix
        : "";
      return String.raw`${prefix}(x - h)^2 + (y - k)^2 = r^2`;
    },
    getFormulaLatex(p, context) {
      const c = getCircleParams(p);
      const xTerm = formatSquareShiftTerm("x", c.h, p, "h");
      const yTerm = formatSquareShiftTerm("y", c.k, p, "k");
      const rDesc = window.getLabParamFraction ? window.getLabParamFraction(p, "r") : null;
      const rBase = window.formatLabLatexVal ? window.formatLabLatexVal(p, "r") : String(fmtClean(c.r));
      const needsParens = Boolean(rDesc && (rDesc.isFraction || rDesc.kind === "pi")) || c.r < 0;
      const rTerm = needsParens ? String.raw`\left(${rBase}\right)^2` : `${rBase}^2`;
      const prefix = context && context.graphName && context.graphName.latexPrefix
        ? context.graphName.latexPrefix
        : "";
      return String.raw`${prefix}${xTerm} + ${yTerm} = ${rTerm}`;
    },
    getLiveValuesHTML(p) {
      const c = getCircleParams(p);
      const pt = getPointOnCircle(p);
      const diam = c.r * 2;
      const circ = 2 * Math.PI * c.r;
      const area = Math.PI * c.r * c.r;
      const lv = (key, digits, fallback) => (window.formatLabLiveVal
        ? window.formatLabLiveVal(p, key, digits)
        : fixNum(fallback, digits));
      const hLive = lv("h", 2, c.h);
      const kLive = lv("k", 2, c.k);
      const rLive = lv("r", 2, c.r);
      const degLive = lv("pointAngle", 1, pt.deg);

      let xIntLine = window.t("math.circleNoXIntercepts");
      if (Math.abs(c.k) < c.r - 1e-6) {
        const dx = Math.sqrt(Math.max(0, c.r * c.r - c.k * c.k));
        xIntLine = window.t("math.circleXInterceptsTwo", {
          x1: fixNum(c.h - dx),
          x2: fixNum(c.h + dx)
        });
      } else if (Math.abs(Math.abs(c.k) - c.r) <= 1e-6) {
        xIntLine = window.t("math.circleXInterceptOne", { x: hLive });
      }

      let yIntLine = window.t("math.circleNoYIntercepts");
      if (Math.abs(c.h) < c.r - 1e-6) {
        const dy = Math.sqrt(Math.max(0, c.r * c.r - c.h * c.h));
        yIntLine = window.t("math.circleYInterceptsTwo", {
          y1: fixNum(c.k - dy),
          y2: fixNum(c.k + dy)
        });
      } else if (Math.abs(Math.abs(c.h) - c.r) <= 1e-6) {
        yIntLine = window.t("math.circleYInterceptOne", { y: kLive });
      }

      return [
        window.t("math.circleCenter", { h: hLive, k: kLive }),
        window.t("math.circleRadiusDiameter", { r: rLive, d: fixNum(diam) }),
        window.t("math.circleCircumferenceArea", { c: fixNum(circ), area: fixNum(area) }),
        window.t("math.circlePointOn", { x: fixNum(pt.x), y: fixNum(pt.y), deg: degLive }),
        xIntLine,
        yIntLine
      ].join("<br>");
    },
    getInteractiveHandles(p) {
      const pt = getPointOnCircle(p);
      return [
        { id: "point", x: pt.x, y: pt.y, hitRadius: 16, editableLabel: true }
      ];
    },
    dragInteractiveHandle(handleId, worldX, worldY, p, view, options) {
      const c = getCircleParams(p);
      if (handleId === "point") {
        if (options && options.snapToGrid && typeof this.snapToInteractiveCurve === "function") {
          const snapped = this.snapToInteractiveCurve(worldX, worldY, p, view, { snapToGrid: true });
          if (snapped && Math.hypot(snapped.x - c.h, snapped.y - c.k) > 1e-6) {
            const rawDeg = (Math.atan2(snapped.y - c.k, snapped.x - c.h) * 180) / Math.PI;
            p.pointAngle = Number(normalizeDeg(rawDeg).toFixed(4));
            return { paramsChanged: true };
          }
        }
        if (Math.hypot(worldX - c.h, worldY - c.k) > 1e-6) {
          const rawDeg = (Math.atan2(worldY - c.k, worldX - c.h) * 180) / Math.PI;
          p.pointAngle = Math.round(normalizeDeg(rawDeg) * 10) / 10;
          return { paramsChanged: true };
        }
      }
      return { paramsChanged: false };
    },
    getTransformGizmo(p, view) {
      const c = getCircleParams(p);
      const zoom = view && Number.isFinite(view.zoom) ? view.zoom : 1;
      const scale = 32 * zoom;
      const rayAngle = -Math.PI / 4;
      const distPx = Math.max(c.r * scale, 58);
      const cv = (key, fallback) => (window.formatLabCanvasVal
        ? window.formatLabCanvasVal(p, key, 2)
        : fixNum(fallback));
      const hTok = cv("h", c.h);
      const kTok = cv("k", c.k);
      const rTok = cv("r", c.r);
      return {
        anchor: { x: c.h, y: c.k },
        controls: [
          { id: "anchor", kind: "anchor", readout: ["C(", hTok, "; ", kTok, ")"] },
          { id: "shiftX", kind: "shiftX", readout: ["h = ", hTok] },
          { id: "shiftY", kind: "shiftY", readout: ["k = ", kTok] },
          {
            id: "stretchRay",
            kind: "stretchRay",
            originX: c.h,
            originY: c.k,
            angleRad: rayAngle,
            distPx,
            readout: ["r = ", rTok]
          }
        ]
      };
    },
    applyTransformGizmo(handleId, info, p) {
      if (handleId === "anchor") {
        p.h = info.snapShiftX((Number(info.startParams.h) || 0) + info.dxWorld, 0.05);
        p.k = info.snapShiftY((Number(info.startParams.k) || 0) + info.dyWorld, 0.05);
        return { paramsChanged: true };
      }
      if (handleId === "shiftX") {
        p.h = info.snapShiftX((Number(info.startParams.h) || 0) + info.dxWorld, 0.05);
        return { paramsChanged: true };
      }
      if (handleId === "shiftY") {
        p.k = info.snapShiftY((Number(info.startParams.k) || 0) + info.dyWorld, 0.05);
        return { paramsChanged: true };
      }
      if (handleId === "stretchRay") {
        const rayAngle = -Math.PI / 4;
        const ux = Math.cos(rayAngle);
        const uy = Math.sin(rayAngle);
        const deltaR = info.dxWorld * ux + info.dyWorld * uy;
        const startR = Math.max(0.1, Number(info.startParams.r) || 4);
        p.r = Math.max(0.1, info.snapCoord(startR + deltaR, 0.05));
        return { paramsChanged: true };
      }
      return { paramsChanged: false };
    },
    resetTransformAnchor(p) {
      p.h = 0;
      p.k = 0;
      return { paramsChanged: true };
    },
    snapToInteractiveCurve(worldX, worldY, p, view, maxPixelDistOrOpts) {
      const opts = maxPixelDistOrOpts && typeof maxPixelDistOrOpts === "object"
        ? maxPixelDistOrOpts
        : { maxPixelDist: maxPixelDistOrOpts };
      const maxPixelDist = opts.maxPixelDist;
      const snapToGrid = Boolean(opts.snapToGrid);
      const c = getCircleParams(p);
      const scale = 32 * (view && Number.isFinite(view.zoom) ? view.zoom : 1);
      const d = Math.hypot(worldX - c.h, worldY - c.k);
      if (d < 1e-6) return null;
      const pixDist = Math.abs(d - c.r) * scale;
      if (maxPixelDist !== undefined && pixDist > maxPixelDist) return null;

      if (snapToGrid && window.LabCore && window.LabCore.canvas && typeof window.LabCore.canvas.getGridSteps === "function") {
        const { stepX, stepY } = window.LabCore.canvas.getGridSteps(scale, this);
        const searchR = Math.max(stepX, stepY) * 1.5 + (maxPixelDist || 22) / scale;
        const candidates = [];
        const kxStart = Math.floor((worldX - searchR) / stepX);
        const kxEnd = Math.ceil((worldX + searchR) / stepX);
        for (let kx = kxStart; kx <= kxEnd; kx++) {
          const xg = kx * stepX;
          const dx = xg - c.h;
          if (Math.abs(dx) <= c.r + 1e-7) {
            const dy = Math.sqrt(Math.max(0, c.r * c.r - dx * dx));
            candidates.push({ x: xg, y: c.k + dy });
            if (dy > 1e-7) candidates.push({ x: xg, y: c.k - dy });
          }
        }
        const kyStart = Math.floor((worldY - searchR) / stepY);
        const kyEnd = Math.ceil((worldY + searchR) / stepY);
        for (let ky = kyStart; ky <= kyEnd; ky++) {
          const yg = ky * stepY;
          const dy = yg - c.k;
          if (Math.abs(dy) <= c.r + 1e-7) {
            const dx = Math.sqrt(Math.max(0, c.r * c.r - dy * dy));
            candidates.push({ x: c.h + dx, y: yg });
            if (dx > 1e-7) candidates.push({ x: c.h - dx, y: yg });
          }
        }
        let best = null;
        let bestScore = Infinity;
        candidates.forEach(pt => {
          const distPx = Math.hypot(pt.x - worldX, pt.y - worldY) * scale;
          const onX = Math.abs(pt.x / stepX - Math.round(pt.x / stepX)) < 1e-3;
          const onY = Math.abs(pt.y / stepY - Math.round(pt.y / stepY)) < 1e-3;
          const score = distPx - (onX && onY ? 8 : 0);
          if (score < bestScore) {
            bestScore = score;
            best = pt;
          }
        });
        if (best) {
          const rawDeg = (Math.atan2(best.y - c.k, best.x - c.h) * 180) / Math.PI;
          const deg = Math.round(normalizeDeg(rawDeg) * 100) / 100;
          return {
            handleId: "point",
            x: best.x,
            y: best.y,
            deg,
            dist: pixDist
          };
        }
      }

      const rawDeg = (Math.atan2(worldY - c.k, worldX - c.h) * 180) / Math.PI;
      const deg = Math.round(normalizeDeg(rawDeg) * 10) / 10;
      const rad = (deg * Math.PI) / 180;
      return {
        handleId: "point",
        x: c.h + c.r * Math.cos(rad),
        y: c.k + c.r * Math.sin(rad),
        deg,
        dist: pixDist
      };
    },
    getEditableHandleCoords(p) {
      const pt = getPointOnCircle(p);
      return { x: pt.x, y: pt.y };
    },
    validateHandleX(xVal, p) {
      const c = getCircleParams(p);
      if (!Number.isFinite(xVal)) return { valid: false };
      if (Math.abs(xVal - c.h) > c.r + 1e-4) return { valid: false };
      const dx = Math.max(-c.r, Math.min(c.r, xVal - c.h));
      const dyAbs = Math.sqrt(Math.max(0, c.r * c.r - dx * dx));
      const degUp = normalizeDeg((Math.atan2(dyAbs, dx) * 180) / Math.PI);
      const degDown = normalizeDeg((Math.atan2(-dyAbs, dx) * 180) / Math.PI);
      const chosen = angularDiffDeg(degUp, c.pointAngle) <= angularDiffDeg(degDown, c.pointAngle)
        ? degUp
        : degDown;
      p.pointAngle = chosen;
      const pt = getPointOnCircle(p);
      return { valid: true, x: pt.x, y: pt.y, paramsChanged: true };
    },
    validateHandleY(yVal, p) {
      const c = getCircleParams(p);
      if (!Number.isFinite(yVal)) return { valid: false };
      if (Math.abs(yVal - c.k) > c.r + 1e-4) return { valid: false };
      const dy = Math.max(-c.r, Math.min(c.r, yVal - c.k));
      const dxAbs = Math.sqrt(Math.max(0, c.r * c.r - dy * dy));
      const degRight = normalizeDeg((Math.atan2(dy, dxAbs) * 180) / Math.PI);
      const degLeft = normalizeDeg((Math.atan2(dy, -dxAbs) * 180) / Math.PI);
      const chosen = angularDiffDeg(degRight, c.pointAngle) <= angularDiffDeg(degLeft, c.pointAngle)
        ? degRight
        : degLeft;
      p.pointAngle = chosen;
      const pt = getPointOnCircle(p);
      return { valid: true, x: pt.x, y: pt.y, paramsChanged: true };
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
      const hoveredHandleId = options && options.hoveredHandleId;
      const draggingHandleId = options && options.draggingHandleId;
      const tc = window.getLabThemeColors();
      const plotColor = (p && p.plotColor) || this.defaultColor;

      const c = getCircleParams(p);
      const pt = getPointOnCircle(p);

      const centerPx = cx + c.h * scale;
      const centerPy = cy - c.k * scale;
      const radiusPx = c.r * scale;
      const pointPx = cx + pt.x * scale;
      const pointPy = cy - pt.y * scale;

      // Subtle translucent interior wash for active circle
      ctx.save();
      ctx.beginPath();
      ctx.arc(centerPx, centerPy, radiusPx, 0, Math.PI * 2);
      if (isActive) {
        ctx.fillStyle = plotColor;
        ctx.globalAlpha = tc.isLight ? 0.06 : 0.08;
        ctx.fill();
      }
      ctx.strokeStyle = plotColor;
      ctx.globalAlpha = isActive ? 1 : 0.74;
      ctx.lineWidth = isActive ? 3 : 2.1;
      ctx.stroke();
      ctx.restore();

      const canvasEngine = window.LabCore && window.LabCore.canvas;
      const vis = canvasEngine && typeof canvasEngine.getAnnotationVisibility === "function"
        ? canvasEngine.getAnnotationVisibility()
        : { showPoint: true, showLabels: true };

      if (isActive && vis.showLabels) {
        // Dashed radius line from C to P(x; y)
        ctx.save();
        ctx.strokeStyle = plotColor;
        ctx.globalAlpha = 0.52;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(centerPx, centerPy);
        ctx.lineTo(pointPx, pointPy);
        ctx.stroke();
        ctx.restore();

        // Midpoint radius label along C -> P when segment is wide enough
        if (radiusPx >= 56) {
          const midPx = (centerPx + pointPx) / 2;
          const midPy = (centerPy + pointPy) / 2;
          const rTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "r", 2) : fixNum(c.r);
          drawCircleMarkerLabel(
            ctx,
            width,
            height,
            midPx,
            midPy,
            ["r = ", rTok],
            plotColor,
            { align: "center", valign: "above", anchorRadius: 4 }
          );
        }
      }

      // Center marker C(h; k)
      const cRad = isActive ? 4.8 : 3.8;
      ctx.save();
      ctx.globalAlpha = isActive ? 1 : 0.74;
      ctx.fillStyle = tc.pointHalo;
      ctx.beginPath();
      ctx.arc(centerPx, centerPy, cRad + 1.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = plotColor;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(centerPx, centerPy, cRad, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = plotColor;
      ctx.beginPath();
      ctx.arc(centerPx, centerPy, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (isActive && vis.showLabels) {
        const hTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "h", 2) : fixNum(c.h);
        const kTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "k", 2) : fixNum(c.k);
        drawCircleMarkerLabel(
          ctx,
          width,
          height,
          centerPx,
          centerPy,
          ["C(", hTok, "; ", kTok, ")"],
          plotColor,
          { align: "center", valign: "below", anchorRadius: cRad + 4 }
        );
      }

      // Draggable perimeter point P(x; y) with inline editable pill
      if (window.renderCurvePoint) {
        window.renderCurvePoint(ctx, width, height, {
          x: pt.x,
          y: pt.y,
          color: plotColor,
          isActive,
          isHovered: hoveredHandleId === "point",
          isDragging: draggingHandleId === "point",
          isLabelHovered: Boolean(options && options.isLabelHovered),
          hideLabel: Boolean(options && options.hideLabel),
          tabIndex: options && options.tabIndex,
          view
        });
      }

      // Always-visible color-matched circle sign (c, d, e...) near perimeter
      if (options && options.graphName && canvasEngine && typeof canvasEngine.renderGraphNameSign === "function") {
        const tabIdx = Number.isFinite(options.tabIndex) ? options.tabIndex : 0;
        const prefDeg = normalizeDeg(135 + tabIdx * 55);
        const placedBoxes = typeof canvasEngine.getPlacedLabels === "function"
          ? canvasEngine.getPlacedLabels()
          : [];
        let bestSign = null;
        for (let deg = 0; deg < 360; deg += 15) {
          const rad = (deg * Math.PI) / 180;
          const sx = centerPx + radiusPx * Math.cos(rad);
          const sy = centerPy - radiusPx * Math.sin(rad);
          const inView = sx >= 28 && sx <= width - 28 && sy >= 36 && sy <= height - 28;
          let score = angularDiffDeg(deg, prefDeg) * 0.4;
          if (!inView) {
            const outX = Math.max(0, 28 - sx, sx - (width - 28));
            const outY = Math.max(0, 36 - sy, sy - (height - 28));
            score += 4000 + (outX + outY) * 20;
          }
          const dP = angularDiffDeg(deg, c.pointAngle);
          if (dP < 36) score += (36 - dP) * 35;
          const dRay = angularDiffDeg(deg, 315);
          if (dRay < 26) score += (26 - dRay) * 25;
          for (let j = 0; j < placedBoxes.length; j++) {
            const b = placedBoxes[j];
            const dBox = Math.hypot(sx - (b.x + b.w / 2), sy - (b.y + b.h / 2));
            if (dBox < 54) score += (54 - dBox) * 20;
          }
          if (!bestSign || score < bestSign.score) {
            bestSign = {
              px: Math.max(24, Math.min(width - 24, sx)),
              py: Math.max(30, Math.min(height - 30, sy)),
              cos: Math.cos(rad),
              sin: Math.sin(rad),
              score
            };
          }
        }
        if (bestSign) {
          canvasEngine.renderGraphNameSign(ctx, width, height, {
            px: bestSign.px,
            py: bestSign.py,
            text: options.graphName.canvasText,
            color: plotColor,
            isActive,
            align: bestSign.cos >= 0.25 ? "right" : bestSign.cos <= -0.25 ? "left" : "center",
            valign: bestSign.sin >= 0 ? "above" : "below",
            anchorRadius: 5,
            drawLeader: true
          });
        }
      }

      return window.t("math.circleOverlay", {
        h: fixNum(c.h),
        k: fixNum(c.k),
        r: fixNum(c.r),
        x: fixNum(pt.x),
        y: fixNum(pt.y)
      });
    },
    render(ctx, width, height, p, _simState, view) {
      this.renderBackground(ctx, width, height, view);
      return this.renderCurve(ctx, width, height, p, {
        isActive: true,
        multi: false,
        view
      });
    }
  });
})();
