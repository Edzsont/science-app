(function () {
  const TIME_WINDOW = 10;
  const SPRING_X = -1.6;
  const springCurveCache = new Map();

  function getCachedSpringCurves(wp, cur) {
    const key = `${wp.y0}|${wp.k}|${wp.m}|${wp.c}`;
    if (springCurveCache.has(key)) {
      return springCurveCache.get(key);
    }

    const waveSamples = 160;
    const waveY = new Float64Array(waveSamples + 1);
    for (let i = 0; i <= waveSamples; i++) {
      const tt = (TIME_WINDOW * i) / waveSamples;
      waveY[i] = evaluateSHM(wp, tt).y;
    }

    let envPosY = null;
    if (wp.c > 1e-4 && cur.zeta < 1 - 1e-4 && Math.abs(wp.y0) > 1e-4) {
      const envSamples = 90;
      const ampScale = Math.abs(wp.y0) / Math.sqrt(1 - cur.zeta * cur.zeta);
      envPosY = new Float64Array(envSamples + 1);
      for (let i = 0; i <= envSamples; i++) {
        const tt = (TIME_WINDOW * i) / envSamples;
        envPosY[i] = ampScale * Math.exp(-cur.gamma * tt);
      }
    }

    if (springCurveCache.size >= 12) {
      const firstKey = springCurveCache.keys().next().value;
      springCurveCache.delete(firstKey);
    }
    const entry = { waveSamples, waveY, envSamples: 90, envPosY };
    springCurveCache.set(key, entry);
    return entry;
  }

  function normalizeParams(p) {
    return {
      y0: Number.isFinite(Number(p && p.y0)) ? Number(p.y0) : 2.5,
      k: Number.isFinite(Number(p && p.k)) ? Math.max(0.5, Number(p.k)) : 16,
      m: Number.isFinite(Number(p && p.m)) ? Math.max(0.2, Number(p.m)) : 1.5,
      c: Number.isFinite(Number(p && p.c)) ? Math.max(0, Number(p.c)) : 0.6
    };
  }

  function evaluateSHM(sp, t) {
    const safeT = Math.max(0, Number.isFinite(t) ? t : 0);
    const omega0 = Math.sqrt(sp.k / sp.m);
    const gamma = sp.c / (2 * sp.m);
    const zeta = gamma / omega0;
    let y;
    let v;

    if (zeta < 1 - 1e-5) {
      const omegaD = omega0 * Math.sqrt(1 - zeta * zeta);
      const decay = Math.exp(-gamma * safeT);
      const cosT = Math.cos(omegaD * safeT);
      const sinT = Math.sin(omegaD * safeT);
      const coefSin = gamma / omegaD;
      y = sp.y0 * decay * (cosT + coefSin * sinT);
      v = sp.y0 * decay * (-(omegaD + gamma * coefSin) * sinT);
    } else if (Math.abs(zeta - 1) <= 1e-5) {
      const decay = Math.exp(-omega0 * safeT);
      y = sp.y0 * decay * (1 + omega0 * safeT);
      v = -sp.y0 * omega0 * omega0 * safeT * decay;
    } else {
      const root = Math.sqrt(gamma * gamma - omega0 * omega0);
      const r1 = -gamma + root;
      const r2 = -gamma - root;
      const c1 = (sp.y0 * (-r2)) / (r1 - r2);
      const c2 = sp.y0 - c1;
      const e1 = Math.exp(r1 * safeT);
      const e2 = Math.exp(r2 * safeT);
      y = c1 * e1 + c2 * e2;
      v = c1 * r1 * e1 + c2 * r2 * e2;
    }

    return { t: safeT, y, v, omega0, gamma, zeta };
  }

  function getRegimeKey(zeta) {
    if (zeta < 1e-4) return "physics.springRegimeUndamped";
    if (zeta < 1 - 1e-4) return "physics.springRegimeUnderdamped";
    if (Math.abs(zeta - 1) <= 1e-4) return "physics.springRegimeCritical";
    return "physics.springRegimeOverdamped";
  }

  function drawHelicalSpring(ctx, x, yTop, yBottom, coils, coilWidth, color) {
    const dy = yBottom - yTop;
    const lead = Math.min(18, Math.abs(dy) * 0.14);
    const dir = dy >= 0 ? 1 : -1;
    const bodyStart = yTop + dir * lead;
    const bodyEnd = yBottom - dir * lead;
    const bodySpan = bodyEnd - bodyStart;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, yTop);
    ctx.lineTo(x, bodyStart);

    const segs = coils * 2;
    for (let i = 1; i <= segs; i++) {
      const frac = i / (segs + 1);
      const yy = bodyStart + bodySpan * frac;
      const side = i % 2 === 1 ? -1 : 1;
      ctx.lineTo(x + side * coilWidth, yy);
    }

    ctx.lineTo(x, bodyEnd);
    ctx.lineTo(x, yBottom);
    ctx.stroke();
    ctx.restore();
  }

  window.registerTopic({
    id: "spring-oscillator",
    categoryKey: "oscillations",
    category: "Physics • Oscillations",
    title: "Harmonic Spring-Mass Oscillator",
    get defaultColor() {
      return window.getLabThemeColors().presetPlots[7];
    },
    description: "Watch a mass-spring oscillator trace its displacement waveform y(t) in real time across undamped, underdamped, critical, and overdamped regimes.",
    animated: true,
    sliders: [
      { id: "y0", label: "Initial Displacement (y₀)", min: -4, max: 4, step: 0.2, default: 2.5, unit: "m" },
      { id: "k", label: "Spring Stiffness (k)", min: 2, max: 60, step: 1, default: 16, unit: "N/m", strictMin: 0.5 },
      { id: "m", label: "Mass (m)", min: 0.5, max: 10, step: 0.5, default: 1.5, unit: "kg", strictMin: 0.2 },
      { id: "c", label: "Damping (c)", min: 0, max: 16, step: 0.2, default: 0.6, unit: "N·s/m", strictMin: 0 }
    ],
    init(p) {
      const sp = normalizeParams(p);
      return {
        t: 0,
        trail: [{ x: 0, y: sp.y0 }]
      };
    },
    onParamChange(p, state) {
      const sp = normalizeParams(p);
      if (state) {
        state.t = 0;
        state.trail = [{ x: 0, y: sp.y0 }];
      }
    },
    getDefaultView(width, height, p) {
      const sp = normalizeParams(p);
      const amp = Math.max(2.5, Math.abs(sp.y0));
      return window.LabCore.canvas.computeAutoFramedView(
        width,
        height,
        {
          minX: SPRING_X - 1.2,
          maxX: TIME_WINDOW + 0.6,
          minY: -amp - 1.0,
          maxY: amp + 2.2
        },
        { padLeft: 56, padRight: 56, padTop: 64, padBottom: 56, minSpan: 6 }
      );
    },
    getGenericFormulaLatex() {
      return String.raw`m\ddot{y} + c\dot{y} + ky = 0`;
    },
    getFormulaLatex(p) {
      const sp = normalizeParams(p);
      const mStr = window.formatLabNum ? window.formatLabNum(sp.m) : sp.m;
      const cStr = window.formatLabNum ? window.formatLabNum(sp.c) : sp.c;
      const kStr = window.formatLabNum ? window.formatLabNum(sp.k) : sp.k;
      const dampTerm = sp.c > 1e-6 ? String.raw` + ${cStr}\dot{y}` : "";
      return String.raw`${mStr}\ddot{y}${dampTerm} + ${kStr}y = 0`;
    },
    getLiveDetailItems(p, state) {
      const sp = normalizeParams(p);
      const cur = evaluateSHM(sp, state ? state.t : 0);
      const period = (2 * Math.PI) / cur.omega0;
      const ek = 0.5 * sp.m * cur.v * cur.v;
      const ep = 0.5 * sp.k * cur.y * cur.y;
      const etot = ek + ep;
      const fix2 = (n) => (window.formatLabFixed ? window.formatLabFixed(n, 2) : Number(n).toFixed(2));

      return [
        { id: "regime", plottable: false, html: window.t(getRegimeKey(cur.zeta)) },
        { id: "envelope", plottable: true, defaultVisible: true, html: window.t("physics.springFreqSummary", { w: fix2(cur.omega0), T: fix2(period), zeta: fix2(cur.zeta) }) },
        { id: "vectors", plottable: true, defaultVisible: true, html: window.t("physics.energySummary", { ek: fix2(ek), ep: fix2(ep), etot: fix2(etot) }) },
        { id: "equilibrium", plottable: true, defaultVisible: true, html: window.t("physics.springEquilibriumLabel") }
      ];
    },
    getLiveValuesHTML(p, state) {
      return this.getLiveDetailItems(p, state).map(item => item.html).join("<br>");
    },
    getLiveCanvasLegendItems(p, state, options) {
      const canvasEngine = window.LabCore && window.LabCore.canvas;
      const sp = normalizeParams(p);
      const cur = evaluateSHM(sp, state ? state.t : 0);
      const springForce = -sp.k * cur.y;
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
        { id: "pos", color: plotColor, symbol: "P", isVector: false, text: `(${fix2(cur.t)} s; ${fix2(cur.y)} m)` }
      ];
      if (isVecVis("vectors", true)) {
        items.push({
          id: "vel",
          color: themeColors.accentPoint,
          symbol: "v",
          isVector: true,
          text: `= ${fix2(Math.abs(cur.v))} m/s (0.00; ${fix2(cur.v)})`
        });
        items.push({
          id: "force",
          color: themeColors.accent,
          symbol: "F",
          isVector: true,
          text: `= ${fix2(Math.abs(springForce))} N (0.00; ${fix2(springForce)})`
        });
      }
      return items;
    },
    step(dt, p, state) {
      const sp = normalizeParams(p);
      state.t += dt;
      if (state.t > TIME_WINDOW) {
        state.t = 0;
        state.trail = [{ x: 0, y: sp.y0 }];
        return;
      }
      const cur = evaluateSHM(sp, state.t);
      const last = state.trail[state.trail.length - 1];
      if (!last || Math.hypot(cur.t - last.x, cur.y - last.y) > 1e-4) {
        state.trail.push({ x: cur.t, y: cur.y });
        if (state.trail.length > 900) {
          let writeIdx = 0;
          for (let i = 0; i < state.trail.length; i += 2) {
            state.trail[writeIdx++] = state.trail[i];
          }
          state.trail[writeIdx++] = { x: cur.t, y: cur.y };
          state.trail.length = writeIdx;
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

      const cur = evaluateSHM(sp, state ? state.t : 0);
      const ceilingWorldY = Math.max(3.6, Math.abs(sp.y0) + 1.8);
      const springPx = cx + SPRING_X * scale;
      const ceilingPy = cy - ceilingWorldY * scale;
      const massPy = cy - cur.y * scale;
      const waveHeadPx = cx + cur.t * scale;

      // Equilibrium line y = 0
      if (isDetailVis("equilibrium", true) && cy >= -4 && cy <= height + 4) {
        ctx.save();
        ctx.strokeStyle = themeColors.asymptote;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(Math.max(0, springPx - 44), cy);
        ctx.lineTo(width, cy);
        ctx.stroke();
        ctx.restore();
      }

      // Exponential envelope for underdamped oscillations
      const baseCurves = getCachedSpringCurves(sp, cur);
      if (isDetailVis("envelope", true) && baseCurves.envPosY) {
        const envSamples = baseCurves.envSamples;
        const envPosY = baseCurves.envPosY;
        ctx.save();
        ctx.strokeStyle = themeColors.accentPoint;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 4]);
        for (const sign of [1, -1]) {
          ctx.beginPath();
          for (let i = 0; i <= envSamples; i++) {
            const tt = (TIME_WINDOW * i) / envSamples;
            const envY = sign * envPosY[i];
            const px = cx + tt * scale;
            const py = cy - envY * scale;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      // Predicted full waveform
      function drawWaveform(wp, curves, dash, alpha) {
        const samples = curves.waveSamples;
        const waveY = curves.waveY;
        ctx.save();
        ctx.strokeStyle = plotColor;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 2;
        ctx.setLineDash(dash);
        ctx.beginPath();
        for (let i = 0; i <= samples; i++) {
          const tt = (TIME_WINDOW * i) / samples;
          const px = cx + tt * scale;
          const py = cy - waveY[i] * scale;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      }

      drawWaveform(sp, baseCurves, [7, 6], 0.36);

      const hasPreviewDiff =
        Math.abs(previewParams.y0 - sp.y0) > 1e-6 ||
        Math.abs(previewParams.k - sp.k) > 1e-6 ||
        Math.abs(previewParams.m - sp.m) > 1e-6 ||
        Math.abs(previewParams.c - sp.c) > 1e-6;
      if (hasPreviewDiff) {
        const previewCur = evaluateSHM(previewParams, 0);
        drawWaveform(previewParams, getCachedSpringCurves(previewParams, previewCur), [3, 5], 0.28);
      }

      // Solid traced waveform up to state.t
      if (state && state.trail && state.trail.length > 1) {
        ctx.save();
        ctx.strokeStyle = plotColor;
        ctx.globalAlpha = 0.88;
        ctx.lineWidth = 2.6;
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

      // Ceiling support & Helical spring
      ctx.save();
      ctx.strokeStyle = themeColors.axes;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(springPx - 24, ceilingPy);
      ctx.lineTo(springPx + 24, ceilingPy);
      ctx.stroke();
      ctx.restore();

      const blockHalf = 14 + Math.min(7, Math.sqrt(sp.m) * 2.2);
      drawHelicalSpring(ctx, springPx, ceilingPy, massPy - blockHalf, 9, 11, plotColor);

      // Horizontal projection dashed guide from mass block to wave head
      ctx.save();
      ctx.strokeStyle = plotColor;
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(springPx + blockHalf, massPy);
      ctx.lineTo(waveHeadPx, massPy);
      ctx.stroke();
      ctx.restore();

      // Force & velocity vectors on mass block
      const springForce = -sp.k * cur.y;
      const vecScaleOpts = { view, baseScale: 3.8, refZoom: 1.66 };
      const fLenPx = canvasEngine.computePhysicsVectorLengthPx(Math.abs(springForce), vecScaleOpts);
      const vLenPx = canvasEngine.computePhysicsVectorLengthPx(Math.abs(cur.v), vecScaleOpts);
      const fOffset = springForce >= 0 ? -fLenPx : fLenPx;
      const vOffset = cur.v >= 0 ? -vLenPx : vLenPx;
      const fx1 = springPx - blockHalf - 10;
      const vx1 = springPx + blockHalf + 10;
      const showVecs = isVectorVis("vectors", true);
      const showForceVec = showVecs && fLenPx >= 4;
      const showVelVec = showVecs && vLenPx >= 4;

      if (showForceVec) {
        canvasEngine.drawVectorArrow(ctx, fx1, massPy, fx1, massPy + fOffset, themeColors.accent, 9, 4);
      }
      if (showVelVec) {
        canvasEngine.drawVectorArrow(ctx, vx1, massPy, vx1, massPy + vOffset, themeColors.accentPoint, 9, 4);
      }

      // Mass block
      ctx.save();
      ctx.fillStyle = themeColors.pointHalo;
      ctx.fillRect(springPx - blockHalf - 2, massPy - blockHalf - 2, (blockHalf + 2) * 2, (blockHalf + 2) * 2);

      ctx.fillStyle = plotColor;
      ctx.fillRect(springPx - blockHalf, massPy - blockHalf, blockHalf * 2, blockHalf * 2);
      ctx.strokeStyle = themeColors.pointStroke;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(springPx - blockHalf, massPy - blockHalf, blockHalf * 2, blockHalf * 2);
      ctx.restore();

      if (typeof canvasEngine.registerAnchorCircle === "function") {
        canvasEngine.registerAnchorCircle(springPx, massPy, blockHalf + 5);
      }

      // Wave head dot
      ctx.save();
      ctx.fillStyle = themeColors.pointHalo;
      ctx.beginPath();
      ctx.arc(waveHeadPx, massPy, 9.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = plotColor;
      ctx.beginPath();
      ctx.arc(waveHeadPx, massPy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const tabIdx = options && options.tabIndex;

      if (showForceVec && typeof canvasEngine.renderSimulationVectorBadge === "function") {
        canvasEngine.renderSimulationVectorBadge(ctx, width, height, {
          x1: fx1,
          y1: massPy,
          x2: fx1,
          y2: massPy + fOffset,
          color: themeColors.accent,
          symbol: "F",
          vx: 0,
          vy: springForce,
          mag: Math.abs(springForce),
          unit: "N",
          align: "left",
          minArrowPx: 4,
          tabIndex: tabIdx
        });
      }
      if (showVelVec && typeof canvasEngine.renderSimulationVectorBadge === "function") {
        canvasEngine.renderSimulationVectorBadge(ctx, width, height, {
          x1: vx1,
          y1: massPy,
          x2: vx1,
          y2: massPy + vOffset,
          color: themeColors.accentPoint,
          symbol: "v",
          vx: 0,
          vy: cur.v,
          mag: Math.abs(cur.v),
          unit: "m/s",
          align: "right",
          minArrowPx: 4,
          tabIndex: tabIdx
        });
      }

      const fix2 = (n) => (window.formatLabFixed ? window.formatLabFixed(n, 2) : Number(n).toFixed(2));
      return window.t("physics.springOverlay", {
        t: fix2(cur.t),
        y: fix2(cur.y),
        v: fix2(cur.v)
      });
    }
  });
})();
