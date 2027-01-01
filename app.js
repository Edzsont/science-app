(function () {
  const { utils, canvas: canvasEngine, gizmo: gizmoModule, pointEditor: pointEditorModule, calc: calcModule, auth: authModule } = window.LabCore;
  const {
    t,
    translateOrFallback,
    parseNumericInput,
    parseSymbolicInput,
    getParamFraction,
    setParamFraction,
    clearParamFraction,
    clearAllParamFractions,
    renderMathTo,
    setTextWithPhi,
    upgradePhiTextNodes,
    getGraphNamingKind,
    pickNextDefaultSymbol,
    resolveGraphName
  } = utils;

  const canvas = document.getElementById("labCanvas");
  const ctx = canvas.getContext("2d");
  const canvasWrapperEl = canvas ? canvas.parentElement : null;
  const multiCanvasGrid = document.getElementById("multiCanvasGrid");
  const topicNav = document.getElementById("topicNav");
  const topicTitle = document.getElementById("topicTitle");
  const topicCategoryBadge = document.getElementById("topicCategoryBadge");
  const topicDescription = document.getElementById("topicDescription");
  const genericFormulaDisplay = document.getElementById("genericFormulaDisplay");
  const formulaCardEl = document.querySelector(".formula-card");
  const liveDetailsCardEl = document.querySelector(".live-details-card");
  const formulaDisplay = document.getElementById("formulaDisplay");
  const liveValuesDisplay = document.getElementById("liveValuesDisplay");
  const slidersContainer = document.getElementById("slidersContainer");
  const resetParamsBtn = document.getElementById("resetParamsBtn");
  const addParamTabBtn = document.getElementById("addParamTabBtn");
  const paramTabsBar = document.getElementById("paramTabsBar");
  const canvasHudTopEl = document.querySelector(".canvas-hud-top");
  const overlayReadout = document.getElementById("canvasOverlayReadout");
  const canvasFormulaOverlay = document.getElementById("canvasFormulaOverlay");
  const canvasLiveCoordsOverlay = document.getElementById("canvasLiveCoordsOverlay");
  const canvasGizmoControls = document.getElementById("canvasGizmoControls");
  const gizmoToggleBtn = document.getElementById("gizmoToggleBtn");
  const gizmoToggleText = document.getElementById("gizmoToggleText");
  const labelsPointToggleBtn = document.getElementById("labelsPointToggleBtn");
  const labelsPointToggleText = document.getElementById("labelsPointToggleText");
  const snapGridToggleBtn = document.getElementById("snapGridToggleBtn");
  const snapGridToggleText = document.getElementById("snapGridToggleText");
  const canvasZoomControls = document.getElementById("canvasZoomControls");
  const zoomInBtn = document.getElementById("zoomInBtn");
  const zoomResetBtn = document.getElementById("zoomResetBtn");
  const zoomOutBtn = document.getElementById("zoomOutBtn");
  const canvasHelpBtn = document.getElementById("canvasHelpBtn");
  const canvasHelpPopover = document.getElementById("canvasHelpPopover");
  const simTransportControls = document.getElementById("simTransportControls");
  const simPlayBtn = document.getElementById("simPlayBtn");
  const simPauseBtn = document.getElementById("simPauseBtn");
  const simStopBtn = document.getElementById("simStopBtn");
  const simSpeedInput = document.getElementById("simSpeedInput");
  const simSpeedCustomWrap = simSpeedInput ? simSpeedInput.closest(".sim-speed-custom") : null;
  const simSpeedPresetBtns = Array.from(document.querySelectorAll(".sim-speed-btn"));
  const langSelect = document.getElementById("langSelect");
  const themeToggleBtn = document.getElementById("themeToggleBtn");
  const inspectorEl = document.querySelector(".inspector");
  const physicsLockOverlay = document.getElementById("physicsLockOverlay");
  const physicsLockSignInBtn = document.getElementById("physicsLockSignInBtn");
  const workspaceEl = document.querySelector(".workspace");
  const sidebarEl = document.getElementById("sidebar");
  const sidebarResizerEl = document.getElementById("sidebarResizer");
  const inspectorResizerEl = document.getElementById("inspectorResizer");
  const menuToggleBtn = document.getElementById("menuToggle");
  const topicSearchInput = document.getElementById("topicSearchInput");
  const topicSearchClear = document.getElementById("topicSearchClear");
  const topicSearchEmpty = document.getElementById("topicSearchEmpty");

  const STORAGE_KEY = "mathPhysicsLab.activeTopicId";
  const SIDEBAR_GROUPS_KEY = "mathPhysicsLab.sidebarGroups";
  const SIDEBAR_WIDTH_KEY = "mathPhysicsLab.sidebarWidth";
  const INSPECTOR_WIDTH_KEY = "mathPhysicsLab.inspectorWidth";
  const THEME_STORAGE_KEY = "mathPhysicsLab.theme";
  const GIZMO_STORAGE_KEY = "mathPhysicsLab.showGizmo";
  const LABELS_POINT_STORAGE_KEY = "mathPhysicsLab.showLabelsAndPoint";
  const GRID_SNAP_STORAGE_KEY = "mathPhysicsLab.snapPointToGrid";
  const COLOR_STORAGE_PREFIX = "mathPhysicsLab.plotColor.v2.";
  const DETAIL_VIS_STORAGE_PREFIX = "mathPhysicsLab.detailVis.";
  function getPresetColors() {
    return typeof utils.getPresetColors === "function" ? utils.getPresetColors() : [];
  }

  let activeTopic = null;
  let activeEntry = null;
  let navEntries = [];
  let paramTabs = [];
  let activeTabIndex = 0;
  let editingTabIndex = -1;
  let nextTabNumber = 1;
  let params = {};
  let committedSimParams = {};
  let hasPendingSimCommit = false;
  let simState = {};
  let sharedSimTime = 0;
  let playbackStatus = "playing"; // "playing" | "paused" | "stopped"
  let isPlaying = true;
  let simPlaybackSpeed = 1;
  let simPlaybackSpeedFraction = null;
  const MIN_SIM_SPEED = 0.05;
  const MAX_SIM_SPEED = 10;
  let lastTimestamp = 0;
  let syncParamUI = {};
  let viewState = { zoom: 1, offsetX: 0, offsetY: 0 };
  let pointHitTargets = {};
  let lastCanvasFormulaKey = "";
  let lastCanvasLiveCoordsKey = "";
  let lastLiveValuesHTML = "";
  let lastLiveValuesLayoutKey = "";
  let detailVisibilityCache = {};
  let detailDefaultsCache = {};
  let canvasLogicalWidth = 800;
  let canvasLogicalHeight = 500;
  let lastCanvasDpr = 1;
  let isDraggingRangeSlider = false;
  let activeDraggingRangeEl = null;
  let hasPendingLiveDetailsUpdate = false;

  // Pointer & touch gesture state (RMB/MMB desktop pan, 2-finger touch pan, LMB point edit / scrub)
  let panMode = null; // null | "mousePan" | "touch2"
  let draggingTabIndex = -1;
  let draggingHandleId = null;
  let draggingSimTime = false;
  let multiCanvasPanels = [];
  let hoverMultiCanvasTime = null;
  let draggingMultiCanvasTime = false;
  let hoveredTabIndex = -1;
  let hoveredHandleId = null;
  let hoveredLabelTabIndex = -1;
  let hoverCurvePoint = null;
  let showTransformGizmo = (function () {
    try {
      return localStorage.getItem(GIZMO_STORAGE_KEY) !== "false";
    } catch (_) {
      return true;
    }
  })();
  let showLabelsAndPoint = (function () {
    try {
      return localStorage.getItem(LABELS_POINT_STORAGE_KEY) !== "false";
    } catch (_) {
      return true;
    }
  })();
  let snapPointToGrid = (function () {
    try {
      return localStorage.getItem(GRID_SNAP_STORAGE_KEY) === "true";
    } catch (_) {
      return false;
    }
  })();
  let hoveredGizmoHandleId = null;
  let hoveredGizmoCursor = null;
  let draggingGizmoHandleId = null;
  let gizmoDragState = null;
  let lastAnchorTap = null;
  const WHEEL_GESTURE_LOCK_MS = 250;
  const TOUCH_GESTURE_LOCK_THRESHOLD_PX = 8;
  let panLastX = 0;
  let panLastY = 0;
  let pinchLastDist = 0;
  let touchGestureMode = null; // null | "pan" | "zoom"
  let touchGestureStartX = 0;
  let touchGestureStartY = 0;
  let touchGestureStartDist = 0;
  let wheelGestureMode = null; // null | "pan" | "zoom" | "pinchZoom"
  let lastWheelGestureTime = 0;
  const activeTouches = new Map();

  // On-demand render scheduler: continuous RAF runs only for active animated simulations
  let rafId = null;
  let needsRender = true;
  let hoverSampleRafId = null;
  let pendingHoverSample = null;

  function cancelPendingHoverSample() {
    if (hoverSampleRafId !== null) {
      cancelAnimationFrame(hoverSampleRafId);
      hoverSampleRafId = null;
    }
    pendingHoverSample = null;
  }

  function shouldAnimateContinuously() {
    return Boolean(activeTopic && activeTopic.animated && isPlaying);
  }

  function scheduleLoop() {
    if (rafId === null) {
      lastTimestamp = performance.now();
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  function requestRender() {
    needsRender = true;
    scheduleLoop();
  }

  const CURRICULUM_TREE = [
    {
      key: "math",
      labelKey: "subjects.math",
      defaultExpanded: true,
      subgroups: [
        {
          key: "functions",
          labelKey: "subgroups.functions",
          defaultExpanded: true,
          entries: [
            {
              entryId: "linear-function",
              topicId: "linear-explorer",
              breadcrumbKey: "categories.functions",
              titleKey: "topics.linear-explorer.title",
              descriptionKey: "topics.linear-explorer.description",
              context: { formulaStyle: "function" }
            },
            {
              entryId: "quadratic-explorer",
              topicId: "quadratic-explorer",
              breadcrumbKey: "categories.functions"
            },
            {
              entryId: "sqrt-explorer",
              topicId: "sqrt-explorer",
              breadcrumbKey: "categories.functions"
            },
            {
              entryId: "polynomial-explorer",
              topicId: "polynomial-explorer",
              breadcrumbKey: "categories.functions"
            },
            {
              entryId: "reciprocal-explorer",
              topicId: "reciprocal-explorer",
              breadcrumbKey: "categories.functions"
            },
            {
              entryId: "exponential-explorer",
              topicId: "exponential-explorer",
              breadcrumbKey: "categories.functions"
            },
            {
              entryId: "logarithmic-explorer",
              topicId: "logarithmic-explorer",
              breadcrumbKey: "categories.functions"
            }
          ]
        },
        {
          key: "coordGeometry",
          labelKey: "subgroups.coordGeometry",
          defaultExpanded: true,
          entries: [
            {
              entryId: "line-equation",
              topicId: "linear-explorer",
              breadcrumbKey: "categories.coordGeometry",
              titleKey: "topics.line-equation.title",
              descriptionKey: "topics.line-equation.description",
              context: { formulaStyle: "equation" }
            },
            {
              entryId: "circle-explorer",
              topicId: "circle-explorer",
              breadcrumbKey: "categories.coordGeometry"
            },
            {
              entryId: "ellipse-explorer",
              topicId: "ellipse-explorer",
              breadcrumbKey: "categories.coordGeometry"
            },
            {
              entryId: "parabola-explorer",
              topicId: "parabola-explorer",
              breadcrumbKey: "categories.coordGeometry"
            },
            {
              entryId: "hyperbola-explorer",
              topicId: "hyperbola-explorer",
              breadcrumbKey: "categories.coordGeometry"
            },
            {
              entryId: "vector-explorer",
              topicId: "vector-explorer",
              breadcrumbKey: "categories.coordGeometry"
            }
          ]
        },
        {
          key: "trigonometry",
          labelKey: "subgroups.trigonometry",
          defaultExpanded: true,
          entries: [
            {
              entryId: "unit-circle",
              topicId: "unit-circle",
              breadcrumbKey: "categories.trigonometry"
            },
            {
              entryId: "sin-explorer",
              topicId: "sin-explorer",
              breadcrumbKey: "categories.trigonometry"
            },
            {
              entryId: "cos-explorer",
              topicId: "cos-explorer",
              breadcrumbKey: "categories.trigonometry"
            },
            {
              entryId: "tan-explorer",
              topicId: "tan-explorer",
              breadcrumbKey: "categories.trigonometry"
            },
            {
              entryId: "arcsin-explorer",
              topicId: "arcsin-explorer",
              breadcrumbKey: "categories.trigonometry"
            },
            {
              entryId: "arccos-explorer",
              topicId: "arccos-explorer",
              breadcrumbKey: "categories.trigonometry"
            },
            {
              entryId: "arctan-explorer",
              topicId: "arctan-explorer",
              breadcrumbKey: "categories.trigonometry"
            }
          ]
        },
        {
          key: "equations",
          labelKey: "subgroups.equations",
          defaultExpanded: true,
          entries: [
            {
              entryId: "balance-scale",
              topicId: "balance-scale",
              breadcrumbKey: "categories.equations"
            }
          ]
        }
      ]
    },
    {
      key: "physics",
      labelKey: "subjects.physics",
      defaultExpanded: false,
      entries: [
        {
          entryId: "projectile-motion",
          topicId: "projectile-motion",
          breadcrumbKey: "categories.kinematics"
        },
        {
          entryId: "rectilinear-motion",
          topicId: "rectilinear-motion",
          breadcrumbKey: "categories.kinematics"
        },
        {
          entryId: "pendulum-motion",
          topicId: "pendulum-motion",
          breadcrumbKey: "categories.oscillations"
        },
        {
          entryId: "spring-oscillator",
          topicId: "spring-oscillator",
          breadcrumbKey: "categories.oscillations"
        },
        {
          entryId: "orbital-mechanics",
          topicId: "orbital-mechanics",
          breadcrumbKey: "categories.astrophysics"
        },
        {
          entryId: "lorentz-force",
          topicId: "lorentz-force",
          breadcrumbKey: "categories.electromagnetism"
        }
      ]
    }
  ];

  function getActiveContext() {
    return activeEntry && activeEntry.context ? activeEntry.context : undefined;
  }

  function getTopicCategoryKey(topic) {
    return (topic && (topic.categoryKey || topic.category)) || "";
  }

  function getTopicCategoryLabel(topic) {
    if (!topic) return "";
    if (topic.categoryKey) {
      return translateOrFallback(`categories.${topic.categoryKey}`, topic.category);
    }
    return topic.category || "";
  }

  function getTopicTitle(topic) {
    if (!topic) return "";
    return topic.id
      ? translateOrFallback(`topics.${topic.id}.title`, topic.title)
      : (topic.title || "");
  }

  function getTopicDescription(topic) {
    if (!topic) return "";
    return topic.id
      ? translateOrFallback(`topics.${topic.id}.description`, topic.description)
      : (topic.description || "");
  }

  function getEntryCategoryLabel(entry) {
    if (!entry) return getTopicCategoryLabel(activeTopic);
    if (entry.breadcrumbKey) {
      return translateOrFallback(entry.breadcrumbKey, getTopicCategoryLabel(entry.topic));
    }
    return getTopicCategoryLabel(entry.topic);
  }

  function getEntryTitle(entry) {
    if (!entry) return getTopicTitle(activeTopic);
    if (entry.titleKey) {
      return translateOrFallback(entry.titleKey, getTopicTitle(entry.topic));
    }
    return getTopicTitle(entry.topic);
  }

  function getEntryDescription(entry) {
    if (!entry) return getTopicDescription(activeTopic);
    if (entry.descriptionKey) {
      return translateOrFallback(entry.descriptionKey, getTopicDescription(entry.topic));
    }
    return getTopicDescription(entry.topic);
  }

  function getSliderLabel(topic, slider, currentParams) {
    if (!slider) return "";
    if (typeof slider.getLabel === "function") {
      return slider.getLabel(currentParams);
    }
    if (slider.labelKey) {
      return translateOrFallback(slider.labelKey, slider.label);
    }
    if (topic && topic.id && slider.id) {
      return translateOrFallback(`topics.${topic.id}.sliders.${slider.id}`, slider.label);
    }
    return slider.label || "";
  }

  function getTabNameInfo(tab, topic, context) {
    const tTopic = topic || activeTopic;
    const tCtx = context !== undefined ? context : getActiveContext();
    return resolveGraphName(tTopic, tCtx, tab);
  }

  function getContextWithTab(tab) {
    const baseCtx = getActiveContext() || {};
    const targetTab = tab || paramTabs[activeTabIndex];
    return {
      ...baseCtx,
      graphName: getTabNameInfo(targetTab, activeTopic, baseCtx),
      simState: (targetTab && targetTab.simState) || simState
    };
  }

  function getTabLabel(tab) {
    return getTabNameInfo(tab).tabText;
  }

  function updateCanvasHudAvoidRects() {
    if (!canvas || !canvas.parentElement || typeof canvasEngine.setHudAvoidRects !== "function") {
      return;
    }
    const parentRect = canvas.parentElement.getBoundingClientRect();
    const rects = [];
    [overlayReadout, canvasFormulaOverlay, canvasLiveCoordsOverlay, canvasGizmoControls, canvasZoomControls].forEach(el => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        rects.push({
          x: r.left - parentRect.left,
          y: r.top - parentRect.top,
          w: r.width,
          h: r.height
        });
      }
    });
    canvasEngine.setHudAvoidRects(rects);
  }

  function getCanvasLogicalSize() {
    return {
      width: canvasLogicalWidth || (canvas && canvas.parentElement && canvas.parentElement.clientWidth) || 800,
      height: canvasLogicalHeight || (canvas && canvas.parentElement && canvas.parentElement.clientHeight) || 500
    };
  }

  function resizeCanvas() {
    if (!canvas || !canvas.parentElement) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    const prevW = canvasLogicalWidth;
    const prevH = canvasLogicalHeight;
    canvasLogicalWidth = Math.max(1, rect.width);
    canvasLogicalHeight = Math.max(1, rect.height);
    if (
      activeTopic &&
      activeTopic.disablePanZoom &&
      typeof activeTopic.getDefaultView === "function" &&
      (Math.abs(canvasLogicalWidth - prevW) > 0.5 || Math.abs(canvasLogicalHeight - prevH) > 0.5)
    ) {
      viewState = activeTopic.getDefaultView(canvasLogicalWidth, canvasLogicalHeight, params);
      updateZoomUI();
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    if (isMultiCanvasTopic(activeTopic)) {
      resizeMultiCanvases(dpr);
      return;
    }
    const targetW = Math.max(1, Math.round(rect.width * dpr));
    const targetH = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH || lastCanvasDpr !== dpr) {
      canvas.width = targetW;
      canvas.height = targetH;
      lastCanvasDpr = dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      requestRender();
    }
    updateCanvasHudAvoidRects();
  }

  let resizeRafId = null;
  function scheduleResize() {
    if (resizeRafId !== null) return;
    resizeRafId = requestAnimationFrame(() => {
      resizeRafId = null;
      resizeCanvas();
    });
  }

  const SIDEBAR_DEFAULT_WIDTH = 240;
  const SIDEBAR_MIN_WIDTH = 180;
  const SIDEBAR_MAX_WIDTH = 440;
  const INSPECTOR_DEFAULT_WIDTH = 330;
  const INSPECTOR_MIN_WIDTH = 260;
  const INSPECTOR_MAX_WIDTH = 560;
  const STAGE_MIN_WIDTH = 320;
  const RESIZER_TRACK_TOTAL = 12;

  let sidebarWidthPx = (function () {
    try {
      const saved = Number(localStorage.getItem(SIDEBAR_WIDTH_KEY));
      return Number.isFinite(saved) && saved >= SIDEBAR_MIN_WIDTH ? saved : SIDEBAR_DEFAULT_WIDTH;
    } catch (_) {
      return SIDEBAR_DEFAULT_WIDTH;
    }
  })();
  let inspectorWidthPx = (function () {
    try {
      const saved = Number(localStorage.getItem(INSPECTOR_WIDTH_KEY));
      return Number.isFinite(saved) && saved >= INSPECTOR_MIN_WIDTH ? saved : INSPECTOR_DEFAULT_WIDTH;
    } catch (_) {
      return INSPECTOR_DEFAULT_WIDTH;
    }
  })();

  function applyColumnWidths(nextSidebar, nextInspector, opts) {
    if (!workspaceEl) return;
    let sb = Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, Math.round(nextSidebar)));
    let insp = Math.min(INSPECTOR_MAX_WIDTH, Math.max(INSPECTOR_MIN_WIDTH, Math.round(nextInspector)));
    const totalW = workspaceEl.clientWidth;
    if (totalW > 0 && window.innerWidth > 900) {
      const maxPair = Math.max(SIDEBAR_MIN_WIDTH + INSPECTOR_MIN_WIDTH, totalW - STAGE_MIN_WIDTH - RESIZER_TRACK_TOTAL);
      if (sb + insp > maxPair) {
        if (opts && opts.priority === "sidebar") {
          sb = Math.min(sb, Math.max(SIDEBAR_MIN_WIDTH, maxPair - INSPECTOR_MIN_WIDTH));
          insp = Math.max(INSPECTOR_MIN_WIDTH, maxPair - sb);
        } else if (opts && opts.priority === "inspector") {
          insp = Math.min(insp, Math.max(INSPECTOR_MIN_WIDTH, maxPair - SIDEBAR_MIN_WIDTH));
          sb = Math.max(SIDEBAR_MIN_WIDTH, maxPair - insp);
        } else {
          const overflow = sb + insp - maxPair;
          const sbSlack = Math.max(0, sb - SIDEBAR_MIN_WIDTH);
          const inspSlack = Math.max(0, insp - INSPECTOR_MIN_WIDTH);
          const totalSlack = sbSlack + inspSlack;
          if (totalSlack > 0) {
            sb = Math.round(sb - overflow * (sbSlack / totalSlack));
            insp = Math.round(insp - overflow * (inspSlack / totalSlack));
          }
          if (sb + insp > maxPair) {
            const excess = sb + insp - maxPair;
            const trimInsp = Math.min(excess, Math.max(0, insp - INSPECTOR_MIN_WIDTH));
            insp -= trimInsp;
            sb = Math.max(SIDEBAR_MIN_WIDTH, sb - (excess - trimInsp));
          }
        }
      }
    }
    sidebarWidthPx = sb;
    inspectorWidthPx = insp;
    workspaceEl.style.setProperty("--sidebar-width", `${sb}px`);
    workspaceEl.style.setProperty("--inspector-width", `${insp}px`);
    if (opts && opts.persist) {
      try {
        localStorage.setItem(SIDEBAR_WIDTH_KEY, String(sb));
        localStorage.setItem(INSPECTOR_WIDTH_KEY, String(insp));
      } catch (_) { }
    }
    resizeCanvas();
  }

  function setupColumnResizer(resizerEl, side) {
    if (!resizerEl || !workspaceEl) return;
    let dragInfo = null;

    resizerEl.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || window.innerWidth <= 900) return;
      e.preventDefault();
      dragInfo = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startSidebar: sidebarWidthPx,
        startInspector: inspectorWidthPx
      };
      resizerEl.classList.add("dragging");
      document.body.classList.add("resizing-columns");
      try {
        resizerEl.setPointerCapture(e.pointerId);
      } catch (_) { }
    });

    resizerEl.addEventListener("pointermove", (e) => {
      if (!dragInfo) return;
      const dx = e.clientX - dragInfo.startX;
      if (side === "sidebar") {
        applyColumnWidths(dragInfo.startSidebar + dx, dragInfo.startInspector, { priority: "sidebar" });
      } else {
        applyColumnWidths(dragInfo.startSidebar, dragInfo.startInspector - dx, { priority: "inspector" });
      }
    });

    const endDrag = (e) => {
      if (!dragInfo) return;
      const pid = dragInfo.pointerId;
      dragInfo = null;
      resizerEl.classList.remove("dragging");
      document.body.classList.remove("resizing-columns");
      applyColumnWidths(sidebarWidthPx, inspectorWidthPx, { persist: true });
      try {
        resizerEl.releasePointerCapture(pid !== undefined ? pid : e.pointerId);
      } catch (_) { }
    };

    resizerEl.addEventListener("pointerup", endDrag);
    resizerEl.addEventListener("pointercancel", endDrag);
    resizerEl.addEventListener("dblclick", () => {
      if (window.innerWidth <= 900) return;
      if (side === "sidebar") {
        applyColumnWidths(SIDEBAR_DEFAULT_WIDTH, inspectorWidthPx, { priority: "sidebar", persist: true });
      } else {
        applyColumnWidths(sidebarWidthPx, INSPECTOR_DEFAULT_WIDTH, { priority: "inspector", persist: true });
      }
    });

    resizerEl.addEventListener("keydown", (e) => {
      if (window.innerWidth <= 900) return;
      const step = e.shiftKey ? 32 : 12;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (side === "sidebar") {
          applyColumnWidths(sidebarWidthPx - step, inspectorWidthPx, { priority: "sidebar", persist: true });
        } else {
          applyColumnWidths(sidebarWidthPx, inspectorWidthPx + step, { priority: "inspector", persist: true });
        }
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (side === "sidebar") {
          applyColumnWidths(sidebarWidthPx + step, inspectorWidthPx, { priority: "sidebar", persist: true });
        } else {
          applyColumnWidths(sidebarWidthPx, inspectorWidthPx - step, { priority: "inspector", persist: true });
        }
      } else if (e.key === "Home") {
        e.preventDefault();
        if (side === "sidebar") {
          applyColumnWidths(SIDEBAR_DEFAULT_WIDTH, inspectorWidthPx, { priority: "sidebar", persist: true });
        } else {
          applyColumnWidths(sidebarWidthPx, INSPECTOR_DEFAULT_WIDTH, { priority: "inspector", persist: true });
        }
      }
    });
  }

  applyColumnWidths(sidebarWidthPx, inspectorWidthPx, { persist: false });
  setupColumnResizer(sidebarResizerEl, "sidebar");
  setupColumnResizer(inspectorResizerEl, "inspector");

  window.addEventListener("resize", () => {
    applyColumnWidths(sidebarWidthPx, inspectorWidthPx, { persist: false });
    scheduleResize();
  });
  if (typeof ResizeObserver === "function" && canvas.parentElement) {
    const stageResizeObserver = new ResizeObserver(() => {
      scheduleResize();
    });
    stageResizeObserver.observe(canvas.parentElement);
  }

  function getGenericFormulaLatex(topic, currentParams, context) {
    if (typeof topic.getGenericFormulaLatex === "function") {
      try {
        return topic.getGenericFormulaLatex(currentParams || params || {}, context);
      } catch (_) { }
    }
    if (topic.genericFormula) return topic.genericFormula;
    if (typeof topic.getFormulaLatex === "function" && Array.isArray(topic.sliders)) {
      const defaults = {};
      topic.sliders.forEach(s => { defaults[s.id] = s.default; });
      try {
        return topic.getFormulaLatex(defaults, context);
      } catch (_) { }
    }
    return "";
  }

  function renderMath(latex) {
    renderMathTo(formulaDisplay, latex);
  }

  function updateTopicChromeVisibility() {
    if (formulaCardEl) {
      formulaCardEl.style.display = activeTopic && activeTopic.hideFormulaCard ? "none" : "";
    }
    if (liveDetailsCardEl) {
      liveDetailsCardEl.style.display = activeTopic && activeTopic.hideLiveDetailsCard ? "none" : "";
    }
    if (canvasHudTopEl) {
      canvasHudTopEl.style.display = activeTopic && activeTopic.hideCanvasLegend ? "none" : "";
    }
    if (overlayReadout && activeTopic && activeTopic.hideCanvasLegend) {
      overlayReadout.textContent = "";
    }
    if (canvasLiveCoordsOverlay && activeTopic && activeTopic.hideCanvasLegend) {
      clearCanvasLiveCoordsOverlay();
    }
  }

  function renderGenericFormula() {
    if (!activeTopic || !genericFormulaDisplay) return;
    updateTopicChromeVisibility();
    if (activeTopic.hideFormulaCard) {
      genericFormulaDisplay.style.display = "none";
      return;
    }
    const latex = getGenericFormulaLatex(activeTopic, params, getContextWithTab());
    genericFormulaDisplay.style.display = latex ? "" : "none";
    renderMathTo(genericFormulaDisplay, latex);
  }

  function loadSidebarGroupState() {
    try {
      const raw = localStorage.getItem(SIDEBAR_GROUPS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch (_) { }
    return {};
  }

  function saveSidebarGroupState(state) {
    try {
      localStorage.setItem(SIDEBAR_GROUPS_KEY, JSON.stringify(state));
    } catch (_) { }
  }

  function setGroupCollapsed(groupEl, toggleBtn, collapsed) {
    groupEl.classList.toggle("collapsed", collapsed);
    toggleBtn.setAttribute("aria-expanded", String(!collapsed));
  }

  function createChevronSvg() {
    const chevronSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    chevronSvg.setAttribute("viewBox", "0 0 16 16");
    chevronSvg.setAttribute("fill", "none");
    chevronSvg.setAttribute("class", "nav-group-chevron");
    chevronSvg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M4 6l4 4 4-4");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "1.8");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    chevronSvg.appendChild(path);
    return chevronSvg;
  }

  function ensureEntryAncestorsExpanded(entry) {
    if (!entry || !topicNav) return;
    const targetKeys = [entry.subjectKey, entry.subgroupKey].filter(Boolean);
    if (targetKeys.length === 0) return;
    const state = loadSidebarGroupState();
    let changed = false;

    topicNav.querySelectorAll(".nav-subject, .nav-subgroup").forEach(groupEl => {
      const key = groupEl.dataset.groupKey;
      if (!key || !targetKeys.includes(key)) return;
      const toggleBtn = groupEl.querySelector(".nav-group-toggle");
      if (toggleBtn && groupEl.classList.contains("collapsed")) {
        setGroupCollapsed(groupEl, toggleBtn, false);
        state[key] = true;
        changed = true;
      }
    });

    if (changed) {
      saveSidebarGroupState(state);
    }
  }

  function resolveCurriculumTree() {
    const topicById = new Map();
    window.LAB_TOPICS.forEach(t => {
      if (t && t.id) topicById.set(t.id, t);
    });
    const usedTopicIds = new Set();
    const flatEntries = [];
    const subjects = [];

    CURRICULUM_TREE.forEach(subjSpec => {
      const resolvedSubject = {
        key: subjSpec.key,
        label: translateOrFallback(subjSpec.labelKey, subjSpec.key),
        defaultExpanded: subjSpec.defaultExpanded !== false,
        subgroups: [],
        entries: []
      };

      if (Array.isArray(subjSpec.subgroups)) {
        subjSpec.subgroups.forEach(subSpec => {
          const resolvedEntries = [];
          (subSpec.entries || []).forEach(entrySpec => {
            const topic = topicById.get(entrySpec.topicId);
            if (!topic) return;
            usedTopicIds.add(topic.id);
            const resolved = {
              entryId: entrySpec.entryId || topic.id,
              topicId: topic.id,
              topic,
              subjectKey: subjSpec.key,
              subgroupKey: subSpec.key,
              breadcrumbKey: entrySpec.breadcrumbKey || null,
              titleKey: entrySpec.titleKey || null,
              descriptionKey: entrySpec.descriptionKey || null,
              context: entrySpec.context || null
            };
            resolvedEntries.push(resolved);
            flatEntries.push(resolved);
          });
          if (resolvedEntries.length > 0) {
            resolvedSubject.subgroups.push({
              key: subSpec.key,
              label: translateOrFallback(subSpec.labelKey, subSpec.key),
              defaultExpanded: subSpec.defaultExpanded !== false,
              entries: resolvedEntries
            });
          }
        });
      }

      if (Array.isArray(subjSpec.entries)) {
        subjSpec.entries.forEach(entrySpec => {
          const topic = topicById.get(entrySpec.topicId);
          if (!topic) return;
          usedTopicIds.add(topic.id);
          const resolved = {
            entryId: entrySpec.entryId || topic.id,
            topicId: topic.id,
            topic,
            subjectKey: subjSpec.key,
            subgroupKey: null,
            breadcrumbKey: entrySpec.breadcrumbKey || null,
            titleKey: entrySpec.titleKey || null,
            descriptionKey: entrySpec.descriptionKey || null,
            context: entrySpec.context || null
          };
          resolvedSubject.entries.push(resolved);
          flatEntries.push(resolved);
        });
      }

      if (resolvedSubject.subgroups.length > 0 || resolvedSubject.entries.length > 0) {
        subjects.push(resolvedSubject);
      }
    });

    // Fallback for any topic registered outside CURRICULUM_TREE
    const extraEntries = [];
    window.LAB_TOPICS.forEach((topic, idx) => {
      if (!topic || usedTopicIds.has(topic.id)) return;
      const resolved = {
        entryId: topic.id || String(idx),
        topicId: topic.id || String(idx),
        topic,
        subjectKey: "extra",
        subgroupKey: null,
        breadcrumbKey: topic.categoryKey ? `categories.${topic.categoryKey}` : null,
        titleKey: null,
        descriptionKey: null,
        context: null
      };
      extraEntries.push(resolved);
      flatEntries.push(resolved);
    });
    if (extraEntries.length > 0) {
      subjects.push({
        key: "extra",
        label: translateOrFallback("subjects.other", "Topics"),
        defaultExpanded: true,
        subgroups: [],
        entries: extraEntries
      });
    }

    return { subjects, flatEntries };
  }

  function setSidebarOpen(isOpen) {
    if (!sidebarEl) return;
    const next = Boolean(isOpen);
    sidebarEl.classList.toggle("open", next);
    if (menuToggleBtn) {
      menuToggleBtn.setAttribute("aria-expanded", String(next));
    }
  }

  function setCanvasHelpOpen(isOpen) {
    if (!canvasHelpPopover || !canvasHelpBtn) return;
    const next = Boolean(isOpen);
    canvasHelpPopover.hidden = !next;
    canvasHelpBtn.classList.toggle("active", next);
    canvasHelpBtn.setAttribute("aria-expanded", String(next));
  }

  function createEntryButton(entry) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "topic-btn";
    const titleText = getEntryTitle(entry);
    btn.textContent = titleText;
    btn.title = titleText;
    btn.dataset.entryId = entry.entryId;
    btn.dataset.topicId = entry.topicId;
    btn.dataset.searchMeta = `${titleText} ${getEntryCategoryLabel(entry)}`.toLowerCase();
    btn.dataset.index = String(window.LAB_TOPICS.indexOf(entry.topic));

    btn.addEventListener("click", () => {
      selectEntry(entry);
      setSidebarOpen(false);
    });
    return btn;
  }

  function applyTopicFilter() {
    if (!topicNav) return;
    const query = topicSearchInput ? topicSearchInput.value.trim().toLowerCase() : "";
    if (topicSearchClear) {
      topicSearchClear.hidden = query.length === 0;
    }

    const savedState = loadSidebarGroupState();
    let totalMatches = 0;

    topicNav.querySelectorAll(".nav-subject").forEach(subjectEl => {
      let subjectMatches = 0;
      const subjectKey = subjectEl.dataset.groupKey || "";
      const subjectToggle = subjectEl.querySelector(":scope > .nav-subject-toggle");

      subjectEl.querySelectorAll(".nav-subgroup").forEach(subEl => {
        let subMatches = 0;
        const subKey = subEl.dataset.groupKey || "";
        const subToggle = subEl.querySelector(":scope > .nav-subgroup-toggle");

        subEl.querySelectorAll(".topic-btn").forEach(btn => {
          const matched = !query || (btn.dataset.searchMeta || btn.textContent.toLowerCase()).includes(query);
          btn.hidden = !matched;
          if (matched) subMatches++;
        });

        subEl.hidden = subMatches === 0;
        if (subToggle) {
          if (query) {
            setGroupCollapsed(subEl, subToggle, false);
          } else {
            const defaultExp = subEl.dataset.defaultExpanded !== "false";
            const exp = savedState[subKey] !== undefined ? Boolean(savedState[subKey]) : defaultExp;
            setGroupCollapsed(subEl, subToggle, !exp);
          }
        }
        subjectMatches += subMatches;
      });

      const directContainer = subjectEl.querySelector(":scope > .nav-subject-body > .nav-subject-items");
      if (directContainer) {
        let directMatches = 0;
        directContainer.querySelectorAll(".topic-btn").forEach(btn => {
          const matched = !query || (btn.dataset.searchMeta || btn.textContent.toLowerCase()).includes(query);
          btn.hidden = !matched;
          if (matched) directMatches++;
        });
        directContainer.hidden = directMatches === 0;
        subjectMatches += directMatches;
      }

      subjectEl.hidden = subjectMatches === 0;
      if (subjectToggle) {
        if (query) {
          setGroupCollapsed(subjectEl, subjectToggle, false);
        } else {
          const defaultExp = subjectEl.dataset.defaultExpanded !== "false";
          const exp = savedState[subjectKey] !== undefined ? Boolean(savedState[subjectKey]) : defaultExp;
          setGroupCollapsed(subjectEl, subjectToggle, !exp);
        }
      }
      totalMatches += subjectMatches;
    });

    if (!query && activeEntry) {
      ensureEntryAncestorsExpanded(activeEntry);
    }
    if (topicSearchEmpty) {
      topicSearchEmpty.hidden = !(query && totalMatches === 0);
    }
  }

  function buildSidebar() {
    const { subjects, flatEntries } = resolveCurriculumTree();
    navEntries = flatEntries;
    const savedState = loadSidebarGroupState();
    topicNav.innerHTML = "";

    subjects.forEach(subject => {
      const isSubjectExpanded = savedState[subject.key] !== undefined
        ? Boolean(savedState[subject.key])
        : subject.defaultExpanded;

      const subjectEl = document.createElement("div");
      subjectEl.className = "nav-subject" + (isSubjectExpanded ? "" : " collapsed");
      subjectEl.dataset.groupKey = subject.key;
      subjectEl.dataset.defaultExpanded = String(subject.defaultExpanded !== false);

      const subjectToggle = document.createElement("button");
      subjectToggle.type = "button";
      subjectToggle.className = "nav-group-toggle nav-subject-toggle";
      subjectToggle.setAttribute("aria-expanded", String(isSubjectExpanded));

      const subjectLabel = document.createElement("span");
      subjectLabel.className = "nav-group-label";
      subjectLabel.textContent = subject.label;
      subjectToggle.appendChild(subjectLabel);
      subjectToggle.appendChild(createChevronSvg());

      const subjectBody = document.createElement("div");
      subjectBody.className = "nav-subject-body";

      subjectToggle.addEventListener("click", () => {
        const nextCollapsed = !subjectEl.classList.contains("collapsed");
        setGroupCollapsed(subjectEl, subjectToggle, nextCollapsed);
        const state = loadSidebarGroupState();
        state[subject.key] = !nextCollapsed;
        saveSidebarGroupState(state);
      });

      subject.subgroups.forEach(subgroup => {
        const isSubExpanded = savedState[subgroup.key] !== undefined
          ? Boolean(savedState[subgroup.key])
          : subgroup.defaultExpanded;

        const subEl = document.createElement("div");
        subEl.className = "nav-subgroup" + (isSubExpanded ? "" : " collapsed");
        subEl.dataset.groupKey = subgroup.key;
        subEl.dataset.defaultExpanded = String(subgroup.defaultExpanded !== false);

        const subToggle = document.createElement("button");
        subToggle.type = "button";
        subToggle.className = "nav-group-toggle nav-subgroup-toggle";
        subToggle.setAttribute("aria-expanded", String(isSubExpanded));

        const subLabel = document.createElement("span");
        subLabel.className = "nav-group-label";
        subLabel.textContent = subgroup.label;
        subToggle.appendChild(subLabel);
        subToggle.appendChild(createChevronSvg());

        const subItems = document.createElement("div");
        subItems.className = "nav-subgroup-items";

        subToggle.addEventListener("click", () => {
          const nextCollapsed = !subEl.classList.contains("collapsed");
          setGroupCollapsed(subEl, subToggle, nextCollapsed);
          const state = loadSidebarGroupState();
          state[subgroup.key] = !nextCollapsed;
          saveSidebarGroupState(state);
        });

        subgroup.entries.forEach(entry => {
          subItems.appendChild(createEntryButton(entry));
        });

        subEl.appendChild(subToggle);
        subEl.appendChild(subItems);
        subjectBody.appendChild(subEl);
      });

      if (subject.entries.length > 0) {
        const directItems = document.createElement("div");
        directItems.className = "nav-subject-items";
        subject.entries.forEach(entry => {
          directItems.appendChild(createEntryButton(entry));
        });
        subjectBody.appendChild(directItems);
      }

      subjectEl.appendChild(subjectToggle);
      subjectEl.appendChild(subjectBody);
      topicNav.appendChild(subjectEl);
    });

    applyTopicFilter();
  }

  function persistActiveEntry(entry) {
    if (!entry) return;
    const id = entry.entryId || entry.topicId;
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch (_) { }
    try {
      if (window.location.hash !== `#${encodeURIComponent(id)}`) {
        window.history.replaceState(null, "", `#${encodeURIComponent(id)}`);
      }
    } catch (_) { }
  }

  function getSavedEntry() {
    let savedId = "";
    if (window.location.hash && window.location.hash.length > 1) {
      savedId = decodeURIComponent(window.location.hash.slice(1));
    }
    if (!savedId) {
      try {
        savedId = localStorage.getItem(STORAGE_KEY) || "";
      } catch (_) { }
    }
    if (!savedId) return navEntries[0] || null;

    const byEntryId = navEntries.find(item => item.entryId === savedId);
    if (byEntryId) return byEntryId;

    const byTopicId = navEntries.find(item => item.topicId === savedId);
    if (byTopicId) return byTopicId;

    const asNum = Number(savedId);
    if (!Number.isNaN(asNum) && asNum >= 0 && asNum < navEntries.length) {
      return navEntries[asNum];
    }
    return navEntries[0] || null;
  }

  function getTopicDefaultColor(topic, entryOrContext) {
    if (!topic) return canvasEngine.DEFAULT_PLOT_COLOR;
    const ctx = entryOrContext && entryOrContext.context ? entryOrContext.context : entryOrContext;
    if (typeof topic.getDefaultColor === "function") {
      return topic.getDefaultColor(ctx) || topic.defaultColor || canvasEngine.DEFAULT_PLOT_COLOR;
    }
    return topic.defaultColor || canvasEngine.DEFAULT_PLOT_COLOR;
  }

  function getPlotColorStorageKey(topic, entry) {
    const id = (entry && entry.entryId) || (topic && topic.id) || "";
    return id ? COLOR_STORAGE_PREFIX + id : "";
  }

  function getSavedPlotColor(topic, entry) {
    const fallback = getTopicDefaultColor(topic, entry);
    const key = getPlotColorStorageKey(topic, entry);
    if (!key) return fallback;
    try {
      return localStorage.getItem(key) || fallback;
    } catch (_) {
      return fallback;
    }
  }

  function savePlotColor(topic, color, entry) {
    const key = getPlotColorStorageKey(topic, entry);
    if (!key) return;
    try {
      localStorage.setItem(key, color);
    } catch (_) { }
  }

  function getDetailVisStorageKey(topic, entry) {
    const id = (entry && entry.entryId) || (topic && topic.id) || "";
    return id ? DETAIL_VIS_STORAGE_PREFIX + id : "";
  }

  function loadTopicDetailVisibility(topic, entry) {
    const key = getDetailVisStorageKey(topic, entry);
    if (!key) return {};
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function saveTopicDetailVisibility(topic, entry, mapObj) {
    const key = getDetailVisStorageKey(topic, entry);
    if (!key) return;
    try {
      localStorage.setItem(key, JSON.stringify(mapObj || {}));
    } catch (_) { }
  }

  function syncDetailDefaultsFromItems(items) {
    const defaults = {};
    if (Array.isArray(items)) {
      items.forEach(item => {
        if (item && item.plottable && item.id) {
          defaults[item.id] = item.defaultVisible !== false;
        }
      });
    }
    detailDefaultsCache = defaults;
    return defaults;
  }

  function isDetailItemChecked(item) {
    if (!item || !item.id) return true;
    if (Object.prototype.hasOwnProperty.call(detailVisibilityCache, item.id)) {
      return Boolean(detailVisibilityCache[item.id]);
    }
    return item.defaultVisible !== false;
  }

  function refreshAllParamUI() {
    Object.keys(syncParamUI).forEach(id => {
      syncParamUI[id]();
    });
  }

  function supportsMultiTabs(topic) {
    return Boolean(topic && !topic.disableMultiTabs && (!topic.animated || topic.multiTab));
  }

  function supportsAddParamTabs(topic) {
    return supportsMultiTabs(topic) && !(topic && topic.singleTabOnly);
  }

  function isMultiTabSim(topic) {
    return Boolean(topic && topic.animated && topic.multiTab);
  }

  function isMultiCanvasTopic(topic) {
    return Boolean(topic && Array.isArray(topic.multiCanvases) && topic.multiCanvases.length > 0 && typeof topic.renderMultiCanvas === "function");
  }

  function resizeMultiCanvases(dprArg) {
    if (!multiCanvasPanels.length) return;
    const dpr = dprArg || Math.min(window.devicePixelRatio || 1, 3);
    let changed = false;
    multiCanvasPanels.forEach(panel => {
      if (!panel || !panel.bodyEl || !panel.canvas || !panel.ctx) return;
      const r = panel.bodyEl.getBoundingClientRect();
      const logicalW = Math.max(1, r.width);
      const logicalH = Math.max(1, r.height);
      const targetW = Math.max(1, Math.round(logicalW * dpr));
      const targetH = Math.max(1, Math.round(logicalH * dpr));
      panel.width = logicalW;
      panel.height = logicalH;
      if (panel.canvas.width !== targetW || panel.canvas.height !== targetH || panel.dpr !== dpr) {
        panel.canvas.width = targetW;
        panel.canvas.height = targetH;
        panel.dpr = dpr;
        panel.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        changed = true;
      }
    });
    if (changed) requestRender();
  }

  function updateMultiCanvasLocalizedTitles() {
    multiCanvasPanels.forEach(panel => {
      if (!panel || !panel.titleEl) return;
      const titleText = panel.titleKey ? t(panel.titleKey) : (panel.title || "");
      panel.titleEl.textContent = titleText;
      if (panel.canvas) {
        panel.canvas.setAttribute("aria-label", titleText);
      }
    });
  }

  function setupMultiCanvases(topic) {
    multiCanvasPanels = [];
    hoverMultiCanvasTime = null;
    draggingMultiCanvasTime = false;
    if (!multiCanvasGrid) return;
    multiCanvasGrid.innerHTML = "";
    const enabled = isMultiCanvasTopic(topic);
    if (canvasWrapperEl) {
      canvasWrapperEl.classList.toggle("is-multi-canvas", enabled);
    }
    multiCanvasGrid.hidden = !enabled;
    if (!enabled) return;

    topic.multiCanvases.forEach(def => {
      const panelEl = document.createElement("section");
      panelEl.className = "multi-canvas-panel";

      const headerEl = document.createElement("div");
      headerEl.className = "multi-canvas-header";

      const titleEl = document.createElement("span");
      titleEl.className = "multi-canvas-title";
      const titleText = def.titleKey ? t(def.titleKey) : (def.title || def.id);
      titleEl.textContent = titleText;

      const readoutEl = document.createElement("span");
      readoutEl.className = "multi-canvas-readout";

      headerEl.appendChild(titleEl);
      headerEl.appendChild(readoutEl);

      const bodyEl = document.createElement("div");
      bodyEl.className = "multi-canvas-body";

      const panelCanvas = document.createElement("canvas");
      panelCanvas.className = "multi-canvas-canvas";
      panelCanvas.dataset.panelId = def.id;
      panelCanvas.setAttribute("data-testid", `multi-canvas-${def.id}`);
      panelCanvas.setAttribute("aria-label", titleText);
      const panelCtx = panelCanvas.getContext("2d");

      bodyEl.appendChild(panelCanvas);
      panelEl.appendChild(headerEl);
      panelEl.appendChild(bodyEl);
      multiCanvasGrid.appendChild(panelEl);

      const panelObj = {
        id: def.id,
        titleKey: def.titleKey || "",
        title: def.title || def.id,
        panelEl,
        titleEl,
        readoutEl,
        bodyEl,
        canvas: panelCanvas,
        ctx: panelCtx,
        width: 400,
        height: 160,
        dpr: 1
      };
      multiCanvasPanels.push(panelObj);

      const resolveTimeFromEvent = (e) => {
        if (!activeTopic || typeof activeTopic.findTimeAtMultiCanvasPos !== "function") return null;
        const rect = panelCanvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        return activeTopic.findTimeAtMultiCanvasPos(
          panelObj.id,
          panelObj.width,
          panelObj.height,
          mx,
          my,
          paramTabs.flatMap(tab => [tab.committedParams || tab.params, tab.params])
        );
      };

      panelCanvas.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 || !activeTopic) return;
        const tVal = resolveTimeFromEvent(e);
        if (!Number.isFinite(tVal)) return;
        e.preventDefault();
        if (isPlaying) {
          pauseSimulation();
        }
        draggingMultiCanvasTime = true;
        hoverMultiCanvasTime = tVal;
        if (typeof panelCanvas.setPointerCapture === "function") {
          try { panelCanvas.setPointerCapture(e.pointerId); } catch (_) { }
        }
        applySimTime(tVal);
      });

      panelCanvas.addEventListener("pointermove", (e) => {
        if (!activeTopic) return;
        const tVal = resolveTimeFromEvent(e);
        if (draggingMultiCanvasTime) {
          if (Number.isFinite(tVal)) {
            hoverMultiCanvasTime = tVal;
            applySimTime(tVal);
          }
          return;
        }
        if (hoverMultiCanvasTime !== tVal) {
          hoverMultiCanvasTime = tVal;
          requestRender();
        }
      });

      const endScrub = (e) => {
        if (draggingMultiCanvasTime) {
          draggingMultiCanvasTime = false;
          if (typeof panelCanvas.releasePointerCapture === "function") {
            try { panelCanvas.releasePointerCapture(e.pointerId); } catch (_) { }
          }
          requestRender();
        }
      };
      panelCanvas.addEventListener("pointerup", endScrub);
      panelCanvas.addEventListener("pointercancel", endScrub);
      panelCanvas.addEventListener("pointerleave", () => {
        if (!draggingMultiCanvasTime && hoverMultiCanvasTime !== null) {
          hoverMultiCanvasTime = null;
          requestRender();
        }
      });
    });
  }

  function supportsCoordinateZoom(topic) {
    return Boolean(topic && typeof topic.renderBackground === "function");
  }

  function canPanAndZoom(topic) {
    return supportsCoordinateZoom(topic) && !(topic && topic.disablePanZoom);
  }

  function supportsAnnotationToggles(topic) {
    return supportsCoordinateZoom(topic) && !(topic && topic.hideAnnotationToggles);
  }

  function supportsCurvePointEditing(topic) {
    return Boolean(topic && !topic.animated && typeof topic.evaluateAtX === "function");
  }

  function supportsInteractiveHandles(topic) {
    return Boolean(
      topic &&
      !topic.animated &&
      typeof topic.getInteractiveHandles === "function" &&
      typeof topic.dragInteractiveHandle === "function"
    );
  }

  function supportsSimScrubbing(topic) {
    return Boolean(
      topic &&
      topic.animated &&
      !isPlaying &&
      typeof topic.findClosestTimeAtScreenPos === "function"
    );
  }

  function supportsTransformGizmo(topic) {
    return Boolean(
      topic &&
      gizmoModule &&
      typeof topic.getTransformGizmo === "function" &&
      typeof topic.applyTransformGizmo === "function"
    );
  }

  function updateSnapGridToggleUI() {
    const visible =
      supportsAnnotationToggles(activeTopic) &&
      (showLabelsAndPoint || (supportsTransformGizmo(activeTopic) && showTransformGizmo));
    if (snapGridToggleBtn) {
      snapGridToggleBtn.style.display = visible ? "inline-flex" : "none";
      snapGridToggleBtn.classList.toggle("active", snapPointToGrid);
      snapGridToggleBtn.setAttribute("aria-pressed", String(snapPointToGrid));
      snapGridToggleBtn.title = t("ui.snapGridToggleTitle");
      snapGridToggleBtn.setAttribute("aria-label", t("ui.snapGridToggleAria"));
    }
    if (snapGridToggleText) {
      snapGridToggleText.textContent = snapPointToGrid
        ? t("ui.snapGridToggleOn")
        : t("ui.snapGridToggleOff");
    }
  }

  function updateLabelsPointToggleUI() {
    const hasToggles = supportsAnnotationToggles(activeTopic);
    if (labelsPointToggleBtn) {
      labelsPointToggleBtn.style.display = hasToggles ? "inline-flex" : "none";
      labelsPointToggleBtn.classList.toggle("active", showLabelsAndPoint);
      labelsPointToggleBtn.setAttribute("aria-pressed", String(showLabelsAndPoint));
      labelsPointToggleBtn.title = t("ui.labelsPointToggleTitle");
      labelsPointToggleBtn.setAttribute("aria-label", t("ui.labelsPointToggleAria"));
    }
    if (labelsPointToggleText) {
      labelsPointToggleText.textContent = showLabelsAndPoint
        ? t("ui.labelsPointToggleOn")
        : t("ui.labelsPointToggleOff");
    }
    updateSnapGridToggleUI();
  }

  function updateGizmoToggleUI() {
    const hasToggles = supportsAnnotationToggles(activeTopic);
    const hasGizmo = hasToggles && supportsTransformGizmo(activeTopic);
    if (canvasGizmoControls) {
      canvasGizmoControls.style.display = hasToggles ? "flex" : "none";
    }
    if (gizmoToggleBtn) {
      gizmoToggleBtn.style.display = hasGizmo ? "inline-flex" : "none";
      gizmoToggleBtn.classList.toggle("active", showTransformGizmo);
      gizmoToggleBtn.setAttribute("aria-pressed", String(showTransformGizmo));
      gizmoToggleBtn.title = t("ui.gizmoToggleTitle");
      gizmoToggleBtn.setAttribute("aria-label", t("ui.gizmoToggleAria"));
    }
    if (gizmoToggleText) {
      gizmoToggleText.textContent = showTransformGizmo ? t("ui.gizmoToggleOn") : t("ui.gizmoToggleOff");
    }
    updateLabelsPointToggleUI();
    updateCanvasHudAvoidRects();
  }

  function setShowTransformGizmo(nextVal) {
    showTransformGizmo = Boolean(nextVal);
    try {
      localStorage.setItem(GIZMO_STORAGE_KEY, String(showTransformGizmo));
    } catch (_) { }
    if (!showTransformGizmo) {
      lastAnchorTap = null;
      hoveredGizmoHandleId = null;
      hoveredGizmoCursor = null;
      if (draggingGizmoHandleId) {
        draggingGizmoHandleId = null;
        gizmoDragState = null;
        draggingTabIndex = -1;
      }
    }
    updateGizmoToggleUI();
    updateIdleCursor();
    requestRender();
  }

  function setShowLabelsAndPoint(nextVal) {
    showLabelsAndPoint = Boolean(nextVal);
    try {
      localStorage.setItem(LABELS_POINT_STORAGE_KEY, String(showLabelsAndPoint));
    } catch (_) { }
    if (!showLabelsAndPoint) {
      pointEditorCtrl.close();
      hoveredLabelTabIndex = -1;
      hoverCurvePoint = null;
      if (
        activeTopic &&
        (
          activeTopic.id === "circle-explorer" ||
          activeTopic.id === "ellipse-explorer" ||
          activeTopic.id === "parabola-explorer" ||
          activeTopic.id === "hyperbola-explorer"
        ) &&
        hoveredHandleId === "point"
      ) {
        hoveredHandleId = null;
        hoveredTabIndex = -1;
      }
    }
    updateLabelsPointToggleUI();
    updateCanvasHudAvoidRects();
    updateIdleCursor();
    requestRender();
  }

  function setSnapPointToGrid(nextVal) {
    snapPointToGrid = Boolean(nextVal);
    try {
      localStorage.setItem(GRID_SNAP_STORAGE_KEY, String(snapPointToGrid));
    } catch (_) { }
    hoverCurvePoint = null;
    updateSnapGridToggleUI();
    updateCanvasHudAvoidRects();
    requestRender();
  }

  if (gizmoToggleBtn) {
    gizmoToggleBtn.addEventListener("click", () => {
      setShowTransformGizmo(!showTransformGizmo);
    });
  }

  if (labelsPointToggleBtn) {
    labelsPointToggleBtn.addEventListener("click", () => {
      setShowLabelsAndPoint(!showLabelsAndPoint);
    });
  }

  if (snapGridToggleBtn) {
    snapGridToggleBtn.addEventListener("click", () => {
      setSnapPointToGrid(!snapPointToGrid);
    });
  }

  function updateIdleCursor() {
    if (showTransformGizmo && supportsTransformGizmo(activeTopic) && hoveredGizmoHandleId) {
      canvas.style.cursor = hoveredGizmoCursor || "grab";
      return;
    }
    if (
      !supportsCurvePointEditing(activeTopic) &&
      !supportsInteractiveHandles(activeTopic) &&
      !supportsSimScrubbing(activeTopic)
    ) {
      canvas.style.cursor = "default";
      return;
    }
    if (hoveredTabIndex !== -1 || hoverCurvePoint) {
      canvas.style.cursor = "pointer";
    } else if (hoveredLabelTabIndex !== -1) {
      canvas.style.cursor = "text";
    } else {
      canvas.style.cursor = "default";
    }
  }

  function updateZoomUI() {
    const enabled = canPanAndZoom(activeTopic);
    if (canvasZoomControls) {
      canvasZoomControls.style.display = enabled ? "flex" : "none";
    }
    if (!enabled) {
      setCanvasHelpOpen(false);
    }
    if (zoomResetBtn) {
      zoomResetBtn.textContent = `${Math.round(viewState.zoom * 100)}%`;
    }
    updateIdleCursor();
  }

  function resetView() {
    hoverCurvePoint = null;
    if (activeTopic && typeof activeTopic.getDefaultView === "function") {
      const { width, height } = getCanvasLogicalSize();
      const viewParams = (isMultiTabSim(activeTopic) || supportsInteractiveHandles(activeTopic))
        ? paramTabs.map(tab => (activeTopic.animated ? (tab.committedParams || tab.params) : tab.params))
        : (activeTopic.animated ? committedSimParams : params);
      viewState = activeTopic.getDefaultView(width, height, viewParams);
    } else {
      viewState = { zoom: 1, offsetX: 0, offsetY: 0 };
    }
    updateZoomUI();
    requestRender();
  }

  function zoomAt(factor, anchorX, anchorY) {
    if (!canPanAndZoom(activeTopic)) return;
    const { width, height } = getCanvasLogicalSize();
    const ax = anchorX !== undefined ? anchorX : width / 2;
    const ay = anchorY !== undefined ? anchorY : height / 2;
    const oldZoom = viewState.zoom;
    const nextZoom = Math.min(canvasEngine.MAX_ZOOM, Math.max(canvasEngine.MIN_ZOOM, oldZoom * factor));
    if (Math.abs(nextZoom - oldZoom) < 1e-6) return;

    const ratio = nextZoom / oldZoom;
    const oldCx = width / 2 + viewState.offsetX;
    const oldCy = height / 2 + viewState.offsetY;
    const newCx = ax - (ax - oldCx) * ratio;
    const newCy = ay - (ay - oldCy) * ratio;

    hoverCurvePoint = null;
    viewState.zoom = nextZoom;
    viewState.offsetX = canvasEngine.clampOffset(newCx - width / 2);
    viewState.offsetY = canvasEngine.clampOffset(newCy - height / 2);
    updateZoomUI();
    requestRender();
  }

  function getInitialTrackerX(topic, tabParams) {
    if (topic && typeof topic.getDefaultTrackerX === "function") {
      return topic.getDefaultTrackerX(tabParams);
    }
    return 0;
  }

  function cloneParams(src) {
    if (!src || typeof src !== "object") return {};
    const copy = { ...src };
    if (src._paramFractions && typeof src._paramFractions === "object") {
      copy._paramFractions = { ...src._paramFractions };
    }
    return copy;
  }

  function clearChangedParamFractions(targetParams, prevSnapshot, excludeKey) {
    if (!targetParams || !prevSnapshot) return;
    Object.keys(targetParams).forEach(key => {
      if (key === excludeKey || key.startsWith("_")) return;
      const nextVal = targetParams[key];
      const prevVal = prevSnapshot[key];
      if (
        typeof nextVal === "number" &&
        typeof prevVal === "number" &&
        Math.abs(nextVal - prevVal) > 1e-12
      ) {
        clearParamFraction(targetParams, key);
      }
    });
  }

  function updateActiveTabTrackerOnParamChange(prevParams) {
    const activeTab = paramTabs[activeTabIndex];
    if (!activeTab || !activeTopic) return;
    const prevTrackerX = activeTab.trackerX;
    if (typeof activeTopic.isVerticalCurve === "function") {
      const wasVert = Boolean(prevParams && prevParams._isVertical);
      const isVert = activeTopic.isVerticalCurve(params);
      if (!wasVert && isVert) {
        const yOnOld = typeof activeTopic.evaluateAtX === "function"
          ? activeTopic.evaluateAtX(activeTab.trackerX, prevParams || params)
          : 0;
        activeTab.trackerY = Number.isFinite(yOnOld) ? yOnOld : 0;
      } else if (wasVert && !isVert && typeof activeTopic.getVerticalX === "function") {
        activeTab.trackerX = activeTopic.getVerticalX(prevParams || params);
      }
    }
    if (typeof activeTopic.transformTrackerX === "function" && prevParams) {
      activeTab.trackerX = activeTopic.transformTrackerX(activeTab.trackerX, prevParams, params);
    }
    if (typeof activeTopic.clampTrackerX === "function") {
      activeTab.trackerX = activeTopic.clampTrackerX(activeTab.trackerX, params);
    }
    if (activeTab._trackerFractions) {
      if (activeTopic.id === "vector-explorer" && prevParams) {
        const vxChanged = Math.abs((Number(params.vx) || 0) - (Number(prevParams.vx) || 0)) > 1e-12;
        const vyChanged = Math.abs((Number(params.vy) || 0) - (Number(prevParams.vy) || 0)) > 1e-12;
        if (vxChanged || vyChanged) {
          activeTab._trackerFractions = {
            x: vxChanged ? null : (activeTab._trackerFractions.x || null),
            y: vyChanged ? null : (activeTab._trackerFractions.y || null)
          };
          if (!activeTab._trackerFractions.x && !activeTab._trackerFractions.y) {
            activeTab._trackerFractions = null;
          }
        }
      } else if (Math.abs(activeTab.trackerX - prevTrackerX) > 1e-12) {
        activeTab._trackerFractions = null;
      } else {
        activeTab._trackerFractions = { x: activeTab._trackerFractions.x || null, y: null };
      }
    }
  }

  function createDefaultParams(topic, plotColor, context) {
    const p = {
      plotColor: plotColor || getSavedPlotColor(topic, context || activeEntry)
    };
    topic.sliders.forEach(s => {
      p[s.id] = s.default;
      if (s.unitParam) {
        p[s.unitParam] = s.unitDefault !== undefined
          ? s.unitDefault
          : (s.unitOptions && s.unitOptions[0] ? s.unitOptions[0].value : "");
        p[`_lastAngleUnit_${s.id}`] = p[s.unitParam];
      }
    });
    if (topic.id === "linear-explorer") {
      p._allowVertical = Boolean(context && context.formulaStyle === "equation");
      p._lastM = p.m;
      p._lastPhi = p.phi;
      p._gizmoAnchorX = 0;
    }
    if (topic.id === "sqrt-explorer") {
      p._lastSignA = p.signA;
      p._lastA = p.a;
    }
    if (topic.id === "vector-explorer") {
      p._lastVx = p.vx;
      p._lastVy = p.vy;
      p._lastMag = p.mag;
      p._lastAngle = p.angle;
    }
    if (p.freqMode !== undefined) {
      p._lastFreqMode = p.freqMode;
    }
    if (p.angleUnit !== undefined) {
      p._lastAngleUnit = p.angleUnit;
    }
    if (typeof topic.onParamChange === "function" && !topic.animated) {
      topic.onParamChange(p, {});
    }
    return p;
  }

  function getNextTabColor() {
    const used = paramTabs.map(tab => tab && tab.params && tab.params.plotColor).filter(Boolean);
    if (utils && typeof utils.pickDistinctPlotColors === "function") {
      return utils.pickDistinctPlotColors(used, 1)[0] || canvasEngine.DEFAULT_PLOT_COLOR;
    }
    const presets = getPresetColors();
    const usedSet = new Set(used.map(hex => String(hex).toLowerCase()));
    const unused = presets.find(hex => !usedSet.has(hex.toLowerCase()));
    return unused || presets[paramTabs.length % presets.length] || canvasEngine.DEFAULT_PLOT_COLOR;
  }

  function renderParamTabs() {
    if (!paramTabsBar) return;
    const multiEnabled = supportsAddParamTabs(activeTopic);
    if (addParamTabBtn) {
      addParamTabBtn.style.display = multiEnabled ? "inline-flex" : "none";
    }
    paramTabsBar.style.display = multiEnabled ? "flex" : "none";
    paramTabsBar.innerHTML = "";
    if (!multiEnabled) return;

    paramTabs.forEach((tab, idx) => {
      const isActive = idx === activeTabIndex;
      const tabEl = document.createElement("div");
      tabEl.className = "param-tab" + (isActive ? " active" : "");

      const nameInfo = getTabNameInfo(tab);
      const tabLabel = nameInfo.tabText;

      if (editingTabIndex === idx) {
        const selectEl = document.createElement("div");
        selectEl.className = "param-tab-select";

        const dot = document.createElement("span");
        dot.className = "param-tab-dot";
        dot.style.backgroundColor = tab.params.plotColor || canvasEngine.DEFAULT_PLOT_COLOR;

        const inputEl = document.createElement("input");
        inputEl.type = "text";
        inputEl.className = "param-tab-rename-input";
        inputEl.maxLength = 24;
        inputEl.value = tab.customName ? tab.customName : tabLabel;
        inputEl.setAttribute("aria-label", t("ui.renameTabAria", { label: tabLabel }));

        let finished = false;
        const commitRename = () => {
          if (finished) return;
          finished = true;
          const trimmed = inputEl.value.trim();
          const defaultInfo = getTabNameInfo({ ...tab, customName: "" });
          if (!trimmed || trimmed === defaultInfo.tabText || (!tab.customName && trimmed === tabLabel)) {
            tab.customName = "";
          } else {
            tab.customName = trimmed;
          }
          editingTabIndex = -1;
          renderParamTabs();
          updateFormulaAndReadout();
          requestRender();
        };
        const cancelRename = () => {
          if (finished) return;
          finished = true;
          editingTabIndex = -1;
          renderParamTabs();
        };

        inputEl.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            commitRename();
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            cancelRename();
          }
        });
        inputEl.addEventListener("blur", commitRename);
        inputEl.addEventListener("click", (e) => e.stopPropagation());

        selectEl.appendChild(dot);
        selectEl.appendChild(inputEl);
        tabEl.appendChild(selectEl);

        requestAnimationFrame(() => {
          if (inputEl.isConnected) {
            inputEl.focus();
            inputEl.select();
          }
        });
      } else {
        const selectBtn = document.createElement("button");
        selectBtn.type = "button";
        selectBtn.className = "param-tab-select";
        selectBtn.setAttribute("role", "tab");
        selectBtn.setAttribute("aria-selected", String(isActive));

        const dot = document.createElement("span");
        dot.className = "param-tab-dot";
        dot.style.backgroundColor = tab.params.plotColor || canvasEngine.DEFAULT_PLOT_COLOR;

        const label = document.createElement("span");
        label.className = "param-tab-label" + (nameInfo.isVector ? " vector-name" : "");
        label.textContent = tabLabel;
        if (isActive) {
          label.title = t("ui.renameTabTitle", { label: tabLabel });
        }

        selectBtn.appendChild(dot);
        selectBtn.appendChild(label);
        selectBtn.addEventListener("click", () => {
          if (idx !== activeTabIndex) {
            switchParamTab(idx);
          } else {
            editingTabIndex = idx;
            renderParamTabs();
          }
        });

        tabEl.appendChild(selectBtn);
      }

      if (paramTabs.length > 1) {
        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "param-tab-close";
        closeBtn.innerHTML = "&times;";
        const removeText = t("ui.removeTabTitle", { label: tabLabel });
        closeBtn.title = removeText;
        closeBtn.setAttribute("aria-label", removeText);
        closeBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          removeParamTab(idx);
        });
        tabEl.appendChild(closeBtn);
      }

      paramTabsBar.appendChild(tabEl);
    });
  }

  function syncActiveTabAliases() {
    const activeTab = paramTabs[activeTabIndex];
    if (!activeTab) return;
    params = activeTab.params;
    if (!activeTab.committedParams) {
      activeTab.committedParams = cloneParams(activeTab.params);
    }
    committedSimParams = activeTab.committedParams;
    hasPendingSimCommit = Boolean(activeTab.hasPendingCommit);
    if (!activeTab.simState) {
      activeTab.simState = activeTopic && activeTopic.init
        ? activeTopic.init(activeTab.committedParams)
        : {};
    }
    simState = activeTab.simState;
  }

  function getMultiSimMaxDuration() {
    if (!activeTopic || typeof activeTopic.getFlightDuration !== "function") return 0;
    return paramTabs.reduce((maxD, tab) => {
      const d = activeTopic.getFlightDuration(tab.committedParams || tab.params);
      return Number.isFinite(d) && d > maxD ? d : maxD;
    }, 0);
  }

  function resetAllMultiSimTabsToTime(targetTime) {
    if (!activeTopic) return;
    const maxD = getMultiSimMaxDuration();
    const clampedT = maxD > 0
      ? Math.max(0, Math.min(maxD, Number.isFinite(targetTime) ? targetTime : 0))
      : 0;
    sharedSimTime = clampedT;
    paramTabs.forEach(tab => {
      const simP = tab.committedParams || tab.params;
      if (!tab.simState) {
        tab.simState = activeTopic.init ? activeTopic.init(simP) : {};
      }
      if (typeof activeTopic.setTime === "function") {
        activeTopic.setTime(simP, tab.simState, clampedT);
      } else if (activeTopic.init) {
        tab.simState = activeTopic.init(simP);
      }
    });
    syncActiveTabAliases();
  }

  function applySimTime(targetTime) {
    if (!isMultiTabSim(activeTopic)) return;
    resetAllMultiSimTabsToTime(targetTime);
    if (playbackStatus === "stopped" && sharedSimTime > 1e-4) {
      playbackStatus = "paused";
      updateTransportUI();
      updateIdleCursor();
    }
    updateLiveValuesOnly();
    requestRender();
  }

  function switchParamTab(tabIdx) {
    if (tabIdx < 0 || tabIdx >= paramTabs.length) return;
    editingTabIndex = -1;
    if (pointEditorCtrl.isOpen() && pointEditorCtrl.getTabIndex() !== tabIdx) {
      pointEditorCtrl.close();
    }
    draggingTabIndex = -1;
    draggingHandleId = null;
    draggingGizmoHandleId = null;
    gizmoDragState = null;
    lastAnchorTap = null;
    draggingSimTime = false;
    hoveredTabIndex = -1;
    hoveredHandleId = null;
    hoveredGizmoHandleId = null;
    hoveredGizmoCursor = null;
    hoveredLabelTabIndex = -1;
    hoverCurvePoint = null;
    activeTabIndex = tabIdx;
    syncActiveTabAliases();
    renderParamTabs();
    renderParamControls();
    updateFormulaAndReadout();
    updateIdleCursor();
    requestRender();
  }

  function removeParamTab(tabIdx) {
    if (paramTabs.length <= 1) return;
    editingTabIndex = -1;
    pointEditorCtrl.close();
    draggingTabIndex = -1;
    draggingHandleId = null;
    draggingGizmoHandleId = null;
    gizmoDragState = null;
    lastAnchorTap = null;
    draggingSimTime = false;
    hoveredTabIndex = -1;
    hoveredHandleId = null;
    hoveredGizmoHandleId = null;
    hoveredGizmoCursor = null;
    hoveredLabelTabIndex = -1;
    hoverCurvePoint = null;
    paramTabs.splice(tabIdx, 1);
    if (activeTabIndex >= paramTabs.length) {
      activeTabIndex = paramTabs.length - 1;
    } else if (tabIdx < activeTabIndex) {
      activeTabIndex -= 1;
    }
    syncActiveTabAliases();
    if (isMultiTabSim(activeTopic)) {
      const maxD = getMultiSimMaxDuration();
      if (maxD <= 0) {
        resetAllMultiSimTabsToTime(0);
      } else if (sharedSimTime > maxD) {
        resetAllMultiSimTabsToTime(isPlaying ? 0 : maxD);
      }
    }
    renderParamTabs();
    renderParamControls();
    updateFormulaAndReadout();
    updateIdleCursor();
    requestRender();
  }

  function commitSimulationParams() {
    if (!activeTopic || !activeTopic.animated) return;
    pointEditorCtrl.close();
    const activeTab = paramTabs[activeTabIndex];
    hasPendingSimCommit = false;
    committedSimParams = cloneParams(params);
    if (activeTab) {
      activeTab.hasPendingCommit = false;
      activeTab.committedParams = committedSimParams;
    }
    if (isMultiTabSim(activeTopic)) {
      resetAllMultiSimTabsToTime(0);
    } else if (activeTopic.onParamChange) {
      const prevCommitted = { ...committedSimParams };
      activeTopic.onParamChange(committedSimParams, simState);
      clearChangedParamFractions(committedSimParams, prevCommitted, null);
    }
    updateFormulaAndReadout();
    requestRender();
  }

  if (resetParamsBtn) {
    resetParamsBtn.addEventListener("click", () => {
      if (!activeTopic || !Array.isArray(activeTopic.sliders)) return;
      pointEditorCtrl.close();
      clearAllParamFractions(params);
      Object.keys(params).forEach(k => {
        if (k.startsWith("_last")) delete params[k];
      });
      params._dragDecimalMode = false;
      activeTopic.sliders.forEach(s => {
        params[s.id] = s.default;
        if (s.unitParam) {
          params[s.unitParam] = s.unitDefault !== undefined
            ? s.unitDefault
            : (s.unitOptions && s.unitOptions[0] ? s.unitOptions[0].value : "");
          params[`_lastAngleUnit_${s.id}`] = params[s.unitParam];
        }
      });
      if (activeTopic.id === "linear-explorer") {
        const ctxNow = getActiveContext();
        params._allowVertical = Boolean(ctxNow && ctxNow.formulaStyle === "equation");
        params._isVertical = false;
        params._verticalX = 0;
        params._lastM = params.m;
        params._lastPhi = params.phi;
        params._gizmoAnchorX = 0;
      }
      if (activeTopic.id === "sqrt-explorer") {
        params._lastSignA = params.signA;
        params._lastA = params.a;
      }
      if (activeTopic.id === "vector-explorer") {
        params._lastVx = params.vx;
        params._lastVy = params.vy;
        params._lastMag = params.mag;
        params._lastAngle = params.angle;
      }
      if (params.freqMode !== undefined) {
        params._lastFreqMode = params.freqMode;
      }
      if (params.angleUnit !== undefined) {
        params._lastAngleUnit = params.angleUnit;
      }
      hasPendingSimCommit = false;
      hasPendingLiveDetailsUpdate = false;
      isDraggingRangeSlider = false;
      committedSimParams = cloneParams(params);
      const activeTab = paramTabs[activeTabIndex];
      if (activeTab) {
        activeTab.hasPendingCommit = false;
        activeTab.committedParams = committedSimParams;
        activeTab.trackerX = getInitialTrackerX(activeTopic, params);
        activeTab.trackerY = 0;
        activeTab._trackerFractions = null;
      }
      if (isMultiTabSim(activeTopic)) {
        resetAllMultiSimTabsToTime(0);
      } else {
        if (activeTopic.onParamChange) {
          activeTopic.onParamChange(activeTopic.animated ? committedSimParams : params, simState);
        }
        if (typeof activeTopic.onReset === "function") {
          activeTopic.onReset(activeTopic.animated ? committedSimParams : params, simState, createTopicPointerHelpers());
        }
        if (activeTopic.animated && activeTopic.init) {
          simState = activeTopic.init(committedSimParams);
          if (activeTab) activeTab.simState = simState;
        }
      }
      renderParamControls();
      updateFormulaAndReadout();
      requestRender();
    });
  }

  if (addParamTabBtn) {
    addParamTabBtn.addEventListener("click", () => {
      if (!supportsAddParamTabs(activeTopic)) return;
      const num = nextTabNumber++;
      const nextColor = getNextTabColor();
      const tabCtx = getActiveContext();
      const tabParams = createDefaultParams(activeTopic, nextColor, tabCtx);
      paramTabs.push({
        id: num,
        defaultSymbol: pickNextDefaultSymbol(activeTopic, tabCtx, paramTabs),
        customName: "",
        params: tabParams,
        committedParams: cloneParams(tabParams),
        hasPendingCommit: false,
        trackerX: getInitialTrackerX(activeTopic, tabParams),
        trackerY: 0,
        _trackerFractions: null,
        simState: activeTopic.init ? activeTopic.init(tabParams) : {}
      });
      switchParamTab(paramTabs.length - 1);
      if (isMultiTabSim(activeTopic)) {
        resetAllMultiSimTabsToTime(0);
        resetView();
        updateLiveValuesOnly();
      } else if (supportsInteractiveHandles(activeTopic)) {
        resetView();
      }
    });
  }

  function renderParamControls() {
    if (!activeTopic) return;
    syncParamUI = {};
    slidersContainer.innerHTML = "";

    activeTopic.sliders.forEach(s => {
      const initialVal = params[s.id] !== undefined ? params[s.id] : s.default;
      params[s.id] = initialVal;

      const item = document.createElement("div");
      item.className = "slider-item";

      if (s.type === "toggle") {
        const row = document.createElement("div");
        row.className = "slider-label-row toggle-row";

        const labelSpan = document.createElement("span");
        setTextWithPhi(labelSpan, getSliderLabel(activeTopic, s, params));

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

        let currentIdx = Math.max(0, orderedOptions.findIndex(opt => opt.value === initialVal));

        const optionEls = orderedOptions.map(opt => {
          const optSpan = document.createElement("span");
          optSpan.className = "toggle-option-btn" + (opt.value === initialVal ? " active" : "");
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
          const prevParams = { ...params };
          hoverCurvePoint = null;
          currentIdx = (currentIdx + 1) % orderedOptions.length;
          params[s.id] = orderedOptions[currentIdx].value;
          if (activeTopic && activeTopic.animated) {
            commitSimulationParams();
          } else if (activeTopic.onParamChange) {
            activeTopic.onParamChange(params, simState);
          }
          clearChangedParamFractions(params, prevParams, s.id);
          updateActiveTabTrackerOnParamChange(prevParams);
          refreshAllParamUI();
          updateFormulaAndReadout();
          requestRender();
        }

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

      const getLabel = () => getSliderLabel(activeTopic, s, params);
      const labelSpan = document.createElement("span");
      setTextWithPhi(labelSpan, getLabel());

      const inputGroup = document.createElement("div");
      inputGroup.className = "param-input-group";

      const formatInputDisplay = (val) => {
        const fracDesc = getParamFraction(params, s.id);
        if (fracDesc && fracDesc.inline) {
          return fracDesc.inline;
        }
        if (typeof s.formatInputValue === "function") {
          return String(s.formatInputValue(val, params));
        }
        return String(val);
      };

      const textInput = document.createElement("input");
      textInput.type = "text";
      textInput.inputMode = "text";
      textInput.className = "param-num-input param-num-input-expr";
      textInput.id = `num-${s.id}`;
      textInput.value = formatInputDisplay(initialVal);
      textInput.setAttribute("aria-label", t("ui.paramValueAria", { label: getLabel() }));

      inputGroup.appendChild(textInput);

      let piInsertBtn = null;
      if (s.enablePiInput) {
        piInsertBtn = document.createElement("button");
        piInsertBtn.type = "button";
        piInsertBtn.className = "pi-insert-btn";
        piInsertBtn.textContent = "π";
        piInsertBtn.title = t("ui.insertPiTitle");
        piInsertBtn.setAttribute("aria-label", t("ui.insertPiAria"));
        inputGroup.appendChild(piInsertBtn);
      }

      const hasUnitToggle = Boolean(s.unitParam && Array.isArray(s.unitOptions) && s.unitOptions.length > 0);
      const getActiveUnitOpt = () => {
        if (!hasUnitToggle) return null;
        const curU = params[s.unitParam] !== undefined ? params[s.unitParam] : s.unitDefault;
        return s.unitOptions.find(opt => opt.value === curU) || s.unitOptions[0] || null;
      };
      if (hasUnitToggle && params[s.unitParam] === undefined) {
        const initOpt = getActiveUnitOpt();
        if (initOpt) params[s.unitParam] = initOpt.value;
      }

      const updatePiInsertVisibility = () => {
        if (!piInsertBtn) return;
        const showPi = !s.unitParam || params[s.unitParam] === "rad";
        piInsertBtn.style.display = showPi ? "inline-flex" : "none";
      };
      updatePiInsertVisibility();

      let unitBtns = [];
      if (hasUnitToggle) {
        const unitToggleGroup = document.createElement("div");
        unitToggleGroup.className = "toggle-switch-group unit-switch-group";
        unitToggleGroup.setAttribute("role", "group");
        unitToggleGroup.setAttribute("aria-label", t("ui.angleUnitAria"));
        const initOpt = getActiveUnitOpt();
        unitBtns = s.unitOptions.map(opt => {
          const btn = document.createElement("button");
          btn.type = "button";
          const isAct = initOpt && opt.value === initOpt.value;
          btn.className = "toggle-option-btn unit-option-btn" + (isAct ? " active" : "");
          btn.textContent = opt.shortLabel || opt.label;
          btn.title = opt.label || opt.shortLabel || opt.value;
          btn.setAttribute("aria-pressed", String(Boolean(isAct)));
          btn.addEventListener("click", () => {
            if (params[s.unitParam] === opt.value) return;
            const prevParams = { ...params };
            hoverCurvePoint = null;
            clearParamFraction(params, s.id);
            params[s.unitParam] = opt.value;
            params._dragDecimalMode = false;
            params._unitSwitchOnly = true;
            if (activeTopic.onParamChange) {
              activeTopic.onParamChange(params, simState);
            }
            delete params._unitSwitchOnly;
            if (activeTopic && activeTopic.animated && committedSimParams) {
              clearParamFraction(committedSimParams, s.id);
              committedSimParams[s.unitParam] = opt.value;
              committedSimParams._dragDecimalMode = false;
              committedSimParams._unitSwitchOnly = true;
              if (activeTopic.onParamChange) {
                activeTopic.onParamChange(committedSimParams, {});
              }
              delete committedSimParams._unitSwitchOnly;
            }
            clearChangedParamFractions(params, prevParams, null);
            updateActiveTabTrackerOnParamChange(prevParams);
            refreshAllParamUI();
            updateFormulaAndReadout();
            requestRender();
          });
          unitToggleGroup.appendChild(btn);
          return { opt, btn };
        });
        inputGroup.appendChild(unitToggleGroup);
      } else if (s.unit) {
        const unitSpan = document.createElement("span");
        unitSpan.className = "param-unit";
        unitSpan.textContent = s.unit;
        inputGroup.appendChild(unitSpan);
      }

      row.appendChild(labelSpan);
      row.appendChild(inputGroup);

      const initUnitOpt = getActiveUnitOpt();
      const initMin = initUnitOpt && Number.isFinite(initUnitOpt.min) ? initUnitOpt.min : s.min;
      const initMax = initUnitOpt && Number.isFinite(initUnitOpt.max) ? initUnitOpt.max : s.max;
      const initStep = initUnitOpt && Number.isFinite(initUnitOpt.step) ? initUnitOpt.step : s.step;

      const rangeInput = document.createElement("input");
      rangeInput.type = "range";
      rangeInput.min = Math.min(initMin, initialVal);
      rangeInput.max = Math.max(initMax, initialVal);
      rangeInput.step = initStep;
      rangeInput.value = initialVal;

      const presetsRow = typeof s.getPresets === "function" ? document.createElement("div") : null;
      if (presetsRow) {
        presetsRow.className = "pi-presets-row";
        presetsRow.setAttribute("role", "group");
        presetsRow.setAttribute("aria-label", t("ui.piPresetsAria"));
      }
      let lastPresetKey = "";

      const readoutListEl = typeof s.getReadoutRows === "function" ? document.createElement("div") : null;
      if (readoutListEl) {
        readoutListEl.className = "angle-readout-list";
      }
      let lastReadoutKey = "";

      function createStackedFractionEl(fraction) {
        const wrap = document.createElement("span");
        wrap.className = "math-frac";
        if (fraction.sign) {
          const signEl = document.createElement("span");
          signEl.className = "math-frac-sign";
          signEl.textContent = fraction.sign;
          wrap.appendChild(signEl);
        }
        const body = document.createElement("span");
        body.className = "math-frac-body";

        const numEl = document.createElement("span");
        numEl.className = "math-frac-num";
        numEl.textContent = fraction.num;

        const barEl = document.createElement("span");
        barEl.className = "math-frac-bar";
        barEl.setAttribute("aria-hidden", "true");

        const denEl = document.createElement("span");
        denEl.className = "math-frac-den";
        denEl.textContent = fraction.den;

        body.appendChild(numEl);
        body.appendChild(barEl);
        body.appendChild(denEl);
        wrap.appendChild(body);
        return wrap;
      }

      function syncPresetsAndReadout() {
        if (presetsRow) {
          const presets = s.getPresets(params) || [];
          if (presets.length === 0) {
            presetsRow.style.display = "none";
          } else {
            presetsRow.style.display = "flex";
            const presetKey = presets.map(p => (
              `${p.label}:${p.value}:${p.fraction ? `${p.fraction.sign || ""}${p.fraction.num}/${p.fraction.den}` : ""}`
            )).join("|");
            if (presetKey !== lastPresetKey) {
              lastPresetKey = presetKey;
              presetsRow.textContent = "";
              presets.forEach(preset => {
                const chip = document.createElement("button");
                chip.type = "button";
                chip.className = "pi-preset-btn";
                if (preset.fraction) {
                  chip.appendChild(createStackedFractionEl(preset.fraction));
                  chip.setAttribute("aria-label", preset.label);
                } else {
                  chip.textContent = preset.label;
                }
                chip.dataset.presetValue = String(preset.value);
                chip.addEventListener("click", () => {
                  textInput.dataset.userEdited = "";
                  if (document.activeElement === textInput) {
                    textInput.blur();
                  }
                  applyValue(preset.value, "preset");
                });
                presetsRow.appendChild(chip);
              });
            }
            const curVal = Number(params[s.id]);
            presetsRow.querySelectorAll(".pi-preset-btn").forEach(chip => {
              const pVal = Number(chip.dataset.presetValue);
              const isAct = !params._dragDecimalMode && Number.isFinite(curVal) && Number.isFinite(pVal) && Math.abs(curVal - pVal) < 1e-4;
              chip.classList.toggle("active", isAct);
              chip.setAttribute("aria-pressed", String(isAct));
            });
          }
        }

        if (readoutListEl) {
          const rows = s.getReadoutRows(params) || [];
          const rowKey = rows.map(r => (
            `${r.key}:${r.label}:${r.value}:${r.suffix || ""}:${r.fraction ? `${r.fraction.sign || ""}${r.fraction.num}/${r.fraction.den}` : ""}`
          )).join("|");
          if (rowKey !== lastReadoutKey) {
            lastReadoutKey = rowKey;
            readoutListEl.textContent = "";
            rows.forEach(r => {
              const rowEl = document.createElement("div");
              rowEl.className = "angle-readout-row";

              const lbl = document.createElement("span");
              lbl.className = "angle-readout-label";
              lbl.textContent = r.label;

              const valSpan = document.createElement("span");
              valSpan.className = "angle-readout-value";
              if (r.fraction) {
                valSpan.appendChild(createStackedFractionEl(r.fraction));
                if (r.suffix) {
                  const suffixEl = document.createElement("span");
                  suffixEl.className = "angle-readout-suffix";
                  suffixEl.textContent = r.suffix;
                  valSpan.appendChild(suffixEl);
                }
              } else {
                valSpan.textContent = r.value;
              }

              rowEl.appendChild(lbl);
              rowEl.appendChild(valSpan);
              readoutListEl.appendChild(rowEl);
            });
          }
        }
      }

      syncParamUI[s.id] = () => {
        const nextLabel = getLabel();
        setTextWithPhi(labelSpan, nextLabel);
        textInput.setAttribute("aria-label", t("ui.paramValueAria", { label: nextLabel }));
        if (piInsertBtn) {
          piInsertBtn.title = t("ui.insertPiTitle");
          piInsertBtn.setAttribute("aria-label", t("ui.insertPiAria"));
          updatePiInsertVisibility();
        }
        if (presetsRow) {
          presetsRow.setAttribute("aria-label", t("ui.piPresetsAria"));
        }
        const val = params[s.id];
        const curUnitOpt = getActiveUnitOpt();
        if (curUnitOpt) {
          const boundMin = Number.isFinite(curUnitOpt.min) ? curUnitOpt.min : s.min;
          const boundMax = Number.isFinite(curUnitOpt.max) ? curUnitOpt.max : s.max;
          const boundStep = Number.isFinite(curUnitOpt.step) ? curUnitOpt.step : s.step;
          rangeInput.min = Math.min(boundMin, val);
          rangeInput.max = Math.max(boundMax, val);
          rangeInput.step = boundStep;
          unitBtns.forEach(({ opt, btn }) => {
            const isAct = opt.value === curUnitOpt.value;
            btn.classList.toggle("active", isAct);
            btn.setAttribute("aria-pressed", String(isAct));
          });
        } else if (activeDraggingRangeEl !== rangeInput) {
          rangeInput.min = Math.min(s.min, val);
          rangeInput.max = Math.max(s.max, val);
        } else {
          if (val < parseFloat(rangeInput.min)) rangeInput.min = val;
          if (val > parseFloat(rangeInput.max)) rangeInput.max = val;
        }
        rangeInput.value = val;
        if (document.activeElement !== textInput) {
          textInput.value = formatInputDisplay(val);
          textInput.dataset.userEdited = "";
          textInput.classList.remove("invalid");
        }
        syncPresetsAndReadout();
      };

      function applyValue(val, source, symbolicDesc) {
        let clampedVal = val;
        if (typeof s.strictMin === "number" && clampedVal < s.strictMin) {
          clampedVal = s.strictMin;
        }
        if (typeof s.strictMax === "number" && clampedVal > s.strictMax) {
          clampedVal = s.strictMax;
        }
        const prevParams = { ...params };
        hoverCurvePoint = null;
        params[s.id] = clampedVal;
        if (source === "range") {
          clearParamFraction(params, s.id);
          params._dragDecimalMode = true;
        } else if (source === "preset") {
          clearParamFraction(params, s.id);
          params._dragDecimalMode = false;
        } else if (source === "text") {
          if (symbolicDesc && Math.abs(clampedVal - val) <= 1e-9) {
            setParamFraction(params, s.id, symbolicDesc);
          } else {
            clearParamFraction(params, s.id);
          }
          params._dragDecimalMode = false;
        }
        if (pointEditorCtrl.isOpen()) {
          pointEditorCtrl.close();
        }
        if (activeTopic && activeTopic.animated) {
          hasPendingSimCommit = true;
          if (paramTabs[activeTabIndex]) {
            paramTabs[activeTabIndex].hasPendingCommit = true;
          }
        } else {
          if (activeTopic.onParamChange) {
            activeTopic.onParamChange(params, simState);
          }
          clearChangedParamFractions(params, prevParams, s.id);
          updateActiveTabTrackerOnParamChange(prevParams);
        }
        if (source !== "range") {
          if (clampedVal < parseFloat(rangeInput.min)) rangeInput.min = clampedVal;
          if (clampedVal > parseFloat(rangeInput.max)) rangeInput.max = clampedVal;
          rangeInput.value = clampedVal;
        }
        if (source !== "text") {
          textInput.value = formatInputDisplay(clampedVal);
          textInput.dataset.userEdited = "";
        }
        textInput.classList.remove("invalid");
        refreshAllParamUI();
        if (activeTopic && activeTopic.animated && source === "range") {
          hasPendingLiveDetailsUpdate = true;
          if (isMultiCanvasTopic(activeTopic)) {
            renderMath(activeTopic.getFormulaLatex(params, getContextWithTab()));
            updateLiveValuesOnly(true);
          }
        } else {
          hasPendingLiveDetailsUpdate = false;
          updateFormulaAndReadout();
        }
        requestRender();
      }

      if (piInsertBtn) {
        piInsertBtn.addEventListener("mousedown", (e) => {
          e.preventDefault();
        });
        piInsertBtn.addEventListener("click", () => {
          const isFocused = document.activeElement === textInput;
          const userEdited = textInput.dataset.userEdited === "true";

          if (s.unitParam && params[s.unitParam] !== "rad") {
            params[s.unitParam] = "rad";
            params._lastAngleUnit = "rad";
            params[`_lastAngleUnit_${s.id}`] = "rad";
            if (!userEdited) {
              const piSym = parseSymbolicInput("π");
              textInput.focus();
              textInput.value = "π";
              textInput.setSelectionRange(1, 1);
              textInput.dataset.userEdited = "true";
              applyValue(Number(Math.PI.toPrecision(8)), "text", piSym.descriptor);
              return;
            }
            refreshAllParamUI();
          }

          if (!isFocused && !userEdited) {
            const piSym = parseSymbolicInput("π");
            textInput.focus();
            textInput.value = "π";
            textInput.setSelectionRange(1, 1);
            textInput.dataset.userEdited = "true";
            applyValue(Number(Math.PI.toPrecision(8)), "text", piSym.descriptor);
            return;
          }

          if (!isFocused) {
            textInput.focus();
          }
          const currentText = textInput.value;
          const start = typeof textInput.selectionStart === "number" ? textInput.selectionStart : currentText.length;
          const end = typeof textInput.selectionEnd === "number" ? textInput.selectionEnd : currentText.length;
          textInput.value = currentText.slice(0, start) + "π" + currentText.slice(end);
          textInput.setSelectionRange(start + 1, start + 1);
          textInput.dataset.userEdited = "true";
          textInput.dispatchEvent(new Event("input", { bubbles: true }));
        });
      }

      rangeInput.addEventListener("pointerdown", () => {
        activeDraggingRangeEl = rangeInput;
        isDraggingRangeSlider = Boolean(activeTopic && activeTopic.animated);
      });

      rangeInput.addEventListener("input", () => {
        applyValue(parseFloat(rangeInput.value), "range");
      });

      rangeInput.addEventListener("change", () => {
        if (activeDraggingRangeEl === rangeInput) {
          activeDraggingRangeEl = null;
        }
        isDraggingRangeSlider = false;
        const hadPending = hasPendingLiveDetailsUpdate;
        hasPendingLiveDetailsUpdate = false;
        if (activeTopic && activeTopic.animated) {
          if (hasPendingSimCommit || hadPending) {
            commitSimulationParams();
          }
        } else if (hadPending) {
          updateFormulaAndReadout();
        }
        if (typeof syncParamUI[s.id] === "function") {
          syncParamUI[s.id]();
        }
      });

      textInput.addEventListener("input", () => {
        textInput.dataset.userEdited = "true";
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

        const symRes = parseSymbolicInput(normalized);
        const parsed = symRes.value;
        if (Number.isFinite(parsed)) {
          const outOfStrictBounds =
            (typeof s.strictMin === "number" && parsed < s.strictMin) ||
            (typeof s.strictMax === "number" && parsed > s.strictMax);
          const failedCustomValidation =
            typeof s.validateParamValue === "function" &&
            !s.validateParamValue(parsed, params, getActiveContext());
          if (outOfStrictBounds || failedCustomValidation) {
            textInput.classList.add("invalid");
          } else {
            applyValue(Number(parsed.toPrecision(8)), "text", symRes.descriptor);
          }
        } else {
          textInput.classList.add("invalid");
        }
      });

      textInput.addEventListener("blur", () => {
        textInput.classList.remove("invalid");
        textInput.dataset.userEdited = "";
        textInput.value = formatInputDisplay(params[s.id]);
        if (activeTopic && activeTopic.animated && hasPendingSimCommit) {
          commitSimulationParams();
        }
      });

      textInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          textInput.blur();
        } else if (e.key === "Escape") {
          e.stopPropagation();
          textInput.classList.remove("invalid");
          textInput.dataset.userEdited = "";
          textInput.value = formatInputDisplay(params[s.id]);
          textInput.blur();
        }
      });

      item.appendChild(row);
      item.appendChild(rangeInput);
      if (presetsRow) {
        item.appendChild(presetsRow);
      }
      if (readoutListEl) {
        item.appendChild(readoutListEl);
      }
      syncPresetsAndReadout();
      slidersContainer.appendChild(item);
    });

    if (!(activeTopic && activeTopic.hidePlotColor)) {
      // Color Selector row at the bottom of Parameters
      const colorRow = document.createElement("div");
      colorRow.className = "color-control-row";

      const colorLabel = document.createElement("span");
      colorLabel.textContent = t("ui.plotColor");

      const colorGroup = document.createElement("div");
      colorGroup.className = "color-picker-group";

      const colorInput = document.createElement("input");
      colorInput.type = "color";
      colorInput.className = "param-color-input";
      colorInput.value = params.plotColor;
      colorInput.setAttribute("aria-label", t("ui.customColorAria"));

      const swatchEls = getPresetColors().map(hex => {
        const swatch = document.createElement("button");
        swatch.type = "button";
        swatch.className = "color-swatch-btn";
        swatch.dataset.color = hex;
        swatch.style.backgroundColor = hex;
        swatch.title = hex;
        swatch.setAttribute("aria-label", t("ui.selectColorAria", { hex }));
        swatch.addEventListener("click", () => {
          setPlotColor(swatch.dataset.color || hex);
        });
        colorGroup.appendChild(swatch);
        return { hex, el: swatch };
      });

      function setPlotColor(hex, opts) {
        params.plotColor = hex;
        if (activeTopic && activeTopic.animated) {
          committedSimParams.plotColor = hex;
          if (paramTabs[activeTabIndex] && paramTabs[activeTabIndex].committedParams) {
            paramTabs[activeTabIndex].committedParams.plotColor = hex;
          }
        }
        colorInput.value = hex;
        if (activeTabIndex === 0 && !(opts && opts.skipSave)) {
          savePlotColor(activeTopic, hex, activeEntry);
        }
        swatchEls.forEach(item => {
          const curHex = item.el.dataset.color || item.hex;
          item.el.classList.toggle("active", curHex.toLowerCase() === hex.toLowerCase());
        });
        if (paramTabsBar) {
          const activeDot = paramTabsBar.querySelector(".param-tab.active .param-tab-dot");
          if (activeDot) {
            activeDot.style.backgroundColor = hex;
          }
        }
        renderCanvasFormulas();
        updateLiveValuesOnly();
        requestRender();
      }

      colorInput.addEventListener("input", () => {
        setPlotColor(colorInput.value);
      });

      colorGroup.appendChild(colorInput);
      colorRow.appendChild(colorLabel);
      colorRow.appendChild(colorGroup);
      slidersContainer.appendChild(colorRow);

      setPlotColor(params.plotColor, { skipSave: true });
    }

    if (typeof activeTopic.renderExtraControls === "function") {
      activeTopic.renderExtraControls(slidersContainer, params, simState, {
        requestRender,
        refreshFormula: updateFormulaAndReadout
      });
    }
  }

  function renderCanvasFormulas() {
    if (!canvasFormulaOverlay || !activeTopic) return;
    if (activeTopic.hideCanvasLegend || isMultiCanvasTopic(activeTopic) || typeof activeTopic.getFormulaLatex !== "function") {
      canvasFormulaOverlay.innerHTML = "";
      canvasFormulaOverlay.style.display = (activeTopic.hideCanvasLegend || isMultiCanvasTopic(activeTopic)) ? "none" : "";
      lastCanvasFormulaKey = "";
      return;
    }
    canvasFormulaOverlay.style.display = "";

    const multi = supportsMultiTabs(activeTopic) && paramTabs.length > 1;
    const entries = supportsMultiTabs(activeTopic)
      ? paramTabs
      : [{ id: 1, params: activeTopic.animated ? committedSimParams : params, committedParams: committedSimParams }];
    const activeLang = window.LabI18n ? window.LabI18n.getLanguage() : "en";
    const getEntryParams = tab => (activeTopic.animated ? (tab.committedParams || tab.params) : tab.params);

    const renderKey = [
      activeLang,
      activeEntry ? activeEntry.entryId : activeTopic.id,
      activeTopic.id,
      activeTabIndex,
      Boolean(window.katex),
      ...entries.map(tab => {
        const ep = getEntryParams(tab);
        const tabCtx = getContextWithTab(tab);
        return `${tab.id}:${tabCtx.graphName.tabText}:${tabCtx.graphName.isVector}:${tabCtx.graphName.isCustom}:${ep.plotColor || ""}:${activeTopic.getFormulaLatex(ep, tabCtx)}`;
      })
    ].join("|");

    if (renderKey === lastCanvasFormulaKey) return;
    lastCanvasFormulaKey = renderKey;
    canvasFormulaOverlay.innerHTML = "";

    entries.forEach((tab, idx) => {
      const ep = getEntryParams(tab);
      const tabCtx = getContextWithTab(tab);
      const badge = document.createElement("div");
      const isActive = idx === activeTabIndex;
      badge.className = "canvas-formula-badge" + (isActive ? " active" : "") + (multi ? " clickable" : "");

      const dot = document.createElement("span");
      dot.className = "canvas-formula-dot";
      dot.style.backgroundColor = ep.plotColor || canvasEngine.DEFAULT_PLOT_COLOR;
      badge.appendChild(dot);

      if (multi) {
        if (tabCtx.graphName.kind === "sim") {
          const tag = document.createElement("span");
          tag.className = "canvas-formula-tag";
          tag.textContent = tabCtx.graphName.tabText;
          badge.appendChild(tag);
        }

        badge.addEventListener("click", () => {
          if (idx !== activeTabIndex) {
            switchParamTab(idx);
          }
        });
      }

      const mathEl = document.createElement("span");
      mathEl.className = "canvas-formula-math";
      renderMathTo(mathEl, activeTopic.getFormulaLatex(ep, tabCtx));
      badge.appendChild(mathEl);

      canvasFormulaOverlay.appendChild(badge);
    });
    updateCanvasHudAvoidRects();
  }

  function clearCanvasLiveCoordsOverlay() {
    if (!canvasLiveCoordsOverlay) return;
    const wasVisible = !canvasLiveCoordsOverlay.hidden;
    if (canvasLiveCoordsOverlay.childElementCount > 0) {
      canvasLiveCoordsOverlay.textContent = "";
    }
    canvasLiveCoordsOverlay.hidden = true;
    lastCanvasLiveCoordsKey = "";
    if (wasVisible) {
      updateCanvasHudAvoidRects();
    }
  }

  function renderCanvasLiveCoords(p, state, context) {
    if (
      !canvasLiveCoordsOverlay ||
      !activeTopic ||
      activeTopic.hideCanvasLegend ||
      isMultiCanvasTopic(activeTopic) ||
      typeof activeTopic.getLiveCanvasLegendItems !== "function"
    ) {
      clearCanvasLiveCoordsOverlay();
      return;
    }

    const rawItems = activeTopic.getLiveCanvasLegendItems(p, state, context);
    const items = Array.isArray(rawItems)
      ? rawItems.filter(it => it && typeof it.text === "string" && it.text.length > 0)
      : [];

    if (items.length === 0) {
      clearCanvasLiveCoordsOverlay();
      return;
    }

    const layoutKey = items.map(it => `${it.id || ""}:${it.symbol || ""}:${it.isVector ? 1 : 0}`).join("|");
    if (layoutKey !== lastCanvasLiveCoordsKey || canvasLiveCoordsOverlay.hidden) {
      canvasLiveCoordsOverlay.textContent = "";
      items.forEach(item => {
        const row = document.createElement("div");
        row.className = "canvas-live-coord-row";

        const dot = document.createElement("span");
        dot.className = "canvas-live-coord-dot";
        dot.style.backgroundColor = item.color || canvasEngine.DEFAULT_PLOT_COLOR;
        row.appendChild(dot);

        const symEl = document.createElement("span");
        symEl.className = "canvas-live-coord-sym" + (item.isVector ? " is-vector" : "");
        symEl.textContent = item.symbol || "";
        row.appendChild(symEl);

        const valEl = document.createElement("span");
        valEl.className = "canvas-live-coord-val";
        setTextWithPhi(valEl, item.text);
        valEl._lastText = item.text;
        row.appendChild(valEl);

        canvasLiveCoordsOverlay.appendChild(row);
      });
      canvasLiveCoordsOverlay.hidden = false;
      lastCanvasLiveCoordsKey = layoutKey;
      updateCanvasHudAvoidRects();
      return;
    }

    const rows = canvasLiveCoordsOverlay.children;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const row = rows[i];
      if (!row) continue;
      const dot = row.children[0];
      const valEl = row.children[2];
      const nextColor = item.color || canvasEngine.DEFAULT_PLOT_COLOR;
      if (dot && dot._lastBgColor !== nextColor) {
        dot.style.backgroundColor = nextColor;
        dot._lastBgColor = nextColor;
      }
      if (valEl && valEl._lastText !== item.text) {
        setTextWithPhi(valEl, item.text);
        valEl._lastText = item.text;
      }
    }
  }

  function updateLiveValuesOnly(usePreviewParams = false) {
    if (!activeTopic) return false;
    const isMultiCanvas = isMultiCanvasTopic(activeTopic);
    const activeTab = paramTabs[activeTabIndex];
    const shouldPreview = isMultiCanvas && (usePreviewParams || Boolean(activeTab && activeTab.hasPendingCommit));
    if (activeTopic.animated && isDraggingRangeSlider && !shouldPreview) {
      return false;
    }
    const liveParams = activeTopic.animated
      ? (shouldPreview
        ? params
        : ((activeTab && activeTab.committedParams) || committedSimParams))
      : params;
    const liveState = activeTopic.animated
      ? ((activeTab && activeTab.simState) || simState)
      : simState;
    const liveCtx = {
      ...getContextWithTab(activeTab),
      allTabParams: paramTabs.map(t => t.params),
      activeTabIndex
    };

    if (typeof activeTopic.getLiveDetailItems === "function") {
      const items = activeTopic.getLiveDetailItems(liveParams, liveState, liveCtx) || [];
      syncDetailDefaultsFromItems(items);
      const layoutKey = "items|" + items.map(it => (
        `${it && it.id ? it.id : ""}:${it && it.plottable ? "1" : "0"}:${it && it.html ? "1" : "0"}`
      )).join("||");

      if (layoutKey !== lastLiveValuesLayoutKey) {
        lastLiveValuesLayoutKey = layoutKey;
        lastLiveValuesHTML = "";
        liveValuesDisplay.textContent = "";
        items.forEach(item => {
          if (!item || !item.html) return;
          const row = document.createElement("div");
          const isPlottable = Boolean(item.plottable && item.id);
          const checked = isPlottable ? isDetailItemChecked(item) : true;
          row.className = "live-detail-row" + (isPlottable ? "" : " static") + (isPlottable && !checked ? " is-unchecked" : "");
          if (item.id) row.dataset.detailId = item.id;

          if (isPlottable) {
            const labelEl = document.createElement("label");
            labelEl.className = "live-detail-toggle";

            const cb = document.createElement("input");
            cb.type = "checkbox";
            cb.className = "live-detail-checkbox";
            cb.checked = checked;
            cb.dataset.detailId = item.id;
            cb.addEventListener("change", () => {
              detailVisibilityCache[item.id] = cb.checked;
              row.classList.toggle("is-unchecked", !cb.checked);
              saveTopicDetailVisibility(activeTopic, activeEntry, detailVisibilityCache);
              requestRender();
            });

            const textSpan = document.createElement("span");
            textSpan.className = "live-detail-text";
            if (!item.html.includes("<")) {
              setTextWithPhi(textSpan, item.html);
            } else {
              textSpan.innerHTML = item.html;
              if (item.html.includes("φ")) upgradePhiTextNodes(textSpan);
            }
            textSpan._lastRawHtml = item.html;

            labelEl.appendChild(cb);
            labelEl.appendChild(textSpan);
            row.appendChild(labelEl);
            row._checkboxEl = cb;
            row._textSpanEl = textSpan;
          } else {
            const textSpan = document.createElement("span");
            textSpan.className = "live-detail-text";
            if (!item.html.includes("<")) {
              setTextWithPhi(textSpan, item.html);
            } else {
              textSpan.innerHTML = item.html;
              if (item.html.includes("φ")) upgradePhiTextNodes(textSpan);
            }
            textSpan._lastRawHtml = item.html;
            row.appendChild(textSpan);
            row._textSpanEl = textSpan;
          }

          liveValuesDisplay.appendChild(row);
        });
      } else {
        const rows = liveValuesDisplay.children;
        let rowIdx = 0;
        items.forEach(item => {
          if (!item || !item.html) return;
          const row = rows[rowIdx++];
          if (!row) return;
          const isPlottable = Boolean(item.plottable && item.id);
          if (isPlottable) {
            const checked = isDetailItemChecked(item);
            if (row._lastChecked !== checked) {
              row.classList.toggle("is-unchecked", !checked);
              const cb = row._checkboxEl || row.querySelector(".live-detail-checkbox");
              if (cb && cb.checked !== checked) cb.checked = checked;
              row._lastChecked = checked;
            }
          }
          const textSpan = row._textSpanEl || row.querySelector(".live-detail-text");
          if (textSpan && textSpan._lastRawHtml !== item.html) {
            textSpan._lastRawHtml = item.html;
            if (!item.html.includes("<")) {
              setTextWithPhi(textSpan, item.html);
            } else {
              textSpan.innerHTML = item.html;
              if (item.html.includes("φ")) upgradePhiTextNodes(textSpan);
            }
          }
        });
      }
      return true;
    }

    lastLiveValuesLayoutKey = "";
    const nextLiveHTML = activeTopic.getLiveValuesHTML
      ? activeTopic.getLiveValuesHTML(liveParams, liveState, liveCtx)
      : "";
    if (nextLiveHTML !== lastLiveValuesHTML) {
      lastLiveValuesHTML = nextLiveHTML;
      liveValuesDisplay.innerHTML = nextLiveHTML;
      upgradePhiTextNodes(liveValuesDisplay);
    }
    return true;
  }

  function updateFormulaAndReadout() {
    if (!activeTopic) return;
    renderGenericFormula();
    renderMath(activeTopic.getFormulaLatex(params, getContextWithTab()));
    updateLiveValuesOnly();
    renderCanvasFormulas();
  }

  function endRangeSliderDrag() {
    const hadActiveSlider = Boolean(activeDraggingRangeEl);
    activeDraggingRangeEl = null;
    if (!isDraggingRangeSlider) {
      if (hadActiveSlider) refreshAllParamUI();
      return;
    }
    isDraggingRangeSlider = false;
    const hadPending = hasPendingLiveDetailsUpdate;
    hasPendingLiveDetailsUpdate = false;
    if (activeTopic && activeTopic.animated) {
      if (hasPendingSimCommit || hadPending) {
        commitSimulationParams();
      }
    } else if (hadPending) {
      updateFormulaAndReadout();
    }
    if (hadActiveSlider) {
      refreshAllParamUI();
    }
  }

  window.addEventListener("pointerup", endRangeSliderDrag);
  window.addEventListener("pointercancel", endRangeSliderDrag);

  function updateTransportUI() {
    isPlaying = playbackStatus === "playing";
    if (simPlayBtn) {
      const active = playbackStatus === "playing";
      simPlayBtn.classList.toggle("active", active);
      simPlayBtn.setAttribute("aria-pressed", String(active));
      const label = t("ui.play");
      simPlayBtn.title = label;
      simPlayBtn.setAttribute("aria-label", label);
    }
    if (simPauseBtn) {
      const active = playbackStatus === "paused";
      simPauseBtn.classList.toggle("active", active);
      simPauseBtn.setAttribute("aria-pressed", String(active));
      const label = t("ui.pause");
      simPauseBtn.title = label;
      simPauseBtn.setAttribute("aria-label", label);
    }
    if (simStopBtn) {
      const active = playbackStatus === "stopped";
      simStopBtn.classList.toggle("active", active);
      simStopBtn.setAttribute("aria-pressed", String(active));
      const label = t("ui.stop");
      simStopBtn.title = label;
      simStopBtn.setAttribute("aria-label", label);
    }
  }

  function selectEntry(entry) {
    if (!entry || !entry.topic) return;
    cancelPendingHoverSample();
    editingTabIndex = -1;
    pointEditorCtrl.close();
    activeTouches.clear();
    panMode = null;
    pinchLastDist = 0;
    touchGestureMode = null;
    touchGestureStartX = 0;
    touchGestureStartY = 0;
    touchGestureStartDist = 0;
    wheelGestureMode = null;
    lastWheelGestureTime = 0;
    draggingTabIndex = -1;
    draggingHandleId = null;
    draggingGizmoHandleId = null;
    gizmoDragState = null;
    lastAnchorTap = null;
    draggingSimTime = false;
    hoveredTabIndex = -1;
    hoveredHandleId = null;
    hoveredGizmoHandleId = null;
    hoveredGizmoCursor = null;
    hoveredLabelTabIndex = -1;
    hoverCurvePoint = null;
    isDraggingRangeSlider = false;
    hasPendingLiveDetailsUpdate = false;
    sharedSimTime = 0;

    activeEntry = entry;
    activeTopic = entry.topic;
    detailVisibilityCache = loadTopicDetailVisibility(activeTopic, activeEntry);
    detailDefaultsCache = {};
    setupMultiCanvases(activeTopic);
    updateGizmoToggleUI();
    updatePhysicsLockState();

    persistActiveEntry(entry);
    ensureEntryAncestorsExpanded(entry);

    document.querySelectorAll(".topic-btn").forEach(b => {
      const isMatch = b.dataset.entryId === entry.entryId;
      b.classList.toggle("active", isMatch);
      if (isMatch && typeof b.scrollIntoView === "function") {
        b.scrollIntoView({ block: "nearest" });
      }
    });
    setSidebarOpen(false);

    topicCategoryBadge.textContent = getEntryCategoryLabel(entry);
    topicTitle.textContent = getEntryTitle(entry);
    setTextWithPhi(topicDescription, getEntryDescription(entry));

    renderGenericFormula();

    activeTabIndex = 0;
    nextTabNumber = 1;
    const firstNum = nextTabNumber++;
    const firstCtx = getActiveContext();
    const initialParams = createDefaultParams(activeTopic, getSavedPlotColor(activeTopic, entry), firstCtx);
    const initialCommitted = cloneParams(initialParams);
    paramTabs = [
      {
        id: firstNum,
        defaultSymbol: pickNextDefaultSymbol(activeTopic, firstCtx, []),
        customName: "",
        params: initialParams,
        committedParams: initialCommitted,
        hasPendingCommit: false,
        trackerX: getInitialTrackerX(activeTopic, initialParams),
        trackerY: 0,
        simState: activeTopic.init ? activeTopic.init(initialCommitted) : {}
      }
    ];
    syncActiveTabAliases();

    renderParamTabs();
    renderParamControls();
    resetView();

    simTransportControls.style.display = activeTopic.animated ? "flex" : "none";
    simTransportControls.style.gap = "8px";
    playbackStatus = "playing";
    updateTransportUI();

    lastLiveValuesHTML = "";
    lastLiveValuesLayoutKey = "";
    updateFormulaAndReadout();
    resizeCanvas();
    requestRender();
  }

  function selectTopic(index) {
    const topic = window.LAB_TOPICS[index];
    if (!topic) return;
    const entry = navEntries.find(e => e.topic === topic);
    if (entry) {
      selectEntry(entry);
    }
  }

  const pointEditorCtrl = pointEditorModule.create({
    getContext: () => ({ activeTopic, paramTabs, activeTabIndex, viewState, canvas }),
    supportsCoordinateZoom,
    switchParamTab,
    applySimTime,
    onParamsMutated: () => {
      refreshAllParamUI();
      updateFormulaAndReadout();
    },
    onRenderNeeded: requestRender
  });

  const calcDrawerCtrl = calcModule.init();

  function syncSimSpeedUI(fromTextInput) {
    simSpeedPresetBtns.forEach(btn => {
      const btnSpeed = Number(btn.dataset.speed);
      const isActive = Math.abs(btnSpeed - simPlaybackSpeed) < 1e-4;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-pressed", String(isActive));
    });
    if (simSpeedInput && !fromTextInput) {
      simSpeedInput.value = simPlaybackSpeedFraction && simPlaybackSpeedFraction.inline
        ? simPlaybackSpeedFraction.inline
        : String(Number(simPlaybackSpeed.toPrecision(4)));
    }
    if (simSpeedCustomWrap) {
      simSpeedCustomWrap.classList.remove("invalid");
    }
  }

  function setSimPlaybackSpeed(rawVal, source, symDesc) {
    if (!Number.isFinite(rawVal)) return;
    const clamped = Math.min(MAX_SIM_SPEED, Math.max(MIN_SIM_SPEED, Number(rawVal.toPrecision(4))));
    simPlaybackSpeed = clamped;
    if (source === "preset") {
      simPlaybackSpeedFraction = null;
    } else if (source === "text") {
      simPlaybackSpeedFraction = symDesc && Math.abs(clamped - rawVal) < 1e-4 ? symDesc : null;
    }
    syncSimSpeedUI(source === "text");
  }

  simSpeedPresetBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      const val = Number(btn.dataset.speed);
      if (Number.isFinite(val)) {
        setSimPlaybackSpeed(val, "preset", null);
      }
    });
  });

  if (simSpeedInput) {
    simSpeedInput.addEventListener("input", () => {
      const raw = simSpeedInput.value.trim();
      const normalized = raw.replace(/,/g, ".");
      if (normalized === "" || normalized === ".") {
        if (simSpeedCustomWrap) simSpeedCustomWrap.classList.remove("invalid");
        return;
      }
      const symRes = parseSymbolicInput(normalized);
      const parsed = symRes.value;
      if (Number.isFinite(parsed) && parsed > 0) {
        setSimPlaybackSpeed(parsed, "text", symRes.descriptor);
      } else if (simSpeedCustomWrap) {
        simSpeedCustomWrap.classList.add("invalid");
      }
    });

    simSpeedInput.addEventListener("blur", () => {
      syncSimSpeedUI(false);
    });

    simSpeedInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        simSpeedInput.blur();
      } else if (e.key === "Escape") {
        e.stopPropagation();
        syncSimSpeedUI(false);
        simSpeedInput.blur();
      }
    });
  }

  syncSimSpeedUI(false);

  function playSimulation() {
    if (!activeTopic || !activeTopic.animated) return;
    pointEditorCtrl.close();
    draggingTabIndex = -1;
    draggingHandleId = null;
    draggingGizmoHandleId = null;
    gizmoDragState = null;
    draggingSimTime = false;
    hoveredTabIndex = -1;
    hoveredHandleId = null;
    hoveredGizmoHandleId = null;
    hoveredGizmoCursor = null;
    hoveredLabelTabIndex = -1;
    hoverCurvePoint = null;
    playbackStatus = "playing";
    lastTimestamp = performance.now();
    updateTransportUI();
    updateIdleCursor();
    requestRender();
  }

  function pauseSimulation() {
    if (!activeTopic || !activeTopic.animated) return;
    playbackStatus = "paused";
    updateTransportUI();
    updateIdleCursor();
    requestRender();
  }

  if (simPlayBtn) {
    simPlayBtn.addEventListener("click", playSimulation);
  }

  if (simPauseBtn) {
    simPauseBtn.addEventListener("click", pauseSimulation);
  }

  if (simStopBtn) {
    simStopBtn.addEventListener("click", () => {
      if (activeTopic && activeTopic.init) {
        pointEditorCtrl.close();
        draggingTabIndex = -1;
        draggingHandleId = null;
        draggingGizmoHandleId = null;
        gizmoDragState = null;
        draggingSimTime = false;
        hoveredTabIndex = -1;
        hoveredHandleId = null;
        hoveredGizmoHandleId = null;
        hoveredGizmoCursor = null;
        hoveredLabelTabIndex = -1;
        hoverCurvePoint = null;
        playbackStatus = "stopped";
        isDraggingRangeSlider = false;
        hasPendingSimCommit = false;
        hasPendingLiveDetailsUpdate = false;
        committedSimParams = cloneParams(params);
        const activeTab = paramTabs[activeTabIndex];
        if (activeTab) {
          activeTab.hasPendingCommit = false;
          activeTab.committedParams = committedSimParams;
        }
        if (isMultiTabSim(activeTopic)) {
          resetAllMultiSimTabsToTime(0);
        } else {
          simState = activeTopic.init(committedSimParams);
          if (activeTab) activeTab.simState = simState;
        }
        updateTransportUI();
        updateIdleCursor();
        updateFormulaAndReadout();
        requestRender();
      }
    });
  }

  if (zoomInBtn) {
    zoomInBtn.addEventListener("click", () => {
      if (panMode !== null) return;
      zoomAt(canvasEngine.ZOOM_STEP_FACTOR);
    });
  }
  if (zoomOutBtn) {
    zoomOutBtn.addEventListener("click", () => {
      if (panMode !== null) return;
      zoomAt(1 / canvasEngine.ZOOM_STEP_FACTOR);
    });
  }
  if (zoomResetBtn) {
    zoomResetBtn.addEventListener("click", () => {
      if (!canPanAndZoom(activeTopic) || panMode !== null) return;
      resetView();
    });
  }
  if (canvasHelpBtn && canvasHelpPopover) {
    canvasHelpBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      setCanvasHelpOpen(canvasHelpPopover.hidden);
    });
    document.addEventListener("click", (e) => {
      if (
        !canvasHelpPopover.hidden &&
        !canvasHelpPopover.contains(e.target) &&
        !canvasHelpBtn.contains(e.target)
      ) {
        setCanvasHelpOpen(false);
      }
    });
  }

  canvas.addEventListener("wheel", (e) => {
    if (!canPanAndZoom(activeTopic)) return;
    e.preventDefault();

    // Prevent wheel/trackpad pan or zoom while an active mouse/touch gesture is running
    if (panMode !== null) {
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const now = performance.now();

    if (wheelGestureMode && now - lastWheelGestureTime > WHEEL_GESTURE_LOCK_MS) {
      wheelGestureMode = null;
    }

    // Trackpad pinch-to-zoom (browser sets ctrlKey) or Ctrl/Meta + wheel zooms, unless actively panning
    if (e.ctrlKey || e.metaKey) {
      if (wheelGestureMode === "pan") {
        return;
      }
      wheelGestureMode = "pinchZoom";
      lastWheelGestureTime = now;
      const factor = Math.min(1.35, Math.max(0.75, Math.pow(1.0015, -e.deltaY)));
      zoomAt(factor, mx, my);
      return;
    }

    // Ignore trailing non-ctrlKey trackpad events while a pinch-zoom gesture is active
    if (wheelGestureMode === "pinchZoom") {
      return;
    }

    if (!wheelGestureMode) {
      if (e.deltaMode !== 0) {
        wheelGestureMode = "zoom";
      } else {
        const hasHorizontal = Math.abs(e.deltaX) > 0;
        const isFractional = !Number.isInteger(e.deltaX) || !Number.isInteger(e.deltaY);
        const wheelDeltaY = typeof e.wheelDeltaY === "number" ? e.wheelDeltaY : null;
        const isMouseDetent =
          !hasHorizontal &&
          !isFractional &&
          (wheelDeltaY !== null
            ? (wheelDeltaY !== 0 && Math.abs(wheelDeltaY) % 120 === 0 && Math.abs(e.deltaY) >= 40)
            : Math.abs(e.deltaY) >= 80);
        wheelGestureMode = isMouseDetent ? "zoom" : "pan";
      }
    }
    lastWheelGestureTime = now;

    if (wheelGestureMode === "pan") {
      if (Math.abs(e.deltaX) > 1e-4 || Math.abs(e.deltaY) > 1e-4) {
        pointEditorCtrl.close();
        hoverCurvePoint = null;
        viewState.offsetX = canvasEngine.clampOffset(viewState.offsetX - e.deltaX);
        viewState.offsetY = canvasEngine.clampOffset(viewState.offsetY - e.deltaY);
        requestRender();
      }
      return;
    }

    if (Math.abs(e.deltaY) > 1e-4) {
      const factor = Math.min(1.35, Math.max(0.75, Math.pow(1.0015, -e.deltaY)));
      zoomAt(factor, mx, my);
    }
  }, { passive: false });

  function getTouchCentroid() {
    let sx = 0;
    let sy = 0;
    let count = 0;
    activeTouches.forEach(pt => {
      sx += pt.x;
      sy += pt.y;
      count++;
    });
    return count > 0 ? { x: sx / count, y: sy / count, count } : null;
  }

  function getTouchDistance() {
    if (activeTouches.size < 2) return 0;
    const pts = Array.from(activeTouches.values());
    return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
  }

  function anchorTouch2Gesture(resetMode) {
    const centroid = getTouchCentroid();
    const dist = getTouchDistance();
    if (centroid) {
      panLastX = centroid.x;
      panLastY = centroid.y;
      if (resetMode || !touchGestureMode) {
        touchGestureStartX = centroid.x;
        touchGestureStartY = centroid.y;
      }
    }
    pinchLastDist = dist;
    if (resetMode || !touchGestureMode) {
      touchGestureMode = null;
      touchGestureStartDist = dist;
    }
  }

  function getTabCheckOrder() {
    const checkOrder = [];
    if (activeTabIndex >= 0 && activeTabIndex < paramTabs.length) {
      checkOrder.push(activeTabIndex);
    }
    for (let i = paramTabs.length - 1; i >= 0; i--) {
      if (i !== activeTabIndex) checkOrder.push(i);
    }
    return checkOrder;
  }

  function findPointAtScreenPos(mx, my) {
    if (
      !showLabelsAndPoint ||
      !supportsCoordinateZoom(activeTopic) ||
      typeof activeTopic.evaluateAtX !== "function"
    ) {
      return -1;
    }
    const { width, height } = getCanvasLogicalSize();
    const { scale, cx, cy } = canvasEngine.getCoordinateMetrics(width, height, viewState);

    for (const idx of getTabCheckOrder()) {
      const tab = paramTabs[idx];
      let tx;
      let ty;
      if (typeof activeTopic.isVerticalCurve === "function" && activeTopic.isVerticalCurve(tab.params)) {
        tx = typeof activeTopic.getVerticalX === "function" ? activeTopic.getVerticalX(tab.params) : 0;
        ty = Number.isFinite(tab.trackerY) ? tab.trackerY : 0;
      } else {
        tx = typeof activeTopic.clampTrackerX === "function"
          ? activeTopic.clampTrackerX(tab.trackerX, tab.params)
          : tab.trackerX;
        ty = activeTopic.evaluateAtX(tx, tab.params);
      }
      const px = cx + tx * scale;
      const py = cy - ty * scale;
      if (Math.hypot(mx - px, my - py) <= 16) {
        return idx;
      }
    }
    return -1;
  }

  function findHandleAtScreenPos(mx, my) {
    if (!supportsCoordinateZoom(activeTopic) || !supportsInteractiveHandles(activeTopic)) {
      return null;
    }
    const { width, height } = getCanvasLogicalSize();
    const { scale, cx, cy } = canvasEngine.getCoordinateMetrics(width, height, viewState);

    for (const idx of getTabCheckOrder()) {
      const tab = paramTabs[idx];
      if (!tab) continue;
      const handles = activeTopic.getInteractiveHandles(tab.params);
      if (!Array.isArray(handles)) continue;
      let best = null;
      let bestDist = Infinity;
      for (const h of handles) {
        if (!h || !Number.isFinite(h.x) || !Number.isFinite(h.y)) continue;
        if (
          !showLabelsAndPoint &&
          !activeTopic.alwaysShowPoint &&
          (
            activeTopic.id === "circle-explorer" ||
            activeTopic.id === "ellipse-explorer" ||
            activeTopic.id === "parabola-explorer" ||
            activeTopic.id === "hyperbola-explorer"
          ) &&
          h.id === "point"
        ) continue;
        if (idx !== activeTabIndex && h.id === "radius") continue;
        const px = cx + h.x * scale;
        const py = cy - h.y * scale;
        const dist = Math.hypot(mx - px, my - py);
        const radius = Number.isFinite(h.hitRadius) ? h.hitRadius : 16;
        if (dist <= radius && dist < bestDist) {
          best = { tabIndex: idx, handleId: h.id };
          bestDist = dist;
        }
      }
      if (best) return best;
    }
    return null;
  }

  function findSimBallAtScreenPos(mx, my) {
    if (
      !supportsCoordinateZoom(activeTopic) ||
      !supportsSimScrubbing(activeTopic) ||
      typeof activeTopic.getPositionAtTime !== "function"
    ) {
      return -1;
    }
    const activeTab = paramTabs[activeTabIndex];
    if (!activeTab) return -1;
    const { width, height } = getCanvasLogicalSize();
    const { scale, cx, cy } = canvasEngine.getCoordinateMetrics(width, height, viewState);
    const simP = activeTab.committedParams || activeTab.params;
    const pt = activeTopic.getPositionAtTime(simP, activeTab.simState);
    if (!pt) return -1;
    const px = cx + pt.x * scale;
    const py = cy - pt.y * scale;
    return Math.hypot(mx - px, my - py) <= 18 ? activeTabIndex : -1;
  }

  function findLabelAtScreenPos(mx, my) {
    if (!showLabelsAndPoint || !supportsCoordinateZoom(activeTopic)) return -1;
    for (const idx of getTabCheckOrder()) {
      const target = pointHitTargets[idx];
      if (!target) continue;
      if (
        mx >= target.lx &&
        mx <= target.lx + target.boxW &&
        my >= target.ly &&
        my <= target.ly + target.boxH
      ) {
        return idx;
      }
    }
    return -1;
  }

  function getGizmoTargetParams() {
    const activeTab = paramTabs[activeTabIndex];
    return activeTab ? activeTab.params : params;
  }

  function findGizmoAtScreenPos(mx, my, isTouch) {
    if (!showTransformGizmo || !supportsCoordinateZoom(activeTopic) || !supportsTransformGizmo(activeTopic)) {
      return null;
    }
    const { width, height } = getCanvasLogicalSize();
    return gizmoModule.findHit(activeTopic, getGizmoTargetParams(), width, height, viewState, mx, my, {
      isTouch: Boolean(isTouch)
    });
  }

  function beginGizmoPointerDrag(hit, mx, my, pointerId, isTouch) {
    if (!hit) return;
    const { width, height } = getCanvasLogicalSize();
    const targetParams = getGizmoTargetParams();
    pointEditorCtrl.close();
    draggingTabIndex = activeTabIndex;
    draggingHandleId = null;
    draggingGizmoHandleId = hit.id;
    gizmoDragState = gizmoModule.beginDrag(hit, targetParams, width, height, viewState, mx, my);
    if (gizmoDragState) {
      gizmoDragState.downScreenX = mx;
      gizmoDragState.downScreenY = my;
      gizmoDragState.maxMovePx = 0;
      gizmoDragState.dragActivated = hit.kind !== "anchor";
    }
    if (hit.kind !== "anchor") {
      lastAnchorTap = null;
    }
    draggingSimTime = false;
    hoveredTabIndex = -1;
    hoveredHandleId = null;
    hoveredGizmoHandleId = hit.id;
    hoveredGizmoCursor = gizmoModule.getHandleCursor(hit);
    hoveredLabelTabIndex = -1;
    hoverCurvePoint = null;
    if (!isTouch) {
      canvas.style.cursor = hit.kind === "rotate" || hit.kind === "stretchRay" ? "grabbing" : hoveredGizmoCursor;
    }
    try {
      canvas.setPointerCapture(pointerId);
    } catch (_) { }
    requestRender();
  }

  canvas.addEventListener("contextmenu", (e) => {
    if (canPanAndZoom(activeTopic)) {
      e.preventDefault();
    }
  });

  canvas.addEventListener("mousedown", (e) => {
    if (e.button === 1 && canPanAndZoom(activeTopic)) {
      e.preventDefault();
    }
  });

  canvas.addEventListener("auxclick", (e) => {
    if ((e.button === 1 || e.button === 2) && canPanAndZoom(activeTopic)) {
      e.preventDefault();
    }
  });

  function createTopicPointerHelpers() {
    return {
      requestRender,
      refreshFormula: updateFormulaAndReadout,
      setCursor: (c) => {
        canvas.style.cursor = c || "default";
      }
    };
  }

  canvas.addEventListener("pointerdown", (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    if (!supportsCoordinateZoom(activeTopic)) {
      if (activeTopic && typeof activeTopic.onPointerDown === "function") {
        const handled = activeTopic.onPointerDown(mx, my, e, params, simState, createTopicPointerHelpers());
        if (handled) {
          e.preventDefault();
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch (_) { }
        }
      }
      return;
    }

    if (e.pointerType === "touch") {
      activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activeTouches.size >= 2) {
        if (!canPanAndZoom(activeTopic)) return;
        pointEditorCtrl.close();
        draggingTabIndex = -1;
        draggingHandleId = null;
        draggingGizmoHandleId = null;
        gizmoDragState = null;
        lastAnchorTap = null;
        draggingSimTime = false;
        hoverCurvePoint = null;
        const wasTouch2 = panMode === "touch2";
        panMode = "touch2";
        anchorTouch2Gesture(!wasTouch2);
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch (_) { }
        requestRender();
        return;
      }

      const touchGizmoHit = findGizmoAtScreenPos(mx, my, true);
      if (touchGizmoHit && touchGizmoHit.kind !== "anchor") {
        beginGizmoPointerDrag(touchGizmoHit, mx, my, e.pointerId, true);
        return;
      }
      if (touchGizmoHit) {
        const labelCheckIdx =
          (supportsSimScrubbing(activeTopic) || supportsInteractiveHandles(activeTopic) || supportsCurvePointEditing(activeTopic))
            ? findLabelAtScreenPos(mx, my)
            : -1;
        if (labelCheckIdx !== -1) {
          e.preventDefault();
          hoverCurvePoint = null;
          const target = pointHitTargets[labelCheckIdx];
          const focusField = target && mx > target.lx + target.boxW * 0.52 ? "y" : "x";
          pointEditorCtrl.open(labelCheckIdx, focusField);
          return;
        }
        beginGizmoPointerDrag(touchGizmoHit, mx, my, e.pointerId, true);
        return;
      }

      lastAnchorTap = null;

      if (supportsSimScrubbing(activeTopic)) {
        const hitIdx = findSimBallAtScreenPos(mx, my);
        if (hitIdx !== -1) {
          pointEditorCtrl.close();
          draggingTabIndex = hitIdx;
          draggingHandleId = null;
          draggingSimTime = true;
          hoveredTabIndex = hitIdx;
          hoveredHandleId = null;
          hoveredLabelTabIndex = -1;
          hoverCurvePoint = null;
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch (_) { }
          requestRender();
          return;
        }

        const labelHitIdx = findLabelAtScreenPos(mx, my);
        if (labelHitIdx !== -1) {
          e.preventDefault();
          hoverCurvePoint = null;
          const target = pointHitTargets[labelHitIdx];
          const focusField = target && mx > target.lx + target.boxW * 0.52 ? "y" : "x";
          pointEditorCtrl.open(labelHitIdx, focusField);
          return;
        }

        const activeTab = paramTabs[activeTabIndex];
        if (activeTab) {
          const { width, height } = getCanvasLogicalSize();
          const snap = activeTopic.findClosestTimeAtScreenPos(
            activeTab.committedParams || activeTab.params,
            width,
            height,
            viewState,
            mx,
            my,
            { maxPixelDist: 26 }
          );
          if (snap) {
            pointEditorCtrl.close();
            activeTab._trackerFractions = null;
            applySimTime(snap.t);
            draggingTabIndex = activeTabIndex;
            draggingHandleId = null;
            draggingSimTime = true;
            hoveredTabIndex = activeTabIndex;
            hoveredHandleId = null;
            hoveredLabelTabIndex = -1;
            hoverCurvePoint = null;
            try {
              canvas.setPointerCapture(e.pointerId);
            } catch (_) { }
            requestRender();
          }
        }
        return;
      }

      if (supportsInteractiveHandles(activeTopic)) {
        const hit = findHandleAtScreenPos(mx, my);
        if (hit) {
          pointEditorCtrl.close();
          if (hit.tabIndex !== activeTabIndex) {
            switchParamTab(hit.tabIndex);
          }
          draggingTabIndex = hit.tabIndex;
          draggingHandleId = hit.handleId;
          draggingSimTime = false;
          hoveredTabIndex = hit.tabIndex;
          hoveredHandleId = hit.handleId;
          hoveredLabelTabIndex = -1;
          hoverCurvePoint = null;
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch (_) { }
          requestRender();
          return;
        }

        const labelHitIdx = findLabelAtScreenPos(mx, my);
        if (labelHitIdx !== -1) {
          e.preventDefault();
          hoverCurvePoint = null;
          const target = pointHitTargets[labelHitIdx];
          const focusField = target && mx > target.lx + target.boxW * 0.52 ? "y" : "x";
          pointEditorCtrl.open(labelHitIdx, focusField);
          return;
        }

        const activeTab = paramTabs[activeTabIndex];
        if (
          (showLabelsAndPoint || activeTopic.alwaysShowPoint) &&
          activeTab &&
          typeof activeTopic.snapToInteractiveCurve === "function"
        ) {
          const { width, height } = getCanvasLogicalSize();
          const { scale, cx, cy } = canvasEngine.getCoordinateMetrics(width, height, viewState);
          const worldX = (mx - cx) / scale;
          const worldY = (cy - my) / scale;
          const snap = activeTopic.snapToInteractiveCurve(worldX, worldY, activeTab.params, viewState, {
            maxPixelDist: 26,
            snapToGrid: snapPointToGrid
          });
          if (snap) {
            pointEditorCtrl.close();
            const prevParams = { ...activeTab.params };
            const res = activeTopic.dragInteractiveHandle(
              snap.handleId,
              snap.x,
              snap.y,
              activeTab.params,
              viewState,
              {
                snapToGrid: snapPointToGrid,
                allTabParams: paramTabs.map(t => t.params),
                activeTabIndex
              }
            );
            activeTab.params._dragDecimalMode = true;
            clearChangedParamFractions(activeTab.params, prevParams, null);
            activeTab._trackerFractions = null;
            if (res && res.paramsChanged) {
              refreshAllParamUI();
              updateFormulaAndReadout();
            }
            draggingTabIndex = activeTabIndex;
            draggingHandleId = snap.handleId;
            draggingSimTime = false;
            hoveredTabIndex = activeTabIndex;
            hoveredHandleId = snap.handleId;
            hoveredLabelTabIndex = -1;
            hoverCurvePoint = null;
            try {
              canvas.setPointerCapture(e.pointerId);
            } catch (_) { }
            requestRender();
          }
        }
        return;
      }

      if (!supportsCurvePointEditing(activeTopic)) return;

      const hitIdx = findPointAtScreenPos(mx, my);
      if (hitIdx !== -1) {
        pointEditorCtrl.close();
        draggingTabIndex = hitIdx;
        draggingSimTime = false;
        hoveredTabIndex = hitIdx;
        hoveredLabelTabIndex = -1;
        hoverCurvePoint = null;
        if (hitIdx !== activeTabIndex) {
          switchParamTab(hitIdx);
        }
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch (_) { }
        requestRender();
        return;
      }

      const labelHitIdx = findLabelAtScreenPos(mx, my);
      if (labelHitIdx !== -1) {
        e.preventDefault();
        hoverCurvePoint = null;
        const target = pointHitTargets[labelHitIdx];
        const focusField = target && mx > target.lx + target.boxW * 0.52 ? "y" : "x";
        pointEditorCtrl.open(labelHitIdx, focusField);
        return;
      }

      const activeTab = paramTabs[activeTabIndex];
      if (activeTab && showLabelsAndPoint) {
        const { width, height } = getCanvasLogicalSize();
        const snap = canvasEngine.findClosestCurvePoint(
          activeTopic,
          activeTab.params,
          width,
          height,
          viewState,
          mx,
          my,
          { maxPixelDist: 26, snapToGrid: snapPointToGrid }
        );
        if (snap) {
          pointEditorCtrl.close();
          activeTab._trackerFractions = null;
          activeTab.trackerX = snap.x;
          if (typeof activeTopic.isVerticalCurve === "function" && activeTopic.isVerticalCurve(activeTab.params)) {
            activeTab.trackerY = snap.y;
          }
          draggingTabIndex = activeTabIndex;
          draggingSimTime = false;
          hoveredTabIndex = activeTabIndex;
          hoveredLabelTabIndex = -1;
          hoverCurvePoint = null;
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch (_) { }
          requestRender();
        }
      }
      return;
    }

    // Desktop / pen: RMB or MMB pans the coordinate system
    if (e.button === 2 || e.button === 1) {
      if (!canPanAndZoom(activeTopic)) return;
      e.preventDefault();
      lastAnchorTap = null;
      pointEditorCtrl.close();
      draggingTabIndex = -1;
      draggingHandleId = null;
      draggingGizmoHandleId = null;
      gizmoDragState = null;
      draggingSimTime = false;
      hoverCurvePoint = null;
      wheelGestureMode = null;
      lastWheelGestureTime = 0;
      panMode = "mousePan";
      panLastX = e.clientX;
      panLastY = e.clientY;
      canvas.style.cursor = "grabbing";
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch (_) { }
      return;
    }

    if (e.button !== 0) return;

    const mouseGizmoHit = findGizmoAtScreenPos(mx, my, false);
    if (mouseGizmoHit && mouseGizmoHit.kind !== "anchor") {
      beginGizmoPointerDrag(mouseGizmoHit, mx, my, e.pointerId, false);
      return;
    }
    if (mouseGizmoHit) {
      const labelCheckIdx =
        (supportsSimScrubbing(activeTopic) || supportsInteractiveHandles(activeTopic) || supportsCurvePointEditing(activeTopic))
          ? findLabelAtScreenPos(mx, my)
          : -1;
      if (labelCheckIdx !== -1) {
        lastAnchorTap = null;
        e.preventDefault();
        hoverCurvePoint = null;
        const target = pointHitTargets[labelCheckIdx];
        const focusField = target && mx > target.lx + target.boxW * 0.52 ? "y" : "x";
        pointEditorCtrl.open(labelCheckIdx, focusField);
        return;
      }
      beginGizmoPointerDrag(mouseGizmoHit, mx, my, e.pointerId, false);
      return;
    }

    lastAnchorTap = null;

    // LMB handles stopped/paused simulation scrubbing & coordinate editing
    if (supportsSimScrubbing(activeTopic)) {
      const hitIdx = findSimBallAtScreenPos(mx, my);
      if (hitIdx !== -1) {
        pointEditorCtrl.close();
        draggingTabIndex = hitIdx;
        draggingHandleId = null;
        draggingSimTime = true;
        hoveredTabIndex = hitIdx;
        hoveredHandleId = null;
        hoveredLabelTabIndex = -1;
        hoverCurvePoint = null;
        canvas.style.cursor = "grabbing";
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch (_) { }
        requestRender();
        return;
      }

      const labelHitIdx = findLabelAtScreenPos(mx, my);
      if (labelHitIdx !== -1) {
        e.preventDefault();
        hoverCurvePoint = null;
        const target = pointHitTargets[labelHitIdx];
        const focusField = target && mx > target.lx + target.boxW * 0.52 ? "y" : "x";
        pointEditorCtrl.open(labelHitIdx, focusField);
        return;
      }

      const activeTab = paramTabs[activeTabIndex];
      if (activeTab) {
        const { width, height } = getCanvasLogicalSize();
        const snap = activeTopic.findClosestTimeAtScreenPos(
          activeTab.committedParams || activeTab.params,
          width,
          height,
          viewState,
          mx,
          my,
          { maxPixelDist: 22, snapToGrid: snapPointToGrid }
        );
        if (snap) {
          pointEditorCtrl.close();
          activeTab._trackerFractions = null;
          applySimTime(snap.t);
          draggingTabIndex = activeTabIndex;
          draggingHandleId = null;
          draggingSimTime = true;
          hoveredTabIndex = activeTabIndex;
          hoveredHandleId = null;
          hoveredLabelTabIndex = -1;
          hoverCurvePoint = null;
          canvas.style.cursor = "grabbing";
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch (_) { }
          requestRender();
        }
      }
      return;
    }

    // LMB handles interactive geometry handles (circles, vectors)
    if (supportsInteractiveHandles(activeTopic)) {
      const hit = findHandleAtScreenPos(mx, my);
      if (hit) {
        pointEditorCtrl.close();
        if (hit.tabIndex !== activeTabIndex) {
          switchParamTab(hit.tabIndex);
        }
        draggingTabIndex = hit.tabIndex;
        draggingHandleId = hit.handleId;
        draggingSimTime = false;
        hoveredTabIndex = hit.tabIndex;
        hoveredHandleId = hit.handleId;
        hoveredLabelTabIndex = -1;
        hoverCurvePoint = null;
        canvas.style.cursor = "grabbing";
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch (_) { }
        requestRender();
        return;
      }

      const labelHitIdx = findLabelAtScreenPos(mx, my);
      if (labelHitIdx !== -1) {
        e.preventDefault();
        hoverCurvePoint = null;
        const target = pointHitTargets[labelHitIdx];
        const focusField = target && mx > target.lx + target.boxW * 0.52 ? "y" : "x";
        pointEditorCtrl.open(labelHitIdx, focusField);
        return;
      }

      const activeTab = paramTabs[activeTabIndex];
      if (
        (showLabelsAndPoint || activeTopic.alwaysShowPoint) &&
        activeTab &&
        typeof activeTopic.snapToInteractiveCurve === "function"
      ) {
        const { width, height } = getCanvasLogicalSize();
        const { scale, cx, cy } = canvasEngine.getCoordinateMetrics(width, height, viewState);
        const worldX = (mx - cx) / scale;
        const worldY = (cy - my) / scale;
        const snap = activeTopic.snapToInteractiveCurve(worldX, worldY, activeTab.params, viewState, {
          maxPixelDist: 22,
          snapToGrid: snapPointToGrid
        });
        if (snap) {
          pointEditorCtrl.close();
          const prevParams = { ...activeTab.params };
          const res = activeTopic.dragInteractiveHandle(
            snap.handleId,
            snap.x,
            snap.y,
            activeTab.params,
            viewState,
            {
              snapToGrid: snapPointToGrid,
              allTabParams: paramTabs.map(t => t.params),
              activeTabIndex
            }
          );
          activeTab.params._dragDecimalMode = true;
          clearChangedParamFractions(activeTab.params, prevParams, null);
          activeTab._trackerFractions = null;
          if (res && res.paramsChanged) {
            refreshAllParamUI();
            updateFormulaAndReadout();
          }
          draggingTabIndex = activeTabIndex;
          draggingHandleId = snap.handleId;
          draggingSimTime = false;
          hoveredTabIndex = activeTabIndex;
          hoveredHandleId = snap.handleId;
          hoveredLabelTabIndex = -1;
          hoverCurvePoint = null;
          canvas.style.cursor = "grabbing";
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch (_) { }
          requestRender();
        }
      }
      return;
    }

    // LMB handles point dragging, label editing, and click-to-snap on active static curves
    if (!supportsCurvePointEditing(activeTopic)) return;

    const hitIdx = findPointAtScreenPos(mx, my);
    if (hitIdx !== -1) {
      pointEditorCtrl.close();
      draggingTabIndex = hitIdx;
      draggingSimTime = false;
      hoveredTabIndex = hitIdx;
      hoveredLabelTabIndex = -1;
      hoverCurvePoint = null;
      if (hitIdx !== activeTabIndex) {
        switchParamTab(hitIdx);
      }
      canvas.style.cursor = "grabbing";
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch (_) { }
      requestRender();
      return;
    }

    const labelHitIdx = findLabelAtScreenPos(mx, my);
    if (labelHitIdx !== -1) {
      e.preventDefault();
      hoverCurvePoint = null;
      const target = pointHitTargets[labelHitIdx];
      const focusField = target && mx > target.lx + target.boxW * 0.52 ? "y" : "x";
      pointEditorCtrl.open(labelHitIdx, focusField);
      return;
    }

    const activeTab = paramTabs[activeTabIndex];
    if (activeTab && showLabelsAndPoint) {
      const { width, height } = getCanvasLogicalSize();
      const snap = canvasEngine.findClosestCurvePoint(
        activeTopic,
        activeTab.params,
        width,
        height,
        viewState,
        mx,
        my,
        { maxPixelDist: 22, snapToGrid: snapPointToGrid }
      );
      if (snap) {
        pointEditorCtrl.close();
        activeTab._trackerFractions = null;
        activeTab.trackerX = snap.x;
        if (typeof activeTopic.isVerticalCurve === "function" && activeTopic.isVerticalCurve(activeTab.params)) {
          activeTab.trackerY = snap.y;
        }
        draggingTabIndex = activeTabIndex;
        draggingSimTime = false;
        hoveredTabIndex = activeTabIndex;
        hoveredLabelTabIndex = -1;
        hoverCurvePoint = null;
        canvas.style.cursor = "grabbing";
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch (_) { }
        requestRender();
      }
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!supportsCoordinateZoom(activeTopic)) {
      if (activeTopic && typeof activeTopic.onPointerMove === "function") {
        const rect = canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const handled = activeTopic.onPointerMove(mx, my, e, params, simState, createTopicPointerHelpers());
        if (handled && e.pointerType === "touch") {
          e.preventDefault();
        }
      }
      return;
    }

    if (e.pointerType === "touch") {
      if (activeTouches.has(e.pointerId)) {
        activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (panMode === "touch2" && activeTouches.size >= 2) {
        cancelPendingHoverSample();
        const centroid = getTouchCentroid();
        const nextDist = getTouchDistance();
        if (centroid) {
          if (!touchGestureMode) {
            const panDelta = Math.hypot(centroid.x - touchGestureStartX, centroid.y - touchGestureStartY);
            const zoomDelta = (touchGestureStartDist > 1e-3 && nextDist > 1e-3)
              ? Math.abs(nextDist - touchGestureStartDist)
              : 0;
            if (Math.max(panDelta, zoomDelta) < TOUCH_GESTURE_LOCK_THRESHOLD_PX) {
              return;
            }
            touchGestureMode = zoomDelta > panDelta ? "zoom" : "pan";
          }

          if (touchGestureMode === "pan") {
            const dx = centroid.x - panLastX;
            const dy = centroid.y - panLastY;
            panLastX = centroid.x;
            panLastY = centroid.y;
            if (Math.abs(dx) > 1e-4 || Math.abs(dy) > 1e-4) {
              pointEditorCtrl.close();
              hoverCurvePoint = null;
              viewState.offsetX = canvasEngine.clampOffset(viewState.offsetX + dx);
              viewState.offsetY = canvasEngine.clampOffset(viewState.offsetY + dy);
              requestRender();
            }
          } else if (touchGestureMode === "zoom") {
            panLastX = centroid.x;
            panLastY = centroid.y;
            if (pinchLastDist > 1e-3 && nextDist > 1e-3) {
              const rawFactor = nextDist / pinchLastDist;
              if (Math.abs(rawFactor - 1) > 1e-4) {
                const rect = canvas.getBoundingClientRect();
                zoomAt(rawFactor, touchGestureStartX - rect.left, touchGestureStartY - rect.top);
              }
              pinchLastDist = nextDist;
            } else if (nextDist > 1e-3) {
              pinchLastDist = nextDist;
            }
          }
        }
        return;
      }
      if (activeTouches.size >= 2) return;
    }

    if (panMode === "mousePan") {
      cancelPendingHoverSample();
      const dx = e.clientX - panLastX;
      const dy = e.clientY - panLastY;
      panLastX = e.clientX;
      panLastY = e.clientY;
      viewState.offsetX = canvasEngine.clampOffset(viewState.offsetX + dx);
      viewState.offsetY = canvasEngine.clampOffset(viewState.offsetY + dy);
      requestRender();
      return;
    }

    if (draggingGizmoHandleId && gizmoDragState && supportsTransformGizmo(activeTopic)) {
      cancelPendingHoverSample();
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const moveDist = Math.hypot(mx - gizmoDragState.downScreenX, my - gizmoDragState.downScreenY);
      if (moveDist > (gizmoDragState.maxMovePx || 0)) {
        gizmoDragState.maxMovePx = moveDist;
      }
      if (!gizmoDragState.dragActivated) {
        if (moveDist < 3) {
          return;
        }
        gizmoDragState.dragActivated = true;
        lastAnchorTap = null;
      }
      const targetParams = getGizmoTargetParams();
      const prevParams = { ...targetParams };
      const { width, height } = getCanvasLogicalSize();
      const res = gizmoModule.applyDrag(
        activeTopic,
        targetParams,
        width,
        height,
        viewState,
        gizmoDragState,
        mx,
        my,
        {
          snapToGrid: snapPointToGrid,
          allTabParams: paramTabs.map(t => t.params),
          activeTabIndex
        }
      );
      if (res && res.paramsChanged) {
        targetParams._dragDecimalMode = true;
        clearChangedParamFractions(targetParams, prevParams, null);
        if (paramTabs[activeTabIndex]) {
          paramTabs[activeTabIndex]._trackerFractions = null;
        }
        if (activeTopic.animated) {
          hasPendingSimCommit = true;
          if (paramTabs[activeTabIndex]) {
            paramTabs[activeTabIndex].hasPendingCommit = true;
          }
          refreshAllParamUI();
        } else {
          if (activeTopic.onParamChange) {
            activeTopic.onParamChange(targetParams, simState);
          }
          clearChangedParamFractions(targetParams, prevParams, null);
          updateActiveTabTrackerOnParamChange(prevParams);
          refreshAllParamUI();
          updateFormulaAndReadout();
        }
      }
      hoverCurvePoint = null;
      requestRender();
      return;
    }

    if (draggingSimTime && draggingTabIndex !== -1) {
      cancelPendingHoverSample();
      const tab = paramTabs[draggingTabIndex];
      if (!tab || !supportsSimScrubbing(activeTopic)) return;
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const { width, height } = getCanvasLogicalSize();
      const snap = activeTopic.findClosestTimeAtScreenPos(
        tab.committedParams || tab.params,
        width,
        height,
        viewState,
        mx,
        my,
        { snapToGrid: snapPointToGrid }
      );
      if (snap) {
        tab._trackerFractions = null;
        applySimTime(snap.t);
      }
      hoverCurvePoint = null;
      return;
    }

    if (draggingTabIndex !== -1) {
      cancelPendingHoverSample();
      const tab = paramTabs[draggingTabIndex];
      if (!tab) return;
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const { width, height } = getCanvasLogicalSize();
      if (draggingHandleId && supportsInteractiveHandles(activeTopic)) {
        const { scale, cx, cy } = canvasEngine.getCoordinateMetrics(width, height, viewState);
        const worldX = (mx - cx) / scale;
        const worldY = (cy - my) / scale;
        const prevParams = { ...tab.params };
        const res = activeTopic.dragInteractiveHandle(
          draggingHandleId,
          worldX,
          worldY,
          tab.params,
          viewState,
          {
            snapToGrid: snapPointToGrid,
            allTabParams: paramTabs.map(t => t.params),
            activeTabIndex: draggingTabIndex
          }
        );
        tab.params._dragDecimalMode = true;
        clearChangedParamFractions(tab.params, prevParams, null);
        tab._trackerFractions = null;
        if (res && res.paramsChanged) {
          refreshAllParamUI();
          updateFormulaAndReadout();
        }
        hoverCurvePoint = null;
        requestRender();
        return;
      }
      if (typeof activeTopic.isVerticalCurve === "function" && activeTopic.isVerticalCurve(tab.params)) {
        const { scale, cy } = canvasEngine.getCoordinateMetrics(width, height, viewState);
        let nextY = (cy - my) / scale;
        if (snapPointToGrid) {
          const { stepY } = canvasEngine.getGridSteps(scale, activeTopic);
          nextY = Math.round(nextY / stepY) * stepY;
        }
        if (Math.abs(nextY) < 1e-9) nextY = 0;
        tab._trackerFractions = null;
        tab.trackerX = typeof activeTopic.getVerticalX === "function" ? activeTopic.getVerticalX(tab.params) : 0;
        tab.trackerY = nextY;
        hoverCurvePoint = null;
        requestRender();
        return;
      }
      const curX = typeof activeTopic.clampTrackerX === "function"
        ? activeTopic.clampTrackerX(tab.trackerX, tab.params)
        : tab.trackerX;
      const nextX = canvasEngine.projectDragToCurve(
        activeTopic,
        tab.params,
        curX,
        width,
        height,
        viewState,
        mx,
        my,
        { snapToGrid: snapPointToGrid }
      );
      tab._trackerFractions = null;
      tab.trackerX = typeof activeTopic.clampTrackerX === "function"
        ? activeTopic.clampTrackerX(nextX, tab.params)
        : nextX;
      hoverCurvePoint = null;
      requestRender();
      return;
    }

    scheduleIdleHoverSample(e.clientX, e.clientY, e.pointerType);
  });

  function scheduleIdleHoverSample(clientX, clientY, pointerType) {
    pendingHoverSample = { clientX, clientY, pointerType };
    if (hoverSampleRafId !== null) return;
    hoverSampleRafId = requestAnimationFrame(() => {
      hoverSampleRafId = null;
      const sample = pendingHoverSample;
      pendingHoverSample = null;
      if (!sample || !supportsCoordinateZoom(activeTopic)) return;
      if (draggingTabIndex !== -1 || draggingSimTime || draggingGizmoHandleId || panMode !== null) return;
      const rect = canvas.getBoundingClientRect();
      const mx = sample.clientX - rect.left;
      const my = sample.clientY - rect.top;
      processIdleHoverSample(mx, my, sample.pointerType);
    });
  }

  function processIdleHoverSample(mx, my, pointerType) {
    let gizmoHoverHit = findGizmoAtScreenPos(mx, my, pointerType === "touch");
    if (gizmoHoverHit && gizmoHoverHit.kind === "anchor") {
      const lblIdx =
        (supportsSimScrubbing(activeTopic) || supportsInteractiveHandles(activeTopic) || supportsCurvePointEditing(activeTopic))
          ? findLabelAtScreenPos(mx, my)
          : -1;
      if (lblIdx !== -1) {
        gizmoHoverHit = null;
      }
    }
    if (gizmoHoverHit) {
      const nextGId = gizmoHoverHit.id;
      const nextGCursor = gizmoModule.getHandleCursor(gizmoHoverHit);
      const changed =
        nextGId !== hoveredGizmoHandleId ||
        hoveredTabIndex !== -1 ||
        hoveredHandleId !== null ||
        hoveredLabelTabIndex !== -1 ||
        Boolean(hoverCurvePoint);
      hoveredGizmoHandleId = nextGId;
      hoveredGizmoCursor = nextGCursor;
      hoveredTabIndex = -1;
      hoveredHandleId = null;
      hoveredLabelTabIndex = -1;
      hoverCurvePoint = null;
      if (changed) requestRender();
      updateIdleCursor();
      return;
    }
    if (hoveredGizmoHandleId !== null) {
      hoveredGizmoHandleId = null;
      hoveredGizmoCursor = null;
      requestRender();
    }

    if (supportsSimScrubbing(activeTopic)) {
      const nextHovered = findSimBallAtScreenPos(mx, my);
      const nextLabelHovered = nextHovered === -1 ? findLabelAtScreenPos(mx, my) : -1;
      let nextHoverCurve = null;
      if (
        showLabelsAndPoint &&
        nextHovered === -1 &&
        nextLabelHovered === -1 &&
        pointerType !== "touch" &&
        !pointEditorCtrl.isOpen()
      ) {
        const activeTab = paramTabs[activeTabIndex];
        if (activeTab) {
          const { width, height } = getCanvasLogicalSize();
          const hit = activeTopic.findClosestTimeAtScreenPos(
            activeTab.committedParams || activeTab.params,
            width,
            height,
            viewState,
            mx,
            my,
            { maxPixelDist: 22, snapToGrid: snapPointToGrid }
          );
          if (hit) {
            nextHoverCurve = { x: hit.x, y: hit.y, t: hit.t, tabIndex: activeTabIndex };
          }
        }
      }

      const curveHoverChanged =
        Boolean(hoverCurvePoint) !== Boolean(nextHoverCurve) ||
        (hoverCurvePoint &&
          nextHoverCurve &&
          (hoverCurvePoint.tabIndex !== nextHoverCurve.tabIndex ||
            Math.abs(hoverCurvePoint.x - nextHoverCurve.x) > 1e-7 ||
            Math.abs(hoverCurvePoint.y - nextHoverCurve.y) > 1e-7));

      if (
        nextHovered !== hoveredTabIndex ||
        nextLabelHovered !== hoveredLabelTabIndex ||
        curveHoverChanged
      ) {
        hoveredTabIndex = nextHovered;
        hoveredHandleId = null;
        hoveredLabelTabIndex = nextLabelHovered;
        hoverCurvePoint = nextHoverCurve;
        requestRender();
      }

      updateIdleCursor();
      return;
    }

    if (supportsInteractiveHandles(activeTopic)) {
      const hit = findHandleAtScreenPos(mx, my);
      const nextHovered = hit ? hit.tabIndex : -1;
      const nextHandle = hit ? hit.handleId : null;
      const nextLabelHovered = nextHovered === -1 ? findLabelAtScreenPos(mx, my) : -1;
      let nextHoverCurve = null;
      if (
        (showLabelsAndPoint || activeTopic.alwaysShowPoint) &&
        !activeTopic.disableHoverCurvePoint &&
        nextHovered === -1 &&
        nextLabelHovered === -1 &&
        pointerType !== "touch" &&
        !pointEditorCtrl.isOpen() &&
        typeof activeTopic.snapToInteractiveCurve === "function"
      ) {
        const activeTab = paramTabs[activeTabIndex];
        if (activeTab) {
          const { width, height } = getCanvasLogicalSize();
          const { scale, cx, cy } = canvasEngine.getCoordinateMetrics(width, height, viewState);
          const worldX = (mx - cx) / scale;
          const worldY = (cy - my) / scale;
          const snap = activeTopic.snapToInteractiveCurve(worldX, worldY, activeTab.params, viewState, {
            maxPixelDist: 22,
            snapToGrid: snapPointToGrid
          });
          if (snap) {
            nextHoverCurve = {
              x: snap.x,
              y: snap.y,
              labelText: snap.hoverLabel || undefined,
              tabIndex: activeTabIndex
            };
          }
        }
      }

      const curveHoverChanged =
        Boolean(hoverCurvePoint) !== Boolean(nextHoverCurve) ||
        (hoverCurvePoint &&
          nextHoverCurve &&
          (hoverCurvePoint.tabIndex !== nextHoverCurve.tabIndex ||
            hoverCurvePoint.labelText !== nextHoverCurve.labelText ||
            Math.abs(hoverCurvePoint.x - nextHoverCurve.x) > 1e-7 ||
            Math.abs(hoverCurvePoint.y - nextHoverCurve.y) > 1e-7));

      if (
        nextHovered !== hoveredTabIndex ||
        nextHandle !== hoveredHandleId ||
        nextLabelHovered !== hoveredLabelTabIndex ||
        curveHoverChanged
      ) {
        hoveredTabIndex = nextHovered;
        hoveredHandleId = nextHandle;
        hoveredLabelTabIndex = nextLabelHovered;
        hoverCurvePoint = nextHoverCurve;
        requestRender();
      }

      updateIdleCursor();
      return;
    }

    if (!supportsCurvePointEditing(activeTopic)) {
      if (hoveredTabIndex !== -1 || hoveredHandleId !== null || hoveredLabelTabIndex !== -1 || hoverCurvePoint) {
        hoveredTabIndex = -1;
        hoveredHandleId = null;
        hoveredLabelTabIndex = -1;
        hoverCurvePoint = null;
        updateIdleCursor();
      }
      return;
    }

    const nextHovered = findPointAtScreenPos(mx, my);
    const nextLabelHovered = nextHovered === -1 ? findLabelAtScreenPos(mx, my) : -1;
    let nextHoverCurve = null;
    if (
      showLabelsAndPoint &&
      nextHovered === -1 &&
      nextLabelHovered === -1 &&
      pointerType !== "touch" &&
      !pointEditorCtrl.isOpen()
    ) {
      const activeTab = paramTabs[activeTabIndex];
      if (activeTab) {
        const { width, height } = getCanvasLogicalSize();
        const hit = canvasEngine.findClosestCurvePoint(
          activeTopic,
          activeTab.params,
          width,
          height,
          viewState,
          mx,
          my,
          { maxPixelDist: 22, snapToGrid: snapPointToGrid }
        );
        if (hit) {
          nextHoverCurve = { x: hit.x, y: hit.y, tabIndex: activeTabIndex };
        }
      }
    }

    const curveHoverChanged =
      Boolean(hoverCurvePoint) !== Boolean(nextHoverCurve) ||
      (hoverCurvePoint &&
        nextHoverCurve &&
        (hoverCurvePoint.tabIndex !== nextHoverCurve.tabIndex ||
          Math.abs(hoverCurvePoint.x - nextHoverCurve.x) > 1e-7 ||
          Math.abs(hoverCurvePoint.y - nextHoverCurve.y) > 1e-7));

    if (
      nextHovered !== hoveredTabIndex ||
      nextLabelHovered !== hoveredLabelTabIndex ||
      curveHoverChanged
    ) {
      hoveredTabIndex = nextHovered;
      hoveredHandleId = null;
      hoveredLabelTabIndex = nextLabelHovered;
      hoverCurvePoint = nextHoverCurve;
      requestRender();
    }

    updateIdleCursor();
  }

  function endPointerAction(e) {
    if (e.pointerType === "touch") {
      activeTouches.delete(e.pointerId);
      if (panMode === "touch2") {
        if (activeTouches.size >= 2) {
          anchorTouch2Gesture(false);
          try {
            canvas.releasePointerCapture(e.pointerId);
          } catch (_) { }
          return;
        }
        pinchLastDist = 0;
        touchGestureMode = null;
        touchGestureStartDist = 0;
      }
    }

    if (!supportsCoordinateZoom(activeTopic) && activeTopic && typeof activeTopic.onPointerUp === "function") {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      activeTopic.onPointerUp(mx, my, e, params, simState, createTopicPointerHelpers());
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch (_) { }
      return;
    }

    if (draggingTabIndex === -1 && !draggingSimTime && !draggingGizmoHandleId && panMode === null) {
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch (_) { }
      return;
    }

    const wasGizmoDrag = Boolean(draggingGizmoHandleId && gizmoDragState);
    const completedGizmoState = wasGizmoDrag ? gizmoDragState : null;
    const wasGizmoAnimatedCommit =
      Boolean(draggingGizmoHandleId) && Boolean(activeTopic && activeTopic.animated && hasPendingSimCommit);

    let anchorResetHandled = false;
    if (completedGizmoState && completedGizmoState.kind === "anchor" && e.type === "pointerup") {
      const rect = canvas.getBoundingClientRect();
      const upMx = e.clientX - rect.left;
      const upMy = e.clientY - rect.top;
      const finalDist = Math.hypot(upMx - completedGizmoState.downScreenX, upMy - completedGizmoState.downScreenY);
      const maxMove = Math.max(completedGizmoState.maxMovePx || 0, finalDist);
      if (maxMove < 5) {
        const now = performance.now();
        const topicId = activeTopic ? activeTopic.id : "";
        const isDoubleTap =
          lastAnchorTap &&
          lastAnchorTap.topicId === topicId &&
          lastAnchorTap.tabIndex === activeTabIndex &&
          (now - lastAnchorTap.time) <= 400 &&
          Math.hypot(upMx - lastAnchorTap.x, upMy - lastAnchorTap.y) <= 10;

        if (isDoubleTap) {
          lastAnchorTap = null;
          if (activeTopic && typeof activeTopic.resetTransformAnchor === "function") {
            const targetParams = getGizmoTargetParams();
            const prevParams = { ...targetParams };
            const resetRes = activeTopic.resetTransformAnchor(targetParams);
            if (resetRes && resetRes.paramsChanged) {
              anchorResetHandled = true;
              if (activeTopic.animated) {
                hasPendingSimCommit = true;
                if (paramTabs[activeTabIndex]) {
                  paramTabs[activeTabIndex].hasPendingCommit = true;
                }
                refreshAllParamUI();
                commitSimulationParams();
              } else {
                if (activeTopic.onParamChange) {
                  activeTopic.onParamChange(targetParams, simState);
                }
                clearChangedParamFractions(targetParams, prevParams, null);
                updateActiveTabTrackerOnParamChange(prevParams);
                refreshAllParamUI();
                updateFormulaAndReadout();
              }
            }
          }
        } else {
          lastAnchorTap = { time: now, x: upMx, y: upMy, tabIndex: activeTabIndex, topicId };
        }
      } else {
        lastAnchorTap = null;
      }
    } else if (wasGizmoDrag) {
      lastAnchorTap = null;
    }

    draggingTabIndex = -1;
    draggingHandleId = null;
    draggingGizmoHandleId = null;
    gizmoDragState = null;
    draggingSimTime = false;
    panMode = null;
    pinchLastDist = 0;
    touchGestureMode = null;
    touchGestureStartDist = 0;
    if (wasGizmoAnimatedCommit && !anchorResetHandled) {
      commitSimulationParams();
    }
    updateIdleCursor();
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch (_) { }
    requestRender();
  }

  canvas.addEventListener("pointerup", endPointerAction);
  canvas.addEventListener("pointercancel", endPointerAction);
  canvas.addEventListener("pointerleave", () => {
    cancelPendingHoverSample();
    if (!supportsCoordinateZoom(activeTopic) && activeTopic && typeof activeTopic.onPointerLeave === "function") {
      activeTopic.onPointerLeave(simState, createTopicPointerHelpers());
      return;
    }
    if (draggingTabIndex === -1 && !draggingSimTime && !draggingGizmoHandleId && panMode === null) {
      const hadHover =
        hoveredTabIndex !== -1 ||
        hoveredHandleId !== null ||
        hoveredGizmoHandleId !== null ||
        hoveredLabelTabIndex !== -1 ||
        Boolean(hoverCurvePoint);
      hoveredTabIndex = -1;
      hoveredHandleId = null;
      hoveredGizmoHandleId = null;
      hoveredGizmoCursor = null;
      hoveredLabelTabIndex = -1;
      hoverCurvePoint = null;
      updateIdleCursor();
      if (hadHover) requestRender();
    }
  });

  function drawScene(dt, continuous) {
    if (!activeTopic) return;
    const width = canvasLogicalWidth;
    const height = canvasLogicalHeight;

    const multiSim = isMultiTabSim(activeTopic);

    let syncedLiveDetails = false;
    if (multiSim) {
      if (continuous) {
        const maxDuration = getMultiSimMaxDuration();
        sharedSimTime += dt * simPlaybackSpeed;
        paramTabs.forEach(tab => {
          tab._trackerFractions = null;
        });
        if (maxDuration <= 0 || sharedSimTime > maxDuration) {
          sharedSimTime = 0;
          paramTabs.forEach(tab => {
            if (typeof activeTopic.setTime === "function") {
              activeTopic.setTime(tab.committedParams, tab.simState, 0);
            }
          });
        } else {
          paramTabs.forEach(tab => {
            if (typeof activeTopic.advanceToTime === "function") {
              activeTopic.advanceToTime(tab.committedParams, tab.simState, sharedSimTime);
            } else if (typeof activeTopic.setTime === "function") {
              activeTopic.setTime(tab.committedParams, tab.simState, sharedSimTime);
            }
          });
        }
        syncActiveTabAliases();
        syncedLiveDetails = updateLiveValuesOnly();
      }
    } else if (continuous && activeTopic.step) {
      activeTopic.step(dt * simPlaybackSpeed, committedSimParams, simState, width, height);
      syncedLiveDetails = updateLiveValuesOnly();
    }

    ctx.clearRect(0, 0, width, height);
    pointHitTargets = {};
    canvasEngine.setPointHitTargetsMap(pointHitTargets);
    if (typeof canvasEngine.setTrackerFractionsMap === "function") {
      canvasEngine.setTrackerFractionsMap(paramTabs.map(tab => (tab && tab._trackerFractions) || null));
    }
    if (typeof canvasEngine.setAnnotationVisibility === "function") {
      const alwaysShow = Boolean(activeTopic && activeTopic.alwaysShowPoint);
      canvasEngine.setAnnotationVisibility({
        showPoint: alwaysShow || showLabelsAndPoint,
        showLabels: alwaysShow || showLabelsAndPoint
      });
    }
    if (typeof canvasEngine.setDetailVisibility === "function") {
      if (activeTopic && typeof activeTopic.getLiveDetailItems === "function") {
        if (!syncedLiveDetails) {
          const activeTab = paramTabs[activeTabIndex];
          const liveParams = activeTopic.animated
            ? ((activeTab && activeTab.committedParams) || committedSimParams)
            : params;
          const liveState = activeTopic.animated
            ? ((activeTab && activeTab.simState) || simState)
            : simState;
          const liveCtx = {
            ...getContextWithTab(activeTab),
            allTabParams: paramTabs.map(t => t.params),
            activeTabIndex
          };
          const items = activeTopic.getLiveDetailItems(liveParams, liveState, liveCtx) || [];
          syncDetailDefaultsFromItems(items);
        }
      } else {
        detailDefaultsCache = {};
      }
      canvasEngine.setDetailVisibility(detailVisibilityCache, detailDefaultsCache);
    }
    if (typeof canvasEngine.clearPlacedLabels === "function") {
      canvasEngine.clearPlacedLabels();
    }

    if (isMultiCanvasTopic(activeTopic)) {
      if (overlayReadout) overlayReadout.textContent = "";
      clearCanvasLiveCoordsOverlay();
      const activeTab = paramTabs[activeTabIndex];
      const allTabs = paramTabs.map((tab, idx) => ({
        params: tab.committedParams || tab.params,
        previewParams: tab.params,
        state: tab.simState,
        isActive: idx === activeTabIndex,
        tabIndex: idx,
        graphName: getTabNameInfo(tab)
      }));
      multiCanvasPanels.forEach(panel => {
        if (!panel || !panel.ctx) return;
        panel.ctx.clearRect(0, 0, panel.width, panel.height);
        const readout = activeTopic.renderMultiCanvas(
          panel.id,
          panel.ctx,
          panel.width,
          panel.height,
          activeTab ? (activeTab.committedParams || activeTab.params) : committedSimParams,
          activeTab ? activeTab.simState : simState,
          {
            allTabs,
            activeTabIndex,
            hoverTime: hoverMultiCanvasTime,
            isDraggingTime: draggingMultiCanvasTime
          }
        );
        if (panel.readoutEl) {
          panel.readoutEl.textContent = readout || "";
        }
      });
      return;
    }

    if (multiSim) {
      if (typeof activeTopic.renderBackground === "function") {
        activeTopic.renderBackground(ctx, width, height, viewState);
      }
      const multi = paramTabs.length > 1;
      const firstInactiveIdx = paramTabs.findIndex((_, idx) => idx !== activeTabIndex);

      paramTabs.forEach((tab, idx) => {
        if (idx !== activeTabIndex) {
          activeTopic.render(ctx, width, height, tab.committedParams, tab.simState, {
            previewParams: tab.params,
            view: viewState,
            playbackSpeed: simPlaybackSpeed,
            isActive: false,
            drawGround: idx === firstInactiveIdx,
            showMarkers: false,
            showObjectLabel: false,
            tabIndex: idx,
            graphName: getTabNameInfo(tab)
          });
        }
      });

      const activeTab = paramTabs[activeTabIndex];
      const readoutText = activeTopic.render(
        ctx,
        width,
        height,
        activeTab ? activeTab.committedParams : committedSimParams,
        activeTab ? activeTab.simState : simState,
        {
          previewParams: activeTab ? activeTab.params : params,
          view: viewState,
          playbackSpeed: simPlaybackSpeed,
          isActive: true,
          drawGround: firstInactiveIdx === -1,
          showMarkers: true,
          showObjectLabel: true,
          hideObjectLabel: pointEditorCtrl.isOpen() && pointEditorCtrl.getTabIndex() === activeTabIndex,
          isHovered: activeTabIndex === hoveredTabIndex,
          isDragging: draggingSimTime && activeTabIndex === draggingTabIndex,
          isLabelHovered: activeTabIndex === hoveredLabelTabIndex,
          tabIndex: activeTabIndex,
          graphName: activeTab ? getTabNameInfo(activeTab) : null
        }
      );

      setTextWithPhi(
        overlayReadout,
        multi && activeTab && readoutText
          ? `${getTabLabel(activeTab)} • ${readoutText}`
          : (readoutText || "")
      );
      renderCanvasLiveCoords(
        activeTab ? (activeTab.committedParams || activeTab.params) : committedSimParams,
        activeTab ? activeTab.simState : simState,
        {
          ...getContextWithTab(activeTab),
          previewParams: activeTab ? activeTab.params : params
        }
      );

      if (
        supportsSimScrubbing(activeTopic) &&
        hoverCurvePoint &&
        hoverCurvePoint.tabIndex === activeTabIndex &&
        activeTab &&
        !draggingSimTime &&
        !pointEditorCtrl.isOpen()
      ) {
        canvasEngine.renderHoverCurvePoint(ctx, width, height, {
          x: hoverCurvePoint.x,
          y: hoverCurvePoint.y,
          color: (activeTab.committedParams || activeTab.params).plotColor || canvasEngine.DEFAULT_PLOT_COLOR,
          view: viewState
        });
      }

      if (showTransformGizmo && supportsTransformGizmo(activeTopic)) {
        gizmoModule.render(ctx, width, height, activeTopic, activeTab ? activeTab.params : params, viewState, {
          hoveredId: hoveredGizmoHandleId,
          draggingId: draggingGizmoHandleId
        });
      }

      if (pointEditorCtrl.isOpen()) {
        pointEditorCtrl.position();
      }
    } else if (
      supportsMultiTabs(activeTopic) &&
      typeof activeTopic.renderBackground === "function" &&
      typeof activeTopic.renderCurve === "function"
    ) {
      activeTopic.renderBackground(ctx, width, height, viewState);
      const multi = paramTabs.length > 1;
      const allTabParams = paramTabs.map(t => t.params);
      paramTabs.forEach((tab, idx) => {
        if (idx !== activeTabIndex) {
          activeTopic.renderCurve(ctx, width, height, tab.params, {
            isActive: false,
            multi,
            view: viewState,
            trackerX: tab.trackerX,
            trackerY: Number.isFinite(tab.trackerY) ? tab.trackerY : 0,
            isHovered: idx === hoveredTabIndex,
            isDragging: idx === draggingTabIndex,
            hoveredHandleId: idx === hoveredTabIndex ? hoveredHandleId : null,
            draggingHandleId: idx === draggingTabIndex ? draggingHandleId : null,
            isLabelHovered: idx === hoveredLabelTabIndex,
            hideLabel: pointEditorCtrl.isOpen() && pointEditorCtrl.getTabIndex() === idx,
            tabIndex: idx,
            allTabParams,
            activeTabIndex,
            graphName: getTabNameInfo(tab)
          });
        }
      });
      const activeTab = paramTabs[activeTabIndex];
      const readoutText = activeTopic.renderCurve(
        ctx,
        width,
        height,
        activeTab ? activeTab.params : params,
        {
          isActive: true,
          multi,
          view: viewState,
          trackerX: activeTab ? activeTab.trackerX : 0,
          trackerY: activeTab && Number.isFinite(activeTab.trackerY) ? activeTab.trackerY : 0,
          isHovered: activeTabIndex === hoveredTabIndex,
          isDragging: activeTabIndex === draggingTabIndex || Boolean(draggingGizmoHandleId),
          hoveredHandleId: activeTabIndex === hoveredTabIndex ? hoveredHandleId : null,
          draggingHandleId: activeTabIndex === draggingTabIndex ? draggingHandleId : null,
          draggingGizmoHandleId,
          isLabelHovered: activeTabIndex === hoveredLabelTabIndex,
          hideLabel: pointEditorCtrl.isOpen() && pointEditorCtrl.getTabIndex() === activeTabIndex,
          tabIndex: activeTabIndex,
          allTabParams,
          activeTabIndex,
          graphName: activeTab ? getTabNameInfo(activeTab) : null
        }
      );
      if (activeTopic.hideCanvasLegend) {
        if (overlayReadout) overlayReadout.textContent = "";
      } else {
        setTextWithPhi(
          overlayReadout,
          multi && activeTab && readoutText
            ? `${getTabLabel(activeTab)} • ${readoutText}`
            : (readoutText || "")
        );
      }
      clearCanvasLiveCoordsOverlay();

      if (
        hoverCurvePoint &&
        hoverCurvePoint.tabIndex === activeTabIndex &&
        activeTab &&
        draggingTabIndex === -1 &&
        !pointEditorCtrl.isOpen()
      ) {
        canvasEngine.renderHoverCurvePoint(ctx, width, height, {
          x: hoverCurvePoint.x,
          y: hoverCurvePoint.y,
          labelText: hoverCurvePoint.labelText,
          color: activeTab.params.plotColor || canvasEngine.DEFAULT_PLOT_COLOR,
          view: viewState
        });
      }

      if (showTransformGizmo && supportsTransformGizmo(activeTopic)) {
        gizmoModule.render(ctx, width, height, activeTopic, activeTab ? activeTab.params : params, viewState, {
          hoveredId: hoveredGizmoHandleId,
          draggingId: draggingGizmoHandleId
        });
      }

      if (pointEditorCtrl.isOpen()) {
        pointEditorCtrl.position();
      }
    } else {
      if (typeof activeTopic.renderBackground === "function") {
        activeTopic.renderBackground(ctx, width, height, viewState);
      }
      const simParams = activeTopic.animated ? committedSimParams : params;
      const readoutText = activeTopic.render(ctx, width, height, simParams, simState, {
        previewParams: params,
        view: viewState,
        dt,
        playbackSpeed: simPlaybackSpeed,
        refreshFormula: updateFormulaAndReadout,
        graphName: paramTabs[0] ? getTabNameInfo(paramTabs[0]) : null
      });
      if (showTransformGizmo && supportsTransformGizmo(activeTopic)) {
        gizmoModule.render(ctx, width, height, activeTopic, params, viewState, {
          hoveredId: hoveredGizmoHandleId,
          draggingId: draggingGizmoHandleId
        });
      }
      setTextWithPhi(overlayReadout, readoutText || "");
      renderCanvasLiveCoords(simParams, simState, {
        ...getContextWithTab(paramTabs[0]),
        previewParams: params
      });
    }
  }

  function renderFrame(timestamp) {
    rafId = null;
    const rawDt = lastTimestamp > 0 ? (timestamp - lastTimestamp) / 1000 : 0.016;
    const dt = Math.min(Math.max(rawDt, 0), 0.25);
    lastTimestamp = timestamp;
    const continuous = shouldAnimateContinuously();
    const topicAnimating = Boolean(
      activeTopic &&
      typeof activeTopic.needsAnimationFrame === "function" &&
      activeTopic.needsAnimationFrame(simState)
    );
    const topicShouldDraw = topicAnimating && (
      typeof activeTopic.shouldRenderFrame !== "function" ||
      activeTopic.shouldRenderFrame(simState, timestamp)
    );

    if (needsRender || continuous || topicShouldDraw) {
      needsRender = false;
      drawScene(dt, continuous);
    }

    const stillAnimating = Boolean(
      activeTopic &&
      typeof activeTopic.needsAnimationFrame === "function" &&
      activeTopic.needsAnimationFrame(simState)
    );
    if (continuous || stillAnimating || needsRender) {
      scheduleLoop();
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      lastTimestamp = performance.now();
      if (
        shouldAnimateContinuously() ||
        (activeTopic && typeof activeTopic.needsAnimationFrame === "function" && activeTopic.needsAnimationFrame(simState))
      ) {
        scheduleLoop();
      }
    }
  });

  // Theme Toggle (Light / Dark)
  function applyTheme(theme, options) {
    const opts = options || {};
    const next = theme === "light" ? "light" : "dark";
    const prevPresets = getPresetColors();
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch (_) { }
    if (themeToggleBtn) {
      themeToggleBtn.setAttribute("aria-checked", String(next === "light"));
      themeToggleBtn.querySelectorAll("[data-theme-opt]").forEach(el => {
        el.classList.toggle("active", el.dataset.themeOpt === next);
      });
    }
    if (!opts.skipSync && authDrawerCtrl && typeof authDrawerCtrl.syncPreference === "function") {
      authDrawerCtrl.syncPreference("theme", next);
    }
    const nextPresets = getPresetColors();
    if (prevPresets.length > 0 && nextPresets.length === prevPresets.length) {
      const colorMap = new Map();
      prevPresets.forEach((oldHex, idx) => {
        if (oldHex && nextPresets[idx] && oldHex.toLowerCase() !== nextPresets[idx].toLowerCase()) {
          colorMap.set(oldHex.toLowerCase(), nextPresets[idx]);
        }
      });
      const remapColor = c => (c ? colorMap.get(String(c).toLowerCase()) || c : c);
      if (colorMap.size > 0) {
        if (params && params.plotColor) params.plotColor = remapColor(params.plotColor);
        if (committedSimParams && committedSimParams.plotColor) {
          committedSimParams.plotColor = remapColor(committedSimParams.plotColor);
        }
        paramTabs.forEach(tab => {
          if (tab.params && tab.params.plotColor) {
            tab.params.plotColor = remapColor(tab.params.plotColor);
          }
          if (tab.committedParams && tab.committedParams.plotColor) {
            tab.committedParams.plotColor = remapColor(tab.committedParams.plotColor);
          }
        });
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const savedKey = localStorage.key(i);
            if (!savedKey || !savedKey.startsWith(COLOR_STORAGE_PREFIX)) continue;
            const savedColor = localStorage.getItem(savedKey);
            if (savedColor && colorMap.has(savedColor.toLowerCase())) {
              localStorage.setItem(savedKey, colorMap.get(savedColor.toLowerCase()));
            }
          }
        } catch (_) { }
      }
    }
    if (slidersContainer) {
      const swatches = slidersContainer.querySelectorAll(".color-swatch-btn");
      swatches.forEach((swatch, idx) => {
        const hex = nextPresets[idx];
        if (!hex) return;
        swatch.dataset.color = hex;
        swatch.style.backgroundColor = hex;
        swatch.title = hex;
        swatch.setAttribute("aria-label", t("ui.selectColorAria", { hex }));
        const curColor = (params && params.plotColor) || "";
        swatch.classList.toggle("active", hex.toLowerCase() === curColor.toLowerCase());
      });
      const colorInputEl = slidersContainer.querySelector(".param-color-input");
      if (colorInputEl && params && params.plotColor) {
        colorInputEl.value = params.plotColor;
      }
    }
    if (activeTopic) {
      renderParamTabs();
      renderCanvasFormulas();
      lastLiveValuesHTML = "";
      lastLiveValuesLayoutKey = "";
      updateLiveValuesOnly();
      pointEditorCtrl.position();
    }
    requestRender();
  }

  function getSavedTheme() {
    if (document.documentElement.dataset.theme === "light") return "light";
    if (document.documentElement.dataset.theme === "dark") return "dark";
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === "light" || saved === "dark") return saved;
    } catch (_) { }
    return "dark";
  }

  let authDrawerCtrl = null;
  let isApplyingRemotePrefs = false;

  function isActivePhysicsLocked() {
    if (!authModule || !authModule.AUTH_ENABLED) return false;
    if (!activeEntry || activeEntry.subjectKey !== "physics") return false;
    return !(authDrawerCtrl && authDrawerCtrl.hasCompletedProfile());
  }

  function updatePhysicsLockState() {
    const locked = isActivePhysicsLocked();
    if (canvasWrapperEl) {
      canvasWrapperEl.classList.toggle("physics-locked", locked);
    }
    if (inspectorEl) {
      inspectorEl.classList.toggle("physics-locked", locked);
      if (locked) {
        inspectorEl.setAttribute("inert", "");
      } else {
        inspectorEl.removeAttribute("inert");
      }
    }
    if (simTransportControls) {
      if (locked) {
        simTransportControls.setAttribute("inert", "");
      } else {
        simTransportControls.removeAttribute("inert");
      }
    }
    if (physicsLockOverlay) {
      physicsLockOverlay.hidden = !locked;
    }
  }

  if (physicsLockSignInBtn) {
    physicsLockSignInBtn.addEventListener("click", () => {
      if (authDrawerCtrl && authModule && authModule.AUTH_ENABLED) authDrawerCtrl.openSignIn();
    });
  }

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener("click", (e) => {
      const opt = e.target.closest("[data-theme-opt]");
      const current = document.documentElement.dataset.theme === "light" ? "light" : "dark";
      if (opt && opt.dataset.themeOpt !== current) {
        applyTheme(opt.dataset.themeOpt);
      } else {
        applyTheme(current === "light" ? "dark" : "light");
      }
    });
  }

  if (menuToggleBtn && sidebarEl) {
    menuToggleBtn.addEventListener("click", () => {
      setSidebarOpen(!sidebarEl.classList.contains("open"));
    });
  }

  if (topicSearchInput) {
    topicSearchInput.addEventListener("input", applyTopicFilter);
    topicSearchInput.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && topicSearchInput.value) {
        e.stopPropagation();
        topicSearchInput.value = "";
        applyTopicFilter();
      }
    });
  }

  if (topicSearchClear && topicSearchInput) {
    topicSearchClear.addEventListener("click", () => {
      topicSearchInput.value = "";
      applyTopicFilter();
      topicSearchInput.focus();
    });
  }

  // Global keyboard shortcuts: Spacebar (play/pause), +/-/0/Arrows (zoom & pan), G/L (overlays), Escape (dismiss)
  let preventSpaceKeyupClick = false;

  function isEditableTarget(target) {
    const tag = target && target.tagName ? target.tagName.toUpperCase() : "";
    const inputType = tag === "INPUT" && target.type ? target.type.toLowerCase() : "";
    return (
      (tag === "INPUT" && inputType !== "range" && inputType !== "button") ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      Boolean(target && target.isContentEditable)
    );
  }

  function isInteractiveInputTarget(target) {
    const tag = target && target.tagName ? target.tagName.toUpperCase() : "";
    return (
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      Boolean(target && target.isContentEditable)
    );
  }

  document.addEventListener("keydown", (e) => {
    if (e.code === "Space" || e.key === " ") {
      if (isActivePhysicsLocked()) return;
      if (!activeTopic || !activeTopic.animated) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;

      e.preventDefault();
      preventSpaceKeyupClick = true;
      if (e.repeat || draggingSimTime || draggingTabIndex !== -1) return;
      if (playbackStatus === "playing") {
        pauseSimulation();
      } else {
        playSimulation();
      }
      return;
    }

    if (e.key === "Escape") {
      if (authDrawerCtrl && authDrawerCtrl.handleEscape()) {
        return;
      }
      if (activeTopic && typeof activeTopic.onKeyDown === "function") {
        if (activeTopic.onKeyDown(e, params, simState, createTopicPointerHelpers())) {
          return;
        }
      }
      if (editingTabIndex !== -1) {
        editingTabIndex = -1;
        renderParamTabs();
        return;
      }
      if (pointEditorCtrl.isOpen()) {
        pointEditorCtrl.close();
        return;
      }
      if (canvasHelpPopover && !canvasHelpPopover.hidden) {
        setCanvasHelpOpen(false);
        return;
      }
      if (calcDrawerCtrl.isOpen()) {
        calcDrawerCtrl.close();
        return;
      }
      if (sidebarEl && sidebarEl.classList.contains("open")) {
        setSidebarOpen(false);
      }
      return;
    }

    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (isActivePhysicsLocked()) return;
    if (!activeTopic || !supportsCoordinateZoom(activeTopic)) return;
    if (isInteractiveInputTarget(e.target)) return;

    if (e.key === "+" || e.key === "=") {
      if (!canPanAndZoom(activeTopic)) return;
      e.preventDefault();
      if (panMode === null) zoomAt(canvasEngine.ZOOM_STEP_FACTOR);
      return;
    }
    if (e.key === "-" || e.key === "_") {
      if (!canPanAndZoom(activeTopic)) return;
      e.preventDefault();
      if (panMode === null) zoomAt(1 / canvasEngine.ZOOM_STEP_FACTOR);
      return;
    }
    if (e.key === "0") {
      if (!canPanAndZoom(activeTopic)) return;
      e.preventDefault();
      if (panMode === null) resetView();
      return;
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "ArrowDown") {
      if (!canPanAndZoom(activeTopic)) return;
      e.preventDefault();
      const step = e.shiftKey ? 120 : 40;
      const dx = e.key === "ArrowLeft" ? step : e.key === "ArrowRight" ? -step : 0;
      const dy = e.key === "ArrowUp" ? step : e.key === "ArrowDown" ? -step : 0;
      pointEditorCtrl.close();
      hoverCurvePoint = null;
      viewState.offsetX = canvasEngine.clampOffset(viewState.offsetX + dx);
      viewState.offsetY = canvasEngine.clampOffset(viewState.offsetY + dy);
      requestRender();
      return;
    }
    const lowerKey = e.key.toLowerCase();
    if (lowerKey === "g" && supportsAnnotationToggles(activeTopic) && supportsTransformGizmo(activeTopic)) {
      e.preventDefault();
      setShowTransformGizmo(!showTransformGizmo);
      return;
    }
    if (lowerKey === "l" && supportsAnnotationToggles(activeTopic)) {
      e.preventDefault();
      setShowLabelsAndPoint(!showLabelsAndPoint);
    }
  });

  document.addEventListener("keyup", (e) => {
    if ((e.code === "Space" || e.key === " ") && preventSpaceKeyupClick) {
      preventSpaceKeyupClick = false;
      e.preventDefault();
    }
  });

  window.addEventListener("hashchange", () => {
    const entry = getSavedEntry();
    if (entry && entry !== activeEntry) {
      selectEntry(entry);
    }
  });

  function switchLanguage(langCode) {
    if (!window.LabI18n) return;
    const applied = window.LabI18n.setLanguage(langCode, { persist: true });
    if (langSelect) {
      langSelect.value = applied;
    }

    const prevEntryId = activeEntry ? activeEntry.entryId : "";
    buildSidebar();
    if (prevEntryId) {
      activeEntry = navEntries.find(e => e.entryId === prevEntryId) || activeEntry;
      if (activeEntry) {
        ensureEntryAncestorsExpanded(activeEntry);
      }
      document.querySelectorAll(".topic-btn").forEach(b => {
        b.classList.toggle("active", b.dataset.entryId === prevEntryId);
      });
    }

    if (activeTopic) {
      topicCategoryBadge.textContent = getEntryCategoryLabel(activeEntry);
      topicTitle.textContent = getEntryTitle(activeEntry);
      setTextWithPhi(topicDescription, getEntryDescription(activeEntry));
      updateTransportUI();
      updateGizmoToggleUI();
      updateMultiCanvasLocalizedTitles();
      renderParamTabs();
      renderParamControls();
      lastCanvasFormulaKey = "";
      lastLiveValuesHTML = "";
      lastLiveValuesLayoutKey = "";
      updateFormulaAndReadout();
    }

    calcDrawerCtrl.refreshLocale();
    if (authDrawerCtrl) authDrawerCtrl.refreshLocale();
    if (!isApplyingRemotePrefs && authDrawerCtrl && typeof authDrawerCtrl.syncPreference === "function") {
      authDrawerCtrl.syncPreference("language", applied);
    }
    requestRender();
  }

  function initLocalization() {
    if (!window.LabI18n) return;
    const initialLang = window.LabI18n.detectInitialLanguage();
    window.LabI18n.setLanguage(initialLang, { persist: false });

    if (langSelect) {
      langSelect.innerHTML = "";
      window.LabI18n.getAvailableLocales().forEach(loc => {
        const opt = document.createElement("option");
        opt.value = loc.code;
        opt.textContent = loc.nativeName;
        langSelect.appendChild(opt);
      });
      langSelect.value = initialLang;
      langSelect.addEventListener("change", () => {
        switchLanguage(langSelect.value);
      });
    }
  }

  // Boot app
  initLocalization();
  applyTheme(getSavedTheme(), { skipSync: true });
  if (authModule && typeof authModule.initAuthDrawer === "function") {
    authDrawerCtrl = authModule.initAuthDrawer({
      onAuthStateChange: () => {
        updatePhysicsLockState();
      },
      onPreferencesLoaded: (prefs) => {
        if (!prefs) return;
        isApplyingRemotePrefs = true;
        try {
          if (prefs.theme === "light" || prefs.theme === "dark") {
            applyTheme(prefs.theme, { skipSync: true });
          }
          if ((prefs.language === "en" || prefs.language === "hu") && window.LabI18n) {
            if (window.LabI18n.getLanguage() !== prefs.language) {
              switchLanguage(prefs.language);
            }
          }
        } finally {
          isApplyingRemotePrefs = false;
        }
      },
      getCurrentPreferences: () => ({
        theme: getSavedTheme(),
        language: window.LabI18n && typeof window.LabI18n.getLanguage === "function"
          ? window.LabI18n.getLanguage()
          : "en"
      })
    });
  }
  buildSidebar();
  const initialEntry = getSavedEntry();
  if (initialEntry) {
    selectEntry(initialEntry);
  }
  updatePhysicsLockState();
  if (!window.katex) {
    window.addEventListener("load", () => {
      renderGenericFormula();
      if (activeTopic) {
        renderMath(activeTopic.getFormulaLatex(params, getContextWithTab()));
        renderCanvasFormulas();
      }
    });
  }
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      requestRender();
    });
  }
  if (typeof utils.ensureMathJs === "function") {
    const warmupMath = () => {
      utils.ensureMathJs().catch(() => { });
    };
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(warmupMath, { timeout: 2500 });
    } else {
      setTimeout(warmupMath, 1500);
    }
  }
})();