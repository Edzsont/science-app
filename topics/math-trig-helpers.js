(function () {
  function fmt(n) {
    if (window.formatLabNum) return window.formatLabNum(n);
    const clean = Number(Number(n).toPrecision(8));
    return clean === 0 ? 0 : clean;
  }

  function fix(n, digits) {
    if (window.formatLabFixed) return window.formatLabFixed(n, digits);
    const d = digits === undefined ? 2 : digits;
    const val = Math.abs(n) < Math.pow(10, -d) * 0.5 ? 0 : n;
    return Number(val).toFixed(d);
  }

  function getOmega(p) {
    const freq = Number(p && p.freq !== undefined ? p.freq : 1);
    return p && p.freqMode === "f" ? 2 * Math.PI * freq : freq;
  }

  function makeTrigSliders(ampKey) {
    const resolvedAmpKey = ampKey === "A_stretch" || ampKey === "A_amp"
      ? `topics.trig.sliders.${ampKey}`
      : (ampKey && ampKey.indexOf("stretch") !== -1 ? "topics.trig.sliders.A_stretch" : "topics.trig.sliders.A_amp");
    return [
      { id: "A", labelKey: resolvedAmpKey, label: ampKey || "A - amplitude", min: -5, max: 5, step: 0.05, default: 1, unit: "" },
      {
        id: "freqMode",
        type: "toggle",
        labelKey: "topics.trig.sliders.freqMode",
        label: "frequency mode",
        default: "omega",
        options: [
          { label: "ω", value: "omega" },
          { label: "f", value: "f" }
        ]
      },
      {
        id: "freq",
        label: "ω - angular frequency",
        getLabel(p) {
          const key = p && p.freqMode === "f" ? "topics.trig.sliders.freqF" : "topics.trig.sliders.freqOmega";
          return window.t ? window.t(key) : (p && p.freqMode === "f" ? "f - frequency" : "ω - angular frequency");
        },
        min: -6,
        max: 6,
        step: 0.05,
        default: 1,
        unit: ""
      },
      { id: "phi", labelKey: "topics.trig.sliders.phi", label: "φ - phase", min: -6.28, max: 6.28, step: 0.05, default: 0, unit: "" },
      { id: "c", labelKey: "topics.trig.sliders.c", label: "c - vertical shift", min: -8, max: 8, step: 0.1, default: 0, unit: "" }
    ];
  }

  function syncFreqMode(p) {
    if (p._lastFreqMode === undefined) p._lastFreqMode = "omega";
    if (p.freqMode !== p._lastFreqMode) {
      if (p.freqMode === "f") {
        p.freq = Number((p.freq / (2 * Math.PI)).toPrecision(6));
      } else {
        p.freq = Number((p.freq * 2 * Math.PI).toPrecision(6));
      }
      p._lastFreqMode = p.freqMode;
    }
  }

  function getGenericWaveLatex(fnLatex, p, context) {
    const lhs = context && context.graphName && context.graphName.latexCall
      ? context.graphName.latexCall
      : "f(x)";
    const argLatex = p && p.freqMode === "f"
      ? String.raw`2\pi f x + \varphi`
      : String.raw`\omega x + \varphi`;
    return String.raw`${lhs} = A${fnLatex}(${argLatex}) + c`;
  }

  function latexVal(p, key, opts) {
    if (window.formatLabLatexVal) return window.formatLabLatexVal(p, key, opts);
    const val = fmt(p && p[key]);
    if (opts && opts.coeffFor) {
      if (val === 0) return "0";
      if (val === 1) return opts.coeffFor;
      if (val === -1) return `-${opts.coeffFor}`;
      return `${opts.abs ? fmt(Math.abs(val)) : val}${opts.coeffFor}`;
    }
    return String(opts && opts.abs ? fmt(Math.abs(val)) : val);
  }

  function formatWaveLatex(fnLatex, p, context) {
    const lhs = context && context.graphName && context.graphName.latexCall
      ? context.graphName.latexCall
      : "f(x)";
    const A = fmt(p.A);
    const freq = fmt(p.freq);
    const phi = fmt(p.phi);
    const c = fmt(p.c);

    let xTerm = "0";
    if (freq !== 0) {
      if (p.freqMode === "f") {
        if (freq === 1) {
          xTerm = String.raw`2\pi x`;
        } else if (freq === -1) {
          xTerm = String.raw`-2\pi x`;
        } else if (freq < 0) {
          xTerm = String.raw`-2\pi \cdot ${latexVal(p, "freq", { abs: true })}x`;
        } else {
          xTerm = String.raw`2\pi \cdot ${latexVal(p, "freq")}x`;
        }
      } else {
        xTerm = freq === 1 ? "x" : freq === -1 ? "-x" : latexVal(p, "freq", { coeffFor: "x" });
      }
    }

    let inner = xTerm;
    if (phi !== 0) {
      if (xTerm === "0") {
        inner = latexVal(p, "phi");
      } else {
        inner = `${xTerm} ${phi >= 0 ? "+" : "-"} ${latexVal(p, "phi", { abs: true })}`;
      }
    }

    const coeffA = A === 1 ? "" : A === -1 ? "-" : latexVal(p, "A");
    const outer = c === 0 ? "" : ` ${c >= 0 ? "+" : "-"} ${latexVal(p, "c", { abs: true })}`;
    return String.raw`${lhs} = ${coeffA}${fnLatex}(${inner})${outer}`;
  }

  function getDefaultWaveTrackerX(p) {
    const omega = getOmega(p);
    if (Math.abs(omega) < 1e-9) return 0;
    return -p.phi / omega;
  }

  function transformWaveTrackerX(x, prevP, nextP) {
    if (!Number.isFinite(x)) return getDefaultWaveTrackerX(nextP);
    if (prevP && nextP && prevP.freqMode !== nextP.freqMode) {
      return x;
    }
    const prevOmega = getOmega(prevP);
    const nextOmega = getOmega(nextP);
    if (Math.abs(nextOmega) < 1e-6) return x;
    const u = prevOmega * x + prevP.phi;
    return (u - nextP.phi) / nextOmega;
  }

  function formatFreqSummary(p) {
    const omega = getOmega(p);
    const fVal = omega / (2 * Math.PI);
    const freqIsF = p && p.freqMode === "f";
    const hasFreqFrac = Boolean(window.getLabParamFraction && window.getLabParamFraction(p, "freq"));
    const omegaStr = !freqIsF && hasFreqFrac && window.formatLabLiveVal
      ? window.formatLabLiveVal(p, "freq", 2)
      : fix(omega, 2);
    const fStr = freqIsF && hasFreqFrac && window.formatLabLiveVal
      ? window.formatLabLiveVal(p, "freq", 3)
      : fix(fVal, 3);
    const freqLine = window.t
      ? window.t("math.freqSummary", { omega: omegaStr, f: fStr })
      : `ω = ${omegaStr} rad, f = ${fStr} Hz`;
    const phiStr = window.formatLabLiveVal ? window.formatLabLiveVal(p, "phi", 2) : fix(p.phi, 2);
    const phaseLine = window.t
      ? window.t("math.phaseRad", { phi: phiStr })
      : `Phase: φ = ${phiStr} rad`;
    return `${freqLine}<br>${phaseLine}`;
  }

  function getWaveTransformGizmo(p) {
    const omega = getOmega(p);
    const hasFreq = Math.abs(omega) >= 1e-6;
    const ax = hasFreq ? -p.phi / omega : 0;
    const ay = Number.isFinite(Number(p && p.c)) ? Number(p.c) : 0;
    const cv = (key, d) => (window.formatLabCanvasVal
      ? window.formatLabCanvasVal(p, key, d === undefined ? 2 : d)
      : fix(p && p[key], d));
    const freqIsF = p && p.freqMode === "f";
    let axTok = fix(ax, 2);
    if (Math.abs(ax) < 1e-9) {
      axTok = "0";
    } else if (!freqIsF && window.getLabParamFraction && window.getLabParamFraction(p, "phi") && window.formatLabCanvasVal) {
      if (Math.abs(Number(p.freq) - 1) < 1e-9) {
        axTok = window.formatLabCanvasVal(p, "phi", 2, { negate: true });
      } else if (Math.abs(Number(p.freq) + 1) < 1e-9) {
        axTok = window.formatLabCanvasVal(p, "phi", 2);
      }
    }
    const ayTok = cv("c", 2);
    const phiTok = cv("phi", 2);
    const aTok = cv("A", 2);
    const freqTok = cv("freq", 2);
    const freqPrefix = freqIsF ? "f = " : "ω = ";
    return {
      anchor: { x: ax, y: ay },
      controls: [
        { id: "anchor", kind: "anchor", readout: ["(", axTok, "; ", ayTok, ")"] },
        { id: "shiftX", kind: "shiftX", readout: ["φ = ", phiTok] },
        { id: "shiftY", kind: "shiftY", readout: ["c = ", ayTok] },
        { id: "stretchY", kind: "stretchY", offsetX: -44, offsetY: 0, readout: ["A = ", aTok] },
        { id: "stretchX", kind: "stretchX", offsetX: 0, offsetY: 44, readout: [freqPrefix, freqTok] }
      ]
    };
  }

  function applyWaveTransformGizmo(handleId, info, p) {
    if (handleId === "anchor") {
      const startOmega = getOmega(info.startParams);
      if (Math.abs(startOmega) >= 1e-6) {
        if (info.snapToGrid) {
          const startAx = -(Number(info.startParams.phi) || 0) / startOmega;
          const nextAx = info.snapGridX(startAx + info.dxWorld);
          const nextPhi = Number((-startOmega * nextAx).toFixed(6));
          p.phi = Object.is(nextPhi, -0) || Math.abs(nextPhi) < 1e-9 ? 0 : nextPhi;
        } else {
          p.phi = info.snapCoord(info.startParams.phi - startOmega * info.dxWorld, 0.02);
        }
      }
      p.c = info.snapShiftY((Number(info.startParams.c) || 0) + info.dyWorld);
      return { paramsChanged: true };
    }
    if (handleId === "shiftX") {
      const startOmega = getOmega(info.startParams);
      if (Math.abs(startOmega) >= 1e-6) {
        if (info.snapToGrid) {
          const startAx = -(Number(info.startParams.phi) || 0) / startOmega;
          const nextAx = info.snapGridX(startAx + info.dxWorld);
          const nextPhi = Number((-startOmega * nextAx).toFixed(6));
          p.phi = Object.is(nextPhi, -0) || Math.abs(nextPhi) < 1e-9 ? 0 : nextPhi;
        } else {
          p.phi = info.snapCoord(info.startParams.phi - startOmega * info.dxWorld, 0.02);
        }
        return { paramsChanged: true };
      }
      return { paramsChanged: false };
    }
    if (handleId === "shiftY") {
      p.c = info.snapShiftY((Number(info.startParams.c) || 0) + info.dyWorld);
      return { paramsChanged: true };
    }
    if (handleId === "stretchY") {
      p.A = info.snapCoord(info.startParams.A + info.dyPx / 45, 0.05);
      return { paramsChanged: true };
    }
    if (handleId === "stretchX") {
      const factor = Math.exp(-info.dxPx / 120);
      const startFreq = Number(info.startParams.freq) || 0;
      const startPhi = Number(info.startParams.phi) || 0;
      if (Math.abs(startFreq) >= 1e-4) {
        const nextFreq = startFreq * factor;
        const clampedFreq = Math.abs(nextFreq) < 0.02 ? (nextFreq >= 0 ? 0.02 : -0.02) : nextFreq;
        const actualFactor = clampedFreq / startFreq;
        p.freq = info.snapCoord(clampedFreq, p.freqMode === "f" ? 0.01 : 0.02);
        p.phi = info.snapCoord(startPhi * actualFactor, 0.02);
      } else {
        p.freq = info.snapCoord(info.dxPx / 120, 0.02);
      }
      return { paramsChanged: true };
    }
    return { paramsChanged: false };
  }

  function resetWaveTransformAnchor(p) {
    p.phi = 0;
    p.c = 0;
    return { paramsChanged: true };
  }

  function getDefaultWaveView(width) {
    const w = Number(width) || 800;
    const zoom = w >= 560 ? 2 : w >= 420 ? 1.5 : 1;
    return { zoom, offsetX: 0, offsetY: 0 };
  }

  function renderWaveNameSign(topic, ctx, width, height, p, options, tx, ty, plotColor, fallbackX) {
    if (!options || !options.graphName) return;
    const canvasMod = window.LabCore && window.LabCore.canvas;
    if (!canvasMod || !canvasMod.renderGraphNameSign) return;
    const view = options.view;
    const isActive = options.isActive !== false;
    let signAnchor = canvasMod.findCurveSignAnchor(topic, p, width, height, view, {
      tabIndex: options.tabIndex,
      trackerX: tx,
      trackerY: ty
    });
    if (!signAnchor && Number.isFinite(fallbackX)) {
      const { scale, cx, cy } = canvasMod.getCoordinateMetrics(width, height, view);
      const fy = topic.evaluateAtX(fallbackX, p);
      if (Number.isFinite(fy)) {
        const fpx = cx + fallbackX * scale;
        const fpy = cy - fy * scale;
        signAnchor = {
          px: Math.max(24, Math.min(width - 24, fpx)),
          py: Math.max(30, Math.min(height - 30, fpy)),
          align: fpx > width * 0.7 ? "left" : "right",
          valign: fpy < 68 ? "below" : "above"
        };
      }
    }
    if (signAnchor) {
      canvasMod.renderGraphNameSign(ctx, width, height, {
        px: signAnchor.px,
        py: signAnchor.py,
        text: options.graphName.canvasText,
        color: plotColor,
        isActive,
        align: signAnchor.align,
        valign: signAnchor.valign,
        anchorRadius: 5,
        drawLeader: true
      });
    }
  }

  window.TrigLabHelpers = {
    getOmega,
    makeTrigSliders,
    syncFreqMode,
    getGenericWaveLatex,
    formatWaveLatex,
    getDefaultWaveTrackerX,
    transformWaveTrackerX,
    formatFreqSummary,
    getWaveTransformGizmo,
    applyWaveTransformGizmo,
    resetWaveTransformAnchor,
    getDefaultWaveView,
    renderWaveNameSign
  };
})();
