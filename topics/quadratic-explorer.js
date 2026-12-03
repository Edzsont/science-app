window.registerTopic({
  id: "quadratic-explorer",
  category: "Mathematics • Algebra",
  title: "Quadratic Function Explorer",
  genericFormula: String.raw`f(x) = ax^2 + bx + c`,
  description: "Adjust coefficients a, b, and c to see how the parabola opens, shifts, and intersects the x-axis.",
  animated: false,
  sliders: [
    { id: "a", label: "a - curvature", min: -3, max: 3, step: 0.05, default: 1, unit: "" },
    { id: "b", label: "b - linear slope", min: -8, max: 8, step: 0.1, default: 0, unit: "" },
    { id: "c", label: "c - y-intercept", min: -10, max: 10, step: 0.1, default: 0, unit: "" }
  ],
  getFormulaLatex(p) {
    const signB = p.b >= 0 ? "+" : "-";
    const signC = p.c >= 0 ? "+" : "-";
    return `f(x) = ${p.a}x^2 ${signB} ${Math.abs(p.b)}x ${signC} ${Math.abs(p.c)}`;
  },
  getLiveValuesHTML(p) {
    if (Math.abs(p.a) < 1e-6) {
      return `Linear line (a = 0)<br>y-intercept: (0, ${p.c})`;
    }
    const vx = -p.b / (2 * p.a);
    const vy = p.a * vx * vx + p.b * vx + p.c;
    const disc = p.b * p.b - 4 * p.a * p.c;
    let rootsText = "No real roots (Δ < 0)";
    if (disc > 0) {
      const r1 = (-p.b - Math.sqrt(disc)) / (2 * p.a);
      const r2 = (-p.b + Math.sqrt(disc)) / (2 * p.a);
      rootsText = `Roots: x₁ = ${r1.toFixed(2)}, x₂ = ${r2.toFixed(2)}`;
    } else if (Math.abs(disc) < 1e-6) {
      rootsText = `Double root: x = ${vx.toFixed(2)}`;
    }
    return `Vertex: (${vx.toFixed(2)}, ${vy.toFixed(2)})<br>Discriminant Δ = ${disc.toFixed(2)}<br>${rootsText}`;
  },
  render(ctx, width, height, p) {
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

    // Plot Parabola
    ctx.strokeStyle = p.plotColor || "#38bdf8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let px = 0; px <= width; px += 2) {
      const x = (px - cx) / scale;
      const y = p.a * x * x + p.b * x + p.c;
      const py = cy - y * scale;
      if (px === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Draw Vertex
    if (Math.abs(p.a) >= 1e-6) {
      const vx = -p.b / (2 * p.a);
      const vy = p.a * vx * vx + p.b * vx + p.c;
      ctx.fillStyle = "#34d399";
      ctx.beginPath();
      ctx.arc(cx + vx * scale, cy - vy * scale, 6, 0, Math.PI * 2);
      ctx.fill();
      return `Vertex: (${vx.toFixed(2)}, ${vy.toFixed(2)})`;
    }
    return `Slope: ${p.b}`;
  }
});