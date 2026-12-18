(function () {
  const PAD_LEFT = 46;
  const PAD_RIGHT = 14;
  const PAD_TOP = 16;
  const PAD_BOTTOM = 22;

  function normalizeParams(p) {
    return {
      v0: Number.isFinite(Number(p && p.v0)) ? Number(p.v0) : 2,
      a0: Number.isFinite(Number(p && p.a0)) ? Number(p.a0) : 1.5,
      j: Number.isFinite(Number(p && p.j)) ? Number(p.j) : 0,
      duration: Number.isFinite(Number(p && p.duration)) ? Math.max(2, Number(p.duration)) : 10
    };
  }

  function paramsDiffer(a, b) {
    return (
      Math.abs(a.v0 - b.v0) > 1e-6 ||
      Math.abs(a.a0 - b.a0) > 1e-6 ||
      Math.abs(a.j - b.j) > 1e-6 ||
      Math.abs(a.duration - b.duration) > 1e-6
    );
  }

  function findVelocityZeroRoots(sp, tMax) {
    const roots = [];
    const upper = Math.max(0, tMax);
    if (upper <= 1e-9) return roots;

    if (Math.abs(sp.j) < 1e-9) {
      if (Math.abs(sp.a0) > 1e-9) {
        const r = -sp.v0 / sp.a0;
        if (r > 1e-7 && r < upper - 1e-7) roots.push(r);
      }
      return roots;
    }

    // 0.5 * j * t^2 + a0 * t + v0 = 0
    const A = 0.5 * sp.j;
    const B = sp.a0;
    const C = sp.v0;
    const disc = B * B - 4 * A * C;
    if (disc > 0) {
      const sq = Math.sqrt(disc);
      const r1 = (-B - sq) / (2 * A);
      const r2 = (-B + sq) / (2 * A);
      [r1, r2].forEach(r => {
        if (r > 1e-7 && r < upper - 1e-7) roots.push(r);
      });
      roots.sort((u, v) => u - v);
    }
    return roots;
  }

  function evalDisplacement(sp, t) {
    return sp.v0 * t + 0.5 * sp.a0 * t * t + (1 / 6) * sp.j * t * t * t;
  }

  function evalVelocity(sp, t) {
    return sp.v0 + sp.a0 * t + 0.5 * sp.j * t * t;
  }

  function evalAcceleration(sp, t) {
    return sp.a0 + sp.j * t;
  }

  function evalDistanceTravelled(sp, t) {
    const safeT = Math.max(0, Number.isFinite(t) ? t : 0);
    if (safeT <= 0) return 0;
    const roots = findVelocityZeroRoots(sp, safeT);
    const breaks = [0, ...roots, safeT];
    let total = 0;
    for (let i = 0; i < breaks.length - 1; i++) {
      const dx0 = evalDisplacement(sp, breaks[i]);
      const dx1 = evalDisplacement(sp, breaks[i + 1]);
      total += Math.abs(dx1 - dx0);
    }
    return total;
  }

  function evalKinematics(sp, t) {
    const safeT = Math.max(0, Number.isFinite(t) ? t : 0);
    return {
      t: safeT,
      s: evalDistanceTravelled(sp, safeT),
      dx: evalDisplacement(sp, safeT),
      v: evalVelocity(sp, safeT),
      a: evalAcceleration(sp, safeT)
    };
  }

  function computeNiceStep(span, targetTicks) {
    const safeSpan = Math.max(1e-6, span);
    const raw = safeSpan / Math.max(2, targetTicks || 4);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / mag;
    if (norm <= 1) return 1 * mag;
    if (norm <= 2) return 2 * mag;
    if (norm <= 5) return 5 * mag;
    return 10 * mag;
  }

  function formatTick(val) {
    if (!Number.isFinite(val) || Math.abs(val) < 1e-9) return "0";
    return Number(val.toPrecision(4)).toString();
  }

  function computePanelRange(panelId, tabs, tMax) {
    let minVal = 0;
    let maxVal = 0;
    const samples = 80;
    const paramSets = [];
    tabs.forEach(tab => {
      const committed = normalizeParams(tab.params);
      paramSets.push(committed);
      if (tab.previewParams) {
        const preview = normalizeParams(tab.previewParams);
        if (paramsDiffer(committed, preview)) {
          paramSets.push(preview);
        }
      }
    });
    paramSets.forEach(sp => {
      const localMaxT = Math.min(tMax, sp.duration);
      for (let i = 0; i <= samples; i++) {
        const tt = (localMaxT * i) / samples;
        const k = evalKinematics(sp, tt);
        if (panelId === "distance") {
          minVal = Math.min(minVal, k.s, k.dx);
          maxVal = Math.max(maxVal, k.s, k.dx);
        } else if (panelId === "velocity") {
          minVal = Math.min(minVal, k.v);
          maxVal = Math.max(maxVal, k.v);
        } else {
          minVal = Math.min(minVal, k.a);
          maxVal = Math.max(maxVal, k.a);
        }
      }
    });

    if (Math.abs(maxVal - minVal) < 1e-4) {
      const center = maxVal;
      minVal = center - 2;
      maxVal = center + 2;
    } else {
      const span = maxVal - minVal;
      const pad = Math.max(0.4, span * 0.22);
      if (minVal >= 0) minVal = Math.max(0, minVal - pad * 0.35);
      else minVal -= pad;
      if (maxVal <= 0) maxVal = Math.min(0, maxVal + pad * 0.35);
      else maxVal += pad;
    }
    if (panelId === "distance" && minVal >= 0) {
      minVal = 0;
    }
    return { minVal, maxVal };
  }

  function drawPanelGrid(ctx, width, height, tMax, yRange, unitSuffix, themeColors) {
    const plotW = Math.max(40, width - PAD_LEFT - PAD_RIGHT);
    const plotH = Math.max(30, height - PAD_TOP - PAD_BOTTOM);

    const xForT = (t) => PAD_LEFT + (Math.max(0, Math.min(tMax, t)) / Math.max(1e-6, tMax)) * plotW;
    const ySpan = Math.max(1e-6, yRange.maxVal - yRange.minVal);
    const yForVal = (val) => PAD_TOP + ((yRange.maxVal - val) / ySpan) * plotH;

    const tStep = computeNiceStep(tMax, Math.max(2, Math.floor(plotW / 46)));
    const yStep = computeNiceStep(ySpan, Math.max(2, Math.floor(plotH / 38)));

    // Grid lines
    ctx.save();
    ctx.strokeStyle = themeColors.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let t = 0; t <= tMax + tStep * 0.01; t += tStep) {
      const px = xForT(Math.min(tMax, t));
      ctx.moveTo(px, PAD_TOP);
      ctx.lineTo(px, PAD_TOP + plotH);
    }
    const yStart = Math.ceil(yRange.minVal / yStep) * yStep;
    for (let v = yStart; v <= yRange.maxVal + yStep * 0.01; v += yStep) {
      const py = yForVal(v);
      if (py < PAD_TOP - 1 || py > PAD_TOP + plotH + 1) continue;
      ctx.moveTo(PAD_LEFT, py);
      ctx.lineTo(PAD_LEFT + plotW, py);
    }
    ctx.stroke();

    // Axes (left vertical t=0 axis and y=0 horizontal axis if in view)
    ctx.strokeStyle = themeColors.axes;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(PAD_LEFT, PAD_TOP);
    ctx.lineTo(PAD_LEFT, PAD_TOP + plotH);
    if (yRange.minVal <= 0 && yRange.maxVal >= 0) {
      const zeroY = yForVal(0);
      ctx.moveTo(PAD_LEFT, zeroY);
      ctx.lineTo(PAD_LEFT + plotW, zeroY);
    }
    ctx.stroke();

    // Subtle bottom baseline for time labels if y=0 is elsewhere
    if (yRange.minVal > 0 || yRange.maxVal < 0) {
      ctx.strokeStyle = themeColors.asymptote;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(PAD_LEFT, PAD_TOP + plotH);
      ctx.lineTo(PAD_LEFT + plotW, PAD_TOP + plotH);
      ctx.stroke();
    }

    // Tick labels
    ctx.fillStyle = themeColors.ticks;
    ctx.font = "11px monospace";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    let lastLabelPy = Infinity;
    for (let v = yStart; v <= yRange.maxVal + yStep * 0.01; v += yStep) {
      const py = yForVal(v);
      if (py < PAD_TOP + 6 || py > PAD_TOP + plotH - 4) continue;
      if (Math.abs(py - lastLabelPy) < 15) continue;
      ctx.fillText(formatTick(v), PAD_LEFT - 6, py);
      lastLabelPy = py;
    }

    // Unit tag placed cleanly in top-left axis margin above highest tick
    if (unitSuffix) {
      ctx.textAlign = "right";
      ctx.textBaseline = "top";
      ctx.fillStyle = themeColors.pillTextMuted || themeColors.ticks;
      ctx.fillText(unitSuffix, PAD_LEFT - 6, 2);
    }

    // Time ticks along bottom
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = themeColors.ticks;
    let lastTX = -Infinity;
    for (let t = 0; t <= tMax + tStep * 0.01; t += tStep) {
      const clampedT = Math.min(tMax, t);
      const px = xForT(clampedT);
      if (px - lastTX < 28) continue;
      ctx.fillText(`${formatTick(clampedT)}s`, px, PAD_TOP + plotH + 5);
      lastTX = px;
    }
    ctx.restore();

    return { plotW, plotH, xForT, yForVal };
  }

  function formatPolyTerm(coef, varPowStr, isFirst) {
    if (Math.abs(coef) < 1e-6) return "";
    const absC = Math.abs(coef);
    const numStr = window.formatLabNum ? window.formatLabNum(absC) : String(Number(absC.toPrecision(4)));
    const showNum = !varPowStr || Math.abs(absC - 1) > 1e-6;
    const body = `${showNum ? numStr : ""}${varPowStr}`;
    if (isFirst) return coef < 0 ? `-${body}` : body;
    return coef < 0 ? ` - ${body}` : ` + ${body}`;
  }

  function buildPolyLatex(lhs, terms) {
    let expr = "";
    terms.forEach(([coef, sym]) => {
      if (Math.abs(coef) < 1e-6) return;
      expr += formatPolyTerm(coef, sym, expr === "");
    });
    if (!expr) expr = "0";
    return `${lhs} = ${expr}`;
  }

  window.registerTopic({
    id: "rectilinear-motion",
    categoryKey: "kinematics",
    category: "Physics · Kinematics",
    title: "Rectilinear Motion (s, v, a)",
    get defaultColor() {
      return window.getLabThemeColors().presetPlots[0];
    },
    description: "Compare distance travelled s(t), velocity v(t), and acceleration a(t) across three synchronized graphs in 1D rectilinear motion.",
    animated: true,
    multiTab: true,
    simTabLabelKey: "physics.rectilinearTabLabel",
    disablePanZoom: true,
    hideAnnotationToggles: true,
    multiCanvases: [
      { id: "distance", titleKey: "physics.rectilinearPanelDistance" },
      { id: "velocity", titleKey: "physics.rectilinearPanelVelocity" },
      { id: "acceleration", titleKey: "physics.rectilinearPanelAcceleration" }
    ],
    sliders: [
      { id: "v0", label: "Initial Velocity (v₀)", min: -12, max: 15, step: 0.5, default: 2, unit: "m/s" },
      { id: "a0", label: "Initial Acceleration (a₀)", min: -6, max: 6, step: 0.5, default: 1.5, unit: "m/s²" },
      { id: "j", label: "Jerk (j = da/dt)", min: -2, max: 2, step: 0.2, default: 0, unit: "m/s³" },
      { id: "duration", label: "Time Window (T)", min: 4, max: 20, step: 1, default: 10, unit: "s", strictMin: 2 }
    ],
    init(p) {
      const sp = normalizeParams(p);
      return { t: 0, sp };
    },
    onParamChange(p, state) {
      const sp = normalizeParams(p);
      if (state) {
        state.t = 0;
        state.sp = sp;
      }
    },
    getFlightDuration(p) {
      return normalizeParams(p).duration;
    },
    setTime(p, state, targetTime) {
      const sp = normalizeParams(p);
      state.t = Math.max(0, Math.min(sp.duration, Number.isFinite(targetTime) ? targetTime : 0));
      state.sp = sp;
    },
    advanceToTime(p, state, targetTime) {
      const sp = normalizeParams(p);
      state.t = Math.max(0, Math.min(sp.duration, Number.isFinite(targetTime) ? targetTime : 0));
      state.sp = sp;
    },
    findTimeAtMultiCanvasPos(panelId, width, height, mx, my, allTabParams) {
      const tabs = Array.isArray(allTabParams) && allTabParams.length ? allTabParams : [{}];
      const tMax = Math.max(2, ...tabs.map(tp => normalizeParams(tp).duration));
      const plotW = Math.max(40, width - PAD_LEFT - PAD_RIGHT);
      const frac = Math.max(0, Math.min(1, (mx - PAD_LEFT) / plotW));
      return frac * tMax;
    },
    getGenericFormulaLatex() {
      return [
        String.raw`s(t) = \int_0^t |v(\tau)|\,d\tau`,
        String.raw`v(t) = v_0 + a_0 t + \tfrac{1}{2} j t^2`,
        String.raw`a(t) = a_0 + j t`
      ].join("\n");
    },
    getFormulaLatex(p) {
      const sp = normalizeParams(p);
      const xEq = buildPolyLatex(String.raw`\Delta x(t)`, [
        [sp.v0, "t"],
        [0.5 * sp.a0, "t^2"],
        [sp.j / 6, "t^3"]
      ]);
      const vEq = buildPolyLatex("v(t)", [
        [sp.v0, ""],
        [sp.a0, "t"],
        [0.5 * sp.j, "t^2"]
      ]);
      const aEq = buildPolyLatex("a(t)", [
        [sp.a0, ""],
        [sp.j, "t"]
      ]);
      return [xEq, vEq, aEq].join("\n");
    },
    getLiveDetailItems(p, state) {
      const sp = normalizeParams(p);
      const curT = state && Number.isFinite(state.t) ? Math.min(sp.duration, Math.max(0, state.t)) : 0;
      const k = evalKinematics(sp, curT);
      const roots = findVelocityZeroRoots(sp, sp.duration);
      const fix2 = (n) => (window.formatLabFixed ? window.formatLabFixed(n, 2) : Number(n).toFixed(2));

      const items = [
        { id: "timeDistance", plottable: false, html: window.t("physics.rectilinearDistSummary", { t: fix2(k.t), s: fix2(k.s) }) },
        { id: "displacementCurve", plottable: true, defaultVisible: true, html: window.t("physics.rectilinearDispSummary", { dx: fix2(k.dx) }) },
        { id: "velocityArea", plottable: true, defaultVisible: true, html: window.t("physics.rectilinearVelSummary", { v: fix2(k.v) }) },
        { id: "accelArea", plottable: true, defaultVisible: true, html: window.t("physics.rectilinearAccSummary", { a: fix2(k.a) }) },
        { id: "tangentSlope", plottable: true, defaultVisible: false, html: window.t("physics.rectilinearSlopeToggle") }
      ];
      if (roots.length > 0) {
        items.push({
          id: "reversal",
          plottable: false,
          html: window.t("physics.rectilinearReversalSummary", { t: roots.map(fix2).join(" s, ") })
        });
      }
      return items;
    },
    getLiveValuesHTML(p, state) {
      return this.getLiveDetailItems(p, state).map(item => item.html).join("<br>");
    },
    renderMultiCanvas(panelId, ctx, width, height, p, state, options) {
      const canvasEngine = window.LabCore.canvas;
      const themeColors = window.getLabThemeColors();
      const tabs = (options && Array.isArray(options.allTabs) && options.allTabs.length)
        ? options.allTabs
        : [{ params: p, previewParams: p, state, isActive: true, tabIndex: 0 }];

      const isDetailVis = (id, def) => {
        if (canvasEngine && typeof canvasEngine.isDetailVisible === "function") {
          return canvasEngine.isDetailVisible(id, def);
        }
        return def !== false;
      };

      const tMax = Math.max(
        2,
        ...tabs.flatMap(t => [
          normalizeParams(t.params).duration,
          normalizeParams(t.previewParams || t.params).duration
        ])
      );
      const yRange = computePanelRange(panelId, tabs, tMax);
      const unitLabel = panelId === "distance" ? "m" : panelId === "velocity" ? "m/s" : "m/s²";
      const { plotH, xForT, yForVal } = drawPanelGrid(ctx, width, height, tMax, yRange, unitLabel, themeColors);

      const activeTabEntry = tabs.find(t => t.isActive) || tabs[0];
      const activeSp = normalizeParams(activeTabEntry.params);
      const activePreviewSp = normalizeParams(activeTabEntry.previewParams || activeTabEntry.params);
      const activeHasPreviewDiff = paramsDiffer(activeSp, activePreviewSp);
      const activeRawT = activeTabEntry.state && Number.isFinite(activeTabEntry.state.t)
        ? Math.max(0, activeTabEntry.state.t)
        : 0;
      const activeCurT = Math.min(activeSp.duration, activeRawT);
      const activePreviewT = Math.min(activePreviewSp.duration, activeRawT);
      const activeEffectiveSp = activeHasPreviewDiff ? activePreviewSp : activeSp;
      const activeEffectiveT = activeHasPreviewDiff ? activePreviewT : activeCurT;

      // Turning point vertical reference lines (v = 0)
      const roots = findVelocityZeroRoots(activeEffectiveSp, activeEffectiveSp.duration);
      if (roots.length > 0 && isDetailVis("displacementCurve", true)) {
        ctx.save();
        ctx.strokeStyle = themeColors.asymptote;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 4]);
        roots.forEach(rt => {
          const rx = xForT(rt);
          ctx.beginPath();
          ctx.moveTo(rx, PAD_TOP);
          ctx.lineTo(rx, PAD_TOP + plotH);
          ctx.stroke();
        });
        ctx.restore();
      }

      // Draw ordered inactive tabs first, then active tab
      const orderedTabs = [...tabs.filter(t => !t.isActive), activeTabEntry];

      orderedTabs.forEach(tabEntry => {
        const sp = normalizeParams(tabEntry.params);
        const previewSp = normalizeParams(tabEntry.previewParams || tabEntry.params);
        const hasPreviewDiff = paramsDiffer(sp, previewSp);
        const plotColor = (tabEntry.previewParams && tabEntry.previewParams.plotColor) ||
          (tabEntry.params && tabEntry.params.plotColor) ||
          this.defaultColor;
        const isActive = tabEntry.isActive;
        const rawTabT = tabEntry.state && Number.isFinite(tabEntry.state.t)
          ? Math.max(0, tabEntry.state.t)
          : activeRawT;
        const tabT = Math.min(sp.duration, rawTabT);
        const previewT = Math.min(previewSp.duration, rawTabT);
        const samples = 140;

        const evalAtPanel = (targetSp, tt) => {
          if (panelId === "distance") return evalDistanceTravelled(targetSp, tt);
          if (panelId === "velocity") return evalVelocity(targetSp, tt);
          return evalAcceleration(targetSp, tt);
        };

        const drawSeriesCurves = (targetSp, curTime, opts) => {
          // Shaded area under velocity or acceleration up to curTime
          if (isActive && curTime > 1e-4) {
            if (
              (panelId === "velocity" && isDetailVis("velocityArea", true)) ||
              (panelId === "acceleration" && isDetailVis("accelArea", true))
            ) {
              const zeroY = yForVal(0);
              ctx.save();
              ctx.fillStyle = plotColor;
              ctx.globalAlpha = opts.areaAlpha;
              ctx.beginPath();
              ctx.moveTo(xForT(0), zeroY);
              const areaSteps = 80;
              for (let i = 0; i <= areaSteps; i++) {
                const tt = (curTime * i) / areaSteps;
                ctx.lineTo(xForT(tt), yForVal(evalAtPanel(targetSp, tt)));
              }
              ctx.lineTo(xForT(curTime), zeroY);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }
          }

          // Optional displacement Δx(t) dashed curve on Distance panel
          if (panelId === "distance" && isDetailVis("displacementCurve", true)) {
            ctx.save();
            ctx.strokeStyle = isActive ? themeColors.accentPoint : plotColor;
            ctx.globalAlpha = opts.dispAlpha;
            ctx.lineWidth = isActive ? 1.8 : 1.3;
            ctx.setLineDash(opts.dispDash);
            ctx.beginPath();
            for (let i = 0; i <= samples; i++) {
              const tt = (targetSp.duration * i) / samples;
              const px = xForT(tt);
              const py = yForVal(evalDisplacement(targetSp, tt));
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.stroke();
            ctx.restore();
          }

          // Predicted full curve over [0, targetSp.duration]
          ctx.save();
          ctx.strokeStyle = plotColor;
          ctx.globalAlpha = opts.fullAlpha;
          ctx.lineWidth = opts.fullWidth;
          ctx.setLineDash(opts.fullDash);
          ctx.beginPath();
          for (let i = 0; i <= samples; i++) {
            const tt = (targetSp.duration * i) / samples;
            const px = xForT(tt);
            const py = yForVal(evalAtPanel(targetSp, tt));
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
          ctx.restore();

          // Traced active curve up to curTime
          if (curTime > 1e-4) {
            ctx.save();
            ctx.strokeStyle = plotColor;
            ctx.globalAlpha = opts.traceAlpha;
            ctx.lineWidth = opts.traceWidth;
            if (opts.traceDash && opts.traceDash.length) {
              ctx.setLineDash(opts.traceDash);
            }
            ctx.beginPath();
            const traceSteps = Math.max(2, Math.round((curTime / Math.max(1e-6, targetSp.duration)) * samples));
            for (let i = 0; i <= traceSteps; i++) {
              const tt = (curTime * i) / traceSteps;
              const px = xForT(tt);
              const py = yForVal(evalAtPanel(targetSp, tt));
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.stroke();
            ctx.restore();
          }

          // Instantaneous tangent slope helper (on Displacement & Velocity)
          if (isActive && opts.drawSlope && isDetailVis("tangentSlope", false)) {
            const dtHalf = targetSp.duration * 0.08;
            if (panelId === "distance") {
              const yNow = evalDisplacement(targetSp, curTime);
              const slope = evalVelocity(targetSp, curTime);
              ctx.save();
              ctx.strokeStyle = themeColors.accent;
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(xForT(Math.max(0, curTime - dtHalf)), yForVal(yNow - slope * (curTime - Math.max(0, curTime - dtHalf))));
              ctx.lineTo(xForT(Math.min(targetSp.duration, curTime + dtHalf)), yForVal(yNow + slope * (Math.min(targetSp.duration, curTime + dtHalf) - curTime)));
              ctx.stroke();
              ctx.restore();
            } else if (panelId === "velocity") {
              const vNow = evalVelocity(targetSp, curTime);
              const slope = evalAcceleration(targetSp, curTime);
              ctx.save();
              ctx.strokeStyle = themeColors.accent;
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(xForT(Math.max(0, curTime - dtHalf)), yForVal(vNow - slope * (curTime - Math.max(0, curTime - dtHalf))));
              ctx.lineTo(xForT(Math.min(targetSp.duration, curTime + dtHalf)), yForVal(vNow + slope * (Math.min(targetSp.duration, curTime + dtHalf) - curTime)));
              ctx.stroke();
              ctx.restore();
            }
          }

          // Moving dot
          const curVal = evalAtPanel(targetSp, curTime);
          const dotX = xForT(curTime);
          const dotY = yForVal(curVal);
          ctx.save();
          ctx.globalAlpha = opts.dotAlpha;
          ctx.fillStyle = themeColors.pointHalo;
          ctx.beginPath();
          ctx.arc(dotX, dotY, isActive ? 7.5 : 5.5, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = plotColor;
          ctx.beginPath();
          ctx.arc(dotX, dotY, isActive ? 5.2 : 3.8, 0, Math.PI * 2);
          ctx.fill();

          if (panelId === "distance" && isActive && isDetailVis("displacementCurve", true)) {
            const dxVal = evalDisplacement(targetSp, curTime);
            if (Math.abs(dxVal - curVal) > 0.05) {
              const dxY = yForVal(dxVal);
              ctx.fillStyle = themeColors.accentPoint;
              ctx.beginPath();
              ctx.arc(dotX, dxY, 4.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        };

        drawSeriesCurves(sp, tabT, {
          areaAlpha: hasPreviewDiff ? 0.06 : 0.16,
          dispAlpha: hasPreviewDiff ? 0.22 : (isActive ? 0.72 : 0.3),
          dispDash: [5, 4],
          fullAlpha: hasPreviewDiff ? 0.18 : (isActive ? 0.34 : 0.22),
          fullWidth: isActive ? 1.8 : 1.4,
          fullDash: [6, 5],
          traceAlpha: hasPreviewDiff ? 0.32 : (isActive ? 0.95 : 0.55),
          traceWidth: isActive ? 2.6 : 1.8,
          traceDash: [],
          drawSlope: !hasPreviewDiff,
          dotAlpha: hasPreviewDiff ? 0.35 : 1
        });

        if (hasPreviewDiff) {
          drawSeriesCurves(previewSp, previewT, {
            areaAlpha: 0.14,
            dispAlpha: isActive ? 0.8 : 0.36,
            dispDash: [3, 3],
            fullAlpha: isActive ? 0.78 : 0.42,
            fullWidth: isActive ? 2.2 : 1.5,
            fullDash: [5, 4],
            traceAlpha: isActive ? 0.96 : 0.6,
            traceWidth: isActive ? 2.6 : 1.8,
            traceDash: [],
            drawSlope: true,
            dotAlpha: 1
          });
        }
      });

      // Synchronized vertical current-time line across all 3 canvases
      const curTimeX = xForT(activeEffectiveT);
      ctx.save();
      ctx.strokeStyle = themeColors.accent;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(curTimeX, PAD_TOP);
      ctx.lineTo(curTimeX, PAD_TOP + plotH);
      ctx.stroke();
      ctx.restore();

      // Synchronized hover scrub hairline across all 3 canvases
      if (options && Number.isFinite(options.hoverTime) && !options.isDraggingTime) {
        const hoverT = Math.min(activeEffectiveSp.duration, Math.max(0, options.hoverTime));
        const hx = xForT(hoverT);
        ctx.save();
        ctx.strokeStyle = themeColors.ticks;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(hx, PAD_TOP);
        ctx.lineTo(hx, PAD_TOP + plotH);
        ctx.stroke();
        ctx.restore();
      }

      const kActive = evalKinematics(activeEffectiveSp, activeEffectiveT);
      const fix2 = (n) => (window.formatLabFixed ? window.formatLabFixed(n, 2) : Number(n).toFixed(2));
      if (panelId === "distance") {
        return window.t("physics.rectilinearReadoutDistance", {
          t: fix2(kActive.t),
          s: fix2(kActive.s),
          dx: fix2(kActive.dx)
        });
      }
      if (panelId === "velocity") {
        return window.t("physics.rectilinearReadoutVelocity", {
          t: fix2(kActive.t),
          v: fix2(kActive.v)
        });
      }
      return window.t("physics.rectilinearReadoutAcceleration", {
        t: fix2(kActive.t),
        a: fix2(kActive.a)
      });
    },
    _mathHelpers: {
      normalizeParams,
      findVelocityZeroRoots,
      evalDisplacement,
      evalVelocity,
      evalAcceleration,
      evalDistanceTravelled,
      evalKinematics
    }
  });
})();
