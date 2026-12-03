window.registerTopic({
  id: "lorentz-force",
  category: "Physics • Electromagnetism",
  title: "Charged Particle in Electric & Magnetic Fields",
  description: "Observe how a moving charged particle curves in a magnetic field (B) and accelerates in a vertical electric field (E).",
  animated: true,
  sliders: [
    { id: "q", label: "Charge (q)", min: -2, max: 2, step: 0.5, default: 1, unit: "C" },
    { id: "B", label: "Magnetic Field (B_z)", min: -2, max: 2, step: 0.1, default: 0.8, unit: "T" },
    { id: "E", label: "Electric Field (E_y)", min: -40, max: 40, step: 5, default: 0, unit: "N/C" },
    { id: "v0", label: "Initial Speed (v_x)", min: 40, max: 180, step: 10, default: 100, unit: "m/s" }
  ],
  init(p) {
    return { x: 80, y: 0, vx: p.v0, vy: 0, initialized: false, trail: [] };
  },
  onParamChange(p, state) {
    state.initialized = false;
  },
  getFormulaLatex(p) {
    return String.raw`\vec{F} = q(\vec{E} + \vec{v} \times \vec{B})`;
  },
  getLiveValuesHTML(p, state) {
    const speed = Math.hypot(state.vx || p.v0, state.vy || 0);
    return `Charge q = ${p.q} C<br>Particle Speed |v| = ${speed.toFixed(1)} m/s`;
  },
  step(dt, p, state, width, height) {
    if (!state.initialized) {
      state.x = width * 0.25;
      state.y = height * 0.5;
      state.vx = p.v0;
      state.vy = 0;
      state.trail = [];
      state.initialized = true;
    }

    // Sub-step integration for smooth circular/cycloid paths
    const subSteps = 8;
    const h = dt / subSteps;
    const mass = 1.0;

    for (let i = 0; i < subSteps; i++) {
      // F = q*(E + v x B), with B along +z: (v x B)_x = vy*B, (v x B)_y = -vx*B
      const ax = (p.q * state.vy * p.B) / mass;
      const ay = (p.q * (p.E - state.vx * p.B)) / mass;

      state.vx += ax * h;
      state.vy += ay * h;
      state.x += state.vx * h;
      state.y += state.vy * h;
    }

    state.trail.push({ x: state.x, y: state.y });
    if (state.trail.length > 260) state.trail.shift();

    // Wrap around edges if particle leaves viewport
    if (state.x < 0 || state.x > width || state.y < 0 || state.y > height) {
      state.initialized = false;
    }
  },
  render(ctx, width, height, p, state) {
    // Draw Magnetic Field symbols (dots for +B out of screen, crosses for -B into screen)
    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.fillStyle = "rgba(148, 163, 184, 0.35)";
    const spacing = 48;
    for (let gx = spacing / 2; gx < width; gx += spacing) {
      for (let gy = spacing / 2; gy < height; gy += spacing) {
        if (p.B > 0.05) {
          ctx.beginPath();
          ctx.arc(gx, gy, 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.B < -0.05) {
          ctx.beginPath();
          ctx.moveTo(gx - 3, gy - 3); ctx.lineTo(gx + 3, gy + 3);
          ctx.moveTo(gx + 3, gy - 3); ctx.lineTo(gx - 3, gy + 3);
          ctx.stroke();
        }
      }
    }

    const plotColor = p.plotColor || "#38bdf8";

    // Draw Trail
    if (state.trail.length > 1) {
      ctx.strokeStyle = plotColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      state.trail.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
    }

    // Draw Particle
    ctx.fillStyle = plotColor;
    ctx.beginPath();
    ctx.arc(state.x, state.y, 8, 0, Math.PI * 2);
    ctx.fill();

    return `Pos: (${Math.round(state.x)}, ${Math.round(state.y)}) | B = ${p.B} T, E = ${p.E} N/C`;
  }
});