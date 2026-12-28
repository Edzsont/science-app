(function () {
  const MAX_PER_PLATE = 16;
  const MAX_TILT_RAD = (14 * Math.PI) / 180;
  const TILT_DURATION = 0.32;
  const CLICK_DRAG_THRESHOLD = 6;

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

  function fmtNum(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return "0";
    const clean = Math.round(n * 100) / 100;
    return Object.is(clean, -0) ? "0" : String(clean);
  }

  function countByType(plate) {
    const counts = { circle: 0, triangle: 0, square: 0, hexagon: 0 };
    if (!Array.isArray(plate)) return counts;
    for (let i = 0; i < plate.length; i++) {
      const k = plate[i];
      if (counts[k] !== undefined) counts[k]++;
    }
    return counts;
  }

  function calcPlateTotal(plate, params) {
    if (!Array.isArray(plate)) return 0;
    let total = 0;
    for (let i = 0; i < plate.length; i++) {
      total += getWeight(params, plate[i]);
    }
    return Math.round(total * 1000) / 1000;
  }

  function getRelation(leftKg, rightKg) {
    const eps = 1e-6;
    if (Math.abs(leftKg - rightKg) <= eps) return "=";
    return leftKg > rightKg ? ">" : "<";
  }

  function getTargetAngle(leftKg, rightKg) {
    const rel = getRelation(leftKg, rightKg);
    if (rel === ">") return -MAX_TILT_RAD;
    if (rel === "<") return MAX_TILT_RAD;
    return 0;
  }

  function syncTargetAngle(state, params, immediate) {
    if (!state) return;
    const leftKg = calcPlateTotal(state.leftPlate, params);
    const rightKg = calcPlateTotal(state.rightPlate, params);
    const nextTarget = getTargetAngle(leftKg, rightKg);
    if (immediate) {
      state.currentAngle = nextTarget;
      state.startAngle = nextTarget;
      state.targetAngle = nextTarget;
      state.animElapsed = TILT_DURATION;
      return;
    }
    if (Math.abs(nextTarget - state.targetAngle) > 1e-5) {
      state.startAngle = state.currentAngle;
      state.targetAngle = nextTarget;
      state.animElapsed = 0;
      state.animDuration = TILT_DURATION;
    }
  }

  function formatShapeSummarySide(plate) {
    const counts = countByType(plate);
    const parts = [];
    SHAPE_DEFS.forEach((def) => {
      const n = counts[def.key];
      if (n <= 0) return;
      const word = n === 1
        ? tr(`topics.balance-scale.shapes.${def.key}.one`, null, def.key)
        : tr(`topics.balance-scale.shapes.${def.key}.many`, null, `${def.key}s`);
      parts.push(`${n} ${word}`);
    });
    if (parts.length === 0) {
      return tr("topics.balance-scale.empty", null, "Empty");
    }
    return parts.join(" + ");
  }

  function formatNumericSideText(plate, params) {
    const counts = countByType(plate);
    const parts = [];
    SHAPE_DEFS.forEach((def) => {
      const n = counts[def.key];
      if (n <= 0) return;
      parts.push(`${n} × ${fmtNum(getWeight(params, def.key))}`);
    });
    return parts.length > 0 ? parts.join(" + ") : "0";
  }

  function formatNumericSideLatex(plate, params) {
    const counts = countByType(plate);
    const parts = [];
    SHAPE_DEFS.forEach((def) => {
      const n = counts[def.key];
      if (n <= 0) return;
      parts.push(`${n} \\times ${fmtNum(getWeight(params, def.key))}`);
    });
    return parts.length > 0 ? parts.join(" + ") : "0";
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
      shapes
    };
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
      // Hexagon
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

  function drawWeightShape(ctx, type, cx, cy, r, weightVal, palette, opts) {
    const o = opts || {};
    const style = palette.shapes[type] || palette.shapes.circle;
    const scale = o.scale || 1;
    const sr = r * scale;

    ctx.save();
    if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;

    if (o.shadow) {
      ctx.shadowColor = palette.isLight ? "rgba(15, 23, 42, 0.28)" : "rgba(2, 6, 23, 0.65)";
      ctx.shadowBlur = o.lifted ? 18 : 6;
      ctx.shadowOffsetY = o.lifted ? 9 : 3;
    }

    traceShapePath(ctx, type, cx, cy, sr);
    ctx.fillStyle = style.fill;
    ctx.fill();

    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    ctx.lineWidth = o.hovered ? 2.6 : 1.7;
    ctx.strokeStyle = o.hovered ? palette.text : style.stroke;
    ctx.stroke();

    // Subtle top sheen
    ctx.save();
    traceShapePath(ctx, type, cx, cy, sr * 0.86);
    ctx.clip();
    const sheenGrad = ctx.createLinearGradient(cx, cy - sr, cx, cy + sr * 0.2);
    sheenGrad.addColorStop(0, "rgba(255, 255, 255, 0.28)");
    sheenGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = sheenGrad;
    ctx.fillRect(cx - sr, cy - sr, sr * 2, sr * 1.2);
    ctx.restore();

    // Weight label in kg centered cleanly inside each silhouette
    const labelYOffset = type === "triangle" ? sr * 0.26 : 0.5;
    const weightStr = fmtNum(weightVal);
    const showUnit = sr >= 17 && weightStr.length <= 2;
    const fullText = showUnit ? `${weightStr} kg` : weightStr;
    const fontSize = showUnit
      ? Math.max(8.5, Math.min(13, Math.round(sr * (fullText.length >= 5 ? 0.36 : 0.43))))
      : Math.max(9.5, Math.min(13, Math.round(sr * 0.56)));
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = style.text;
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

  function computeLayout(width, height, state) {
    // Vertical shape tray along the left edge of the canvas
    const trayPad = 14;
    const trayW = width < 460
      ? Math.min(92, Math.max(72, Math.round(width * 0.21)))
      : Math.min(122, Math.max(96, Math.round(width * 0.165)));
    const trayX = trayPad;
    const trayY = trayPad;
    const trayH = Math.max(260, height - trayPad * 2);

    // Remaining stage area to the right of the tray for the taller scale
    const stageX = trayX + trayW + 12;
    const stageW = Math.max(200, width - stageX - trayPad);
    const cx = stageX + stageW * 0.5;

    const panW = Math.min(188, Math.max(90, stageW * 0.32));
    const maxBeamByWidth = Math.max(76, Math.floor(stageW * 0.5 - panW * 0.5 - 14));
    const beamHalf = Math.min(230, maxBeamByWidth);
    const panDepth = 16;

    // Taller pedestal + longer vertical suspension rods
    const baseY = height - 46;
    const usableH = Math.max(220, baseY - 62);
    const dropLen = Math.min(138, Math.max(66, usableH * 0.28));
    const maxVerticalTilt = beamHalf * Math.sin(MAX_TILT_RAD);
    const maxPivotY = baseY - maxVerticalTilt - dropLen - panDepth - 50;
    const pivotY = Math.max(108, Math.min(maxPivotY, Math.round(height * 0.33)));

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
        y: Math.min(leftHinge.y - 12, pivotY - maxVerticalTilt - 36),
        w: panW * 1.16,
        h: Math.max(190, dropLen + panDepth + 150)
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
        y: Math.min(rightHinge.y - 12, pivotY - maxVerticalTilt - 36),
        w: panW * 1.16,
        h: Math.max(190, dropLen + panDepth + 150)
      }
    };

    // Place items inside left & right pans bottom-up
    const placedItems = [];
    const buildPlateItems = (plate, pan) => {
      const count = plate.length;
      if (count === 0) return;
      const cols = pan.w < 138 ? 3 : 4;
      const gap = 4;
      const usableW = pan.w * 0.86;
      const maxSizeByW = (usableW - (cols - 1) * gap) / cols;
      const rowsNeeded = Math.ceil(count / cols);
      const maxSizeByH = rowsNeeded >= 4 ? 30 : (rowsNeeded === 3 ? 35 : 42);
      const size = Math.max(22, Math.min(42, Math.floor(Math.min(maxSizeByW, maxSizeByH))));
      const r = size * 0.5;
      const rowStep = size * 0.86;

      for (let i = 0; i < count; i++) {
        const row = Math.floor(i / cols);
        const colInRow = i % cols;
        const itemsInThisRow = Math.min(cols, count - row * cols);
        const rowW = itemsInThisRow * size + (itemsInThisRow - 1) * gap;
        const startX = pan.cx - rowW * 0.5 + r;
        const itemX = startX + colInRow * (size + gap);
        const type = plate[i];
        const baseOffset = type === "triangle" ? r * 0.78 : (type === "square" ? r * 0.86 : r * 0.91);
        const itemY = pan.y - baseOffset - row * rowStep;
        placedItems.push({
          side: pan.side,
          index: i,
          type,
          cx: itemX,
          cy: itemY,
          r
        });
      }
    };

    buildPlateItems(state.leftPlate, leftPan);
    buildPlateItems(state.rightPlate, rightPan);

    // Vertically stacked tray items inside the side panel
    const slotH = trayH / SHAPE_DEFS.length;
    const trayRadius = Math.max(18, Math.min(28, Math.min(trayW * 0.3, slotH * 0.27)));
    const trayItems = SHAPE_DEFS.map((def, idx) => {
      const sy = trayY + slotH * idx;
      return {
        type: def.key,
        cx: trayX + trayW * 0.5,
        cy: sy + slotH * 0.42,
        r: trayRadius,
        labelY: sy + slotH - 18,
        slotRect: { x: trayX + 6, y: sy + 6, w: trayW - 12, h: slotH - 12 }
      };
    });

    return {
      cx,
      pivotY,
      baseY,
      beamHalf,
      stageX,
      stageW,
      leftPan,
      rightPan,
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
    const baseW = Math.min(186, Math.max(122, (stageW || 420) * 0.34));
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

  function drawBeamAndPivot(ctx, layout, angle, relation, palette) {
    const { cx, pivotY, beamHalf } = layout;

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

    // Center pivot ring & crisp live relation badge (<, =, >)
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, pivotY, 17, 0, Math.PI * 2);
    ctx.fillStyle = palette.surface;
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = relation === "=" ? palette.success : palette.accent;
    ctx.stroke();

    ctx.font = `800 18px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = relation === "=" ? palette.success : palette.accent;
    ctx.fillText(relation, cx, pivotY + 0.5);
    ctx.restore();
  }

  function drawPanAndItems(ctx, pan, plate, params, state, layout, palette, isHoveredDrop, totalKg, isFull) {
    const { hx, hy, cx, y, w, depth } = pan;
    const labelText = pan.side === "left"
      ? tr("topics.balance-scale.leftPlate", null, "Left")
      : tr("topics.balance-scale.rightPlate", null, "Right");

    // Highlight halo when dragging over this plate
    if (isHoveredDrop) {
      ctx.save();
      const zoneW = w + 18;
      const zoneH = Math.max(96, y - hy + depth + 24);
      roundedRectPath(ctx, cx - zoneW * 0.5, hy + 8, zoneW, zoneH, 14);
      ctx.fillStyle = isFull
        ? (palette.isLight ? "rgba(225, 29, 72, 0.08)" : "rgba(255, 77, 109, 0.12)")
        : palette.primarySoft;
      ctx.fill();
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = isFull ? palette.danger : palette.primary;
      ctx.stroke();
      ctx.restore();
    }

    // V-shaped vertical suspension rods (keeps pan horizontal!)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(cx - w * 0.44, y + 1);
    ctx.moveTo(hx, hy);
    ctx.lineTo(cx + w * 0.44, y + 1);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = palette.cableStroke;
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.restore();

    // Draw placed weights resting on the pan
    const drag = state.drag;
    const hoverItem = state.hoverItem;
    const items = layout.placedItems.filter((it) => it.side === pan.side);
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const isDraggedOut = drag && drag.source === item.side && drag.index === item.index && drag.moved >= CLICK_DRAG_THRESHOLD;
      const isItemHovered = !drag && hoverItem && hoverItem.kind === "placed" && hoverItem.side === item.side && hoverItem.index === item.index;
      drawWeightShape(ctx, item.type, item.cx, item.cy, item.r, getWeight(params, item.type), palette, {
        alpha: isDraggedOut ? 0.25 : 1,
        hovered: isItemHovered,
        shadow: !isDraggedOut
      });
    }

    // Pan dish body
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
    ctx.strokeStyle = isHoveredDrop ? (isFull ? palette.danger : palette.primary) : palette.panStroke;
    ctx.stroke();

    // Pan rim highlight
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.51, y);
    ctx.lineTo(cx + w * 0.51, y);
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    ctx.strokeStyle = isHoveredDrop ? (isFull ? palette.danger : palette.primary) : palette.metalLight;
    ctx.stroke();
    ctx.restore();

    // Plate total readout pill under dish
    const totalStr = `${labelText}: ${fmtNum(totalKg)} kg`;
    ctx.save();
    ctx.font = `700 12px system-ui, -apple-system, "Segoe UI", sans-serif`;
    const pillW = Math.max(88, ctx.measureText(totalStr).width + 20);
    const pillH = 23;
    const pillX = cx - pillW * 0.5;
    const pillY = y + depth + 8;
    roundedRectPath(ctx, pillX, pillY, pillW, pillH, 11);
    ctx.fillStyle = palette.surface;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = isHoveredDrop ? (isFull ? palette.danger : palette.primary) : palette.border;
    ctx.stroke();
    ctx.fillStyle = palette.text;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(totalStr, cx, pillY + pillH * 0.5 + 0.5);
    ctx.restore();

    // Subtle full-plate note only when user tries to drag onto a full plate
    if (isHoveredDrop && isFull) {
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

  function drawTray(ctx, layout, params, state, palette) {
    const { x, y, w, h } = layout.tray;

    // Vertical tray panel along the left side
    ctx.save();
    roundedRectPath(ctx, x, y, w, h, 14);
    ctx.fillStyle = palette.surface;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = palette.border;
    ctx.stroke();

    const hoverItem = state.hoverItem;
    const drag = state.drag;
    layout.trayItems.forEach((item, idx) => {
      const sr = item.slotRect;
      const isHovered = !drag && hoverItem && hoverItem.kind === "tray" && hoverItem.type === item.type;

      if (idx > 0) {
        ctx.beginPath();
        ctx.moveTo(x + 14, sr.y - 6);
        ctx.lineTo(x + w - 14, sr.y - 6);
        ctx.lineWidth = 1;
        ctx.strokeStyle = palette.isLight ? "rgba(212, 195, 163, 0.7)" : "rgba(46, 63, 127, 0.65)";
        ctx.stroke();
      }

      if (isHovered) {
        roundedRectPath(ctx, sr.x, sr.y, sr.w, sr.h, 10);
        ctx.fillStyle = palette.surfaceAlt;
        ctx.fill();
      }

      const wVal = getWeight(params, item.type);
      drawWeightShape(ctx, item.type, item.cx, item.cy, item.r, wVal, palette, {
        hovered: isHovered,
        shadow: true,
        scale: isHovered ? 1.07 : 1
      });

      const label = tr(`topics.balance-scale.shapes.${item.type}.label`, null, item.type);
      ctx.font = `600 ${w < 90 ? 10.5 : 12}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = palette.text;
      ctx.fillText(label, item.cx, item.labelY);
    });

    ctx.restore();
  }

  function drawBottomHint(ctx, layout, height, palette) {
    const hint = tr(
      "topics.balance-scale.trayHint",
      null,
      "Drag shapes onto the plates · Drag off or click a placed shape to remove"
    );
    ctx.save();
    ctx.font = `500 11px system-ui, -apple-system, "Segoe UI", sans-serif`;
    const maxW = Math.max(180, layout.stageW - 12);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = palette.textMuted;
    ctx.fillText(hint, layout.cx, height - 15, maxW);
    ctx.restore();
  }

  function drawStatusBadgeTop(ctx, cx, leftKg, rightKg, palette) {
    const rel = getRelation(leftKg, rightKg);
    const diff = fmtNum(Math.abs(leftKg - rightKg));
    let statusText;
    let accentColor;
    if (rel === "=") {
      statusText = tr("topics.balance-scale.statusBalanced", null, "Balanced (=)");
      accentColor = palette.success;
    } else if (rel === ">") {
      statusText = tr("topics.balance-scale.statusLeftHeavier", null, "Left heavier (>)");
      accentColor = palette.accent;
    } else {
      statusText = tr("topics.balance-scale.statusRightHeavier", null, "Right heavier (<)");
      accentColor = palette.accent;
    }

    const diffText = rel === "="
      ? ""
      : `  ·  ${tr("topics.balance-scale.diffLabel", { diff }, `Δ = ${diff} kg`)}`;
    const full = statusText + diffText;

    ctx.save();
    ctx.font = `700 13px system-ui, -apple-system, "Segoe UI", sans-serif`;
    const textW = ctx.measureText(full).width;
    const pillW = textW + 30;
    const pillH = 30;
    const pillX = cx - pillW * 0.5;
    const pillY = 16;

    roundedRectPath(ctx, pillX, pillY, pillW, pillH, 15);
    ctx.fillStyle = palette.surface;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = accentColor;
    ctx.stroke();

    ctx.fillStyle = accentColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(full, cx, pillY + pillH * 0.5 + 0.5);
    ctx.restore();
  }

  function buildTopicState() {
    return {
      leftPlate: [],
      rightPlate: [],
      currentAngle: 0,
      startAngle: 0,
      targetAngle: 0,
      animElapsed: TILT_DURATION,
      animDuration: TILT_DURATION,
      drag: null,
      hoverPlate: null,
      hoverItem: null,
      layout: null
    };
  }

  window.registerTopic({
    id: "balance-scale",
    categoryKey: "categories.equations",
    category: "Mathematics · Equations",
    titleKey: "topics.balance-scale.title",
    title: "Balance Scale",
    descriptionKey: "topics.balance-scale.description",
    description:
      "Drag geometric weights onto the left and right plates to compare their total mass in kilograms. Drag a weight off a plate or click it to remove it.",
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
      syncTargetAngle(state, params, false);
    },

    onReset(params, state) {
      if (!state) return;
      state.leftPlate = [];
      state.rightPlate = [];
      state.drag = null;
      state.hoverPlate = null;
      state.hoverItem = null;
      syncTargetAngle(state, params, false);
    },

    needsAnimationFrame(state) {
      if (!state) return false;
      return state.animElapsed < state.animDuration || Math.abs(state.currentAngle - state.targetAngle) > 1e-4;
    },

    getGenericFormulaLatex(params, context) {
      const state = context && context.simState;
      const leftKg = state ? calcPlateTotal(state.leftPlate, params) : 0;
      const rightKg = state ? calcPlateTotal(state.rightPlate, params) : 0;
      const rel = getRelation(leftKg, rightKg);
      return `${fmtNum(leftKg)}\\text{ kg} \\;${rel}\\; ${fmtNum(rightKg)}\\text{ kg}`;
    },

    getFormulaLatex(params, context) {
      const state = context && context.simState;
      const leftPlate = state ? state.leftPlate : [];
      const rightPlate = state ? state.rightPlate : [];
      const leftKg = calcPlateTotal(leftPlate, params);
      const rightKg = calcPlateTotal(rightPlate, params);
      const rel = getRelation(leftKg, rightKg);
      const leftExpr = formatNumericSideLatex(leftPlate, params);
      const rightExpr = formatNumericSideLatex(rightPlate, params);
      return `${leftExpr} \\;${rel}\\; ${rightExpr}`;
    },

    getLiveValuesHTML(params, state) {
      const leftPlate = (state && state.leftPlate) || [];
      const rightPlate = (state && state.rightPlate) || [];
      const leftKg = calcPlateTotal(leftPlate, params);
      const rightKg = calcPlateTotal(rightPlate, params);
      const rel = getRelation(leftKg, rightKg);
      const diff = fmtNum(Math.abs(leftKg - rightKg));

      const shapesLine = `${formatShapeSummarySide(leftPlate)}  ${rel}  ${formatShapeSummarySide(rightPlate)}`;
      const numericLine = `${formatNumericSideText(leftPlate, params)}  ${rel}  ${formatNumericSideText(rightPlate, params)}`;
      const totalLine = `${fmtNum(leftKg)} kg  ${rel}  ${fmtNum(rightKg)} kg`;

      const statusClass = rel === "=" ? "is-balanced" : "is-tilted";
      const statusText = rel === "="
        ? tr("topics.balance-scale.statusBalanced", null, "Balanced (=)")
        : rel === ">"
          ? tr("topics.balance-scale.statusLeftHeavier", null, "Left heavier (>)")
          : tr("topics.balance-scale.statusRightHeavier", null, "Right heavier (<)");
      const diffHtml = rel === "="
        ? ""
        : `<span class="scale-status-diff">${escapeHtml(tr("topics.balance-scale.diffLabel", { diff }, `Δ = ${diff} kg`))}</span>`;

      return `
        <div class="scale-live-lines">
          <div class="scale-live-row">
            <span class="scale-live-label">${escapeHtml(tr("topics.balance-scale.lineShapesLabel", null, "Shapes"))}</span>
            <span class="scale-live-expr">${escapeHtml(shapesLine)}</span>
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
        state.drag = null;
        state.hoverPlate = null;
        state.hoverItem = null;
        syncTargetAngle(state, params, false);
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

    onPointerDown(x, y, e, params, state, helpers) {
      if (!state || !state.layout) return false;
      const placed = hitTestPlacedItem(state.layout, x, y);
      if (placed) {
        state.drag = {
          source: placed.side,
          index: placed.index,
          type: placed.type,
          startX: x,
          startY: y,
          x,
          y,
          moved: 0,
          pointerId: e.pointerId
        };
        state.hoverPlate = hitTestDropPlate(state.layout, x, y);
        state.hoverItem = null;
        if (helpers && helpers.setCursor) helpers.setCursor("grabbing");
        if (helpers && helpers.requestRender) helpers.requestRender();
        return true;
      }

      const tray = hitTestTrayItem(state.layout, x, y);
      if (tray) {
        state.drag = {
          source: "tray",
          index: -1,
          type: tray.type,
          startX: x,
          startY: y,
          x,
          y,
          moved: 0,
          pointerId: e.pointerId
        };
        state.hoverPlate = hitTestDropPlate(state.layout, x, y);
        state.hoverItem = null;
        if (helpers && helpers.setCursor) helpers.setCursor("grabbing");
        if (helpers && helpers.requestRender) helpers.requestRender();
        return true;
      }
      return false;
    },

    onPointerMove(x, y, e, params, state, helpers) {
      if (!state || !state.layout) return false;

      if (state.drag) {
        const d = state.drag;
        d.x = x;
        d.y = y;
        d.moved = Math.max(d.moved, Math.hypot(x - d.startX, y - d.startY));
        state.hoverPlate = hitTestDropPlate(state.layout, x, y);
        if (helpers && helpers.setCursor) helpers.setCursor("grabbing");
        if (helpers && helpers.requestRender) helpers.requestRender();
        return true;
      }

      const placed = hitTestPlacedItem(state.layout, x, y);
      let nextHover = null;
      if (placed) {
        nextHover = { kind: "placed", side: placed.side, index: placed.index };
      } else {
        const tray = hitTestTrayItem(state.layout, x, y);
        if (tray) {
          nextHover = { kind: "tray", type: tray.type };
        }
      }

      const prev = state.hoverItem;
      const changed =
        Boolean(prev) !== Boolean(nextHover) ||
        (prev && nextHover && (prev.kind !== nextHover.kind || prev.side !== nextHover.side || prev.index !== nextHover.index || prev.type !== nextHover.type));

      state.hoverItem = nextHover;
      if (helpers && helpers.setCursor) {
        helpers.setCursor(nextHover ? "grab" : "default");
      }
      if (changed && helpers && helpers.requestRender) {
        helpers.requestRender();
      }
      return Boolean(nextHover);
    },

    onPointerUp(x, y, e, params, state, helpers) {
      if (!state || !state.drag) return false;
      const d = state.drag;
      const isCancel = e && e.type === "pointercancel";
      state.drag = null;
      state.hoverPlate = null;

      let changed = false;
      if (!isCancel && state.layout) {
        const dropPlate = hitTestDropPlate(state.layout, x, y);
        const totalMove = Math.max(d.moved, Math.hypot(x - d.startX, y - d.startY));

        if (d.source === "tray") {
          if (dropPlate === "left" && state.leftPlate.length < MAX_PER_PLATE) {
            state.leftPlate.push(d.type);
            changed = true;
          } else if (dropPlate === "right" && state.rightPlate.length < MAX_PER_PLATE) {
            state.rightPlate.push(d.type);
            changed = true;
          }
        } else {
          const srcArr = d.source === "left" ? state.leftPlate : state.rightPlate;
          if (totalMove < CLICK_DRAG_THRESHOLD) {
            // Short click/tap removes the placed shape
            if (d.index >= 0 && d.index < srcArr.length) {
              srcArr.splice(d.index, 1);
              changed = true;
            }
          } else if (!dropPlate) {
            // Dragged off plate removes the shape
            if (d.index >= 0 && d.index < srcArr.length) {
              srcArr.splice(d.index, 1);
              changed = true;
            }
          } else if (dropPlate !== d.source) {
            // Move directly to the other plate if there is space
            const dstArr = dropPlate === "left" ? state.leftPlate : state.rightPlate;
            if (dstArr.length < MAX_PER_PLATE && d.index >= 0 && d.index < srcArr.length) {
              const movedItem = srcArr.splice(d.index, 1)[0];
              dstArr.push(movedItem);
              changed = true;
            }
          }
        }
      }

      if (changed) {
        syncTargetAngle(state, params, false);
        if (typeof state._syncClearBtn === "function") state._syncClearBtn();
        if (helpers && typeof helpers.refreshFormula === "function") helpers.refreshFormula();
      }

      const overItem = state.layout && (hitTestPlacedItem(state.layout, x, y) || hitTestTrayItem(state.layout, x, y));
      if (helpers && helpers.setCursor) helpers.setCursor(overItem ? "grab" : "default");
      if (helpers && helpers.requestRender) helpers.requestRender();
      return true;
    },

    onPointerLeave(state, helpers) {
      if (!state || state.drag) return;
      if (state.hoverItem) {
        state.hoverItem = null;
        if (helpers && helpers.requestRender) helpers.requestRender();
      }
    },

    render(ctx, width, height, params, state, context) {
      const dt = context && Number.isFinite(context.dt) ? context.dt : 0;

      // Ensure target matches current weights and advance simple 3-state ease-out tilt
      syncTargetAngle(state, params, false);
      if (state.animElapsed < state.animDuration) {
        state.animElapsed = Math.min(state.animDuration, state.animElapsed + Math.max(0, dt));
        const p = state.animDuration > 0 ? state.animElapsed / state.animDuration : 1;
        const eased = 1 - Math.pow(1 - p, 3);
        state.currentAngle = state.startAngle + (state.targetAngle - state.startAngle) * eased;
        if (p >= 1) {
          state.currentAngle = state.targetAngle;
        }
      } else {
        state.currentAngle = state.targetAngle;
      }

      const palette = readThemePalette();
      const layout = computeLayout(width, height, state);
      state.layout = layout;

      const leftKg = calcPlateTotal(state.leftPlate, params);
      const rightKg = calcPlateTotal(state.rightPlate, params);
      const relation = getRelation(leftKg, rightKg);

      // Subtle clean canvas backdrop
      ctx.save();
      ctx.fillStyle = palette.bg;
      ctx.fillRect(0, 0, width, height);

      // Soft studio radial vignette behind the balance scale
      const glow = ctx.createRadialGradient(
        layout.cx,
        layout.pivotY + 24,
        10,
        layout.cx,
        layout.pivotY + 24,
        Math.max(width, height) * 0.55
      );
      glow.addColorStop(0, palette.isLight ? "rgba(212, 195, 163, 0.2)" : "rgba(38, 56, 118, 0.26)");
      glow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();

      // Top status pill centered over the scale area
      drawStatusBadgeTop(ctx, layout.cx, leftKg, rightKg, palette);

      // Scale structure
      drawStand(ctx, layout, palette);

      // Pans & placed shapes
      const hoverDrop = state.drag ? state.hoverPlate : null;
      const canDropLeft = state.leftPlate.length < MAX_PER_PLATE || (state.drag && state.drag.source === "left");
      const canDropRight = state.rightPlate.length < MAX_PER_PLATE || (state.drag && state.drag.source === "right");
      drawPanAndItems(ctx, layout.leftPan, state.leftPlate, params, state, layout, palette, hoverDrop === "left", leftKg, !canDropLeft);
      drawPanAndItems(ctx, layout.rightPan, state.rightPlate, params, state, layout, palette, hoverDrop === "right", rightKg, !canDropRight);

      // Beam & fulcrum badge on top of suspension anchors
      drawBeamAndPivot(ctx, layout, state.currentAngle, relation, palette);

      // Vertical shape tray on left side + bottom hint under the scale
      drawTray(ctx, layout, params, state, palette);
      drawBottomHint(ctx, layout, height, palette);

      // Dragged floating weight on top of everything
      if (state.drag) {
        const d = state.drag;
        const wVal = getWeight(params, d.type);
        drawWeightShape(ctx, d.type, d.x, d.y, 26, wVal, palette, {
          lifted: true,
          shadow: true,
          hovered: true,
          scale: 1.08
        });
      }

      if (typeof state._syncClearBtn === "function") {
        state._syncClearBtn();
      }
      return "";
    }
  });
})();
