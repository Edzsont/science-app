(function () {
  const MAX_PER_PLATE = 16;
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
    const defs = negative
      ? `<defs><radialGradient id="${gradId}" cx="50%" cy="${type === "triangle" ? "62%" : "50%"}" r="${type === "triangle" ? "48%" : "52%"}"><stop offset="0%" stop-color="#ffffff"/><stop offset="10%" stop-color="#e4e4ea"/><stop offset="28%" stop-color="#52525e"/><stop offset="50%" stop-color="#14141a"/><stop offset="70%" stop-color="#000000"/><stop offset="100%" stop-color="#000000"/></radialGradient></defs>`
      : "";
    let inner;
    if (type === "circle") {
      inner = `<circle cx="10" cy="10" r="7.8" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" />`;
    } else if (type === "triangle") {
      inner = `<polygon points="10,2.2 18.4,17.2 1.6,17.2" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" stroke-linejoin="round" />`;
    } else if (type === "square") {
      inner = `<rect x="2.6" y="2.6" width="14.8" height="14.8" rx="3" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" />`;
    } else {
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i - Math.PI / 6;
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

  function traceShapePath(ctx, type, cx, cy, r) {
    ctx.beginPath();
    if (type === "circle") {
      ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2);
    } else if (type === "triangle") {
      const topY = cy - r * 0.94;
      const botY = cy + r * 0.78;
      const halfW = r * 0.98;
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx + halfW, botY);
      ctx.lineTo(cx - halfW, botY);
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
        const ang = (Math.PI / 3) * i - Math.PI / 6;
        const px = cx + Math.cos(ang) * r * 0.95;
        const py = cy + Math.sin(ang) * r * 0.95;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }
  }

  function drawVoidAura(ctx, cx, cy, sr, voidStyle, isLight, phase) {
    const pulse = Math.sin(phase);
    const breathe = 1 + pulse * 0.09;
    const outerR = sr * 2.15 * breathe;

    ctx.save();

    // Single radiating blackness halo fading from pitch-black core to smoky void
    const auraGrad = ctx.createRadialGradient(cx, cy, sr * 0.2, cx, cy, outerR);
    if (isLight) {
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
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.fillStyle = auraGrad;
    ctx.fill();

    // Batched slowly rotating dark void tendrils (2 fast paths, zero per-ray gradients)
    const rayCount = 12;
    const baseRot = phase * 0.22;
    const innerR = sr * 0.62;

    // Outer smoky layer
    ctx.beginPath();
    for (let i = 0; i < rayCount; i++) {
      const ang = baseRot + (Math.PI * 2 * i) / rayCount;
      const wave = 0.5 + 0.5 * Math.sin(phase * 1.5 + i * 2.1);
      const len = sr * (1.36 + 0.62 * wave);
      const halfSpread = 0.16 + 0.07 * (1 - wave);
      ctx.moveTo(cx + Math.cos(ang - halfSpread) * innerR, cy + Math.sin(ang - halfSpread) * innerR);
      ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
      ctx.lineTo(cx + Math.cos(ang + halfSpread) * innerR, cy + Math.sin(ang + halfSpread) * innerR);
      ctx.closePath();
    }
    ctx.fillStyle = isLight ? "rgba(6, 2, 14, 0.28)" : "rgba(0, 0, 0, 0.48)";
    ctx.fill();

    // Inner pitch-black jagged spikes
    ctx.beginPath();
    for (let i = 0; i < rayCount; i++) {
      const ang = -baseRot * 0.7 + (Math.PI * 2 * (i + 0.5)) / rayCount;
      const wave = 0.5 + 0.5 * Math.sin(phase * 1.9 + i * 1.7);
      const len = sr * (1.14 + 0.38 * wave);
      const halfSpread = 0.12 + 0.05 * (1 - wave);
      ctx.moveTo(cx + Math.cos(ang - halfSpread) * innerR, cy + Math.sin(ang - halfSpread) * innerR);
      ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
      ctx.lineTo(cx + Math.cos(ang + halfSpread) * innerR, cy + Math.sin(ang + halfSpread) * innerR);
      ctx.closePath();
    }
    ctx.fillStyle = isLight ? "rgba(0, 0, 0, 0.46)" : "rgba(0, 0, 0, 0.78)";
    ctx.fill();

    // Subtle expanding dark event-horizon ripple ring
    const rippleProgress = ((phase / (Math.PI * 2)) % 1 + 1) % 1;
    const rippleR = sr * (1.06 + rippleProgress * 0.76);
    const rippleAlpha = (1 - rippleProgress) * (isLight ? 0.36 : 0.45);
    ctx.beginPath();
    ctx.arc(cx, cy, rippleR, 0, Math.PI * 2);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = isLight
      ? `rgba(6, 2, 14, ${rippleAlpha.toFixed(3)})`
      : `rgba(0, 0, 0, ${(rippleAlpha * 1.45).toFixed(3)})`;
    ctx.stroke();

    // Faint eerie horizon echo on dark canvas so the black pulse cuts through the navy backdrop
    if (!isLight) {
      ctx.beginPath();
      ctx.arc(cx, cy, rippleR + 1.3, 0, Math.PI * 2);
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

    ctx.save();
    if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;

    // Radiating blackness behind negative-mass shapes
    if (isNeg) {
      drawVoidAura(ctx, cx, cy, sr, style, palette.isLight, o.voidPhase || 0);
    }

    // Selection halo behind the shape
    if (o.selected) {
      ctx.save();
      traceShapePath(ctx, type, cx, cy, sr + 5.5);
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = isNeg ? style.rim : palette.primary;
      ctx.shadowColor = isNeg ? style.rim : palette.primary;
      ctx.shadowBlur = palette.isLight ? 6 : 12;
      ctx.stroke();
      ctx.restore();
    }

    if (o.shadow) {
      ctx.shadowColor = isNeg
        ? "rgba(0, 0, 0, 0.9)"
        : (palette.isLight ? "rgba(15, 23, 42, 0.28)" : "rgba(2, 6, 23, 0.65)");
      ctx.shadowBlur = isNeg ? (o.lifted ? 24 : 14) : (o.lifted ? 18 : 6);
      ctx.shadowOffsetY = o.lifted ? 9 : 3;
    }

    traceShapePath(ctx, type, cx, cy, sr);
    if (isNeg) {
      const gradCenterY = cy + (type === "triangle" ? sr * 0.21 : 0);
      const gradR = type === "triangle" ? sr * 0.82 : (type === "square" ? sr * 0.98 : sr * 0.94);
      const coreGrad = ctx.createRadialGradient(cx, gradCenterY, 0, cx, gradCenterY, gradR);
      coreGrad.addColorStop(0, "#ffffff");
      coreGrad.addColorStop(0.08, "#ececf2");
      coreGrad.addColorStop(0.24, "#5c5c68");
      coreGrad.addColorStop(0.45, "#15151c");
      coreGrad.addColorStop(0.66, "#000000");
      coreGrad.addColorStop(1, "#000000");
      ctx.fillStyle = coreGrad;
    } else {
      ctx.fillStyle = style.fill;
    }
    ctx.fill();

    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    if (isNeg) {
      const glowPulse = 0.5 + 0.5 * Math.sin((o.voidPhase || 0) * 1.4);
      ctx.save();
      // Outer wide luminous rim halo
      ctx.shadowColor = style.rim;
      ctx.shadowBlur = (o.selected || o.hovered ? 26 : 18) + glowPulse * 4;
      ctx.lineWidth = o.selected ? 3.2 : (o.hovered ? 2.8 : 2.3);
      ctx.strokeStyle = style.rim;
      ctx.stroke();
      // Crisp bright inner rim edge
      ctx.shadowColor = style.rim;
      ctx.shadowBlur = (o.selected || o.hovered ? 12 : 8) + glowPulse * 2;
      ctx.lineWidth = o.selected ? 1.9 : 1.4;
      ctx.strokeStyle = o.selected ? "#ffffff" : (style.glowEdge || style.rim);
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.lineWidth = o.selected ? 2.6 : (o.hovered ? 2.4 : 1.7);
      ctx.strokeStyle = o.selected ? palette.text : (o.hovered ? palette.text : style.stroke);
      ctx.stroke();

      // Subtle sheen for positive weights
      ctx.save();
      traceShapePath(ctx, type, cx, cy, sr * 0.86);
      ctx.clip();
      const sheenGrad = ctx.createLinearGradient(cx, cy - sr, cx, cy + sr * 0.2);
      sheenGrad.addColorStop(0, "rgba(255, 255, 255, 0.28)");
      sheenGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = sheenGrad;
      ctx.fillRect(cx - sr, cy - sr, sr * 2, sr * 1.2);
      ctx.restore();
    }

    // Weight label in kg centered cleanly inside each silhouette
    const labelYOffset = type === "triangle" ? sr * (isNeg ? 0.30 : 0.26) : 0.5;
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

  function computePlateMetrics(pan, count) {
    const cols = pan.w < 138 ? 3 : 4;
    const gap = 4;
    const usableW = pan.w * 0.86;
    const maxSizeByW = (usableW - (cols - 1) * gap) / cols;
    const rowsNeeded = Math.max(1, Math.ceil(count / cols));
    const maxSizeByH = rowsNeeded >= 4 ? 30 : (rowsNeeded === 3 ? 35 : 42);
    const size = Math.max(22, Math.min(42, Math.floor(Math.min(maxSizeByW, maxSizeByH))));
    const r = size * 0.5;
    const rowStep = size * 0.86;
    return { cols, gap, size, r, rowStep };
  }

  function getSlotPosition(pan, slotIdx, totalSlots, metrics, type) {
    const { cols, gap, size, r, rowStep } = metrics;
    const row = Math.floor(slotIdx / cols);
    const colInRow = slotIdx % cols;
    const itemsInThisRow = Math.min(cols, totalSlots - row * cols);
    const rowW = itemsInThisRow * size + (itemsInThisRow - 1) * gap;
    const startX = pan.cx - rowW * 0.5 + r;
    const cx = startX + colInRow * (size + gap);
    const baseOffset = type === "triangle" ? r * 0.78 : (type === "square" ? r * 0.86 : r * 0.91);
    const cy = pan.y - baseOffset - row * rowStep;
    return { cx, cy, row, colInRow, r, size };
  }

  function computeInsertIndex(plate, pan, shapeX, shapeY, excludeIndex) {
    const remaining = [];
    for (let i = 0; i < plate.length; i++) {
      if (i !== excludeIndex) remaining.push(plate[i]);
    }
    const remCount = remaining.length;
    if (remCount === 0) return 0;

    const metrics = computePlateMetrics(pan, remCount);
    const numRows = Math.ceil(remCount / metrics.cols);

    // Choose row closest to dragged shape center (row 0 = bottom)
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
      const entry = normWeight(remaining[i]);
      const pos = getSlotPosition(pan, i, remCount, metrics, entry.type);
      if (shapeX < pos.cx) {
        return i;
      }
    }
    return rowEnd;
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

    const panW = Math.min(182, Math.max(86, stageW * 0.31));
    const maxBeamByWidth = Math.max(76, Math.floor(stageW * 0.5 - panW * 0.5 - 14));
    const beamHalf = Math.min(220, maxBeamByWidth);
    const panDepth = 16;

    // High pivot + proportionally long hanging ropes so plates hang at least at the column midpoint
    const baseY = height - 46;
    const pillBottomLimit = height < 380 ? baseY - 2 : baseY - 10;
    const maxVerticalTilt = beamHalf * Math.sin(MAX_TILT_RAD);
    const minPivotY = Math.max(88, Math.ceil(54 + maxVerticalTilt));
    const pivotY = minPivotY;
    const pillExtra = panDepth + 31; // panDepth + 8px gap + 23px pill height
    const maxDropAllowed = Math.max(72, pillBottomLimit - (pivotY + maxVerticalTilt + pillExtra));
    const dropLen = Math.floor(maxDropAllowed * 0.96);

    const angle = state.currentAngle || 0;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    const leftHinge = { x: cx - beamHalf * cosA, y: pivotY - beamHalf * sinA };
    const rightHinge = { x: cx + beamHalf * cosA, y: pivotY + beamHalf * sinA };

    const leftPan = {
      side: "left",
      hx: leftHinge.x,
      hy: leftHinge.y,
      cx: leftHinge.x,
      y: leftHinge.y + dropLen,
      w: panW,
      depth: panDepth,
      dropRect: {
        x: Math.max(stageX, leftHinge.x - panW * 0.58),
        y: Math.min(leftHinge.y - 6, pivotY - maxVerticalTilt + 8),
        w: panW * 1.16,
        h: Math.max(180, dropLen + panDepth + 62)
      }
    };

    const rightPan = {
      side: "right",
      hx: rightHinge.x,
      hy: rightHinge.y,
      cx: rightHinge.x,
      y: rightHinge.y + dropLen,
      w: panW,
      depth: panDepth,
      dropRect: {
        x: rightHinge.x - panW * 0.58,
        y: Math.min(rightHinge.y - 6, pivotY - maxVerticalTilt + 8),
        w: panW * 1.16,
        h: Math.max(180, dropLen + panDepth + 62)
      }
    };

    // Place items inside left & right pans bottom-up (with live gap preview while dragging)
    const placedItems = [];
    const gapSlots = { left: null, right: null };
    const drag = state.drag;
    const isActivelyDragging = Boolean(drag && drag.moved >= CLICK_DRAG_THRESHOLD);

    const buildPlateItems = (plate, pan) => {
      const canAccept = plate.length < MAX_PER_PLATE || (drag && drag.source === pan.side);
      const showPreview = isActivelyDragging && state.hoverPlate === pan.side && canAccept;

      if (showPreview) {
        const excludeIdx = drag.source === pan.side ? drag.index : -1;
        const remaining = [];
        for (let i = 0; i < plate.length; i++) {
          if (i !== excludeIdx) {
            const w = normWeight(plate[i]);
            remaining.push({ origIndex: i, type: w.type, negative: w.negative });
          }
        }
        const insertIdx = Math.max(0, Math.min(remaining.length, computeInsertIndex(plate, pan, drag.x, drag.y, excludeIdx)));
        const totalSlots = remaining.length + 1;
        const metrics = computePlateMetrics(pan, totalSlots);

        let remPtr = 0;
        for (let slot = 0; slot < totalSlots; slot++) {
          if (slot === insertIdx) {
            const gPos = getSlotPosition(pan, slot, totalSlots, metrics, drag.type);
            gapSlots[pan.side] = { cx: gPos.cx, cy: gPos.cy, r: gPos.r, type: drag.type, negative: Boolean(drag.negative) };
          } else {
            const entry = remaining[remPtr++];
            const pos = getSlotPosition(pan, slot, totalSlots, metrics, entry.type);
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

      const count = plate.length;
      if (count === 0) return;
      const metrics = computePlateMetrics(pan, count);
      for (let i = 0; i < count; i++) {
        const w = normWeight(plate[i]);
        const pos = getSlotPosition(pan, i, count, metrics, w.type);
        placedItems.push({
          side: pan.side,
          index: i,
          type: w.type,
          negative: w.negative,
          cx: pos.cx,
          cy: pos.cy,
          r: pos.r
        });
      }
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

  function hitTestPlacedItem(layout, x, y) {
    if (!layout) return null;
    for (let i = layout.placedItems.length - 1; i >= 0; i--) {
      const item = layout.placedItems[i];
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

  function drawPanAndItems(ctx, pan, plate, params, state, layout, palette, targetMode, totalKg, isFull, showFullFlash, voidPhase) {
    // targetMode: "drag-hover" | "click-hover" | "click-ready" | null
    const { hx, hy, cx, y, w, depth } = pan;
    const labelText = pan.side === "left"
      ? tr("topics.balance-scale.leftPlate", null, "Left")
      : tr("topics.balance-scale.rightPlate", null, "Right");

    const showZone = Boolean(targetMode) || showFullFlash;
    if (showZone) {
      ctx.save();
      const zoneW = w + 18;
      const zoneH = Math.max(96, y - hy + depth + 18);
      roundedRectPath(ctx, cx - zoneW * 0.5, hy + 8, zoneW, zoneH, 14);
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

    // Longer V-shaped vertical suspension ropes (pan stays horizontal)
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

    // Draw live dashed gap preview marker when inserting/reordering
    const gapSlot = layout.gapSlots && layout.gapSlots[pan.side];
    if (gapSlot) {
      ctx.save();
      traceShapePath(ctx, gapSlot.type, gapSlot.cx, gapSlot.cy, gapSlot.r * 0.94);
      ctx.fillStyle = palette.primarySoft;
      ctx.fill();
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = palette.primary;
      ctx.stroke();
      ctx.restore();
    }

    // Draw placed weights resting on the pan
    const drag = state.drag;
    const hoverItem = state.hoverItem;
    const sel = state.selected;
    const items = layout.placedItems.filter((it) => it.side === pan.side);
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const isDraggedOut = drag && drag.source === item.side && drag.index === item.index && drag.moved >= CLICK_DRAG_THRESHOLD;
      const isItemHovered = !drag && hoverItem && hoverItem.kind === "placed" && hoverItem.side === item.side && hoverItem.index === item.index;
      const isSelected = Boolean(sel && sel.source === item.side && sel.index === item.index);
      const neg = Boolean(item.negative);
      const signedVal = getItemSignedWeight(params, item);
      drawWeightShape(ctx, item.type, item.cx, item.cy, item.r, signedVal, palette, {
        alpha: isDraggedOut ? 0.25 : 1,
        hovered: isItemHovered,
        selected: isSelected,
        shadow: !isDraggedOut,
        negative: neg,
        voidPhase
      });
    }

    // Pan dish body
    const highlightPan = targetMode === "drag-hover" || targetMode === "click-hover" || showFullFlash;
    const panAccent = (isFull && highlightPan) || showFullFlash ? palette.danger : palette.primary;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.5, y);
    ctx.lineTo(cx + w * 0.5, y);
    ctx.lineTo(cx + w * 0.39, y + depth);
    ctx.lineTo(cx - w * 0.39, y + depth);
    ctx.closePath();
    ctx.fillStyle = palette.panFill;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = highlightPan ? panAccent : palette.panStroke;
    ctx.stroke();

    // Pan rim highlight
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.51, y);
    ctx.lineTo(cx + w * 0.51, y);
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    ctx.strokeStyle = highlightPan ? panAccent : palette.metalLight;
    ctx.stroke();
    ctx.restore();

    // Plate total readout pill under dish
    const totalStr = `${labelText}: ${fmtNum(totalKg)} kg`;
    const isNarrowStage = (layout.stageW || 420) < 260;
    ctx.save();
    ctx.font = `700 ${isNarrowStage ? 11 : 12}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    const pillW = Math.max(isNarrowStage ? 68 : 88, ctx.measureText(totalStr).width + (isNarrowStage ? 14 : 20));
    const pillH = isNarrowStage ? 21 : 23;
    const pillX = cx - pillW * 0.5;
    const pillY = y + depth + 8;
    roundedRectPath(ctx, pillX, pillY, pillW, pillH, 11);
    ctx.fillStyle = palette.surface;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = highlightPan ? panAccent : palette.border;
    ctx.stroke();
    ctx.fillStyle = palette.text;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(totalStr, cx, pillY + pillH * 0.5 + 0.5);
    ctx.restore();

    // Full-plate note when hovering/clicking a full destination plate
    if ((isFull && highlightPan) || showFullFlash) {
      const fullTxt = tr("topics.balance-scale.plateFull", { n: MAX_PER_PLATE }, `Max ${MAX_PER_PLATE} weights per plate`);
      ctx.save();
      ctx.font = `600 11px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillStyle = palette.danger;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(fullTxt, cx, hy + 4);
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
    const pillY = 16;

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
      const animating =
        state.animElapsed < state.animDuration ||
        Math.abs(state.currentAngle - state.targetAngle) > 1e-4 ||
        !glowEquals(state.currentGlow, state.targetGlow);
      return animating || isFullFlashActive(state) || hasAnyNegated(state);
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

      const placed = hitTestPlacedItem(state.layout, x, y);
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
          if (dstArr.length < MAX_PER_PLATE) {
            dstArr.push(makeWeight(sel.type, isTrayNegated(state, sel.type)));
            changed = true;
            state.lastTap = null;
            // Keep tray shape selected and polarity switch as-is for quick repeated adds
          } else {
            state.fullFlash = { side: dropPlate, time: performance.now() };
          }
        } else if (sel.source !== dropPlate) {
          const srcArr = sel.source === "left" ? state.leftPlate : state.rightPlate;
          const dstArr = dropPlate === "left" ? state.leftPlate : state.rightPlate;
          if (dstArr.length < MAX_PER_PLATE && sel.index >= 0 && sel.index < srcArr.length) {
            const movedItem = srcArr.splice(sel.index, 1)[0];
            dstArr.push(movedItem);
            state.selected = null;
            state.lastTap = null;
            state.hoverPlate = null;
            changed = true;
          } else if (dstArr.length >= MAX_PER_PLATE) {
            state.fullFlash = { side: dropPlate, time: performance.now() };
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

      const placed = hitTestPlacedItem(state.layout, x, y);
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
            if (state.leftPlate.length < MAX_PER_PLATE) {
              const insertIdx = computeInsertIndex(state.leftPlate, state.layout.leftPan, shapeX, shapeY, -1);
              state.leftPlate.splice(insertIdx, 0, makeWeight(d.type, Boolean(d.negative)));
              state.selected = null;
              state.lastTap = null;
              changed = true;
            } else {
              state.fullFlash = { side: "left", time: performance.now() };
            }
          } else if (dropPlate === "right") {
            if (state.rightPlate.length < MAX_PER_PLATE) {
              const insertIdx = computeInsertIndex(state.rightPlate, state.layout.rightPan, shapeX, shapeY, -1);
              state.rightPlate.splice(insertIdx, 0, makeWeight(d.type, Boolean(d.negative)));
              state.selected = null;
              state.lastTap = null;
              changed = true;
            } else {
              state.fullFlash = { side: "right", time: performance.now() };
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
              // Reorder within the same plate by inserting at the previewed slot
              const dstPan = dropPlate === "left" ? state.layout.leftPan : state.layout.rightPan;
              if (d.index >= 0 && d.index < srcArr.length) {
                const insertIdx = computeInsertIndex(srcArr, dstPan, shapeX, shapeY, d.index);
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
              if (dstArr.length < MAX_PER_PLATE && d.index >= 0 && d.index < srcArr.length) {
                const insertIdx = computeInsertIndex(dstArr, dstPan, shapeX, shapeY, -1);
                const movedItem = srcArr.splice(d.index, 1)[0];
                dstArr.splice(insertIdx, 0, movedItem);
                state.selected = null;
                changed = true;
              } else if (dstArr.length >= MAX_PER_PLATE) {
                state.fullFlash = { side: dropPlate, time: performance.now() };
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
      const overItem = !overToggle && state.layout && (hitTestPlacedItem(state.layout, x, y) || hitTestTrayItem(state.layout, x, y));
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
      const voidPhase = hasAnyNegated(state) ? (performance.now() * 0.0021) : 0;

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

      // Top status badge centered over the scale area
      drawStatusBadgeTop(ctx, layout, sev, palette);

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
      const canAddLeft = state.leftPlate.length < MAX_PER_PLATE || activeSource === "left";
      const canAddRight = state.rightPlate.length < MAX_PER_PLATE || activeSource === "right";
      const flashLeft = Boolean(state.fullFlash && state.fullFlash.side === "left");
      const flashRight = Boolean(state.fullFlash && state.fullFlash.side === "right");

      drawPanAndItems(ctx, layout.leftPan, state.leftPlate, params, state, layout, palette, getPanTargetMode("left"), leftKg, !canAddLeft, flashLeft, voidPhase);
      drawPanAndItems(ctx, layout.rightPan, state.rightPlate, params, state, layout, palette, getPanTargetMode("right"), rightKg, !canAddRight, flashRight, voidPhase);

      // Beam & fulcrum badge on top of suspension anchors
      drawBeamAndPivot(ctx, layout, state.currentAngle, sev, palette);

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
