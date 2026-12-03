(function() {
  const canvas = document.getElementById("labCanvas");
  const ctx = canvas.getContext("2d");
  const topicNav = document.getElementById("topicNav");
  const topicTitle = document.getElementById("topicTitle");
  const topicCategoryBadge = document.getElementById("topicCategoryBadge");
  const topicDescription = document.getElementById("topicDescription");
  const genericFormulaDisplay = document.getElementById("genericFormulaDisplay");
  const formulaDisplay = document.getElementById("formulaDisplay");
  const liveValuesDisplay = document.getElementById("liveValuesDisplay");
  const slidersContainer = document.getElementById("slidersContainer");
  const overlayReadout = document.getElementById("canvasOverlayReadout");
  const simTransportControls = document.getElementById("simTransportControls");
  const playPauseBtn = document.getElementById("playPauseBtn");
  const resetSimBtn = document.getElementById("resetSimBtn");

  const STORAGE_KEY = "mathPhysicsLab.activeTopicId";
  const COLOR_STORAGE_PREFIX = "mathPhysicsLab.plotColor.";
  const DEFAULT_PLOT_COLOR = "#38bdf8";
  const PRESET_COLORS = [
    "#38bdf8", // Sky Blue
    "#34d399", // Emerald
    "#f59e0b", // Amber
    "#f472b6", // Pink
    "#a78bfa", // Violet
    "#f87171"  // Coral Red
  ];

  let activeTopic = null;
  let params = {};
  let simState = {};
  let isPlaying = true;
  let lastTimestamp = 0;
  let syncParamUI = {};

  // Resize canvas cleanly for crisp HiDPI rendering
  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resizeCanvas);

  function getGenericFormulaLatex(topic) {
    if (topic.genericFormula) return topic.genericFormula;
    if (typeof topic.getFormulaLatex === "function" && Array.isArray(topic.sliders)) {
      const defaults = {};
      topic.sliders.forEach(s => { defaults[s.id] = s.default; });
      try {
        return topic.getFormulaLatex(defaults);
      } catch (_) {}
    }
    return "";
  }

  function renderMathTo(el, latex) {
    if (!el) return;
    if (!latex) {
      el.textContent = "";
      return;
    }
    if (window.katex) {
      window.katex.render(latex, el, { throwOnError: false });
    } else {
      el.textContent = latex;
    }
  }

  // Build Sidebar Navigation grouped by category
  function buildSidebar() {
    const groups = {};
    window.LAB_TOPICS.forEach((t, idx) => {
      if (!groups[t.category]) groups[t.category] = [];
      groups[t.category].push({ topic: t, idx });
    });

    topicNav.innerHTML = "";
    Object.keys(groups).forEach(cat => {
      const heading = document.createElement("div");
      heading.className = "nav-group-title";
      heading.textContent = cat;
      topicNav.appendChild(heading);

      groups[cat].forEach(({ topic, idx }) => {
        const btn = document.createElement("button");
        btn.className = "topic-btn";
        btn.textContent = topic.title;
        btn.dataset.index = idx;
        btn.dataset.topicId = topic.id || String(idx);

        btn.addEventListener("click", () => {
          selectTopic(idx);
          document.getElementById("sidebar").classList.remove("open");
        });
        topicNav.appendChild(btn);
      });
    });
  }

  function renderMath(latex) {
    renderMathTo(formulaDisplay, latex);
  }

  function renderGenericFormula() {
    if (!activeTopic || !genericFormulaDisplay) return;
    const latex = getGenericFormulaLatex(activeTopic);
    genericFormulaDisplay.style.display = latex ? "" : "none";
    renderMathTo(genericFormulaDisplay, latex);
  }

  function persistActiveTopic(topic, index) {
    const id = topic.id || String(index);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch (_) {}
    try {
      if (window.location.hash !== `#${encodeURIComponent(id)}`) {
        window.history.replaceState(null, "", `#${encodeURIComponent(id)}`);
      }
    } catch (_) {}
  }

  function getSavedTopicIndex() {
    let savedId = "";
    if (window.location.hash && window.location.hash.length > 1) {
      savedId = decodeURIComponent(window.location.hash.slice(1));
    }
    if (!savedId) {
      try {
        savedId = localStorage.getItem(STORAGE_KEY) || "";
      } catch (_) {}
    }
    if (!savedId) return 0;

    const byId = window.LAB_TOPICS.findIndex(t => t.id === savedId);
    if (byId !== -1) return byId;

    const asNum = Number(savedId);
    if (!Number.isNaN(asNum) && asNum >= 0 && asNum < window.LAB_TOPICS.length) {
      return asNum;
    }
    return 0;
  }

  function getSavedPlotColor(topic) {
    const fallback = topic.defaultColor || DEFAULT_PLOT_COLOR;
    if (!topic || !topic.id) return fallback;
    try {
      return localStorage.getItem(COLOR_STORAGE_PREFIX + topic.id) || fallback;
    } catch (_) {
      return fallback;
    }
  }

  function savePlotColor(topic, color) {
    if (!topic || !topic.id) return;
    try {
      localStorage.setItem(COLOR_STORAGE_PREFIX + topic.id, color);
    } catch (_) {}
  }

  function refreshAllParamUI() {
    Object.keys(syncParamUI).forEach(id => {
      syncParamUI[id]();
    });
  }

  function selectTopic(index) {
    activeTopic = window.LAB_TOPICS[index];
    if (!activeTopic) return;

    persistActiveTopic(activeTopic, index);

    document.querySelectorAll(".topic-btn").forEach(b => {
      b.classList.toggle("active", Number(b.dataset.index) === index);
    });

    topicCategoryBadge.textContent = activeTopic.category;
    topicTitle.textContent = activeTopic.title;
    topicDescription.textContent = activeTopic.description;

    renderGenericFormula();

    // Initialize default parameter values (supports toggles, synchronized slider + text input, and color selector)
    params = {
      plotColor: getSavedPlotColor(activeTopic)
    };
    syncParamUI = {};
    slidersContainer.innerHTML = "";
    activeTopic.sliders.forEach(s => {
      params[s.id] = s.default;

      const item = document.createElement("div");
      item.className = "slider-item";

      if (s.type === "toggle") {
        const row = document.createElement("div");
        row.className = "slider-label-row toggle-row";

        const labelSpan = document.createElement("span");
        labelSpan.textContent = s.label;

        const toggleGroup = document.createElement("div");
        toggleGroup.className = "toggle-switch-group";
        toggleGroup.setAttribute("role", "button");
        toggleGroup.tabIndex = 0;

        // Ensure negative / minus option is always on the left
        const orderedOptions = [...s.options].sort((a, b) => {
          const aNeg = (typeof a.value === "number" && a.value < 0) || String(a.label).trim().startsWith("-");
          const bNeg = (typeof b.value === "number" && b.value < 0) || String(b.label).trim().startsWith("-");
          if (aNeg && !bNeg) return -1;
          if (!aNeg && bNeg) return 1;
          return 0;
        });

        let currentIdx = Math.max(0, orderedOptions.findIndex(opt => opt.value === s.default));

        const optionEls = orderedOptions.map(opt => {
          const optSpan = document.createElement("span");
          optSpan.className = "toggle-option-btn" + (opt.value === s.default ? " active" : "");
          optSpan.textContent = opt.label;
          toggleGroup.appendChild(optSpan);
          return optSpan;
        });

        syncParamUI[s.id] = () => {
          const idx = orderedOptions.findIndex(opt => opt.value === params[s.id]);
          if (idx !== -1) currentIdx = idx;
          optionEls.forEach((el, i) => {
            el.classList.toggle("active", i === currentIdx);
          });
        };

        function cycleToggle() {
          currentIdx = (currentIdx + 1) % orderedOptions.length;
          const nextOpt = orderedOptions[currentIdx];
          params[s.id] = nextOpt.value;
          if (activeTopic.onParamChange) {
            activeTopic.onParamChange(params, simState);
          }
          refreshAllParamUI();
          updateFormulaAndReadout();
        }

        // Clicking anywhere on the toggle panel cycles to the next state
        toggleGroup.addEventListener("click", cycleToggle);
        toggleGroup.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            cycleToggle();
          }
        });

        row.appendChild(labelSpan);
        row.appendChild(toggleGroup);
        item.appendChild(row);
        slidersContainer.appendChild(item);
        return;
      }

      const row = document.createElement("div");
      row.className = "slider-label-row";

      const labelSpan = document.createElement("span");
      labelSpan.textContent = s.label;

      const inputGroup = document.createElement("div");
      inputGroup.className = "param-input-group";

      const textInput = document.createElement("input");
      textInput.type = "text";
      textInput.inputMode = "decimal";
      textInput.className = "param-num-input";
      textInput.id = `num-${s.id}`;
      textInput.value = s.default;
      textInput.setAttribute("aria-label", `${s.label} value`);

      inputGroup.appendChild(textInput);

      if (s.unit) {
        const unitSpan = document.createElement("span");
        unitSpan.className = "param-unit";
        unitSpan.textContent = s.unit;
        inputGroup.appendChild(unitSpan);
      }

      row.appendChild(labelSpan);
      row.appendChild(inputGroup);

      const rangeInput = document.createElement("input");
      rangeInput.type = "range";
      rangeInput.min = s.min;
      rangeInput.max = s.max;
      rangeInput.step = s.step;
      rangeInput.value = s.default;

      syncParamUI[s.id] = () => {
        const val = params[s.id];
        if (val < parseFloat(rangeInput.min)) rangeInput.min = val;
        if (val > parseFloat(rangeInput.max)) rangeInput.max = val;
        rangeInput.value = val;
        if (document.activeElement !== textInput) {
          textInput.value = val;
          textInput.classList.remove("invalid");
        }
      };

      function applyValue(val, source) {
        params[s.id] = val;
        if (activeTopic.onParamChange) {
          activeTopic.onParamChange(params, simState);
        }
        if (source !== "range") {
          if (val < parseFloat(rangeInput.min)) rangeInput.min = val;
          if (val > parseFloat(rangeInput.max)) rangeInput.max = val;
          rangeInput.value = val;
        }
        if (source !== "text") {
          textInput.value = val;
        }
        textInput.classList.remove("invalid");
        refreshAllParamUI();
        updateFormulaAndReadout();
      }

      rangeInput.addEventListener("input", () => {
        applyValue(parseFloat(rangeInput.value), "range");
      });

      textInput.addEventListener("input", () => {
        const raw = textInput.value.trim();
        const normalized = raw.replace(/,/g, ".");
        if (
          normalized === "" ||
          normalized === "-" ||
          normalized === "." ||
          normalized === "-."
        ) {
          textInput.classList.remove("invalid");
          return;
        }

        let parsed = Number(normalized);
        if (Number.isNaN(parsed) && window.math) {
          try {
            const evaluated = window.math.evaluate(normalized);
            if (typeof evaluated === "number" && Number.isFinite(evaluated)) {
              parsed = Number(evaluated.toPrecision(8));
            }
          } catch (_) {}
        }

        if (!Number.isNaN(parsed) && Number.isFinite(parsed)) {
          applyValue(parsed, "text");
        } else {
          textInput.classList.add("invalid");
        }
      });

      textInput.addEventListener("blur", () => {
        textInput.classList.remove("invalid");
        textInput.value = params[s.id];
      });

      textInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          textInput.blur();
        }
      });

      item.appendChild(row);
      item.appendChild(rangeInput);
      slidersContainer.appendChild(item);
    });

    // Color Selector row at the bottom of Parameters
    const colorRow = document.createElement("div");
    colorRow.className = "color-control-row";

    const colorLabel = document.createElement("span");
    colorLabel.textContent = "Plot color";

    const colorGroup = document.createElement("div");
    colorGroup.className = "color-picker-group";

    const colorInput = document.createElement("input");
    colorInput.type = "color";
    colorInput.className = "param-color-input";
    colorInput.value = params.plotColor;
    colorInput.setAttribute("aria-label", "Custom plot color");

    const swatchEls = PRESET_COLORS.map(hex => {
      const swatch = document.createElement("button");
      swatch.type = "button";
      swatch.className = "color-swatch-btn";
      swatch.style.backgroundColor = hex;
      swatch.title = hex;
      swatch.setAttribute("aria-label", `Select color ${hex}`);
      swatch.addEventListener("click", () => {
        setPlotColor(hex);
      });
      colorGroup.appendChild(swatch);
      return { hex, el: swatch };
    });

    function setPlotColor(hex) {
      params.plotColor = hex;
      colorInput.value = hex;
      savePlotColor(activeTopic, hex);
      swatchEls.forEach(({ hex: h, el }) => {
        el.classList.toggle("active", h.toLowerCase() === hex.toLowerCase());
      });
    }

    colorInput.addEventListener("input", () => {
      setPlotColor(colorInput.value);
    });

    colorGroup.appendChild(colorInput);
    colorRow.appendChild(colorLabel);
    colorRow.appendChild(colorGroup);
    slidersContainer.appendChild(colorRow);

    setPlotColor(params.plotColor);

    // Show Play/Pause/Reset only for animated physics topics
    simTransportControls.style.display = activeTopic.animated ? "flex" : "none";
    simTransportControls.style.gap = "8px";
    isPlaying = true;
    playPauseBtn.textContent = "Pause";

    simState = activeTopic.init ? activeTopic.init(params) : {};
    updateFormulaAndReadout();
    resizeCanvas();
  }

  function updateFormulaAndReadout() {
    if (!activeTopic) return;
    renderMath(activeTopic.getFormulaLatex(params));
    liveValuesDisplay.innerHTML = activeTopic.getLiveValuesHTML
      ? activeTopic.getLiveValuesHTML(params, simState)
      : "";
  }

  playPauseBtn.addEventListener("click", () => {
    isPlaying = !isPlaying;
    playPauseBtn.textContent = isPlaying ? "Pause" : "Play";
  });

  resetSimBtn.addEventListener("click", () => {
    if (activeTopic && activeTopic.init) {
      simState = activeTopic.init(params);
      updateFormulaAndReadout();
    }
  });

  // Main 60fps Render Loop
  function loop(timestamp) {
    const dt = Math.min((timestamp - lastTimestamp) / 1000, 0.05) || 0.016;
    lastTimestamp = timestamp;

    if (activeTopic) {
      const width = canvas.parentElement.clientWidth;
      const height = canvas.parentElement.clientHeight;

      if (activeTopic.animated && isPlaying && activeTopic.step) {
        activeTopic.step(dt, params, simState, width, height);
        updateFormulaAndReadout();
      }

      ctx.clearRect(0, 0, width, height);
      const readoutText = activeTopic.render(ctx, width, height, params, simState);
      overlayReadout.textContent = readoutText || "";
    }

    requestAnimationFrame(loop);
  }

  // Scientific Calculator Logic (using Math.js)
  const calcDrawer = document.getElementById("calculatorDrawer");
  const calcInput = document.getElementById("calcInput");
  const calcResult = document.getElementById("calcResult");
  const calcHistory = document.getElementById("calcHistory");

  document.getElementById("calcToggleBtn").addEventListener("click", () => {
    calcDrawer.classList.toggle("hidden");
    if (!calcDrawer.classList.contains("hidden")) calcInput.focus();
  });

  document.getElementById("closeCalcBtn").addEventListener("click", () => {
    calcDrawer.classList.add("hidden");
  });

  function evaluateCalc() {
    const expr = calcInput.value.trim();
    if (!expr) return;
    try {
      const res = window.math.evaluate(expr);
      const formatted = typeof res === "number" ? Number(res.toPrecision(10)).toString() : res.toString();
      calcResult.textContent = `= ${formatted}`;
      const entry = document.createElement("div");
      entry.textContent = `${expr} = ${formatted}`;
      calcHistory.appendChild(entry);
      calcHistory.scrollTop = calcHistory.scrollHeight;
    } catch (err) {
      calcResult.textContent = "Error: Invalid expression";
    }
  }

  calcInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") evaluateCalc();
  });

  document.querySelectorAll(".calc-keypad button").forEach(btn => {
    btn.addEventListener("click", () => {
      const action = btn.dataset.action;
      const insert = btn.dataset.insert;
      if (action === "clear") {
        calcInput.value = "";
        calcResult.textContent = "= 0";
      } else if (action === "eval") {
        evaluateCalc();
      } else if (insert) {
        calcInput.value += insert;
        calcInput.focus();
      }
    });
  });

  // Mobile sidebar toggle
  document.getElementById("menuToggle").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("open");
  });

  window.addEventListener("hashchange", () => {
    const idx = getSavedTopicIndex();
    if (window.LAB_TOPICS[idx] && window.LAB_TOPICS[idx] !== activeTopic) {
      selectTopic(idx);
    }
  });

  // Boot app
  buildSidebar();
  if (window.LAB_TOPICS.length > 0) {
    selectTopic(getSavedTopicIndex());
  }
  // Ensure KaTeX renders formulas once deferred KaTeX script finishes loading
  if (!window.katex) {
    window.addEventListener("load", () => {
      renderGenericFormula();
      if (activeTopic) {
        renderMath(activeTopic.getFormulaLatex(params));
      }
    });
  }
  requestAnimationFrame(loop);
})();