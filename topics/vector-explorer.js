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
    const vx = Number.isFinite(Number(p.vx)) ? Number(p.vx) : 0;
    const vy = Number.isFinite(Number(p.vy)) ? Number(p.vy) : 0;
    const mag = Math.hypot(vx, vy);
    p.vx = Number(vx.toFixed(4));
    p.vy = Number(vy.toFixed(4));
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

  function drawVectorBadge(ctx, width, height, px, py, text, color, opts) {
    const canvasEngine = window.LabCore && window.LabCore.canvas;
    if (!canvasEngine || typeof canvasEngine.placeNonOverlappingLabelBox !== "function") return;
    const isLight =
      typeof document !== "undefined" &&
      document.documentElement.dataset.theme === "light";

    const baseFont = "600 11px monospace";
    ctx.save();
    ctx.font = baseFont;
    const textW = typeof canvasEngine.measureRichBadgeText === "function"
      ? canvasEngine.measureRichBadgeText(ctx, text, baseFont)
      : ctx.measureText(text).width;
    const padX = 6;
    const boxW = textW + padX * 2;
    const boxH = 19;

    const placed = canvasEngine.placeNonOverlappingLabelBox(width, height, px, py, boxW, boxH, {
      align: (opts && opts.align) || "right",
      valign: (opts && opts.valign) || "above",
      anchorRadius: (opts && opts.anchorRadius) || 6
    });

    const r = 5;
    ctx.beginPath();
    ctx.moveTo(placed.lx + r, placed.ly);
    ctx.lineTo(placed.lx + boxW - r, placed.ly);
    ctx.quadraticCurveTo(placed.lx + boxW, placed.ly, placed.lx + boxW, placed.ly + r);
    ctx.lineTo(placed.lx + boxW, placed.ly + boxH - r);
    ctx.quadraticCurveTo(placed.lx + boxW, placed.ly + boxH, placed.lx + boxW - r, placed.ly + boxH);
    ctx.lineTo(placed.lx + r, placed.ly + boxH);
    ctx.quadraticCurveTo(placed.lx, placed.ly + boxH, placed.lx, placed.ly + boxH - r);
    ctx.lineTo(placed.lx, placed.ly + r);
    ctx.quadraticCurveTo(placed.lx, placed.ly, placed.lx + r, placed.ly);
    ctx.closePath();

    ctx.fillStyle = isLight ? "rgba(255, 255, 255, 0.92)" : "rgba(15, 23, 42, 0.9)";
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.globalAlpha = 0.98;
    ctx.fillStyle = isLight ? "#0f172a" : "#e2e8f0";
    ctx.textBaseline = "middle";
    if (typeof canvasEngine.fillRichBadgeText === "function") {
      canvasEngine.fillRichBadgeText(ctx, text, placed.lx + padX, placed.ly + boxH / 2 + 0.5, baseFont);
    } else {
      ctx.fillText(text, placed.lx + padX, placed.ly + boxH / 2 + 0.5);
    }
    ctx.restore();
  }

  window.registerTopic({
    id: "vector-explorer",
    categoryKey: "algebra",
    category: "Mathematics • Algebra",
    title: "2D Vectors",
    defaultColor: "#34d399",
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
      return String.raw`\vec{v} = (${fmtClean(v.vx)};\; ${fmtClean(v.vy)}), \quad |\vec{v}| = ${fixNum(v.mag, 2)}`;
    },
    getLiveValuesHTML(p) {
      const v = getVectorMetrics(p);
      const unitLine = v.mag > 1e-6
        ? window.t("math.vectorUnit", {
            ux: fixNum(v.vx / v.mag, 3),
            uy: fixNum(v.vy / v.mag, 3)
          })
        : window.t("math.vectorZeroUnit");
      return [
        window.t("math.vectorComponents", { vx: fixNum(v.vx), vy: fixNum(v.vy) }),
        window.t("math.vectorMagnitude", { mag: fixNum(v.mag) }),
        window.t("math.vectorAngle", { deg: fixNum(v.deg, 1), rad: fixNum(v.rad, 3) }),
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
      p.vx = Number(xVal.toFixed(4));
      syncFromCartesian(p);
      return { valid: true, x: p.vx, y: p.vy, paramsChanged: true };
    },
    validateHandleY(yVal, p) {
      if (!Number.isFinite(yVal)) return { valid: false };
      p.vy = Number(yVal.toFixed(4));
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
      return {
        anchor: { x: v.vx, y: v.vy },
        controls: [
          { id: "anchor", kind: "anchor", readout: `v = (${fixNum(v.vx)}; ${fixNum(v.vy)})` },
          { id: "shiftX", kind: "shiftX", readout: `vₓ = ${fixNum(v.vx)}` },
          { id: "shiftY", kind: "shiftY", readout: `vᵧ = ${fixNum(v.vy)}` },
          {
            id: "stretchRay",
            kind: "stretchRay",
            originX: 0,
            originY: 0,
            angleRad: v.rad,
            distPx: stretchDistPx,
            readout: `|v| = ${fixNum(v.mag)}`
          },
          {
            id: "rotate",
            kind: "rotate",
            pivotX: 0,
            pivotY: 0,
            angleRad: v.rad,
            radiusPx: rotRadiusPx,
            readout: `φ = ${fixNum(v.deg, 1)}°`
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
      const plotColor = (p && p.plotColor) || "#34d399";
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
            drawVectorBadge(
              ctx,
              width,
              height,
              (cx + tipPx) / 2,
              cy,
              `vₓ = ${fixNum(v.vx)}`,
              plotColor,
              { align: "center", valign: v.vy >= 0 ? "below" : "above", anchorRadius: 5 }
            );
          }
          if (vis.showLabels && legY >= 42) {
            drawVectorBadge(
              ctx,
              width,
              height,
              tipPx,
              (cy + tipPy) / 2,
              `vᵧ = ${fixNum(v.vy)}`,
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
            drawVectorBadge(
              ctx,
              width,
              height,
              cx + lblR * Math.cos(bisectorAngle),
              cy + lblR * Math.sin(bisectorAngle),
              `φ = ${fixNum(v.deg, 1)}°`,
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
        ctx.strokeStyle = isLight ? "rgba(15, 23, 42, 0.35)" : "rgba(255, 255, 255, 0.75)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(tipPx, tipPy, 10, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Magnitude midpoint badge & active tip inline-editable pill
      if (isActive) {
        if (vis.showLabels && lenPx >= 64) {
          drawVectorBadge(
            ctx,
            width,
            height,
            (cx + tipPx) / 2,
            (cy + tipPy) / 2,
            `|v| = ${fixNum(v.mag)}`,
            plotColor,
            { align: "left", valign: "above", anchorRadius: 5 }
          );
        }

        if (canvasEngine && typeof canvasEngine.renderMovingObjectLabel === "function") {
          canvasEngine.renderMovingObjectLabel(ctx, width, height, {
            x: v.vx,
            y: v.vy,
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
