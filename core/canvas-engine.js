(function () {
  window.LabCore = window.LabCore || {};

  const BASE_SCALE = 32;
  const MIN_ZOOM = 0.05;
  const MAX_ZOOM = 50;
  const ZOOM_STEP_FACTOR = 1.25;
  function getThemeColors() {
    return window.getLabThemeColors ? window.getLabThemeColors() : {};
  }

  function getDefaultPlotColor() {
    return getThemeColors().defaultPlot || "";
  }
  const MAX_SAFE_VIEW_OFFSET = 1e8;

  function clampOffset(val) {
    if (!Number.isFinite(val)) return 0;
    return Math.max(-MAX_SAFE_VIEW_OFFSET, Math.min(MAX_SAFE_VIEW_OFFSET, val));
  }

  function getNiceGridStep(scalePx) {
    const minPx = 24;
    const raw = minPx / Math.max(scalePx, 1);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / mag;
    if (norm <= 1) return 1 * mag;
    if (norm <= 2) return 2 * mag;
    if (norm <= 5) return 5 * mag;
    return 10 * mag;
  }

  function gcdInt(a, b) {
    let x = Math.abs(Math.round(a));
    let y = Math.abs(Math.round(b));
    while (y !== 0) {
      const t = x % y;
      x = y;
      y = t;
    }
    return x || 1;
  }

  function getNicePiGridStep(scalePx) {
    const minPx = 24;
    const rawPi = minPx / (Math.max(scalePx, 1) * Math.PI);
    if (rawPi <= 1) {
      let den = 1;
      while (1 / (den * 2) >= rawPi && den < 1024) {
        den *= 2;
      }
      return { num: 1, den, step: Math.PI / den };
    }
    const mag = Math.pow(10, Math.floor(Math.log10(rawPi)));
    const norm = rawPi / mag;
    let mult;
    if (norm <= 1) mult = 1;
    else if (norm <= 2) mult = 2;
    else if (norm <= 5) mult = 5;
    else mult = 10;
    const num = Math.max(1, Math.round(mult * mag));
    return { num, den: 1, step: num * Math.PI };
  }

  function formatPiTick(k, stepNum, stepDen) {
    const rawNum = k * stepNum;
    if (rawNum === 0) return "0";
    const g = gcdInt(rawNum, stepDen);
    const n = rawNum / g;
    const d = stepDen / g;
    const sign = n < 0 ? "-" : "";
    const absN = Math.abs(n);
    const numStr = absN === 1 ? "π" : `${absN}π`;
    return d === 1 ? `${sign}${numStr}` : `${sign}${numStr}/${d}`;
  }

  function formatAxisTick(val) {
    if (!Number.isFinite(val) || Math.abs(val) < 1e-9) return "0";
    return Number(val.toPrecision(6)).toString();
  }

  function formatPointNumber(val, zoom) {
    const decimals = zoom >= 15 ? 4 : zoom >= 2.5 ? 3 : 2;
    return window.formatLabFixed
      ? window.formatLabFixed(val, decimals)
      : Number(val).toFixed(decimals);
  }

  function getCoordinateMetrics(width, height, view) {
    const zoom = view && Number.isFinite(view.zoom) ? view.zoom : 1;
    const offsetX = view && Number.isFinite(view.offsetX) ? clampOffset(view.offsetX) : 0;
    const offsetY = view && Number.isFinite(view.offsetY) ? clampOffset(view.offsetY) : 0;
    return {
      scale: BASE_SCALE * zoom,
      cx: width / 2 + offsetX,
      cy: height / 2 + offsetY
    };
  }

  function getGridSteps(scalePx, topic) {
    const axisUnits = topic && topic.axisUnits ? topic.axisUnits : {};
    const piStepX = axisUnits.x === "pi" ? getNicePiGridStep(scalePx) : null;
    const piStepY = axisUnits.y === "pi" ? getNicePiGridStep(scalePx) : null;
    const baseStep = getNiceGridStep(scalePx);
    return {
      stepX: piStepX ? piStepX.step : baseStep,
      stepY: piStepY ? piStepY.step : baseStep,
      piStepX,
      piStepY
    };
  }

  const textWidthCache = new Map();
  function measureTextCached(ctx, font, str) {
    const key = `${font}|${str}`;
    const cached = textWidthCache.get(key);
    if (cached !== undefined) return cached;
    if (ctx.font !== font) ctx.font = font;
    const w = ctx.measureText(str).width;
    if (textWidthCache.size >= 600) {
      const oldest = textWidthCache.keys().next().value;
      if (oldest !== undefined) textWidthCache.delete(oldest);
    }
    textWidthCache.set(key, w);
    return w;
  }

  let gridCacheCanvas = null;
  let gridCacheCtx = null;
  let gridCacheKey = "";

  function drawCoordinateGridDirect(ctx, width, height, view, shouldShowTicks, isPiX, isPiY, themeColors) {
    const { scale, cx, cy } = getCoordinateMetrics(width, height, view);
    const { stepX, stepY, piStepX, piStepY } = getGridSteps(scale, {
      axisUnits: {
        x: isPiX ? "pi" : undefined,
        y: isPiY ? "pi" : undefined
      }
    });

    const xMin = (0 - cx) / scale;
    const xMax = (width - cx) / scale;
    const yMin = (cy - height) / scale;
    const yMax = cy / scale;

    const maxLinesX = Math.ceil(width / 16) + 8;
    const maxLinesY = Math.ceil(height / 16) + 8;

    const kXStart = Math.floor(xMin / stepX);
    const kXEnd = Math.min(kXStart + maxLinesX, Math.ceil(xMax / stepX));
    const kYStart = Math.floor(yMin / stepY);
    const kYEnd = Math.min(kYStart + maxLinesY, Math.ceil(yMax / stepY));

    // Grid lines using integer index stepping to prevent float-precision infinite loops
    ctx.strokeStyle = themeColors.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = kXStart; k <= kXEnd; k++) {
      const ux = k * stepX;
      const px = cx + ux * scale;
      if (px < -1 || px > width + 1) continue;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, height);
    }
    for (let k = kYStart; k <= kYEnd; k++) {
      const uy = k * stepY;
      const py = cy - uy * scale;
      if (py < -1 || py > height + 1) continue;
      ctx.moveTo(0, py);
      ctx.lineTo(width, py);
    }
    ctx.stroke();

    // Axes
    ctx.strokeStyle = themeColors.axes;
    ctx.lineWidth = 2;
    if (cy >= 0 && cy <= height) {
      ctx.beginPath();
      ctx.moveTo(0, cy);
      ctx.lineTo(width, cy);
      ctx.stroke();
    }
    if (cx >= 0 && cx <= width) {
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, height);
      ctx.stroke();
    }

    // Adaptive axis ticks
    if (shouldShowTicks) {
      ctx.save();
      ctx.fillStyle = themeColors.ticks;
      const tickFont = "13px monospace";
      ctx.font = tickFont;

      const xLabelY = Math.min(Math.max(cy + 16, 16), height - 7);
      ctx.textAlign = "center";
      const stepPxX = stepX * scale;
      let maxTickW = 0;
      for (let k = kXStart; k <= kXEnd; k++) {
        if (k === 0) continue;
        const ux = k * stepX;
        if (!isPiX && Math.abs(ux) < stepX * 1e-4) continue;
        const px = cx + ux * scale;
        if (px <= 20 || px >= width - 20) continue;
        const lbl = isPiX ? formatPiTick(k, piStepX.num, piStepX.den) : formatAxisTick(ux);
        const w = measureTextCached(ctx, tickFont, lbl);
        if (w > maxTickW) maxTickW = w;
      }
      const xLabelStride =
        maxTickW + 10 <= stepPxX ? 1 :
          maxTickW + 10 <= stepPxX * 2 ? 2 :
            maxTickW + 10 <= stepPxX * 5 ? 5 : 10;

      let lastXLabelRight = -Infinity;
      for (let k = kXStart; k <= kXEnd; k++) {
        if (k === 0 || k % xLabelStride !== 0) continue;
        const ux = k * stepX;
        if (!isPiX && Math.abs(ux) < stepX * 1e-4) continue;
        const px = cx + ux * scale;
        if (px <= 20 || px >= width - 20) continue;
        const label = isPiX ? formatPiTick(k, piStepX.num, piStepX.den) : formatAxisTick(ux);
        const halfW = measureTextCached(ctx, tickFont, label) * 0.5;
        if (px - halfW < lastXLabelRight + 7) continue;
        ctx.fillText(label, px, xLabelY);
        lastXLabelRight = px + halfW;
      }
      ctx.textAlign = "left";

      const yLabelX = Math.min(Math.max(cx + 7, 7), isPiY ? width - 52 : width - 44);
      let lastYLabelPy = Infinity;
      for (let k = kYStart; k <= kYEnd; k++) {
        if (isPiY && k === 0) continue;
        const uy = k * stepY;
        if (!isPiY && Math.abs(uy) < stepY * 1e-4) continue;
        const py = cy - uy * scale;
        if (py > 16 && py < height - 11 && Math.abs(py - lastYLabelPy) >= 16) {
          const label = isPiY ? formatPiTick(k, piStepY.num, piStepY.den) : formatAxisTick(uy);
          ctx.fillText(label, yLabelX, py + 4.5);
          lastYLabelPy = py;
        }
      }
      ctx.restore();
    }
  }

  function renderCoordinateGrid(ctx, width, height, view, showTicks, options) {
    const opts = options && typeof options === "object"
      ? options
      : (showTicks && typeof showTicks === "object" ? showTicks : {});
    const shouldShowTicks = showTicks === undefined
      ? true
      : (typeof showTicks === "object" ? showTicks.showTicks !== false : showTicks !== false);
    const isPiX = opts.xAxisUnit === "pi";
    const isPiY = opts.yAxisUnit === "pi";
    const themeColors = getThemeColors();

    if (typeof document === "undefined" || typeof document.createElement !== "function" || width <= 0 || height <= 0) {
      drawCoordinateGridDirect(ctx, width, height, view, shouldShowTicks, isPiX, isPiY, themeColors);
      return;
    }

    let dpr = 1;
    if (typeof ctx.getTransform === "function") {
      const m = ctx.getTransform();
      if (m && Number.isFinite(m.a) && m.a > 0) {
        dpr = Math.round(m.a * 1000) / 1000;
      }
    } else if (typeof window !== "undefined") {
      dpr = Math.min(window.devicePixelRatio || 1, 3);
    }

    const zoom = view && Number.isFinite(view.zoom) ? view.zoom : 1;
    const ox = view && Number.isFinite(view.offsetX) ? clampOffset(view.offsetX) : 0;
    const oy = view && Number.isFinite(view.offsetY) ? clampOffset(view.offsetY) : 0;
    const key = `${width}|${height}|${dpr}|${themeColors.isLight ? 1 : 0}|${themeColors.grid || ""}|${zoom}|${ox}|${oy}|${shouldShowTicks ? 1 : 0}|${isPiX ? 1 : 0}|${isPiY ? 1 : 0}`;

    if (!gridCacheCanvas) {
      gridCacheCanvas = document.createElement("canvas");
      gridCacheCtx = gridCacheCanvas.getContext("2d");
    }
    if (gridCacheCtx) {
      if (gridCacheKey !== key) {
        const physW = Math.max(1, Math.round(width * dpr));
        const physH = Math.max(1, Math.round(height * dpr));
        if (gridCacheCanvas.width !== physW || gridCacheCanvas.height !== physH) {
          gridCacheCanvas.width = physW;
          gridCacheCanvas.height = physH;
        }
        gridCacheCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        gridCacheCtx.clearRect(0, 0, width, height);
        drawCoordinateGridDirect(gridCacheCtx, width, height, view, shouldShowTicks, isPiX, isPiY, themeColors);
        gridCacheKey = key;
      }
      ctx.drawImage(gridCacheCanvas, 0, 0, width, height);
      return;
    }
    drawCoordinateGridDirect(ctx, width, height, view, shouldShowTicks, isPiX, isPiY, themeColors);
  }

  function renderAsymptotes(ctx, width, height, view, asymptotes) {
    if (!asymptotes) return;
    const { scale, cx, cy } = getCoordinateMetrics(width, height, view);
    const tc = getThemeColors();
    const stroke = asymptotes.color || tc.asymptote;
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.25;
    ctx.setLineDash([6, 5]);

    if (Array.isArray(asymptotes.vertical)) {
      asymptotes.vertical.forEach(vx => {
        if (!Number.isFinite(vx)) return;
        const px = cx + vx * scale;
        if (px < -10 || px > width + 10) return;
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, height);
        ctx.stroke();
      });
    }

    if (Array.isArray(asymptotes.horizontal)) {
      asymptotes.horizontal.forEach(hy => {
        if (!Number.isFinite(hy)) return;
        const py = cy - hy * scale;
        if (py < -10 || py > height + 10) return;
        ctx.beginPath();
        ctx.moveTo(0, py);
        ctx.lineTo(width, py);
        ctx.stroke();
      });
    }

    ctx.restore();
  }

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  const DEFAULT_BADGE_BASE_FONT = "600 13px monospace";
  const DEFAULT_BADGE_FRAC_FONT = "600 11.5px monospace";
  const DEFAULT_BADGE_PHI_FONT = "italic 15px 'KaTeX_Math', 'Cambria Math', 'Times New Roman', Georgia, serif";

  function measureRichBadgeText(ctx, text, baseFont, phiFont) {
    const str = String(text || "");
    const bFont = baseFont || DEFAULT_BADGE_BASE_FONT;
    if (!str.includes("φ")) {
      return measureTextCached(ctx, bFont, str);
    }
    const pFont = phiFont || DEFAULT_BADGE_PHI_FONT;
    let totalW = 0;
    const parts = str.split(/(φ)/g);
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!part) continue;
      totalW += measureTextCached(ctx, part === "φ" ? pFont : bFont, part);
    }
    ctx.font = bFont;
    return totalW;
  }

  function fillRichBadgeText(ctx, text, x, y, baseFont, phiFont) {
    const str = String(text || "");
    const bFont = baseFont || DEFAULT_BADGE_BASE_FONT;
    if (!str.includes("φ")) {
      ctx.font = bFont;
      ctx.fillText(str, x, y);
      return;
    }
    const pFont = phiFont || DEFAULT_BADGE_PHI_FONT;
    let curX = x;
    const parts = str.split(/(φ)/g);
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!part) continue;
      if (part === "φ") {
        ctx.font = pFont;
        ctx.fillText(part, curX, y - 0.5);
      } else {
        ctx.font = bFont;
        ctx.fillText(part, curX, y);
      }
      curX += ctx.measureText(part).width;
    }
    ctx.font = bFont;
  }

  function normalizeBadgeTokens(input) {
    if (Array.isArray(input)) {
      const out = [];
      for (let i = 0; i < input.length; i++) {
        const tok = input[i];
        if (tok === null || tok === undefined || tok === "") continue;
        if (typeof tok === "object") {
          if (tok.isFraction) {
            out.push(tok);
          } else if (tok.text !== undefined) {
            const txt = String(tok.text);
            if (txt) {
              out.push({
                text: txt,
                underline: Boolean(tok.underline)
              });
            }
          } else if (tok.inline !== undefined) {
            out.push(String(tok.inline));
          }
        } else {
          out.push(String(tok));
        }
      }
      return out;
    }
    if (input && typeof input === "object") {
      if (input.isFraction) return [input];
      if (input.text !== undefined) {
        const txt = String(input.text);
        return txt ? [{ text: txt, underline: Boolean(input.underline) }] : [];
      }
      return [String(input.inline || "")];
    }
    return [String(input === undefined || input === null ? "" : input)];
  }

  function hasStackedFractionToken(input) {
    const tokens = normalizeBadgeTokens(input);
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i] && typeof tokens[i] === "object" && tokens[i].isFraction) {
        return true;
      }
    }
    return false;
  }

  function measureTokenBadge(ctx, input, baseFont, fracFont) {
    const tokens = normalizeBadgeTokens(input);
    const bFont = baseFont || DEFAULT_BADGE_BASE_FONT;
    const fFont = fracFont || DEFAULT_BADGE_FRAC_FONT;
    let totalW = 0;
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok && typeof tok === "object" && tok.isFraction) {
        ctx.font = bFont;
        const signW = tok.sign ? ctx.measureText(tok.sign).width + 2 : 0;
        ctx.font = fFont;
        const numW = ctx.measureText(tok.numText).width;
        const denW = ctx.measureText(tok.denText).width;
        const fracColW = Math.ceil(Math.max(numW, denW)) + 4;
        totalW += signW + fracColW;
      } else if (tok && typeof tok === "object" && tok.text !== undefined) {
        totalW += measureRichBadgeText(ctx, String(tok.text), bFont);
      } else {
        totalW += measureRichBadgeText(ctx, String(tok), bFont);
      }
    }
    ctx.font = bFont;
    return totalW;
  }

  function fillTokenBadge(ctx, input, startX, midY, textColor, baseFont, fracFont) {
    const tokens = normalizeBadgeTokens(input);
    const bFont = baseFont || DEFAULT_BADGE_BASE_FONT;
    const fFont = fracFont || DEFAULT_BADGE_FRAC_FONT;
    let curX = startX;

    ctx.save();
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok && typeof tok === "object" && tok.isFraction) {
        ctx.fillStyle = textColor;
        ctx.font = bFont;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        if (tok.sign) {
          ctx.fillText(tok.sign, curX, midY + 0.5);
          curX += ctx.measureText(tok.sign).width + 2;
        }
        ctx.font = fFont;
        const numW = ctx.measureText(tok.numText).width;
        const denW = ctx.measureText(tok.denText).width;
        const fracColW = Math.ceil(Math.max(numW, denW)) + 4;
        const centerX = curX + fracColW / 2;

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(tok.numText, centerX, midY - 7.5);
        ctx.fillText(tok.denText, centerX, midY + 7.5);

        const barY = Math.floor(midY) + 0.5;
        ctx.beginPath();
        ctx.moveTo(curX + 1, barY);
        ctx.lineTo(curX + fracColW - 1, barY);
        ctx.strokeStyle = textColor;
        ctx.globalAlpha = 0.88;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.globalAlpha = 1;

        curX += fracColW;
      } else if (tok && typeof tok === "object" && tok.text !== undefined) {
        const str = String(tok.text);
        const w = measureRichBadgeText(ctx, str, bFont);
        ctx.fillStyle = textColor;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        fillRichBadgeText(ctx, str, curX, midY + 0.5, bFont);
        if (tok.underline && w > 0) {
          const lineY = Math.floor(midY + 7.5) + 0.5;
          ctx.beginPath();
          ctx.moveTo(curX, lineY);
          ctx.lineTo(curX + w, lineY);
          ctx.strokeStyle = textColor;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        curX += w;
      } else {
        const str = String(tok);
        ctx.fillStyle = textColor;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        fillRichBadgeText(ctx, str, curX, midY + 0.5, bFont);
        curX += measureRichBadgeText(ctx, str, bFont);
      }
    }
    ctx.restore();
  }

  function drawTokenBadge(ctx, width, height, px, py, input, color, opts) {
    const tokens = normalizeBadgeTokens(input);
    if (tokens.length === 0) return;
    const tc = getThemeColors();
    const isStacked = hasStackedFractionToken(tokens);
    const baseFont = (opts && opts.baseFont) || DEFAULT_BADGE_BASE_FONT;
    const fracFont = (opts && opts.fracFont) || DEFAULT_BADGE_FRAC_FONT;
    const padX = opts && opts.padX !== undefined ? opts.padX : (isStacked ? 8 : 7);
    const boxH = isStacked ? ((opts && opts.stackedHeight) || 35) : ((opts && opts.height) || 23);

    ctx.save();
    const textW = measureTokenBadge(ctx, tokens, baseFont, fracFont);
    const boxW = Math.ceil(textW + padX * 2);

    const placer = opts && opts.fixedRelative ? placeFixedLabelBox : placeNonOverlappingLabelBox;
    const placed = placer(width, height, px, py, boxW, boxH, {
      align: (opts && opts.align) || "center",
      valign: (opts && opts.valign) || "above",
      anchorRadius: (opts && opts.anchorRadius) || 5,
      skipRegisterLabel: Boolean(opts && opts.skipRegisterLabel),
      gap: opts && opts.gap,
      offsetX: opts && opts.offsetX,
      offsetY: opts && opts.offsetY,
      radialUx: opts && opts.radialUx,
      radialUy: opts && opts.radialUy,
      pinAlign: opts && opts.pinAlign,
      pinValign: opts && opts.pinValign
    });

    if (opts && opts.drawLeader && placed.leaderGap > ((opts && opts.anchorRadius) || 5) + 14) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.36;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(placed.nearestX, placed.nearestY);
      ctx.stroke();
      ctx.restore();
    }

    drawRoundedRectPath(ctx, placed.lx, placed.ly, boxW, boxH, (opts && opts.radius) || 5);
    ctx.fillStyle = tc.pillBg;
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.globalAlpha = opts && opts.borderAlpha !== undefined ? opts.borderAlpha : 0.78;
    ctx.lineWidth = opts && opts.lineWidth !== undefined ? opts.lineWidth : 1.25;
    ctx.stroke();

    ctx.globalAlpha = 0.98;
    fillTokenBadge(ctx, tokens, placed.lx + padX, placed.ly + boxH / 2, tc.pillText, baseFont, fracFont);
    ctx.restore();
  }

  let activeHitTargets = {};
  let activeTrackerFractionsMap = [];
  let placedLabelBoxes = [];
  let placedAnchorCircles = [];
  let hudAvoidRects = [];
  let annotationVisibility = { showPoint: true, showLabels: true };
  let detailVisibilityMap = {};
  let detailDefaultMap = {};

  function setAnnotationVisibility(opts) {
    if (!opts || typeof opts !== "object") {
      annotationVisibility = { showPoint: true, showLabels: true };
      return;
    }
    annotationVisibility = {
      showPoint: opts.showPoint !== false,
      showLabels: opts.showLabels !== false
    };
  }

  function getAnnotationVisibility() {
    return { ...annotationVisibility };
  }

  function setDetailVisibility(visMap, defaultsMap) {
    detailVisibilityMap = visMap && typeof visMap === "object" ? visMap : {};
    detailDefaultMap = defaultsMap && typeof defaultsMap === "object" ? defaultsMap : {};
  }

  function isDetailChecked(detailId, fallbackDefault) {
    if (detailId && Object.prototype.hasOwnProperty.call(detailVisibilityMap, detailId)) {
      return Boolean(detailVisibilityMap[detailId]);
    }
    if (detailId && Object.prototype.hasOwnProperty.call(detailDefaultMap, detailId)) {
      return Boolean(detailDefaultMap[detailId]);
    }
    return fallbackDefault !== false;
  }

  function isDetailVisible(detailId, fallbackDefault) {
    if (!annotationVisibility.showLabels) return false;
    return isDetailChecked(detailId, fallbackDefault);
  }

  function setPointHitTargetsMap(mapObj) {
    activeHitTargets = mapObj || {};
  }

  function setTrackerFractionsMap(arr) {
    activeTrackerFractionsMap = Array.isArray(arr) ? arr : [];
  }

  function clearPlacedLabels() {
    placedLabelBoxes = [];
    placedAnchorCircles = [];
  }

  function registerAnchorCircle(px, py, radius) {
    if (!Number.isFinite(px) || !Number.isFinite(py)) return;
    placedAnchorCircles.push({
      px,
      py,
      r: Number.isFinite(radius) ? radius : 8
    });
  }

  function setHudAvoidRects(rects) {
    hudAvoidRects = Array.isArray(rects) ? rects : [];
  }

  function rectIntersectionArea(a, b, pad) {
    const p = pad || 0;
    const x1 = Math.max(a.x - p, b.x);
    const y1 = Math.max(a.y - p, b.y);
    const x2 = Math.min(a.x + a.w + p, b.x + b.w);
    const y2 = Math.min(a.y + a.h + p, b.y + b.h);
    if (x2 <= x1 || y2 <= y1) return 0;
    return (x2 - x1) * (y2 - y1);
  }

  function circleRectOverlapScore(cx, cy, r, rect) {
    const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
    const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
    const dx = cx - closestX;
    const dy = cy - closestY;
    const dist = Math.hypot(dx, dy);
    if (dist >= r) return 0;
    const pen = r - dist;
    return 1500 + pen * pen * 200;
  }

  function computeSlotPos(px, py, boxW, boxH, align, valign, gap) {
    let lx;
    if (align === "left") lx = px - boxW - gap;
    else if (align === "center") lx = px - boxW / 2;
    else lx = px + gap;

    let ly;
    if (valign === "below") ly = py + gap;
    else if (valign === "middle") ly = py - boxH / 2;
    else ly = py - boxH - gap;

    return { lx, ly };
  }

  function placeFixedLabelBox(width, height, px, py, boxW, boxH, options) {
    const opts = options || {};
    const anchorR = (opts.anchorRadius !== undefined ? opts.anchorRadius : 6) + 3;
    const margin = anchorR + (opts.gap !== undefined ? opts.gap : 6);
    const minX = 6;
    const maxX = Math.max(6, width - boxW - 6);
    const minY = 6;
    const maxY = Math.max(6, height - boxH - 6);

    let rawLx;
    let rawLy;
    if (Number.isFinite(opts.offsetX) || Number.isFinite(opts.offsetY)) {
      rawLx = px + (opts.offsetX || 0) - boxW * 0.5;
      rawLy = py + (opts.offsetY || 0) - boxH * 0.5;
    } else if (Number.isFinite(opts.radialUx) && Number.isFinite(opts.radialUy)) {
      let dcx;
      let dcy;
      if (opts.pinAlign === "left") dcx = -(boxW * 0.5 + margin);
      else if (opts.pinAlign === "right") dcx = boxW * 0.5 + margin;
      else if (opts.pinAlign === "center") dcx = 0;
      else dcx = opts.radialUx * (boxW * 0.5 + margin);

      if (opts.pinValign === "below") dcy = boxH * 0.5 + margin;
      else if (opts.pinValign === "above") dcy = -(boxH * 0.5 + margin);
      else if (opts.pinValign === "middle") dcy = 0;
      else dcy = opts.radialUy * (boxH * 0.5 + margin);

      rawLx = px + dcx - boxW * 0.5;
      rawLy = py + dcy - boxH * 0.5;
    } else {
      const pos = computeSlotPos(px, py, boxW, boxH, opts.align || "right", opts.valign || "above", margin);
      rawLx = pos.lx;
      rawLy = pos.ly;
    }

    const lx = Math.max(minX, Math.min(maxX, rawLx));
    const ly = Math.max(minY, Math.min(maxY, rawLy));
    if (!opts.skipRegisterLabel) {
      placedLabelBoxes.push({
        x: lx,
        y: ly,
        w: boxW,
        h: boxH
      });
    }
    const nearestX = Math.max(lx, Math.min(px, lx + boxW));
    const nearestY = Math.max(ly, Math.min(py, ly + boxH));
    return {
      lx,
      ly,
      nearestX,
      nearestY,
      leaderGap: Math.hypot(nearestX - px, nearestY - py)
    };
  }

  function placeNonOverlappingLabelBox(width, height, px, py, boxW, boxH, options) {
    const opts = options || {};
    const anchorR = (opts.anchorRadius !== undefined ? opts.anchorRadius : 6) + 3;
    placedAnchorCircles.push({ px, py, r: anchorR });

    const prefAlign = opts.align || "right";
    const prefValign = opts.valign || "above";
    const gap1 = anchorR + 6;
    const gap2 = gap1 + boxH + 8;
    const gap3 = gap2 + boxH + 10;

    const dirList = [
      [prefAlign, prefValign],
      ["right", "above"],
      ["right", "below"],
      ["left", "above"],
      ["left", "below"],
      ["center", "above"],
      ["center", "below"],
      ["right", "middle"],
      ["left", "middle"]
    ];

    const seenDirs = new Set();
    const uniqueDirs = [];
    dirList.forEach(([a, v]) => {
      const key = `${a}:${v}`;
      if (!seenDirs.has(key)) {
        seenDirs.add(key);
        uniqueDirs.push([a, v]);
      }
    });

    const candidates = [];
    [gap1, gap2, gap3].forEach((gap, ringIdx) => {
      uniqueDirs.forEach(([a, v], dirIdx) => {
        const pos = computeSlotPos(px, py, boxW, boxH, a, v, gap);
        candidates.push({
          rawLx: pos.lx,
          rawLy: pos.ly,
          prefPenalty: ringIdx * 4 + dirIdx * 0.15
        });
      });
    });

    // Extra side/vertical slide offsets for tightly clustered points
    const slideX = boxW * 0.65 + gap1;
    const slideY = boxH + 12;
    [
      { rawLx: px + slideX, rawLy: py - boxH - gap1, prefPenalty: 18 },
      { rawLx: px - boxW - slideX, rawLy: py - boxH - gap1, prefPenalty: 18.2 },
      { rawLx: px + slideX, rawLy: py + gap1, prefPenalty: 18.4 },
      { rawLx: px - boxW - slideX, rawLy: py + gap1, prefPenalty: 18.6 },
      { rawLx: px - boxW / 2, rawLy: py - boxH - gap1 - slideY * 2, prefPenalty: 20 },
      { rawLx: px - boxW / 2, rawLy: py + gap1 + slideY * 2, prefPenalty: 20.2 }
    ].forEach(c => candidates.push(c));

    let best = null;
    const minX = 6;
    const maxX = Math.max(6, width - boxW - 6);
    const minY = 6;
    const maxY = Math.max(6, height - boxH - 6);

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const lx = Math.max(minX, Math.min(maxX, c.rawLx));
      const ly = Math.max(minY, Math.min(maxY, c.rawLy));
      const candRect = { x: lx, y: ly, w: boxW, h: boxH };

      let score = c.prefPenalty;

      for (let j = 0; j < placedLabelBoxes.length; j++) {
        const area = rectIntersectionArea(candRect, placedLabelBoxes[j], 5);
        if (area > 0) {
          score += 10000 + area * 120;
        }
      }

      for (let k = 0; k < placedAnchorCircles.length; k++) {
        const anc = placedAnchorCircles[k];
        score += circleRectOverlapScore(anc.px, anc.py, anc.r, candRect);
      }

      for (let h = 0; h < hudAvoidRects.length; h++) {
        const area = rectIntersectionArea(candRect, hudAvoidRects[h], 4);
        if (area > 0) {
          score += 450 + area * 20;
        }
      }

      const centerDist = Math.hypot((lx + boxW / 2) - px, (ly + boxH / 2) - py);
      score += centerDist * 0.04;

      if (!best || score < best.score) {
        best = { lx, ly, score };
        if (score < 5) break;
      }
    }

    const finalBox = {
      lx: best ? best.lx : Math.max(minX, Math.min(maxX, px + gap1)),
      ly: best ? best.ly : Math.max(minY, Math.min(maxY, py - boxH - gap1))
    };

    if (!opts.skipRegisterLabel) {
      placedLabelBoxes.push({
        x: finalBox.lx,
        y: finalBox.ly,
        w: boxW,
        h: boxH
      });
    }

    const nearestX = Math.max(finalBox.lx, Math.min(px, finalBox.lx + boxW));
    const nearestY = Math.max(finalBox.ly, Math.min(py, finalBox.ly + boxH));
    finalBox.nearestX = nearestX;
    finalBox.nearestY = nearestY;
    finalBox.leaderGap = Math.hypot(nearestX - px, nearestY - py);
    return finalBox;
  }

  function renderCurvePoint(ctx, width, height, opts) {
    if (!opts || !annotationVisibility.showPoint) return;
    const view = opts.view;
    const zoom = view && Number.isFinite(view.zoom) ? view.zoom : 1;
    const { scale, cx, cy } = getCoordinateMetrics(width, height, view);
    const px = cx + opts.x * scale;
    const py = cy - opts.y * scale;

    if (px < -30 || px > width + 30 || py < -30 || py > height + 30) return;

    const color = opts.color || getDefaultPlotColor();
    const isActive = opts.isActive !== false;
    const emphasized = Boolean(opts.isHovered || opts.isDragging);
    const labelEmphasized = Boolean(opts.isLabelHovered);
    const radius = emphasized ? 7.5 : isActive ? 6 : 5;

    const tc = getThemeColors();
    ctx.save();
    ctx.globalAlpha = isActive || emphasized ? 1 : 0.88;

    // Contrast halo separating point from its same-colored curve
    ctx.fillStyle = tc.pointHalo;
    ctx.beginPath();
    ctx.arc(px, py, radius + 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Curve-colored point fill
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fill();

    if (emphasized || isActive) {
      ctx.strokeStyle = tc.pointStroke;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    const tabFrac = (opts.tabIndex !== undefined && opts.tabIndex !== null && activeTrackerFractionsMap[opts.tabIndex]) || null;
    const xTok = opts.xFraction || (tabFrac && tabFrac.x) || formatPointNumber(opts.x, zoom);
    const yTok = opts.yFraction || (tabFrac && tabFrac.y) || formatPointNumber(opts.y, zoom);
    const tokens = ["(", xTok, "; ", yTok, ")"];
    const isStacked = hasStackedFractionToken(tokens);
    const baseFont = "600 13.5px monospace";
    const fracFont = DEFAULT_BADGE_FRAC_FONT;
    const textWidth = measureTokenBadge(ctx, tokens, baseFont, fracFont);
    const padX = 9;
    const boxW = Math.ceil(textWidth + padX * 2);
    const boxH = isStacked ? 36 : 25;

    const hideLabelPill = Boolean(opts.hideLabel) || !annotationVisibility.showLabels;
    registerAnchorCircle(px, py, radius + 4);
    const placed = placeFixedLabelBox(width, height, px, py, boxW, boxH, {
      align: "right",
      valign: "above",
      anchorRadius: radius + 2.5,
      skipRegisterLabel: hideLabelPill
    });
    const lx = placed.lx;
    const ly = placed.ly;

    if (!hideLabelPill && opts.tabIndex !== undefined && opts.tabIndex !== null) {
      activeHitTargets[opts.tabIndex] = { px, py, radius, lx, ly, boxW, boxH };
    }

    if (!hideLabelPill) {
      if (placed.leaderGap > radius + 14) {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(placed.nearestX, placed.nearestY);
        ctx.stroke();
        ctx.restore();
      }

      drawRoundedRectPath(ctx, lx, ly, boxW, boxH, 6);
      ctx.fillStyle = tc.pillBg;
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = isActive || emphasized || labelEmphasized ? 1.8 : 1.1;
      ctx.stroke();

      const textColor = tc.pillText;
      fillTokenBadge(ctx, tokens, lx + padX, ly + boxH / 2, textColor, baseFont, fracFont);
    }

    ctx.restore();
  }

  function renderHoverCurvePoint(ctx, width, height, opts) {
    if (!opts || !annotationVisibility.showPoint) return;
    const view = opts.view;
    const zoom = view && Number.isFinite(view.zoom) ? view.zoom : 1;
    const { scale, cx, cy } = getCoordinateMetrics(width, height, view);
    const px = cx + opts.x * scale;
    const py = cy - opts.y * scale;

    if (px < -20 || px > width + 20 || py < -20 || py > height + 20) return;

    const tc = getThemeColors();
    const color = opts.color || getDefaultPlotColor();

    ctx.save();
    // Subtle contrast halo + smaller temporary indicator dot
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = tc.pointHalo;
    ctx.beginPath();
    ctx.arc(px, py, 5.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(px, py, 3.6, 0, Math.PI * 2);
    ctx.fill();

    const labelText = opts.labelText
      ? String(opts.labelText)
      : `(${formatPointNumber(opts.x, zoom)}; ${formatPointNumber(opts.y, zoom)})`;
    ctx.font = "600 13px monospace";
    const textWidth = ctx.measureText(labelText).width;
    const padX = 8;
    const boxW = textWidth + padX * 2;
    const boxH = 23;

    const placed = placeNonOverlappingLabelBox(width, height, px, py, boxW, boxH, {
      align: "right",
      valign: "above",
      anchorRadius: 5.5
    });
    const lx = placed.lx;
    const ly = placed.ly;

    if (placed.leaderGap > 18) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(placed.nearestX, placed.nearestY);
      ctx.stroke();
      ctx.restore();
    }

    drawRoundedRectPath(ctx, lx, ly, boxW, boxH, 5);
    ctx.fillStyle = tc.pillBgMuted;
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    ctx.globalAlpha = 0.96;
    ctx.fillStyle = tc.pillTextMuted;
    ctx.textBaseline = "middle";
    ctx.fillText(labelText, lx + padX, ly + boxH / 2 + 0.5);
    ctx.restore();
  }

  function isValidCurveX(topic, x, params) {
    if (!Number.isFinite(x)) return false;
    if (typeof topic.validateTrackerX === "function") {
      return Boolean(topic.validateTrackerX(x, params).valid);
    }
    return true;
  }

  function sameContinuousBranch(topic, params, x0, x1) {
    if (!Number.isFinite(x0) || !Number.isFinite(x1)) return false;
    if (topic.id === "reciprocal-explorer") {
      const s0 = x0 + params.b;
      const s1 = x1 + params.b;
      if (Math.abs(s0) < 1e-6 || Math.abs(s1) < 1e-6) return false;
      return (s0 > 0) === (s1 > 0);
    }
    if (topic.id === "tan-explorer" && window.TrigLabHelpers) {
      const omega = window.TrigLabHelpers.getOmega(params);
      if (Math.abs(omega) >= 1e-6) {
        const b0 = Math.floor((omega * x0 + params.phi - Math.PI / 2) / Math.PI);
        const b1 = Math.floor((omega * x1 + params.phi - Math.PI / 2) / Math.PI);
        return b0 === b1;
      }
    }
    return true;
  }

  function getTopicDomainBoundaries(topic, params) {
    const bounds = [];
    if (topic.id === "sqrt-explorer") {
      const signX = Number(params.signX) < 0 ? -1 : 1;
      bounds.push(-params.b / signX);
    } else if (
      (topic.id === "arcsin-explorer" || topic.id === "arccos-explorer") &&
      window.TrigLabHelpers
    ) {
      const omega = window.TrigLabHelpers.getOmega(params);
      if (Math.abs(omega) >= 1e-9) {
        bounds.push((-1 - params.phi) / omega, (1 - params.phi) / omega);
      }
    }
    return bounds;
  }

  function searchCurve2D(topic, params, width, height, view, mx, my, minPx, maxPx, anchorX) {
    if (!topic || typeof topic.evaluateAtX !== "function") return null;
    const { scale, cx, cy } = getCoordinateMetrics(width, height, view);
    const hasAnchor = Number.isFinite(anchorX);

    let best = null;
    function testX(x) {
      if (!isValidCurveX(topic, x, params)) return null;
      if (hasAnchor && !sameContinuousBranch(topic, params, anchorX, x)) return null;
      const y = topic.evaluateAtX(x, params);
      if (!Number.isFinite(y)) return null;
      const px = cx + x * scale;
      const py = cy - y * scale;
      if (!Number.isFinite(px) || !Number.isFinite(py)) return null;
      const dx = px - mx;
      const dy = py - my;
      const distSq = dx * dx + dy * dy;
      const cand = { x, y, px, py, distSq };
      if (!best || distSq < best.distSq) {
        best = cand;
      }
      return cand;
    }

    if (hasAnchor) {
      testX(anchorX);
    }

    const spanPx = Math.max(1, maxPx - minPx);
    const baseCount = Math.max(48, Math.min(140, Math.ceil(spanPx / 1.5)));
    const steepPairs = [];

    let prev = null;
    for (let i = 0; i <= baseCount; i++) {
      const px = minPx + (spanPx * i) / baseCount;
      const x = (px - cx) / scale;
      const cur = testX(x);
      if (prev && cur && sameContinuousBranch(topic, params, prev.x, cur.x)) {
        const dpy = Math.abs(cur.py - prev.py);
        if (dpy > 3.5) {
          steepPairs.push([prev.x, cur.x, prev.py, cur.py]);
        }
      }
      prev = cur;
    }

    // Inject exact domain boundaries (for vertical-tangent endpoints like sqrt/arcsin/arccos)
    getTopicDomainBoundaries(topic, params).forEach(bx => {
      const bPx = cx + bx * scale;
      if (bPx >= minPx - 12 && bPx <= maxPx + 12) {
        testX(bx);
      }
    });

    // Subdivide steep intervals recursively so vertical curve walls stay 1:1 with cursor y
    function subdivide(x0, x1, depth) {
      const parts = 10;
      let last = null;
      for (let i = 0; i <= parts; i++) {
        const xi = x0 + ((x1 - x0) * i) / parts;
        const cur = testX(xi);
        if (depth > 1 && last && cur && sameContinuousBranch(topic, params, last.x, cur.x)) {
          const minY = Math.min(last.py, cur.py) - 36;
          const maxY = Math.max(last.py, cur.py) + 36;
          if (my >= minY && my <= maxY && Math.abs(cur.py - last.py) > 4) {
            subdivide(last.x, cur.x, depth - 1);
          }
        }
        last = cur;
      }
    }

    const bestDist = best ? Math.sqrt(best.distSq) : Infinity;
    for (let i = 0; i < steepPairs.length; i++) {
      const [x0, x1, py0, py1] = steepPairs[i];
      const pad = Math.min(200, bestDist + 48);
      if (my >= Math.min(py0, py1) - pad && my <= Math.max(py0, py1) + pad) {
        subdivide(x0, x1, 3);
      }
    }

    if (!best) return null;

    // Fine 2-pass local polish around the best candidate
    let radiusX = Math.max(1e-7, (spanPx / baseCount / scale) * 1.25);
    for (let pass = 0; pass < 3; pass++) {
      const center = best.x;
      for (let j = -5; j <= 5; j++) {
        testX(center + (radiusX * j) / 5);
      }
      radiusX *= 0.25;
    }

    const finalX =
      typeof topic.clampTrackerX === "function"
        ? topic.clampTrackerX(best.x, params)
        : best.x;
    const finalY = topic.evaluateAtX(finalX, params);
    const finalPx = cx + finalX * scale;
    const finalPy = cy - finalY * scale;
    return {
      x: finalX,
      y: finalY,
      px: finalPx,
      py: finalPy,
      dist: Math.hypot(finalPx - mx, finalPy - my)
    };
  }

  function findClosestGridPointOnCurve(topic, params, width, height, view, mx, my, options) {
    if (!topic || typeof topic.evaluateAtX !== "function") return null;
    const { scale, cx, cy } = getCoordinateMetrics(width, height, view);
    const { stepX, stepY } = getGridSteps(scale, topic);
    const worldX = (mx - cx) / scale;
    const worldY = (cy - my) / scale;
    const anchorX = options && Number.isFinite(options.anchorX) ? options.anchorX : NaN;
    const hasAnchor = Number.isFinite(anchorX);
    const maxDist = options && options.maxPixelDist !== undefined ? options.maxPixelDist : 22;

    const searchRadiusX = Math.max(stepX * 1.25, ((Number.isFinite(maxDist) ? maxDist : 32) + 20) / scale);
    const searchRadiusY = Math.max(stepY * 1.25, ((Number.isFinite(maxDist) ? maxDist : 32) + 20) / scale);
    const xSearchMin = worldX - searchRadiusX;
    const xSearchMax = worldX + searchRadiusX;
    const ySearchMin = worldY - searchRadiusY;
    const ySearchMax = worldY + searchRadiusY;

    let best = null;
    function considerX(rawX) {
      if (!Number.isFinite(rawX)) return;
      const x = typeof topic.clampTrackerX === "function" ? topic.clampTrackerX(rawX, params) : rawX;
      if (!isValidCurveX(topic, x, params)) return;
      if (hasAnchor && !sameContinuousBranch(topic, params, anchorX, x)) return;
      const y = topic.evaluateAtX(x, params);
      if (!Number.isFinite(y)) return;
      const px = cx + x * scale;
      const py = cy - y * scale;
      if (!Number.isFinite(px) || !Number.isFinite(py)) return;
      if (!options || !options.allowOffscreen) {
        if (py < -30 || py > height + 30) return;
      }
      const dist = Math.hypot(px - mx, py - my);
      const onX = Math.abs(x / stepX - Math.round(x / stepX)) < 1e-3;
      const onY = Math.abs(y / stepY - Math.round(y / stepY)) < 1e-3;
      const score = dist - (onX && onY ? 8 : 0);
      if (!best || score < best.score) {
        best = { x, y, px, py, dist, score };
      }
    }

    // 1. Vertical grid-line intersections x = kx * stepX
    const kxStart = Math.floor(xSearchMin / stepX);
    const kxEnd = Math.ceil(xSearchMax / stepX);
    for (let kx = kxStart; kx <= kxEnd; kx++) {
      considerX(kx * stepX);
    }

    // 2. Horizontal grid-line intersections y = ky * stepY
    const kyStart = Math.floor(ySearchMin / stepY);
    const kyEnd = Math.ceil(ySearchMax / stepY);
    const yGridVals = [];
    for (let ky = kyStart; ky <= kyEnd; ky++) {
      yGridVals.push(ky * stepY);
    }

    if (typeof topic.solveXForY === "function") {
      yGridVals.forEach(yg => {
        const res = topic.solveXForY(yg, params, worldX);
        if (res && res.valid && Number.isFinite(res.x)) {
          if (res.x >= xSearchMin - stepX && res.x <= xSearchMax + stepX) {
            considerX(res.x);
          }
        }
      });
    }

    const scanSteps = 64;
    const scanSamples = [];
    for (let i = 0; i <= scanSteps; i++) {
      const x = xSearchMin + ((xSearchMax - xSearchMin) * i) / scanSteps;
      if (!isValidCurveX(topic, x, params)) {
        scanSamples.push(null);
        continue;
      }
      const y = topic.evaluateAtX(x, params);
      scanSamples.push(Number.isFinite(y) ? { x, y } : null);
    }

    for (let i = 0; i < scanSteps; i++) {
      const s0 = scanSamples[i];
      const s1 = scanSamples[i + 1];
      if (!s0 || !s1 || !sameContinuousBranch(topic, params, s0.x, s1.x)) continue;
      for (let j = 0; j < yGridVals.length; j++) {
        const yg = yGridVals[j];
        const d0 = s0.y - yg;
        const d1 = s1.y - yg;
        if (Math.abs(d0) < 1e-7) {
          considerX(s0.x);
          continue;
        }
        if (Math.abs(d1) < 1e-7) {
          considerX(s1.x);
          continue;
        }
        if ((d0 < 0 && d1 > 0) || (d0 > 0 && d1 < 0)) {
          let lo = s0.x;
          let hi = s1.x;
          let flo = d0;
          for (let iter = 0; iter < 12; iter++) {
            const mid = 0.5 * (lo + hi);
            if (!isValidCurveX(topic, mid, params)) break;
            const ym = topic.evaluateAtX(mid, params);
            if (!Number.isFinite(ym)) break;
            const fm = ym - yg;
            if (Math.abs(fm) < 1e-8) {
              lo = hi = mid;
              break;
            }
            if ((flo < 0 && fm < 0) || (flo > 0 && fm > 0)) {
              lo = mid;
              flo = fm;
            } else {
              hi = mid;
            }
          }
          considerX(0.5 * (lo + hi));
        }
      }
    }

    if (!best) return null;
    return {
      x: best.x,
      y: best.y,
      px: best.px,
      py: best.py,
      dist: best.dist
    };
  }

  function findClosestCurvePoint(topic, params, width, height, view, mx, my, options) {
    if (topic && typeof topic.isVerticalCurve === "function" && topic.isVerticalCurve(params)) {
      const vx = typeof topic.getVerticalX === "function" ? topic.getVerticalX(params) : 0;
      const maxDist = (options && options.maxPixelDist) || 22;
      const { scale, cx, cy } = getCoordinateMetrics(width, height, view);
      const px = cx + vx * scale;
      const dist = Math.abs(mx - px);
      if (dist > maxDist) return null;
      let y = (cy - my) / scale;
      if (options && options.snapToGrid) {
        const { stepY } = getGridSteps(scale, topic);
        y = Math.round(y / stepY) * stepY;
      }
      if (Math.abs(y) < 1e-9) y = 0;
      const py = cy - y * scale;
      if (py < -30 || py > height + 30) return null;
      return { x: vx, y, px, py, dist };
    }
    const maxDist = (options && options.maxPixelDist) || 22;
    const minPx = Math.max(-24, mx - maxDist - 8);
    const maxPx = Math.min(width + 24, mx + maxDist + 8);
    const hit = searchCurve2D(topic, params, width, height, view, mx, my, minPx, maxPx, NaN);
    if (!hit || hit.dist > maxDist) return null;
    if (hit.py < -30 || hit.py > height + 30) return null;
    if (options && options.snapToGrid) {
      const snapped = findClosestGridPointOnCurve(topic, params, width, height, view, mx, my, {
        maxPixelDist: maxDist
      });
      if (snapped) return snapped;
    }
    return hit;
  }

  function projectDragToCurve(topic, params, currentX, width, height, view, mx, my, options) {
    if (!topic || typeof topic.evaluateAtX !== "function") return currentX;
    if (options && options.snapToGrid) {
      const snapped = findClosestGridPointOnCurve(topic, params, width, height, view, mx, my, {
        maxPixelDist: Infinity,
        anchorX: currentX,
        allowOffscreen: true
      });
      if (snapped) return snapped.x;
    }
    const { scale, cx } = getCoordinateMetrics(width, height, view);
    const curPx = cx + currentX * scale;
    const minPx = Math.min(curPx, mx) - 48;
    const maxPx = Math.max(curPx, mx) + 48;
    const hit = searchCurve2D(topic, params, width, height, view, mx, my, minPx, maxPx, currentX);
    if (!hit) {
      const rawX = (mx - cx) / scale;
      return typeof topic.clampTrackerX === "function" ? topic.clampTrackerX(rawX, params) : rawX;
    }
    return hit.x;
  }

  // Adaptive horizontal pixel stride prevents aliasing on high-frequency trig curves
  function getWavePixelStep(omega, scale) {
    const cyclesPerPx = (Math.abs(omega) * 1.5) / Math.max(scale, 1);
    if (cyclesPerPx <= 0.18) return 1.5;
    return Math.max(0.25, Math.min(1.5, (0.18 * Math.max(scale, 1)) / Math.max(Math.abs(omega), 1e-6)));
  }

  function computeAutoFramedView(width, height, bounds, options) {
    if (!bounds || width <= 0 || height <= 0) {
      return { zoom: 1, offsetX: 0, offsetY: 0 };
    }
    const opts = options || {};
    const padLeft = opts.padLeft !== undefined ? opts.padLeft : 68;
    const padRight = opts.padRight !== undefined ? opts.padRight : 76;
    const padTop = opts.padTop !== undefined ? opts.padTop : 74;
    const padBottom = opts.padBottom !== undefined ? opts.padBottom : 56;

    const usableW = Math.max(80, width - padLeft - padRight);
    const usableH = Math.max(80, height - padTop - padBottom);
    const spanX = Math.max(opts.minSpan || 4, bounds.maxX - bounds.minX);
    const spanY = Math.max(opts.minSpan || 4, bounds.maxY - bounds.minY);

    const targetScale = Math.min(usableW / spanX, usableH / spanY);
    const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, targetScale / BASE_SCALE));
    const actualScale = BASE_SCALE * zoom;

    const boxCenterX = (bounds.minX + bounds.maxX) / 2;
    const boxCenterY = (bounds.minY + bounds.maxY) / 2;
    const targetScreenCx = padLeft + usableW / 2;
    const targetScreenCy = padTop + usableH / 2;

    const cx = targetScreenCx - boxCenterX * actualScale;
    const cy = targetScreenCy + boxCenterY * actualScale;

    return {
      zoom,
      offsetX: clampOffset(cx - width / 2),
      offsetY: clampOffset(cy - height / 2)
    };
  }

  function renderKeyMarker(ctx, width, height, opts) {
    if (!opts || !annotationVisibility.showLabels || !Number.isFinite(opts.x) || !Number.isFinite(opts.y)) return;
    const view = opts.view;
    const { scale, cx, cy } = getCoordinateMetrics(width, height, view);
    const px = cx + opts.x * scale;
    const py = cy - opts.y * scale;

    if (px < -40 || px > width + 40 || py < -40 || py > height + 40) return;

    const tc = getThemeColors();
    const color = opts.color || getDefaultPlotColor();
    const radius = opts.radius || 4.2;

    ctx.save();

    if (opts.guideTo && Number.isFinite(opts.guideTo.x) && Number.isFinite(opts.guideTo.y)) {
      const gx = cx + opts.guideTo.x * scale;
      const gy = cy - opts.guideTo.y * scale;
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1.25;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(gx, gy);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.globalAlpha = opts.alpha !== undefined ? opts.alpha : 0.92;
    ctx.fillStyle = tc.pointHalo;
    ctx.beginPath();
    ctx.arc(px, py, radius + 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fill();

    if (opts.label) {
      const tokens = normalizeBadgeTokens(opts.label);
      const isStacked = hasStackedFractionToken(tokens);
      const baseFont = DEFAULT_BADGE_BASE_FONT;
      const fracFont = DEFAULT_BADGE_FRAC_FONT;
      const textWidth = measureTokenBadge(ctx, tokens, baseFont, fracFont);
      const padX = isStacked ? 8 : 7;
      const boxW = Math.ceil(textWidth + padX * 2);
      const boxH = isStacked ? 35 : 23;

      const placed = placeNonOverlappingLabelBox(width, height, px, py, boxW, boxH, {
        align: opts.align || "right",
        valign: opts.valign || "above",
        anchorRadius: radius + 2
      });
      const lx = placed.lx;
      const ly = placed.ly;

      if (placed.leaderGap > radius + 14) {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.36;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(placed.nearestX, placed.nearestY);
        ctx.stroke();
        ctx.restore();
      }

      drawRoundedRectPath(ctx, lx, ly, boxW, boxH, 5);
      ctx.fillStyle = tc.pillBgMuted;
      ctx.globalAlpha = 0.95;
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.globalAlpha = 0.96;
      const textColor = tc.pillTextMuted;
      fillTokenBadge(ctx, tokens, lx + padX, ly + boxH / 2, textColor, baseFont, fracFont);
    } else {
      placedAnchorCircles.push({ px, py, r: radius + 4 });
    }

    ctx.restore();
  }

  function renderMovingObjectLabel(ctx, width, height, opts) {
    if (!opts || !annotationVisibility.showLabels || !Number.isFinite(opts.x) || !Number.isFinite(opts.y)) return;
    const view = opts.view;
    const zoom = view && Number.isFinite(view.zoom) ? view.zoom : 1;
    const { scale, cx, cy } = getCoordinateMetrics(width, height, view);
    const px = cx + opts.x * scale;
    const py = cy - opts.y * scale;

    if (px < -40 || px > width + 40 || py < -40 || py > height + 40) return;

    const tc = getThemeColors();
    const color = opts.color || getDefaultPlotColor();
    const unitSuffix = opts.unit ? ` ${opts.unit}` : "";
    const tabFrac = (opts.tabIndex !== undefined && opts.tabIndex !== null && activeTrackerFractionsMap[opts.tabIndex]) || null;
    const dispX = Number.isFinite(opts.displayX) ? opts.displayX : opts.x;
    const dispY = Number.isFinite(opts.displayY) ? opts.displayY : opts.y;
    const xTok = opts.xFraction || (tabFrac && tabFrac.x) || formatPointNumber(dispX, zoom);
    const yTok = opts.yFraction || (tabFrac && tabFrac.y) || formatPointNumber(dispY, zoom);
    const prefixTokens = Array.isArray(opts.prefixTokens)
      ? opts.prefixTokens
      : (opts.prefix ? [String(opts.prefix)] : []);
    const coordTokens = unitSuffix
      ? ["(", xTok, unitSuffix, "; ", yTok, unitSuffix, ")"]
      : ["(", xTok, "; ", yTok, ")"];
    const tokens = prefixTokens.length > 0 ? [...prefixTokens, ...coordTokens] : coordTokens;
    const isStacked = hasStackedFractionToken(tokens);
    const baseFont = "600 13.5px monospace";
    const fracFont = DEFAULT_BADGE_FRAC_FONT;

    ctx.save();
    ctx.font = baseFont;
    const textWidth = measureTokenBadge(ctx, tokens, baseFont, fracFont);
    const padX = 9;
    const boxW = Math.ceil(textWidth + padX * 2);
    const boxH = isStacked ? 36 : 25;

    const placed = placeFixedLabelBox(width, height, px, py, boxW, boxH, {
      align: opts.align || "right",
      valign: opts.valign || "above",
      anchorRadius: opts.anchorRadius || 10
    });
    const lx = placed.lx;
    const ly = placed.ly;

    if (opts.tabIndex !== undefined && opts.tabIndex !== null) {
      activeHitTargets[opts.tabIndex] = {
        px,
        py,
        radius: opts.hitRadius || 10,
        lx,
        ly,
        boxW,
        boxH
      };
    }

    if (!opts.hideLabel) {
      if (placed.leaderGap > 18) {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.4;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(placed.nearestX, placed.nearestY);
        ctx.stroke();
        ctx.restore();
      }

      drawRoundedRectPath(ctx, lx, ly, boxW, boxH, 6);
      ctx.fillStyle = tc.pillBg;
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = opts.isLabelHovered ? 2.1 : 1.6;
      ctx.stroke();

      const textColor = tc.pillText;
      fillTokenBadge(ctx, tokens, lx + padX, ly + boxH / 2, textColor, baseFont, fracFont);
    }
    ctx.restore();
  }

  // Always-visible color-matched unboxed graph name sign near a curve, shape, or vector
  function renderGraphNameSign(ctx, width, height, opts) {
    if (!opts || !opts.text || !Number.isFinite(opts.px) || !Number.isFinite(opts.py)) return;
    if (opts.px < -36 || opts.px > width + 36 || opts.py < -36 || opts.py > height + 36) return;

    const rawText = String(opts.text).trim();
    if (!rawText) return;
    const displayText = rawText.length > 16 ? `${rawText.slice(0, 15)}…` : rawText;

    const tc = getThemeColors();
    const color = opts.color || getDefaultPlotColor();
    const isActive = opts.isActive !== false;
    const isVector = Boolean(opts.isVector);
    const isShortSymbol = rawText.length <= 6 && !/\s/.test(rawText);
    const font = isShortSymbol
      ? '700 italic 16px "KaTeX_Main", "Times New Roman", Georgia, serif'
      : '700 13.5px "Inter", system-ui, -apple-system, sans-serif';

    ctx.save();
    ctx.font = font;
    const textW = ctx.measureText(displayText).width;
    const padX = isShortSymbol ? 4 : 5;
    const boxW = Math.max(18, Math.ceil(textW + padX * 2));
    const boxH = isVector ? 22 : 20;

    const placer = opts.fixedRelative ? placeFixedLabelBox : placeNonOverlappingLabelBox;
    const placed = placer(width, height, opts.px, opts.py, boxW, boxH, {
      align: opts.align || "right",
      valign: opts.valign || "above",
      anchorRadius: opts.anchorRadius !== undefined ? opts.anchorRadius : 7,
      skipRegisterLabel: Boolean(opts.skipRegisterLabel),
      gap: opts.gap,
      offsetX: opts.offsetX,
      offsetY: opts.offsetY,
      radialUx: opts.radialUx,
      radialUy: opts.radialUy,
      pinAlign: opts.pinAlign,
      pinValign: opts.pinValign
    });

    const midY = placed.ly + boxH / 2;
    const textCenterX = placed.lx + boxW / 2;
    const textY = midY - (isVector ? 1.5 : 0);

    ctx.globalAlpha = isActive ? 1 : 0.88;
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    // Soft background cutout halo so the unboxed letter reads cleanly over gridlines and curves
    ctx.strokeStyle = tc.pointHalo;
    ctx.lineWidth = 4.5;
    ctx.strokeText(displayText, textCenterX, textY);

    ctx.fillStyle = color;
    ctx.fillText(displayText, textCenterX, textY);

    if (isVector) {
      const lineHalfW = Math.max(5, textW / 2 + 0.5);
      const lineY = Math.floor(midY + 7.5) + 0.5;
      ctx.beginPath();
      ctx.moveTo(textCenterX - lineHalfW, lineY);
      ctx.lineTo(textCenterX + lineHalfW, lineY);
      ctx.strokeStyle = tc.pointHalo;
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(textCenterX - lineHalfW, lineY);
      ctx.lineTo(textCenterX + lineHalfW, lineY);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.65;
      ctx.stroke();
    }

    ctx.restore();
  }

  function renderContinuousAngleArc(ctx, width, height, opts) {
    if (!opts || !Number.isFinite(opts.pivotPx) || !Number.isFinite(opts.pivotPy)) return;
    const tc = getThemeColors();
    const color = opts.color || getDefaultPlotColor();
    const rad = Number.isFinite(opts.rad) ? opts.rad : 0;
    const pivotPx = opts.pivotPx;
    const pivotPy = opts.pivotPy;
    const arcR = Number.isFinite(opts.arcRadius) ? opts.arcRadius : 28;
    const utils = window.LabCore && window.LabCore.utils;
    const twoPi = 2 * Math.PI;
    const absRad = Math.abs(rad);
    const fullTurns = Math.floor((absRad + 1e-4) / twoPi);
    const rem = absRad % twoPi;
    let arcRad = 0;
    let extraTurns = 0;
    if (absRad >= 1e-4) {
      if (Math.abs(rem) < 1e-4 || Math.abs(rem - twoPi) < 1e-4) {
        arcRad = rad > 0 ? twoPi : -twoPi;
        extraTurns = Math.max(0, fullTurns - 1);
      } else {
        const normPos = utils && utils.normalizeRad ? utils.normalizeRad(rad) : (rad % twoPi + twoPi) % twoPi;
        const normNeg = utils && utils.normalizeRad ? utils.normalizeRad(-rad) : ((-rad) % twoPi + twoPi) % twoPi;
        arcRad = rad > 0 ? normPos : -normNeg;
        extraTurns = fullTurns;
      }
    }

    ctx.save();
    if (opts.drawRefRay !== false) {
      const refLen = Number.isFinite(opts.refLength) ? opts.refLength : arcR + 14;
      ctx.strokeStyle = color;
      ctx.globalAlpha = opts.refAlpha !== undefined ? opts.refAlpha : 0.42;
      ctx.lineWidth = 1.25;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(pivotPx, pivotPy);
      ctx.lineTo(pivotPx + refLen, pivotPy);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (Number.isFinite(opts.targetPx) && Number.isFinite(opts.targetPy)) {
      ctx.strokeStyle = color;
      ctx.globalAlpha = opts.rayAlpha !== undefined ? opts.rayAlpha : 0.72;
      ctx.lineWidth = opts.rayWidth !== undefined ? opts.rayWidth : 1.75;
      ctx.beginPath();
      ctx.moveTo(pivotPx, pivotPy);
      ctx.lineTo(opts.targetPx, opts.targetPy);
      ctx.stroke();
    }

    if (Math.abs(arcRad) > 1e-4 || extraTurns > 0) {
      if (Math.abs(arcRad) > 1e-4) {
        ctx.beginPath();
        ctx.moveTo(pivotPx, pivotPy);
        ctx.arc(pivotPx, pivotPy, arcR, 0, -arcRad, arcRad > 0);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.globalAlpha = opts.fillAlpha !== undefined ? opts.fillAlpha : (tc.isLight ? 0.12 : 0.16);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(pivotPx, pivotPy, arcR, 0, -arcRad, arcRad > 0);
        ctx.strokeStyle = color;
        ctx.globalAlpha = opts.strokeAlpha !== undefined ? opts.strokeAlpha : 0.88;
        ctx.lineWidth = opts.arcWidth !== undefined ? opts.arcWidth : 1.9;
        ctx.stroke();
      }

      const ringCount = Math.min(3, extraTurns);
      for (let tIdx = 1; tIdx <= ringCount; tIdx++) {
        ctx.beginPath();
        ctx.arc(pivotPx, pivotPy, arcR + tIdx * 4.5, 0, twoPi);
        ctx.strokeStyle = color;
        ctx.globalAlpha = Math.max(0.24, 0.5 - tIdx * 0.09);
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }

      if (opts.arrow !== false && (Math.abs(arcRad) >= 0.18 || extraTurns > 0)) {
        const tipAngle = Math.abs(arcRad) >= 0.18 ? arcRad : (rad >= 0 ? 0.01 : -0.01);
        const tipX = pivotPx + arcR * Math.cos(tipAngle);
        const tipY = pivotPy - arcR * Math.sin(tipAngle);
        const dir = rad >= 0 ? 1 : -1;
        const tx = dir * (-Math.sin(tipAngle));
        const ty = dir * (-Math.cos(tipAngle));
        const tangentAngle = Math.atan2(ty, tx);
        const arrowLen = 6.8;
        const wingAngle = 0.5;
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.92;
        ctx.lineWidth = 1.85;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(tipX - arrowLen * Math.cos(tangentAngle - wingAngle), tipY - arrowLen * Math.sin(tangentAngle - wingAngle));
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(tipX - arrowLen * Math.cos(tangentAngle + wingAngle), tipY - arrowLen * Math.sin(tangentAngle + wingAngle));
        ctx.stroke();
      }
    }
    ctx.restore();

    if (opts.labelTokens && annotationVisibility.showLabels) {
      const midRad = absRad < 0.12 ? 0.28 : (Math.abs(arcRad) >= twoPi - 1e-4 ? (rad >= 0 ? Math.PI / 4 : -Math.PI / 4) : arcRad / 2);
      const labelDist = arcR + Math.min(3, extraTurns) * 4.5 + 16;
      const lx = pivotPx + Math.cos(midRad) * labelDist;
      const ly = pivotPy - Math.sin(midRad) * labelDist;
      drawTokenBadge(ctx, width, height, lx, ly, opts.labelTokens, color, {
        align: Math.cos(midRad) >= -0.2 ? "right" : "left",
        valign: Math.sin(midRad) >= 0 ? "above" : "below",
        anchorRadius: 4
      });
    }
  }

  const curveAnchorCache = new Map();

  function serializeAnchorParams(params) {
    if (!params || typeof params !== "object") return "";
    const keys = Object.keys(params);
    let out = "";
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (k.charCodeAt(0) === 95 || k === "plotColor") continue;
      const v = params[k];
      if (typeof v === "number" || typeof v === "string" || typeof v === "boolean") {
        out += `${k}=${v};`;
      }
    }
    return out;
  }

  function findCurveSignAnchor(topic, params, width, height, view, options) {
    if (!topic || typeof topic.evaluateAtX !== "function" || width <= 0 || height <= 0) {
      return null;
    }
    const opts = options || {};
    const { scale, cx, cy } = getCoordinateMetrics(width, height, view);
    const minPx = 44;
    const maxPx = Math.max(minPx + 20, width - 44);
    const tabIdx = Number.isFinite(opts.tabIndex) ? opts.tabIndex : 0;
    const targetFracs = [0.22, 0.78, 0.36, 0.64, 0.5, 0.86];
    const targetPx = minPx + (maxPx - minPx) * targetFracs[Math.abs(tabIdx) % targetFracs.length];
    const hasTracker = Number.isFinite(opts.trackerX);
    const trackerPx = hasTracker ? cx + opts.trackerX * scale : NaN;
    const trackerPy = Number.isFinite(opts.trackerY) ? cy - opts.trackerY * scale : NaN;

    const lastLabel = placedLabelBoxes.length > 0 ? placedLabelBoxes[placedLabelBoxes.length - 1] : null;
    const lastAnc = placedAnchorCircles.length > 0 ? placedAnchorCircles[placedAnchorCircles.length - 1] : null;
    const hudLen = hudAvoidRects.length;
    const hudLast = hudLen > 0 ? hudAvoidRects[hudLen - 1] : null;
    const cacheKey = `${topic.id || ""}|${tabIdx}|${width}x${height}|${scale}|${cx}|${cy}|${hasTracker ? `${opts.trackerX}:${opts.trackerY}` : "n"}|L${placedLabelBoxes.length}:${lastLabel ? `${Math.round(lastLabel.x)},${Math.round(lastLabel.y)}` : ""}|A${placedAnchorCircles.length}:${lastAnc ? `${Math.round(lastAnc.px)},${Math.round(lastAnc.py)}` : ""}|H${hudLen}:${hudLast ? `${Math.round(hudLast.w)},${Math.round(hudLast.h)}` : ""}|${serializeAnchorParams(params)}`;
    if (curveAnchorCache.has(cacheKey)) {
      return curveAnchorCache.get(cacheKey);
    }

    const steps = 72;
    let best = null;

    for (let i = 0; i <= steps; i++) {
      const px = minPx + ((maxPx - minPx) * i) / steps;
      const x = (px - cx) / scale;
      if (!isValidCurveX(topic, x, params)) continue;
      const y = topic.evaluateAtX(x, params);
      if (!Number.isFinite(y)) continue;
      const py = cy - y * scale;
      if (!Number.isFinite(py) || py < 36 || py > height - 30) continue;

      const dxWorld = 6 / Math.max(scale, 1);
      let slope = 0;
      let continuousNeighbors = 0;
      const xPrev = x - dxWorld;
      const xNext = x + dxWorld;
      let yPrevVal = NaN;
      if (isValidCurveX(topic, xPrev, params) && sameContinuousBranch(topic, params, xPrev, x)) {
        const yPrev = topic.evaluateAtX(xPrev, params);
        if (Number.isFinite(yPrev)) {
          yPrevVal = yPrev;
          slope = (y - yPrev) / dxWorld;
          continuousNeighbors++;
        }
      }
      if (isValidCurveX(topic, xNext, params) && sameContinuousBranch(topic, params, x, xNext)) {
        const yNext = topic.evaluateAtX(xNext, params);
        if (Number.isFinite(yNext)) {
          slope = continuousNeighbors > 0
            ? (yNext - yPrevVal) / (2 * dxWorld)
            : (yNext - y) / dxWorld;
          continuousNeighbors++;
        }
      }

      const pyRatio = Math.min(20, Math.abs(slope));
      let score = Math.abs(px - targetPx) * 0.45 + pyRatio * 18;
      if (continuousNeighbors < 2) score += 25;

      // Avoid tracker marker & pill
      if (Number.isFinite(trackerPx) && Number.isFinite(trackerPy)) {
        const dTracker = Math.hypot(px - trackerPx, py - trackerPy);
        if (dTracker < 64) {
          score += (64 - dTracker) * 24;
        }
      }

      // Avoid HUD rectangles
      const probeRect = { x: px - 22, y: py - 24, w: 44, h: 48 };
      for (let h = 0; h < hudAvoidRects.length; h++) {
        const area = rectIntersectionArea(probeRect, hudAvoidRects[h], 10);
        if (area > 0) {
          score += 500 + area * 12;
        }
      }

      // Avoid already placed labels and anchor circles (such as other tabs' signs/pills)
      for (let j = 0; j < placedLabelBoxes.length; j++) {
        const b = placedLabelBoxes[j];
        const bx = b.x + b.w / 2;
        const by = b.y + b.h / 2;
        const dBox = Math.hypot(px - bx, py - by);
        if (dBox < 56) {
          score += (56 - dBox) * 18;
        }
      }
      for (let k = 0; k < placedAnchorCircles.length; k++) {
        const a = placedAnchorCircles[k];
        const dAnc = Math.hypot(px - a.px, py - a.py);
        if (dAnc < 42) {
          score += (42 - dAnc) * 14;
        }
      }

      if (!best || score < best.score) {
        best = {
          px,
          py,
          slope,
          score,
          align: px > width * 0.72 ? "left" : px < width * 0.28 ? "right" : "center",
          valign: py < 68 ? "below" : (slope >= 0 ? "above" : "below")
        };
      }
    }

    if (curveAnchorCache.size >= 32) {
      const oldest = curveAnchorCache.keys().next().value;
      if (oldest !== undefined) curveAnchorCache.delete(oldest);
    }
    curveAnchorCache.set(cacheKey, best);
    return best;
  }

  function drawVectorArrow(ctx, x1, y1, x2, y2, color, headSize, minLenPx) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const minLen = minLenPx !== undefined ? minLenPx : 3;
    if (!Number.isFinite(len) || len < minLen) return false;
    const ux = dx / len;
    const uy = dy / len;
    const hs = Math.min(headSize || 9, len * 0.45);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2 - ux * hs * 0.55, y2 - uy * hs * 0.55);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - ux * hs - uy * hs * 0.48, y2 - uy * hs + ux * hs * 0.48);
    ctx.lineTo(x2 - ux * hs + uy * hs * 0.48, y2 - uy * hs - ux * hs * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return true;
  }

  function computePhysicsVectorLengthPx(mag, options) {
    if (!Number.isFinite(mag)) return 0;
    const opts = options || {};
    const absMag = Math.abs(mag);
    const minMag = opts.minMag !== undefined ? opts.minMag : 1e-4;
    if (absMag <= minMag) return 0;

    const zoom = opts.view && Number.isFinite(opts.view.zoom)
      ? Math.max(0.05, opts.view.zoom)
      : (Number.isFinite(opts.zoom) ? Math.max(0.05, opts.zoom) : 1);
    const baseScale = Number.isFinite(opts.baseScale) ? opts.baseScale : 10;
    const refZoom = Number.isFinite(opts.refZoom) && opts.refZoom > 0 ? opts.refZoom : 1;

    let len = absMag * baseScale * zoom;
    const minPx = opts.minPx !== undefined ? opts.minPx : 12;
    const baseMaxPx = opts.maxPx !== undefined ? opts.maxPx : 190;
    const zoomGrow = Math.max(1, Math.min(3.5, zoom / refZoom));
    const maxPx = baseMaxPx * zoomGrow;

    if (len < minPx) {
      const t = Math.max(0, Math.min(1, len / minPx));
      len = Math.max(6, minPx * (0.55 + 0.45 * t));
    }
    const knee = maxPx * 0.72;
    if (len > knee) {
      const excess = len - knee;
      const room = maxPx - knee;
      len = knee + (room * excess) / (room + excess);
    }
    return len;
  }

  function formatVectorValue(val, decimals) {
    const dec = decimals !== undefined ? decimals : 2;
    const eps = Math.pow(10, -dec) * 0.5;
    const clean = Math.abs(val) < eps ? 0 : val;
    if (window.formatLabFixed) {
      return window.formatLabFixed(clean, dec);
    }
    return Number(clean).toFixed(dec);
  }

  function renderSimulationVectorBadge(ctx, width, height, opts) {
    if (!opts || !opts.symbol) return;
    const x1 = opts.x1;
    const y1 = opts.y1;
    const x2 = opts.x2;
    const y2 = opts.y2;
    if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) return;
    if (x1 < -30 || x1 > width + 30 || y1 < -30 || y1 > height + 30) return;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const minArrowPx = opts.minArrowPx !== undefined ? opts.minArrowPx : 3;
    if (len < minArrowPx) return;

    const ux = dx / len;
    const uy = dy / len;
    const color = opts.color || getDefaultPlotColor();
    const symbol = String(opts.symbol);

    // Keep anchor on/near visible arrow tip even when arrow extends past canvas border
    let ax = x2 + ux * 4;
    let ay = y2 + uy * 4;
    const padEdge = 16;
    if (ax < padEdge || ax > width - padEdge || ay < padEdge || ay > height - padEdge) {
      let tMax = 1;
      if (Math.abs(dx) > 1e-6) {
        if (dx > 0) tMax = Math.min(tMax, (width - padEdge - x1) / dx);
        else tMax = Math.min(tMax, (padEdge - x1) / dx);
      }
      if (Math.abs(dy) > 1e-6) {
        if (dy > 0) tMax = Math.min(tMax, (height - padEdge - y1) / dy);
        else tMax = Math.min(tMax, (padEdge - y1) / dy);
      }
      const clampedT = Math.max(0.25, Math.min(1, tMax));
      ax = x1 + dx * clampedT;
      ay = y1 + dy * clampedT;
    }

    const align = opts.align || (ux >= 0 ? "right" : "left");
    const valign = opts.valign || (uy >= 0 ? "below" : "above");

    renderGraphNameSign(ctx, width, height, {
      px: ax,
      py: ay,
      text: symbol,
      color,
      isVector: true,
      isActive: opts.isActive !== false,
      fixedRelative: true,
      align,
      valign,
      anchorRadius: 2,
      gap: 2,
      radialUx: ux,
      radialUy: uy,
      pinAlign: opts.align,
      pinValign: opts.valign
    });
  }

  window.getCoordinateMetrics = getCoordinateMetrics;
  window.renderCoordinateGrid = renderCoordinateGrid;
  window.renderAsymptotes = renderAsymptotes;
  window.renderCurvePoint = renderCurvePoint;
  window.renderGraphNameSign = renderGraphNameSign;

  window.LabCore.canvas = {
    BASE_SCALE,
    MIN_ZOOM,
    MAX_ZOOM,
    ZOOM_STEP_FACTOR,
    MAX_SAFE_VIEW_OFFSET,
    clampOffset,
    getCoordinateMetrics,
    computeAutoFramedView,
    renderCoordinateGrid,
    renderAsymptotes,
    renderCurvePoint,
    renderHoverCurvePoint,
    renderKeyMarker,
    renderMovingObjectLabel,
    renderGraphNameSign,
    renderContinuousAngleArc,
    findCurveSignAnchor,
    findClosestCurvePoint,
    projectDragToCurve,
    setPointHitTargetsMap,
    setTrackerFractionsMap,
    getPointHitTargetsMap: () => activeHitTargets,
    clearPlacedLabels,
    registerAnchorCircle,
    setHudAvoidRects,
    setAnnotationVisibility,
    getAnnotationVisibility,
    setDetailVisibility,
    isDetailChecked,
    isDetailVisible,
    drawVectorArrow,
    computePhysicsVectorLengthPx,
    renderSimulationVectorBadge,
    placeFixedLabelBox,
    placeNonOverlappingLabelBox,
    getPlacedLabels: () => placedLabelBoxes.slice(),
    getWavePixelStep,
    measureRichBadgeText,
    fillRichBadgeText,
    hasStackedFractionToken,
    measureTokenBadge,
    fillTokenBadge,
    drawTokenBadge,
    getNicePiGridStep,
    formatPiTick,
    getGridSteps
  };
  Object.defineProperty(window.LabCore.canvas, "DEFAULT_PLOT_COLOR", {
    enumerable: true,
    get: getDefaultPlotColor
  });
})();
