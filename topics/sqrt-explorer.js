window.registerTopic({
  id: "sqrt-explorer",
  category: "Mathematics • Algebra",
  title: "Square Root Function Explorer",
  genericFormula: String.raw`f(x) = \pm a\sqrt{\pm x + b} + c`,
  description: "Adjust parameters a, b, and c and toggle ±a or ±x to explore f(x) = ±a√(±x + b) + c, reflections, shifts, endpoint, and domain/range.",
  animated: false,
  sliders: [
    {
      id: "signA",
      type: "toggle",
      label: "sign of a - vertical reflection",
      default: 1,
      options: [
        { label: "-a", value: -1 },
        { label: "+a", value: 1 }
      ]
    },
    { id: "a", label: "a - vertical stretch", min: -5, max: 5, step: 0.05, default: 1, unit: "" },
    {
      id: "signX",
      type: "toggle",
      label: "sign of x - horizontal reflection",
      default: 1,
      options: [
        { label: "-x", value: -1 },
        { label: "+x", value: 1 }
      ]
    },
    { id: "b", label: "b - horizontal shift", min: -8, max: 8, step: 0.5, default: 0, unit: "" },
    { id: "c", label: "c - vertical shift", min: -8, max: 8, step: 0.5, default: 0, unit: "" }
  ],
  onParamChange(p) {
    if (p._lastSignA === undefined) p._lastSignA = 1;
    if (p._lastA === undefined) p._lastA = 1;

    if (p.signA !== p._lastSignA) {
      // User toggled -a / +a: flip 'a' to match the selected sign
      if (p.signA < 0 && p.a > 0) p.a = -p.a;
      else if (p.signA > 0 && p.a < 0) p.a = -p.a;
    } else if (p.a !== p._lastA) {
      // User moved slider or typed a number for 'a': sync the toggle
      if (p.a < 0) p.signA = -1;
      else if (p.a > 0) p.signA = 1;
    }

    p._lastSignA = p.signA;
    p._lastA = p.a;
  },
  getFormulaLatex(p) {
    const effA = p.a === 0 ? 0 : p.a;
    const coeffA = effA === 1 ? "" : effA === -1 ? "-" : `${Number(effA.toPrecision(8))}`;
    const xTerm = p.signX === -1 ? "-x" : "x";
    const signB = p.b >= 0 ? "+" : "-";
    const signC = p.c >= 0 ? "+" : "-";
    const inner = p.b === 0 ? xTerm : `${xTerm} ${signB} ${Math.abs(p.b)}`;
    const outer = p.c === 0 ? "" : ` ${signC} ${Math.abs(p.c)}`;
    return String.raw`f(x) = ${coeffA}\sqrt{${inner}}${outer}`;
  },
  getLiveValuesHTML(p) {
    const effA = p.a;
    const startX = -p.b / p.signX;
    const startY = p.c;

    const domainText = p.signX > 0
      ? `[${startX.toFixed(2)}, +∞)`
      : `(-∞, ${startX.toFixed(2)}]`;

    const rangeText = effA > 0
      ? `[${startY.toFixed(2)}, +∞)`
      : effA < 0
      ? `(-∞, ${startY.toFixed(2)}]`
      : `{${startY.toFixed(2)}}`;

    let xInterceptText = "No x-intercept";
    if (Math.abs(effA) >= 1e-6) {
      const target = -p.c / effA;
      if (target >= 0) {
        const xInt = (target * target - p.b) / p.signX;
        xInterceptText = `x-intercept: (${xInt.toFixed(2)}, 0)`;
      }
    } else if (Math.abs(p.c) < 1e-6) {
      xInterceptText = `All x in ${domainText}`;
    }

    const yInterceptText = p.b >= 0
      ? `y-intercept: (0, ${(effA * Math.sqrt(p.b) + p.c).toFixed(2)})`
      : "No real y-intercept (x = 0 outside domain)";

    return `Endpoint: (${startX.toFixed(2)}, ${startY.toFixed(2)})<br>` +
           `Domain: ${domainText}<br>` +
           `Range: ${rangeText}<br>` +
           `${xInterceptText}<br>${yInterceptText}`;
  },
  render(ctx, width, height, p) {
    const effA = p.a;
    const scale = 32; // pixels per unit
    const cx = width / 2;
    const cy = height / 2;

    // Grid lines
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 1;
    for (let x = cx % scale; x < width; x += scale) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
    }
    for (let y = cy % scale; y < height; y += scale) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
    }

    // Axes
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(width, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, height); ctx.stroke();

    // Axis ticks
    ctx.fillStyle = "#64748b";
    ctx.font = "11px monospace";
    for (let unit = -12; unit <= 12; unit++) {
      if (unit === 0) continue;
      const tx = cx + unit * scale;
      const ty = cy - unit * scale;
      if (tx > 10 && tx < width - 10) {
        ctx.fillText(unit.toString(), tx - 6, cy + 14);
      }
      if (ty > 10 && ty < height - 10) {
        ctx.fillText(unit.toString(), cx + 6, ty + 4);
      }
    }

    // Plot f(x) = effA * sqrt(signX * x + b) + c
    const startX = -p.b / p.signX;
    const endPx = cx + startX * scale;
    const endPy = cy - p.c * scale;

    ctx.strokeStyle = p.plotColor || "#38bdf8";
    ctx.lineWidth = 3;
    ctx.beginPath();

    if (p.signX > 0) {
      let started = false;
      if (endPx >= 0 && endPx <= width) {
        ctx.moveTo(endPx, endPy);
        started = true;
      }
      const minPx = Math.max(0, Math.ceil(endPx));
      for (let px = minPx; px <= width; px += 1.5) {
        const x = (px - cx) / scale;
        const rad = x + p.b;
        if (rad < 0) continue;
        const y = effA * Math.sqrt(rad) + p.c;
        const py = cy - y * scale;
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
    } else {
      let started = false;
      const maxPx = Math.min(width, Math.floor(endPx));
      for (let px = 0; px <= maxPx; px += 1.5) {
        const x = (px - cx) / scale;
        const rad = -x + p.b;
        if (rad < 0) continue;
        const y = effA * Math.sqrt(rad) + p.c;
        const py = cy - y * scale;
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      if (endPx >= 0 && endPx <= width) {
        if (!started) ctx.moveTo(endPx, endPy);
        else ctx.lineTo(endPx, endPy);
      }
    }
    ctx.stroke();

    // Draw Endpoint
    ctx.fillStyle = "#34d399";
    ctx.beginPath();
    ctx.arc(endPx, endPy, 6, 0, Math.PI * 2);
    ctx.fill();

    const dirSymbol = p.signX > 0 ? "≥" : "≤";
    return `Endpoint: (${startX.toFixed(2)}, ${p.c.toFixed(2)}) | Domain: x ${dirSymbol} ${startX.toFixed(2)}`;
  }
});