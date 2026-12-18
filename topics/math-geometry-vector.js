(function () {
  function fmtClean(n) {
    const clean = Number(Number(n).toPrecision(8));
    return clean === 0 ? 0 : clean;
  }

  function cleanCoord(val) {
    if (!Number.isFinite(val)) return 0;
    return Object.is(val, -0) || Math.abs(val) < 1e-12 ? 0 : val;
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
    return cleanCoord(Number(snapped.toFixed(4)));
  }

  function snapAxisToGrid(val, step) {
    const clean = Number((Math.round(val / step) * step).toFixed(6));
    return cleanCoord(clean);
  }

  function getAngleUnit(p) {
    return p && p.angleUnit === "rad" ? "rad" : "deg";
  }

  function angleToRad(val, unit) {
    const num = Number.isFinite(Number(val)) ? Number(val) : 0;
    return unit === "rad" ? num : (num * Math.PI) / 180;
  }

  function radToAngle(rad, unit) {
    return unit === "rad" ? rad : (rad * 180) / Math.PI;
  }

  function roundAngleForUnit(val, unit) {
    const clean = Math.abs(val) < 1e-9 ? 0 : val;
    return unit === "rad" ? Number(clean.toFixed(4)) : Number(clean.toFixed(2));
  }

  function syncFromCartesian(p) {
    const utils = window.LabCore && window.LabCore.utils;
    const unit = getAngleUnit(p);
    const turn = unit === "rad" ? 2 * Math.PI : 360;
    const rawVx = Number.isFinite(Number(p.vx)) ? Number(p.vx) : 0;
    const rawVy = Number.isFinite(Number(p.vy)) ? Number(p.vy) : 0;
    const vx = Math.abs(rawVx) < 1e-9 ? 0 : rawVx;
    const vy = Math.abs(rawVy) < 1e-9 ? 0 : rawVy;
    const mag = Math.hypot(vx, vy);
    p.vx = vx;
    p.vy = vy;
    p.mag = Number(mag.toFixed(3));
    if (mag > 1e-6) {
      const baseAngle = radToAngle(Math.atan2(vy, vx), unit);
      const refAngle = Number.isFinite(Number(p._lastAngle))
        ? Number(p._lastAngle)
        : (Number.isFinite(Number(p.angle)) ? Number(p.angle) : baseAngle);
      const cont = utils && typeof utils.closestCoterminalAngle === "function"
        ? utils.closestCoterminalAngle(baseAngle, refAngle, turn)
        : baseAngle;
      p.angle = roundAngleForUnit(cont, unit);
    }
    p._lastVx = p.vx;
    p._lastVy = p.vy;
    p._lastMag = p.mag;
    p._lastAngle = p.angle;
  }

  function syncFromPolar(p) {
    const unit = getAngleUnit(p);
    const mag = Math.max(0, Number.isFinite(Number(p.mag)) ? Number(p.mag) : 0);
    const angle = Number.isFinite(Number(p.angle)) ? Number(p.angle) : 0;
    const rad = angleToRad(angle, unit);
    p.mag = Number(mag.toFixed(3));
    p.angle = roundAngleForUnit(angle, unit);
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
    const utils = window.LabCore && window.LabCore.utils;
    if (utils && typeof utils.syncAngleUnitForKey === "function") {
      if (utils.syncAngleUnitForKey(p, "angle", "angleUnit")) {
        p._lastAngle = p.angle;
      }
    }
    p.x0 = cleanCoord(Number.isFinite(Number(p.x0)) ? Number(p.x0) : 0);
    p.y0 = cleanCoord(Number.isFinite(Number(p.y0)) ? Number(p.y0) : 0);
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
    const unit = getAngleUnit(p);
    const x0 = cleanCoord(Number.isFinite(Number(p && p.x0)) ? Number(p.x0) : 0);
    const y0 = cleanCoord(Number.isFinite(Number(p && p.y0)) ? Number(p.y0) : 0);
    const vx = Number.isFinite(Number(p && p.vx)) ? Number(p.vx) : 4;
    const vy = Number.isFinite(Number(p && p.vy)) ? Number(p.vy) : 3;
    const endX = cleanCoord(x0 + vx);
    const endY = cleanCoord(y0 + vy);
    const mag = Math.hypot(vx, vy);
    const hasAngle = p && p.angle !== undefined && Number.isFinite(Number(p.angle));
    const storedRad = hasAngle ? angleToRad(Number(p.angle), unit) : 0;
    let rad;
    if (mag > 1e-9) {
      const atanRad = Math.atan2(vy, vx);
      const utils = window.LabCore && window.LabCore.utils;
      rad = hasAngle && utils && typeof utils.closestCoterminalAngle === "function"
        ? utils.closestCoterminalAngle(atanRad, storedRad, 2 * Math.PI)
        : atanRad;
    } else {
      rad = storedRad;
    }
    const deg = (rad * 180) / Math.PI;
    return { x0, y0, vx, vy, endX, endY, mag, rad, deg, unit };
  }

  function getOtherVectors(p, options) {
    const list = options && Array.isArray(options.allTabParams) ? options.allTabParams : [];
    const activeIdx = options && typeof options.activeTabIndex === "number" ? options.activeTabIndex : -1;
    const others = [];
    for (let i = 0; i < list.length; i++) {
      const other = list[i];
      if (!other || other === p || i === activeIdx) continue;
      others.push({
        index: i,
        params: other,
        metrics: getVectorMetrics(other)
      });
    }
    return others;
  }

  function findStartSnapTarget(worldX, worldY, p, scale, options, maxPx) {
    const others = getOtherVectors(p, options);
    const limit = Number.isFinite(maxPx) ? maxPx : 16;
    let best = null;
    let bestDistPx = Infinity;
    for (const item of others) {
      const tx = item.metrics.endX;
      const ty = item.metrics.endY;
      const distPx = Math.hypot((worldX - tx) * scale, (worldY - ty) * scale);
      if (distPx <= limit && distPx < bestDistPx) {
        bestDistPx = distPx;
        best = { x: cleanCoord(tx), y: cleanCoord(ty) };
      }
    }
    return best;
  }

  function findTipSnapTarget(worldX, worldY, p, scale, options, maxPx) {
    const cur = getVectorMetrics(p);
    const others = getOtherVectors(p, options);
    const limit = Number.isFinite(maxPx) ? maxPx : 12;
    let best = null;
    let bestDistPx = Infinity;
    for (const item of others) {
      const tx = item.metrics.x0;
      const ty = item.metrics.y0;
      // Avoid collapsing to zero vector when both vectors start at the same point
      if (Math.hypot(tx - cur.x0, ty - cur.y0) <= 1e-4) continue;
      const distPx = Math.hypot((worldX - tx) * scale, (worldY - ty) * scale);
      if (distPx <= limit && distPx < bestDistPx) {
        bestDistPx = distPx;
        best = { x: cleanCoord(tx), y: cleanCoord(ty) };
      }
    }
    return best;
  }

  function findVectorChains(allTabParams) {
    if (!Array.isArray(allTabParams) || allTabParams.length < 2) return [];
    const nodes = allTabParams
      .map((params, idx) => ({
        idx,
        params,
        m: getVectorMetrics(params)
      }))
      .filter(n => n.m.mag > 1e-5);
    if (nodes.length < 2) return [];

    const posMatch = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by) <= 1e-3;
    const nexts = new Map();
    const inCount = new Map();
    nodes.forEach(n => {
      nexts.set(n.idx, []);
      inCount.set(n.idx, 0);
    });
    for (const a of nodes) {
      for (const b of nodes) {
        if (a.idx === b.idx) continue;
        if (posMatch(a.m.endX, a.m.endY, b.m.x0, b.m.y0)) {
          nexts.get(a.idx).push(b);
          inCount.set(b.idx, (inCount.get(b.idx) || 0) + 1);
        }
      }
    }

    const used = new Set();
    const chains = [];

    function walkFrom(startNode) {
      const chain = [startNode];
      used.add(startNode.idx);
      let cur = startNode;
      let isClosedLoop = false;
      while (true) {
        const candidates = nexts.get(cur.idx) || [];
        let chosen = null;
        for (const cand of candidates) {
          if (!used.has(cand.idx)) {
            chosen = cand;
            break;
          }
        }
        if (!chosen) {
          if (chain.length >= 2 && candidates.some(c => c.idx === chain[0].idx)) {
            isClosedLoop = true;
          }
          break;
        }
        chain.push(chosen);
        used.add(chosen.idx);
        cur = chosen;
      }
      if (chain.length >= 2) {
        const first = chain[0].m;
        const last = chain[chain.length - 1].m;
        const sumVx = cleanCoord(last.endX - first.x0);
        const sumVy = cleanCoord(last.endY - first.y0);
        const sumMag = Math.hypot(sumVx, sumVy);
        const sumRad = sumMag > 1e-9 ? Math.atan2(sumVy, sumVx) : 0;
        const sumDeg = (sumRad * 180) / Math.PI;
        chains.push({
          links: chain,
          startX: first.x0,
          startY: first.y0,
          endX: last.endX,
          endY: last.endY,
          sumVx,
          sumVy,
          sumMag,
          sumRad,
          sumDeg,
          isClosedLoop: isClosedLoop || sumMag <= 1e-5
        });
      }
    }

    // Start from chain heads (in-degree === 0) first
    for (const n of nodes) {
      if (!used.has(n.idx) && (inCount.get(n.idx) || 0) === 0 && (nexts.get(n.idx) || []).length > 0) {
        walkFrom(n);
      }
    }
    // Handle closed loops (every node in cycle has in-degree >= 1)
    for (const n of nodes) {
      if (!used.has(n.idx) && (nexts.get(n.idx) || []).length > 0) {
        walkFrom(n);
      }
    }
    return chains;
  }

  function drawVectorBadge(ctx, width, height, px, py, tokens, color, opts) {
    const canvasEngine = window.LabCore && window.LabCore.canvas;
    if (!canvasEngine) return;
    if (typeof canvasEngine.drawTokenBadge === "function") {
      canvasEngine.drawTokenBadge(ctx, width, height, px, py, tokens, color, {
        fixedRelative: true,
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
      return window.getLabThemeColors().presetPlots[8];
    },
    hideCanvasLegend: true,
    genericFormula: [
      String.raw`\vec{v} = \begin{pmatrix} v_x \\ v_y \end{pmatrix}`,
      String.raw`|\vec{v}| = \sqrt{v_x^2 + v_y^2}, \quad \varphi = \operatorname{atan2}(v_y, v_x)`
    ].join("\n"),
    description: "Drag the vector's start or tip, snap vectors head-to-tail, or adjust components (vₓ; vᵧ), magnitude |v|, angle φ, and initial point (x₀; y₀).",
    animated: false,
    sliders: [
      { id: "vx", label: "vₓ - x component", min: -12, max: 12, step: 0.1, default: 4, unit: "" },
      { id: "vy", label: "vᵧ - y component", min: -12, max: 12, step: 0.1, default: 3, unit: "" },
      { id: "mag", label: "|v| - magnitude", min: 0, max: 17, step: 0.1, default: 5, strictMin: 0, unit: "" },
      {
        id: "angle",
        label: "φ - angle",
        min: -360,
        max: 360,
        step: 1,
        default: 36.87,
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
          { label: "Degrees (°)", shortLabel: "°", value: "deg", min: -360, max: 360, step: 1 },
          {
            label: "Radians (rad)",
            shortLabel: "rad",
            value: "rad",
            min: Number((-2 * Math.PI).toFixed(4)),
            max: Number((2 * Math.PI).toFixed(4)),
            step: 0.01
          }
        ]
      },
      { id: "x0", label: "x₀ - start x", min: -12, max: 12, step: 0.1, default: 0, unit: "" },
      { id: "y0", label: "y₀ - start y", min: -12, max: 12, step: 0.1, default: 0, unit: "" }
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
        minX = Math.min(minX, 0, v.x0, v.endX);
        maxX = Math.max(maxX, 0, v.x0, v.endX);
        minY = Math.min(minY, 0, v.y0, v.endY);
        maxY = Math.max(maxY, 0, v.y0, v.endY);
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
    getGenericFormulaLatex(_p, context) {
      const vName = context && context.graphName && context.graphName.latexVector
        ? context.graphName.latexVector
        : String.raw`\underline{a}`;
      return [
        String.raw`${vName} = \begin{pmatrix} v_x \\ v_y \end{pmatrix}`,
        String.raw`|${vName}| = \sqrt{v_x^2 + v_y^2}, \quad \varphi = \operatorname{atan2}(v_y, v_x)`
      ].join("\n");
    },
    getFormulaLatex(p, context) {
      const v = getVectorMetrics(p);
      const vName = context && context.graphName && context.graphName.latexVector
        ? context.graphName.latexVector
        : String.raw`\underline{a}`;
      const vxLatex = window.formatLabLatexVal ? window.formatLabLatexVal(p, "vx") : String(fmtClean(v.vx));
      const vyLatex = window.formatLabLatexVal ? window.formatLabLatexVal(p, "vy") : String(fmtClean(v.vy));
      const magStr = window.getLabParamFraction && window.getLabParamFraction(p, "mag") && window.formatLabLatexVal
        ? window.formatLabLatexVal(p, "mag")
        : fixNum(v.mag, 2);
      const hasOriginOffset = Math.abs(v.x0) > 1e-9 || Math.abs(v.y0) > 1e-9;
      if (!hasOriginOffset) {
        return String.raw`${vName} = (${vxLatex};\; ${vyLatex}), \quad |${vName}| = ${magStr}`;
      }
      const x0Latex = window.formatLabLatexVal ? window.formatLabLatexVal(p, "x0") : String(fmtClean(v.x0));
      const y0Latex = window.formatLabLatexVal ? window.formatLabLatexVal(p, "y0") : String(fmtClean(v.y0));
      return String.raw`${vName} = (${vxLatex};\; ${vyLatex}), \quad |${vName}| = ${magStr}, \quad P_0 = (${x0Latex};\; ${y0Latex})`;
    },
    getLiveDetailItems(p, _simState, context) {
      const v = getVectorMetrics(p);
      const vHtml = context && context.graphName && context.graphName.htmlName
        ? context.graphName.htmlName
        : '<span class="vector-name">a</span>';
      const vxLive = window.formatLabLiveVal ? window.formatLabLiveVal(p, "vx", 2) : fixNum(v.vx);
      const vyLive = window.formatLabLiveVal ? window.formatLabLiveVal(p, "vy", 2) : fixNum(v.vy);
      const x0Live = window.formatLabLiveVal ? window.formatLabLiveVal(p, "x0", 2) : fixNum(v.x0);
      const y0Live = window.formatLabLiveVal ? window.formatLabLiveVal(p, "y0", 2) : fixNum(v.y0);
      const endXLive = Math.abs(v.x0) < 1e-9
        ? vxLive
        : Math.abs(v.vx) < 1e-9
        ? x0Live
        : fixNum(v.endX);
      const endYLive = Math.abs(v.y0) < 1e-9
        ? vyLive
        : Math.abs(v.vy) < 1e-9
        ? y0Live
        : fixNum(v.endY);
      const magLive = window.getLabParamFraction && window.getLabParamFraction(p, "mag") && window.formatLabLiveVal
        ? window.formatLabLiveVal(p, "mag", 2)
        : fixNum(v.mag);
      const degLive = v.unit === "deg" && window.getLabParamFraction && window.getLabParamFraction(p, "angle") && window.formatLabLiveVal
        ? window.formatLabLiveVal(p, "angle", 1)
        : fixNum(v.deg, 1);

      const tc = window.getLabThemeColors ? window.getLabThemeColors() : {};
      const plotColor = (p && p.plotColor) || this.defaultColor || tc.defaultPlot;
      const unitColor = window.pickLabDetailColors
        ? window.pickLabDetailColors(plotColor, 1)[0]
        : (tc.detailPrimary || tc.accentPoint || plotColor);
      const hasUnit = v.mag > 1e-6;
      const unitLine = hasUnit
        ? `<span class="live-detail-swatch" style="background:${unitColor}"></span>` +
          window.t("math.vectorUnit", {
            ux: fixNum(v.vx / v.mag, 3),
            uy: fixNum(v.vy / v.mag, 3)
          })
        : window.t("math.vectorZeroUnit");

      const items = [
        { id: "components", plottable: true, defaultVisible: true, html: window.t("math.vectorComponents", { name: vHtml, vx: vxLive, vy: vyLive }) },
        { id: "startPoint", plottable: true, defaultVisible: true, html: window.t("math.vectorStart", { x: x0Live, y: y0Live }) },
        { id: "endPoint", plottable: true, defaultVisible: true, html: window.t("math.vectorEnd", { x: endXLive, y: endYLive }) },
        { id: "magnitude", plottable: true, defaultVisible: true, html: window.t("math.vectorMagnitude", { name: vHtml, mag: magLive }) },
        { id: "angle", plottable: true, defaultVisible: true, html: window.t("math.vectorAngle", { deg: degLive, rad: fixNum(v.rad, 3) }) },
        { id: "unitVector", plottable: hasUnit, defaultVisible: false, html: unitLine }
      ];
      if (context && Array.isArray(context.allTabParams) && context.allTabParams.length > 1) {
        const chains = findVectorChains(context.allTabParams);
        const activeIdx = typeof context.activeTabIndex === "number" ? context.activeTabIndex : -1;
        const activeChain = chains.find(c => c.links.some(l => l.idx === activeIdx)) || chains[0];
        if (activeChain) {
          items.push({
            id: "chainSum",
            plottable: true,
            defaultVisible: true,
            html: window.t("math.vectorChainSum", {
              vx: fixNum(activeChain.sumVx),
              vy: fixNum(activeChain.sumVy),
              mag: fixNum(activeChain.sumMag),
              deg: fixNum(activeChain.sumDeg, 1)
            })
          });
        }
      }
      return items;
    },
    getLiveValuesHTML(p, simState, context) {
      return this.getLiveDetailItems(p, simState, context).map(item => item.html).join("<br>");
    },
    getInteractiveHandles(p) {
      const v = getVectorMetrics(p);
      return [
        { id: "tip", x: v.endX, y: v.endY, hitRadius: 17, editableLabel: true },
        { id: "tail", x: v.x0, y: v.y0, hitRadius: 16 }
      ];
    },
    dragInteractiveHandle(handleId, worldX, worldY, p, view, options) {
      const zoom = view && Number.isFinite(view.zoom) ? view.zoom : 1;
      const scale = 32 * zoom;
      const v = getVectorMetrics(p);

      if (handleId === "tail") {
        const snappedEnd = findStartSnapTarget(worldX, worldY, p, scale, options, 16);
        if (snappedEnd) {
          p.x0 = snappedEnd.x;
          p.y0 = snappedEnd.y;
        } else if (options && options.snapToGrid && window.LabCore && window.LabCore.canvas && typeof window.LabCore.canvas.getGridSteps === "function") {
          const { stepX, stepY } = window.LabCore.canvas.getGridSteps(scale, this);
          p.x0 = snapAxisToGrid(worldX, stepX);
          p.y0 = snapAxisToGrid(worldY, stepY);
        } else {
          p.x0 = snapCoord(worldX, zoom);
          p.y0 = snapCoord(worldY, zoom);
        }
        return { paramsChanged: true };
      }

      if (handleId !== "tip") return { paramsChanged: false };

      let nextEndX;
      let nextEndY;
      const snappedStart = findTipSnapTarget(worldX, worldY, p, scale, options, 12);
      if (snappedStart) {
        nextEndX = snappedStart.x;
        nextEndY = snappedStart.y;
      } else if (options && options.snapToGrid && window.LabCore && window.LabCore.canvas && typeof window.LabCore.canvas.getGridSteps === "function") {
        const { stepX, stepY } = window.LabCore.canvas.getGridSteps(scale, this);
        nextEndX = snapAxisToGrid(worldX, stepX);
        nextEndY = snapAxisToGrid(worldY, stepY);
      } else {
        nextEndX = snapCoord(worldX, zoom);
        nextEndY = snapCoord(worldY, zoom);
      }

      p.vx = cleanCoord(Number((nextEndX - v.x0).toFixed(6)));
      p.vy = cleanCoord(Number((nextEndY - v.y0).toFixed(6)));
      if (Math.hypot(p.vx, p.vy) > 1e-6) {
        const utils = window.LabCore && window.LabCore.utils;
        const unit = getAngleUnit(p);
        const pointerRad = Math.atan2(p.vy, p.vx);
        if (utils && typeof utils.computeContinuousAngleFromPointer === "function") {
          p.angle = utils.computeContinuousAngleFromPointer(p.angle, unit, pointerRad, unit === "rad" ? 2 : 1);
          p._lastAngle = p.angle;
          p._dragDecimalMode = true;
        }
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
      const v = getVectorMetrics(p);
      p.vx = cleanCoord(xVal);
      syncFromCartesian(p);
      return {
        valid: true,
        x: p.vx,
        y: p.vy,
        canvasX: cleanCoord(v.x0 + p.vx),
        canvasY: cleanCoord(v.y0 + p.vy),
        paramsChanged: true
      };
    },
    validateHandleY(yVal, p) {
      if (!Number.isFinite(yVal)) return { valid: false };
      const v = getVectorMetrics(p);
      p.vy = cleanCoord(yVal);
      syncFromCartesian(p);
      return {
        valid: true,
        x: p.vx,
        y: p.vy,
        canvasX: cleanCoord(v.x0 + p.vx),
        canvasY: cleanCoord(v.y0 + p.vy),
        paramsChanged: true
      };
    },
    getTransformGizmo(p, view) {
      const v = getVectorMetrics(p);
      const zoom = view && Number.isFinite(view.zoom) ? view.zoom : 1;
      const scale = 32 * zoom;
      const lenPx = v.mag * scale;
      const nearEast = Math.abs(Math.sin(v.rad)) < 0.35 && Math.cos(v.rad) > 0;
      const stretchDistPx = nearEast ? Math.max(lenPx + 36, 78) : Math.max(lenPx + 36, 68);
      const rotRadiusPx = Math.max(Math.min(lenPx * 0.68, 92), 46);
      const x0Tok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "x0", 2) : fixNum(v.x0);
      const y0Tok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "y0", 2) : fixNum(v.y0);
      const magTok = window.getLabParamFraction && window.getLabParamFraction(p, "mag") && window.formatLabCanvasVal
        ? window.formatLabCanvasVal(p, "mag", 2)
        : fixNum(v.mag);
      const utils = window.LabCore && window.LabCore.utils;
      const angleReadout = utils && typeof utils.getAngleBadgeTokens === "function"
        ? utils.getAngleBadgeTokens(p, "angle", "φ", "angleUnit")
        : ["φ = ", fixNum(v.deg, 1), "°"];
      return {
        anchor: { x: v.x0, y: v.y0 },
        controls: [
          { id: "anchor", kind: "anchor", readout: ["P₀(", x0Tok, "; ", y0Tok, ")"] },
          { id: "shiftX", kind: "shiftX", readout: ["x₀ = ", x0Tok] },
          { id: "shiftY", kind: "shiftY", readout: ["y₀ = ", y0Tok] },
          {
            id: "stretchRay",
            kind: "stretchRay",
            originX: v.x0,
            originY: v.y0,
            angleRad: v.rad,
            distPx: stretchDistPx,
            readout: ["|v| = ", magTok]
          },
          {
            id: "rotate",
            kind: "rotate",
            pivotX: v.x0,
            pivotY: v.y0,
            angleRad: v.rad,
            radiusPx: rotRadiusPx,
            showAngleFromZero: true,
            readout: angleReadout
          }
        ]
      };
    },
    applyTransformGizmo(handleId, info, p) {
      const startX0 = Number(info.startParams.x0) || 0;
      const startY0 = Number(info.startParams.y0) || 0;
      const scale = Number.isFinite(info.scale) ? info.scale : 32;

      if (handleId === "anchor") {
        const rawX0 = startX0 + info.dxWorld;
        const rawY0 = startY0 + info.dyWorld;
        const snappedEnd = findStartSnapTarget(rawX0, rawY0, p, scale, info, 16);
        if (snappedEnd) {
          p.x0 = snappedEnd.x;
          p.y0 = snappedEnd.y;
        } else {
          p.x0 = info.snapShiftX(rawX0, 0.05);
          p.y0 = info.snapShiftY(rawY0, 0.05);
        }
        return { paramsChanged: true };
      }
      if (handleId === "shiftX") {
        const rawX0 = startX0 + info.dxWorld;
        const curY0 = cleanCoord(Number(p.y0) || 0);
        const others = getOtherVectors(p, info);
        let snappedX = null;
        let bestDist = Infinity;
        for (const item of others) {
          if (Math.abs(curY0 - item.metrics.endY) <= 1e-4) {
            const distPx = Math.abs((rawX0 - item.metrics.endX) * scale);
            if (distPx <= 14 && distPx < bestDist) {
              bestDist = distPx;
              snappedX = cleanCoord(item.metrics.endX);
            }
          }
        }
        p.x0 = snappedX !== null ? snappedX : info.snapShiftX(rawX0, 0.05);
        return { paramsChanged: true };
      }
      if (handleId === "shiftY") {
        const rawY0 = startY0 + info.dyWorld;
        const curX0 = cleanCoord(Number(p.x0) || 0);
        const others = getOtherVectors(p, info);
        let snappedY = null;
        let bestDist = Infinity;
        for (const item of others) {
          if (Math.abs(curX0 - item.metrics.endX) <= 1e-4) {
            const distPx = Math.abs((rawY0 - item.metrics.endY) * scale);
            if (distPx <= 14 && distPx < bestDist) {
              bestDist = distPx;
              snappedY = cleanCoord(item.metrics.endY);
            }
          }
        }
        p.y0 = snappedY !== null ? snappedY : info.snapShiftY(rawY0, 0.05);
        return { paramsChanged: true };
      }
      if (handleId === "stretchRay") {
        const startVx = Number(info.startParams.vx) || 0;
        const startVy = Number(info.startParams.vy) || 0;
        const startMag = Math.hypot(startVx, startVy);
        const unit = getAngleUnit(p);
        const startAngleRad = startMag > 1e-9
          ? angleToRad(Number(info.startParams.angle) || 0, unit)
          : angleToRad(Number(info.startParams.angle) || 0, unit);
        const dirRad = startMag > 1e-9 ? Math.atan2(startVy, startVx) : startAngleRad;
        const ux = Math.cos(dirRad);
        const uy = Math.sin(dirRad);
        const deltaMag = info.dxWorld * ux + info.dyWorld * uy;
        p.mag = Math.max(0, info.snapCoord(startMag + deltaMag, 0.05));
        p.angle = roundAngleForUnit(
          Number.isFinite(Number(info.startParams.angle)) ? Number(info.startParams.angle) : radToAngle(dirRad, unit),
          unit
        );
        syncFromPolar(p);
        return { paramsChanged: true };
      }
      if (handleId === "rotate") {
        const unit = getAngleUnit(p);
        const nextRad = Number.isFinite(info.angleRad)
          ? info.angleRad
          : Math.atan2(info.worldY - startY0, info.worldX - startX0);
        const startVx = Number(info.startParams.vx) || 0;
        const startVy = Number(info.startParams.vy) || 0;
        const startMag = Math.hypot(startVx, startVy);
        p.mag = Number((startMag > 1e-9 ? startMag : (Number(info.startParams.mag) || 0)).toFixed(3));
        p.angle = unit === "rad"
          ? Number((Math.round(nextRad * 100) / 100).toFixed(2))
          : Math.round(((nextRad * 180) / Math.PI) * 10) / 10;
        p._dragDecimalMode = true;
        syncFromPolar(p);
        return { paramsChanged: true };
      }
      return { paramsChanged: false };
    },
    resetTransformAnchor(p) {
      if (Math.abs(Number(p.x0) || 0) < 1e-9 && Math.abs(Number(p.y0) || 0) < 1e-9) {
        return { paramsChanged: false };
      }
      p.x0 = 0;
      p.y0 = 0;
      return { paramsChanged: true };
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
      const isDragging = Boolean(options && options.isDragging);
      const hoveredHandleId = options && options.hoveredHandleId;
      const draggingHandleId = options && options.draggingHandleId;
      const tipEmphasized = Boolean(hoveredHandleId === "tip" || draggingHandleId === "tip");
      const tailEmphasized = Boolean(hoveredHandleId === "tail" || draggingHandleId === "tail");
      const tc = window.getLabThemeColors();
      const plotColor = (p && p.plotColor) || this.defaultColor;

      const v = getVectorMetrics(p);
      const startPx = cx + v.x0 * scale;
      const startPy = cy - v.y0 * scale;
      const tipPx = cx + v.endX * scale;
      const tipPy = cy - v.endY * scale;
      const lenPx = Math.hypot(tipPx - startPx, tipPy - startPy);

      const canvasEngine = window.LabCore && window.LabCore.canvas;
      const vis = canvasEngine && typeof canvasEngine.getAnnotationVisibility === "function"
        ? canvasEngine.getAnnotationVisibility()
        : { showPoint: true, showLabels: true };
      const isDetailVis = (id, def) => {
        if (!isActive) return false;
        if (canvasEngine && typeof canvasEngine.isDetailVisible === "function") {
          return canvasEngine.isDetailVisible(id, def);
        }
        return vis.showLabels && def !== false;
      };

      const showComponents = isDetailVis("components", true);
      const showStart = isDetailVis("startPoint", true);
      const showEnd = isDetailVis("endPoint", true);
      const showMag = isDetailVis("magnitude", true);
      const showAngle = isDetailVis("angle", true);
      const showUnit = isDetailVis("unitVector", false);
      const showChainSum = isDetailVis("chainSum", true);

      const hasOriginOffset = Math.abs(v.x0) > 1e-6 || Math.abs(v.y0) > 1e-6;
      if (isActive) {
        // Subtle local coordinate axes at starting point P0 = (x0, y0)
        if (hasOriginOffset && showComponents) {
          const minAxisX = Math.min(startPx - 28, tipPx - 14);
          const maxAxisX = Math.max(startPx + 36, tipPx + 18);
          const minAxisY = Math.min(startPy - 36, tipPy - 18);
          const maxAxisY = Math.max(startPy + 28, tipPy + 14);
          ctx.save();
          ctx.strokeStyle = tc.axes;
          ctx.globalAlpha = 0.42;
          ctx.lineWidth = 1.25;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(minAxisX, startPy);
          ctx.lineTo(maxAxisX, startPy);
          ctx.moveTo(startPx, minAxisY);
          ctx.lineTo(startPx, maxAxisY);
          ctx.stroke();
          ctx.restore();
        }

        // Orthogonal projection legs (x0, y0) -> (x0 + vx, y0) -> (x0 + vx, y0 + vy)
        if (showComponents && Math.abs(v.vx) > 1e-4 && Math.abs(v.vy) > 1e-4) {
          ctx.save();
          ctx.strokeStyle = plotColor;
          ctx.globalAlpha = 0.45;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(startPx, startPy);
          ctx.lineTo(tipPx, startPy);
          ctx.lineTo(tipPx, tipPy);
          ctx.stroke();
          ctx.setLineDash([]);

          // Right-angle corner marker at (x0 + vx, y0)
          const legX = Math.abs(tipPx - startPx);
          const legY = Math.abs(tipPy - startPy);
          if (legX >= 20 && legY >= 20) {
            const sq = 8;
            const sx = tipPx >= startPx ? -sq : sq;
            const sy = tipPy <= startPy ? -sq : sq;
            ctx.globalAlpha = 0.55;
            ctx.beginPath();
            ctx.moveTo(tipPx + sx, startPy);
            ctx.lineTo(tipPx + sx, startPy + sy);
            ctx.lineTo(tipPx, startPy + sy);
            ctx.stroke();
          }
          ctx.restore();

          if (legX >= 42) {
            const vxTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "vx", 2) : fixNum(v.vx);
            drawVectorBadge(
              ctx,
              width,
              height,
              (startPx + tipPx) / 2,
              startPy,
              ["vₓ = ", vxTok],
              plotColor,
              { align: "center", valign: v.vy >= 0 ? "below" : "above", anchorRadius: 5 }
            );
          }
          if (legY >= 42) {
            const vyTok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "vy", 2) : fixNum(v.vy);
            drawVectorBadge(
              ctx,
              width,
              height,
              tipPx,
              (startPy + tipPy) / 2,
              ["vᵧ = ", vyTok],
              plotColor,
              { align: v.vx >= 0 ? "right" : "left", valign: "middle", anchorRadius: 5 }
            );
          }
        }

        // Continuous direction angle arc around initial position (x0, y0)
        if (showAngle && v.mag > 1e-4 && lenPx >= 26) {
          const arcR = Math.min(34, Math.max(18, lenPx * 0.35));
          const utils = window.LabCore && window.LabCore.utils;
          const labelTokens = utils && typeof utils.getAngleBadgeTokens === "function"
            ? utils.getAngleBadgeTokens(p, "angle", "φ", "angleUnit")
            : ["φ = ", fixNum(v.deg, 1), "°"];
          if (canvasEngine && typeof canvasEngine.renderContinuousAngleArc === "function") {
            canvasEngine.renderContinuousAngleArc(ctx, width, height, {
              pivotPx: startPx,
              pivotPy: startPy,
              rad: v.rad,
              arcRadius: arcR,
              drawRefRay: Math.abs(v.x0) > 1e-6 || Math.abs(v.y0) > 1e-6,
              refLength: arcR + 12,
              color: plotColor,
              labelTokens
            });
          }
        }
      }

      // Vector Arrow Shaft & Head
      ctx.save();
      ctx.globalAlpha = isActive || tipEmphasized || tailEmphasized ? 1 : 0.78;
      ctx.strokeStyle = plotColor;
      ctx.fillStyle = plotColor;
      ctx.lineWidth = isActive ? (tipEmphasized ? 3.5 : 3) : 2.2;
      ctx.lineCap = "round";

      if (lenPx > 4) {
        const ux = (tipPx - startPx) / lenPx;
        const uy = (tipPy - startPy) / lenPx;
        const headLen = Math.min(lenPx * 0.45, isActive ? 13 : 10);
        const headWidth = headLen * 0.48;
        const basePx = tipPx - ux * (headLen * 0.85);
        const basePy = tipPy - uy * (headLen * 0.85);

        ctx.beginPath();
        ctx.moveTo(startPx, startPy);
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

      // Initial position (tail) anchor marker
      ctx.fillStyle = tc.pointStroke;
      ctx.strokeStyle = plotColor;
      ctx.lineWidth = isActive ? 2 : 1.7;
      ctx.beginPath();
      ctx.arc(startPx, startPy, isActive ? 4.2 : 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Hover/drag feedback halo around tail
      if (tailEmphasized) {
        ctx.strokeStyle = tc.pointStroke;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(startPx, startPy, 10, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Hover/drag feedback halo around tip
      if (tipEmphasized) {
        ctx.strokeStyle = tc.pointStroke;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(tipPx, tipPy, 10, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Snap junction ring when start meets another vector's end (or tip meets another's start)
      if (isActive && options && Array.isArray(options.allTabParams) && options.allTabParams.length > 1) {
        const others = getOtherVectors(p, options);
        let snappedTail = false;
        let snappedTip = false;
        for (const item of others) {
          if (Math.hypot(v.x0 - item.metrics.endX, v.y0 - item.metrics.endY) <= 1e-4) {
            snappedTail = true;
          }
          if (
            Math.hypot(v.x0 - item.metrics.x0, v.y0 - item.metrics.y0) > 1e-4 &&
            Math.hypot(v.endX - item.metrics.x0, v.endY - item.metrics.y0) <= 1e-4
          ) {
            snappedTip = true;
          }
        }
        const drawSnapRing = (px, py) => {
          ctx.save();
          ctx.strokeStyle = tc.pointStroke;
          ctx.lineWidth = isDragging ? 4 : 3;
          ctx.globalAlpha = isDragging ? 0.9 : 0.7;
          ctx.beginPath();
          ctx.arc(px, py, isDragging ? 11 : 9, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = plotColor;
          ctx.lineWidth = isDragging ? 2.2 : 1.7;
          ctx.globalAlpha = isDragging ? 0.98 : 0.85;
          ctx.beginPath();
          ctx.arc(px, py, isDragging ? 11 : 9, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        };
        if (snappedTail) drawSnapRing(startPx, startPy);
        if (snappedTip) drawSnapRing(tipPx, tipPy);
      }

      // Unit vector arrow û (when checked)
      if (showUnit && v.mag > 1e-6) {
        const unitColor = window.pickLabDetailColors
          ? window.pickLabDetailColors(plotColor, 1)[0]
          : (tc.detailPrimary || tc.accentPoint || plotColor);
        const ux = v.vx / v.mag;
        const uy = v.vy / v.mag;
        const uTipPx = cx + (v.x0 + ux) * scale;
        const uTipPy = cy - (v.y0 + uy) * scale;
        const uLenPx = Math.hypot(uTipPx - startPx, uTipPy - startPy);
        if (uLenPx > 3) {
          const dux = (uTipPx - startPx) / uLenPx;
          const duy = (uTipPy - startPy) / uLenPx;
          const headLen = Math.min(uLenPx * 0.45, 10);
          const headW = headLen * 0.5;
          const pX = -duy;
          const pY = dux;
          ctx.save();
          ctx.strokeStyle = unitColor;
          ctx.fillStyle = unitColor;
          ctx.lineWidth = 3.2;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(startPx, startPy);
          ctx.lineTo(uTipPx - dux * (headLen * 0.8), uTipPy - duy * (headLen * 0.8));
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(uTipPx, uTipPy);
          ctx.lineTo(uTipPx - dux * headLen + pX * headW, uTipPy - duy * headLen + pY * headW);
          ctx.lineTo(uTipPx - dux * headLen - pX * headW, uTipPy - duy * headLen - pY * headW);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          drawVectorBadge(
            ctx,
            width,
            height,
            uTipPx,
            uTipPy,
            ["û = (", fixNum(ux, 2), "; ", fixNum(uy, 2), ")"],
            unitColor,
            { align: ux >= 0 ? "right" : "left", valign: uy >= 0 ? "below" : "above", anchorRadius: 6 }
          );
        }
      }

      // Resultant sum vector(s) whenever a head-to-tail vector chain exists
      if (showChainSum && options && Array.isArray(options.allTabParams) && options.allTabParams.length > 1) {
        const chains = findVectorChains(options.allTabParams);
        const sumColor = tc.pillText;
        for (const chain of chains) {
          const cStartPx = cx + chain.startX * scale;
          const cStartPy = cy - chain.startY * scale;
          const cEndPx = cx + chain.endX * scale;
          const cEndPy = cy - chain.endY * scale;
          const cLenPx = Math.hypot(cEndPx - cStartPx, cEndPy - cStartPy);

          if (cLenPx > 4) {
            const ux = (cEndPx - cStartPx) / cLenPx;
            const uy = (cEndPy - cStartPy) / cLenPx;
            const headLen = Math.min(cLenPx * 0.42, 14);
            const headWidth = headLen * 0.5;
            const basePx = cEndPx - ux * (headLen * 0.85);
            const basePy = cEndPy - uy * (headLen * 0.85);
            const perpX = -uy;
            const perpY = ux;

            ctx.save();
            ctx.lineCap = "round";

            // Cutout halo so resultant reads cleanly over gridlines and component vectors
            ctx.strokeStyle = tc.pointHalo;
            ctx.globalAlpha = 0.82;
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.moveTo(cStartPx, cStartPy);
            ctx.lineTo(basePx, basePy);
            ctx.stroke();

            // Distinctive dashed resultant shaft + solid arrowhead
            ctx.strokeStyle = sumColor;
            ctx.fillStyle = sumColor;
            ctx.globalAlpha = 0.94;
            ctx.lineWidth = 2.8;
            ctx.setLineDash([9, 5]);
            ctx.beginPath();
            ctx.moveTo(cStartPx, cStartPy);
            ctx.lineTo(basePx, basePy);
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.beginPath();
            ctx.moveTo(cEndPx, cEndPy);
            ctx.lineTo(cEndPx - ux * headLen + perpX * headWidth, cEndPy - uy * headLen + perpY * headWidth);
            ctx.lineTo(cEndPx - ux * headLen - perpX * headWidth, cEndPy - uy * headLen - perpY * headWidth);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }

          if (chain.isClosedLoop) {
            drawVectorBadge(
              ctx,
              width,
              height,
              cStartPx,
              cStartPy,
              ["Σ = (0; 0)"],
              sumColor,
              { align: "center", valign: "below", anchorRadius: 10 }
            );
          } else {
            const sumTokens = cLenPx >= 85
              ? ["Σ = (", fixNum(chain.sumVx), "; ", fixNum(chain.sumVy), ") | |Σ| = ", fixNum(chain.sumMag)]
              : ["Σ = (", fixNum(chain.sumVx), "; ", fixNum(chain.sumVy), ")"];
            drawVectorBadge(
              ctx,
              width,
              height,
              (cStartPx + cEndPx) / 2,
              (cStartPy + cEndPy) / 2,
              sumTokens,
              sumColor,
              { align: "center", valign: chain.sumVy >= 0 ? "below" : "above", anchorRadius: 8 }
            );
          }
        }
      }

      const vCanvas = (options && options.graphName && options.graphName.canvasText) || "a";

      // Magnitude midpoint badge, shifted origin P0 badge & active tip local coordinates pill
      if (isActive) {
        if (showStart) {
          const x0Tok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "x0", 2) : fixNum(v.x0);
          const y0Tok = window.formatLabCanvasVal ? window.formatLabCanvasVal(p, "y0", 2) : fixNum(v.y0);
          drawVectorBadge(
            ctx,
            width,
            height,
            startPx,
            startPy,
            ["P₀(", x0Tok, "; ", y0Tok, ")"],
            plotColor,
            { align: "left", valign: v.vy >= 0 ? "below" : "above", anchorRadius: 8 }
          );
        }

        if (showMag && lenPx >= 64) {
          const magTok = window.getLabParamFraction && window.getLabParamFraction(p, "mag") && window.formatLabCanvasVal
            ? window.formatLabCanvasVal(p, "mag", 2)
            : fixNum(v.mag);
          drawVectorBadge(
            ctx,
            width,
            height,
            (startPx + tipPx) / 2,
            (startPy + tipPy) / 2,
            ["|", { text: vCanvas, underline: true }, "| = ", magTok],
            plotColor,
            { align: "left", valign: "above", anchorRadius: 5 }
          );
        }

        if (showEnd) {
          const vxFrac = window.getLabParamFraction ? window.getLabParamFraction(p, "vx") : null;
          const vyFrac = window.getLabParamFraction ? window.getLabParamFraction(p, "vy") : null;
          if (canvasEngine && typeof canvasEngine.renderMovingObjectLabel === "function") {
            canvasEngine.renderMovingObjectLabel(ctx, width, height, {
              x: v.endX,
              y: v.endY,
              displayX: v.vx,
              displayY: v.vy,
              prefixTokens: hasOriginOffset ? [{ text: vCanvas, underline: true }, " = "] : null,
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
      }

      // Always-visible color-matched underlined vector sign near shaft/tip
      if (options && options.graphName && canvasEngine && typeof canvasEngine.renderGraphNameSign === "function") {
        const signPx = lenPx > 8 ? (startPx + tipPx) / 2 : tipPx;
        const signPy = lenPx > 8 ? (startPy + tipPy) / 2 : tipPy;
        const normX = lenPx > 1 ? -(tipPy - startPy) / lenPx : 0;
        const normY = lenPx > 1 ? (tipPx - startPx) / lenPx : -1;
        canvasEngine.renderGraphNameSign(ctx, width, height, {
          px: signPx,
          py: signPy,
          text: vCanvas,
          color: plotColor,
          isActive,
          isVector: true,
          fixedRelative: true,
          align: normX > 0.35 ? "right" : normX < -0.35 ? "left" : "center",
          valign: normY > 0.35 ? "below" : "above",
          anchorRadius: 5
        });
      }

      if (hasOriginOffset) {
        return window.t("math.vectorOverlayWithStart", {
          name: vCanvas,
          vx: fixNum(v.vx),
          vy: fixNum(v.vy),
          x0: fixNum(v.x0),
          y0: fixNum(v.y0),
          mag: fixNum(v.mag),
          deg: fixNum(v.deg, 1)
        });
      }
      return window.t("math.vectorOverlay", {
        name: vCanvas,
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
