(function () {
  const MIN_R_SAFE = 0.25;

  function normalizeParams(p) {
    const unit = p && p.angleUnit === "rad" ? "rad" : "deg";
    const rawAngle = Number.isFinite(Number(p && p.angle)) ? Number(p.angle) : 0;
    const rad = unit === "rad" ? rawAngle : (rawAngle * Math.PI) / 180;
    const clampedRad = Math.max(-Math.PI / 3, Math.min(Math.PI / 3, rad));
    return {
      mu: Number.isFinite(Number(p && p.mu)) ? Math.max(4, Number(p.mu)) : 64,
      r0: Number.isFinite(Number(p && p.r0)) ? Math.max(1.2, Number(p.r0)) : 5,
      v0: Number.isFinite(Number(p && p.v0)) ? Math.max(0.4, Number(p.v0)) : 4.2,
      angleRad: clampedRad,
      angleDeg: (clampedRad * 180) / Math.PI,
      unit
    };
  }

  const orbitalElementsCache = new Map();

  function computeOrbitalElements(sp) {
    const cacheKey = `${sp.mu}|${sp.r0}|${sp.v0}|${sp.angleRad.toFixed(6)}`;
    const cached = orbitalElementsCache.get(cacheKey);
    if (cached) return cached;

    const x0 = sp.r0;
    const y0 = 0;
    const vx0 = -sp.v0 * Math.sin(sp.angleRad);
    const vy0 = sp.v0 * Math.cos(sp.angleRad);

    const h = x0 * vy0 - y0 * vx0;
    const eps = 0.5 * (vx0 * vx0 + vy0 * vy0) - sp.mu / sp.r0;

    // Eccentricity vector e = (v x h)/mu - r_hat
    const ex = (vy0 * h) / sp.mu - 1;
    const ey = (-vx0 * h) / sp.mu;
    const e = Math.hypot(ex, ey);
    const dirEx = e > 1e-6 ? ex / e : 1;
    const dirEy = e > 1e-6 ? ey / e : 0;

    const pSemi = (h * h) / sp.mu;
    const isBound = e < 1 - 1e-4 && eps < -1e-5;
    const a = eps < -1e-5 ? -sp.mu / (2 * eps) : Infinity;
    const period = isBound && Number.isFinite(a) && a > 0
      ? 2 * Math.PI * Math.sqrt((a * a * a) / sp.mu)
      : null;

    const rp = pSemi / (1 + e);
    const periapsis = { x: rp * dirEx, y: rp * dirEy, r: rp };
    const ra = isBound ? pSemi / Math.max(1e-5, 1 - e) : null;
    const apoapsis = isBound && ra !== null ? { x: -ra * dirEx, y: -ra * dirEy, r: ra } : null;
    const focus2 = isBound && Number.isFinite(a) ? { x: -2 * a * ex, y: -2 * a * ey } : null;

    const vCirc = Math.sqrt(sp.mu / sp.r0);
    const vEsc = Math.sqrt((2 * sp.mu) / sp.r0);

    let orbitTypeKey = "physics.orbitElliptical";
    if (e < 0.03) orbitTypeKey = "physics.orbitCircular";
    else if (Math.abs(e - 1) <= 0.03) orbitTypeKey = "physics.orbitParabolic";
    else if (e > 1.03) orbitTypeKey = "physics.orbitHyperbolic";

    const elemResult = {
      x0,
      y0,
      vx0,
      vy0,
      h,
      eps,
      e,
      a,
      period,
      periapsis,
      apoapsis,
      focus2,
      vCirc,
      vEsc,
      isBound,
      orbitTypeKey
    };
    if (orbitalElementsCache.size >= 12) {
      const oldest = orbitalElementsCache.keys().next().value;
      if (oldest !== undefined) orbitalElementsCache.delete(oldest);
    }
    orbitalElementsCache.set(cacheKey, elemResult);
    return elemResult;
  }

  function accelAt(x, y, mu) {
    const r2 = Math.max(MIN_R_SAFE * MIN_R_SAFE, x * x + y * y);
    const invR3 = -mu / (r2 * Math.sqrt(r2));
    return { ax: x * invR3, ay: y * invR3 };
  }

  function stepVerlet(state, sp, dt) {
    const subSteps = Math.max(8, Math.ceil(Math.abs(dt) * 360));
    const h = dt / subSteps;
    for (let i = 0; i < subSteps; i++) {
      const a1 = accelAt(state.x, state.y, sp.mu);
      state.x += state.vx * h + 0.5 * a1.ax * h * h;
      state.y += state.vy * h + 0.5 * a1.ay * h * h;
      const a2 = accelAt(state.x, state.y, sp.mu);
      state.vx += 0.5 * (a1.ax + a2.ax) * h;
      state.vy += 0.5 * (a1.ay + a2.ay) * h;
    }
  }

  const horizonCache = new Map();

  function simulateOrbitHorizon(rawParams) {
    const sp = normalizeParams(rawParams);
    const key = `${sp.mu}|${sp.r0}|${sp.v0}|${sp.angleRad.toFixed(6)}`;
    if (horizonCache.has(key)) {
      return horizonCache.get(key);
    }

    const elem = computeOrbitalElements(sp);
    const duration = elem.isBound && elem.period
      ? Math.min(40, elem.period)
      : Math.max(4, Math.min(12, 24 / Math.max(1, sp.v0)));
    const steps = elem.isBound ? 220 : 180;
    const dt = duration / steps;

    const sim = { x: elem.x0, y: elem.y0, vx: elem.vx0, vy: elem.vy0 };
    const points = [{ x: sim.x, y: sim.y }];
    let minX = Math.min(0, sim.x);
    let maxX = Math.max(0, sim.x);
    let minY = Math.min(0, sim.y);
    let maxY = Math.max(0, sim.y);

    let elapsed = 0;
    for (let i = 0; i < steps; i++) {
      stepVerlet(sim, sp, dt);
      elapsed += dt;
      points.push({ x: sim.x, y: sim.y });
      if (sim.x < minX) minX = sim.x;
      if (sim.x > maxX) maxX = sim.x;
      if (sim.y < minY) minY = sim.y;
      if (sim.y > maxY) maxY = sim.y;
      if (!elem.isBound && Math.hypot(sim.x, sim.y) > Math.max(24, sp.r0 * 4.2)) {
        break;
      }
    }

    const result = {
      sp,
      elem,
      points,
      duration: elapsed,
      bounds: {
        minX: minX - 1.5,
        maxX: maxX + 1.5,
        minY: minY - 1.5,
        maxY: maxY + 1.5
      }
    };
    if (horizonCache.size >= 8) {
      const oldest = horizonCache.keys().next().value;
      if (oldest !== undefined) horizonCache.delete(oldest);
    }
    horizonCache.set(key, result);
    return result;
  }

  window.registerTopic({
    id: "orbital-mechanics",
    categoryKey: "astrophysics",
    category: "Physics • Gravitation & Orbits",
    title: "Keplerian Orbital Mechanics",
    get defaultColor() {
      return window.getLabThemeColors().presetPlots[1];
    },
    description: "Adjust central mass parameter μ = GM, radius r₀, speed v₀, and launch angle to explore circular, elliptical, parabolic, and hyperbolic escape orbits.",
    animated: true,
    sliders: [
      { id: "mu", label: "Gravitational Parameter (μ = GM)", min: 16, max: 180, step: 2, default: 64, unit: "m³/s²", strictMin: 4 },
      { id: "r0", label: "Initial Distance (r₀)", min: 2, max: 12, step: 0.2, default: 5, unit: "AU", strictMin: 1.2 },
      { id: "v0", label: "Initial Speed (v₀)", min: 0.5, max: 8.5, step: 0.1, default: 4.2, unit: "km/s", strictMin: 0.4 },
      {
        id: "angle",
        label: "Launch Tilt (α)",
        min: -45,
        max: 45,
        step: 1,
        default: 0,
        unit: "°",
        unitParam: "angleUnit",
        unitDefault: "deg",
        enablePiInput: true,
        formatInputValue(val, p) {
          const utils = window.LabCore && window.LabCore.utils;
          return utils && utils.formatAngleInputDisplay
            ? utils.formatAngleInputDisplay(val, p, "angleUnit")
            : String(val);
        },
        getPresets(p) {
          const utils = window.LabCore && window.LabCore.utils;
          return utils && utils.getAnglePresets ? utils.getAnglePresets(p, "angleUnit") : [];
        },
        getReadoutRows(p) {
          const utils = window.LabCore && window.LabCore.utils;
          return utils && utils.getAngleReadoutRows ? utils.getAngleReadoutRows(p, "angle", "angleUnit") : [];
        },
        unitOptions: [
          { label: "Degrees (°)", shortLabel: "°", value: "deg", min: -45, max: 45, step: 1 },
          {
            label: "Radians (rad)",
            shortLabel: "rad",
            value: "rad",
            min: Number((-Math.PI / 4).toFixed(4)),
            max: Number((Math.PI / 4).toFixed(4)),
            step: 0.01
          }
        ]
      }
    ],
    init(p) {
      const sp = normalizeParams(p);
      const elem = computeOrbitalElements(sp);
      return {
        x: elem.x0,
        y: elem.y0,
        vx: elem.vx0,
        vy: elem.vy0,
        t: 0,
        trail: [{ x: elem.x0, y: elem.y0 }]
      };
    },
    onParamChange(p, state) {
      const utils = window.LabCore && window.LabCore.utils;
      if (utils && typeof utils.syncAngleUnitForKey === "function") {
        utils.syncAngleUnitForKey(p, "angle", "angleUnit");
      }
      if (p && p._unitSwitchOnly) return;
      const sp = normalizeParams(p);
      const elem = computeOrbitalElements(sp);
      if (state) {
        state.x = elem.x0;
        state.y = elem.y0;
        state.vx = elem.vx0;
        state.vy = elem.vy0;
        state.t = 0;
        state.trail = [{ x: elem.x0, y: elem.y0 }];
      }
    },
    getDefaultView(width, height, p) {
      const horizon = simulateOrbitHorizon(p);
      return window.LabCore.canvas.computeAutoFramedView(width, height, horizon.bounds, {
        padLeft: 66,
        padRight: 66,
        padTop: 68,
        padBottom: 56,
        minSpan: 8
      });
    },
    getGenericFormulaLatex() {
      return String.raw`\ddot{\vec{r}} = -\frac{\mu}{r^3}\vec{r}`;
    },
    getFormulaLatex(p) {
      const sp = normalizeParams(p);
      const muStr = window.formatLabNum ? window.formatLabNum(sp.mu) : sp.mu;
      return String.raw`\ddot{\vec{r}} = -\frac{${muStr}}{r^3}\vec{r}`;
    },
    getLiveDetailItems(p, state) {
      const sp = normalizeParams(p);
      const elem = computeOrbitalElements(sp);
      const curX = state && Number.isFinite(state.x) ? state.x : elem.x0;
      const curY = state && Number.isFinite(state.y) ? state.y : elem.y0;
      const curVx = state && Number.isFinite(state.vx) ? state.vx : elem.vx0;
      const curVy = state && Number.isFinite(state.vy) ? state.vy : elem.vy0;
      const curR = Math.hypot(curX, curY);
      const curV = Math.hypot(curVx, curVy);
      const fix2 = (n) => (window.formatLabFixed ? window.formatLabFixed(n, 2) : Number(n).toFixed(2));

      const periodItem = elem.period
        ? window.t("physics.orbitPeriodSummary", { T: fix2(elem.period), a: fix2(elem.a) })
        : window.t("physics.orbitUnboundSummary");

      return [
        { id: "orbitType", plottable: false, html: window.t(elem.orbitTypeKey, { e: fix2(elem.e) }) },
        { id: "apsides", plottable: true, defaultVisible: true, html: window.t("physics.orbitSpeedsSummary", { vc: fix2(elem.vCirc), ve: fix2(elem.vEsc) }) },
        { id: "geometry", plottable: true, defaultVisible: false, html: periodItem },
        { id: "vectors", plottable: true, defaultVisible: true, html: window.t("physics.orbitLiveRV", { r: fix2(curR), v: fix2(curV) }) }
      ];
    },
    getLiveValuesHTML(p, state) {
      return this.getLiveDetailItems(p, state).map(item => item.html).join("<br>");
    },
    getLiveCanvasLegendItems(p, state, options) {
      const canvasEngine = window.LabCore && window.LabCore.canvas;
      const sp = normalizeParams(p);
      const elem = computeOrbitalElements(sp);
      const curX = state && Number.isFinite(state.x) ? state.x : elem.x0;
      const curY = state && Number.isFinite(state.y) ? state.y : elem.y0;
      const curVx = state && Number.isFinite(state.vx) ? state.vx : elem.vx0;
      const curVy = state && Number.isFinite(state.vy) ? state.vy : elem.vy0;
      const curV = Math.hypot(curVx, curVy);
      const acc = accelAt(curX, curY, sp.mu);
      const aMag = Math.hypot(acc.ax, acc.ay);
      const themeColors = window.getLabThemeColors();
      const previewParams = (options && options.previewParams) || p;
      const plotColor = (previewParams && previewParams.plotColor) || (p && p.plotColor) || this.defaultColor;
      const fix2 = (n) => {
        const clean = Math.abs(n) < 0.005 ? 0 : n;
        return window.formatLabFixed ? window.formatLabFixed(clean, 2) : Number(clean).toFixed(2);
      };
      const isVecVis = (id, def) => (
        canvasEngine && typeof canvasEngine.isDetailChecked === "function"
          ? canvasEngine.isDetailChecked(id, def)
          : def !== false
      );
      const items = [
        { id: "pos", color: plotColor, symbol: "P", isVector: false, text: `(${fix2(curX)} AU; ${fix2(curY)} AU)` }
      ];
      if (isVecVis("vectors", true)) {
        items.push({
          id: "vel",
          color: themeColors.accentPoint,
          symbol: "v",
          isVector: true,
          text: `= ${fix2(curV)} km/s (${fix2(curVx)}; ${fix2(curVy)})`
        });
        items.push({
          id: "acc",
          color: themeColors.accent,
          symbol: "a",
          isVector: true,
          text: `= ${fix2(aMag)} (${fix2(acc.ax)}; ${fix2(acc.ay)})`
        });
      }
      return items;
    },
    step(dt, p, state) {
      const sp = normalizeParams(p);
      const horizon = simulateOrbitHorizon(sp);
      state.t += dt;

      if (!horizon.elem.isBound && state.t > horizon.duration && horizon.duration > 0) {
        state.x = horizon.elem.x0;
        state.y = horizon.elem.y0;
        state.vx = horizon.elem.vx0;
        state.vy = horizon.elem.vy0;
        state.t = 0;
        state.trail = [{ x: horizon.elem.x0, y: horizon.elem.y0 }];
        return;
      }

      stepVerlet(state, sp, dt);
      const last = state.trail[state.trail.length - 1];
      if (!last || Math.hypot(state.x - last.x, state.y - last.y) > 1e-3) {
        state.trail.push({ x: state.x, y: state.y });
        if (state.trail.length > 900) {
          state.trail.copyWithin(0, state.trail.length - 600);
          state.trail.length = 600;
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
      const plotColor = (rawPreview && rawPreview.plotColor) || (p && p.plotColor) || this.defaultColor;

      const isDetailVis = (id, def) => {
        if (typeof canvasEngine.isDetailVisible === "function") {
          return canvasEngine.isDetailVisible(id, def);
        }
        return def !== false;
      };
      const isVectorVis = (id, def) => {
        if (typeof canvasEngine.isDetailChecked === "function") {
          return canvasEngine.isDetailChecked(id, def);
        }
        return def !== false;
      };

      const committedHorizon = simulateOrbitHorizon(sp);
      const elem = committedHorizon.elem;

      // Central star / gravity well at origin
      ctx.save();
      ctx.strokeStyle = themeColors.fieldStroke;
      ctx.lineWidth = 1;
      [1.2, 2.2, 3.4].forEach(rRing => {
        ctx.beginPath();
        ctx.arc(cx, cy, rRing * scale, 0, Math.PI * 2);
        ctx.stroke();
      });

      ctx.fillStyle = themeColors.pointHalo;
      ctx.beginPath();
      ctx.arc(cx, cy, 15, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = themeColors.accent;
      ctx.beginPath();
      ctx.arc(cx, cy, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      function drawOrbitPath(horizon, dash, alpha) {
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
        if (horizon.elem.isBound) ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }

      drawOrbitPath(committedHorizon, [7, 6], 0.36);

      const hasPreviewDiff =
        Math.abs(previewParams.mu - sp.mu) > 1e-6 ||
        Math.abs(previewParams.r0 - sp.r0) > 1e-6 ||
        Math.abs(previewParams.v0 - sp.v0) > 1e-6 ||
        Math.abs(previewParams.angleDeg - sp.angleDeg) > 1e-6;
      if (hasPreviewDiff) {
        drawOrbitPath(simulateOrbitHorizon(previewParams), [3, 5], 0.28);
      }

      // Second focus & major axis chord
      if (isDetailVis("geometry", false) && elem.isBound && elem.focus2) {
        canvasEngine.renderKeyMarker(ctx, width, height, {
          x: elem.focus2.x,
          y: elem.focus2.y,
          color: themeColors.asymptote,
          view,
          radius: 3.4,
          label: "F₂",
          align: "center",
          valign: "below"
        });
      }

      // Periapsis & Apoapsis markers
      const fix2 = (n) => (window.formatLabFixed ? window.formatLabFixed(n, 2) : Number(n).toFixed(2));
      if (isDetailVis("apsides", true)) {
        if (elem.e > 0.02) {
          canvasEngine.renderKeyMarker(ctx, width, height, {
            x: elem.periapsis.x,
            y: elem.periapsis.y,
            color: themeColors.accentPoint,
            view,
            guideTo: { x: 0, y: 0 },
            label: window.t("physics.periapsisMarker", { val: fix2(elem.periapsis.r) }),
            align: "right",
            valign: "above"
          });
        }
        if (elem.apoapsis && elem.e > 0.02) {
          canvasEngine.renderKeyMarker(ctx, width, height, {
            x: elem.apoapsis.x,
            y: elem.apoapsis.y,
            color: themeColors.accentPoint,
            view,
            guideTo: { x: 0, y: 0 },
            label: window.t("physics.apoapsisMarker", { val: fix2(elem.apoapsis.r) }),
            align: "left",
            valign: "below"
          });
        }
      }

      // Solid motion trail
      if (state && state.trail && state.trail.length > 1) {
        ctx.save();
        ctx.strokeStyle = plotColor;
        ctx.globalAlpha = 0.84;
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

      const curX = state && Number.isFinite(state.x) ? state.x : elem.x0;
      const curY = state && Number.isFinite(state.y) ? state.y : elem.y0;
      const curVx = state && Number.isFinite(state.vx) ? state.vx : elem.vx0;
      const curVy = state && Number.isFinite(state.vy) ? state.vy : elem.vy0;
      const bx = cx + curX * scale;
      const by = cy - curY * scale;

      // Velocity & Gravitational Acceleration vectors
      const curV = Math.hypot(curVx, curVy);
      const acc = accelAt(curX, curY, sp.mu);
      const aMag = Math.hypot(acc.ax, acc.ay);
      const showVecs = isVectorVis("vectors", true);

      const vecScaleOpts = { view, baseScale: 16, refZoom: 1.0 };

      let vTipX = bx;
      let vTipY = by;
      const showVelVec = showVecs && curV > 1e-4;
      if (showVelVec) {
        const vLenPx = canvasEngine.computePhysicsVectorLengthPx(curV, vecScaleOpts);
        vTipX = bx + (curVx / curV) * vLenPx;
        vTipY = by - (curVy / curV) * vLenPx;
        canvasEngine.drawVectorArrow(ctx, bx, by, vTipX, vTipY, themeColors.accentPoint, 9);
      }

      let aTipX = bx;
      let aTipY = by;
      const showAccVec = showVecs && aMag > 1e-6;
      if (showAccVec) {
        const fLen = canvasEngine.computePhysicsVectorLengthPx(aMag, { ...vecScaleOpts, minMag: 1e-6 });
        aTipX = bx + (acc.ax / aMag) * fLen;
        aTipY = by - (acc.ay / aMag) * fLen;
        canvasEngine.drawVectorArrow(ctx, bx, by, aTipX, aTipY, themeColors.accent, 9);
      }

      // Orbiting body
      ctx.save();
      ctx.fillStyle = themeColors.pointHalo;
      ctx.beginPath();
      ctx.arc(bx, by, 10, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = plotColor;
      ctx.beginPath();
      ctx.arc(bx, by, 7.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (typeof canvasEngine.registerAnchorCircle === "function") {
        canvasEngine.registerAnchorCircle(bx, by, 10);
      }

      const tabIdx = options && options.tabIndex;

      if (showVelVec && typeof canvasEngine.renderSimulationVectorBadge === "function") {
        canvasEngine.renderSimulationVectorBadge(ctx, width, height, {
          x1: bx,
          y1: by,
          x2: vTipX,
          y2: vTipY,
          color: themeColors.accentPoint,
          symbol: "v",
          vx: curVx,
          vy: curVy,
          mag: curV,
          unit: "km/s",
          tabIndex: tabIdx
        });
      }
      if (showAccVec && typeof canvasEngine.renderSimulationVectorBadge === "function") {
        canvasEngine.renderSimulationVectorBadge(ctx, width, height, {
          x1: bx,
          y1: by,
          x2: aTipX,
          y2: aTipY,
          color: themeColors.accent,
          symbol: "a",
          vx: acc.ax,
          vy: acc.ay,
          mag: aMag,
          unit: "",
          tabIndex: tabIdx
        });
      }

      return window.t("physics.orbitOverlay", {
        r: fix2(Math.hypot(curX, curY)),
        v: fix2(curV),
        e: fix2(elem.e)
      });
    }
  });
})();
