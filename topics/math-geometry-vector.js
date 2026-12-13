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

  function snapCoord(val, zoom) {
    const step = zoom >= 10 ? 0.005 : zoom >= 3 ? 0.02 : 0.05;
    const snapped = Math.round(val / step) * step;
    return Number(snapped.toFixed(4));
  }

  function syncFromCartesian(p) {
    const rawVx = Number.isFinite(Number(p.vx)) ? Number(p.vx) : 0;
    const rawVy = Number.isFinite(Number(p.vy)) ? Number(p.vy) : 0;
    const vx = Math.abs(rawVx) < 1e-9 ? 0 : rawVx;
    const vy = Math.abs(rawVy) < 1e-9 ? 0 : rawVy;
    const mag = Math.hypot(vx, vy);
    p.vx = vx;
    p.vy = vy;
    p.mag = Number(mag.toFixed(3));
    if (mag > 1e-6) {
      const deg = (Math.atan2(vy, vx) * 180) / Math.PI;
      p.angle = Number(deg.toFixed(2));
    }
    p._lastVx = p.vx;
    p._lastVy = p.vy;
    p._lastMag = p.mag;
    p._lastAngle = p.angle;
  }

  function syncFromPolar(p) {
    const mag = Math.max(0, Number.isFinite(Number(p.mag)) ? Number(p.mag) : 0);
    const angle = Number.isFinite(Number(p.angle)) ? Number(p.angle) : 0;
    const rad = (angle * Math.PI) / 180;
    p.mag = Number(mag.toFixed(3));
    p.angle = Number(angle.toFixed(2));
    p.vx = Number((mag * Math.cos(rad)).toFixed(3));
    p.vy = Number((mag * Math.sin(rad)).toFixed(3));
    if (Math.abs(p.vx) < 1e-9) p.vx = 0;
    if (Math.abs(p.vy) < 1e-9) p.vy = 0;
    p._lastVx = p.vx;
    p._lastVy = p.vy;
    p._lastMag = p.mag;
    p._lastAngle = p.angle;
  }

  function syncCoupledParams(p) {
    if (!p) return;
    if (p._lastVx === undefined) {
      syncFromCartesian(p);
      return;
    }
    const cartChanged =
      Math.abs((p.vx || 0) - p._lastVx) > 1e-9 ||
      Math.abs((p.vy || 0) - p._lastVy) > 1e-9;
    const polarChanged =
      Math.abs((p.mag || 0) - p._lastMag) > 1e-9 ||
      Math.abs((p.angle || 0) - p._lastAngle) > 1e-9;

    if (cartChanged) {
      syncFromCartesian(p);
    } else if (polarChanged) {
      syncFromPolar(p);
    }
  }

  function getVectorMetrics(p) {
    const vx = Number.isFinite(Number(p && p.vx)) ? Number(p.vx) : 4;
    const vy = Number.isFinite(Number(p && p.vy)) ? Number(p.vy) : 3;
    const mag = Math.hypot(vx, vy);
    const rad = mag > 1e-9
      ? Math.atan2(vy, vx)
      : ((Number.isFinite(Number(p && p.angle)) ? Number(p.angle) : 0) * Math.PI) / 180;
    const deg = (rad * 180) / Math.PI;
    return { vx, vy, mag, rad, deg };
  }

  function drawVectorBadge(ctx, width, height, px, py, tokens, color, opts) {
    const canvasEngine = window.LabCore && window.LabCore.canvas;
    if (!canvasEngine) return;
    if (typeof canvasEngine.drawTokenBadge === "function") {
      canvasEngine.drawTokenBadge(ctx, width, height, px, py, tokens, color, {
        align: (opts && opts.align) || "right",
        valign: (opts && opts.valign) || "above",
        anchorRadius: (opts && opts.anchorRadius) || 6
      });
    }
  }

  window.registerTopic({
    id: "vector-explorer",
    categoryKey: "algebra",
    category: "Mathematics • Algebra",
    title: "2D Vectors",
    get defaultColor() {
      return window.getLabThemeColors().presetPlots[2];
    },
    genericFormula: [
      String.raw`\vec{v} = \begin{pmatrix} v_x \\ v_y \end{pmatrix}`,
      String.raw`|\vec{v}| = \sqrt{v_x^2 + v_y^2}, \quad \varphi = \operatorname{atan2}(v_y, v_x)`
    ].join("\n"),
    description: "Drag the vector tip or adjust components (vₓ; vᵧ), magnitude |v|, and angle φ to explore 2D vectors and compare multiple vectors.",
    animated: false,
    sliders: [
      { id: "vx", label: "vₓ - x component", min: -12, max: 12, step: 0.1, default: 4, unit: "" },
      { id: "vy", label: "vᵧ - y component", min: -12, max: 12, step: 0.1, default: 3, unit: "" },
      { id: "mag", label: "|v| - magnitude", min: 0, max: 17, step: 0.1, default: 5, strictMin: 0, unit: "" },
      { id: "angle", label: "φ - angle", min: -180, max: 180, step: 1, default: 36.87, strictMin: -180, strictMax: 180, unit: "°" }
    ],
    onParamChange(p) {
      syncCoupledParams(p);
    },
    getDefaultView(width, height, pOrList) {
      const list = Array.isArray(pOrList) && pOrList.length > 0 ? pOrList : [pOrList || {}];
      let minX = -1;
      let maxX = 4;
      let minY = -1;
      let maxY = 3;
      list.forEach(item => {
        const v = getVectorMetrics(item);
        minX = Math.min(minX, 0, v.vx);
        maxX = Math.max(maxX, 0, v.vx);
        minY = Math.min(minY, 0, v.vy);
        maxY = Math.max(maxY, 0, v.vy);
      });
      const pad = Math.max(1.8, Math.max(maxX - minX, maxY - minY) * 0.22);
      return window.LabCore.canvas.computeAutoFramedView(
        width,
        height,
        {
          minX: minX - pad,
          maxX: maxX + pad,
          minY: minY - pad,
          maxY: maxY + pad
        },
        { minSpan: 10 }
      );
    },
    getFormulaLatex(p) {
      const v = getVectorMetrics(p);
      const vxLatex = window.formatLabLatexVal ? window.formatLabLatexVal(p, "vx") : String(fmtClean(v.vx));
      const vyLatex = window.formatLabLatexVal ? window.formatLabLatexVal(p, "vy") : String(fmtClean(v.vy));
      const magStr = window.getLabParamFraction && window.getLabParamFraction(p, "mag") && window.formatLabLatexVal
        ? window.formatLabLatexVal(p, "mag")
        : fixNum(v.mag, 2);
      return String.raw`\vec{v} = (${vxLatex};\; ${vyLatex}), \quad |\vec{v}| = ${magStr}`;
    },
    getLiveValuesHTML(p) {
      const v = getVectorMetrics(p);
      const vxLive = window.formatLabLiveVal ? window.formatLabLiveVal(p, "vx", 2) : fixNum(v.vx);
      const vyLive = window.formatLabLiveVal ? window.formatLabLiveVal(p, "vy", 2) : fixNum(v.vy);
      const magLive = window.getLabParamFraction && window.getLabParamFraction(p, "mag") && window.formatLabLiveVal
        ? window.formatLabLiveVal(p, "mag", 2)
        : fixNum(v.mag);
      const degLive = window.getLabParamFraction && window.getLabParamFraction(p, "angle") && window.formatLabLiveVal
        ? window.formatLabLiveVal(p, "angle", 1)
        : fixNum(v.deg, 1);
      const unitLine = v.mag > 1e-6
        ? window.t("math.vectorUnit", {
            ux: fixNum(v.vx / v.mag, 3),
            uy: fixNum(v.vy / v.mag, 3)
          })
        : window.t("math.vectorZeroUnit");
      return [
        window.t("math.vectorComponents", { vx: vxLive, vy: vyLive }),
        window.t("math.vectorMagnitude", { mag: magLive }),
        window.t("math.vectorAngle", { deg: degLive, rad: fixNum(v.rad, 3) }),
        unitLine
      ].join("<br>");
    },
    getInteractiveHandles(p) {
      const v = getVectorMetrics(p);
      return [
        { id: "tip", x: v.vx, y: v.vy, hitRadius: 17, editableLabel: true }
      ];
    },
    dragInteractiveHandle(handleId, worldX, worldY, p, view, options) {
      if (handleId !== "tip") return { paramsChanged: false };
      const zoom = view && Number.isFinite(view.zoom) ? view.zoom : 1;
      if (options && options.snapToGrid && window.LabCore && window.LabCore.canvas && typeof window.LabCore.canvas.getGridSteps === "function") {
        const scale = 32 * zoom;
        const { stepX, stepY } = window.LabCore.canvas.getGridSteps(scale, this);
        const snapAxis = (v, step) => {
          const clean = Number((Math.round(v / step) * step).toFixed(6));
          return Object.is(clean, -0) || Math.abs(clean) < 1e-12 ? 0 : clean;
        };
        p.vx = snapAxis(worldX, stepX);
        p.vy = snapAxis(worldY, stepY);
      } else {
        p.vx = snapCoord(worldX, zoom);
        p.vy = snapCoord(worldY, zoom);
      }
      syncFromCartesian(p);
      return { paramsChanged: true };
    },
    getEditableHandleCoords(p) {
      const v = getVectorMetrics(p);
      return { x: v.vx, y: v.vy };
    },
    validateHandleX(xVal, p) {
      if (!Number.isFinite(xVal)) return { valid: false };
      p.vx = Math.abs(xVal) < 1e-9 ? 0 : xVal;
      syncFromCartesian(p);
      return { valid: true, x: p.vx, y: p.vy, paramsChanged: true };
    },
    validateHandleY(yVal, p) {
      if (!Number.isFinite(yVal)) return { valid: false };
      p.vy = Math.abs(yVal) < 1e-9 ? 0 : yVal;
      syncFromCartesian(p);
      return { valid: true, x: p.vx, y: p.vy, paramsChanged: true };
    },
    getTransformGizmo(p, view) {
      const v = getVectorMetrics(p);
      const zoom = view && Number.isFinite(view.zoom) ? view.zoom : 1;
      const scale = 32 * zoom;
      const lenPx = v.mag * scale;
      const nearEast = Math.abs(Math.sin(v.rad)) < 0.35 && Math.cos(v.rad) > 0;
      const stretchDistPx = nearEast ? lenPx + 78 : Math.max(lenPx + 36, 68);
      const rotRadiusPx = Math.max(Math.min(lenPx * 0.68, 92), 46);
      const vxTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "vx", 2) : fixNum(v.vx);
      const vyTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "vy", 2) : fixNum(v.vy);
      const magTok = window.getLabParamFraction && window.getLabParamFraction(p, "mag") && window.formatLabCanvasVal
        ? window.formatLabCanvasVal(p, "mag", 2)
        : fixNum(v.mag);
      const degTok = window.getLabParamFraction && window.getLabParamFraction(p, "angle") && window.formatLabCanvasVal
        ? window.formatLabCanvasVal(p, "angle", 1)
        : fixNum(v.deg, 1);
      return {
        anchor: { x: v.vx, y: v.vy },
        controls: [
          { id: "anchor", kind: "anchor", readout: ["v = (", vxTok, "; ", vyTok, ")"] },
          { id: "shiftX", kind: "shiftX", readout: ["vₓ = ", vxTok] },
          { id: "shiftY", kind: "shiftY", readout: ["vᵧ = ", vyTok] },
          {
            id: "stretchRay",
            kind: "stretchRay",
            originX: 0,
            originY: 0,
            angleRad: v.rad,
            distPx: stretchDistPx,
            readout: ["|v| = ", magTok]
          },
          {
            id: "rotate",
            kind: "rotate",
            pivotX: 0,
            pivotY: 0,
            angleRad: v.rad,
            radiusPx: rotRadiusPx,
            readout: ["φ = ", degTok, "°"]
          }
        ]
      };
    },
    applyTransformGizmo(handleId, info, p) {
      if (handleId === "anchor") {
        p.vx = info.snapShiftX((Number(info.startParams.vx) || 0) + info.dxWorld, 0.05);
        p.vy = info.snapShiftY((Number(info.startParams.vy) || 0) + info.dyWorld, 0.05);
        syncFromCartesian(p);
        return { paramsChanged: true };
      }
      if (handleId === "shiftX") {
        p.vx = info.snapShiftX((Number(info.startParams.vx) || 0) + info.dxWorld, 0.05);
        syncFromCartesian(p);
        return { paramsChanged: true };
      }
      if (handleId === "shiftY") {
        p.vy = info.snapShiftY((Number(info.startParams.vy) || 0) + info.dyWorld, 0.05);
        syncFromCartesian(p);
        return { paramsChanged: true };
      }
      if (handleId === "stretchRay") {
        const startVx = Number(info.startParams.vx) || 0;
        const startVy = Number(info.startParams.vy) || 0;
        const startMag = Math.hypot(startVx, startVy);
        const startRad = startMag > 1e-9
          ? Math.atan2(startVy, startVx)
          : ((Number(info.startParams.angle) || 0) * Math.PI) / 180;
        const ux = Math.cos(startRad);
        const uy = Math.sin(startRad);
        const deltaMag = info.dxWorld * ux + info.dyWorld * uy;
        p.mag = Math.max(0, info.snapCoord(startMag + deltaMag, 0.05));
        p.angle = Number(((startRad * 180) / Math.PI).toFixed(2));
        syncFromPolar(p);
        return { paramsChanged: true };
      }
      if (handleId === "rotate") {
        if (Math.hypot(info.worldX, info.worldY) < 1e-6) return { paramsChanged: false };
        const deg = (Math.atan2(info.worldY, info.worldX) * 180) / Math.PI;
        const startVx = Number(info.startParams.vx) || 0;
        const startVy = Number(info.startParams.vy) || 0;
        const startMag = Math.hypot(startVx, startVy);
        p.mag = Number((startMag > 1e-9 ? startMag : (Number(info.startParams.mag) || 0)).toFixed(3));
        p.angle = Math.round(deg * 10) / 10;
        syncFromPolar(p);
        return { paramsChanged: true };
      }
      return { paramsChanged: false };
    },
    resetTransformAnchor() {
      return { paramsChanged: false };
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
      const emphasized = Boolean(hoveredHandleId === "tip" || draggingHandleId === "tip");
      const tc = window.getLabThemeColors();
      const plotColor = (p && p.plotColor) || this.defaultColor;
      const isLight =
        typeof document !== "undefined" &&
        document.documentElement.dataset.theme === "light";

      const v = getVectorMetrics(p);
      const tipPx = cx + v.vx * scale;
      const tipPy = cy - v.vy * scale;
      const lenPx = Math.hypot(tipPx - cx, tipPy - cy);

      const canvasEngine = window.LabCore && window.LabCore.canvas;
      const vis = canvasEngine && typeof canvasEngine.getAnnotationVisibility === "function"
        ? canvasEngine.getAnnotationVisibility()
        : { showPoint: true, showLabels: true };

      if (isActive) {
        // Orthogonal projection legs (0,0) -> (vx, 0) -> (vx, vy)
        if (Math.abs(v.vx) > 1e-4 && Math.abs(v.vy) > 1e-4) {
          ctx.save();
          ctx.strokeStyle = plotColor;
          ctx.globalAlpha = 0.45;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(tipPx, cy);
          ctx.lineTo(tipPx, tipPy);
          ctx.stroke();
          ctx.setLineDash([]);

          // Right-angle corner marker at (vx, 0)
          const legX = Math.abs(tipPx - cx);
          const legY = Math.abs(tipPy - cy);
          if (legX >= 20 && legY >= 20) {
            const sq = 8;
            const sx = tipPx >= cx ? -sq : sq;
            const sy = tipPy <= cy ? -sq : sq;
            ctx.globalAlpha = 0.55;
            ctx.beginPath();
            ctx.moveTo(tipPx + sx, cy);
            ctx.lineTo(tipPx + sx, cy + sy);
            ctx.lineTo(tipPx, cy + sy);
            ctx.stroke();
          }
          ctx.restore();

          if (vis.showLabels && legX >= 42) {
            const vxTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "vx", 2) : fixNum(v.vx);
            drawVectorBadge(
              ctx,
              width,
              height,
              (cx + tipPx) / 2,
              cy,
              ["vₓ = ", vxTok],
              plotColor,
              { align: "center", valign: v.vy >= 0 ? "below" : "above", anchorRadius: 5 }
            );
          }
          if (vis.showLabels && legY >= 42) {
            const vyTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "vy", 2) : fixNum(v.vy);
            drawVectorBadge(
              ctx,
              width,
              height,
              tipPx,
              (cy + tipPy) / 2,
              ["vᵧ = ", vyTok],
              plotColor,
              { align: v.vx >= 0 ? "right" : "left", valign: "middle", anchorRadius: 5 }
            );
          }
        }

        // Direction angle arc around origin
        if (v.mag > 1e-4 && lenPx >= 26) {
          const arcR = Math.min(34, Math.max(18, lenPx * 0.35));
          ctx.save();
          ctx.strokeStyle = plotColor;
          ctx.globalAlpha = 0.72;
          ctx.lineWidth = 1.7;
          ctx.beginPath();
          ctx.arc(cx, cy, arcR, 0, -v.rad, v.rad >= 0);
          ctx.stroke();
          ctx.restore();

          if (vis.showLabels) {
            const bisectorAngle = -v.rad / 2;
            const lblR = arcR + 14;
            const degTok = window.getLabParamFraction && window.getLabParamFraction(p, "angle") && window.formatLabCanvasVal
              ? window.formatLabCanvasVal(p, "angle", 1)
              : fixNum(v.deg, 1);
            drawVectorBadge(
              ctx,
              width,
              height,
              cx + lblR * Math.cos(bisectorAngle),
              cy + lblR * Math.sin(bisectorAngle),
              ["φ = ", degTok, "°"],
              plotColor,
              { align: "center", valign: "middle", anchorRadius: 4 }
            );
          }
        }
      }

      // Vector Arrow Shaft & Head
      ctx.save();
      ctx.globalAlpha = isActive || emphasized ? 1 : 0.76;
      ctx.strokeStyle = plotColor;
      ctx.fillStyle = plotColor;
      ctx.lineWidth = isActive ? (emphasized ? 3.5 : 3) : 2.2;
      ctx.lineCap = "round";

      if (lenPx > 4) {
        const ux = (tipPx - cx) / lenPx;
        const uy = (tipPy - cy) / lenPx;
        const headLen = Math.min(lenPx * 0.45, isActive ? 13 : 10);
        const headWidth = headLen * 0.48;
        const basePx = tipPx - ux * (headLen * 0.85);
        const basePy = tipPy - uy * (headLen * 0.85);

        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(basePx, basePy);
        ctx.stroke();

        // Crisp triangular arrowhead
        const perpX = -uy;
        const perpY = ux;
        ctx.beginPath();
        ctx.moveTo(tipPx, tipPy);
        ctx.lineTo(tipPx - ux * headLen + perpX * headWidth, tipPy - uy * headLen + perpY * headWidth);
        ctx.lineTo(tipPx - ux * headLen - perpX * headWidth, tipPy - uy * headLen - perpY * headWidth);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(tipPx, tipPy, isActive ? 5 : 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hover/drag feedback halo around tip
      if (isActive && emphasized) {
        ctx.strokeStyle = tc.pointStroke;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(tipPx, tipPy, 10, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Magnitude midpoint badge & active tip inline-editable pill
      if (isActive) {
        if (vis.showLabels && lenPx >= 64) {
          const magTok = window.getLabParamFraction && window.getLabParamFraction(p, "mag") && window.formatLabCanvasVal
            ? window.formatLabCanvasVal(p, "mag", 2)
            : fixNum(v.mag);
          drawVectorBadge(
            ctx,
            width,
            height,
            (cx + tipPx) / 2,
            (cy + tipPy) / 2,
            ["|v| = ", magTok],
            plotColor,
            { align: "left", valign: "above", anchorRadius: 5 }
          );
        }

        const vxFrac = window.getLabParamFraction ? window.getLabParamFraction(p, "vx") : null;
        const vyFrac = window.getLabParamFraction ? window.getLabParamFraction(p, "vy") : null;
        if (canvasEngine && typeof canvasEngine.renderMovingObjectLabel === "function") {
          canvasEngine.renderMovingObjectLabel(ctx, width, height, {
            x: v.vx,
            y: v.vy,
            xFraction: vxFrac,
            yFraction: vyFrac,
            color: plotColor,
            view,
            unit: "",
            tabIndex: options && options.tabIndex,
            hideLabel: Boolean(options && options.hideLabel),
            isLabelHovered: Boolean(options && options.isLabelHovered),
            hitRadius: 12
          });
        }
      }

      return window.t("math.vectorOverlay", {
        vx: fixNum(v.vx),
        vy: fixNum(v.vy),
        mag: fixNum(v.mag),
        deg: fixNum(v.deg, 1)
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
