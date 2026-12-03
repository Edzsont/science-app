window.registerTopic({
  id: "projectile-motion",
  category: "Physics • Kinematics",
  title: "Projectile Motion in Gravity",
  defaultColor: "#f59e0b",
  description: "Launch a projectile under uniform downward gravity and observe its parabolic trajectory, range, and peak height.",
  animated: true,
  sliders: [
    { id: "v0", label: "Initial Speed (v₀)", min: 5, max: 45, step: 1, default: 25, unit: "m/s" },
    { id: "angle", label: "Launch Angle (θ)", min: 10, max: 85, step: 1, default: 45, unit: "°" },
    { id: "g", label: "Gravity (g)", min: 1.6, max: 20, step: 0.1, default: 9.8, unit: "m/s²" }
  ],
  init() {
    return { t: 0, trail: [] };
  },
  onParamChange(p, state) {
    state.t = 0;
    state.trail = [];
  },
  getFormulaLatex(p) {
    return String.raw`x(t) = v_0 \cos(${p.angle}^\circ)t, \quad y(t) = v_0 \sin(${p.angle}^\circ)t - \frac{1}{2}gt^2`;
  },
  getLiveValuesHTML(p, state) {
    const rad = (p.angle * Math.PI) / 180;
    const vx = p.v0 * Math.cos(rad);
    const vy = p.v0 * Math.sin(rad);
    const tFlight = (2 * vy) / p.g;
    const maxH = (vy * vy) / (2 * p.g);
    const range = vx * tFlight;
    return `Max Height: ${maxH.toFixed(2)} m<br>Total Range: ${range.toFixed(2)} m<br>Flight Time: ${tFlight.toFixed(2)} s`;
  },
  step(dt, p, state) {
    const rad = (p.angle * Math.PI) / 180;
    const vx = p.v0 * Math.cos(rad);
    const vy = p.v0 * Math.sin(rad);
    const tFlight = (2 * vy) / p.g;

    state.t += dt;
    if (state.t > tFlight) {
      state.t = 0;
      state.trail = [];
    }
    const x = vx * state.t;
    const y = Math.max(0, vy * state.t - 0.5 * p.g * state.t * state.t);
    state.trail.push({ x, y });
  },
  render(ctx, width, height, p, state) {
    const groundY = height - 45;
    const startX = 50;
    const scale = Math.min((width - 100) / 140, (height - 90) / 70);
    const plotColor = p.plotColor || "#f59e0b";

    // Ground
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(width, groundY);
    ctx.stroke();

    // Trail
    if (state.trail.length > 1) {
      ctx.save();
      ctx.strokeStyle = plotColor;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      state.trail.forEach((pt, idx) => {
        const px = startX + pt.x * scale;
        const py = groundY - pt.y * scale;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.restore();
    }

    // Projectile Ball
    const rad = (p.angle * Math.PI) / 180;
    const x = p.v0 * Math.cos(rad) * state.t;
    const y = Math.max(0, p.v0 * Math.sin(rad) * state.t - 0.5 * p.g * state.t * state.t);
    const bx = startX + x * scale;
    const by = groundY - y * scale;

    ctx.fillStyle = plotColor;
    ctx.beginPath();
    ctx.arc(bx, by, 8, 0, Math.PI * 2);
    ctx.fill();

    return `t = ${state.t.toFixed(2)}s | x = ${x.toFixed(1)}m, y = ${y.toFixed(1)}m`;
  }
});