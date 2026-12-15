(function () {
  window.LabCore = window.LabCore || {};

  const MAX_SAFE_COORD = 1e6;

  function formatEditorCoord(val) {
    if (!Number.isFinite(val)) return "0";
    if (Math.abs(val) < 1e-9) return "0";
    return Number(val.toFixed(4)).toString();
  }

  function isSimPositionEditable(topic) {
    return Boolean(
      topic &&
      topic.animated &&
      typeof topic.getPositionAtTime === "function" &&
      typeof topic.validatePositionX === "function" &&
      typeof topic.validatePositionY === "function"
    );
  }

  function isHandleCoordsEditable(topic) {
    return Boolean(
      topic &&
      !topic.animated &&
      typeof topic.getEditableHandleCoords === "function" &&
      typeof topic.validateHandleX === "function" &&
      typeof topic.validateHandleY === "function"
    );
  }

  function isEditableTab(topic, tab) {
    if (!topic || !tab) return false;
    return (
      typeof topic.evaluateAtX === "function" ||
      isSimPositionEditable(topic) ||
      isHandleCoordsEditable(topic)
    );
  }

  function isVerticalCurveTab(topic, tab) {
    return Boolean(topic && tab && typeof topic.isVerticalCurve === "function" && topic.isVerticalCurve(tab.params));
  }

  function getTabCoords(topic, tab) {
    if (isSimPositionEditable(topic)) {
      const simParams = tab.committedParams || tab.params;
      return topic.getPositionAtTime(simParams, tab.simState);
    }
    if (isHandleCoordsEditable(topic)) {
      return topic.getEditableHandleCoords(tab.params);
    }
    if (isVerticalCurveTab(topic, tab)) {
      const vx = typeof topic.getVerticalX === "function" ? topic.getVerticalX(tab.params) : 0;
      const vy = Number.isFinite(tab.trackerY) ? tab.trackerY : 0;
      return { x: vx, y: vy };
    }
    const tx =
      typeof topic.clampTrackerX === "function"
        ? topic.clampTrackerX(tab.trackerX, tab.params)
        : tab.trackerX;
    const ty = topic.evaluateAtX(tx, tab.params);
    return { x: tx, y: ty };
  }

  function createPointEditor(deps) {
    const pointLabelEditor = document.getElementById("pointLabelEditor");
    const pointEditorX = document.getElementById("pointEditorX");
    const pointEditorY = document.getElementById("pointEditorY");
    const { utils, canvas: canvasEngine } = window.LabCore;

    const state = {
      isOpen: false,
      tabIndex: -1,
      dirtyField: null,
      suppressBlur: false
    };

    function position() {
      if (!state.isOpen || !pointLabelEditor) return;
      const ctxData = deps.getContext();
      const { activeTopic, paramTabs, viewState, canvas } = ctxData;
      if (!activeTopic) return;
      const tab = paramTabs[state.tabIndex];
      if (!isEditableTab(activeTopic, tab)) {
        close();
        return;
      }

      const width = canvas.parentElement.clientWidth;
      const height = canvas.parentElement.clientHeight;
      const { scale, cx, cy } = canvasEngine.getCoordinateMetrics(width, height, viewState);
      const coords = getTabCoords(activeTopic, tab);
      const px = cx + coords.x * scale;
      const py = cy - coords.y * scale;

      const editorW = pointLabelEditor.offsetWidth || 156;
      const editorH = pointLabelEditor.offsetHeight || 30;
      const hitMap = typeof canvasEngine.getPointHitTargetsMap === "function"
        ? canvasEngine.getPointHitTargetsMap()
        : null;
      const target = hitMap && hitMap[state.tabIndex];

      let lx;
      let ly;
      if (target) {
        lx = target.lx;
        ly = target.ly;
      } else {
        lx = px + 12;
        if (lx + editorW > width - 6) {
          lx = px - editorW - 12;
        }
        ly = py - editorH - 10;
        if (ly < 6) {
          ly = py + 12;
        }
      }

      lx = Math.max(6, Math.min(width - editorW - 6, lx));
      ly = Math.max(6, Math.min(height - editorH - 6, ly));

      pointLabelEditor.style.left = `${lx}px`;
      pointLabelEditor.style.top = `${ly}px`;
      const colorParams = isSimPositionEditable(activeTopic)
        ? (tab.committedParams || tab.params)
        : tab.params;
      pointLabelEditor.style.borderColor =
        colorParams.plotColor || canvasEngine.DEFAULT_PLOT_COLOR;
    }

    function close() {
      if (!state.isOpen) return;
      state.suppressBlur = true;
      state.isOpen = false;
      state.tabIndex = -1;
      state.dirtyField = null;
      if (pointEditorX) pointEditorX.classList.remove("invalid");
      if (pointEditorY) pointEditorY.classList.remove("invalid");
      if (pointLabelEditor) pointLabelEditor.style.display = "none";
      state.suppressBlur = false;
      if (deps.onRenderNeeded) deps.onRenderNeeded();
    }

    function open(tabIdx, focusField) {
      if (!pointLabelEditor || !pointEditorX || !pointEditorY) return;
      const ctxData = deps.getContext();
      const { activeTopic, paramTabs, activeTabIndex } = ctxData;
      if (!activeTopic) return;
      const tab = paramTabs[tabIdx];
      if (!isEditableTab(activeTopic, tab)) return;

      if (tabIdx !== activeTabIndex && deps.switchParamTab) {
        deps.switchParamTab(tabIdx);
      }

      const coords = getTabCoords(activeTopic, tab);

      state.suppressBlur = true;
      state.isOpen = true;
      state.tabIndex = tabIdx;
      state.dirtyField = null;

      const tf = tab._trackerFractions || {};
      const vecVxFrac = activeTopic.id === "vector-explorer" && typeof utils.getParamFraction === "function"
        ? utils.getParamFraction(tab.params, "vx")
        : null;
      const vecVyFrac = activeTopic.id === "vector-explorer" && typeof utils.getParamFraction === "function"
        ? utils.getParamFraction(tab.params, "vy")
        : null;
      const xFrac = tf.x || vecVxFrac;
      const yFrac = tf.y || vecVyFrac;
      pointEditorX.value = xFrac && xFrac.inline ? xFrac.inline : formatEditorCoord(coords.x);
      pointEditorY.value = yFrac && yFrac.inline ? yFrac.inline : formatEditorCoord(coords.y);
      pointEditorX.classList.remove("invalid");
      pointEditorY.classList.remove("invalid");

      pointLabelEditor.style.display = "inline-flex";
      position();

      const targetInput = focusField === "y" ? pointEditorY : pointEditorX;
      state.suppressBlur = false;
      targetInput.focus();
      targetInput.select();
      if (deps.onRenderNeeded) deps.onRenderNeeded();
    }

    function centerViewOnPoint(x, y) {
      const { activeTopic, viewState, canvas } = deps.getContext();
      if (
        !deps.supportsCoordinateZoom(activeTopic) ||
        !Number.isFinite(x) ||
        !Number.isFinite(y)
      ) {
        return;
      }
      const width = canvas.parentElement.clientWidth;
      const height = canvas.parentElement.clientHeight;
      const { scale, cx, cy } = canvasEngine.getCoordinateMetrics(width, height, viewState);
      const px = cx + x * scale;
      const py = cy - y * scale;
      const marginX = Math.min(36, width * 0.15);
      const marginY = Math.min(36, height * 0.15);

      if (
        px >= marginX &&
        px <= width - marginX &&
        py >= marginY &&
        py <= height - marginY
      ) {
        return;
      }

      viewState.offsetX = canvasEngine.clampOffset(-x * scale);
      viewState.offsetY = canvasEngine.clampOffset(y * scale);
    }

    function applyField(field) {
      if (!state.isOpen) return false;
      const { activeTopic, paramTabs } = deps.getContext();
      if (!activeTopic) return false;
      const tab = paramTabs[state.tabIndex];
      if (!isEditableTab(activeTopic, tab)) return false;

      const inputEl = field === "y" ? pointEditorY : pointEditorX;
      const symRes = typeof utils.parseSymbolicInput === "function"
        ? utils.parseSymbolicInput(inputEl.value)
        : { value: utils.parseNumericInput(inputEl.value), descriptor: null, simplifiedText: null };
      const parsed = symRes.value;
      if (!Number.isFinite(parsed) || Math.abs(parsed) > MAX_SAFE_COORD) {
        inputEl.classList.add("invalid");
        return false;
      }
      const fieldFrac = symRes.descriptor || null;

      if (isSimPositionEditable(activeTopic)) {
        const simParams = tab.committedParams || tab.params;
        const currentT = tab.simState ? tab.simState.t : 0;
        const res = field === "x"
          ? activeTopic.validatePositionX(parsed, simParams)
          : activeTopic.validatePositionY(parsed, simParams, currentT);
        if (!res || !res.valid || !Number.isFinite(res.t) || !Number.isFinite(res.x) || !Number.isFinite(res.y)) {
          inputEl.classList.add("invalid");
          return false;
        }
        tab._trackerFractions = {
          x: field === "x" && Math.abs(res.x - parsed) < 1e-6 ? fieldFrac : null,
          y: field === "y" && Math.abs(res.y - parsed) < 1e-6 ? fieldFrac : null
        };
        if (deps.applySimTime) {
          deps.applySimTime(res.t);
        }
        centerViewOnPoint(res.x, res.y);
        pointEditorX.value = tab._trackerFractions.x ? tab._trackerFractions.x.inline : formatEditorCoord(res.x);
        pointEditorY.value = tab._trackerFractions.y ? tab._trackerFractions.y.inline : formatEditorCoord(res.y);
        pointEditorX.classList.remove("invalid");
        pointEditorY.classList.remove("invalid");
        state.dirtyField = null;
        position();
        if (deps.onRenderNeeded) deps.onRenderNeeded();
        return true;
      }

      if (isHandleCoordsEditable(activeTopic)) {
        const prevSnapshot = { ...tab.params };
        const res = field === "x"
          ? activeTopic.validateHandleX(parsed, tab.params)
          : activeTopic.validateHandleY(parsed, tab.params);
        if (!res || !res.valid || !Number.isFinite(res.x) || !Number.isFinite(res.y)) {
          inputEl.classList.add("invalid");
          return false;
        }
        if (typeof utils.clearParamFraction === "function") {
          Object.keys(tab.params).forEach((k) => {
            if (k.startsWith("_")) return;
            if (
              typeof tab.params[k] === "number" &&
              typeof prevSnapshot[k] === "number" &&
              Math.abs(tab.params[k] - prevSnapshot[k]) > 1e-12
            ) {
              utils.clearParamFraction(tab.params, k);
            }
          });
        }
        tab.params._dragDecimalMode = false;
        if (activeTopic.id === "vector-explorer" && typeof utils.setParamFraction === "function") {
          const targetKey = field === "x" ? "vx" : "vy";
          utils.setParamFraction(
            tab.params,
            targetKey,
            Math.abs(res[field] - parsed) < 1e-6 ? fieldFrac : null
          );
          const vxFrac = typeof utils.getParamFraction === "function" ? utils.getParamFraction(tab.params, "vx") : null;
          const vyFrac = typeof utils.getParamFraction === "function" ? utils.getParamFraction(tab.params, "vy") : null;
          tab._trackerFractions = {
            x: field === "x" ? (Math.abs(res.x - parsed) < 1e-6 ? fieldFrac : null) : vxFrac,
            y: field === "y" ? (Math.abs(res.y - parsed) < 1e-6 ? fieldFrac : null) : vyFrac
          };
        } else {
          tab._trackerFractions = {
            x: field === "x" && Math.abs(res.x - parsed) < 1e-6 ? fieldFrac : null,
            y: field === "y" && Math.abs(res.y - parsed) < 1e-6 ? fieldFrac : null
          };
        }
        if (res.paramsChanged && deps.onParamsMutated) {
          deps.onParamsMutated();
        }
        centerViewOnPoint(
          Number.isFinite(res.canvasX) ? res.canvasX : res.x,
          Number.isFinite(res.canvasY) ? res.canvasY : res.y
        );
        pointEditorX.value = tab._trackerFractions.x ? tab._trackerFractions.x.inline : formatEditorCoord(res.x);
        pointEditorY.value = tab._trackerFractions.y ? tab._trackerFractions.y.inline : formatEditorCoord(res.y);
        pointEditorX.classList.remove("invalid");
        pointEditorY.classList.remove("invalid");
        state.dirtyField = null;
        position();
        if (deps.onRenderNeeded) deps.onRenderNeeded();
        return true;
      }

      if (isVerticalCurveTab(activeTopic, tab)) {
        const vx = typeof activeTopic.getVerticalX === "function" ? activeTopic.getVerticalX(tab.params) : 0;
        if (field === "x") {
          if (Math.abs(parsed - vx) > 1e-6) {
            pointEditorX.classList.add("invalid");
            return false;
          }
          const curY = Number.isFinite(tab.trackerY) ? tab.trackerY : 0;
          centerViewOnPoint(vx, curY);
          pointEditorX.value = formatEditorCoord(vx);
          pointEditorX.classList.remove("invalid");
          state.dirtyField = null;
          position();
          if (deps.onRenderNeeded) deps.onRenderNeeded();
          return true;
        }
        const nextY = parsed;
        tab.trackerY = nextY;
        tab._trackerFractions = {
          x: null,
          y: Math.abs(nextY - parsed) < 1e-6 ? fieldFrac : null
        };
        centerViewOnPoint(vx, nextY);
        pointEditorX.value = formatEditorCoord(vx);
        pointEditorY.value = tab._trackerFractions.y ? tab._trackerFractions.y.inline : formatEditorCoord(nextY);
        pointEditorX.classList.remove("invalid");
        pointEditorY.classList.remove("invalid");
        state.dirtyField = null;
        position();
        if (deps.onRenderNeeded) deps.onRenderNeeded();
        return true;
      }

      let nextX;
      if (field === "x") {
        const check =
          typeof activeTopic.validateTrackerX === "function"
            ? activeTopic.validateTrackerX(parsed, tab.params)
            : { valid: Number.isFinite(parsed), x: parsed };
        if (!check.valid || !Number.isFinite(check.x) || Math.abs(check.x) > MAX_SAFE_COORD) {
          pointEditorX.classList.add("invalid");
          return false;
        }
        nextX = check.x;
      } else {
        const solved =
          typeof activeTopic.solveXForY === "function"
            ? activeTopic.solveXForY(parsed, tab.params, tab.trackerX)
            : { valid: false };
        if (!solved.valid || !Number.isFinite(solved.x) || Math.abs(solved.x) > MAX_SAFE_COORD) {
          pointEditorY.classList.add("invalid");
          return false;
        }
        nextX = solved.x;
      }

      const nextY = activeTopic.evaluateAtX(nextX, tab.params);
      if (!Number.isFinite(nextY) || Math.abs(nextY) > MAX_SAFE_COORD) {
        inputEl.classList.add("invalid");
        return false;
      }

      tab.trackerX = nextX;
      tab._trackerFractions = {
        x: field === "x" && Math.abs(nextX - parsed) < 1e-6 ? fieldFrac : null,
        y: field === "y" && Math.abs(nextY - parsed) < 1e-6 ? fieldFrac : null
      };
      centerViewOnPoint(nextX, nextY);

      pointEditorX.value = tab._trackerFractions.x ? tab._trackerFractions.x.inline : formatEditorCoord(nextX);
      pointEditorY.value = tab._trackerFractions.y ? tab._trackerFractions.y.inline : formatEditorCoord(nextY);
      pointEditorX.classList.remove("invalid");
      pointEditorY.classList.remove("invalid");
      state.dirtyField = null;
      position();
      if (deps.onRenderNeeded) deps.onRenderNeeded();
      return true;
    }

    if (pointEditorX && pointEditorY) {
      [
        { el: pointEditorX, field: "x" },
        { el: pointEditorY, field: "y" }
      ].forEach(({ el, field }) => {
        el.addEventListener("input", () => {
          pointEditorX.classList.remove("invalid");
          pointEditorY.classList.remove("invalid");
          state.dirtyField = field;
        });

        el.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (applyField(field)) {
              close();
            }
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            close();
          }
        });

        el.addEventListener("blur", (e) => {
          if (!state.isOpen || state.suppressBlur) return;
          const nextTarget = e.relatedTarget;
          const movingToOtherInput =
            nextTarget === pointEditorX || nextTarget === pointEditorY;

          if (state.dirtyField === field) {
            const ok = applyField(field);
            if (ok) {
              if (movingToOtherInput) {
                requestAnimationFrame(() => {
                  if (state.isOpen) {
                    position();
                    nextTarget.select();
                  }
                });
              } else {
                close();
              }
            } else if (movingToOtherInput) {
              requestAnimationFrame(() => {
                if (state.isOpen) {
                  el.focus();
                  el.select();
                }
              });
            }
            return;
          }

          if (!movingToOtherInput) {
            close();
          }
        });
      });
    }

    return {
      isOpen: () => state.isOpen,
      getTabIndex: () => state.tabIndex,
      open,
      close,
      position
    };
  }

  window.LabCore.pointEditor = { create: createPointEditor };
})();
