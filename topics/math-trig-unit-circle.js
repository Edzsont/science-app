(function () {
  function fixNum(n, digits) {
    if (window.formatLabFixed) {
      return window.formatLabFixed(n, digits !== undefined ? digits : 3);
    }
    const v = Math.abs(n) < 1e-9 ? 0 : n;
    return Number(v).toFixed(digits !== undefined ? digits : 3);
  }

  function cleanTrig(val) {
    if (!Number.isFinite(val)) return 0;
    if (Math.abs(val) < 1e-9) return 0;
    if (Math.abs(val - 1) < 1e-9) return 1;
    if (Math.abs(val + 1) < 1e-9) return -1;
    return val;
  }

  function normalizeDeg(deg) {
    if (!Number.isFinite(deg)) return 0;
    let d = deg % 360;
    if (d < 0) d += 360;
    if (Math.abs(d - 360) < 1e-7) d = 0;
    return d;
  }

  function normalizeRad(rad) {
    if (!Number.isFinite(rad)) return 0;
    const twoPi = 2 * Math.PI;
    let r = rad % twoPi;
    if (r < 0) r += twoPi;
    if (Math.abs(r - twoPi) < 1e-7) r = 0;
    return r;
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

  function getRationalPiDescriptor(rad, tolerance) {
    if (!Number.isFinite(rad)) return null;
    const tol = tolerance !== undefined ? tolerance : 5e-5;
    if (Math.abs(rad) <= tol) {
      return {
        isZero: true,
        isFraction: false,
        sign: "",
        num: 0,
        den: 1,
        numText: "0",
        denText: "",
        inline: "0"
      };
    }

    const nearest = Math.round((rad / Math.PI) * 12);
    if (nearest === 0) return null;
    if (Math.abs(rad - (nearest * Math.PI) / 12) > tol) return null;

    const g = gcdInt(nearest, 12);
    const n = nearest / g;
    const den = 12 / g;
    const sign = n < 0 ? "-" : "";
    const absN = Math.abs(n);
    const numText = absN === 1 ? "π" : `${absN}π`;
    const denText = den > 1 ? String(den) : "";
    const isFraction = den > 1;
    const inline = isFraction ? `${sign}${numText}/${denText}` : `${sign}${numText}`;
    return {
      isZero: false,
      isFraction,
      sign,
      num: absN,
      den,
      numText,
      denText,
      inline
    };
  }

  function formatExactPiFraction(rad, tolerance) {
    const desc = getRationalPiDescriptor(rad, tolerance !== undefined ? tolerance : 0.025);
    return desc ? desc.inline : "";
  }

  function formatExactPiStrict(rad) {
    const desc = getRationalPiDescriptor(rad, 5e-5);
    return desc ? desc.inline : "";
  }

  function formatExactAngleEcho(val) {
    if (!Number.isFinite(val)) return "0";
    if (Math.abs(val) < 1e-7) return "0";
    const rounded = Number(val.toFixed(6));
    if (Object.is(rounded, -0) || rounded === 0) return "0";
    return String(rounded);
  }

  function makePiPreset(num, den) {
    const value = Number(((num * Math.PI) / den).toPrecision(8));
    const desc = getRationalPiDescriptor(value, 5e-5);
    return {
      label: desc ? desc.inline : "",
      value,
      fraction: desc && desc.isFraction
        ? { sign: desc.sign, num: desc.numText, den: desc.denText }
        : null
    };
  }

  function syncAngleUnit(p) {
    if (!p) return;
    const curUnit = p.angleUnit === "rad" ? "rad" : "deg";
    if (p._lastAngleUnit === undefined) {
      p._lastAngleUnit = curUnit;
      return;
    }
    if (curUnit !== p._lastAngleUnit) {
      const val = Number(p.angle);
      const safeVal = Number.isFinite(val) ? val : 0;
      if (curUnit === "rad") {
        const radVal = (safeVal * Math.PI) / 180;
        p.angle = Math.abs(radVal) < 1e-9 ? 0 : Number(radVal.toFixed(6));
      } else {
        const degVal = (safeVal * 180) / Math.PI;
        p.angle = Math.abs(degVal) < 1e-9 ? 0 : Number(degVal.toFixed(2));
      }
      p._lastAngleUnit = curUnit;
      p._dragDecimalMode = false;
    }
  }

  function getAngleState(p) {
    const unit = p && p.angleUnit === "rad" ? "rad" : "deg";
    const defaultVal = unit === "rad" ? Math.PI / 4 : 45;
    const rawAngle = Number.isFinite(Number(p && p.angle)) ? Number(p.angle) : defaultVal;
    const rad = unit === "rad" ? rawAngle : (rawAngle * Math.PI) / 180;
    const deg = unit === "deg" ? rawAngle : (rawAngle * 180) / Math.PI;
    const cos = cleanTrig(Math.cos(rad));
    const sin = cleanTrig(Math.sin(rad));
    return {
      unit,
      rawAngle,
      rad,
      deg,
      normDeg: normalizeDeg(deg),
      normRad: normalizeRad(rad),
      cos,
      sin,
      preferDecimal: Boolean(p && p._dragDecimalMode)
    };
  }

  function computeContinuousAngleFromPointer(p, pointerRad) {
    const unit = p && p.angleUnit === "rad" ? "rad" : "deg";
    const a = getAngleState(p);
    const prevRad = a.rad;
    const delta = Math.atan2(Math.sin(pointerRad - prevRad), Math.cos(pointerRad - prevRad));
    let nextRad = prevRad + delta;
    if (Math.abs(nextRad) < 1e-4) nextRad = 0;

    if (unit === "rad") {
      return {
        unit,
        rad: nextRad,
        value: Number((Math.round(nextRad * 100) / 100).toFixed(2))
      };
    }
    const nextDeg = (nextRad * 180) / Math.PI;
    return {
      unit,
      rad: nextRad,
      value: Number((Math.round(nextDeg * 10) / 10).toFixed(1))
    };
  }

  function updateAngleFromPointerRad(p, pointerRad) {
    const next = computeContinuousAngleFromPointer(p, pointerRad);
    p.angle = next.value;
    p._lastAngleUnit = next.unit;
    p._dragDecimalMode = true;
  }

  function formatReadoutRowValue(val, unit, isInput, preferDecimal, userFrac) {
    if (isInput && !preferDecimal && userFrac) {
      if (unit === "rad") {
        const dec = `(${fixNum(val, 2)} rad)`;
        if (userFrac.kind === "pi") {
          if (userFrac.isFraction) {
            return {
              value: `${userFrac.inline} ${dec}`,
              fraction: { sign: userFrac.sign, num: userFrac.numText, den: userFrac.denText },
              suffix: dec
            };
          }
          return { value: `${userFrac.inline} ${dec}`, fraction: null, suffix: "" };
        }
        if (userFrac.isFraction) {
          return {
            value: `${userFrac.inline} rad ${dec}`,
            fraction: { sign: userFrac.sign, num: userFrac.numText, den: userFrac.denText },
            suffix: `rad ${dec}`
          };
        }
      } else if (userFrac.isFraction) {
        return {
          value: `${userFrac.inline}°`,
          fraction: { sign: userFrac.sign, num: userFrac.numText, den: userFrac.denText },
          suffix: "°"
        };
      }
    }
    if (unit === "rad") {
      if (preferDecimal) {
        if (Math.abs(val) < 1e-7) {
          return { value: "0 rad", fraction: null, suffix: "" };
        }
        return { value: `${fixNum(val, 2)} rad`, fraction: null, suffix: "" };
      }
      const desc = getRationalPiDescriptor(val, 5e-5);
      if (desc && desc.isZero) {
        return { value: "0 rad", fraction: null, suffix: "" };
      }
      if (desc) {
        const dec = `(${fixNum(val, 2)} rad)`;
        if (desc.isFraction) {
          return {
            value: `${desc.inline} ${dec}`,
            fraction: { sign: desc.sign, num: desc.numText, den: desc.denText },
            suffix: dec
          };
        }
        return { value: `${desc.inline} ${dec}`, fraction: null, suffix: "" };
      }
      const numTxt = isInput ? formatExactAngleEcho(val) : fixNum(val, 2);
      return { value: `${numTxt} rad`, fraction: null, suffix: "" };
    }
    return { value: `${formatExactAngleEcho(val)}°`, fraction: null, suffix: "" };
  }

  function getAngleReadoutRows(p) {
    const a = getAngleState(p);
    const unit = a.unit;
    const turn = unit === "rad" ? 2 * Math.PI : 360;
    const tol = unit === "rad" ? 1e-4 : 1e-3;
    const translate = (key, fallback) => {
      if (typeof window.t === "function") {
        const res = window.t(key);
        if (res !== key) return res;
      }
      return fallback;
    };

    let actual = a.rawAngle;
    if (Math.abs(actual) <= tol) actual = 0;

    let smallest = ((actual % turn) + turn) % turn;
    if (Math.abs(smallest) <= tol || Math.abs(smallest - turn) <= tol) {
      smallest = 0;
    }

    const oppositeVal = actual >= 0
      ? (smallest === 0 ? -turn : smallest - turn)
      : (smallest === 0 ? turn : smallest);
    const oppositeKey = actual >= 0 ? "negative" : "positive";
    const oppositeLabel = actual >= 0
      ? translate("math.unitCircleReadoutNegative", "Negative")
      : translate("math.unitCircleReadoutPositive", "Positive");

    const userFrac = !a.preferDecimal && window.getLabParamFraction
      ? window.getLabParamFraction(p, "angle")
      : null;
    const inputFormatted = formatReadoutRowValue(actual, unit, true, a.preferDecimal, userFrac);
    const oppositeFormatted = formatReadoutRowValue(oppositeVal, unit, false, a.preferDecimal, null);
    const smallestFormatted = formatReadoutRowValue(smallest, unit, false, a.preferDecimal, null);

    return [
      {
        key: "input",
        label: translate("math.unitCircleReadoutInput", "Input"),
        value: inputFormatted.value,
        fraction: inputFormatted.fraction,
        suffix: inputFormatted.suffix
      },
      {
        key: oppositeKey,
        label: oppositeLabel,
        value: oppositeFormatted.value,
        fraction: oppositeFormatted.fraction,
        suffix: oppositeFormatted.suffix
      },
      {
        key: "smallest",
        label: unit === "rad"
          ? translate("math.unitCircleReadoutSmallestRad", "Smallest (0–2π)")
          : translate("math.unitCircleReadoutSmallestDeg", "Smallest (0°–360°)"),
        value: smallestFormatted.value,
        fraction: smallestFormatted.fraction,
        suffix: smallestFormatted.suffix
      }
    ];
  }

  function getQuadrantLabel(cos, sin) {
    if (Math.abs(sin) < 1e-6) {
      return cos >= 0 ? window.t("math.axisPosX") : window.t("math.axisNegX");
    }
    if (Math.abs(cos) < 1e-6) {
      return sin >= 0 ? window.t("math.axisPosY") : window.t("math.axisNegY");
    }
    if (cos > 0 && sin > 0) return window.t("math.quadrantI");
    if (cos < 0 && sin > 0) return window.t("math.quadrantII");
    if (cos < 0 && sin < 0) return window.t("math.quadrantIII");
    return window.t("math.quadrantIV");
  }

  function getAngleBadgeSpec(a, p) {
    const userFrac = !a.preferDecimal && p && window.getLabParamFraction
      ? window.getLabParamFraction(p, "angle")
      : null;
    if (a.unit === "rad") {
      if (a.preferDecimal) {
        const txt = Math.abs(a.rawAngle) < 1e-7 ? "0" : fixNum(a.rawAngle, 2);
        return {
          fraction: null,
          suffix: "",
          text: `α = ${txt} rad`
        };
      }
      if (userFrac) {
        if (userFrac.kind === "pi") {
          return {
            fraction: userFrac.isFraction ? userFrac : null,
            suffix: "",
            text: `α = ${userFrac.inline}`
          };
        }
        return {
          fraction: userFrac.isFraction ? userFrac : null,
          suffix: " rad",
          text: `α = ${userFrac.inline} rad`
        };
      }
      const desc = getRationalPiDescriptor(a.rawAngle, 5e-5);
      if (desc) {
        return {
          fraction: desc.isFraction ? desc : null,
          suffix: "",
          text: `α = ${desc.inline}`
        };
      }
      return {
        fraction: null,
        suffix: "",
        text: `α = ${formatExactAngleEcho(a.rawAngle)} rad`
      };
    }
    if (userFrac && !a.preferDecimal) {
      return {
        fraction: userFrac.isFraction ? userFrac : null,
        suffix: "°",
        text: `α = ${userFrac.inline}°`
      };
    }
    return {
      fraction: null,
      suffix: "",
      text: `α = ${formatExactAngleEcho(a.rawAngle)}°`
    };
  }

  function drawBadge(ctx, width, height, px, py, text, color, opts) {
    const canvasEngine = window.LabCore && window.LabCore.canvas;
    if (!canvasEngine || typeof canvasEngine.placeNonOverlappingLabelBox !== "function") return;
    const isLight =
      typeof document !== "undefined" &&
      document.documentElement.dataset.theme === "light";

    const baseFont = "600 11px monospace";
    ctx.save();
    ctx.font = baseFont;
    const textW = typeof canvasEngine.measureRichBadgeText === "function"
      ? canvasEngine.measureRichBadgeText(ctx, text, baseFont)
      : ctx.measureText(text).width;
    const padX = 6;
    const boxW = textW + padX * 2;
    const boxH = 19;

    const placed = canvasEngine.placeNonOverlappingLabelBox(width, height, px, py, boxW, boxH, {
      align: (opts && opts.align) || "center",
      valign: (opts && opts.valign) || "above",
      anchorRadius: (opts && opts.anchorRadius) || 5
    });

    const r = 5;
    ctx.beginPath();
    ctx.moveTo(placed.lx + r, placed.ly);
    ctx.lineTo(placed.lx + boxW - r, placed.ly);
    ctx.quadraticCurveTo(placed.lx + boxW, placed.ly, placed.lx + boxW, placed.ly + r);
    ctx.lineTo(placed.lx + boxW, placed.ly + boxH - r);
    ctx.quadraticCurveTo(placed.lx + boxW, placed.ly + boxH, placed.lx + boxW - r, placed.ly + boxH);
    ctx.lineTo(placed.lx + r, placed.ly + boxH);
    ctx.quadraticCurveTo(placed.lx, placed.ly + boxH, placed.lx, placed.ly + boxH - r);
    ctx.lineTo(placed.lx, placed.ly + r);
    ctx.quadraticCurveTo(placed.lx, placed.ly, placed.lx + r, placed.ly);
    ctx.closePath();

    ctx.fillStyle = isLight ? "rgba(255, 255, 255, 0.94)" : "rgba(15, 23, 42, 0.92)";
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.78;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    ctx.globalAlpha = 0.98;
    ctx.fillStyle = isLight ? "#0f172a" : "#e2e8f0";
    ctx.textBaseline = "middle";
    if (typeof canvasEngine.fillRichBadgeText === "function") {
      canvasEngine.fillRichBadgeText(ctx, text, placed.lx + padX, placed.ly + boxH / 2 + 0.5, baseFont);
    } else {
      ctx.fillText(text, placed.lx + padX, placed.ly + boxH / 2 + 0.5);
    }
    ctx.restore();
  }

  function drawAngleBadge(ctx, width, height, px, py, badgeSpec, color, opts) {
    if (!badgeSpec || !badgeSpec.fraction || !badgeSpec.fraction.isFraction) {
      drawBadge(ctx, width, height, px, py, badgeSpec ? badgeSpec.text : "", color, opts);
      return;
    }

    const canvasEngine = window.LabCore && window.LabCore.canvas;
    if (!canvasEngine || typeof canvasEngine.drawTokenBadge !== "function") return;
    const tokens = badgeSpec.suffix
      ? ["α = ", badgeSpec.fraction, badgeSpec.suffix]
      : ["α = ", badgeSpec.fraction];
    canvasEngine.drawTokenBadge(ctx, width, height, px, py, tokens, color, {
      align: (opts && opts.align) || "center",
      valign: (opts && opts.valign) || "above",
      anchorRadius: (opts && opts.anchorRadius) || 5
    });
  }

  window.registerTopic({
    id: "unit-circle",
    categoryKey: "trigonometry",
    category: "Mathematics • Trigonometry",
    title: "Unit Circle (sin & cos)",
    defaultColor: "#38bdf8",
    disablePanZoom: true,
    singleTabOnly: true,
    hidePlotColor: true,
    hideFormulaCard: true,
    hideLiveDetailsCard: true,
    hideCanvasLegend: true,
    hideAnnotationToggles: true,
    alwaysShowPoint: true,
    genericFormula: [
      String.raw`x^2 + y^2 = 1`,
      String.raw`\cos(\alpha) = x, \quad \sin(\alpha) = y`
    ].join("\n"),
    description: "Drag the point on the unit circle or adjust the angle α (in degrees or radians) to see how cos(α) and sin(α) change.",
    animated: false,
    sliders: [
      {
        id: "angle",
        labelKey: "topics.unit-circle.sliders.angle",
        label: "α - angle",
        min: -360,
        max: 360,
        step: 1,
        default: 45,
        unit: "°",
        unitParam: "angleUnit",
        unitDefault: "deg",
        enablePiInput: true,
        formatInputValue(val, p) {
          if (p && p.angleUnit === "rad" && !p._dragDecimalMode) {
            const piStr = formatExactPiStrict(val);
            if (piStr) return piStr;
          }
          return formatExactAngleEcho(val);
        },
        getPresets(p) {
          if (!p || p.angleUnit !== "rad") return [];
          return [
            makePiPreset(-1, 1),
            makePiPreset(-1, 2),
            makePiPreset(1, 6),
            makePiPreset(1, 4),
            makePiPreset(1, 3),
            makePiPreset(1, 2),
            makePiPreset(1, 1),
            makePiPreset(3, 2),
            makePiPreset(2, 1)
          ];
        },
        getReadoutRows(p) {
          return getAngleReadoutRows(p);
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
      }
    ],
    onParamChange(p) {
      syncAngleUnit(p);
    },
    getDefaultView(width, height) {
      const canvasEngine = window.LabCore && window.LabCore.canvas;
      const baseScale = (canvasEngine && canvasEngine.BASE_SCALE) || 32;
      const minZoom = (canvasEngine && canvasEngine.MIN_ZOOM) || 0.05;
      const maxZoom = (canvasEngine && canvasEngine.MAX_ZOOM) || 50;
      const w = Math.max(80, Number(width) || 800);
      const h = Math.max(80, Number(height) || 500);
      // Circle diameter = 2 * scale = 85% of the smaller canvas dimension, centered at (0, 0)
      const targetScale = 0.425 * Math.min(w, h);
      const zoom = Math.min(maxZoom, Math.max(minZoom, targetScale / baseScale));
      return { zoom, offsetX: 0, offsetY: 0 };
    },
    getFormulaLatex(p) {
      const a = getAngleState(p);
      const userFrac = !a.preferDecimal && window.getLabParamFraction
        ? window.getLabParamFraction(p, "angle")
        : null;
      let angleLatex;
      if (a.unit === "rad") {
        if (userFrac && userFrac.kind === "pi") {
          angleLatex = String.raw`\alpha = ${userFrac.latex}`;
        } else if (userFrac) {
          angleLatex = String.raw`\alpha = ${userFrac.latex}\text{ rad}`;
        } else {
          angleLatex = String.raw`\alpha = ${fixNum(a.rawAngle, 2)}\text{ rad}`;
        }
      } else {
        angleLatex = userFrac
          ? String.raw`\alpha = ${userFrac.latex}^\circ`
          : String.raw`\alpha = ${fixNum(a.rawAngle, 1)}^\circ`;
      }
      return [
        angleLatex,
        String.raw`\cos(\alpha) = ${fixNum(a.cos, 3)}, \quad \sin(\alpha) = ${fixNum(a.sin, 3)}`
      ].join("\n");
    },
    getLiveValuesHTML(p) {
      const a = getAngleState(p);
      const userFrac = !a.preferDecimal && window.getLabParamFraction
        ? window.getLabParamFraction(p, "angle")
        : null;
      const formatFracHtml = window.LabCore && window.LabCore.utils && window.LabCore.utils.formatFractionHTML;
      let piSuffix = "";
      if (userFrac && userFrac.kind === "pi" && formatFracHtml) {
        piSuffix = ` = ${formatFracHtml(userFrac)}`;
      } else {
        const piFrac = formatExactPiFraction(a.rad);
        piSuffix = piFrac && piFrac !== "0" ? ` = ${piFrac}` : "";
      }
      const tanLine = Math.abs(a.cos) >= 1e-6
        ? window.t("math.unitCircleTan", { val: fixNum(a.sin / a.cos, 3) })
        : window.t("math.unitCircleTanUndefined");
      const ident = a.cos * a.cos + a.sin * a.sin;
      return [
        window.t("math.unitCircleAngle", {
          deg: fixNum(a.deg, 1),
          rad: fixNum(a.rad, 3),
          piSuffix
        }),
        window.t("math.unitCircleCos", { val: fixNum(a.cos, 3) }),
        window.t("math.unitCircleSin", { val: fixNum(a.sin, 3) }),
        tanLine,
        window.t("math.unitCircleIdentity", { val: fixNum(ident, 3) }),
        window.t("math.unitCircleQuadrant", { loc: getQuadrantLabel(a.cos, a.sin) })
      ].join("<br>");
    },
    getInteractiveHandles(p) {
      const a = getAngleState(p);
      return [
        { id: "point", x: a.cos, y: a.sin, hitRadius: 20 }
      ];
    },
    dragInteractiveHandle(handleId, worldX, worldY, p) {
      if (handleId !== "point") return { paramsChanged: false };
      if (Math.hypot(worldX, worldY) > 1e-6) {
        const pointerRad = Math.atan2(worldY, worldX);
        updateAngleFromPointerRad(p, pointerRad);
        return { paramsChanged: true };
      }
      return { paramsChanged: false };
    },
    snapToInteractiveCurve(worldX, worldY, p, view, maxPixelDistOrOpts) {
      const opts = maxPixelDistOrOpts && typeof maxPixelDistOrOpts === "object"
        ? maxPixelDistOrOpts
        : { maxPixelDist: maxPixelDistOrOpts };
      const maxPixelDist = opts.maxPixelDist;
      const scale = 32 * (view && Number.isFinite(view.zoom) ? view.zoom : 1);
      const d = Math.hypot(worldX, worldY);
      if (d < 1e-6) return null;
      const pixDist = Math.abs(d - 1) * scale;
      if (maxPixelDist !== undefined && pixDist > maxPixelDist) return null;

      const sx = cleanTrig(worldX / d);
      const sy = cleanTrig(worldY / d);
      const preview = computeContinuousAngleFromPointer(p, Math.atan2(sy, sx));
      const hoverLabel = preview.unit === "rad"
        ? `α = ${fixNum(preview.value, 2)} rad`
        : `α = ${fixNum(preview.value, 1)}°`;

      return {
        handleId: "point",
        x: sx,
        y: sy,
        dist: pixDist,
        hoverLabel
      };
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
      const hoveredHandleId = options && options.hoveredHandleId;
      const draggingHandleId = options && options.draggingHandleId;
      const plotColor = (p && p.plotColor) || "#38bdf8";
      const isLight =
        typeof document !== "undefined" &&
        document.documentElement.dataset.theme === "light";

      const cosColor = isLight ? "#d97706" : "#f59e0b";
      const sinColor = isLight ? "#059669" : "#10b981";

      const a = getAngleState(p);
      const px = cx + a.cos * scale;
      const py = cy - a.sin * scale;

      const canvasEngine = window.LabCore && window.LabCore.canvas;

      // Unit Circle x^2 + y^2 = 1
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, scale, 0, Math.PI * 2);
      if (isActive) {
        ctx.fillStyle = plotColor;
        ctx.globalAlpha = isLight ? 0.045 : 0.065;
        ctx.fill();
      }
      ctx.strokeStyle = plotColor;
      ctx.globalAlpha = isActive ? 0.92 : 0.45;
      ctx.lineWidth = isActive ? 2.8 : 2;
      ctx.stroke();
      ctx.restore();

      if (isActive) {
        // Angle sector & arc at origin (CCW for alpha > 0, CW for alpha < 0)
        const arcR = Math.min(48, Math.max(22, scale * 0.22));
        const twoPi = 2 * Math.PI;
        const absRad = Math.abs(a.rad);
        const fullTurns = Math.floor((absRad + 1e-4) / twoPi);
        let arcRad = 0;
        let extraTurns = 0;
        if (absRad >= 1e-4) {
          const rem = absRad % twoPi;
          if (Math.abs(rem) < 1e-4 || Math.abs(rem - twoPi) < 1e-4) {
            arcRad = a.rad > 0 ? twoPi : -twoPi;
            extraTurns = Math.max(0, fullTurns - 1);
          } else {
            arcRad = a.rad > 0 ? a.normRad : -normalizeRad(-a.rad);
            extraTurns = fullTurns;
          }
        }

        if (Math.abs(arcRad) > 1e-4 || extraTurns > 0) {
          ctx.save();
          if (Math.abs(arcRad) > 1e-4) {
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.arc(cx, cy, arcR, 0, -arcRad, arcRad > 0);
            ctx.closePath();
            ctx.fillStyle = plotColor;
            ctx.globalAlpha = isLight ? 0.14 : 0.18;
            ctx.fill();

            ctx.beginPath();
            ctx.arc(cx, cy, arcR, 0, -arcRad, arcRad > 0);
            ctx.strokeStyle = plotColor;
            ctx.globalAlpha = 0.88;
            ctx.lineWidth = 2;
            ctx.stroke();
          }

          // Subtle concentric revolution rings when angle spans more than one full turn
          const ringCount = Math.min(3, extraTurns);
          for (let tIdx = 1; tIdx <= ringCount; tIdx++) {
            const ringR = arcR + tIdx * 5;
            ctx.beginPath();
            ctx.arc(cx, cy, ringR, 0, twoPi);
            ctx.strokeStyle = plotColor;
            ctx.globalAlpha = Math.max(0.24, 0.52 - tIdx * 0.1);
            ctx.lineWidth = 1.35;
            ctx.stroke();
          }

          // Directional arrowhead at end of arc to clearly distinguish + (CCW) vs - (CW) angles
          if (Math.abs(arcRad) >= 0.14 || extraTurns > 0) {
            const tipAngle = Math.abs(arcRad) >= 0.14 ? arcRad : (a.rad >= 0 ? 0.01 : -0.01);
            const tipX = cx + arcR * Math.cos(tipAngle);
            const tipY = cy - arcR * Math.sin(tipAngle);
            const dir = a.rad >= 0 ? 1 : -1;
            const tx = dir * (-Math.sin(tipAngle));
            const ty = dir * (-Math.cos(tipAngle));
            const tangentAngle = Math.atan2(ty, tx);
            const arrowLen = 7.5;
            const wingAngle = 0.5;
            ctx.strokeStyle = plotColor;
            ctx.globalAlpha = 0.92;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(tipX, tipY);
            ctx.lineTo(
              tipX - arrowLen * Math.cos(tangentAngle - wingAngle),
              tipY - arrowLen * Math.sin(tangentAngle - wingAngle)
            );
            ctx.moveTo(tipX, tipY);
            ctx.lineTo(
              tipX - arrowLen * Math.cos(tangentAngle + wingAngle),
              tipY - arrowLen * Math.sin(tangentAngle + wingAngle)
            );
            ctx.lineCap = "round";
            ctx.stroke();
          }
          ctx.restore();
        }

        // Dashed orthogonal projection guides from P(cos alpha, sin alpha) to both axes
        if (Math.abs(a.cos) > 1e-4 && Math.abs(a.sin) > 1e-4) {
          ctx.save();
          ctx.lineWidth = 1.4;
          ctx.setLineDash([4, 4]);

          // Vertical guide from P to (cos alpha, 0)
          ctx.strokeStyle = cosColor;
          ctx.globalAlpha = 0.42;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px, cy);
          ctx.stroke();

          // Horizontal guide from P to (0, sin alpha)
          ctx.strokeStyle = sinColor;
          ctx.globalAlpha = 0.42;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(cx, py);
          ctx.stroke();

          ctx.restore();
        }

        // Cosine segment along horizontal x-axis: (0, 0) -> (cos alpha, 0)
        if (Math.abs(a.cos) > 1e-4) {
          ctx.save();
          ctx.strokeStyle = cosColor;
          ctx.lineWidth = 4;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(px, cy);
          ctx.stroke();

          ctx.fillStyle = cosColor;
          ctx.beginPath();
          ctx.arc(px, cy, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Sine segment along vertical y-axis: (0, 0) -> (0, sin alpha)
        if (Math.abs(a.sin) > 1e-4) {
          ctx.save();
          ctx.strokeStyle = sinColor;
          ctx.lineWidth = 4;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx, py);
          ctx.stroke();

          ctx.fillStyle = sinColor;
          ctx.beginPath();
          ctx.arc(cx, py, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Right-angle markers at axis projections
        const legX = Math.abs(px - cx);
        const legY = Math.abs(py - cy);
        if (legX >= 18 && legY >= 18) {
          const sq = 8;
          const sx = px >= cx ? -sq : sq;
          const sy = py <= cy ? -sq : sq;
          ctx.save();
          ctx.strokeStyle = isLight ? "rgba(15, 23, 42, 0.5)" : "rgba(226, 232, 240, 0.5)";
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(px + sx, cy);
          ctx.lineTo(px + sx, cy + sy);
          ctx.lineTo(px, cy + sy);
          ctx.stroke();
          ctx.restore();
        }

        // Radius line from origin to P(cos alpha; sin alpha)
        ctx.save();
        ctx.strokeStyle = plotColor;
        ctx.lineWidth = 2.4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(px, py);
        ctx.stroke();
        ctx.restore();

        // Origin marker
        ctx.save();
        ctx.fillStyle = isLight ? "#0f172a" : "#f8fafc";
        ctx.beginPath();
        ctx.arc(cx, cy, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Reserve movable point, origin, and axis endpoints before placing badges
        if (canvasEngine && typeof canvasEngine.registerAnchorCircle === "function") {
          canvasEngine.registerAnchorCircle(px, py, 12);
          canvasEngine.registerAnchorCircle(cx, cy, 8);
          if (Math.abs(a.cos) > 1e-4) canvasEngine.registerAnchorCircle(px, cy, 6);
          if (Math.abs(a.sin) > 1e-4) canvasEngine.registerAnchorCircle(cx, py, 6);
        }

        // Always show cos(α) on horizontal axis, sin(α) on vertical axis, and α label
        const cosAnchorX = legX >= 24 ? (cx + px) / 2 : cx;
        drawBadge(
          ctx,
          width,
          height,
          cosAnchorX,
          cy,
          `cos(α) = ${fixNum(a.cos, 3)}`,
          cosColor,
          {
            align: legX >= 24 ? "center" : (a.cos >= 0 ? "right" : "left"),
            valign: a.sin >= 0 ? "below" : "above",
            anchorRadius: 7
          }
        );

        const sinAnchorY = legY >= 24 ? (cy + py) / 2 : cy;
        drawBadge(
          ctx,
          width,
          height,
          cx,
          sinAnchorY,
          `sin(α) = ${fixNum(a.sin, 3)}`,
          sinColor,
          {
            align: a.cos >= 0 ? "left" : "right",
            valign: legY >= 24 ? "middle" : (a.sin >= 0 ? "above" : "below"),
            anchorRadius: 7
          }
        );

        const bisector = -arcRad / 2;
        const lblR = arcR + (extraTurns > 0 ? Math.min(3, extraTurns) * 5 : 0) + 20;
        const angleBadgeSpec = getAngleBadgeSpec(a, p);
        drawAngleBadge(
          ctx,
          width,
          height,
          cx + lblR * Math.cos(bisector),
          cy + lblR * Math.sin(bisector),
          angleBadgeSpec,
          plotColor,
          { align: "center", valign: "middle", anchorRadius: 5 }
        );
      }

      if (window.renderCurvePoint) {
        window.renderCurvePoint(ctx, width, height, {
          x: a.cos,
          y: a.sin,
          color: plotColor,
          isActive,
          isHovered: hoveredHandleId === "point",
          isDragging: draggingHandleId === "point",
          hideLabel: true,
          tabIndex: options && options.tabIndex,
          view
        });
      }

      return "";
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
