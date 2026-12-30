(function () {
  const MAX_PER_LANE = 16;
  const TILT_ANGLES = {
    balanced: 0,
    slight: (8 * Math.PI) / 180,
    medium: (15 * Math.PI) / 180,
    very: (22 * Math.PI) / 180
  };
  const MAX_TILT_RAD = TILT_ANGLES.very;
  const TILT_DURATION = 0.34;
  const CLICK_DRAG_THRESHOLD = 6;
  const DOUBLE_CLICK_MS = 350;
  const FULL_FLASH_MS = 950;

  const SHAPE_DEFS = [
    { key: "circle", paramId: "wCircle", defaultWeight: 1 },
    { key: "triangle", paramId: "wTriangle", defaultWeight: 2 },
    { key: "square", paramId: "wSquare", defaultWeight: 3 },
    { key: "hexagon", paramId: "wHexagon", defaultWeight: 5 }
  ];

  const SHAPE_MAP = SHAPE_DEFS.reduce((acc, def) => {
    acc[def.key] = def;
    return acc;
  }, {});

  function tr(key, vars, fallback) {
    if (typeof window.t === "function") {
      const val = window.t(key, vars);
      if (val && val !== key) return val;
    }
    if (fallback) {
      return String(fallback).replace(/\{(\w+)\}/g, (_, k) =>
        vars && vars[k] !== undefined ? String(vars[k]) : `{${k}}`
      );
    }
    return key;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getWeight(params, shapeKey) {
    const def = SHAPE_MAP[shapeKey];
    if (!def) return 1;
    const raw = params && Number(params[def.paramId]);
    if (!Number.isFinite(raw) || raw <= 0) return def.defaultWeight;
    return raw;
  }

  function makeWeight(type, negative) {
    return { type, negative: Boolean(negative) };
  }

  function normWeight(entry) {
    if (entry && typeof entry === "object") {
      return { type: entry.type, negative: Boolean(entry.negative) };
    }
    return { type: String(entry || "circle"), negative: false };
  }

  function isTrayNegated(state, shapeKey) {
    return Boolean(state && state.trayNegated && state.trayNegated[shapeKey]);
  }

  function hasAnyNegated(state) {
    if (!state) return false;
    if (state.trayNegated) {
      for (let i = 0; i < SHAPE_DEFS.length; i++) {
        if (state.trayNegated[SHAPE_DEFS[i].key]) return true;
      }
    }
    if (Array.isArray(state.leftPlate)) {
      for (let i = 0; i < state.leftPlate.length; i++) {
        if (state.leftPlate[i] && state.leftPlate[i].negative) return true;
      }
    }
    if (Array.isArray(state.rightPlate)) {
      for (let i = 0; i < state.rightPlate.length; i++) {
        if (state.rightPlate[i] && state.rightPlate[i].negative) return true;
      }
    }
    return false;
  }

  function getItemSignedWeight(params, item) {
    const w = normWeight(item);
    const mag = getWeight(params, w.type);
    return w.negative ? -mag : mag;
  }

  function getSignedWeight(params, state, shapeKey) {
    const mag = getWeight(params, shapeKey);
    return isTrayNegated(state, shapeKey) ? -mag : mag;
  }

  function fmtNum(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return "0";
    const clean = Math.round(n * 100) / 100;
    return Object.is(clean, -0) ? "0" : String(clean);
  }

  function groupPlateItems(plate) {
    const map = {};
    SHAPE_DEFS.forEach((def) => {
      map[def.key] = { pos: 0, neg: 0 };
    });
    if (Array.isArray(plate)) {
      for (let i = 0; i < plate.length; i++) {
        const w = normWeight(plate[i]);
        if (map[w.type]) {
          if (w.negative) map[w.type].neg++;
          else map[w.type].pos++;
        }
      }
    }
    const groups = [];
    SHAPE_DEFS.forEach((def) => {
      if (map[def.key].pos > 0) groups.push({ key: def.key, negative: false, count: map[def.key].pos });
      if (map[def.key].neg > 0) groups.push({ key: def.key, negative: true, count: map[def.key].neg });
    });
    return groups;
  }

  function calcPlateTotal(plate, params) {
    if (!Array.isArray(plate)) return 0;
    let total = 0;
    for (let i = 0; i < plate.length; i++) {
      total += getItemSignedWeight(params, plate[i]);
    }
    return Math.round(total * 1000) / 1000;
  }

  function countLane(plate, isNeg) {
    if (!Array.isArray(plate)) return 0;
    const wantNeg = Boolean(isNeg);
    let n = 0;
    for (let i = 0; i < plate.length; i++) {
      if (Boolean(normWeight(plate[i]).negative) === wantNeg) n++;
    }
    return n;
  }

  function getLaneItems(plate, isNeg, excludeIndex) {
    const out = [];
    if (!Array.isArray(plate)) return out;
    const wantNeg = Boolean(isNeg);
    for (let i = 0; i < plate.length; i++) {
      if (i === excludeIndex) continue;
      const w = normWeight(plate[i]);
      if (w.negative === wantNeg) {
        out.push({ origIndex: i, type: w.type, negative: w.negative });
      }
    }
    return out;
  }

  function lanePosToPlateInsertIndex(plate, isNeg, laneInsertPos, excludeIndex) {
    const wantNeg = Boolean(isNeg);
    const filtered = [];
    const laneIndices = [];
    for (let i = 0; i < plate.length; i++) {
      if (i === excludeIndex) continue;
      const w = normWeight(plate[i]);
      if (w.negative === wantNeg) {
        laneIndices.push(filtered.length);
      }
      filtered.push(w);
    }
    if (laneIndices.length === 0) return filtered.length;
    if (laneInsertPos <= 0) return laneIndices[0];
    if (laneInsertPos >= laneIndices.length) return laneIndices[laneIndices.length - 1] + 1;
    return laneIndices[laneInsertPos];
  }

  function computeSeverity(leftKg, rightKg) {
    const eps = 1e-6;
    if (Math.abs(leftKg - rightKg) <= eps) {
      return {
        rel: "=",
        level: "balanced",
        side: null,
        diff: 0,
        pct: 0,
        ratio: 1,
        angleRad: 0
      };
    }

    const side = leftKg > rightKg ? "left" : "right";
    const rel = side === "left" ? ">" : "<";
    const sign = side === "left" ? -1 : 1;
    const heavier = Math.max(leftKg, rightKg);
    const lighter = Math.min(leftKg, rightKg);
    const diff = Math.round((heavier - lighter) * 1000) / 1000;

    // Mixed signs or one side at zero: full tilt without misleading negative percentage
    if ((lighter <= eps && heavier >= -eps) || (lighter < -eps && heavier > eps)) {
      return {
        rel,
        level: "very",
        side,
        diff,
        pct: null,
        ratio: null,
        angleRad: sign * TILT_ANGLES.very
      };
    }

    // Both sides strictly negative: compare difference against smaller magnitude
    if (heavier < -eps) {
      const minMag = Math.min(Math.abs(leftKg), Math.abs(rightKg));
      const pct = (diff / minMag) * 100;
      const level = pct <= 50 + eps ? "slight" : (pct <= 100 + eps ? "medium" : "very");
      return {
        rel,
        level,
        side,
        diff,
        pct: null,
        ratio: null,
        angleRad: sign * TILT_ANGLES[level]
      };
    }

    const pct = ((heavier - lighter) / lighter) * 100;
    const ratio = heavier / lighter;
    let level;
    if (pct <= 50 + eps) {
      level = "slight";
    } else if (pct <= 100 + eps) {
      level = "medium";
    } else {
      level = "very";
    }

    return {
      rel,
      level,
      side,
      diff,
      pct,
      ratio,
      angleRad: sign * TILT_ANGLES[level]
    };
  }

  function formatSeverityMetric(sev) {
    if (!sev || sev.level === "balanced" || sev.pct === null) return "";
    if (sev.pct > 100 + 1e-6) {
      return `×${fmtNum(sev.ratio)}`;
    }
    return `+${Math.round(sev.pct)}%`;
  }

  function getSeverityText(sev) {
    if (!sev || sev.level === "balanced") {
      return tr("topics.balance-scale.statusBalanced", null, "Balanced (=)");
    }
    const sideLabel = sev.side === "left"
      ? tr("topics.balance-scale.leftPlate", null, "Left")
      : tr("topics.balance-scale.rightPlate", null, "Right");
    const levelLabel = sev.level === "slight"
      ? tr("topics.balance-scale.severitySlight", null, "Slightly heavier")
      : sev.level === "medium"
        ? tr("topics.balance-scale.severityMedium", null, "Moderately heavier")
        : tr("topics.balance-scale.severityVery", null, "Much heavier");
    return `${sideLabel} · ${levelLabel} (${sev.rel})`;
  }

  function glowEquals(a, b) {
    if (!a || !b) return false;
    for (let i = 0; i < 4; i++) {
      if (Math.abs(a[i] - b[i]) > 0.002) return false;
    }
    return true;
  }

  function lerpGlow(a, b, t) {
    return [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
      a[3] + (b[3] - a[3]) * t
    ];
  }

  function readThemePalette() {
    const isLight = document.documentElement.dataset.theme === "light";
    const styles = getComputedStyle(document.documentElement);
    const v = (name, fb) => (styles.getPropertyValue(name) || "").trim() || fb;

    const shapes = isLight
      ? {
          circle: { fill: "#0369a1", stroke: "#0c4a6e", highlight: "#38bdf8", text: "#ffffff" },
          triangle: { fill: "#b45309", stroke: "#78350f", highlight: "#fbbf24", text: "#ffffff" },
          square: { fill: "#047857", stroke: "#064e3b", highlight: "#34d399", text: "#ffffff" },
          hexagon: { fill: "#be123c", stroke: "#881337", highlight: "#fb7185", text: "#ffffff" }
        }
      : {
          circle: { fill: "#38bdf8", stroke: "#0284c7", highlight: "#bae6fd", text: "#041926" },
          triangle: { fill: "#fbbf24", stroke: "#d97706", highlight: "#fef08a", text: "#241600" },
          square: { fill: "#34d399", stroke: "#059669", highlight: "#a7f3d0", text: "#042217" },
          hexagon: { fill: "#fb7185", stroke: "#e11d48", highlight: "#fecdd3", text: "#28050d" }
        };

    const voidShapes = isLight
      ? {
          circle: { core: "#000000", fill: "#0a0a0f", stroke: "#0284c7", rim: "#0ea5e9", glowEdge: "#7dd3fc", text: "#0a0a0f", thumbText: "#e0f2fe", wisp: "rgba(6, 4, 14, 0.72)", aura: "rgba(18, 8, 38, 0.34)" },
          triangle: { core: "#000000", fill: "#0a0a0f", stroke: "#d97706", rim: "#f59e0b", glowEdge: "#fde68a", text: "#0a0a0f", thumbText: "#fef3c7", wisp: "rgba(10, 4, 2, 0.74)", aura: "rgba(28, 12, 6, 0.34)" },
          square: { core: "#000000", fill: "#0a0a0f", stroke: "#059669", rim: "#10b981", glowEdge: "#a7f3d0", text: "#0a0a0f", thumbText: "#d1fae5", wisp: "rgba(2, 8, 6, 0.74)", aura: "rgba(8, 22, 18, 0.34)" },
          hexagon: { core: "#000000", fill: "#0a0a0f", stroke: "#e11d48", rim: "#f43f5e", glowEdge: "#fecdd3", text: "#0a0a0f", thumbText: "#ffe4e6", wisp: "rgba(10, 2, 8, 0.76)", aura: "rgba(32, 6, 18, 0.36)" }
        }
      : {
          circle: { core: "#000000", fill: "#0a0a0f", stroke: "#0284c7", rim: "#38bdf8", glowEdge: "#bae6fd", text: "#0a0a0f", thumbText: "#e0f2fe", wisp: "rgba(0, 0, 0, 0.92)", aura: "rgba(24, 12, 54, 0.45)" },
          triangle: { core: "#000000", fill: "#0a0a0f", stroke: "#d97706", rim: "#fbbf24", glowEdge: "#fef08a", text: "#0a0a0f", thumbText: "#fef3c7", wisp: "rgba(0, 0, 0, 0.92)", aura: "rgba(36, 16, 8, 0.45)" },
          square: { core: "#000000", fill: "#0a0a0f", stroke: "#059669", rim: "#34d399", glowEdge: "#a7f3d0", text: "#0a0a0f", thumbText: "#d1fae5", wisp: "rgba(0, 0, 0, 0.92)", aura: "rgba(8, 28, 22, 0.45)" },
          hexagon: { core: "#000000", fill: "#0a0a0f", stroke: "#e11d48", rim: "#fb7185", glowEdge: "#fecdd3", text: "#0a0a0f", thumbText: "#ffe4e6", wisp: "rgba(0, 0, 0, 0.94)", aura: "rgba(42, 8, 26, 0.48)" }
        };

    const severity = isLight
      ? {
          balanced: { accent: "#059669", text: "#047857", glow: [5, 150, 105, 0.14] },
          slight: { accent: "#ca8a04", text: "#a16207", glow: [234, 179, 8, 0.18] },
          medium: { accent: "#ea580c", text: "#c2410c", glow: [249, 115, 22, 0.17] },
          very: { accent: "#dc2626", text: "#b91c1c", glow: [220, 38, 38, 0.16] }
        }
      : {
          balanced: { accent: "#2ceaa3", text: "#2ceaa3", glow: [44, 234, 163, 0.22] },
          slight: { accent: "#facc15", text: "#facc15", glow: [250, 204, 21, 0.2] },
          medium: { accent: "#fb923c", text: "#fb923c", glow: [251, 146, 60, 0.22] },
          very: { accent: "#f87171", text: "#f87171", glow: [248, 113, 113, 0.24] }
        };

    return {
      isLight,
      bg: v("--canvas-bg", isLight ? "#fcf9f0" : "#060919"),
      surface: v("--surface", isLight ? "#fffdf7" : "#121a3d"),
      surfaceAlt: v("--surface-alt", isLight ? "#ede2cc" : "#1b2654"),
      border: v("--border", isLight ? "#d4c3a3" : "#2e3f7f"),
      text: v("--text", isLight ? "#1c162e" : "#eef4ff"),
      textMuted: v("--text-muted", isLight ? "#594e73" : "#9eb0e0"),
      primary: v("--primary", isLight ? "#1d4ed8" : "#00e5ff"),
      primarySoft: v("--primary-soft", isLight ? "rgba(29, 78, 216, 0.14)" : "rgba(0, 229, 255, 0.18)"),
      accent: v("--accent", isLight ? "#0d9488" : "#ffb703"),
      success: v("--success", isLight ? "#059669" : "#2ceaa3"),
      danger: v("--danger", isLight ? "#e11d48" : "#ff4d6d"),
      metalBase: isLight ? "#475569" : "#64748b",
      metalLight: isLight ? "#94a3b8" : "#cbd5e1",
      metalDark: isLight ? "#334155" : "#334155",
      beamFill: isLight ? "#334155" : "#94a3b8",
      beamStroke: isLight ? "#1e293b" : "#e2e8f0",
      panFill: isLight ? "#e2e8f0" : "#1e293b",
      panStroke: isLight ? "#475569" : "#94a3b8",
      panInner: isLight ? "#cbd5e1" : "#334155",
      cableStroke: isLight ? "#64748b" : "#94a3b8",
      shapes,
      voidShapes,
      severity
    };
  }

  function syncTargetState(state, params, immediate, paletteArg) {
    if (!state) return null;
    const palette = paletteArg || readThemePalette();
    const leftKg = calcPlateTotal(state.leftPlate, params);
    const rightKg = calcPlateTotal(state.rightPlate, params);
    const sev = computeSeverity(leftKg, rightKg);
    const nextAngle = sev.angleRad;
    const nextGlow = palette.severity[sev.level].glow.slice();
    const themeChanged = state.lastThemeIsLight !== null && state.lastThemeIsLight !== palette.isLight;

    state.level = sev.level;
    state.lastThemeIsLight = palette.isLight;

    if (immediate || !state.currentGlow) {
      state.currentAngle = nextAngle;
      state.startAngle = nextAngle;
      state.targetAngle = nextAngle;
      state.currentGlow = nextGlow.slice();
      state.startGlow = nextGlow.slice();
      state.targetGlow = nextGlow.slice();
      state.animElapsed = TILT_DURATION;
      state.animDuration = TILT_DURATION;
      return sev;
    }

    if (themeChanged) {
      state.currentGlow = nextGlow.slice();
      state.startGlow = nextGlow.slice();
      state.targetGlow = nextGlow.slice();
    }

    const angleChanged = Math.abs(nextAngle - state.targetAngle) > 1e-5;
    const glowChanged = !glowEquals(nextGlow, state.targetGlow);
    if (angleChanged || glowChanged) {
      state.startAngle = state.currentAngle;
      state.targetAngle = nextAngle;
      state.startGlow = state.currentGlow.slice();
      state.targetGlow = nextGlow.slice();
      state.animElapsed = 0;
      state.animDuration = TILT_DURATION;
    }
    return sev;
  }

  function validateSelection(state) {
    if (!state || !state.selected) return;
    const sel = state.selected;
    if (sel.source === "left" || sel.source === "right") {
      const arr = sel.source === "left" ? state.leftPlate : state.rightPlate;
      if (!arr || sel.index < 0 || sel.index >= arr.length) {
        state.selected = null;
        return;
      }
      const entry = normWeight(arr[sel.index]);
      if (entry.type !== sel.type || entry.negative !== Boolean(sel.negative)) {
        state.selected = null;
      }
    }
  }

  function renderShapeIconSvg(type, palette, label, negative) {
    const table = negative ? (palette && palette.voidShapes) : (palette && palette.shapes);
    const style = (table && table[type]) || {
      fill: negative ? "#000000" : "#38bdf8",
      stroke: negative ? "#38bdf8" : "#0284c7",
      rim: "#38bdf8"
    };
    const safeLabel = escapeHtml(label || type);
    const isLight = Boolean(palette && palette.isLight);
    const gradId = `void-grad-${type}-${isLight ? "l" : "d"}`;
    const fill = negative ? `url(#${gradId})` : escapeHtml(style.fill);
    const stroke = escapeHtml(negative ? (style.rim || style.stroke) : style.stroke);
    const strokeW = negative ? "1.9" : "1.8";
    const cls = negative ? `scale-shape-icon is-negative is-void-${escapeHtml(type)}` : "scale-shape-icon";
    const gradCy = type === "triangle" ? (negative ? "38%" : "62%") : "50%";
    const defs = negative
      ? `<defs><radialGradient id="${gradId}" cx="50%" cy="${gradCy}" r="${type === "triangle" ? "48%" : "52%"}"><stop offset="0%" stop-color="#ffffff"/><stop offset="10%" stop-color="#e4e4ea"/><stop offset="28%" stop-color="#52525e"/><stop offset="50%" stop-color="#14141a"/><stop offset="70%" stop-color="#000000"/><stop offset="100%" stop-color="#000000"/></radialGradient></defs>`
      : "";
    let inner;
    if (type === "circle") {
      inner = `<circle cx="10" cy="10" r="7.8" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" />`;
    } else if (type === "triangle") {
      const pts = negative ? "1.6,2.8 18.4,2.8 10,17.8" : "10,2.2 18.4,17.2 1.6,17.2";
      inner = `<polygon points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" stroke-linejoin="round" />`;
    } else if (type === "square") {
      inner = `<rect x="2.6" y="2.6" width="14.8" height="14.8" rx="3" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" />`;
    } else {
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i;
        pts.push(`${(10 + Math.cos(ang) * 8.2).toFixed(2)},${(10 + Math.sin(ang) * 8.2).toFixed(2)}`);
      }
      inner = `<polygon points="${pts.join(" ")}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" stroke-linejoin="round" />`;
    }
    return `<svg class="${cls}" viewBox="0 0 20 20" width="15" height="15" role="img" aria-label="${safeLabel}"><title>${safeLabel}</title>${defs}${inner}</svg>`;
  }

  function formatShapeSummarySideHTML(plate, palette) {
    const groups = groupPlateItems(plate);
    const parts = [];
    const negTag = tr("topics.balance-scale.negativeTag", null, "negative");
    groups.forEach((grp) => {
      const n = grp.count;
      const neg = grp.negative;
      const word = n === 1
        ? tr(`topics.balance-scale.shapes.${grp.key}.one`, null, grp.key)
        : tr(`topics.balance-scale.shapes.${grp.key}.many`, null, `${grp.key}s`);
      const aria = neg ? `${word} (${negTag})` : word;
      const tooltip = escapeHtml(neg ? `${n} ${word} (${negTag})` : `${n} ${word}`);
      parts.push(
        `<span class="scale-shape-term" title="${tooltip}"><span class="scale-shape-count">${n}</span>${renderShapeIconSvg(grp.key, palette, aria, neg)}</span>`
      );
    });
    if (parts.length === 0) {
      return `<span class="scale-shape-empty">${escapeHtml(tr("topics.balance-scale.empty", null, "Empty"))}</span>`;
    }
    return parts.join(`<span class="scale-shape-op">+</span>`);
  }

  function formatNumericSideText(plate, params) {
    const groups = groupPlateItems(plate);
    const parts = [];
    groups.forEach((grp) => {
      const mag = getWeight(params, grp.key);
      const w = grp.negative ? -mag : mag;
      const wStr = w < 0 ? `(${fmtNum(w)})` : fmtNum(w);
      parts.push(`${grp.count}·${wStr}`);
    });
    return parts.length > 0 ? parts.join(" + ") : "0";
  }

  function formatNumericSideLatex(plate, params) {
    const groups = groupPlateItems(plate);
    const parts = [];
    groups.forEach((grp) => {
      const mag = getWeight(params, grp.key);
      const w = grp.negative ? -mag : mag;
      const wStr = w < 0 ? `(${fmtNum(w)})` : fmtNum(w);
      parts.push(`${grp.count}{\\cdot}${wStr}`);
    });
    return parts.length > 0 ? parts.join(" + ") : "0";
  }

  function traceShapePath(ctx, type, cx, cy, r, inverted) {
    ctx.beginPath();
    if (type === "circle") {
      ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2);
    } else if (type === "triangle") {
      const halfW = r * 0.98;
      if (inverted) {
        const topY = cy - r * 0.78;
        const botY = cy + r * 0.94;
        ctx.moveTo(cx - halfW, topY);
        ctx.lineTo(cx + halfW, topY);
        ctx.lineTo(cx, botY);
      } else {
        const topY = cy - r * 0.94;
        const botY = cy + r * 0.78;
        ctx.moveTo(cx, topY);
        ctx.lineTo(cx + halfW, botY);
        ctx.lineTo(cx - halfW, botY);
      }
      ctx.closePath();
    } else if (type === "square") {
      const s = r * 0.86;
      const rad = Math.max(3, r * 0.16);
      const x = cx - s;
      const y = cy - s;
      const w = s * 2;
      const h = s * 2;
      ctx.moveTo(x + rad, y);
      ctx.lineTo(x + w - rad, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
      ctx.lineTo(x + w, y + h - rad);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
      ctx.lineTo(x + rad, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
      ctx.lineTo(x, y + rad);
      ctx.quadraticCurveTo(x, y, x + rad, y);
      ctx.closePath();
    } else {
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i;
        const px = cx + Math.cos(ang) * r * 0.95;
        const py = cy + Math.sin(ang) * r * 0.95;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }
  }

  // Offscreen startup sprite cache (keyed by theme + DPR) eliminates per-frame shadowBlur,
  // radial gradient creation, and 24-vertex trigonometry spike loops.
  const SPRITE_SHAPE_R = 40;
  const SPRITE_SHAPE_PAD = 36;
  const SPRITE_SHAPE_SIZE = (SPRITE_SHAPE_R + SPRITE_SHAPE_PAD) * 2;
  const SPRITE_AURA_R = 44;
  const SPRITE_AURA_SIZE = Math.ceil(SPRITE_AURA_R * 2.38) * 2;
  const VOID_FRAME_MS = 33; // ~30 FPS ambient void aura pacing when nothing else moves
  let spriteCache = null;

  function createOffscreen(logicalSize, dpr) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.ceil(logicalSize * dpr));
    c.height = Math.max(1, Math.ceil(logicalSize * dpr));
    const octx = c.getContext("2d");
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { canvas: c, ctx: octx, size: logicalSize, half: logicalSize * 0.5 };
  }

  function bakeSpikyRing(dpr, isLight, innerLayer) {
    const off = createOffscreen(SPRITE_AURA_SIZE, dpr);
    const octx = off.ctx;
    const cx = off.half;
    const cy = off.half;
    const r = SPRITE_AURA_R;
    const innerR = r * 0.62;
    const rayCount = 12;

    octx.beginPath();
    for (let i = 0; i < rayCount; i++) {
      const ang = (Math.PI * 2 * (i + (innerLayer ? 0.5 : 0))) / rayCount;
      const wave = 0.5 + 0.5 * Math.sin(i * (innerLayer ? 1.7 : 2.1) + (innerLayer ? 0.8 : 0.2));
      const len = r * (innerLayer ? (1.14 + 0.36 * wave) : (1.38 + 0.60 * wave));
      const halfSpread = (innerLayer ? 0.12 : 0.16) + (innerLayer ? 0.05 : 0.07) * (1 - wave);
      octx.moveTo(cx + Math.cos(ang - halfSpread) * innerR, cy + Math.sin(ang - halfSpread) * innerR);
      octx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
      octx.lineTo(cx + Math.cos(ang + halfSpread) * innerR, cy + Math.sin(ang + halfSpread) * innerR);
      octx.closePath();
    }
    octx.fillStyle = innerLayer
      ? (isLight ? "rgba(0, 0, 0, 0.46)" : "rgba(0, 0, 0, 0.78)")
      : (isLight ? "rgba(6, 2, 14, 0.28)" : "rgba(0, 0, 0, 0.48)");
    octx.fill();
    return off;
  }

  function ensureSpriteCache(palette) {
    const rawDpr = (typeof window !== "undefined" && window.devicePixelRatio) || 1;
    const dpr = Math.min(2.5, Math.max(1, Math.round(rawDpr * 2) / 2));
    const key = `${palette.isLight ? "light" : "dark"}:${dpr}`;
    if (spriteCache && spriteCache.key === key) return spriteCache;

    const positive = {};
    const voids = {};
    const voidHalos = {};
    const r = SPRITE_SHAPE_R;

    SHAPE_DEFS.forEach((def) => {
      const type = def.key;
      const posStyle = palette.shapes[type] || palette.shapes.circle;
      const voidStyle = palette.voidShapes[type] || palette.voidShapes.circle;

      // 1. Positive shape body stamp (soft drop shadow + fill + stroke + top sheen)
      const pOff = createOffscreen(SPRITE_SHAPE_SIZE, dpr);
      const pCtx = pOff.ctx;
      const pc = pOff.half;
      pCtx.save();
      pCtx.shadowColor = palette.isLight ? "rgba(15, 23, 42, 0.28)" : "rgba(2, 6, 23, 0.65)";
      pCtx.shadowBlur = 7;
      pCtx.shadowOffsetY = 3.5;
      traceShapePath(pCtx, type, pc, pc, r, false);
      pCtx.fillStyle = posStyle.fill;
      pCtx.fill();
      pCtx.restore();

      traceShapePath(pCtx, type, pc, pc, r, false);
      pCtx.lineWidth = 2.0;
      pCtx.strokeStyle = posStyle.stroke;
      pCtx.stroke();

      pCtx.save();
      traceShapePath(pCtx, type, pc, pc, r * 0.86, false);
      pCtx.clip();
      const sheenGrad = pCtx.createLinearGradient(pc, pc - r, pc, pc + r * 0.2);
      sheenGrad.addColorStop(0, "rgba(255, 255, 255, 0.28)");
      sheenGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
      pCtx.fillStyle = sheenGrad;
      pCtx.fillRect(pc - r, pc - r, r * 2, r * 1.2);
      pCtx.restore();
      positive[type] = pOff;

      // 2. Void shape body stamp (drop shadow + tight white pinpoint to black + double rim glow)
      const vOff = createOffscreen(SPRITE_SHAPE_SIZE, dpr);
      const vCtx = vOff.ctx;
      const vc = vOff.half;
      const isInvertedTri = type === "triangle";
      vCtx.save();
      vCtx.shadowColor = "rgba(0, 0, 0, 0.9)";
      vCtx.shadowBlur = 16;
      vCtx.shadowOffsetY = 3.5;
      traceShapePath(vCtx, type, vc, vc, r, isInvertedTri);
      const gradCenterY = vc + (isInvertedTri ? -r * 0.21 : 0);
      const gradR = isInvertedTri ? r * 0.82 : (type === "square" ? r * 0.98 : r * 0.94);
      const coreGrad = vCtx.createRadialGradient(vc, gradCenterY, 0, vc, gradCenterY, gradR);
      coreGrad.addColorStop(0, "#ffffff");
      coreGrad.addColorStop(0.08, "#ececf2");
      coreGrad.addColorStop(0.24, "#5c5c68");
      coreGrad.addColorStop(0.45, "#15151c");
      coreGrad.addColorStop(0.66, "#000000");
      coreGrad.addColorStop(1, "#000000");
      vCtx.fillStyle = coreGrad;
      vCtx.fill();
      vCtx.restore();

      // Double-layered luminous rim glow baked once (zero runtime shadowBlur!)
      traceShapePath(vCtx, type, vc, vc, r, isInvertedTri);
      vCtx.save();
      vCtx.shadowColor = voidStyle.rim;
      vCtx.shadowBlur = 22;
      vCtx.lineWidth = 2.8;
      vCtx.strokeStyle = voidStyle.rim;
      vCtx.stroke();
      vCtx.shadowColor = voidStyle.rim;
      vCtx.shadowBlur = 10;
      vCtx.lineWidth = 1.7;
      vCtx.strokeStyle = voidStyle.glowEdge || voidStyle.rim;
      vCtx.stroke();
      vCtx.restore();
      voids[type] = vOff;

      // 3. Void radial darkness halo stamp per shape color
      const hOff = createOffscreen(SPRITE_AURA_SIZE, dpr);
      const hCtx = hOff.ctx;
      const hc = hOff.half;
      const outerR = SPRITE_AURA_R * 2.15;
      const auraGrad = hCtx.createRadialGradient(hc, hc, SPRITE_AURA_R * 0.2, hc, hc, outerR);
      if (palette.isLight) {
        auraGrad.addColorStop(0, "rgba(0, 0, 0, 0.90)");
        auraGrad.addColorStop(0.38, "rgba(5, 2, 12, 0.68)");
        auraGrad.addColorStop(0.66, voidStyle.aura);
        auraGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      } else {
        auraGrad.addColorStop(0, "rgba(0, 0, 0, 0.98)");
        auraGrad.addColorStop(0.46, "rgba(1, 0, 6, 0.88)");
        auraGrad.addColorStop(0.74, voidStyle.aura);
        auraGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      }
      hCtx.beginPath();
      hCtx.arc(hc, hc, outerR, 0, Math.PI * 2);
      hCtx.fillStyle = auraGrad;
      hCtx.fill();
      voidHalos[type] = hOff;
    });

    spriteCache = {
      key,
      positive,
      voids,
      voidHalos,
      voidSpikes: {
        outer: bakeSpikyRing(dpr, palette.isLight, false),
        inner: bakeSpikyRing(dpr, palette.isLight, true)
      }
    };
    return spriteCache;
  }

  function drawVoidAura(ctx, cx, cy, sr, voidStyle, palette, phase, type) {
    const cache = ensureSpriteCache(palette);
    const isLight = palette.isLight;
    const pulse = Math.sin(phase);
    const breathe = 1 + pulse * 0.09;
    const baseScale = sr / SPRITE_AURA_R;
    const haloScale = baseScale * breathe;
    const haloDrawSize = SPRITE_AURA_SIZE * haloScale;
    const spikeDrawSize = SPRITE_AURA_SIZE * baseScale * (1 + pulse * 0.04);
    const baseRot = phase * 0.22;

    ctx.save();
    // 1. Pre-rendered blackness radial halo blit
    const halo = cache.voidHalos[type] || cache.voidHalos.circle;
    ctx.drawImage(halo.canvas, cx - haloDrawSize * 0.5, cy - haloDrawSize * 0.5, haloDrawSize, haloDrawSize);

    // 2. Two counter-rotating pre-rendered spiky ring stamps (zero trig loops)
    ctx.translate(cx, cy);
    ctx.save();
    ctx.rotate(baseRot);
    ctx.drawImage(cache.voidSpikes.outer.canvas, -spikeDrawSize * 0.5, -spikeDrawSize * 0.5, spikeDrawSize, spikeDrawSize);
    ctx.restore();

    ctx.save();
    ctx.rotate(-baseRot * 0.7);
    ctx.drawImage(cache.voidSpikes.inner.canvas, -spikeDrawSize * 0.5, -spikeDrawSize * 0.5, spikeDrawSize, spikeDrawSize);
    ctx.restore();

    // 3. Lightweight expanding event-horizon ripple ring (no gradient or blur)
    const rippleProgress = ((phase / (Math.PI * 2)) % 1 + 1) % 1;
    const rippleR = sr * (1.06 + rippleProgress * 0.76);
    const rippleAlpha = (1 - rippleProgress) * (isLight ? 0.36 : 0.45);
    ctx.beginPath();
    ctx.arc(0, 0, rippleR, 0, Math.PI * 2);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = isLight
      ? `rgba(6, 2, 14, ${rippleAlpha.toFixed(3)})`
      : `rgba(0, 0, 0, ${(rippleAlpha * 1.45).toFixed(3)})`;
    ctx.stroke();

    if (!isLight) {
      ctx.beginPath();
      ctx.arc(0, 0, rippleR + 1.3, 0, Math.PI * 2);
      ctx.lineWidth = 0.9;
      ctx.globalAlpha = rippleAlpha * 0.58;
      ctx.strokeStyle = voidStyle.rim;
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawWeightShape(ctx, type, cx, cy, r, weightVal, palette, opts) {
    const o = opts || {};
    const isNeg = Boolean(o.negative || weightVal < 0);
    const style = isNeg
      ? (palette.voidShapes[type] || palette.voidShapes.circle)
      : (palette.shapes[type] || palette.shapes.circle);
    const scale = o.scale || 1;
    const sr = r * scale;
    const cache = ensureSpriteCache(palette);

    ctx.save();
    if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;

    // Radiating blackness behind negative-mass shapes (skipped when pre-rendered behind plate slab)
    if (isNeg && !o.skipAura) {
      drawVoidAura(ctx, cx, cy, sr, style, palette, o.voidPhase || 0, type);
    }

    // Selection halo behind the shape (at most 1 selected shape at a time)
    if (o.selected) {
      ctx.save();
      traceShapePath(ctx, type, cx, cy, sr + 5.5, isNeg);
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = isNeg ? style.rim : palette.primary;
      ctx.shadowColor = isNeg ? style.rim : palette.primary;
      ctx.shadowBlur = palette.isLight ? 6 : 10;
      ctx.stroke();
      ctx.restore();
    }

    // Fast cached bitmap stamp (positive body or pre-blurred void shape)
    const stamp = isNeg ? (cache.voids[type] || cache.voids.circle) : (cache.positive[type] || cache.positive.circle);
    const drawScale = sr / SPRITE_SHAPE_R;
    const drawSize = SPRITE_SHAPE_SIZE * drawScale;
    ctx.drawImage(stamp.canvas, cx - drawSize * 0.5, cy - drawSize * 0.5, drawSize, drawSize);

    // Lightweight crisp rim emphasis when hovered or selected (zero heavy blur)
    if (o.selected || o.hovered) {
      traceShapePath(ctx, type, cx, cy, sr, isNeg);
      if (isNeg) {
        ctx.lineWidth = o.selected ? 2.0 : 1.5;
        ctx.strokeStyle = o.selected ? "#ffffff" : (style.glowEdge || style.rim);
        ctx.stroke();
      } else {
        ctx.lineWidth = o.selected ? 2.6 : 2.3;
        ctx.strokeStyle = palette.text;
        ctx.stroke();
      }
    }

    // Weight label in kg centered cleanly inside each silhouette
    const labelYOffset = type === "triangle" ? sr * (isNeg ? -0.24 : 0.26) : 0.5;
    const weightStr = fmtNum(weightVal);
    const showUnit = sr >= 18 && weightStr.length <= 3 && (!isNeg || sr >= 21);
    const fullText = showUnit ? `${weightStr} kg` : weightStr;
    const fontScale = fullText.length >= 6 ? 0.31 : (fullText.length === 5 ? 0.35 : 0.43);
    const fontSize = showUnit
      ? Math.max(8, Math.min(13, Math.round(sr * fontScale)))
      : Math.max(9, Math.min(13, Math.round(sr * (weightStr.length >= 3 ? 0.48 : 0.56))));
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (isNeg) {
      ctx.lineJoin = "round";
      ctx.lineWidth = Math.max(2.2, fontSize * 0.24);
      ctx.strokeStyle = "rgba(0, 0, 0, 0.92)";
      ctx.strokeText(fullText, cx, cy + labelYOffset);
      ctx.fillStyle = "#f8fafc";
    } else {
      ctx.fillStyle = style.text;
    }
    ctx.fillText(fullText, cx, cy + labelYOffset);

    ctx.restore();
  }

  function roundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function computePlateMetrics(pan, count, isNeg) {
    const safeCount = Math.max(1, count);
    const isNarrow = pan.w < 138;
    const baseCols = isNarrow ? 3 : 4;
    const maxCols = isNarrow ? 5 : 6;
    const cols = safeCount <= baseCols ? baseCols : Math.min(maxCols, safeCount);
    const gap = pan.isCompact ? 3 : 4;
    const usableW = pan.w * 0.90;
    const maxSizeByBaseW = (usableW - (baseCols - 1) * gap) / baseCols;
    const rowsNeeded = Math.max(1, Math.ceil(safeCount / cols));
    const maxSizeByH = pan.isCompact
      ? (rowsNeeded >= 3 ? 19 : (rowsNeeded === 2 ? 23 : 29))
      : (rowsNeeded >= 4 ? 28 : (rowsNeeded === 3 ? 34 : 40));
    const minSize = pan.isCompact ? 18 : 22;
    let rowStepFactor = pan.isCompact ? 0.82 : 0.86;
    let size = Math.max(minSize, Math.min(maxSizeByH, Math.floor(Math.min(maxSizeByBaseW, maxSizeByH))));

    // Tighten the lower (negative) lane smoothly so multi-row stacks stay clear of the bottom hint
    if (isNeg && pan.zoneBottom !== undefined) {
      const availBelow = Math.max(20, pan.zoneBottom - (pan.y + pan.depth));
      rowStepFactor = pan.isCompact ? 0.72 : (rowsNeeded >= 3 ? 0.74 : 0.80);
      const heightFactor = 0.92 + (rowsNeeded - 1) * rowStepFactor;
      const fitSize = Math.floor(availBelow / heightFactor);
      if (fitSize < size) {
        const lowerFloor = pan.isCompact ? 14 : 16;
        size = Math.max(lowerFloor, fitSize);
      }
    }

    const naturalStep = size + gap;
    const nonOverlapW = (cols - 1) * naturalStep + size;
    const colStep = cols > 1 && nonOverlapW > usableW
      ? Math.max(size * 0.56, (usableW - size) / (cols - 1))
      : naturalStep;

    const r = size * 0.5;
    const rowStep = size * rowStepFactor;
    return { cols, gap, colStep, size, r, rowStep };
  }

  function getSlotPosition(pan, slotIdx, totalSlots, metrics, type, isNeg) {
    const { cols, colStep, size, r, rowStep } = metrics;
    const row = Math.floor(slotIdx / cols);
    const colInRow = slotIdx % cols;
    const itemsInThisRow = Math.min(cols, totalSlots - row * cols);
    const rowW = (itemsInThisRow - 1) * colStep + size;
    const startX = pan.cx - rowW * 0.5 + r;
    const cx = startX + colInRow * colStep;
    let cy;
    if (isNeg) {
      // Negative void weights sit with their flat horizontal side flush underneath the plate slab
      const topOffset = type === "triangle" ? r * 0.78 : (type === "square" ? r * 0.86 : (type === "hexagon" ? r * 0.82 : r * 0.91));
      cy = pan.y + pan.depth + topOffset + row * rowStep;
    } else {
      const baseOffset = type === "triangle" ? r * 0.78 : (type === "square" ? r * 0.86 : (type === "hexagon" ? r * 0.82 : r * 0.91));
      cy = pan.y - baseOffset - row * rowStep;
    }
    return { cx, cy, row, colInRow, r, size };
  }

  function computeLaneInsertPos(laneItems, pan, shapeX, shapeY, isNeg) {
    const remCount = laneItems.length;
    if (remCount === 0) return 0;

    const metrics = computePlateMetrics(pan, remCount, isNeg);
    const numRows = Math.ceil(remCount / metrics.cols);

    if (isNeg) {
      const bottomRowCenterY = pan.y + pan.depth + metrics.r * 0.88 + (numRows - 1) * metrics.rowStep;
      if (shapeY > bottomRowCenterY + metrics.rowStep * 0.65) {
        return remCount;
      }
      let chosenRow = 0;
      let bestDist = Infinity;
      for (let r = 0; r < numRows; r++) {
        const rowCenterY = pan.y + pan.depth + metrics.r * 0.88 + r * metrics.rowStep;
        const dist = Math.abs(shapeY - rowCenterY);
        if (dist < bestDist) {
          bestDist = dist;
          chosenRow = r;
        }
      }
      const rowStart = chosenRow * metrics.cols;
      const rowEnd = Math.min(remCount, rowStart + metrics.cols);
      for (let i = rowStart; i < rowEnd; i++) {
        const pos = getSlotPosition(pan, i, remCount, metrics, laneItems[i].type, true);
        if (shapeX < pos.cx) return i;
      }
      return rowEnd;
    }

    const topRowCenterY = pan.y - metrics.r * 0.86 - (numRows - 1) * metrics.rowStep;
    if (shapeY < topRowCenterY - metrics.rowStep * 0.65) {
      return remCount;
    }
    let chosenRow = 0;
    let bestDist = Infinity;
    for (let r = 0; r < numRows; r++) {
      const rowCenterY = pan.y - metrics.r * 0.86 - r * metrics.rowStep;
      const dist = Math.abs(shapeY - rowCenterY);
      if (dist < bestDist) {
        bestDist = dist;
        chosenRow = r;
      }
    }
    const rowStart = chosenRow * metrics.cols;
    const rowEnd = Math.min(remCount, rowStart + metrics.cols);
    for (let i = rowStart; i < rowEnd; i++) {
      const pos = getSlotPosition(pan, i, remCount, metrics, laneItems[i].type, false);
      if (shapeX < pos.cx) return i;
    }
    return rowEnd;
  }

  function computeInsertIndex(plate, pan, shapeX, shapeY, isNeg, excludeIndex) {
    const laneItems = getLaneItems(plate, isNeg, excludeIndex);
    const lanePos = computeLaneInsertPos(laneItems, pan, shapeX, shapeY, isNeg);
    return lanePosToPlateInsertIndex(plate, isNeg, lanePos, excludeIndex);
  }

  function computeLayout(width, height, state) {
    // Vertical shape tray along the left edge of the canvas
    const trayPad = 14;
    const trayW = width < 460
      ? Math.min(112, Math.max(92, Math.round(width * 0.26)))
      : Math.min(148, Math.max(118, Math.round(width * 0.19)));
    const trayX = trayPad;
    const trayY = trayPad;
    const trayH = Math.max(260, height - trayPad * 2);

    // Remaining stage area to the right of the tray
    const stageX = trayX + trayW + 12;
    const stageW = Math.max(200, width - stageX - trayPad);
    const cx = stageX + stageW * 0.5;

    const isCompact = height < 380;
    const panW = Math.min(186, Math.max(86, stageW * 0.31));
    const maxBeamByWidth = Math.max(76, Math.floor(stageW * 0.5 - panW * 0.5 - 14));
    const beamHalf = Math.min(220, maxBeamByWidth);
    const panDepth = isCompact ? 24 : 30;

    // Hang balanced plates ~65% down from pivot toward base across all aspect ratios,
    // including wide-short canvases where beam tilt is large relative to height.
    // End hinges sit far outside the centered top status pill, so pivotY only needs
    // minimal edge clearance at max upward tilt.
    const baseY = height - 46;
    const bottomLimit = isCompact ? baseY - 4 : baseY - 12;
    const maxVerticalTilt = beamHalf * Math.sin(MAX_TILT_RAD);
    const pivotY = Math.max(isCompact ? 80 : 88, Math.ceil(36 + maxVerticalTilt));
    const lowestHingeY = pivotY + maxVerticalTilt;
    const standSpan = Math.max(120, bottomLimit - pivotY);
    const targetDrop = Math.floor(standSpan * 0.65);
    const minBelowAtMaxTilt = isCompact ? 16 : (standSpan < 380 ? 20 : 44);
    const maxSafeDrop = Math.max(60, Math.floor(bottomLimit - panDepth - lowestHingeY - minBelowAtMaxTilt));
    const dropLen = Math.min(targetDrop, maxSafeDrop);

    const angle = state.currentAngle || 0;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    const leftHinge = { x: cx - beamHalf * cosA, y: pivotY - beamHalf * sinA };
    const rightHinge = { x: cx + beamHalf * cosA, y: pivotY + beamHalf * sinA };

    const makePan = (side, hinge) => {
      const y = hinge.y + dropLen;
      const topZoneY = Math.min(hinge.y - 4, pivotY - maxVerticalTilt + 6);
      const bottomZoneY = Math.max(y + panDepth + (isCompact ? 28 : 66), bottomLimit);
      return {
        side,
        hx: hinge.x,
        hy: hinge.y,
        cx: hinge.x,
        y,
        w: panW,
        depth: panDepth,
        isCompact,
        zoneTop: topZoneY,
        zoneBottom: Math.min(height - 28, bottomZoneY),
        dropRect: {
          x: side === "left" ? Math.max(stageX, hinge.x - panW * 0.58) : hinge.x - panW * 0.58,
          y: topZoneY,
          w: panW * 1.16,
          h: Math.max(120, Math.min(height - 28, bottomZoneY) - topZoneY)
        }
      };
    };

    const leftPan = makePan("left", leftHinge);
    const rightPan = makePan("right", rightHinge);

    // Place items in two independent lanes per side: positive above, negative below
    const placedItems = [];
    const gapSlots = { left: null, right: null };
    const drag = state.drag;
    const isActivelyDragging = Boolean(drag && drag.moved >= CLICK_DRAG_THRESHOLD);
    const dragIsNeg = Boolean(drag && drag.negative);

    const buildLaneItems = (plate, pan, isNeg) => {
      const isTargetLane = isActivelyDragging && state.hoverPlate === pan.side && dragIsNeg === isNeg;
      const isReorderingSame = drag && drag.source === pan.side && dragIsNeg === isNeg;
      const laneCount = countLane(plate, isNeg);
      const canAccept = laneCount < MAX_PER_LANE || isReorderingSame;
      const showPreview = isTargetLane && canAccept;
      const excludeIdx = isReorderingSame ? drag.index : -1;
      const laneItems = getLaneItems(plate, isNeg, excludeIdx);

      if (showPreview) {
        const laneInsertPos = computeLaneInsertPos(laneItems, pan, drag.x, drag.y, isNeg);
        const totalSlots = laneItems.length + 1;
        const metrics = computePlateMetrics(pan, totalSlots, isNeg);

        let ptr = 0;
        for (let slot = 0; slot < totalSlots; slot++) {
          if (slot === laneInsertPos) {
            const gPos = getSlotPosition(pan, slot, totalSlots, metrics, drag.type, isNeg);
            gapSlots[pan.side] = { cx: gPos.cx, cy: gPos.cy, r: gPos.r, type: drag.type, negative: isNeg };
          } else {
            const entry = laneItems[ptr++];
            const pos = getSlotPosition(pan, slot, totalSlots, metrics, entry.type, isNeg);
            placedItems.push({
              side: pan.side,
              index: entry.origIndex,
              type: entry.type,
              negative: entry.negative,
              cx: pos.cx,
              cy: pos.cy,
              r: pos.r
            });
          }
        }
        return;
      }

      if (laneItems.length === 0) return;
      const metrics = computePlateMetrics(pan, laneItems.length, isNeg);
      for (let i = 0; i < laneItems.length; i++) {
        const entry = laneItems[i];
        const pos = getSlotPosition(pan, i, laneItems.length, metrics, entry.type, isNeg);
        placedItems.push({
          side: pan.side,
          index: entry.origIndex,
          type: entry.type,
          negative: entry.negative,
          cx: pos.cx,
          cy: pos.cy,
          r: pos.r
        });
      }
    };

    const buildPlateItems = (plate, pan) => {
      buildLaneItems(plate, pan, false);
      buildLaneItems(plate, pan, true);
    };

    buildPlateItems(state.leftPlate, leftPan);
    buildPlateItems(state.rightPlate, rightPan);

    // Vertically stacked tray items inside the side panel with side-by-side +/− polarity switch
    const slotH = trayH / SHAPE_DEFS.length;
    const isCompactSlot = slotH < 84;
    const isNarrowTray = trayW < 114;
    const labelBottomPad = isCompactSlot ? 11 : 18;
    const labelReserve = isCompactSlot ? 20 : 28;
    const toggleW = isNarrowTray ? 20 : 24;
    const toggleH = isCompactSlot ? 34 : (isNarrowTray ? 40 : 46);
    const toggleRightPad = isNarrowTray ? 9 : 12;
    const shapeZoneW = trayW - toggleW - toggleRightPad - (isNarrowTray ? 6 : 8);
    const trayRadius = Math.max(
      14,
      Math.min(isCompactSlot ? 20 : 27, Math.min(shapeZoneW * 0.37, (slotH - labelReserve - 12) * 0.5))
    );
    const trayItems = SHAPE_DEFS.map((def, idx) => {
      const sy = trayY + slotH * idx;
      const shapeCenterY = sy + (slotH - labelReserve) * 0.52;
      const shapeCenterX = trayX + (isNarrowTray ? 6 : 8) + (shapeZoneW - (isNarrowTray ? 4 : 6)) * 0.5;
      const tx = trayX + trayW - toggleRightPad - toggleW;
      const ty = shapeCenterY - toggleH * 0.5;
      return {
        type: def.key,
        cx: shapeCenterX,
        cy: shapeCenterY,
        r: trayRadius,
        labelX: trayX + trayW * 0.5,
        labelY: sy + slotH - labelBottomPad,
        slotRect: { x: trayX + 6, y: sy + 5, w: trayW - 12, h: slotH - 10 },
        toggleRect: { x: tx, y: ty, w: toggleW, h: toggleH },
        toggleHitRect: { x: tx - 5, y: ty - 6, w: toggleW + 10, h: toggleH + 12 }
      };
    });

    return {
      cx,
      pivotY,
      baseY,
      beamHalf,
      dropLen,
      stageX,
      stageW,
      leftPan,
      rightPan,
      gapSlots,
      tray: { x: trayX, y: trayY, w: trayW, h: trayH },
      placedItems,
      trayItems
    };
  }

  function hitTestDropPlate(layout, x, y) {
    if (!layout) return null;
    const inRect = (r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    const inLeft = inRect(layout.leftPan.dropRect);
    const inRight = inRect(layout.rightPan.dropRect);
    if (inLeft && inRight) {
      return Math.abs(x - layout.leftPan.cx) <= Math.abs(x - layout.rightPan.cx) ? "left" : "right";
    }
    if (inLeft) return "left";
    if (inRight) return "right";
    return null;
  }

  function hitTestPlacedItem(layout, x, y, state) {
    if (!layout) return null;
    const sel = state && state.selected && state.selected.source !== "tray" ? state.selected : null;
    const hov = state && !state.drag && state.hoverItem && state.hoverItem.kind === "placed" ? state.hoverItem : null;
    const isElevated = (item) =>
      (sel && sel.source === item.side && sel.index === item.index) ||
      (hov && hov.side === item.side && hov.index === item.index);

    for (let i = layout.placedItems.length - 1; i >= 0; i--) {
      const item = layout.placedItems[i];
      if (!isElevated(item)) continue;
      if (Math.hypot(x - item.cx, y - item.cy) <= item.r * 1.15) {
        return item;
      }
    }
    for (let i = layout.placedItems.length - 1; i >= 0; i--) {
      const item = layout.placedItems[i];
      if (isElevated(item)) continue;
      if (Math.hypot(x - item.cx, y - item.cy) <= item.r * 1.15) {
        return item;
      }
    }
    return null;
  }

  function hitTestTrayToggle(layout, x, y) {
    if (!layout) return null;
    for (let i = 0; i < layout.trayItems.length; i++) {
      const item = layout.trayItems[i];
      const hr = item.toggleHitRect;
      if (hr && x >= hr.x && x <= hr.x + hr.w && y >= hr.y && y <= hr.y + hr.h) {
        return item;
      }
    }
    return null;
  }

  function hitTestTrayItem(layout, x, y) {
    if (!layout) return null;
    for (let i = 0; i < layout.trayItems.length; i++) {
      const item = layout.trayItems[i];
      const sr = item.slotRect;
      if (x >= sr.x && x <= sr.x + sr.w && y >= sr.y && y <= sr.y + sr.h) {
        return item;
      }
    }
    return null;
  }

  function drawStand(ctx, layout, palette) {
    const { cx, pivotY, baseY, stageW } = layout;

    // Ground shadow
    const baseW = (stageW || 420) < 260
      ? Math.max(58, Math.round((stageW || 240) * 0.24))
      : ((stageW || 420) < 300
        ? Math.max(76, Math.round((stageW || 260) * 0.28))
        : Math.min(184, Math.max(118, (stageW || 420) * 0.32)));
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 6, baseW * 0.58, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = palette.isLight ? "rgba(28, 22, 46, 0.12)" : "rgba(0, 0, 0, 0.42)";
    ctx.fill();
    ctx.restore();

    // Base plinth
    const baseH = 18;
    roundedRectPath(ctx, cx - baseW * 0.5, baseY - baseH * 0.5, baseW, baseH, 9);
    ctx.fillStyle = palette.metalDark;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = palette.metalLight;
    ctx.stroke();

    // Vertical pedestal column
    const colTopW = 14;
    const colBotW = 30;
    const colTopY = pivotY + 12;
    const colBotY = baseY - baseH * 0.5 + 1;
    ctx.beginPath();
    ctx.moveTo(cx - colTopW * 0.5, colTopY);
    ctx.lineTo(cx + colTopW * 0.5, colTopY);
    ctx.lineTo(cx + colBotW * 0.5, colBotY);
    ctx.lineTo(cx - colBotW * 0.5, colBotY);
    ctx.closePath();
    const colGrad = ctx.createLinearGradient(cx - 16, colTopY, cx + 16, colTopY);
    colGrad.addColorStop(0, palette.metalDark);
    colGrad.addColorStop(0.5, palette.metalBase);
    colGrad.addColorStop(1, palette.metalDark);
    ctx.fillStyle = colGrad;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = palette.metalLight;
    ctx.stroke();

    // Fulcrum triangle under pivot
    ctx.beginPath();
    ctx.moveTo(cx, pivotY - 2);
    ctx.lineTo(cx + 18, pivotY + 26);
    ctx.lineTo(cx - 18, pivotY + 26);
    ctx.closePath();
    ctx.fillStyle = palette.accent;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = palette.isLight ? "#0f172a" : "#0a0f26";
    ctx.stroke();
  }

  function drawBeamAndPivot(ctx, layout, angle, sev, palette) {
    const { cx, pivotY, beamHalf } = layout;
    const sevStyle = palette.severity[sev.level];

    ctx.save();
    ctx.translate(cx, pivotY);
    ctx.rotate(angle);

    // Beam bar
    const bh = 12;
    roundedRectPath(ctx, -beamHalf - 8, -bh * 0.5, (beamHalf + 8) * 2, bh, 6);
    const beamGrad = ctx.createLinearGradient(0, -bh * 0.5, 0, bh * 0.5);
    beamGrad.addColorStop(0, palette.metalLight);
    beamGrad.addColorStop(1, palette.beamFill);
    ctx.fillStyle = beamGrad;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = palette.beamStroke;
    ctx.stroke();

    // End hinge caps
    [-beamHalf, beamHalf].forEach((hx) => {
      ctx.beginPath();
      ctx.arc(hx, 0, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = palette.surface;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = palette.beamStroke;
      ctx.stroke();
    });

    ctx.restore();

    // Center pivot ring & crisp live relation badge (<, =, >) colored by severity
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, pivotY, 17, 0, Math.PI * 2);
    ctx.fillStyle = palette.surface;
    ctx.fill();
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = sevStyle.accent;
    ctx.stroke();

    ctx.font = `800 18px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = sevStyle.text;
    ctx.fillText(sev.rel, cx, pivotY + 0.5);
    ctx.restore();
  }

  function drawPanAndItems(ctx, pan, plate, params, state, layout, palette, targetMode, totalKg, isFull, flashLane, voidPhase) {
    // targetMode: "drag-hover" | "click-hover" | "click-ready" | null
    const { hx, hy, cx, y, w, depth } = pan;
    const showFullFlash = Boolean(flashLane);
    const labelText = pan.side === "left"
      ? tr("topics.balance-scale.leftPlate", null, "Left")
      : tr("topics.balance-scale.rightPlate", null, "Right");

    const showZone = Boolean(targetMode) || showFullFlash;
    if (showZone) {
      ctx.save();
      const zoneW = w + 18;
      const zoneY = pan.zoneTop !== undefined ? pan.zoneTop : (hy + 8);
      const zoneBottom = pan.zoneBottom !== undefined ? pan.zoneBottom : (y + depth + 64);
      const zoneH = Math.max(96, zoneBottom - zoneY);
      roundedRectPath(ctx, cx - zoneW * 0.5, zoneY, zoneW, zoneH, 14);
      const isStrong = targetMode === "drag-hover" || targetMode === "click-hover" || showFullFlash;
      const isError = (isFull && isStrong) || showFullFlash;

      if (isError) {
        ctx.fillStyle = palette.isLight ? "rgba(225, 29, 72, 0.1)" : "rgba(255, 77, 109, 0.14)";
        ctx.strokeStyle = palette.danger;
        ctx.lineWidth = 2.1;
      } else if (isStrong) {
        ctx.fillStyle = palette.primarySoft;
        ctx.strokeStyle = palette.primary;
        ctx.lineWidth = 2.1;
      } else {
        ctx.fillStyle = palette.isLight ? "rgba(29, 78, 216, 0.05)" : "rgba(0, 229, 255, 0.06)";
        ctx.strokeStyle = palette.isLight ? "rgba(29, 78, 216, 0.55)" : "rgba(0, 229, 255, 0.55)";
        ctx.lineWidth = 1.6;
      }
      ctx.fill();
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.restore();
    }

    // V-shaped suspension ropes attached to top outer corners of the double-sided plate
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(cx - w * 0.44, y + 1);
    ctx.moveTo(hx, hy);
    ctx.lineTo(cx + w * 0.44, y + 1);
    ctx.lineWidth = 2.3;
    ctx.strokeStyle = palette.cableStroke;
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.restore();

    const drag = state.drag;
    const hoverItem = state.hoverItem;
    const sel = state.selected;
    const items = layout.placedItems.filter((it) => it.side === pan.side);

    // Pre-render radiating void auras behind the plate slab so the summary label stays crisp
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item.negative) continue;
      const isDraggedOut = drag && drag.source === item.side && drag.index === item.index && drag.moved >= CLICK_DRAG_THRESHOLD;
      const voidStyle = palette.voidShapes[item.type] || palette.voidShapes.circle;
      ctx.save();
      if (isDraggedOut) ctx.globalAlpha = 0.25;
      drawVoidAura(ctx, item.cx, item.cy, item.r, voidStyle, palette, voidPhase, item.type);
      ctx.restore();
    }

    // Double-sided plate slab with embedded summary label
    const highlightPan = targetMode === "drag-hover" || targetMode === "click-hover" || showFullFlash;
    const panAccent = (isFull && highlightPan) || showFullFlash ? palette.danger : palette.primary;
    const slabR = pan.isCompact ? 6 : 8;

    ctx.save();
    roundedRectPath(ctx, cx - w * 0.5, y, w, depth, slabR);
    const slabGrad = ctx.createLinearGradient(0, y, 0, y + depth);
    if (palette.isLight) {
      slabGrad.addColorStop(0, "#f8fafc");
      slabGrad.addColorStop(0.5, "#e2e8f0");
      slabGrad.addColorStop(1, "#cbd5e1");
    } else {
      slabGrad.addColorStop(0, "#24325c");
      slabGrad.addColorStop(0.5, "#192447");
      slabGrad.addColorStop(1, "#121a35");
    }
    ctx.fillStyle = slabGrad;
    ctx.fill();
    ctx.lineWidth = highlightPan ? 2.2 : 1.7;
    ctx.strokeStyle = highlightPan ? panAccent : palette.panStroke;
    ctx.stroke();

    // Subtle top and bottom metallic rim highlights emphasizing double-sided contact surfaces
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.49, y + 0.5);
    ctx.lineTo(cx + w * 0.49, y + 0.5);
    ctx.moveTo(cx - w * 0.49, y + depth - 0.5);
    ctx.lineTo(cx + w * 0.49, y + depth - 0.5);
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.strokeStyle = highlightPan ? panAccent : palette.metalLight;
    ctx.stroke();

    // Side summary label printed inside the plate slab
    const totalStr = `${labelText}: ${fmtNum(totalKg)} kg`;
    const isNarrowPan = w < 108;
    const fontSize = isNarrowPan ? 10 : (pan.isCompact ? 11 : 12.5);
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.fillStyle = palette.text;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(totalStr, cx, y + depth * 0.5 + 0.5, w - 12);
    ctx.restore();

    // Draw live dashed gap preview marker in target lane (above for +, below for -)
    const gapSlot = layout.gapSlots && layout.gapSlots[pan.side];
    if (gapSlot) {
      ctx.save();
      traceShapePath(ctx, gapSlot.type, gapSlot.cx, gapSlot.cy, gapSlot.r * 0.94, Boolean(gapSlot.negative));
      ctx.fillStyle = palette.primarySoft;
      ctx.fill();
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = palette.primary;
      ctx.stroke();
      ctx.restore();
    }

    // Draw placed weights above (+) and flush underneath (-) the plate, elevating hovered/selected on top
    const elevatedItems = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const isItemHovered = !drag && hoverItem && hoverItem.kind === "placed" && hoverItem.side === item.side && hoverItem.index === item.index;
      const isSelected = Boolean(sel && sel.source === item.side && sel.index === item.index);
      if (isItemHovered || isSelected) {
        elevatedItems.push({ item, isItemHovered, isSelected });
        continue;
      }
      const isDraggedOut = drag && drag.source === item.side && drag.index === item.index && drag.moved >= CLICK_DRAG_THRESHOLD;
      const neg = Boolean(item.negative);
      const signedVal = getItemSignedWeight(params, item);
      drawWeightShape(ctx, item.type, item.cx, item.cy, item.r, signedVal, palette, {
        alpha: isDraggedOut ? 0.25 : 1,
        hovered: false,
        selected: false,
        shadow: !isDraggedOut,
        negative: neg,
        skipAura: neg,
        voidPhase
      });
    }
    for (let i = 0; i < elevatedItems.length; i++) {
      const { item, isItemHovered, isSelected } = elevatedItems[i];
      const isDraggedOut = drag && drag.source === item.side && drag.index === item.index && drag.moved >= CLICK_DRAG_THRESHOLD;
      const neg = Boolean(item.negative);
      const signedVal = getItemSignedWeight(params, item);
      drawWeightShape(ctx, item.type, item.cx, item.cy, item.r, signedVal, palette, {
        alpha: isDraggedOut ? 0.25 : 1,
        hovered: isItemHovered,
        selected: isSelected,
        shadow: !isDraggedOut,
        negative: neg,
        skipAura: neg,
        voidPhase
      });
    }

    // Full-lane warning when hovering/clicking a full destination lane
    if ((isFull && highlightPan) || showFullFlash) {
      const fullLane = flashLane || (drag ? (drag.negative ? "neg" : "pos") : (sel ? (sel.source === "tray" ? (isTrayNegated(state, sel.type) ? "neg" : "pos") : (sel.negative ? "neg" : "pos")) : "pos"));
      const fullTxt = fullLane === "neg"
        ? tr("topics.balance-scale.plateFullNeg", { n: MAX_PER_LANE }, `Max ${MAX_PER_LANE} negative weights`)
        : tr("topics.balance-scale.plateFullPos", { n: MAX_PER_LANE }, `Max ${MAX_PER_LANE} positive weights`);
      ctx.save();
      ctx.font = `600 11px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillStyle = palette.danger;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(fullTxt, cx, Math.max(22, (pan.zoneTop !== undefined ? pan.zoneTop : hy) - 2));
      ctx.restore();
    }
  }

  function drawPolaritySwitch(ctx, item, isNeg, isHovered, palette) {
    const trk = item.toggleRect;
    const voidStyle = palette.voidShapes[item.type] || palette.voidShapes.circle;
    const r = trk.w * 0.5;
    const thumbPad = 2.5;
    const thumbR = r - thumbPad;
    const topCy = trk.y + thumbPad + thumbR;
    const botCy = trk.y + trk.h - thumbPad - thumbR;
    const thumbCy = isNeg ? botCy : topCy;

    ctx.save();
    // Subtle dark aura behind negated switch
    if (isNeg) {
      ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
      ctx.shadowBlur = 10;
    }

    roundedRectPath(ctx, trk.x, trk.y, trk.w, trk.h, r);
    ctx.fillStyle = isNeg ? "#07040e" : palette.surfaceAlt;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = isHovered ? 2 : 1.3;
    ctx.strokeStyle = isNeg
      ? (isHovered ? (voidStyle.thumbText || "#f8fafc") : voidStyle.rim)
      : (isHovered ? palette.primary : palette.border);
    ctx.stroke();

    // Inactive polarity glyph on the opposite end of the track
    ctx.font = `700 ${trk.w < 22 ? 10 : 11}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isNeg ? "rgba(226, 232, 240, 0.48)" : palette.textMuted;
    ctx.fillText("+", trk.x + r, topCy + 0.3);
    ctx.fillStyle = isNeg ? voidStyle.rim : palette.textMuted;
    ctx.fillText("−", trk.x + r, botCy + 0.3);

    // Thumb circle
    ctx.beginPath();
    ctx.arc(trk.x + r, thumbCy, thumbR, 0, Math.PI * 2);
    if (isNeg) {
      ctx.fillStyle = "#04010a";
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = voidStyle.rim;
      ctx.stroke();
      ctx.fillStyle = voidStyle.thumbText || "#f8fafc";
    } else {
      ctx.fillStyle = palette.primary;
      ctx.fill();
      ctx.fillStyle = palette.isLight ? "#ffffff" : "#041824";
    }
    ctx.font = `800 ${trk.w < 22 ? 11 : 12.5}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.fillText(isNeg ? "−" : "+", trk.x + r, thumbCy + 0.5);

    ctx.restore();
  }

  function drawTray(ctx, layout, params, state, palette, voidPhase) {
    const { x, y, w, h } = layout.tray;

    ctx.save();
    roundedRectPath(ctx, x, y, w, h, 14);
    ctx.fillStyle = palette.surface;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = palette.border;
    ctx.stroke();

    // Clip radiating void aura cleanly within the tray panel bounds
    ctx.save();
    roundedRectPath(ctx, x + 1, y + 1, w - 2, h - 2, 13);
    ctx.clip();

    const hoverItem = state.hoverItem;
    const hoverToggle = state.hoverToggle;
    const drag = state.drag;
    const sel = state.selected;
    layout.trayItems.forEach((item, idx) => {
      const sr = item.slotRect;
      const isNeg = isTrayNegated(state, item.type);
      const voidStyle = palette.voidShapes[item.type] || palette.voidShapes.circle;
      const isHovered = !drag && !hoverToggle && hoverItem && hoverItem.kind === "tray" && hoverItem.type === item.type;
      const isSelected = Boolean(sel && sel.source === "tray" && sel.type === item.type);
      const isToggleHovered = !drag && hoverToggle === item.type;

      if (idx > 0) {
        ctx.beginPath();
        ctx.moveTo(x + 14, sr.y - 6);
        ctx.lineTo(x + w - 14, sr.y - 6);
        ctx.lineWidth = 1;
        ctx.strokeStyle = palette.isLight ? "rgba(212, 195, 163, 0.7)" : "rgba(46, 63, 127, 0.65)";
        ctx.stroke();
      }

      if (isSelected) {
        roundedRectPath(ctx, sr.x, sr.y, sr.w, sr.h, 10);
        ctx.fillStyle = isNeg ? "rgba(12, 6, 24, 0.34)" : palette.primarySoft;
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = isNeg ? voidStyle.rim : palette.primary;
        ctx.stroke();
      } else if (isHovered) {
        roundedRectPath(ctx, sr.x, sr.y, sr.w, sr.h, 10);
        ctx.fillStyle = isNeg ? "rgba(10, 4, 20, 0.22)" : palette.surfaceAlt;
        ctx.fill();
      }

      const wVal = getSignedWeight(params, state, item.type);
      drawWeightShape(ctx, item.type, item.cx, item.cy, item.r, wVal, palette, {
        hovered: isHovered,
        selected: isSelected,
        shadow: true,
        scale: isHovered || isSelected ? 1.07 : 1,
        negative: isNeg,
        voidPhase
      });

      drawPolaritySwitch(ctx, item, isNeg, isToggleHovered, palette);

      const label = tr(`topics.balance-scale.shapes.${item.type}.label`, null, item.type);
      ctx.font = `600 ${w < 110 ? 10.5 : 12}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = isSelected ? (isNeg ? voidStyle.rim : palette.primary) : palette.text;
      ctx.fillText(label, item.labelX !== undefined ? item.labelX : item.cx, item.labelY);
    });

    ctx.restore();
    ctx.restore();
  }

  function drawBottomHint(ctx, layout, height, palette) {
    const isNarrow = layout.stageW < 280;
    const hint = isNarrow
      ? tr("topics.balance-scale.trayHintShort", null, "+/− negative · Double-click removes")
      : tr(
          "topics.balance-scale.trayHint",
          null,
          "Click/drag to place · +/− switch flips mass negative · Double-click removes · Esc cancels"
        );
    ctx.save();
    ctx.font = `500 ${isNarrow ? 10.5 : 11}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    const maxW = Math.max(180, layout.stageW - 12);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = palette.textMuted;
    ctx.fillText(hint, layout.cx, height - 15, maxW);
    ctx.restore();
  }

  function drawStatusBadgeTop(ctx, layout, sev, palette) {
    const sevStyle = palette.severity[sev.level];
    const parts = [getSeverityText(sev)];
    if (sev.level !== "balanced") {
      const metric = formatSeverityMetric(sev);
      if (metric) parts.push(metric);
      const diff = fmtNum(sev.diff);
      parts.push(tr("topics.balance-scale.diffLabel", { diff }, `Δ = ${diff} kg`));
    }
    const full = parts.join("  ·  ");

    const maxPillW = Math.max(180, layout.stageW - 16);
    ctx.save();
    const fontSize = layout.stageW < 420 ? 11.5 : 13;
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    const textW = ctx.measureText(full).width;
    const pillW = Math.min(maxPillW, textW + 30);
    const pillH = 30;
    const pillX = layout.cx - pillW * 0.5;
    const pillY = 12;

    roundedRectPath(ctx, pillX, pillY, pillW, pillH, 15);
    ctx.fillStyle = palette.surface;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = sevStyle.accent;
    ctx.stroke();

    ctx.fillStyle = sevStyle.text;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(full, layout.cx, pillY + pillH * 0.5 + 0.5, pillW - 18);
    ctx.restore();
  }

  function buildTopicState() {
    const palette = readThemePalette();
    const baseGlow = palette.severity.balanced.glow.slice();
    return {
      leftPlate: [],
      rightPlate: [],
      trayNegated: { circle: false, triangle: false, square: false, hexagon: false },
      level: "balanced",
      currentAngle: 0,
      startAngle: 0,
      targetAngle: 0,
      currentGlow: baseGlow.slice(),
      startGlow: baseGlow.slice(),
      targetGlow: baseGlow.slice(),
      lastThemeIsLight: palette.isLight,
      animElapsed: TILT_DURATION,
      animDuration: TILT_DURATION,
      selected: null,
      lastTap: null,
      fullFlash: null,
      drag: null,
      hoverPlate: null,
      hoverItem: null,
      hoverToggle: null,
      layout: null
    };
  }

  function isFullFlashActive(state) {
    if (!state || !state.fullFlash) return false;
    return performance.now() - state.fullFlash.time < FULL_FLASH_MS;
  }

  window.registerTopic({
    id: "balance-scale",
    categoryKey: "categories.equations",
    category: "Mathematics · Equations",
    titleKey: "topics.balance-scale.title",
    title: "Balance Scale",
    descriptionKey: "topics.balance-scale.description",
    description:
      "Drag geometric weights onto the left and right plates, or click a shape and then a plate to place or move it. Drag a weight off or double-click it to remove it.",
    hideCanvasLegend: true,
    hidePlotColor: true,
    singleTabOnly: true,
    disableMultiTabs: true,
    sliders: SHAPE_DEFS.map((def) => ({
      id: def.paramId,
      labelKey: `topics.balance-scale.sliders.${def.paramId}`,
      label: def.key.charAt(0).toUpperCase() + def.key.slice(1) + " Weight",
      min: 1,
      max: 20,
      step: 1,
      strictMin: 0.1,
      default: def.defaultWeight,
      unit: "kg"
    })),

    init() {
      return buildTopicState();
    },

    onParamChange(params, state) {
      syncTargetState(state, params, false);
    },

    onReset(params, state, helpers) {
      if (!state) return;
      state.leftPlate = [];
      state.rightPlate = [];
      state.trayNegated = { circle: false, triangle: false, square: false, hexagon: false };
      state.selected = null;
      state.lastTap = null;
      state.fullFlash = null;
      state.drag = null;
      state.hoverPlate = null;
      state.hoverItem = null;
      state.hoverToggle = null;
      if (helpers && helpers.setCursor) helpers.setCursor("default");
      syncTargetState(state, params, false);
    },

    needsAnimationFrame(state) {
      if (!state) return false;
      if (typeof document !== "undefined" && document.hidden) return false;
      const animating =
        state.animElapsed < state.animDuration ||
        Math.abs(state.currentAngle - state.targetAngle) > 1e-4 ||
        !glowEquals(state.currentGlow, state.targetGlow);
      return animating || isFullFlashActive(state) || hasAnyNegated(state);
    },

    shouldRenderFrame(state, timestamp) {
      if (!state) return true;
      if (typeof document !== "undefined" && document.hidden) return false;
      const active =
        Boolean(state.drag) ||
        state.animElapsed < state.animDuration ||
        Math.abs(state.currentAngle - state.targetAngle) > 1e-4 ||
        !glowEquals(state.currentGlow, state.targetGlow) ||
        isFullFlashActive(state) ||
        !hasAnyNegated(state);
      if (active) return true;
      const now = Number.isFinite(timestamp) ? timestamp : performance.now();
      return !state.lastVoidTick || (now - state.lastVoidTick >= VOID_FRAME_MS);
    },

    getGenericFormulaLatex(params, context) {
      const state = context && context.simState;
      const leftPlate = state ? state.leftPlate : [];
      const rightPlate = state ? state.rightPlate : [];
      const leftKg = calcPlateTotal(leftPlate, params);
      const rightKg = calcPlateTotal(rightPlate, params);
      const sev = computeSeverity(leftKg, rightKg);
      const leftExpr = formatNumericSideLatex(leftPlate, params);
      const rightExpr = formatNumericSideLatex(rightPlate, params);
      return `${leftExpr} \\;${sev.rel}\\; ${rightExpr}`;
    },

    getFormulaLatex(params, context) {
      const state = context && context.simState;
      const leftPlate = state ? state.leftPlate : [];
      const rightPlate = state ? state.rightPlate : [];
      const leftKg = calcPlateTotal(leftPlate, params);
      const rightKg = calcPlateTotal(rightPlate, params);
      const sev = computeSeverity(leftKg, rightKg);
      const leftExpr = formatNumericSideLatex(leftPlate, params);
      const rightExpr = formatNumericSideLatex(rightPlate, params);
      return `${leftExpr} \\;${sev.rel}\\; ${rightExpr}`;
    },

    getLiveValuesHTML(params, state) {
      const palette = readThemePalette();
      const leftPlate = (state && state.leftPlate) || [];
      const rightPlate = (state && state.rightPlate) || [];
      const leftKg = calcPlateTotal(leftPlate, params);
      const rightKg = calcPlateTotal(rightPlate, params);
      const sev = computeSeverity(leftKg, rightKg);
      const diff = fmtNum(sev.diff);
      const metric = formatSeverityMetric(sev);

      const shapesHtml = `${formatShapeSummarySideHTML(leftPlate, palette)}<span class="scale-shape-rel">${escapeHtml(sev.rel)}</span>${formatShapeSummarySideHTML(rightPlate, palette)}`;
      const numericLine = `${formatNumericSideText(leftPlate, params)}  ${sev.rel}  ${formatNumericSideText(rightPlate, params)}`;
      const totalLine = `${fmtNum(leftKg)} kg  ${sev.rel}  ${fmtNum(rightKg)} kg`;

      const statusClass = `is-${sev.level}`;
      const statusText = getSeverityText(sev);
      const metricHtml = metric ? `<span class="scale-status-diff">${escapeHtml(metric)}</span>` : "";
      const diffHtml = sev.level === "balanced"
        ? ""
        : `<span class="scale-status-meta">${metricHtml}<span class="scale-status-diff">${escapeHtml(tr("topics.balance-scale.diffLabel", { diff }, `Δ = ${diff} kg`))}</span></span>`;

      return `
        <div class="scale-live-lines">
          <div class="scale-live-row">
            <span class="scale-live-label">${escapeHtml(tr("topics.balance-scale.lineShapesLabel", null, "Shapes"))}</span>
            <span class="scale-live-expr scale-shape-expr">${shapesHtml}</span>
          </div>
          <div class="scale-live-row">
            <span class="scale-live-label">${escapeHtml(tr("topics.balance-scale.lineNumericLabel", null, "Calculation"))}</span>
            <span class="scale-live-expr is-mono">${escapeHtml(numericLine)}</span>
          </div>
          <div class="scale-live-row is-total">
            <span class="scale-live-label">${escapeHtml(tr("topics.balance-scale.lineTotalLabel", null, "Total"))}</span>
            <span class="scale-live-expr is-mono">${escapeHtml(totalLine)}</span>
          </div>
        </div>
        <div class="scale-status-row ${statusClass}">
          <span class="scale-status-text">${escapeHtml(statusText)}</span>
          ${diffHtml}
        </div>
      `;
    },

    renderExtraControls(container, params, state, helpers) {
      const wrap = document.createElement("div");
      wrap.className = "scale-extra-controls";

      const clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.className = "btn scale-clear-btn";
      clearBtn.textContent = tr("topics.balance-scale.clearPlates", null, "Clear plates");
      const hasAny = state && (state.leftPlate.length > 0 || state.rightPlate.length > 0);
      clearBtn.disabled = !hasAny;

      clearBtn.addEventListener("click", () => {
        if (!state) return;
        state.leftPlate = [];
        state.rightPlate = [];
        state.selected = null;
        state.lastTap = null;
        state.fullFlash = null;
        state.drag = null;
        state.hoverPlate = null;
        state.hoverItem = null;
        if (helpers && helpers.setCursor) helpers.setCursor("default");
        syncTargetState(state, params, false);
        clearBtn.disabled = true;
        if (helpers && typeof helpers.refreshFormula === "function") helpers.refreshFormula();
        if (helpers && typeof helpers.requestRender === "function") helpers.requestRender();
      });

      state._syncClearBtn = () => {
        const anyNow = state.leftPlate.length > 0 || state.rightPlate.length > 0;
        clearBtn.disabled = !anyNow;
      };

      wrap.appendChild(clearBtn);
      container.appendChild(wrap);
    },

    onKeyDown(e, params, state, helpers) {
      if (!state || e.key !== "Escape" || !state.selected) return false;
      state.selected = null;
      state.lastTap = null;
      state.hoverPlate = null;
      if (helpers && helpers.setCursor) helpers.setCursor("default");
      if (helpers && helpers.requestRender) helpers.requestRender();
      return true;
    },

    onPointerDown(x, y, e, params, state, helpers) {
      if (!state || !state.layout) return false;
      validateSelection(state);

      const placed = hitTestPlacedItem(state.layout, x, y, state);
      if (placed) {
        state.drag = {
          source: placed.side,
          index: placed.index,
          type: placed.type,
          negative: Boolean(placed.negative),
          originX: placed.cx,
          originY: placed.cy,
          originR: placed.r,
          startX: x,
          startY: y,
          x: placed.cx,
          y: placed.cy,
          moved: 0,
          pointerId: e.pointerId
        };
        state.hoverPlate = hitTestDropPlate(state.layout, placed.cx, placed.cy);
        state.hoverItem = null;
        if (helpers && helpers.setCursor) helpers.setCursor("none");
        if (helpers && helpers.requestRender) helpers.requestRender();
        return true;
      }

      const toggleHit = hitTestTrayToggle(state.layout, x, y);
      if (toggleHit) {
        if (!state.trayNegated) {
          state.trayNegated = { circle: false, triangle: false, square: false, hexagon: false };
        }
        state.trayNegated[toggleHit.type] = !state.trayNegated[toggleHit.type];
        if (helpers && helpers.setCursor) helpers.setCursor("pointer");
        if (helpers && helpers.requestRender) helpers.requestRender();
        return true;
      }

      const tray = hitTestTrayItem(state.layout, x, y);
      if (tray) {
        state.drag = {
          source: "tray",
          index: -1,
          type: tray.type,
          negative: isTrayNegated(state, tray.type),
          originX: tray.cx,
          originY: tray.cy,
          originR: tray.r,
          startX: x,
          startY: y,
          x: tray.cx,
          y: tray.cy,
          moved: 0,
          pointerId: e.pointerId
        };
        state.hoverPlate = hitTestDropPlate(state.layout, tray.cx, tray.cy);
        state.hoverItem = null;
        if (helpers && helpers.setCursor) helpers.setCursor("none");
        if (helpers && helpers.requestRender) helpers.requestRender();
        return true;
      }

      const dropPlate = hitTestDropPlate(state.layout, x, y);
      if (dropPlate && state.selected) {
        const sel = state.selected;
        let changed = false;
        if (sel.source === "tray") {
          const dstArr = dropPlate === "left" ? state.leftPlate : state.rightPlate;
          const isNeg = isTrayNegated(state, sel.type);
          if (countLane(dstArr, isNeg) < MAX_PER_LANE) {
            dstArr.push(makeWeight(sel.type, isNeg));
            changed = true;
            state.lastTap = null;
            // Keep tray shape selected and polarity switch as-is for quick repeated adds
          } else {
            state.fullFlash = { side: dropPlate, lane: isNeg ? "neg" : "pos", time: performance.now() };
          }
        } else if (sel.source !== dropPlate) {
          const srcArr = sel.source === "left" ? state.leftPlate : state.rightPlate;
          const dstArr = dropPlate === "left" ? state.leftPlate : state.rightPlate;
          const isNeg = Boolean(sel.negative);
          if (countLane(dstArr, isNeg) < MAX_PER_LANE && sel.index >= 0 && sel.index < srcArr.length) {
            const movedItem = srcArr.splice(sel.index, 1)[0];
            dstArr.push(movedItem);
            state.selected = null;
            state.lastTap = null;
            state.hoverPlate = null;
            changed = true;
          } else if (countLane(dstArr, isNeg) >= MAX_PER_LANE) {
            state.fullFlash = { side: dropPlate, lane: isNeg ? "neg" : "pos", time: performance.now() };
          }
        }

        if (changed) {
          syncTargetState(state, params, false);
          if (typeof state._syncClearBtn === "function") state._syncClearBtn();
          if (helpers && typeof helpers.refreshFormula === "function") helpers.refreshFormula();
        }
        if (helpers && helpers.requestRender) helpers.requestRender();
        return true;
      }

      // Clicking empty canvas background clears selection
      if (state.selected) {
        state.selected = null;
        state.lastTap = null;
        state.hoverPlate = null;
        if (helpers && helpers.setCursor) helpers.setCursor("default");
        if (helpers && helpers.requestRender) helpers.requestRender();
      }
      return false;
    },

    onPointerMove(x, y, e, params, state, helpers) {
      if (!state || !state.layout) return false;
      validateSelection(state);

      if (state.drag) {
        const d = state.drag;
        const dx = x - d.startX;
        const dy = y - d.startY;
        d.x = d.originX + dx;
        d.y = d.originY + dy;
        d.moved = Math.max(d.moved, Math.hypot(dx, dy));
        state.hoverPlate = hitTestDropPlate(state.layout, d.x, d.y);
        if (helpers && helpers.setCursor) helpers.setCursor("none");
        if (helpers && helpers.requestRender) helpers.requestRender();
        return true;
      }

      const placed = hitTestPlacedItem(state.layout, x, y, state);
      let nextHover = null;
      let nextHoverToggle = null;
      if (placed) {
        nextHover = { kind: "placed", side: placed.side, index: placed.index };
      } else {
        const toggleHit = hitTestTrayToggle(state.layout, x, y);
        if (toggleHit) {
          nextHoverToggle = toggleHit.type;
        } else {
          const tray = hitTestTrayItem(state.layout, x, y);
          if (tray) {
            nextHover = { kind: "tray", type: tray.type };
          }
        }
      }

      const nextHoverPlate = state.selected && !nextHover && !nextHoverToggle ? hitTestDropPlate(state.layout, x, y) : null;
      const validHoverPlate = nextHoverPlate && (state.selected.source === "tray" || state.selected.source !== nextHoverPlate)
        ? nextHoverPlate
        : null;

      const prev = state.hoverItem;
      const itemChanged =
        Boolean(prev) !== Boolean(nextHover) ||
        (prev && nextHover && (prev.kind !== nextHover.kind || prev.side !== nextHover.side || prev.index !== nextHover.index || prev.type !== nextHover.type));
      const toggleChanged = state.hoverToggle !== nextHoverToggle;
      const plateChanged = state.hoverPlate !== validHoverPlate;

      state.hoverItem = nextHover;
      state.hoverToggle = nextHoverToggle;
      state.hoverPlate = validHoverPlate;

      if (helpers && helpers.setCursor) {
        if (nextHoverToggle) helpers.setCursor("pointer");
        else if (nextHover) helpers.setCursor("grab");
        else if (validHoverPlate) helpers.setCursor("pointer");
        else helpers.setCursor("default");
      }
      if ((itemChanged || toggleChanged || plateChanged) && helpers && helpers.requestRender) {
        helpers.requestRender();
      }
      return Boolean(nextHover || nextHoverToggle || validHoverPlate);
    },

    onPointerUp(x, y, e, params, state, helpers) {
      if (!state || !state.drag) return false;
      const d = state.drag;
      const isCancel = e && e.type === "pointercancel";
      state.drag = null;
      state.hoverPlate = null;

      let changed = false;
      if (!isCancel && state.layout) {
        const shapeX = d.originX + (x - d.startX);
        const shapeY = d.originY + (y - d.startY);
        const dropPlate = hitTestDropPlate(state.layout, shapeX, shapeY);
        const totalMove = Math.max(d.moved, Math.hypot(x - d.startX, y - d.startY));

        if (d.source === "tray") {
          if (totalMove < CLICK_DRAG_THRESHOLD) {
            // Click tray shape to select/deselect
            if (state.selected && state.selected.source === "tray" && state.selected.type === d.type) {
              state.selected = null;
            } else {
              state.selected = { source: "tray", type: d.type };
            }
            state.lastTap = null;
          } else if (dropPlate === "left") {
            const isNeg = Boolean(d.negative);
            if (countLane(state.leftPlate, isNeg) < MAX_PER_LANE) {
              const insertIdx = computeInsertIndex(state.leftPlate, state.layout.leftPan, shapeX, shapeY, isNeg, -1);
              state.leftPlate.splice(insertIdx, 0, makeWeight(d.type, isNeg));
              state.selected = null;
              state.lastTap = null;
              changed = true;
            } else {
              state.fullFlash = { side: "left", lane: isNeg ? "neg" : "pos", time: performance.now() };
            }
          } else if (dropPlate === "right") {
            const isNeg = Boolean(d.negative);
            if (countLane(state.rightPlate, isNeg) < MAX_PER_LANE) {
              const insertIdx = computeInsertIndex(state.rightPlate, state.layout.rightPan, shapeX, shapeY, isNeg, -1);
              state.rightPlate.splice(insertIdx, 0, makeWeight(d.type, isNeg));
              state.selected = null;
              state.lastTap = null;
              changed = true;
            } else {
              state.fullFlash = { side: "right", lane: isNeg ? "neg" : "pos", time: performance.now() };
            }
          }
        } else {
          const srcArr = d.source === "left" ? state.leftPlate : state.rightPlate;
          if (totalMove < CLICK_DRAG_THRESHOLD) {
            const now = performance.now();
            const isDouble =
              state.lastTap &&
              state.lastTap.side === d.source &&
              state.lastTap.index === d.index &&
              now - state.lastTap.time <= DOUBLE_CLICK_MS;

            if (isDouble) {
              // Double-click removes the placed shape immediately
              if (d.index >= 0 && d.index < srcArr.length) {
                srcArr.splice(d.index, 1);
                changed = true;
              }
              state.selected = null;
              state.lastTap = null;
            } else {
              // Single click selects immediately for click-to-move
              if (d.index >= 0 && d.index < srcArr.length) {
                state.selected = { source: d.source, index: d.index, type: d.type, negative: Boolean(d.negative) };
                state.lastTap = { side: d.source, index: d.index, time: now };
              }
            }
          } else {
            state.lastTap = null;
            if (!dropPlate) {
              // Dragged off both plates removes the shape
              if (d.index >= 0 && d.index < srcArr.length) {
                srcArr.splice(d.index, 1);
                changed = true;
              }
              state.selected = null;
            } else if (dropPlate === d.source) {
              // Reorder within the same lane (+ above, - below) at the previewed slot
              const dstPan = dropPlate === "left" ? state.layout.leftPan : state.layout.rightPan;
              if (d.index >= 0 && d.index < srcArr.length) {
                const isNeg = Boolean(d.negative);
                const insertIdx = computeInsertIndex(srcArr, dstPan, shapeX, shapeY, isNeg, d.index);
                if (insertIdx !== d.index) {
                  const movedItem = srcArr.splice(d.index, 1)[0];
                  srcArr.splice(insertIdx, 0, movedItem);
                  changed = true;
                }
              }
              state.selected = null;
            } else {
              const dstArr = dropPlate === "left" ? state.leftPlate : state.rightPlate;
              const dstPan = dropPlate === "left" ? state.layout.leftPan : state.layout.rightPan;
              const isNeg = Boolean(d.negative);
              if (countLane(dstArr, isNeg) < MAX_PER_LANE && d.index >= 0 && d.index < srcArr.length) {
                const insertIdx = computeInsertIndex(dstArr, dstPan, shapeX, shapeY, isNeg, -1);
                const movedItem = srcArr.splice(d.index, 1)[0];
                dstArr.splice(insertIdx, 0, movedItem);
                state.selected = null;
                changed = true;
              } else if (countLane(dstArr, isNeg) >= MAX_PER_LANE) {
                state.fullFlash = { side: dropPlate, lane: isNeg ? "neg" : "pos", time: performance.now() };
              }
            }
          }
        }
      }

      if (changed) {
        syncTargetState(state, params, false);
        if (typeof state._syncClearBtn === "function") state._syncClearBtn();
        if (helpers && typeof helpers.refreshFormula === "function") helpers.refreshFormula();
      }

      const overToggle = state.layout && hitTestTrayToggle(state.layout, x, y);
      const overItem = !overToggle && state.layout && (hitTestPlacedItem(state.layout, x, y, state) || hitTestTrayItem(state.layout, x, y));
      const overPlate = !overToggle && !overItem && state.selected && state.layout ? hitTestDropPlate(state.layout, x, y) : null;
      const validOverPlate = overPlate && (state.selected.source === "tray" || state.selected.source !== overPlate);
      state.hoverToggle = overToggle ? overToggle.type : null;
      if (helpers && helpers.setCursor) {
        helpers.setCursor(overToggle ? "pointer" : (overItem ? "grab" : (validOverPlate ? "pointer" : "default")));
      }
      if (helpers && helpers.requestRender) helpers.requestRender();
      return true;
    },

    onPointerLeave(state, helpers) {
      if (!state || state.drag) return;
      let dirty = false;
      if (state.hoverItem) {
        state.hoverItem = null;
        dirty = true;
      }
      if (state.hoverToggle) {
        state.hoverToggle = null;
        dirty = true;
      }
      if (state.hoverPlate) {
        state.hoverPlate = null;
        dirty = true;
      }
      if (dirty && helpers && helpers.requestRender) helpers.requestRender();
    },

    render(ctx, width, height, params, state, context) {
      const dt = context && Number.isFinite(context.dt) ? context.dt : 0;
      const palette = readThemePalette();
      validateSelection(state);

      // Sync target angle and glow RGB and advance smooth cubic ease-out animation
      const sev = syncTargetState(state, params, false, palette);
      if (state.animElapsed < state.animDuration) {
        state.animElapsed = Math.min(state.animDuration, state.animElapsed + Math.max(0, dt));
        const p = state.animDuration > 0 ? state.animElapsed / state.animDuration : 1;
        const eased = 1 - Math.pow(1 - p, 3);
        state.currentAngle = state.startAngle + (state.targetAngle - state.startAngle) * eased;
        state.currentGlow = lerpGlow(state.startGlow, state.targetGlow, eased);
        if (p >= 1) {
          state.currentAngle = state.targetAngle;
          state.currentGlow = state.targetGlow.slice();
        }
      } else {
        state.currentAngle = state.targetAngle;
        state.currentGlow = state.targetGlow.slice();
      }

      if (state.fullFlash && !isFullFlashActive(state)) {
        state.fullFlash = null;
      }

      const layout = computeLayout(width, height, state);
      state.layout = layout;

      const leftKg = calcPlateTotal(state.leftPlate, params);
      const rightKg = calcPlateTotal(state.rightPlate, params);
      const nowMs = performance.now();
      state.lastVoidTick = nowMs;
      const voidPhase = hasAnyNegated(state) ? (nowMs * 0.0021) : 0;

      // Clean backdrop + color-coded soft radial glow centered behind the scale
      const g = state.currentGlow;
      const glowRgba = `rgba(${Math.round(g[0])}, ${Math.round(g[1])}, ${Math.round(g[2])}, ${g[3].toFixed(3)})`;
      const glowMidRgba = `rgba(${Math.round(g[0])}, ${Math.round(g[1])}, ${Math.round(g[2])}, ${(g[3] * 0.36).toFixed(3)})`;

      ctx.save();
      ctx.fillStyle = palette.bg;
      ctx.fillRect(0, 0, width, height);

      const glowRadius = Math.max(layout.stageW, height) * 0.62;
      const glow = ctx.createRadialGradient(
        layout.cx,
        layout.pivotY + layout.dropLen * 0.42,
        14,
        layout.cx,
        layout.pivotY + layout.dropLen * 0.42,
        glowRadius
      );
      glow.addColorStop(0, glowRgba);
      glow.addColorStop(0.55, glowMidRgba);
      glow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();

      // Scale structure
      drawStand(ctx, layout, palette);

      // Compute destination highlight mode for each pan
      const getPanTargetMode = (side) => {
        if (state.drag) {
          return state.hoverPlate === side ? "drag-hover" : null;
        }
        if (state.selected) {
          const validDest = state.selected.source === "tray" || state.selected.source !== side;
          if (!validDest) return null;
          return state.hoverPlate === side ? "click-hover" : "click-ready";
        }
        return null;
      };

      const activeSource = state.drag ? state.drag.source : (state.selected ? state.selected.source : null);
      const activeIsNeg = state.drag
        ? Boolean(state.drag.negative)
        : (state.selected
          ? (state.selected.source === "tray" ? isTrayNegated(state, state.selected.type) : Boolean(state.selected.negative))
          : false);
      const canAddLeft = countLane(state.leftPlate, activeIsNeg) < MAX_PER_LANE || activeSource === "left";
      const canAddRight = countLane(state.rightPlate, activeIsNeg) < MAX_PER_LANE || activeSource === "right";
      const flashLeftLane = state.fullFlash && state.fullFlash.side === "left" ? (state.fullFlash.lane || "pos") : null;
      const flashRightLane = state.fullFlash && state.fullFlash.side === "right" ? (state.fullFlash.lane || "pos") : null;

      drawPanAndItems(ctx, layout.leftPan, state.leftPlate, params, state, layout, palette, getPanTargetMode("left"), leftKg, !canAddLeft, flashLeftLane, voidPhase);
      drawPanAndItems(ctx, layout.rightPan, state.rightPlate, params, state, layout, palette, getPanTargetMode("right"), rightKg, !canAddRight, flashRightLane, voidPhase);

      // Beam & fulcrum badge on top of suspension anchors
      drawBeamAndPivot(ctx, layout, state.currentAngle, sev, palette);

      // Top status badge centered above the scale (drawn after beam so text is always crisp)
      drawStatusBadgeTop(ctx, layout, sev, palette);

      // Vertical shape tray on left side + bottom hint under the scale
      drawTray(ctx, layout, params, state, palette, voidPhase);
      drawBottomHint(ctx, layout, height, palette);

      // Dragged floating weight on top of everything, matching source radius & origin center
      if (state.drag) {
        const d = state.drag;
        const isNeg = Boolean(d.negative);
        const wVal = getItemSignedWeight(params, { type: d.type, negative: isNeg });
        drawWeightShape(ctx, d.type, d.x, d.y, d.originR || 26, wVal, palette, {
          lifted: true,
          shadow: true,
          hovered: true,
          scale: 1.08,
          negative: isNeg,
          voidPhase
        });
      }

      if (typeof state._syncClearBtn === "function") {
        state._syncClearBtn();
      }
      return "";
    }
  });
})();
