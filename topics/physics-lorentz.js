(function () {
  const MASS = 1.0;

  function normalizeParams(p) {
    return {
      x0: Number.isFinite(Number(p && p.x0)) ? Number(p.x0) : 0,
      y0: Number.isFinite(Number(p && p.y0)) ? Number(p.y0) : 0,
      q: Number.isFinite(Number(p && p.q)) ? Number(p.q) : 1,
      B: Number.isFinite(Number(p && p.B)) ? Number(p.B) : 0.8,
      E: Number.isFinite(Number(p && p.E)) ? Number(p.E) : 0,
      v0: Number.isFinite(Number(p && p.v0)) ? Number(p.v0) : 8
    };
  }

  function buildXYMarkerTokens(templateStr, xTok, yTok) {
    return String(templateStr || "")
      .split(/(__LAB_X__|__LAB_Y__)/g)
      .filter(Boolean)
      .map(part => (part === "__LAB_X__" ? xTok : part === "__LAB_Y__" ? yTok : part));
  }

  function stepDynamics(state, params, dt) {
    const subSteps = Math.max(8, Math.ceil(Math.abs(dt) * 480));
    const h = dt / subSteps;
    for (let i = 0; i < subSteps; i++) {
      // Right-handed coords (+x right, +y up, +z out of screen):
      // F = q*(E_y j + (vx i + vy j) x B k) => ax = q*vy*B/m, ay = q*(E - vx*B)/m
      const ax = (params.q * state.vy * params.B) / MASS;
      const ay = (params.q * (params.E - state.vx * params.B)) / MASS;
      state.vx += ax * h;
      state.vy += ay * h;
      state.x += state.vx * h;
      state.y += state.vy * h;
    }
  }

  const horizonCache = new Map();

  function simulateHorizon(rawParams) {
    const sp = normalizeParams(rawParams);
    const cacheKey = `${sp.x0}|${sp.y0}|${sp.q}|${sp.B}|${sp.E}|${sp.v0}`;
    if (horizonCache.has(cacheKey)) {
      return horizonCache.get(cacheKey);
    }

    const qb = Math.abs(sp.q * sp.B);
    const isCircular = qb > 0.05 && Math.abs(sp.E) < 1e-4;
    const isZeroForce = qb <= 0.05 && Math.abs(sp.q * sp.E) < 1e-4;

    const period = qb > 0.05 ? (2 * Math.PI * MASS) / qb : 0;
    const maxT = isCircular
      ? Math.min(24, period)
      : isZeroForce
        ? 4.0
        : qb > 0.05
          ? Math.min(14, Math.max(5, period * 1.75))
          : 5.5;
    const maxDist = isCircular ? Infinity : 55;

    const sim = { x: sp.x0, y: sp.y0, vx: sp.v0, vy: 0 };
    const points = [{ x: sim.x, y: sim.y }];
    let minX = sim.x;
    let maxX = sim.x;
    let minY = sim.y;
    let maxY = sim.y;
    let maxDispPt = { x: sim.x, y: sim.y, dist: 0 };

    const dt = 1 / 60;
    let elapsed = 0;
    const maxSteps = Math.ceil(maxT / dt);

    for (let step = 0; step < maxSteps; step++) {
      const stepDt = Math.min(dt, maxT - elapsed);
      if (stepDt <= 0) break;
      stepDynamics(sim, sp, stepDt);
      elapsed += stepDt;
      points.push({ x: sim.x, y: sim.y });

      if (sim.x < minX) minX = sim.x;
      if (sim.x > maxX) maxX = sim.x;
      if (sim.y < minY) minY = sim.y;
      if (sim.y > maxY) maxY = sim.y;

      const d = Math.hypot(sim.x - sp.x0, sim.y - sp.y0);
      if (d > maxDispPt.dist) {
        maxDispPt = { x: sim.x, y: sim.y, dist: d };
      }
      if (elapsed >= 1.2 && d >= maxDist) {
        break;
      }
    }

    const rc = qb > 0.05 ? (MASS * sp.v0) / qb : null;
    const signedCenterOffset = qb > 0.05 ? -(MASS * sp.v0) / (sp.q * sp.B) : 0;
    const center = isCircular ? { x: sp.x0, y: sp.y0 + signedCenterOffset } : null;

    if (center && rc !== null) {
      maxDispPt = {
        x: sp.x0,
        y: sp.y0 + 2 * signedCenterOffset,
        dist: 2 * rc
      };
      minX = Math.min(minX, center.x - 1, maxDispPt.x);
      maxX = Math.max(maxX, center.x + 1, maxDispPt.x);
      minY = Math.min(minY, center.y - 1, maxDispPt.y);
      maxY = Math.max(maxY, center.y + 1, maxDispPt.y);
    }

    const result = {
      params: sp,
      points,
      duration: elapsed,
      isCircular,
      rc,
      center,
      maxDispPt,
      bounds: {
        minX: Math.min(minX, 0) - 2,
        maxX: Math.max(maxX, 0) + 2,
        minY: Math.min(minY, 0) - 2,
        maxY: Math.max(maxY, 0) + 2
      }
    };
    if (horizonCache.size >= 8) {
      const oldestKey = horizonCache.keys().next().value;
      if (oldestKey !== undefined) horizonCache.delete(oldestKey);
    }
    horizonCache.set(cacheKey, result);
    return result;
  }

  window.registerTopic({
    id: "lorentz-force",
    categoryKey: "electromagnetism",
    category: "Physics • Electromagnetism",
    title: "Charged Particle in Electric & Magnetic Fields",
    description: "Observe how a charged particle starting at (x₀; y₀) curves in a magnetic field (B) and accelerates in a vertical electric field (E).",
    animated: true,
    sliders: [
      { id: "x0", label: "Initial Position (x₀)", min: -20, max: 20, step: 1, default: 0, unit: "m" },
      { id: "y0", label: "Initial Position (y₀)", min: -20, max: 20, step: 1, default: 0, unit: "m" },
      { id: "q", label: "Charge (q)", min: -2, max: 2, step: 0.5, default: 1, unit: "C" },
      { id: "B", label: "Magnetic Field (B_z)", min: -2, max: 2, step: 0.1, default: 0.8, unit: "T" },
      { id: "E", label: "Electric Field (E_y)", min: -10, max: 10, step: 0.5, default: 0, unit: "N/C" },
      { id: "v0", label: "Initial Speed (v_x)", min: 2, max: 24, step: 1, default: 8, unit: "m/s" }
    ],
    init(p) {
      const sp = normalizeParams(p);
      return {
        x: sp.x0,
        y: sp.y0,
        vx: sp.v0,
        vy: 0,
        t: 0,
        trail: [{ x: sp.x0, y: sp.y0 }]
      };
    },
    onParamChange(p, state) {
      const sp = normalizeParams(p);
      state.x = sp.x0;
      state.y = sp.y0;
      state.vx = sp.v0;
      state.vy = 0;
      state.t = 0;
      state.trail = [{ x: sp.x0, y: sp.y0 }];
    },
    getDefaultView(width, height, p) {
      const horizon = simulateHorizon(p);
      return window.LabCore.canvas.computeAutoFramedView(width, height, horizon.bounds, {
        padLeft: 74,
        padRight: 84,
        padTop: 74,
        padBottom: 56,
        minSpan: 10
      });
    },
    getFormulaLatex(p) {
      const sp = normalizeParams(p);
      const qZero = Math.abs(sp.q) < 1e-6;
      const bZero = Math.abs(sp.B) < 1e-6;
      const eZero = Math.abs(sp.E) < 1e-6;
      const qLatex = window.formatLabLatexVal
        ? window.formatLabLatexVal(p, "q")
        : String(Number(sp.q.toPrecision(8)));
      const qOne = Math.abs(sp.q - 1) < 1e-6;
      const qNegOne = Math.abs(sp.q + 1) < 1e-6;

      let forceEq;
      if (qZero || (bZero && eZero)) {
        forceEq = String.raw`\vec{F} = \vec{0}`;
      } else if (eZero) {
        if (qOne) forceEq = String.raw`\vec{F} = \vec{v} \times \vec{B}`;
        else if (qNegOne) forceEq = String.raw`\vec{F} = -(\vec{v} \times \vec{B})`;
        else forceEq = String.raw`\vec{F} = ${qLatex}(\vec{v} \times \vec{B})`;
      } else if (bZero) {
        if (qOne) forceEq = String.raw`\vec{F} = \vec{E}`;
        else if (qNegOne) forceEq = String.raw`\vec{F} = -\vec{E}`;
        else forceEq = String.raw`\vec{F} = ${qLatex}\vec{E}`;
      } else {
        if (qOne) forceEq = String.raw`\vec{F} = \vec{E} + \vec{v} \times \vec{B}`;
        else if (qNegOne) forceEq = String.raw`\vec{F} = -(\vec{E} + \vec{v} \times \vec{B})`;
        else forceEq = String.raw`\vec{F} = ${qLatex}(\vec{E} + \vec{v} \times \vec{B})`;
      }
      return [
        forceEq,
        String.raw`m = 1\text{ kg}`
      ].join("\n");
    },
    getLiveDetailItems(p, state) {
      const sp = normalizeParams(p);
      const vx = state && Number.isFinite(state.vx) ? state.vx : sp.v0;
      const vy = state && Number.isFinite(state.vy) ? state.vy : 0;
      const speed = Math.hypot(vx, vy);
      const qb = Math.abs(sp.q * sp.B);
      const qLive = window.formatLabLiveVal && window.getLabParamFraction && window.getLabParamFraction(p, "q")
        ? window.formatLabLiveVal(p, "q", 2)
        : sp.q;
      const horizon = simulateHorizon(sp);
      const items = [
        { id: "startPos", plottable: true, defaultVisible: true, html: window.t("physics.startSummary", { x: window.formatLabFixed(sp.x0, 1), y: window.formatLabFixed(sp.y0, 1) }) },
        { id: "charge", plottable: false, html: window.t("physics.chargeVal", { q: qLive }) },
        { id: "particleSpeed", plottable: false, html: window.t("physics.particleSpeed", { v: speed.toFixed(2) }) }
      ];
      if (qb > 0.05) {
        const rc = (MASS * sp.v0) / qb;
        items.push({
          id: "cyclotronRadius",
          plottable: horizon.isCircular && Boolean(horizon.center) && horizon.rc !== null,
          defaultVisible: true,
          html: window.t("physics.cyclotronRadiusSummary", { val: rc.toFixed(2) })
        });
      }
      if (horizon.maxDispPt && horizon.maxDispPt.dist > 0.05) {
        items.push({
          id: "maxDisp",
          plottable: true,
          defaultVisible: true,
          html: window.t("physics.maxDispSummary", { val: window.formatLabFixed(horizon.maxDispPt.dist, 2) })
        });
      }
      return items;
    },
    getLiveValuesHTML(p, state) {
      return this.getLiveDetailItems(p, state).map(item => item.html).join("<br>");
    },
    getTransformGizmo(p) {
      const fix = (n, d) => (window.formatLabFixed ? window.formatLabFixed(n, d === undefined ? 1 : d) : Number(n).toFixed(d === undefined ? 1 : d));
      const cv = (key, d, fallback) => (window.formatLabCanvasVal
        ? window.formatLabCanvasVal(p, key, d === undefined ? 1 : d)
        : fix(fallback, d));
      const sp = normalizeParams(p);
      const x0Tok = cv("x0", 1, sp.x0);
      const y0Tok = cv("y0", 1, sp.y0);
      const v0Tok = cv("v0", 1, sp.v0);
      return {
        anchor: { x: sp.x0, y: sp.y0 },
        controls: [
          { id: "anchor", kind: "anchor", readout: ["(", x0Tok, "; ", y0Tok, ") m"] },
          { id: "shiftX", kind: "shiftX", readout: ["x₀ = ", x0Tok, " m"] },
          { id: "shiftY", kind: "shiftY", readout: ["y₀ = ", y0Tok, " m"] },
          {
            id: "stretchRay",
            kind: "stretchRay",
            originX: sp.x0,
            originY: sp.y0,
            angleRad: 0,
            distPx: 92,
            readout: ["v₀ = ", v0Tok, " m/s"]
          }
        ]
      };
    },
    applyTransformGizmo(handleId, info, p) {
      if (handleId === "anchor") {
        p.x0 = info.snapShiftX((Number(info.startParams.x0) || 0) + info.dxWorld, 0.5);
        p.y0 = info.snapShiftY((Number(info.startParams.y0) || 0) + info.dyWorld, 0.5);
        return { paramsChanged: true };
      }
      if (handleId === "shiftX") {
        p.x0 = info.snapShiftX((Number(info.startParams.x0) || 0) + info.dxWorld, 0.5);
        return { paramsChanged: true };
      }
      if (handleId === "shiftY") {
        p.y0 = info.snapShiftY((Number(info.startParams.y0) || 0) + info.dyWorld, 0.5);
        return { paramsChanged: true };
      }
      if (handleId === "stretchRay") {
        const startV0 = Number(info.startParams.v0) || 8;
        p.v0 = Math.max(2, Math.min(24, info.snapCoord(startV0 + info.dxPx / 8, 0.5)));
        return { paramsChanged: true };
      }
      return { paramsChanged: false };
    },
    resetTransformAnchor(p) {
      p.x0 = 0;
      p.y0 = 0;
      return { paramsChanged: true };
    },
    step(dt, p, state) {
      const sp = normalizeParams(p);
      const horizon = simulateHorizon(sp);

      state.t += dt;
      if (state.t > horizon.duration && horizon.duration > 0) {
        state.x = sp.x0;
        state.y = sp.y0;
        state.vx = sp.v0;
        state.vy = 0;
        state.t = 0;
        state.trail = [{ x: sp.x0, y: sp.y0 }];
        return;
      }

      stepDynamics(state, sp, dt);
      const last = state.trail[state.trail.length - 1];
      if (!last || Math.hypot(state.x - last.x, state.y - last.y) > 1e-3) {
        state.trail.push({ x: state.x, y: state.y });
        if (state.trail.length > 900) {
          state.trail = state.trail.slice(-600);
        }
      }
    },
    renderBackground(ctx, width, height, view) {
      window.renderCoordinateGrid(ctx, width, height, view);
    },
    render(ctx, width, height, p, state, options) {
      const canvasEngine = window.LabCore.canvas;
      const sp = normalizeParams(p);
      const previewParams = normalizeParams((options && options.previewParams) || sp);
      const rawPreview = (options && options.previewParams) || p;
      const view = (options && options.view) || { zoom: 1, offsetX: 0, offsetY: 0 };
      const { scale, cx, cy } = canvasEngine.getCoordinateMetrics(width, height, view);

      const themeColors = window.getLabThemeColors();

      // Draw Magnetic Field B_z symbols (+B out of screen = dots, -B into screen = crosses)
      ctx.save();
      ctx.strokeStyle = themeColors.fieldStroke;
      ctx.fillStyle = themeColors.fieldFill;
      const spacing = 54;
      for (let gx = spacing / 2; gx < width; gx += spacing) {
        for (let gy = spacing / 2; gy < height; gy += spacing) {
          if (sp.B > 0.05) {
            ctx.beginPath();
            ctx.arc(gx, gy, 2, 0, Math.PI * 2);
            ctx.fill();
          } else if (sp.B < -0.05) {
            ctx.beginPath();
            ctx.moveTo(gx - 3, gy - 3);
            ctx.lineTo(gx + 3, gy + 3);
            ctx.moveTo(gx + 3, gy - 3);
            ctx.lineTo(gx - 3, gy + 3);
            ctx.stroke();
          }
        }
      }
      ctx.restore();

      const plotColor = (rawPreview && rawPreview.plotColor) || (p && p.plotColor) || canvasEngine.DEFAULT_PLOT_COLOR;

      function drawPredictedPath(horizon, dash, alpha) {
        if (!horizon.points || horizon.points.length < 2) return;
        ctx.save();
        ctx.strokeStyle = plotColor;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 2;
        ctx.setLineDash(dash);
        ctx.beginPath();
        horizon.points.forEach((pt, idx) => {
          const px = cx + pt.x * scale;
          const py = cy - pt.y * scale;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
        ctx.restore();
      }

      const committedHorizon = simulateHorizon(sp);
      drawPredictedPath(committedHorizon, [7, 6], 0.38);

      const hasPreviewDiff =
        Math.abs(previewParams.x0 - sp.x0) > 1e-6 ||
        Math.abs(previewParams.y0 - sp.y0) > 1e-6 ||
        Math.abs(previewParams.q - sp.q) > 1e-6 ||
        Math.abs(previewParams.B - sp.B) > 1e-6 ||
        Math.abs(previewParams.E - sp.E) > 1e-6 ||
        Math.abs(previewParams.v0 - sp.v0) > 1e-6;
      if (hasPreviewDiff) {
        drawPredictedPath(simulateHorizon(previewParams), [3, 5], 0.28);
      }

      const isDetailVis = (id, def) => {
        if (typeof canvasEngine.isDetailVisible === "function") {
          return canvasEngine.isDetailVisible(id, def);
        }
        return def !== false;
      };

      // Key Markers: Initial Position, Cyclotron Radius/Center or Max Displacement
      if (isDetailVis("startPos", true)) {
        const x0Tok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "x0", 1) : window.formatLabFixed(sp.x0, 1);
        const y0Tok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "y0", 1) : window.formatLabFixed(sp.y0, 1);
        const startTpl = window.t("physics.startMarker", {
          x: "__LAB_X__",
          y: "__LAB_Y__"
        });
        canvasEngine.renderKeyMarker(ctx, width, height, {
          x: sp.x0,
          y: sp.y0,
          color: themeColors.accentPoint,
          view,
          label: buildXYMarkerTokens(startTpl, x0Tok, y0Tok),
          align: "right",
          valign: committedHorizon.center && committedHorizon.center.y < sp.y0 ? "above" : "below"
        });
      }

      if (isDetailVis("cyclotronRadius", true) && committedHorizon.isCircular && committedHorizon.center && committedHorizon.rc !== null) {
        const cPt = committedHorizon.center;
        canvasEngine.renderKeyMarker(ctx, width, height, {
          x: cPt.x,
          y: cPt.y,
          color: themeColors.accentPoint,
          view,
          radius: 3.6,
          guideTo: { x: sp.x0, y: sp.y0 },
          label: `${window.t("physics.cyclotronCenterMarker", {
            x: window.formatLabFixed(cPt.x, 1),
            y: window.formatLabFixed(cPt.y, 1)
          })} · ${window.t("physics.cyclotronRadiusMarker", {
            val: window.formatLabFixed(committedHorizon.rc, 2)
          })}`,
          align: "right",
          valign: "middle"
        });
      }

      if (isDetailVis("maxDisp", true) && committedHorizon.maxDispPt && committedHorizon.maxDispPt.dist > 0.05) {
        const md = committedHorizon.maxDispPt;
        canvasEngine.renderKeyMarker(ctx, width, height, {
          x: md.x,
          y: md.y,
          color: themeColors.accentPoint,
          view,
          guideTo: committedHorizon.isCircular ? null : { x: sp.x0, y: sp.y0 },
          label: window.t("physics.maxDispMarker", {
            val: window.formatLabFixed(md.dist, 2)
          }),
          align: "center",
          valign: md.y >= sp.y0 ? "above" : "below"
        });
      }

      // Solid Motion Trail
      if (state.trail && state.trail.length > 1) {
        ctx.save();
        ctx.strokeStyle = plotColor;
        ctx.globalAlpha = 0.8;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        state.trail.forEach((pt, idx) => {
          const px = cx + pt.x * scale;
          const py = cy - pt.y * scale;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
        ctx.restore();
      }

      // Moving Charged Particle
      const curX = Number.isFinite(state.x) ? state.x : sp.x0;
      const curY = Number.isFinite(state.y) ? state.y : sp.y0;
      const drawPx = cx + curX * scale;
      const drawPy = cy - curY * scale;

      ctx.save();
      ctx.fillStyle = themeColors.pointHalo;
      ctx.beginPath();
      ctx.arc(drawPx, drawPy, 10, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = plotColor;
      ctx.beginPath();
      ctx.arc(drawPx, drawPy, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Live Coordinate Badge on Moving Particle
      const atStart = state && Math.abs(state.t) < 1e-9;
      canvasEngine.renderMovingObjectLabel(ctx, width, height, {
        x: curX,
        y: curY,
        xFraction: atStart && window.getLabParamFraction ? window.getLabParamFraction(p, "x0") : null,
        yFraction: atStart && window.getLabParamFraction ? window.getLabParamFraction(p, "y0") : null,
        color: plotColor,
        view,
        unit: "m"
      });

      return window.t("physics.lorentzOverlay", {
        x: window.formatLabFixed(curX, 1),
        y: window.formatLabFixed(curY, 1),
        B: window.formatLabNum ? window.formatLabNum(previewParams.B) : previewParams.B,
        E: window.formatLabNum ? window.formatLabNum(previewParams.E) : previewParams.E
      });
    }
  });
})();