(function () {
  const MAX_SIM_WINDOW = 16;
  const MIN_SIM_WINDOW = 6;
  const SAMPLE_HZ = 120;

  function normalizeParams(p) {
    const unit = p && p.angleUnit === "rad" ? "rad" : "deg";
    const defaultAngle = unit === "rad" ? Math.PI / 4 : 45;
    const rawAngle = Number.isFinite(Number(p && p.theta0)) ? Number(p.theta0) : defaultAngle;
    const rad = unit === "rad" ? rawAngle : (rawAngle * Math.PI) / 180;
    const clampedRad = Math.max(-Math.PI * 0.96, Math.min(Math.PI * 0.96, rad));
    const L = Number.isFinite(Number(p && p.L)) ? Math.max(0.3, Number(p.L)) : 2.5;
    const g = Number.isFinite(Number(p && p.g)) ? Math.max(0.2, Number(p.g)) : 9.8;
    const damping = Number.isFinite(Number(p && p.damping)) ? Math.max(0, Number(p.damping)) : 0.08;
    const mass = Number.isFinite(Number(p && p.mass)) ? Math.max(0.2, Number(p.mass)) : 1.5;

    return {
      L,
      theta0Rad: clampedRad,
      theta0Deg: (clampedRad * 180) / Math.PI,
      g,
      damping,
      mass,
      unit
    };
  }

  function rk4Step(state, np, dt) {
    const gOverL = np.g / np.L;
    const damp = np.damping;
    const deriv = (th, om) => ({
      dth: om,
      dom: -gOverL * Math.sin(th) - damp * om
    });

    const k1 = deriv(state.theta, state.omega);
    const k2 = deriv(state.theta + 0.5 * dt * k1.dth, state.omega + 0.5 * dt * k1.dom);
    const k3 = deriv(state.theta + 0.5 * dt * k2.dth, state.omega + 0.5 * dt * k2.dom);
    const k4 = deriv(state.theta + dt * k3.dth, state.omega + dt * k3.dom);

    state.theta += (dt / 6) * (k1.dth + 2 * k2.dth + 2 * k3.dth + k4.dth);
    state.omega += (dt / 6) * (k1.dom + 2 * k2.dom + 2 * k3.dom + k4.dom);
  }

  function thetaToCoords(theta, L) {
    return {
      x: L * Math.sin(theta),
      y: -L * Math.cos(theta)
    };
  }

  function estimatePeriod(np) {
    const T0 = 2 * Math.PI * Math.sqrt(np.L / np.g);
    const s = Math.sin(Math.abs(np.theta0Rad) * 0.5);
    const nonlinearFactor = 1 + 0.25 * s * s + (9 / 64) * Math.pow(s, 4);
    return T0 * nonlinearFactor;
  }

  const simCache = new Map();

  function getCachedTimeline(rawParams) {
    const np = normalizeParams(rawParams);
    const period = estimatePeriod(np);
    const duration = Math.min(MAX_SIM_WINDOW, Math.max(MIN_SIM_WINDOW, Math.round(period * 2 * 10) / 10));
    const key = `${np.L}|${np.theta0Rad.toFixed(6)}|${np.g}|${np.damping}|${np.mass}|${duration}`;
    if (simCache.has(key)) {
      return simCache.get(key);
    }

    const totalSteps = Math.max(2, Math.ceil(duration * SAMPLE_HZ));
    const dt = duration / totalSteps;
    const samples = new Array(totalSteps + 1);
    const sim = { theta: np.theta0Rad, omega: 0 };

    for (let i = 0; i <= totalSteps; i++) {
      const pos = thetaToCoords(sim.theta, np.L);
      samples[i] = {
        t: i * dt,
        theta: sim.theta,
        omega: sim.omega,
        x: pos.x,
        y: pos.y
      };
      if (i < totalSteps) {
        rk4Step(sim, np, dt);
      }
    }

    const absTh0 = Math.abs(np.theta0Rad);
    const arcSteps = 48;
    const swingArc = new Array(arcSteps + 1);
    for (let i = 0; i <= arcSteps; i++) {
      const th = -absTh0 + (2 * absTh0 * i) / arcSteps;
      swingArc[i] = thetaToCoords(th, np.L);
    }

    const entry = { np, period, duration, dt, samples, swingArc };
    if (simCache.size >= 10) {
      const oldest = simCache.keys().next().value;
      if (oldest !== undefined) simCache.delete(oldest);
    }
    simCache.set(key, entry);
    return entry;
  }

  function sampleAtTime(timeline, t) {
    const clampedT = Math.max(0, Math.min(timeline.duration, Number.isFinite(t) ? t : 0));
    const idxFloat = clampedT / timeline.dt;
    const i0 = Math.min(timeline.samples.length - 1, Math.max(0, Math.floor(idxFloat)));
    const i1 = Math.min(timeline.samples.length - 1, i0 + 1);
    const alpha = idxFloat - i0;
    const a = timeline.samples[i0];
    const b = timeline.samples[i1];
    const theta = a.theta + (b.theta - a.theta) * alpha;
    const omega = a.omega + (b.omega - a.omega) * alpha;
    const pos = thetaToCoords(theta, timeline.np.L);
    return { t: clampedT, theta, omega, x: pos.x, y: pos.y };
  }

  function buildTrailUpToTime(timeline, t) {
    const clampedT = Math.max(0, Math.min(timeline.duration, Number.isFinite(t) ? t : 0));
    const endIdx = Math.min(timeline.samples.length - 1, Math.floor(clampedT / timeline.dt));
    const stride = Math.max(1, Math.floor(endIdx / 140));
    const trail = [];
    for (let i = 0; i <= endIdx; i += stride) {
      const s = timeline.samples[i];
      trail.push({ x: s.x, y: s.y });
    }
    const tail = sampleAtTime(timeline, clampedT);
    const last = trail[trail.length - 1];
    if (!last || Math.hypot(tail.x - last.x, tail.y - last.y) > 1e-4) {
      trail.push({ x: tail.x, y: tail.y });
    }
    return trail;
  }

  function computeKinematicsAt(np, theta, omega) {
    const vx = np.L * omega * Math.cos(theta);
    const vy = np.L * omega * Math.sin(theta);
    const v = Math.hypot(vx, vy);

    const alpha = -(np.g / np.L) * Math.sin(theta) - np.damping * omega;
    const aTang = np.L * alpha;
    const aCent = np.L * omega * omega;
    const ax = aTang * Math.cos(theta) - aCent * Math.sin(theta);
    const ay = aTang * Math.sin(theta) + aCent * Math.cos(theta);
    const a = Math.hypot(ax, ay);

    const fTang = -np.mass * np.g * Math.sin(theta);
    const fx = fTang * Math.cos(theta);
    const fy = fTang * Math.sin(theta);
    const f = Math.hypot(fx, fy);

    return { vx, vy, v, ax, ay, a, fx, fy, f };
  }

  window.registerTopic({
    id: "pendulum-motion",
    categoryKey: "oscillations",
    category: "Physics • Oscillations",
    title: "Simple & Damped Pendulum",
    get defaultColor() {
      return window.getLabThemeColors().presetPlots[3];
    },
    description: "Explore nonlinear pendulum motion θ'' = -(g/L)sin(θ) - γθ', phase swing, velocity/force vectors, and mechanical energy conversion.",
    animated: true,
    multiTab: true,
    simTabLabelKey: "physics.pendulumTabLabel",
    sliders: [
      { id: "L", label: "Length (L)", min: 0.5, max: 6, step: 0.1, default: 2.5, unit: "m", strictMin: 0.3 },
      {
        id: "theta0",
        label: "Initial Angle (θ₀)",
        min: -170,
        max: 170,
        step: 1,
        default: 45,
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
          return utils && utils.getAngleReadoutRows ? utils.getAngleReadoutRows(p, "theta0", "angleUnit") : [];
        },
        unitOptions: [
          { label: "Degrees (°)", shortLabel: "°", value: "deg", min: -170, max: 170, step: 1 },
          {
            label: "Radians (rad)",
            shortLabel: "rad",
            value: "rad",
            min: Number((-Math.PI * 0.94).toFixed(4)),
            max: Number((Math.PI * 0.94).toFixed(4)),
            step: 0.01
          }
        ]
      },
      { id: "g", label: "Gravity (g)", min: 1.6, max: 20, step: 0.1, default: 9.8, unit: "m/s²", strictMin: 0.2 },
      { id: "damping", label: "Damping (γ)", min: 0, max: 1.5, step: 0.05, default: 0.08, unit: "s⁻¹", strictMin: 0 },
      { id: "mass", label: "Bob Mass (m)", min: 0.5, max: 10, step: 0.5, default: 1.5, unit: "kg", strictMin: 0.2 }
    ],
    init(p) {
      const tl = getCachedTimeline(p || {});
      const s0 = tl.samples[0];
      return {
        t: 0,
        theta: s0.theta,
        omega: s0.omega,
        trail: [{ x: s0.x, y: s0.y }]
      };
    },
    onParamChange(p, state) {
      const utils = window.LabCore && window.LabCore.utils;
      if (utils && typeof utils.syncAngleUnitForKey === "function") {
        utils.syncAngleUnitForKey(p, "theta0", "angleUnit");
      }
      if (p && p._unitSwitchOnly) return;
      const tl = getCachedTimeline(p || {});
      if (state) {
        const s0 = tl.samples[0];
        state.t = 0;
        state.theta = s0.theta;
        state.omega = s0.omega;
        state.trail = [{ x: s0.x, y: s0.y }];
      }
    },
    getFlightDuration(p) {
      return getCachedTimeline(p || {}).duration;
    },
    getPositionAtTime(p, state) {
      const np = normalizeParams(p || {});
      const theta = state && Number.isFinite(state.theta) ? state.theta : np.theta0Rad;
      const pos = thetaToCoords(theta, np.L);
      return { t: state ? state.t : 0, x: pos.x, y: pos.y };
    },
    setTime(p, state, targetTime) {
      const tl = getCachedTimeline(p || {});
      const pt = sampleAtTime(tl, targetTime);
      state.t = pt.t;
      state.theta = pt.theta;
      state.omega = pt.omega;
      state.trail = buildTrailUpToTime(tl, pt.t);
    },
    advanceToTime(p, state, targetTime) {
      const tl = getCachedTimeline(p || {});
      const nextT = Math.max(0, Math.min(tl.duration, targetTime));
      if (nextT < state.t) {
        this.setTime(p, state, nextT);
        return;
      }
      const pt = sampleAtTime(tl, nextT);
      state.t = pt.t;
      state.theta = pt.theta;
      state.omega = pt.omega;
      if (!Array.isArray(state.trail) || state.trail.length === 0) {
        state.trail = [{ x: pt.x, y: pt.y }];
      } else {
        const last = state.trail[state.trail.length - 1];
        if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) > 1e-4) {
          state.trail.push({ x: pt.x, y: pt.y });
          if (state.trail.length > 900) {
            let writeIdx = 0;
            for (let i = 0; i < state.trail.length; i += 2) {
              state.trail[writeIdx++] = state.trail[i];
            }
            state.trail[writeIdx++] = { x: pt.x, y: pt.y };
            state.trail.length = writeIdx;
          }
        }
      }
    },
    findClosestTimeAtScreenPos(p, width, height, view, mx, my, options) {
      const tl = getCachedTimeline(p || {});
      const canvasEngine = window.LabCore.canvas;
      const { scale, cx, cy } = canvasEngine.getCoordinateMetrics(width, height, view);
      let best = null;
      for (let i = 0; i < tl.samples.length; i += 2) {
        const s = tl.samples[i];
        const px = cx + s.x * scale;
        const py = cy - s.y * scale;
        const dSq = (px - mx) * (px - mx) + (py - my) * (py - my);
        if (!best || dSq < best.distSq) {
          best = { t: s.t, x: s.x, y: s.y, px, py, distSq: dSq };
        }
      }
      if (!best) return null;
      const dist = Math.sqrt(best.distSq);
      if (options && options.maxPixelDist && dist > options.maxPixelDist) return null;
      return { t: best.t, x: best.x, y: best.y, px: best.px, py: best.py, dist };
    },
    getDefaultView(width, height, allTabParams) {
      const tabs = Array.isArray(allTabParams) ? allTabParams : [allTabParams];
      let maxL = 2.5;
      let maxAbsTheta = Math.PI / 4;
      tabs.forEach(tp => {
        const np = normalizeParams(tp || {});
        if (np.L > maxL) maxL = np.L;
        if (Math.abs(np.theta0Rad) > maxAbsTheta) maxAbsTheta = Math.abs(np.theta0Rad);
      });
      const reachX = maxAbsTheta >= Math.PI / 2 ? maxL : maxL * Math.sin(maxAbsTheta);
      const topY = maxAbsTheta > Math.PI / 2 ? -maxL * Math.cos(maxAbsTheta) : 0.4;
      return window.LabCore.canvas.computeAutoFramedView(
        width,
        height,
        {
          minX: -Math.max(1.5, reachX) - 0.8,
          maxX: Math.max(1.5, reachX) + 0.8,
          minY: -maxL - 0.8,
          maxY: Math.max(0.6, topY + 0.6)
        },
        { padLeft: 64, padRight: 64, padTop: 68, padBottom: 60, minSpan: 3 }
      );
    },
    getGenericFormulaLatex() {
      return String.raw`\ddot{\theta} = -\frac{g}{L}\sin(\theta) - \gamma\dot{\theta}`;
    },
    getFormulaLatex(p) {
      const np = normalizeParams(p || {});
      const gStr = window.formatLabNum ? window.formatLabNum(np.g) : np.g;
      const lStr = window.formatLabNum ? window.formatLabNum(np.L) : np.L;
      const dampStr = window.formatLabNum ? window.formatLabNum(np.damping) : np.damping;
      const dampTerm = np.damping > 1e-6 ? String.raw` - ${dampStr}\dot{\theta}` : "";
      return String.raw`\ddot{\theta} = -\frac{${gStr}}{${lStr}}\sin(\theta)${dampTerm}`;
    },
    getLiveDetailItems(p, state) {
      const np = normalizeParams(p || {});
      const period = estimatePeriod(np);
      const curTheta = state && Number.isFinite(state.theta) ? state.theta : np.theta0Rad;
      const curOmega = state && Number.isFinite(state.omega) ? state.omega : 0;
      const kin = computeKinematicsAt(np, curTheta, curOmega);
      const heightAboveLowest = np.L * (1 - Math.cos(curTheta));
      const ek = 0.5 * np.mass * kin.v * kin.v;
      const ep = np.mass * np.g * heightAboveLowest;
      const etot = ek + ep;
      const fix2 = (n) => {
        const clean = Math.abs(n) < 0.005 ? 0 : n;
        return window.formatLabFixed ? window.formatLabFixed(clean, 2) : Number(clean).toFixed(2);
      };
      const curDeg = (curTheta * 180) / Math.PI;

      return [
        { id: "angleArc", plottable: true, defaultVisible: true, html: window.t("physics.pendulumAngleSummary", { deg: fix2(curDeg), rad: fix2(curTheta) }) },
        { id: "velocityVec", plottable: true, defaultVisible: true, html: window.t("physics.pendulumPeriodSummary", { T: fix2(period), v: fix2(kin.v) }) },
        { id: "accelVec", plottable: true, defaultVisible: true, html: window.t("physics.pendulumAccelSummary", { a: fix2(kin.a), ax: fix2(kin.ax), ay: fix2(kin.ay) }) },
        { id: "forceVec", plottable: true, defaultVisible: true, html: window.t("physics.energySummary", { ek: fix2(ek), ep: fix2(ep), etot: fix2(etot) }) },
        { id: "equilibriumRef", plottable: true, defaultVisible: true, html: window.t("physics.equilibriumRefLabel") }
      ];
    },
    getLiveValuesHTML(p, state) {
      return this.getLiveDetailItems(p, state).map(item => item.html).join("<br>");
    },
    getLiveCanvasLegendItems(p, state, options) {
      const canvasEngine = window.LabCore && window.LabCore.canvas;
      const np = normalizeParams(p || {});
      const curTheta = state && Number.isFinite(state.theta) ? state.theta : np.theta0Rad;
      const curOmega = state && Number.isFinite(state.omega) ? state.omega : 0;
      const bob = thetaToCoords(curTheta, np.L);
      const kin = computeKinematicsAt(np, curTheta, curOmega);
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
        { id: "pos", color: plotColor, symbol: "P", isVector: false, text: `(${fix2(bob.x)} m; ${fix2(bob.y)} m)` }
      ];
      if (isVecVis("velocityVec", true)) {
        items.push({
          id: "vel",
          color: themeColors.accentPoint,
          symbol: "v",
          isVector: true,
          text: `= ${fix2(kin.v)} m/s (${fix2(kin.vx)}; ${fix2(kin.vy)})`
        });
      }
      if (isVecVis("accelVec", true)) {
        items.push({
          id: "acc",
          color: themeColors.accent,
          symbol: "a",
          isVector: true,
          text: `= ${fix2(kin.a)} m/s² (${fix2(kin.ax)}; ${fix2(kin.ay)})`
        });
      }
      if (isVecVis("forceVec", true)) {
        items.push({
          id: "force",
          color: themeColors.detailTertiary || themeColors.accent,
          symbol: "F",
          isVector: true,
          text: `= ${fix2(kin.f)} N (${fix2(kin.fx)}; ${fix2(kin.fy)})`
        });
      }
      return items;
    },
    renderBackground(ctx, width, height, view) {
      window.renderCoordinateGrid(ctx, width, height, view);
    },
    render(ctx, width, height, p, state, options) {
      const canvasEngine = window.LabCore.canvas;
      const view = (options && options.view) || { zoom: 1, offsetX: 0, offsetY: 0 };
      const { scale, cx, cy } = canvasEngine.getCoordinateMetrics(width, height, view);
      const previewParams = (options && options.previewParams) || p;
      const np = normalizeParams(p || {});
      const themeColors = window.getLabThemeColors();
      const plotColor = previewParams.plotColor || p.plotColor || this.defaultColor;
      const isActive = !options || options.isActive !== false;
      const showMarkers = options && options.showMarkers !== undefined ? options.showMarkers : isActive;
      const emphasized = Boolean(options && (options.isHovered || options.isDragging));

      const isDetailVis = (id, def) => {
        if (!showMarkers) return false;
        if (typeof canvasEngine.isDetailVisible === "function") {
          return canvasEngine.isDetailVisible(id, def);
        }
        return def !== false;
      };
      const isVectorVis = (id, def) => {
        if (!showMarkers) return false;
        if (typeof canvasEngine.isDetailChecked === "function") {
          return canvasEngine.isDetailChecked(id, def);
        }
        return def !== false;
      };

      const pivPx = cx;
      const pivPy = cy;

      // Equilibrium vertical reference line
      if (isDetailVis("equilibriumRef", true)) {
        ctx.save();
        ctx.strokeStyle = themeColors.asymptote;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(pivPx, pivPy);
        ctx.lineTo(pivPx, pivPy + np.L * 1.08 * scale);
        ctx.stroke();
        ctx.restore();
      }

      // Predicted swing arc envelope [-theta0, +theta0]
      const absTh0 = Math.abs(np.theta0Rad);
      if (absTh0 > 1e-4) {
        const tl = getCachedTimeline(np);
        const swingArc = tl.swingArc;
        ctx.save();
        ctx.strokeStyle = plotColor;
        ctx.globalAlpha = isActive ? 0.34 : 0.2;
        ctx.lineWidth = isActive ? 2 : 1.4;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        for (let i = 0; i < swingArc.length; i++) {
          const ax = cx + swingArc[i].x * scale;
          const ay = cy - swingArc[i].y * scale;
          if (i === 0) ctx.moveTo(ax, ay);
          else ctx.lineTo(ax, ay);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Solid motion trail
      if (state && state.trail && state.trail.length > 1) {
        ctx.save();
        ctx.strokeStyle = plotColor;
        ctx.globalAlpha = isActive ? 0.72 : 0.38;
        ctx.lineWidth = isActive ? 2.4 : 1.6;
        ctx.beginPath();
        state.trail.forEach((pt, idx) => {
          const tx = cx + pt.x * scale;
          const ty = cy - pt.y * scale;
          if (idx === 0) ctx.moveTo(tx, ty);
          else ctx.lineTo(tx, ty);
        });
        ctx.stroke();
        ctx.restore();
      }

      const curTheta = state && Number.isFinite(state.theta) ? state.theta : np.theta0Rad;
      const curOmega = state && Number.isFinite(state.omega) ? state.omega : 0;
      const bob = thetaToCoords(curTheta, np.L);
      const bx = cx + bob.x * scale;
      const by = cy - bob.y * scale;

      // Angle sector arc at pivot
      if (isDetailVis("angleArc", true) && Math.abs(curTheta) > 0.02) {
        const arcR = Math.min(48, Math.max(20, np.L * scale * 0.28));
        const startRad = Math.PI / 2;
        const endRad = Math.PI / 2 - curTheta;
        ctx.save();
        ctx.fillStyle = plotColor;
        ctx.globalAlpha = 0.16;
        ctx.beginPath();
        ctx.moveTo(pivPx, pivPy);
        ctx.arc(pivPx, pivPy, arcR, startRad, endRad, curTheta > 0);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = plotColor;
        ctx.globalAlpha = 0.78;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(pivPx, pivPy, arcR, startRad, endRad, curTheta > 0);
        ctx.stroke();
        ctx.restore();
      }

      // Pivot bracket & Rigid rod
      ctx.save();
      ctx.strokeStyle = themeColors.axes;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pivPx - 18, pivPy);
      ctx.lineTo(pivPx + 18, pivPy);
      ctx.stroke();

      ctx.strokeStyle = plotColor;
      ctx.globalAlpha = isActive ? 0.9 : 0.65;
      ctx.lineWidth = isActive ? 2.6 : 1.9;
      ctx.beginPath();
      ctx.moveTo(pivPx, pivPy);
      ctx.lineTo(bx, by);
      ctx.stroke();

      ctx.fillStyle = themeColors.axes;
      ctx.beginPath();
      ctx.arc(pivPx, pivPy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Restoring force, acceleration & velocity vectors
      const kin = computeKinematicsAt(np, curTheta, curOmega);
      const forceColor = themeColors.detailTertiary || themeColors.accent;
      const showForceVec = isVectorVis("forceVec", true) && kin.f > 1e-4;
      const showAccelVec = isVectorVis("accelVec", true) && kin.a > 1e-4;
      const showVelVec = isVectorVis("velocityVec", true) && kin.v > 1e-4;

      const vecScaleOpts = { view, baseScale: 2.6, refZoom: 4.22 };

      let fTipX = bx;
      let fTipY = by;
      if (showForceVec) {
        const fLenPx = canvasEngine.computePhysicsVectorLengthPx(kin.f, vecScaleOpts);
        fTipX = bx + (kin.fx / kin.f) * fLenPx;
        fTipY = by - (kin.fy / kin.f) * fLenPx;
        canvasEngine.drawVectorArrow(ctx, bx, by, fTipX, fTipY, forceColor, 9);
      }

      let aTipX = bx;
      let aTipY = by;
      if (showAccelVec) {
        const aLenPx = canvasEngine.computePhysicsVectorLengthPx(kin.a, vecScaleOpts);
        aTipX = bx + (kin.ax / kin.a) * aLenPx;
        aTipY = by - (kin.ay / kin.a) * aLenPx;
        canvasEngine.drawVectorArrow(ctx, bx, by, aTipX, aTipY, themeColors.accent, 9);
      }

      let vTipX = bx;
      let vTipY = by;
      if (showVelVec) {
        const vLenPx = canvasEngine.computePhysicsVectorLengthPx(kin.v, vecScaleOpts);
        vTipX = bx + (kin.vx / kin.v) * vLenPx;
        vTipY = by - (kin.vy / kin.v) * vLenPx;
        canvasEngine.drawVectorArrow(ctx, bx, by, vTipX, vTipY, themeColors.accentPoint, 9);
      }

      // Bob circle
      const baseR = 7 + Math.min(6, Math.sqrt(np.mass) * 2.2);
      const bobRadius = !isActive ? Math.max(5.5, baseR * 0.8) : emphasized ? baseR + 1.5 : baseR;
      ctx.save();
      ctx.globalAlpha = isActive || emphasized ? 1 : 0.84;
      ctx.fillStyle = themeColors.pointHalo;
      ctx.beginPath();
      ctx.arc(bx, by, bobRadius + 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = plotColor;
      ctx.beginPath();
      ctx.arc(bx, by, bobRadius, 0, Math.PI * 2);
      ctx.fill();

      if (isActive && emphasized) {
        ctx.strokeStyle = themeColors.pointStroke;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.restore();

      if (typeof canvasEngine.registerAnchorCircle === "function") {
        canvasEngine.registerAnchorCircle(bx, by, bobRadius + 3);
      }

      if (options && options.graphName && typeof canvasEngine.renderGraphNameSign === "function") {
        canvasEngine.renderGraphNameSign(ctx, width, height, {
          px: bx,
          py: by,
          text: options.graphName.canvasText,
          color: plotColor,
          isActive,
          fixedRelative: true,
          align: "right",
          valign: "below",
          anchorRadius: bobRadius + 4
        });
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
          vx: kin.vx,
          vy: kin.vy,
          mag: kin.v,
          unit: "m/s",
          tabIndex: tabIdx
        });
      }
      if (showAccelVec && typeof canvasEngine.renderSimulationVectorBadge === "function") {
        canvasEngine.renderSimulationVectorBadge(ctx, width, height, {
          x1: bx,
          y1: by,
          x2: aTipX,
          y2: aTipY,
          color: themeColors.accent,
          symbol: "a",
          vx: kin.ax,
          vy: kin.ay,
          mag: kin.a,
          unit: "m/s²",
          tabIndex: tabIdx
        });
      }
      if (showForceVec && typeof canvasEngine.renderSimulationVectorBadge === "function") {
        canvasEngine.renderSimulationVectorBadge(ctx, width, height, {
          x1: bx,
          y1: by,
          x2: fTipX,
          y2: fTipY,
          color: forceColor,
          symbol: "F",
          vx: kin.fx,
          vy: kin.fy,
          mag: kin.f,
          unit: "N",
          tabIndex: tabIdx
        });
      }

      const fix2 = (n) => (window.formatLabFixed ? window.formatLabFixed(n, 2) : Number(n).toFixed(2));
      const curDeg = (curTheta * 180) / Math.PI;
      return window.t("physics.pendulumOverlay", {
        t: fix2(state ? state.t : 0),
        deg: fix2(curDeg),
        v: fix2(Math.abs(np.L * curOmega))
      });
    }
  });
})();
