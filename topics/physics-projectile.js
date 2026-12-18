(function () {
  function computeKinematics(p) {
    const unit = p && p.angleUnit === "rad" ? "rad" : "deg";
    const x0 = Number.isFinite(Number(p && p.x0)) ? Number(p.x0) : 0;
    const y0 = Number.isFinite(Number(p && p.y0)) ? Math.max(0, Number(p.y0)) : 0;
    const v0 = Number.isFinite(Number(p && p.v0)) ? Number(p.v0) : 25;
    const defaultAngle = unit === "rad" ? Math.PI / 4 : 45;
    const angle = Number.isFinite(Number(p && p.angle)) ? Number(p.angle) : defaultAngle;
    const g = Number.isFinite(Number(p && p.g)) ? Math.max(0.1, Number(p.g)) : 9.8;

    const rad = unit === "rad" ? angle : (angle * Math.PI) / 180;
    const deg = unit === "deg" ? angle : (angle * 180) / Math.PI;
    const vx = v0 * Math.cos(rad);
    const vy = v0 * Math.sin(rad);
    const tPeak = Math.max(0, vy / g);
    const xPeak = x0 + vx * tPeak;
    const maxH = vy > 0 ? y0 + (vy * vy) / (2 * g) : y0;
    const rawTFlight = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * y0))) / g;
    const tFlight = rawTFlight > 1e-9 ? rawTFlight : 0;
    const dxTotal = vx * tFlight;
    const xLand = x0 + dxTotal;

    return { x0, y0, v0, angle, unit, rad, deg, g, vx, vy, tPeak, xPeak, maxH, tFlight, dxTotal, xLand };
  }

  function evalAtTime(k, t) {
    const clampedT = Math.max(0, Math.min(k.tFlight, Number.isFinite(t) ? t : 0));
    const x = k.x0 + k.vx * clampedT;
    const y = clampedT >= k.tFlight
      ? 0
      : Math.max(0, k.y0 + k.vy * clampedT - 0.5 * k.g * clampedT * clampedT);
    const vx = k.vx;
    const vy = k.vy - k.g * clampedT;
    const v = Math.hypot(vx, vy);
    const ax = 0;
    const ay = -k.g;
    const a = k.g;
    return { t: clampedT, x, y, vx, vy, v, ax, ay, a };
  }

  function buildTrailUpToTime(k, t) {
    const clampedT = Math.max(0, Math.min(k.tFlight, Number.isFinite(t) ? t : 0));
    if (clampedT <= 1e-6) {
      return [{ x: k.x0, y: k.y0 }];
    }
    const steps = Math.max(2, Math.min(96, Math.ceil(clampedT * 40)));
    const trail = [];
    for (let i = 0; i <= steps; i++) {
      const pt = evalAtTime(k, (clampedT * i) / steps);
      trail.push({ x: pt.x, y: pt.y });
    }
    return trail;
  }

  function buildXYMarkerTokens(templateStr, xTok, yTok) {
    return String(templateStr || "")
      .split(/(__LAB_X__|__LAB_Y__)/g)
      .filter(Boolean)
      .map(part => (part === "__LAB_X__" ? xTok : part === "__LAB_Y__" ? yTok : part));
  }

  window.registerTopic({
    id: "projectile-motion",
    categoryKey: "kinematics",
    category: "Physics • Kinematics",
    title: "Projectile Motion in Gravity",
    get defaultColor() {
      return window.getLabThemeColors().presetPlots[6];
    },
    description: "Launch a projectile from (x₀; y₀) under uniform downward gravity and observe its parabolic trajectory, range, and peak height.",
    animated: true,
    multiTab: true,
    sliders: [
      { id: "x0", label: "Initial Position (x₀)", min: -30, max: 30, step: 1, default: 0, unit: "m" },
      { id: "y0", label: "Initial Height (y₀ ≥ 0)", min: 0, max: 30, step: 0.5, default: 0, unit: "m", strictMin: 0 },
      { id: "v0", label: "Initial Speed (v₀)", min: 5, max: 45, step: 1, default: 25, unit: "m/s" },
      {
        id: "angle",
        label: "Launch Angle (φ)",
        min: -180,
        max: 180,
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
          return utils && utils.getAngleReadoutRows ? utils.getAngleReadoutRows(p, "angle", "angleUnit") : [];
        },
        unitOptions: [
          { label: "Degrees (°)", shortLabel: "°", value: "deg", min: -180, max: 180, step: 1 },
          {
            label: "Radians (rad)",
            shortLabel: "rad",
            value: "rad",
            min: Number((-Math.PI).toFixed(4)),
            max: Number(Math.PI.toFixed(4)),
            step: 0.01
          }
        ]
      },
      { id: "g", label: "Gravity (g)", min: 1.6, max: 20, step: 0.1, default: 9.8, unit: "m/s²" }
    ],
    init(p) {
      const k = computeKinematics(p || {});
      return { t: 0, trail: [{ x: k.x0, y: k.y0 }] };
    },
    onParamChange(p, state) {
      if (p && p.y0 < 0) p.y0 = 0;
      const utils = window.LabCore && window.LabCore.utils;
      if (utils && typeof utils.syncAngleUnitForKey === "function") {
        utils.syncAngleUnitForKey(p, "angle", "angleUnit");
      }
      if (p && p._unitSwitchOnly) return;
      const k = computeKinematics(p || {});
      if (state) {
        state.t = 0;
        state.trail = [{ x: k.x0, y: k.y0 }];
      }
    },
    getFlightDuration(p) {
      return computeKinematics(p || {}).tFlight;
    },
    getPositionAtTime(p, state) {
      const k = computeKinematics(p || {});
      return evalAtTime(k, state ? state.t : 0);
    },
    setTime(p, state, targetTime) {
      const k = computeKinematics(p || {});
      const pt = evalAtTime(k, targetTime);
      state.t = pt.t;
      state.trail = buildTrailUpToTime(k, pt.t);
    },
    advanceToTime(p, state, targetTime) {
      const k = computeKinematics(p || {});
      if (k.tFlight <= 0) {
        state.t = 0;
        state.trail = [{ x: k.x0, y: k.y0 }];
        return;
      }
      const nextT = Math.max(0, Math.min(k.tFlight, targetTime));
      if (nextT < state.t) {
        state.t = nextT;
        state.trail = buildTrailUpToTime(k, nextT);
        return;
      }
      if (state.t >= k.tFlight && nextT >= k.tFlight) {
        return;
      }
      state.t = nextT;
      const pt = evalAtTime(k, nextT);
      if (!Array.isArray(state.trail) || state.trail.length === 0) {
        state.trail = [{ x: k.x0, y: k.y0 }];
      }
      const last = state.trail[state.trail.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) > 1e-4) {
        state.trail.push({ x: pt.x, y: pt.y });
      }
    },
    findClosestTimeAtScreenPos(p, width, height, view, mx, my, options) {
      const k = computeKinematics(p || {});
      const canvasEngine = window.LabCore.canvas;
      const { scale, cx, cy } = canvasEngine.getCoordinateMetrics(width, height, view);
      if (k.tFlight <= 0) {
        const px = cx + k.x0 * scale;
        const py = cy - k.y0 * scale;
        const dist = Math.hypot(px - mx, py - my);
        if (options && options.maxPixelDist && dist > options.maxPixelDist) return null;
        return { t: 0, x: k.x0, y: k.y0, px, py, dist };
      }

      let best = null;
      function testT(tVal) {
        const pt = evalAtTime(k, tVal);
        const px = cx + pt.x * scale;
        const py = cy - pt.y * scale;
        const dx = px - mx;
        const dy = py - my;
        const distSq = dx * dx + dy * dy;
        if (!best || distSq < best.distSq) {
          best = { t: pt.t, x: pt.x, y: pt.y, px, py, distSq };
        }
      }

      const samples = 120;
      for (let i = 0; i <= samples; i++) {
        testT((k.tFlight * i) / samples);
      }

      let radiusT = (k.tFlight / samples) * 1.5;
      for (let pass = 0; pass < 4; pass++) {
        const centerT = best.t;
        for (let j = -6; j <= 6; j++) {
          testT(centerT + (radiusT * j) / 6);
        }
        radiusT *= 0.25;
      }

      const dist = Math.sqrt(best.distSq);
      if (options && options.maxPixelDist && dist > options.maxPixelDist) {
        return null;
      }

      if (options && options.snapToGrid && typeof canvasEngine.getGridSteps === "function") {
        const { stepX, stepY } = canvasEngine.getGridSteps(scale, this);
        const searchR = Math.max(stepX, stepY) * 1.5;
        const candTimes = [];
        if (Math.abs(k.vx) > 1e-9) {
          const kxStart = Math.floor((best.x - searchR) / stepX);
          const kxEnd = Math.ceil((best.x + searchR) / stepX);
          for (let kx = kxStart; kx <= kxEnd; kx++) {
            const xg = kx * stepX;
            const tVal = (xg - k.x0) / k.vx;
            if (tVal >= -1e-6 && tVal <= k.tFlight + 1e-6) {
              candTimes.push(Math.max(0, Math.min(k.tFlight, tVal)));
            }
          }
        }
        if (Math.abs(k.g) > 1e-9) {
          const kyStart = Math.floor((best.y - searchR) / stepY);
          const kyEnd = Math.ceil((best.y + searchR) / stepY);
          for (let ky = kyStart; ky <= kyEnd; ky++) {
            const yg = ky * stepY;
            const disc = k.vy * k.vy - 2 * k.g * (yg - k.y0);
            if (disc >= 0) {
              const root = Math.sqrt(disc);
              [
                (k.vy - root) / k.g,
                (k.vy + root) / k.g
              ].forEach(tVal => {
                if (tVal >= -1e-6 && tVal <= k.tFlight + 1e-6) {
                  candTimes.push(Math.max(0, Math.min(k.tFlight, tVal)));
                }
              });
            }
          }
        }
        let bestGrid = null;
        candTimes.forEach(tVal => {
          const pt = evalAtTime(k, tVal);
          const px = cx + pt.x * scale;
          const py = cy - pt.y * scale;
          const d = Math.hypot(px - mx, py - my);
          const onX = Math.abs(pt.x / stepX - Math.round(pt.x / stepX)) < 1e-3;
          const onY = Math.abs(pt.y / stepY - Math.round(pt.y / stepY)) < 1e-3;
          const score = d - (onX && onY ? 8 : 0);
          if (!bestGrid || score < bestGrid.score) {
            bestGrid = { t: pt.t, x: pt.x, y: pt.y, px, py, dist: d, score };
          }
        });
        if (bestGrid) {
          return {
            t: bestGrid.t,
            x: bestGrid.x,
            y: bestGrid.y,
            px: bestGrid.px,
            py: bestGrid.py,
            dist: bestGrid.dist
          };
        }
      }

      return { t: best.t, x: best.x, y: best.y, px: best.px, py: best.py, dist };
    },
    validatePositionX(xVal, p) {
      const k = computeKinematics(p || {});
      if (!Number.isFinite(xVal)) return { valid: false };
      const minX = Math.min(k.x0, k.xLand);
      const maxX = Math.max(k.x0, k.xLand);
      if (xVal < minX - 1e-4 || xVal > maxX + 1e-4) {
        return { valid: false };
      }
      const clampedX = Math.max(minX, Math.min(maxX, xVal));
      const t = Math.abs(k.vx) > 1e-9
        ? Math.max(0, Math.min(k.tFlight, (clampedX - k.x0) / k.vx))
        : 0;
      const pt = evalAtTime(k, t);
      return { valid: true, t: pt.t, x: pt.x, y: pt.y };
    },
    validatePositionY(yVal, p, currentT) {
      const k = computeKinematics(p || {});
      if (!Number.isFinite(yVal)) return { valid: false };
      if (yVal < -1e-4 || yVal > k.maxH + 1e-4) {
        return { valid: false };
      }
      const clampedY = Math.max(0, Math.min(k.maxH, yVal));
      const disc = Math.max(0, k.vy * k.vy - 2 * k.g * (clampedY - k.y0));
      const rootOffset = Math.sqrt(disc);
      const rawRoots = [
        (k.vy - rootOffset) / k.g,
        (k.vy + rootOffset) / k.g
      ];
      const candidates = rawRoots
        .filter(rt => rt >= -1e-4 && rt <= k.tFlight + 1e-4)
        .map(rt => Math.max(0, Math.min(k.tFlight, rt)));

      if (candidates.length === 0) return { valid: false };
      const refT = Number.isFinite(currentT) ? currentT : 0;
      let chosenT = candidates[0];
      let bestDiff = Math.abs(chosenT - refT);
      for (let i = 1; i < candidates.length; i++) {
        const diff = Math.abs(candidates[i] - refT);
        if (diff < bestDiff - 1e-7) {
          bestDiff = diff;
          chosenT = candidates[i];
        }
      }
      const pt = evalAtTime(k, chosenT);
      return { valid: true, t: pt.t, x: pt.x, y: pt.y };
    },
    getTransformGizmo(p) {
      const fix = (n, d) => (window.formatLabFixed ? window.formatLabFixed(n, d === undefined ? 1 : d) : Number(n).toFixed(d === undefined ? 1 : d));
      const cv = (key, d, fallback) => (window.formatLabCanvasVal
        ? window.formatLabCanvasVal(p, key, d === undefined ? 1 : d)
        : fix(fallback, d));
      const k = computeKinematics(p || {});
      const utils = window.LabCore && window.LabCore.utils;
      const x0Tok = cv("x0", 1, k.x0);
      const y0Tok = cv("y0", 1, k.y0);
      const v0Tok = cv("v0", 1, k.v0);
      const angleReadout = utils && typeof utils.getAngleBadgeTokens === "function"
        ? utils.getAngleBadgeTokens(p, "angle", "φ", "angleUnit")
        : ["φ = ", fix(k.deg, 1), "°"];
      return {
        anchor: { x: k.x0, y: k.y0 },
        controls: [
          { id: "anchor", kind: "anchor", readout: ["(", x0Tok, "; ", y0Tok, ") m"] },
          { id: "shiftX", kind: "shiftX", readout: ["x₀ = ", x0Tok, " m"] },
          { id: "shiftY", kind: "shiftY", readout: ["y₀ = ", y0Tok, " m"] },
          {
            id: "stretchRay",
            kind: "stretchRay",
            originX: k.x0,
            originY: k.y0,
            angleRad: k.rad,
            distPx: 112,
            readout: ["v₀ = ", v0Tok, " m/s"]
          },
          {
            id: "rotate",
            kind: "rotate",
            pivotX: k.x0,
            pivotY: k.y0,
            angleRad: k.rad,
            radiusPx: 72,
            showAngleFromZero: true,
            readout: angleReadout
          }
        ]
      };
    },
    applyTransformGizmo(handleId, info, p) {
      if (handleId === "anchor") {
        p.x0 = info.snapShiftX((Number(info.startParams.x0) || 0) + info.dxWorld, 0.5);
        p.y0 = Math.max(0, info.snapShiftY((Number(info.startParams.y0) || 0) + info.dyWorld, 0.5));
        return { paramsChanged: true };
      }
      if (handleId === "shiftX") {
        p.x0 = info.snapShiftX((Number(info.startParams.x0) || 0) + info.dxWorld, 0.5);
        return { paramsChanged: true };
      }
      if (handleId === "shiftY") {
        p.y0 = Math.max(0, info.snapShiftY((Number(info.startParams.y0) || 0) + info.dyWorld, 0.5));
        return { paramsChanged: true };
      }
      if (handleId === "stretchRay") {
        const unit = (p && p.angleUnit === "rad") || info.startParams.angleUnit === "rad" ? "rad" : "deg";
        const startAngle = Number(info.startParams.angle);
        const rad = Number.isFinite(startAngle) ? (unit === "rad" ? startAngle : (startAngle * Math.PI) / 180) : Math.PI / 4;
        const ux = Math.cos(rad);
        const uy = Math.sin(rad);
        const deltaPx = info.dxPx * ux + info.dyPx * uy;
        const startV0 = Number(info.startParams.v0) || 25;
        const rawV0 = startV0 + deltaPx / 5;
        p.v0 = Math.max(5, Math.min(45, info.snapCoord(rawV0, 0.5)));
        return { paramsChanged: true };
      }
      if (handleId === "rotate") {
        const unit = (p && p.angleUnit === "rad") ? "rad" : "deg";
        const sx0 = Number(info.startParams.x0) || 0;
        const sy0 = Math.max(0, Number(info.startParams.y0) || 0);
        const nextRad = Number.isFinite(info.angleRad)
          ? info.angleRad
          : Math.atan2(info.worldY - sy0, info.worldX - sx0);
        p.angle = unit === "rad"
          ? Number((Math.round(nextRad * 100) / 100).toFixed(2))
          : Math.round(((nextRad * 180) / Math.PI) * 10) / 10;
        p._dragDecimalMode = true;
        return { paramsChanged: true };
      }
      return { paramsChanged: false };
    },
    resetTransformAnchor(p) {
      p.x0 = 0;
      p.y0 = 0;
      return { paramsChanged: true };
    },
    getDefaultView(width, height, pOrList) {
      const list = Array.isArray(pOrList) && pOrList.length > 0 ? pOrList : [pOrList || {}];
      let minX = 0;
      let maxX = 4;
      let maxH = 6;
      list.forEach(item => {
        const k = computeKinematics(item || {});
        if (k.x0 < minX) minX = k.x0;
        if (k.xLand > maxX) maxX = k.xLand;
        if (k.maxH > maxH) maxH = k.maxH;
      });
      const bounds = {
        minX: minX - 3,
        maxX: maxX + 5,
        minY: -2,
        maxY: maxH + 3
      };
      return window.LabCore.canvas.computeAutoFramedView(width, height, bounds, {
        padLeft: 62,
        padRight: 78,
        padTop: 74,
        padBottom: 56,
        minSpan: 12
      });
    },
    getGenericFormulaLatex() {
      return [
        String.raw`x(t) = x_0 + v_0\cos(\varphi)t`,
        String.raw`y(t) = y_0 + v_0\sin(\varphi)t - \frac{1}{2}gt^2`
      ].join("\n");
    },
    getFormulaLatex(p) {
      const k = computeKinematics(p || {});
      const lv = (key, fallback) => (window.formatLabLatexVal ? window.formatLabLatexVal(p, key) : String(fallback));
      const cleanNum = (n) => {
        const v = Number(Number(n).toPrecision(8));
        return Math.abs(v) < 1e-9 ? 0 : v;
      };
      const v0Latex = lv("v0", k.v0);
      const angFrac = window.getLabParamFraction && window.getLabParamFraction(p, "angle");
      const angCore = k.unit === "rad"
        ? (angFrac ? angFrac.latex : (window.LabCore && window.LabCore.utils && window.LabCore.utils.getRationalPiDescriptor
          ? (window.LabCore.utils.getRationalPiDescriptor(k.angle, 5e-5)
            ? (() => {
                const d = window.LabCore.utils.getRationalPiDescriptor(k.angle, 5e-5);
                if (d.isZero) return "0";
                const numTex = d.num === 1 ? "\\pi" : `${d.num}\\pi`;
                return `${d.sign}${d.isFraction ? `\\frac{${numTex}}{${d.den}}` : numTex}`;
              })()
            : `${cleanNum(k.angle)}`)
          : `${cleanNum(k.angle)}`))
        : `${lv("angle", cleanNum(k.angle))}^\\circ`;

      const cosVal = Math.cos(k.rad);
      const sinVal = Math.sin(k.rad);
      let vxTerm = "";
      if (Math.abs(k.vx) >= 1e-6) {
        if (Math.abs(cosVal - 1) < 1e-6) vxTerm = `${v0Latex}t`;
        else if (Math.abs(cosVal + 1) < 1e-6) vxTerm = `-${v0Latex}t`;
        else vxTerm = `${v0Latex}\\cos(${angCore})t`;
      }

      let xExpr;
      if (Math.abs(k.x0) < 1e-9) {
        xExpr = vxTerm || "0";
      } else if (!vxTerm) {
        xExpr = lv("x0", k.x0);
      } else if (vxTerm.startsWith("-")) {
        xExpr = `${lv("x0", k.x0)} - ${vxTerm.slice(1)}`;
      } else {
        xExpr = `${lv("x0", k.x0)} + ${vxTerm}`;
      }

      let vyTerm = "";
      if (Math.abs(k.vy) >= 1e-6) {
        if (Math.abs(sinVal - 1) < 1e-6) vyTerm = `${v0Latex}t`;
        else if (Math.abs(sinVal + 1) < 1e-6) vyTerm = `-${v0Latex}t`;
        else vyTerm = `${v0Latex}\\sin(${angCore})t`;
      }

      const halfG = cleanNum(0.5 * k.g);
      const gTerm = Math.abs(halfG - 1) < 1e-9 ? "t^2" : `${halfG}t^2`;
      const parts = [];
      if (Math.abs(k.y0) >= 1e-9) parts.push(lv("y0", k.y0));
      if (vyTerm) {
        if (parts.length === 0) parts.push(vyTerm);
        else if (vyTerm.startsWith("-")) parts.push(`- ${vyTerm.slice(1)}`);
        else parts.push(`+ ${vyTerm}`);
      }
      if (parts.length === 0) parts.push(`-${gTerm}`);
      else parts.push(`- ${gTerm}`);
      const yExpr = parts.join(" ");

      return [
        String.raw`x(t) = ${xExpr}`,
        String.raw`y(t) = ${yExpr}`
      ].join("\n");
    },
    getLiveDetailItems(p, state) {
      const k = computeKinematics(p || {});
      const pt = evalAtTime(k, state ? state.t : 0);
      const fix2 = (n) => {
        const clean = Math.abs(n) < 0.005 ? 0 : n;
        return window.formatLabFixed ? window.formatLabFixed(clean, 2) : Number(clean).toFixed(2);
      };
      return [
        { id: "startPos", plottable: true, defaultVisible: true, html: window.t("physics.startSummary", { x: window.formatLabFixed(k.x0, 1), y: window.formatLabFixed(k.y0, 1) }) },
        { id: "maxHeight", plottable: true, defaultVisible: true, html: window.t("physics.maxHeight", { val: fix2(k.maxH) }) },
        { id: "totalRange", plottable: true, defaultVisible: true, html: window.t("physics.totalRange", { val: fix2(k.dxTotal) }) },
        { id: "flightTime", plottable: true, defaultVisible: true, html: window.t("physics.flightTime", { val: fix2(k.tFlight) }) },
        { id: "velocityVec", plottable: true, defaultVisible: true, html: window.t("physics.projectileVelocitySummary", { v: fix2(pt.v), vx: fix2(pt.vx), vy: fix2(pt.vy) }) },
        { id: "accelVec", plottable: true, defaultVisible: true, html: window.t("physics.projectileAccelSummary", { a: fix2(pt.a), g: fix2(k.g) }) }
      ];
    },
    getLiveValuesHTML(p, state) {
      return this.getLiveDetailItems(p, state).map(item => item.html).join("<br>");
    },
    getLiveCanvasLegendItems(p, state, options) {
      const canvasEngine = window.LabCore && window.LabCore.canvas;
      const k = computeKinematics(p || {});
      const pt = evalAtTime(k, state ? state.t : 0);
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
        { id: "pos", color: plotColor, symbol: "P", isVector: false, text: `(${fix2(pt.x)} m; ${fix2(pt.y)} m)` }
      ];
      if (isVecVis("velocityVec", true)) {
        items.push({
          id: "vel",
          color: themeColors.accentPoint,
          symbol: "v",
          isVector: true,
          text: `= ${fix2(pt.v)} m/s (${fix2(pt.vx)}; ${fix2(pt.vy)})`
        });
      }
      if (isVecVis("accelVec", true)) {
        items.push({
          id: "acc",
          color: themeColors.accent,
          symbol: "a",
          isVector: true,
          text: `= ${fix2(pt.a)} m/s² (${fix2(pt.ax)}; ${fix2(pt.ay)})`
        });
      }
      return items;
    },
    step(dt, p, state) {
      const k = computeKinematics(p || {});
      if (k.tFlight <= 0) {
        state.t = 0;
        state.trail = [{ x: k.x0, y: k.y0 }];
        return;
      }

      state.t += dt;
      if (state.t > k.tFlight) {
        state.t = 0;
        state.trail = [{ x: k.x0, y: k.y0 }];
      }

      const pt = evalAtTime(k, state.t);
      const last = state.trail[state.trail.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) > 1e-4) {
        state.trail.push({ x: pt.x, y: pt.y });
        if (state.trail.length > 900) {
          const thinned = state.trail.filter((_, idx) => idx % 2 === 0);
          const tail = state.trail[state.trail.length - 1];
          if (thinned[thinned.length - 1] !== tail) thinned.push(tail);
          state.trail = thinned;
        }
      }
    },
    renderBackground(ctx, width, height, view) {
      window.renderCoordinateGrid(ctx, width, height, view);
    },
    render(ctx, width, height, p, state, options) {
      const canvasEngine = window.LabCore.canvas;
      const view = (options && options.view) || { zoom: 1, offsetX: 0, offsetY: 0 };
      const { scale, cx, cy } = canvasEngine.getCoordinateMetrics(width, height, view);
      const previewParams = (options && options.previewParams) || p;
      const themeColors = window.getLabThemeColors();
      const plotColor = previewParams.plotColor || p.plotColor || this.defaultColor;
      const isActive = !options || options.isActive !== false;
      const drawGround = !options || options.drawGround !== false;
      const showMarkers = options && options.showMarkers !== undefined ? options.showMarkers : isActive;
      const emphasized = Boolean(options && (options.isHovered || options.isDragging));

      // Highlight ground axis at y = 0
      if (drawGround && cy >= -4 && cy <= height + 4) {
        ctx.save();
        ctx.strokeStyle = themeColors.ground;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(0, cy);
        ctx.lineTo(width, cy);
        ctx.stroke();
        ctx.restore();
      }

      function drawPredictedArc(simP, dash, alpha) {
        const sk = computeKinematics(simP);
        if (!Number.isFinite(sk.tFlight) || sk.tFlight <= 0) return;

        ctx.save();
        ctx.strokeStyle = plotColor;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = isActive ? 2 : 1.5;
        ctx.setLineDash(dash);
        ctx.beginPath();
        const samples = 80;
        for (let i = 0; i <= samples; i++) {
          const t = (sk.tFlight * i) / samples;
          const pt = evalAtTime(sk, t);
          const px = cx + pt.x * scale;
          const py = cy - pt.y * scale;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Current trajectory dashed line is always visible
      drawPredictedArc(p, [7, 6], isActive ? 0.38 : 0.24);

      const k = computeKinematics(p);

      // Add lighter dashed preview line while sliders differ from committed state (active tab)
      if (isActive) {
        const pk = computeKinematics(previewParams);
        const hasPreviewDiff =
          Math.abs(pk.x0 - k.x0) > 1e-6 ||
          Math.abs(pk.y0 - k.y0) > 1e-6 ||
          Math.abs(pk.v0 - k.v0) > 1e-6 ||
          Math.abs(pk.angle - k.angle) > 1e-6 ||
          Math.abs(pk.g - k.g) > 1e-6;
        if (hasPreviewDiff) {
          drawPredictedArc(previewParams, [3, 5], 0.28);
        }
      }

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

      // Key Trajectory Markers on Committed Path (active tab only)
      if (showMarkers) {
        if (isDetailVis("startPos", true)) {
          const x0Tok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "x0", 1) : window.formatLabFixed(k.x0, 1);
          const y0Tok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "y0", 1) : window.formatLabFixed(k.y0, 1);
          const startTpl = window.t("physics.startMarker", {
            x: "__LAB_X__",
            y: "__LAB_Y__"
          });
          canvasEngine.renderKeyMarker(ctx, width, height, {
            x: k.x0,
            y: k.y0,
            color: themeColors.accentPoint,
            view,
            label: buildXYMarkerTokens(startTpl, x0Tok, y0Tok),
            align: "right",
            valign: "below"
          });
        }

        if (isDetailVis("maxHeight", true)) {
          canvasEngine.renderKeyMarker(ctx, width, height, {
            x: k.xPeak,
            y: k.maxH,
            color: themeColors.accentPoint,
            view,
            guideTo: { x: k.xPeak, y: 0 },
            label: window.t("physics.maxHeightMarker", {
              val: window.formatLabFixed(k.maxH, 2)
            }),
            align: "center",
            valign: "above"
          });
        }

        if (isDetailVis("totalRange", true)) {
          canvasEngine.renderKeyMarker(ctx, width, height, {
            x: k.xLand,
            y: 0,
            color: themeColors.accentPoint,
            view,
            guideTo: Math.abs(k.y0) < 1e-6 ? { x: k.x0, y: 0 } : null,
            label: k.y0 > 1e-6
              ? window.t("physics.deltaXMarker", { val: window.formatLabFixed(k.dxTotal, 2) })
              : window.t("physics.rangeMarker", { val: window.formatLabFixed(k.dxTotal, 2) }),
            align: "left",
            valign: "below"
          });
        }

        if (isDetailVis("flightTime", true) && k.tFlight > 0 && typeof canvasEngine.drawTokenBadge === "function") {
          const descPt = evalAtTime(k, k.tFlight * 0.78);
          const dPx = cx + descPt.x * scale;
          const dPy = cy - descPt.y * scale;
          canvasEngine.drawTokenBadge(
            ctx,
            width,
            height,
            dPx,
            dPy,
            [window.t("physics.flightTimeMarker", { val: window.formatLabFixed ? window.formatLabFixed(k.tFlight, 2) : k.tFlight.toFixed(2) })],
            themeColors.accentPoint,
            { align: "right", valign: "above", anchorRadius: 6 }
          );
        }
      }

      // Solid Motion Trail
      if (state.trail && state.trail.length > 1) {
        ctx.save();
        ctx.strokeStyle = plotColor;
        ctx.globalAlpha = isActive ? 0.82 : 0.45;
        ctx.lineWidth = isActive ? 2.5 : 1.9;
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

      // Instantaneous Velocity & Acceleration Vectors + Projectile Ball
      const ptNow = evalAtTime(k, state ? state.t : 0);
      const bx = cx + ptNow.x * scale;
      const by = cy - ptNow.y * scale;
      const ballRadius = !isActive ? 6 : emphasized ? 8.8 : 7.5;

      const showAccelVec = isVectorVis("accelVec", true) && k.g > 1e-6;
      const showVelVec = isVectorVis("velocityVec", true) && ptNow.v > 1e-4;

      const vecScaleOpts = { view, baseScale: 16, refZoom: 0.3 };

      let aTipX = bx;
      let aTipY = by;
      if (showAccelVec) {
        const aLenPx = canvasEngine.computePhysicsVectorLengthPx(k.g, vecScaleOpts);
        aTipX = bx;
        aTipY = by + aLenPx;
        canvasEngine.drawVectorArrow(ctx, bx, by, aTipX, aTipY, themeColors.accent, 9);
      }

      let vTipX = bx;
      let vTipY = by;
      if (showVelVec) {
        const vLenPx = canvasEngine.computePhysicsVectorLengthPx(ptNow.v, vecScaleOpts);
        const vxUnit = ptNow.vx / ptNow.v;
        const vyUnit = ptNow.vy / ptNow.v;
        vTipX = bx + vxUnit * vLenPx;
        vTipY = by - vyUnit * vLenPx;
        canvasEngine.drawVectorArrow(ctx, bx, by, vTipX, vTipY, themeColors.accentPoint, 9);
      }

      ctx.save();
      ctx.globalAlpha = isActive || emphasized ? 1 : 0.86;
      ctx.fillStyle = themeColors.pointHalo;
      ctx.beginPath();
      ctx.arc(bx, by, ballRadius + 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = plotColor;
      ctx.beginPath();
      ctx.arc(bx, by, ballRadius, 0, Math.PI * 2);
      ctx.fill();

      if (isActive && emphasized) {
        ctx.strokeStyle = themeColors.pointStroke;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.restore();

      if (typeof canvasEngine.registerAnchorCircle === "function") {
        canvasEngine.registerAnchorCircle(bx, by, ballRadius + 3);
      }

      // Always-visible color-matched trajectory name sign (anchored stably on curve before moving badges)
      if (options && options.graphName && typeof canvasEngine.renderGraphNameSign === "function") {
        const tabIdx = Number.isFinite(options.tabIndex) ? options.tabIndex : 0;
        const fracs = [0.62, 0.36, 0.76, 0.24, 0.5];
        const candFracs = [fracs[Math.abs(tabIdx) % fracs.length], 0.5, 0.35, 0.75, 0.2, 0.85];
        let signPx = bx;
        let signPy = by;
        if (k.tFlight > 0) {
          let chosen = null;
          for (let i = 0; i < candFracs.length; i++) {
            const ptS = evalAtTime(k, k.tFlight * candFracs[i]);
            const sx = cx + ptS.x * scale;
            const sy = cy - ptS.y * scale;
            if (sx >= 28 && sx <= width - 28 && sy >= 34 && sy <= height - 28) {
              chosen = { sx, sy };
              break;
            }
          }
          if (chosen) {
            signPx = chosen.sx;
            signPy = chosen.sy;
          }
        }
        canvasEngine.renderGraphNameSign(ctx, width, height, {
          px: signPx,
          py: signPy,
          text: options.graphName.canvasText,
          color: plotColor,
          isActive,
          align: signPx > width * 0.72 ? "left" : "center",
          valign: signPy < 68 ? "below" : "above",
          anchorRadius: 6,
          drawLeader: true
        });
      }

      // Always-visible color-matched trajectory name sign (anchored stably on curve before moving badges)

      const tabIdx = options && options.tabIndex;
      if (showVelVec && typeof canvasEngine.renderSimulationVectorBadge === "function") {
        canvasEngine.renderSimulationVectorBadge(ctx, width, height, {
          x1: bx,
          y1: by,
          x2: vTipX,
          y2: vTipY,
          color: themeColors.accentPoint,
          symbol: "v",
          vx: ptNow.vx,
          vy: ptNow.vy,
          mag: ptNow.v,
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
          vx: ptNow.ax,
          vy: ptNow.ay,
          mag: ptNow.a,
          unit: "m/s²",
          tabIndex: tabIdx
        });
      }

      return window.t("physics.projectileOverlay", {
        t: window.formatLabFixed ? window.formatLabFixed(ptNow.t, 2) : ptNow.t.toFixed(2),
        x: window.formatLabFixed(ptNow.x, 1),
        y: window.formatLabFixed(ptNow.y, 1)
      });
    },
    _mathHelpers: {
      computeKinematics,
      evalAtTime
    }
  });
})();