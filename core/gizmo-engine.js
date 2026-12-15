(function () {
  window.LabCore = window.LabCore || {};

  function getThemeColors() {
    return window.getLabThemeColors ? window.getLabThemeColors() : {};
  }

  function getMetrics(width, height, view) {
    if (window.LabCore && window.LabCore.canvas && typeof window.LabCore.canvas.getCoordinateMetrics === "function") {
      return window.LabCore.canvas.getCoordinateMetrics(width, height, view);
    }
    const zoom = view && Number.isFinite(view.zoom) ? view.zoom : 1;
    const ox = view && Number.isFinite(view.offsetX) ? view.offsetX : 0;
    const oy = view && Number.isFinite(view.offsetY) ? view.offsetY : 0;
    return { scale: 32 * zoom, cx: width / 2 + ox, cy: height / 2 + oy };
  }

  function snapStep(val, step) {
    const s = Number.isFinite(step) && step > 0 ? step : 0.1;
    const snapped = Math.round(val / s) * s;
    const clean = Number(snapped.toFixed(6));
    return Object.is(clean, -0) ? 0 : clean;
  }

  function getGridSteps(scalePx, topic) {
    const canvasEngine = window.LabCore && window.LabCore.canvas;
    if (canvasEngine && typeof canvasEngine.getGridSteps === "function") {
      return canvasEngine.getGridSteps(scalePx, topic);
    }
    return { stepX: 1, stepY: 1 };
  }

  function snapGridAxis(val, step) {
    const s = Number.isFinite(step) && step > 0 ? step : 1;
    const snapped = Math.round(val / s) * s;
    const clean = Number(snapped.toFixed(6));
    return Object.is(clean, -0) || Math.abs(clean) < 1e-12 ? 0 : clean;
  }

  function adaptiveWorldStep(zoom, baseStep) {
    const z = Number.isFinite(zoom) ? zoom : 1;
    if (baseStep !== undefined && baseStep > 0) {
      if (z >= 10) return Math.min(baseStep, 0.01);
      if (z >= 3) return Math.min(baseStep, 0.05);
      return baseStep;
    }
    if (z >= 12) return 0.01;
    if (z >= 4) return 0.02;
    if (z >= 1.8) return 0.05;
    return 0.1;
  }

  function pointToSegmentDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-6) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function getHandleCursor(handle) {
    if (!handle) return "default";
    if (handle.cursor) return handle.cursor;
    switch (handle.kind) {
      case "anchor":
        return "move";
      case "shiftX":
      case "stretchX":
        return "ew-resize";
      case "shiftY":
      case "stretchY":
        return "ns-resize";
      case "stretchRay":
      case "rotate":
        return "grab";
      default:
        return "pointer";
    }
  }

  function computeLayout(topic, p, width, height, view) {
    if (!topic || typeof topic.getTransformGizmo !== "function") return null;
    const desc = topic.getTransformGizmo(p, view);
    if (!desc || !desc.anchor) return null;

    const { scale, cx, cy } = getMetrics(width, height, view);
    const ax = Number(desc.anchor.x) || 0;
    const ay = Number(desc.anchor.y) || 0;
    const anchorPx = cx + ax * scale;
    const anchorPy = cy - ay * scale;

    const handles = [];
    const controls = Array.isArray(desc.controls) ? desc.controls : [];

    controls.forEach(ctrl => {
      if (!ctrl || !ctrl.kind) return;
      const id = ctrl.id || ctrl.kind;

      if (ctrl.kind === "anchor") {
        handles.push({
          ...ctrl,
          id,
          px: anchorPx,
          py: anchorPy,
          hitType: "point",
          hitRadius: ctrl.hitRadius || 15
        });
        return;
      }

      if (ctrl.kind === "shiftX") {
        const stemStart = 12;
        const tipDist = ctrl.lengthPx || 52;
        handles.push({
          ...ctrl,
          id,
          x1: anchorPx + stemStart,
          y1: anchorPy,
          px: anchorPx + tipDist,
          py: anchorPy,
          ux: 1,
          uy: 0,
          hitType: "segment",
          hitRadius: ctrl.hitRadius || 14
        });
        return;
      }

      if (ctrl.kind === "shiftY") {
        const stemStart = 12;
        const tipDist = ctrl.lengthPx || 52;
        handles.push({
          ...ctrl,
          id,
          x1: anchorPx,
          y1: anchorPy - stemStart,
          px: anchorPx,
          py: anchorPy - tipDist,
          ux: 0,
          uy: -1,
          hitType: "segment",
          hitRadius: ctrl.hitRadius || 14
        });
        return;
      }

      if (ctrl.kind === "stretchY") {
        const offsetX = ctrl.offsetX !== undefined ? ctrl.offsetX : -44;
        const offsetY = ctrl.offsetY !== undefined ? ctrl.offsetY : 0;
        const halfLen = ctrl.halfLenPx || 18;
        const gx = anchorPx + offsetX;
        const gy = anchorPy + offsetY;
        handles.push({
          ...ctrl,
          id,
          gx,
          gy,
          x1: gx,
          y1: gy - halfLen,
          x2: gx,
          y2: gy + halfLen,
          px: gx,
          py: gy,
          ux: 0,
          uy: -1,
          connectorFrom: { x: anchorPx, y: anchorPy },
          hitType: "segment",
          hitRadius: ctrl.hitRadius || 15
        });
        return;
      }

      if (ctrl.kind === "stretchX") {
        const offsetX = ctrl.offsetX !== undefined ? ctrl.offsetX : 0;
        const offsetY = ctrl.offsetY !== undefined ? ctrl.offsetY : 44;
        const halfLen = ctrl.halfLenPx || 18;
        const gx = anchorPx + offsetX;
        const gy = anchorPy + offsetY;
        handles.push({
          ...ctrl,
          id,
          gx,
          gy,
          x1: gx - halfLen,
          y1: gy,
          x2: gx + halfLen,
          y2: gy,
          px: gx,
          py: gy,
          ux: 1,
          uy: 0,
          connectorFrom: { x: anchorPx, y: anchorPy },
          hitType: "segment",
          hitRadius: ctrl.hitRadius || 15
        });
        return;
      }

      if (ctrl.kind === "stretchRay") {
        const originWorldX = ctrl.originX !== undefined ? ctrl.originX : ax;
        const originWorldY = ctrl.originY !== undefined ? ctrl.originY : ay;
        const originPx = cx + originWorldX * scale;
        const originPy = cy - originWorldY * scale;
        const angleRad = Number.isFinite(ctrl.angleRad) ? ctrl.angleRad : 0;
        const ux = Math.cos(angleRad);
        const uy = -Math.sin(angleRad);
        const distPx = ctrl.distPx !== undefined ? ctrl.distPx : 88;
        const halfLen = ctrl.halfLenPx || 17;
        const gx = originPx + ux * distPx;
        const gy = originPy + uy * distPx;
        handles.push({
          ...ctrl,
          id,
          originPx,
          originPy,
          gx,
          gy,
          x1: gx - ux * halfLen,
          y1: gy - uy * halfLen,
          x2: gx + ux * halfLen,
          y2: gy + uy * halfLen,
          px: gx,
          py: gy,
          ux,
          uy,
          connectorFrom: { x: originPx, y: originPy },
          hitType: "segment",
          hitRadius: ctrl.hitRadius || 15
        });
        return;
      }

      if (ctrl.kind === "rotate") {
        const pivotWorldX = ctrl.pivotX !== undefined ? ctrl.pivotX : ax;
        const pivotWorldY = ctrl.pivotY !== undefined ? ctrl.pivotY : ay;
        const pivotPx = cx + pivotWorldX * scale;
        const pivotPy = cy - pivotWorldY * scale;
        const angleRad = Number.isFinite(ctrl.angleRad) ? ctrl.angleRad : 0;
        const arcRadius = ctrl.radiusPx || 70;
        const kx = pivotPx + Math.cos(angleRad) * arcRadius;
        const ky = pivotPy - Math.sin(angleRad) * arcRadius;
        handles.push({
          ...ctrl,
          id,
          pivotWorldX,
          pivotWorldY,
          pivotPx,
          pivotPy,
          arcRadius,
          angleRad,
          px: kx,
          py: ky,
          hitType: "point",
          hitRadius: ctrl.hitRadius || 16
        });
      }
    });

    return {
      desc,
      anchorWorld: { x: ax, y: ay },
      anchorPx,
      anchorPy,
      handles
    };
  }

  function findHit(topic, p, width, height, view, mx, my, options) {
    const layout = computeLayout(topic, p, width, height, view);
    if (!layout) return null;
    const touchBoost = options && options.isTouch ? 7 : 0;

    // Prioritize outer handles slightly over anchor if overlapping, or pick closest
    let best = null;
    let bestScore = Infinity;

    for (let i = layout.handles.length - 1; i >= 0; i--) {
      const h = layout.handles[i];
      const maxR = (h.hitRadius || 14) + touchBoost;
      let dist = Infinity;
      if (h.hitType === "segment") {
        dist = pointToSegmentDist(mx, my, h.x1, h.y1, h.x2 !== undefined ? h.x2 : h.px, h.y2 !== undefined ? h.y2 : h.py);
      } else {
        dist = Math.hypot(mx - h.px, my - h.py);
      }
      if (dist <= maxR) {
        // Give small tie-break priority to specific directional handles over anchor at boundary
        const priorityBias = h.kind === "anchor" ? 1.5 : 0;
        const score = dist + priorityBias;
        if (score < bestScore) {
          bestScore = score;
          best = h;
        }
      }
    }
    return best;
  }

  function beginDrag(handle, p, width, height, view, mx, my) {
    if (!handle) return null;
    const { scale, cx, cy } = getMetrics(width, height, view);
    const worldX = (mx - cx) / scale;
    const worldY = (cy - my) / scale;
    const state = {
      handleId: handle.id,
      kind: handle.kind,
      startWorldX: worldX,
      startWorldY: worldY,
      startScreenX: mx,
      startScreenY: my,
      startParams: { ...p }
    };
    if (handle.kind === "rotate") {
      const pivotWorldX = handle.pivotWorldX !== undefined
        ? handle.pivotWorldX
        : (handle.pivotPx !== undefined ? (handle.pivotPx - cx) / scale : 0);
      const pivotWorldY = handle.pivotWorldY !== undefined
        ? handle.pivotWorldY
        : (handle.pivotPy !== undefined ? (cy - handle.pivotPy) / scale : 0);
      const startPointerRad = Math.atan2(worldY - pivotWorldY, worldX - pivotWorldX);
      const startAngleRad = Number.isFinite(handle.angleRad) ? handle.angleRad : startPointerRad;
      state.pivotWorldX = pivotWorldX;
      state.pivotWorldY = pivotWorldY;
      state.startAngleRad = startAngleRad;
      state.lastPointerRad = startPointerRad;
      state.accumAngleRad = startAngleRad;
    }
    return state;
  }

  function applyDrag(topic, p, width, height, view, dragState, mx, my, options) {
    if (!topic || typeof topic.applyTransformGizmo !== "function" || !dragState) {
      return { paramsChanged: false };
    }
    const { scale, cx, cy } = getMetrics(width, height, view);
    const zoom = view && Number.isFinite(view.zoom) ? view.zoom : 1;
    const worldX = (mx - cx) / scale;
    const worldY = (cy - my) / scale;
    const dxWorld = worldX - dragState.startWorldX;
    const dyWorld = worldY - dragState.startWorldY;
    const dxPx = mx - dragState.startScreenX;
    const dyPx = -(my - dragState.startScreenY); // +up, -down in math sense
    const snapToGrid = Boolean(options && options.snapToGrid);
    const { stepX: gridStepX, stepY: gridStepY } = getGridSteps(scale, topic);

    let angleRad = dragState.accumAngleRad;
    let deltaAngleRad = 0;
    if (dragState.kind === "rotate") {
      const pX = Number.isFinite(dragState.pivotWorldX) ? dragState.pivotWorldX : 0;
      const pY = Number.isFinite(dragState.pivotWorldY) ? dragState.pivotWorldY : 0;
      const curPointerRad = Math.atan2(worldY - pY, worldX - pX);
      const prevPtr = Number.isFinite(dragState.lastPointerRad) ? dragState.lastPointerRad : curPointerRad;
      const stepDelta = Math.atan2(Math.sin(curPointerRad - prevPtr), Math.cos(curPointerRad - prevPtr));
      dragState.lastPointerRad = curPointerRad;
      dragState.accumAngleRad = (Number.isFinite(dragState.accumAngleRad) ? dragState.accumAngleRad : 0) + stepDelta;
      angleRad = dragState.accumAngleRad;
      deltaAngleRad = angleRad - (Number.isFinite(dragState.startAngleRad) ? dragState.startAngleRad : 0);
    }

    const info = {
      handleId: dragState.handleId,
      kind: dragState.kind,
      worldX,
      worldY,
      dxWorld,
      dyWorld,
      dxPx,
      dyPx,
      angleRad,
      deltaAngleRad,
      scale,
      zoom,
      snapToGrid,
      gridStepX,
      gridStepY,
      allTabParams: options && options.allTabParams,
      activeTabIndex: options && options.activeTabIndex,
      startParams: dragState.startParams,
      snapCoord: (v, step) => snapStep(v, adaptiveWorldStep(zoom, step)),
      snapGridX: (v) => snapGridAxis(v, gridStepX),
      snapGridY: (v) => snapGridAxis(v, gridStepY),
      snapShiftX: (v, step) => snapToGrid ? snapGridAxis(v, gridStepX) : snapStep(v, adaptiveWorldStep(zoom, step)),
      snapShiftY: (v, step) => snapToGrid ? snapGridAxis(v, gridStepY) : snapStep(v, adaptiveWorldStep(zoom, step))
    };

    const beforeNumeric = {};
    if (p && typeof p === "object") {
      Object.keys(p).forEach(k => {
        if (typeof p[k] === "number" && Number.isFinite(p[k])) {
          beforeNumeric[k] = p[k];
        }
      });
    }

    const res = topic.applyTransformGizmo(dragState.handleId, info, p, view);

    if (p && typeof p === "object" && window.LabCore && window.LabCore.utils && typeof window.LabCore.utils.clearParamFraction === "function") {
      Object.keys(p).forEach(k => {
        if (typeof p[k] === "number" && Number.isFinite(p[k])) {
          if (!(k in beforeNumeric) || Math.abs(p[k] - beforeNumeric[k]) > 1e-12) {
            window.LabCore.utils.clearParamFraction(p, k);
          }
        }
      });
    }

    return res || { paramsChanged: true };
  }

  function drawArrowHead(ctx, tipX, tipY, ux, uy, size, haloColor, fillColor) {
    const perpX = -uy;
    const perpY = ux;
    const baseX = tipX - ux * size;
    const baseY = tipY - uy * size;
    const halfW = size * 0.46;

    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(baseX + perpX * halfW, baseY + perpY * halfW);
    ctx.lineTo(baseX - perpX * halfW, baseY - perpY * halfW);
    ctx.closePath();

    if (haloColor) {
      ctx.save();
      ctx.strokeStyle = haloColor;
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = fillColor;
    ctx.fill();
  }

  function renderBidirectionalArrow(ctx, x1, y1, x2, y2, ux, uy, color, cutoutColor, emphasized) {
    const headSize = emphasized ? 8.5 : 7.5;
    const stemStartX = x1 + ux * (headSize * 0.65);
    const stemStartY = y1 + uy * (headSize * 0.65);
    const stemEndX = x2 - ux * (headSize * 0.65);
    const stemEndY = y2 - uy * (headSize * 0.65);

    // Outer halo for contrast against grid and curve
    ctx.save();
    ctx.strokeStyle = cutoutColor;
    ctx.lineWidth = emphasized ? 5.2 : 4.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(stemStartX, stemStartY);
    ctx.lineTo(stemEndX, stemEndY);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = emphasized ? 2.8 : 2.2;
    ctx.beginPath();
    ctx.moveTo(stemStartX, stemStartY);
    ctx.lineTo(stemEndX, stemEndY);
    ctx.stroke();

    // Two opposing arrowheads
    drawArrowHead(ctx, x2, y2, ux, uy, headSize, cutoutColor, color);
    drawArrowHead(ctx, x1, y1, -ux, -uy, headSize, cutoutColor, color);

    // Small center tick dot
    ctx.fillStyle = cutoutColor;
    ctx.beginPath();
    ctx.arc((x1 + x2) / 2, (y1 + y2) / 2, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc((x1 + x2) / 2, (y1 + y2) / 2, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function renderGizmoBadge(ctx, width, height, px, py, textOrTokens, color) {
    if (!textOrTokens) return;
    const tc = getThemeColors();
    const canvasEngine = window.LabCore && window.LabCore.canvas;
    const baseFont = "600 13px monospace";
    const fracFont = "600 11.5px monospace";
    const isStacked = Boolean(
      canvasEngine &&
      typeof canvasEngine.hasStackedFractionToken === "function" &&
      canvasEngine.hasStackedFractionToken(textOrTokens)
    );
    ctx.save();
    ctx.font = baseFont;
    const textW = canvasEngine && typeof canvasEngine.measureTokenBadge === "function"
      ? canvasEngine.measureTokenBadge(ctx, textOrTokens, baseFont, fracFont)
      : (canvasEngine && typeof canvasEngine.measureRichBadgeText === "function"
          ? canvasEngine.measureRichBadgeText(ctx, textOrTokens, baseFont)
          : ctx.measureText(String(textOrTokens)).width);
    const padX = 8;
    const boxW = Math.ceil(textW + padX * 2);
    const boxH = isStacked ? 35 : 23;

    let lx = px + 12;
    let ly = py - boxH - 8;
    if (lx + boxW > width - 8) lx = px - boxW - 12;
    if (lx < 8) lx = 8;
    if (ly < 8) ly = py + 12;
    if (ly + boxH > height - 8) ly = height - boxH - 8;

    const r = 5;
    ctx.beginPath();
    ctx.moveTo(lx + r, ly);
    ctx.lineTo(lx + boxW - r, ly);
    ctx.quadraticCurveTo(lx + boxW, ly, lx + boxW, ly + r);
    ctx.lineTo(lx + boxW, ly + boxH - r);
    ctx.quadraticCurveTo(lx + boxW, ly + boxH, lx + boxW - r, ly + boxH);
    ctx.lineTo(lx + r, ly + boxH);
    ctx.quadraticCurveTo(lx, ly + boxH, lx, ly + boxH - r);
    ctx.lineTo(lx, ly + r);
    ctx.quadraticCurveTo(lx, ly, lx + r, ly);
    ctx.closePath();

    ctx.fillStyle = tc.pillBg;
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    const textColor = tc.pillText;
    if (canvasEngine && typeof canvasEngine.fillTokenBadge === "function") {
      canvasEngine.fillTokenBadge(ctx, textOrTokens, lx + padX, ly + boxH / 2, textColor, baseFont, fracFont);
    } else if (canvasEngine && typeof canvasEngine.fillRichBadgeText === "function") {
      ctx.fillStyle = textColor;
      ctx.textBaseline = "middle";
      canvasEngine.fillRichBadgeText(ctx, String(textOrTokens), lx + padX, ly + boxH / 2 + 0.5, baseFont);
    } else {
      ctx.fillStyle = textColor;
      ctx.textBaseline = "middle";
      ctx.fillText(String(textOrTokens), lx + padX, ly + boxH / 2 + 0.5);
    }
    ctx.restore();
  }

  function render(ctx, width, height, topic, p, view, options) {
    const layout = computeLayout(topic, p, width, height, view);
    if (!layout) return;

    const opts = options || {};
    const hoveredId = opts.hoveredId || null;
    const draggingId = opts.draggingId || null;
    const tc = getThemeColors();
    const plotColor = (p && p.plotColor) || tc.defaultPlot;
    const cutoutColor = tc.gizmoCutout;

    // First draw subtle dashed connectors and rotation arcs beneath handles
    layout.handles.forEach(h => {
      const emph = h.id === hoveredId || h.id === draggingId;
      if (h.connectorFrom) {
        ctx.save();
        ctx.strokeStyle = plotColor;
        ctx.globalAlpha = emph ? 0.65 : 0.34;
        ctx.lineWidth = emph ? 1.6 : 1.2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(h.connectorFrom.x, h.connectorFrom.y);
        ctx.lineTo(h.px, h.py);
        ctx.stroke();
        ctx.restore();
      }

      if (h.kind === "rotate") {
        ctx.save();
        // Reference horizontal baseline ray + arc
        ctx.strokeStyle = plotColor;
        ctx.globalAlpha = emph ? 0.48 : 0.24;
        ctx.lineWidth = 1.25;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(h.pivotPx, h.pivotPy);
        ctx.lineTo(h.pivotPx + h.arcRadius + 8, h.pivotPy);
        ctx.stroke();

        const screenAngle = -h.angleRad;
        if (h.showAngleFromZero && Math.abs(h.angleRad) >= 1e-4) {
          const innerR = Math.max(22, Math.min(40, h.arcRadius * 0.56));
          const twoPi = 2 * Math.PI;
          const absRad = Math.abs(h.angleRad);
          const fullTurns = Math.floor((absRad + 1e-4) / twoPi);
          const rem = absRad % twoPi;
          let arcRad = 0;
          let extraTurns = 0;
          if (Math.abs(rem) < 1e-4 || Math.abs(rem - twoPi) < 1e-4) {
            arcRad = h.angleRad > 0 ? twoPi : -twoPi;
            extraTurns = Math.max(0, fullTurns - 1);
          } else {
            arcRad = h.angleRad > 0 ? rem : -rem;
            extraTurns = fullTurns;
          }
          ctx.setLineDash([]);
          if (Math.abs(arcRad) > 1e-4) {
            ctx.fillStyle = plotColor;
            ctx.globalAlpha = emph ? 0.14 : 0.06;
            ctx.beginPath();
            ctx.moveTo(h.pivotPx, h.pivotPy);
            ctx.arc(h.pivotPx, h.pivotPy, innerR, 0, -arcRad, arcRad > 0);
            ctx.closePath();
            ctx.fill();

            ctx.globalAlpha = emph ? 0.85 : 0.62;
            ctx.lineWidth = emph ? 2 : 1.6;
            ctx.beginPath();
            ctx.arc(h.pivotPx, h.pivotPy, innerR, 0, -arcRad, arcRad > 0);
            ctx.stroke();
          }
          const ringCount = Math.min(3, extraTurns);
          for (let tIdx = 1; tIdx <= ringCount; tIdx++) {
            ctx.globalAlpha = Math.max(0.2, (emph ? 0.55 : 0.35) - tIdx * 0.08);
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(h.pivotPx, h.pivotPy, innerR + tIdx * 4.5, 0, twoPi);
            ctx.stroke();
          }
        }

        // Swept angle arc around pivot
        const arcSpan = Math.PI * 0.24;
        ctx.setLineDash([]);
        ctx.globalAlpha = emph ? 0.85 : 0.5;
        ctx.lineWidth = emph ? 2.2 : 1.6;
        ctx.beginPath();
        ctx.arc(h.pivotPx, h.pivotPy, h.arcRadius, screenAngle - arcSpan, screenAngle + arcSpan);
        ctx.stroke();

        // Radial guide from pivot to knob
        ctx.globalAlpha = emph ? 0.62 : 0.32;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(h.pivotPx, h.pivotPy);
        ctx.lineTo(h.px, h.py);
        ctx.stroke();
        ctx.restore();
      }
    });

    // Next draw interactive handles
    let activeBadgeHandle = null;
    layout.handles.forEach(h => {
      const emph = h.id === hoveredId || h.id === draggingId;
      if (emph) activeBadgeHandle = h;

      if (h.kind === "shiftX" || h.kind === "shiftY") {
        const headSize = emph ? 10 : 8.5;
        const stemEndX = h.px - h.ux * (headSize * 0.65);
        const stemEndY = h.py - h.uy * (headSize * 0.65);

        ctx.save();
        ctx.strokeStyle = cutoutColor;
        ctx.lineWidth = emph ? 5.2 : 4.2;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(h.x1, h.y1);
        ctx.lineTo(stemEndX, stemEndY);
        ctx.stroke();

        ctx.strokeStyle = plotColor;
        ctx.lineWidth = emph ? 2.8 : 2.1;
        ctx.beginPath();
        ctx.moveTo(h.x1, h.y1);
        ctx.lineTo(stemEndX, stemEndY);
        ctx.stroke();

        drawArrowHead(ctx, h.px, h.py, h.ux, h.uy, headSize, cutoutColor, plotColor);
        ctx.restore();
        return;
      }

      if (h.kind === "stretchY" || h.kind === "stretchX" || h.kind === "stretchRay") {
        renderBidirectionalArrow(
          ctx,
          h.x1,
          h.y1,
          h.x2,
          h.y2,
          h.ux,
          h.uy,
          plotColor,
          cutoutColor,
          emph
        );
        return;
      }

      if (h.kind === "rotate") {
        const r = emph ? 8 : 6.4;
        ctx.save();
        if (emph) {
          ctx.fillStyle = plotColor;
          ctx.globalAlpha = 0.2;
          ctx.beginPath();
          ctx.arc(h.px, h.py, r + 5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = cutoutColor;
        ctx.beginPath();
        ctx.arc(h.px, h.py, r + 1.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = plotColor;
        ctx.lineWidth = emph ? 2.6 : 2;
        ctx.beginPath();
        ctx.arc(h.px, h.py, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = plotColor;
        ctx.beginPath();
        ctx.arc(h.px, h.py, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }

      if (h.kind === "anchor") {
        const r = emph ? 7.6 : 6.2;
        ctx.save();
        if (emph) {
          ctx.fillStyle = plotColor;
          ctx.globalAlpha = 0.22;
          ctx.beginPath();
          ctx.arc(h.px, h.py, r + 5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = cutoutColor;
        ctx.beginPath();
        ctx.arc(h.px, h.py, r + 2, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = plotColor;
        ctx.lineWidth = emph ? 2.6 : 2.1;
        ctx.beginPath();
        ctx.arc(h.px, h.py, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = plotColor;
        ctx.beginPath();
        ctx.arc(h.px, h.py, emph ? 3 : 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    });

    if (activeBadgeHandle && activeBadgeHandle.readout) {
      renderGizmoBadge(
        ctx,
        width,
        height,
        activeBadgeHandle.px,
        activeBadgeHandle.py,
        activeBadgeHandle.readout,
        plotColor
      );
    }
  }

  window.LabCore.gizmo = {
    computeLayout,
    findHit,
    beginDrag,
    applyDrag,
    render,
    getHandleCursor
  };
})();
