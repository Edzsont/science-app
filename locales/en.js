window.LabI18n.registerLocale("en", {
  meta: {
    code: "en",
    name: "English",
    nativeName: "English"
  },
  app: {
    pageTitle: "Math & Physics Interactive Lab",
    brandTitle: "Math & Physics Lab",
    loading: "Loading...",
    mathBadge: "Math"
  },
  ui: {
    toggleTopicsAria: "Toggle Topics",
    themeSwitchAria: "Toggle light or dark mode",
    themeLight: "Light",
    themeDark: "Dark",
    langSelectAria: "Select language",
    openCalc: "Scientific Calculator",
    topicsHeader: "Topics & Lessons",
    topicSearchPlaceholder: "Filter topics...",
    topicSearchAria: "Filter topics",
    topicSearchClearAria: "Clear topic filter",
    topicSearchEmpty: "No matching topics",
    pause: "Pause",
    play: "Play",
    stop: "Stop",
    reset: "Reset",
    simTransportAria: "Simulation playback controls",
    simSpeedGroupAria: "Simulation playback speed",
    simSpeedCustomAria: "Custom playback speed multiplier",
    zoomInTitle: "Zoom in (+)",
    zoomInAria: "Zoom in",
    zoomResetTitle: "Reset zoom and pan (0)",
    zoomResetAria: "Reset zoom and pan",
    zoomOutTitle: "Zoom out (-)",
    zoomOutAria: "Zoom out",
    helpTitle: "Controls & shortcuts",
    helpAria: "Controls and keyboard shortcuts",
    helpPanLabel: "Pan",
    helpPanKeys: "Drag (right/middle) · 2-finger scroll/drag · Arrows",
    helpZoomLabel: "Zoom",
    helpZoomKeys: "Wheel · Pinch · + / -",
    helpResetViewLabel: "Reset view",
    helpResetViewKeys: "0 or click %",
    helpPlayPauseLabel: "Play / Pause",
    helpPlayPauseKeys: "Space",
    helpTogglesLabel: "Gizmos / Labels",
    helpTogglesKeys: "G / L",
    helpEditPointLabel: "Edit point",
    helpEditPointKeys: "Click (x; y) pill",
    gizmoToggleOn: "Gizmos: On",
    gizmoToggleOff: "Gizmos: Off",
    gizmoToggleTitle: "Show or hide on-canvas graph transformation handles (G)",
    gizmoToggleAria: "Toggle on-canvas graph transformation gizmos",
    labelsPointToggleOn: "Labels & Point: On",
    labelsPointToggleOff: "Labels & Point: Off",
    labelsPointToggleTitle: "Show or hide on-canvas labels and test point (L)",
    labelsPointToggleAria: "Toggle on-canvas labels and test point",
    snapGridToggleOn: "Grid Snap: On",
    snapGridToggleOff: "Grid Snap: Off",
    snapGridToggleTitle: "Snap graph point and gizmo dragging to grid",
    snapGridToggleAria: "Toggle snap to grid",
    formulaHeading: "Formula",
    parametersHeading: "Parameters",
    liveDetailsHeading: "Live Formula & Details",
    resetParams: "Reset",
    resetParamsTitle: "Reset parameters to defaults",
    resetParamsAria: "Reset parameters to defaults",
    addTabTitle: "Add new parameter tab and graph",
    addTabAria: "Add new parameter tab and graph",
    paramTabsAria: "Parameter sets",
    graphTabLabel: "Graph {n}",
    simTabLabel: "Launch {n}",
    removeTabTitle: "Remove {label}",
    renameTabTitle: "Click to rename {label}",
    renameTabAria: "Rename graph tab",
    paramValueAria: "{label} value",
    plotColor: "Plot color",
    angleUnitAria: "Angle unit",
    insertPiTitle: "Insert π (radians)",
    insertPiAria: "Insert pi into angle input",
    piPresetsAria: "Quick pi angle presets",
    customColorAria: "Custom plot color",
    selectColorAria: "Select color {hex}",
    pointXAria: "Point x coordinate",
    pointYAria: "Point y coordinate",
    calcTitle: "Scientific Calculator",
    closeCalcAria: "Close calculator",
    calcPlaceholder: "e.g. nthRoot(27, 3) + log(32, 2)",
    calcEquals: "Calculate (=)",
    calcBackspaceAria: "Backspace",
    calcCopyResultTitle: "Click to copy result",
    calcCopied: "Copied!",
    calcHintHtml: "Tip: Use <code>nthRoot(x, n)</code> for n-th root and <code>log(x, base)</code> for any base logarithm.",
    calcError: "Error: Invalid expression"
  },
  subjects: {
    math: "Mathematics",
    physics: "Physics"
  },
  subgroups: {
    functions: "Functions",
    coordGeometry: "Coordinate Geometry",
    trigonometry: "Trigonometry"
  },
  categories: {
    functions: "Mathematics · Functions",
    coordGeometry: "Mathematics · Coordinate Geometry",
    trigonometry: "Mathematics · Trigonometry",
    physics: "Physics",
    algebra: "Mathematics · Algebra",
    expLog: "Mathematics · Exp & Log",
    kinematics: "Physics · Kinematics",
    electromagnetism: "Physics · Electromagnetism"
  },
  math: {
    pointReadout: "Point: ({x}; {y})",
    pointWithDomain: "Point: ({x}; {y}) | Domain: {domain}",
    pointExcludingX: "Point: ({x}; {y}) | x ≠ {vx}",
    slope: "Slope: m = {m}",
    slopeTangent: "Slope: m = tan(φ) = {m}",
    inclinationAngle: "Inclination angle: φ = {deg}° ({rad} rad)",
    yIntercept: "y-intercept: (0, {y})",
    xIntercept: "x-intercept: ({x}, 0)",
    xInterceptAll: "x-intercept: All real x",
    xInterceptsAll: "x-intercepts: All real x",
    xInterceptRangeAll: "x-intercept: All x > {vx}",
    allXInDomain: "All x in {domain}",
    noXIntercept: "No x-intercept",
    noXIntercepts: "No x-intercepts",
    noRealYIntercept: "No y-intercept (x = 0 outside domain)",
    noRealYInterceptSqrt: "No real y-intercept (x = 0 outside domain)",
    strictlyIncreasing: "Strictly increasing",
    strictlyDecreasing: "Strictly decreasing",
    constantHorizontal: "Constant (horizontal)",
    constantLineA0: "Constant line (a = 0)",
    vertex: "Vertex: ({vx}, {vy})",
    axisOfSymmetry: "Axis of symmetry: x = {vx}",
    rootsTwo: "Roots: x₁ = {r1}, x₂ = {r2}",
    doubleRoot: "Double root: x = {x}",
    realRoot: "Real root: x = {x}",
    multiplicityRoot: "Root (multiplicity {n}): x = {x}",
    noRealRoots: "No real roots",
    endpoint: "Endpoint: ({x}, {y})",
    domain: "Domain: {val}",
    range: "Range: {val}",
    degreeSummary: "Degree n = {n} ({parity})",
    evenPower: "Even power (symmetric)",
    oddPower: "Odd power",
    anchor: "Anchor: ({x}, {y})",
    inflectionPoint: "Inflection point: ({x}, {y})",
    degenerateLine: "Degenerate line (a = 0, x ≠ {vx})",
    verticalAsymptote: "Vertical asymptote: x = {x}",
    horizontalAsymptote: "Horizontal asymptote: y = {y}",
    noXIntHorizAsym: "No x-intercept (horizontal asymptote y = 0)",
    noYIntVertAsym: "No y-intercept (vertical asymptote x = 0)",
    expGrowth: "Exponential growth",
    expDecay: "Exponential decay",
    expConstant: "Constant",
    undefinedBaseOne: "Undefined for base d = 1",
    logBaseOneReq: "Domain requires d > 0, d ≠ 1",
    amplitude: "Amplitude: |A| = {val}",
    scaleA: "Scale: A = {val}",
    freqSummary: "ω = {omega} rad, f = {f} Hz",
    phaseRad: "Phase: φ = {phi} rad",
    period: "Period: T = {T}",
    constantOmegaZero: "Constant (ω = 0)",
    tanAsymptotes: "Asymptotes: x = {x0} + k·{step}",
    tanUndefinedEverywhere: "Undefined everywhere",
    noAsymptotes: "No asymptotes",
    domainEmptyPhi: "Empty (|φ| > 1 with ω = 0)",
    empty: "Empty",
    undefinedPhiGt1: "Undefined (|φ| > 1)",
    constantLineY: "Constant line: y = {y}",
    horizAsymptotesTwo: "Horizontal asymptotes: y = {low}, y = {high}",
    circleCenter: "Center: C({h}; {k})",
    circleRadiusDiameter: "Radius: r = {r} | Diameter: d = {d}",
    circleCircumferenceArea: "Circumference: {c} | Area: {area}",
    circlePointOn: "Point P: ({x}; {y}) | φ = {deg}°",
    circleXInterceptsTwo: "x-intercepts: ({x1}; 0), ({x2}; 0)",
    circleXInterceptOne: "x-intercept (tangent): ({x}; 0)",
    circleNoXIntercepts: "No x-intercepts",
    circleYInterceptsTwo: "y-intercepts: (0; {y1}), (0; {y2})",
    circleYInterceptOne: "y-intercept (tangent): (0; {y})",
    circleNoYIntercepts: "No y-intercepts",
    circleOverlay: "C({h}; {k}) | r = {r} | P({x}; {y})",
    vectorComponents: "Components: {name} = ({vx}; {vy})",
    vectorStart: "Start point: P₀ = ({x}; {y})",
    vectorEnd: "End point: P₁ = ({x}; {y})",
    vectorMagnitude: "Magnitude: |{name}| = {mag}",
    vectorAngle: "Direction angle: φ = {deg}° ({rad} rad)",
    vectorUnit: "Unit vector: û = ({ux}; {uy})",
    vectorZeroUnit: "Unit vector: undefined (zero vector)",
    vectorOverlay: "{name} = ({vx}; {vy}) | |{name}| = {mag} | φ = {deg}°",
    vectorOverlayWithStart: "{name} = ({vx}; {vy}) | P₀ = ({x0}; {y0}) | |{name}| = {mag} | φ = {deg}°",
    vectorChainSum: "Chain sum: Σ = ({vx}; {vy}), |Σ| = {mag}, φ = {deg}°",
    unitCircleAngle: "Angle: α = {deg}° ({rad} rad{piSuffix})",
    unitCircleCos: "cos(α) = x = {val}",
    unitCircleSin: "sin(α) = y = {val}",
    unitCircleTan: "tan(α) = sin(α)/cos(α) = {val}",
    unitCircleTanUndefined: "tan(α): undefined (cos α = 0)",
    unitCircleIdentity: "Identity: cos²(α) + sin²(α) = {val}",
    unitCircleQuadrant: "Location: {loc}",
    unitCircleOverlay: "α = {angle} | cos(α) = {cos} | sin(α) = {sin}",
    unitCircleReadoutInput: "Input",
    unitCircleReadoutNegative: "Negative",
    unitCircleReadoutPositive: "Positive",
    unitCircleReadoutSmallestDeg: "Smallest (0°–360°)",
    unitCircleReadoutSmallestRad: "Smallest (0–2π)",
    quadrantI: "Quadrant I",
    quadrantII: "Quadrant II",
    quadrantIII: "Quadrant III",
    quadrantIV: "Quadrant IV",
    axisPosX: "+x axis",
    axisPosY: "+y axis",
    axisNegX: "-x axis",
    axisNegY: "-y axis"
  },
  physics: {
    maxHeight: "Max Height: {val} m",
    totalRange: "Horizontal Distance: {val} m",
    flightTime: "Flight Time: {val} s",
    projectileOverlay: "t = {t}s | x = {x}m, y = {y}m",
    chargeVal: "Charge q = {q} C | m = 1 kg",
    particleSpeed: "Particle Speed |v| = {v} m/s",
    cyclotronRadiusSummary: "Cyclotron radius: r_c = {val} m",
    lorentzOverlay: "Pos: ({x}m, {y}m) | B = {B} T, E = {E} N/C",
    startMarker: "Start ({x}; {y})",
    maxHeightMarker: "H_max = {val} m",
    rangeMarker: "R = {val} m",
    deltaXMarker: "Δx = {val} m",
    cyclotronCenterMarker: "C ({x}; {y})",
    cyclotronRadiusMarker: "r_c = {val} m",
    maxDispMarker: "d_max = {val} m"
  },
  topics: {
    "linear-explorer": {
      title: "Linear Function",
      description: "Adjust slope m = tan(φ), angle φ, and y-intercept b to explore f(x) = mx + b, rate of change, intercepts, and monotonicity.",
      sliders: {
        m: "m - slope",
        phi: "φ - slope angle",
        b: "b - y-intercept"
      }
    },
    "line-equation": {
      title: "Equation of the Line",
      description: "Adjust slope m = tan(φ), angle φ, and y-intercept b to explore the line equation y = mx + b, intercepts (0; b) and (-b/m; 0), and line geometry on the plane."
    },
    "quadratic-explorer": {
      title: "Quadratic Function Explorer",
      description: "Adjust parameters a, b, and c to explore f(x) = a(x + b)² + c, vertex shifts, vertical stretch, and reflections.",
      sliders: {
        a: "a - vertical stretch",
        b: "b - horizontal shift",
        c: "c - vertical shift"
      }
    },
    "sqrt-explorer": {
      title: "Square Root Function Explorer",
      description: "Adjust parameters a, b, and c and toggle ±a or ±x to explore f(x) = ±a√(±x + b) + c, reflections, shifts, endpoint, and domain/range.",
      sliders: {
        signA: "sign of a - vertical reflection",
        a: "a - vertical stretch",
        signX: "sign of x - horizontal reflection",
        b: "b - horizontal shift",
        c: "c - vertical shift"
      }
    },
    "polynomial-explorer": {
      title: "n-th Polynomial",
      description: "Adjust degree n, stretch a, and shifts b and c to explore f(x) = a(x + b)ⁿ + c across odd and even powers.",
      sliders: {
        n: "n - degree",
        a: "a - vertical stretch",
        b: "b - horizontal shift",
        c: "c - vertical shift"
      }
    },
    "reciprocal-explorer": {
      title: "Reciprocal (1/x)",
      description: "Adjust numerator scale a and shifts b and c to explore hyperbola branches, asymptotes, and excluded domain/range values.",
      sliders: {
        a: "a - vertical stretch",
        b: "b - horizontal shift",
        c: "c - vertical shift"
      }
    },
    "circle-explorer": {
      title: "Circle",
      description: "Drag center C(h; k), radius handle r, or point P(x; y) on the circle to explore (x − h)² + (y − k)² = r² and compare multiple circles.",
      sliders: {
        h: "h - center x",
        k: "k - center y",
        r: "r - radius",
        pointAngle: "φ - point angle"
      }
    },
    "vector-explorer": {
      title: "2D Vectors",
      description: "Drag the vector's start or tip, snap vectors head-to-tail, or adjust components (vₓ; vᵧ), magnitude |v|, angle φ, and initial point (x₀; y₀).",
      sliders: {
        vx: "vₓ - x component",
        vy: "vᵧ - y component",
        mag: "|v| - magnitude",
        angle: "φ - angle",
        x0: "x₀ - start x",
        y0: "y₀ - start y"
      }
    },
    "exponential-explorer": {
      title: "Exponential Function",
      description: "Adjust base d, stretch a, and shifts b and c to explore exponential growth, decay, and horizontal asymptotes.",
      sliders: {
        d: "d - base",
        a: "a - vertical stretch",
        b: "b - horizontal shift",
        c: "c - vertical shift"
      }
    },
    "logarithmic-explorer": {
      title: "Logarithmic Function",
      description: "Adjust base d, vertical stretch a, and shifts b and c to explore logarithmic curves, vertical asymptotes, and domain constraints.",
      sliders: {
        d: "d - base",
        a: "a - vertical stretch",
        b: "b - horizontal shift",
        c: "c - vertical shift"
      }
    },
    trig: {
      sliders: {
        A_amp: "A - amplitude",
        A_stretch: "A - vertical stretch",
        freqMode: "frequency mode",
        freqOmega: "ω - angular frequency",
        freqF: "f - frequency",
        phi: "φ - phase",
        c: "c - vertical shift"
      }
    },
    "unit-circle": {
      title: "Unit Circle (sin & cos)",
      description: "Drag the point on the unit circle or adjust the angle α (in degrees or radians) to see how cos(α) and sin(α) change.",
      sliders: {
        angle: "α - angle"
      }
    },
    "sin-explorer": {
      title: "Sine (sin)",
      description: "Explore f(x) = A·sin(ωx + φ) + c (or 2πfx + φ) with amplitude A, frequency mode ω / f, phase φ, and vertical shift c."
    },
    "cos-explorer": {
      title: "Cosine (cos)",
      description: "Explore f(x) = A·cos(ωx + φ) + c (or 2πfx + φ) with amplitude A, frequency mode ω / f, phase φ, and vertical shift c."
    },
    "tan-explorer": {
      title: "Tangent (tan)",
      description: "Explore f(x) = A·tan(ωx + φ) + c (or 2πfx + φ) with vertical asymptotes, period π/|ω|, and principal-branch solving."
    },
    "arcsin-explorer": {
      title: "Arcsine (arcsin)",
      description: "Explore f(x) = A·arcsin(ωx + φ) + c (or 2πfx + φ) with bounded domain, range, and inverse point solving."
    },
    "arccos-explorer": {
      title: "Arccosine (arccos)",
      description: "Explore f(x) = A·arccos(ωx + φ) + c (or 2πfx + φ) with bounded domain, range, and inverse point solving."
    },
    "arctan-explorer": {
      title: "Arctangent (arctan)",
      description: "Explore f(x) = A·arctan(ωx + φ) + c (or 2πfx + φ) with bounded range and horizontal asymptotes."
    },
    "projectile-motion": {
      title: "Projectile Motion in Gravity",
      description: "Launch a projectile from (x₀; y₀) under uniform downward gravity and observe its parabolic trajectory, range, and peak height.",
      sliders: {
        x0: "Initial Position (x₀)",
        y0: "Initial Height (y₀ ≥ 0)",
        v0: "Initial Speed (v₀)",
        angle: "Launch Angle (φ)",
        g: "Gravity (g)"
      }
    },
    "lorentz-force": {
      title: "Charged Particle in Electric & Magnetic Fields",
      description: "Observe how a charged particle starting at (x₀; y₀) curves in a magnetic field (B) and accelerates in a vertical electric field (E).",
      sliders: {
        x0: "Initial Position (x₀)",
        y0: "Initial Position (y₀)",
        q: "Charge (q)",
        B: "Magnetic Field (B_z)",
        E: "Electric Field (E_y)",
        v0: "Initial Speed (v_x)"
      }
    }
  }
});
