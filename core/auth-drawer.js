(function () {
  window.LabCore = window.LabCore || {};

  // Flip to true to re-enable Google sign-in, Firebase sync, and Physics topic locking.
  const AUTH_ENABLED = false;

  const FIREBASE_VERSION = "11.4.0";
  const MIN_ALNUM_COUNT = 5;
  const MAX_USERNAME_LEN = 24;
  const COOLDOWN_DAYS = 182;
  const COOLDOWN_MS = COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
  const MAX_AVATAR_DATA_URL_LEN = 44000;
  const MAX_AVATAR_RAW_BYTES = 30 * 1024;
  const CROP_OUTPUT_SIZE = 128;
  const CROP_PREVIEW_SIZE = 220;
  const USERNAME_SHAPE_REGEX = /^[\p{L}0-9][\p{L}0-9._\- ]{3,22}[\p{L}0-9]$/u;
  const CONSECUTIVE_SEP_REGEX = /[._\- ]{2,}/;
  const ALNUM_GLOBAL_REGEX = /[\p{L}0-9]/gu;
  const DIACRITIC_REGEX = /\p{Diacritic}/gu;

  const INITIALS_COLORS = [
    "#0e7490", // deep cyan-teal
    "#1d4ed8", // cobalt
    "#4338ca", // indigo
    "#7e22ce", // plum
    "#be185d", // berry
    "#b45309", // ochre
    "#047857", // emerald
    "#334155"  // slate
  ];

  const SPECIAL_LATIN_FOLD = {
    "ł": "l", "Ł": "l",
    "ø": "o", "Ø": "o",
    "ß": "ss", "ẞ": "ss",
    "đ": "d", "Đ": "d",
    "ð": "d", "Ð": "d",
    "þ": "th", "Þ": "th",
    "œ": "oe", "Œ": "oe",
    "æ": "ae", "Æ": "ae"
  };

  const OperationType = {
    CREATE: "create",
    UPDATE: "update",
    DELETE: "delete",
    LIST: "list",
    GET: "get",
    WRITE: "write"
  };

  function utf8ToBase64Url(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function normalizeUsernameKey(raw) {
    const trimmed = String(raw || "").trim();
    let folded = "";
    for (const ch of trimmed) {
      folded += SPECIAL_LATIN_FOLD[ch] !== undefined ? SPECIAL_LATIN_FOLD[ch] : ch;
    }
    return folded
      .normalize("NFKD")
      .replace(DIACRITIC_REGEX, "")
      .toLowerCase()
      .replace(/[ .]+/g, "_");
  }

  function computeReservationId(usernameKey) {
    return utf8ToBase64Url(usernameKey);
  }

  function validateUsernameFormat(raw) {
    const value = String(raw || "").trim();
    if (!value) return { ok: false, key: "" };
    if (value.length > MAX_USERNAME_LEN) {
      return { ok: false, key: "ui.usernameRuleTooLong" };
    }
    const alnumCount = (value.match(ALNUM_GLOBAL_REGEX) || []).length;
    if (alnumCount < MIN_ALNUM_COUNT) {
      return { ok: false, key: "ui.usernameRuleTooShort" };
    }
    if (!/^[\p{L}0-9._\- ]+$/u.test(value)) {
      return { ok: false, key: "ui.usernameRuleChars" };
    }
    if (!/^[\p{L}0-9].*[\p{L}0-9]$/u.test(value)) {
      return { ok: false, key: "ui.usernameRuleEdges" };
    }
    if (CONSECUTIVE_SEP_REGEX.test(value)) {
      return { ok: false, key: "ui.usernameRuleConsecutive" };
    }
    if (!USERNAME_SHAPE_REGEX.test(value)) {
      return { ok: false, key: "ui.usernameRuleChars" };
    }
    const usernameKey = normalizeUsernameKey(value);
    const reservationId = computeReservationId(usernameKey);
    if (usernameKey.length < 5 || usernameKey.length > 48 || reservationId.length < 4 || reservationId.length > 128) {
      return { ok: false, key: "ui.usernameRuleTooLong" };
    }
    return { ok: true, value, usernameKey, reservationId };
  }

  function computeInitials(username) {
    const clean = String(username || "").trim();
    if (!clean) return "?";
    const parts = clean.split(/[\s._\-]+/).filter(Boolean);
    if (parts.length >= 2) {
      const a = Array.from(parts[0])[0] || "";
      const b = Array.from(parts[1])[0] || "";
      return (a + b).toLocaleUpperCase();
    }
    const chars = Array.from(parts[0] || clean);
    return chars.slice(0, 2).join("").toLocaleUpperCase();
  }

  function pickDefaultAvatarColor(seed) {
    const s = String(seed || "");
    let hash = 0;
    for (let i = 0; i < s.length; i++) {
      hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
    }
    return INITIALS_COLORS[hash % INITIALS_COLORS.length];
  }

  function dataUrlByteSize(dataUrl) {
    const idx = dataUrl.indexOf(",");
    if (idx === -1) return dataUrl.length;
    const base64 = dataUrl.slice(idx + 1);
    const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
    return Math.floor((base64.length * 3) / 4) - padding;
  }

  function isValidHttpsUrl(url) {
    return typeof url === "string" && url.length >= 8 && url.length <= 1024 && url.startsWith("https://");
  }

  function buildCandidateSuggestions(baseRaw) {
    const base = String(baseRaw || "").trim();
    const suffixes = ["2", "7", "24", "42", "99", "01", "_lab", "12", String(Math.floor(10 + Math.random() * 89))];
    const candidates = [];
    const seen = new Set();
    const originalKey = normalizeUsernameKey(base);
    seen.add(originalKey);

    for (const suffix of suffixes) {
      let stem = base;
      if (stem.length + suffix.length > MAX_USERNAME_LEN) {
        stem = stem.slice(0, MAX_USERNAME_LEN - suffix.length).replace(/[._\- ]+$/g, "");
      }
      const sep = suffix.startsWith("_") && /[._\- ]$/.test(stem) ? suffix.slice(1) : suffix;
      const candidate = (stem + sep).trim();
      const check = validateUsernameFormat(candidate);
      if (check.ok && !seen.has(check.usernameKey)) {
        seen.add(check.usernameKey);
        candidates.push(check);
      }
      if (candidates.length >= 8) break;
    }
    return candidates;
  }

  function timestampToDate(ts) {
    if (!ts) return null;
    if (typeof ts.toDate === "function") return ts.toDate();
    if (ts instanceof Date) return ts;
    if (typeof ts.seconds === "number") return new Date(ts.seconds * 1000);
    return null;
  }

  function formatLocalizedDate(date) {
    if (!date || Number.isNaN(date.getTime())) return "—";
    const lang = window.LabI18n && typeof window.LabI18n.getLanguage === "function"
      ? window.LabI18n.getLanguage()
      : "en";
    try {
      return new Intl.DateTimeFormat(lang === "hu" ? "hu-HU" : "en-US", {
        year: "numeric",
        month: "long",
        day: "numeric"
      }).format(date);
    } catch (_) {
      return date.toISOString().slice(0, 10);
    }
  }

  function initAuthDrawer(options) {
    const opts = options || {};
    const onAuthStateChange = typeof opts.onAuthStateChange === "function" ? opts.onAuthStateChange : () => {};
    const onPreferencesLoaded = typeof opts.onPreferencesLoaded === "function" ? opts.onPreferencesLoaded : () => {};
    const getCurrentPreferences = typeof opts.getCurrentPreferences === "function"
      ? opts.getCurrentPreferences
      : () => ({ theme: "dark", language: "en" });

    const { utils } = window.LabCore;
    const t = utils && typeof utils.t === "function" ? utils.t : (k => k);

    // Header elements
    const authHeaderWrap = document.getElementById("authHeaderWrap");
    const authSignInBtn = document.getElementById("authSignInBtn");
    const authAvatarBtn = document.getElementById("authAvatarBtn");
    const authHeaderAvatarSlot = document.getElementById("authHeaderAvatarSlot");
    const authAccountMenu = document.getElementById("authAccountMenu");
    const authMenuAvatarSlot = document.getElementById("authMenuAvatarSlot");
    const authMenuUsername = document.getElementById("authMenuUsername");
    const authMenuProfileBtn = document.getElementById("authMenuProfileBtn");
    const authMenuSwitchAccountBtn = document.getElementById("authMenuSwitchAccountBtn");
    const authMenuSignOutBtn = document.getElementById("authMenuSignOutBtn");

    // Modal elements
    const authModalBackdrop = document.getElementById("authModalBackdrop");

    // When disabled, skip Firebase loading, API calls, and auth modal wiring while keeping all code intact.
    if (!AUTH_ENABLED) {
      const applyDisabledAuthHeader = () => {
        if (authSignInBtn) {
          authSignInBtn.hidden = false;
          authSignInBtn.disabled = true;
          authSignInBtn.setAttribute("aria-disabled", "true");
          authSignInBtn.textContent = t("ui.signIn");
          authSignInBtn.title = t("ui.signInDisabledTooltip");
        }
        if (authAvatarBtn) {
          authAvatarBtn.hidden = true;
          authAvatarBtn.setAttribute("aria-expanded", "false");
        }
        if (authAccountMenu) authAccountMenu.hidden = true;
        if (authModalBackdrop) authModalBackdrop.hidden = true;
      };
      applyDisabledAuthHeader();

      return {
        isEnabled() {
          return false;
        },
        openSignIn() {},
        openProfile() {},
        syncPreference() {},
        hasCompletedProfile() {
          return false;
        },
        isSignedIn() {
          return false;
        },
        handleEscape() {
          return false;
        },
        refreshLocale() {
          applyDisabledAuthHeader();
        }
      };
    }

    const authModalDialog = document.getElementById("authModalDialog");
    const authModalTitle = document.getElementById("authModalTitle");
    const authModalCloseBtn = document.getElementById("authModalCloseBtn");

    // Views
    const authProviderView = document.getElementById("authProviderView");
    const authGoogleBtn = document.getElementById("authGoogleBtn");
    const authGoogleBtnText = document.getElementById("authGoogleBtnText");
    const authProviderError = document.getElementById("authProviderError");

    const authUsernameView = document.getElementById("authUsernameView");
    const authUsernameSubtitle = document.getElementById("authUsernameSubtitle");
    const authUsernameForm = document.getElementById("authUsernameForm");
    const authUsernameInput = document.getElementById("authUsernameInput");
    const authUsernameStatus = document.getElementById("authUsernameStatus");
    const authSuggestionsWrap = document.getElementById("authSuggestionsWrap");
    const authSuggestionsLabel = document.getElementById("authSuggestionsLabel");
    const authSuggestionsList = document.getElementById("authSuggestionsList");
    const authUsernameError = document.getElementById("authUsernameError");
    const authUsernameSecondaryBtn = document.getElementById("authUsernameSecondaryBtn");
    const authUsernameSubmitBtn = document.getElementById("authUsernameSubmitBtn");

    const authAvatarView = document.getElementById("authAvatarView");
    const authAvatarSubtitle = document.getElementById("authAvatarSubtitle");
    const authAvatarGrid = document.getElementById("authAvatarGrid");
    const authInitialsColorWrap = document.getElementById("authInitialsColorWrap");
    const authInitialsSwatches = document.getElementById("authInitialsSwatches");
    const authAvatarUploadBtn = document.getElementById("authAvatarUploadBtn");
    const authAvatarFileInput = document.getElementById("authAvatarFileInput");
    const authAvatarError = document.getElementById("authAvatarError");
    const authAvatarBackBtn = document.getElementById("authAvatarBackBtn");
    const authAvatarSaveBtn = document.getElementById("authAvatarSaveBtn");

    const authCropView = document.getElementById("authCropView");
    const authCropCanvas = document.getElementById("authCropCanvas");
    const authCropZoomInput = document.getElementById("authCropZoomInput");
    const authCropError = document.getElementById("authCropError");
    const authCropCancelBtn = document.getElementById("authCropCancelBtn");
    const authCropApplyBtn = document.getElementById("authCropApplyBtn");

    const authProfileView = document.getElementById("authProfileView");
    const authProfileAvatarSlot = document.getElementById("authProfileAvatarSlot");
    const authProfileChangePicBtn = document.getElementById("authProfileChangePicBtn");
    const authProfileUsername = document.getElementById("authProfileUsername");
    const authProfileChangeNameBtn = document.getElementById("authProfileChangeNameBtn");
    const authProfileCooldownNote = document.getElementById("authProfileCooldownNote");
    const authProfileMemberSince = document.getElementById("authProfileMemberSince");
    const authProfilePrefsValue = document.getElementById("authProfilePrefsValue");

    // Runtime state
    let firebaseCtxPromise = null;
    let firebaseCtx = null;
    let currentUser = null;
    let currentProfile = null;
    let authReady = false;
    let modalOpen = false;
    let menuOpen = false;
    // "providers" | "signup-username" | "signup-avatar" | "crop" | "profile" | "edit-username" | "edit-avatar"
    let modalMode = "providers";
    let cropReturnMode = "signup-avatar";
    let busySignIn = false;
    let busySave = false;

    // Onboarding draft state
    let draftUsername = "";
    let draftUsernameKey = "";
    let draftReservationId = "";
    let draftAvatarType = "initials";
    let draftAvatarValue = "";
    let draftAvatarColor = INITIALS_COLORS[0];
    let googlePhotoFailed = false;
    let builtInAvatars = [];
    let builtInAvatarsLoaded = false;

    // Live username availability state
    let availabilityState = "idle"; // "idle" | "invalid" | "checking" | "available" | "taken" | "current"
    let availabilityMessageKey = "";
    let availabilityTimer = null;
    let availabilitySeq = 0;
    let lastErrorState = null; // { view: "provider" | "username" | "avatar" | "crop", key, params }

    // Cropper state
    let cropImage = null;
    let cropBaseScale = 1;
    let cropZoom = 1;
    let cropOffsetX = 0;
    let cropOffsetY = 0;
    let cropDragging = false;
    let cropDragStartX = 0;
    let cropDragStartY = 0;
    let cropDragOriginX = 0;
    let cropDragOriginY = 0;

    function formatMsg(key, vars) {
      let str = t(key);
      if (vars && typeof vars === "object") {
        Object.keys(vars).forEach(k => {
          str = str.replace(new RegExp(`\\{${k}\\}`, "g"), String(vars[k]));
        });
      }
      return str;
    }

    function setBannerError(el, key, vars) {
      if (!el) return;
      if (!key) {
        el.hidden = true;
        el.textContent = "";
        return;
      }
      el.hidden = false;
      el.textContent = formatMsg(key, vars);
    }

    function clearErrors() {
      lastErrorState = null;
      setBannerError(authProviderError, "");
      setBannerError(authUsernameError, "");
      setBannerError(authAvatarError, "");
      setBannerError(authCropError, "");
    }

    function showError(view, key, params) {
      lastErrorState = { view, key, params };
      setBannerError(authProviderError, view === "provider" ? key : "", params);
      setBannerError(authUsernameError, view === "username" ? key : "", params);
      setBannerError(authAvatarError, view === "avatar" ? key : "", params);
      setBannerError(authCropError, view === "crop" ? key : "", params);
    }

    function notifyAuthState() {
      onAuthStateChange({
        ready: authReady,
        signedIn: Boolean(currentUser),
        hasProfile: Boolean(currentUser && currentProfile && currentProfile.username),
        username: currentProfile ? currentProfile.username : ""
      });
    }

    function handleFirestoreError(error, operationType, path) {
      const auth = firebaseCtx ? firebaseCtx.auth : null;
      const errInfo = {
        error: error instanceof Error ? error.message : String(error),
        operationType,
        path,
        authInfo: {
          userId: auth && auth.currentUser ? auth.currentUser.uid : null,
          email: auth && auth.currentUser ? auth.currentUser.email : null,
          emailVerified: auth && auth.currentUser ? auth.currentUser.emailVerified : null,
          isAnonymous: auth && auth.currentUser ? auth.currentUser.isAnonymous : null,
          tenantId: auth && auth.currentUser ? auth.currentUser.tenantId : null,
          providerInfo:
            auth && auth.currentUser && Array.isArray(auth.currentUser.providerData)
              ? auth.currentUser.providerData.map(p => ({
                providerId: p.providerId,
                email: p.email
              }))
              : []
        }
      };
      console.error("Firestore Error: ", JSON.stringify(errInfo));
      throw new Error(JSON.stringify(errInfo));
    }

    async function ensureBuiltInAvatars() {
      if (builtInAvatarsLoaded) return builtInAvatars;
      builtInAvatarsLoaded = true;
      try {
        const resp = await fetch("/api/avatars", { cache: "no-store" });
        if (resp.ok) {
          const data = await resp.json();
          if (data && Array.isArray(data.avatars)) {
            builtInAvatars = data.avatars;
          }
        }
      } catch (_) {
        builtInAvatars = [];
      }
      return builtInAvatars;
    }

    async function ensureFirebase() {
      if (firebaseCtx) return firebaseCtx;
      if (firebaseCtxPromise) return firebaseCtxPromise;

      firebaseCtxPromise = (async () => {
        const cfgResp = await fetch("/firebase-applet-config.json", { cache: "no-store" });
        if (!cfgResp.ok) {
          throw new Error("Unable to load Firebase configuration");
        }
        const cfg = await cfgResp.json();

        const [appMod, authMod, fsMod] = await Promise.all([
          import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-app.js`),
          import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-auth.js`),
          import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-firestore.js`)
        ]);

        const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(cfg);
        const auth = authMod.getAuth(app);
        const db = fsMod.getFirestore(app, cfg.firestoreDatabaseId);

        // Required connection verification
        try {
          await fsMod.getDocFromServer(fsMod.doc(db, "test", "connection"));
        } catch (err) {
          if (err instanceof Error && err.message.includes("the client is offline")) {
            console.error("Please check your Firebase configuration.");
          }
        }

        const ctx = { app, auth, db, authMod, fsMod };
        firebaseCtx = ctx;

        let lastAuthUid = null;

        authMod.onAuthStateChanged(auth, async (user) => {
          const nextUid = user ? user.uid : null;
          const accountChanged = nextUid !== lastAuthUid;
          lastAuthUid = nextUid;

          currentUser = user || null;
          googlePhotoFailed = false;
          authReady = true;

          if (accountChanged) {
            if (availabilityTimer) {
              clearTimeout(availabilityTimer);
              availabilityTimer = null;
            }
            availabilitySeq++;
            availabilityState = "idle";
            availabilityMessageKey = "";
            clearSuggestions();
            clearErrors();
            draftUsername = "";
            draftUsernameKey = "";
            draftReservationId = "";
            draftAvatarType = "initials";
            draftAvatarValue = "";
            draftAvatarColor = nextUid ? pickDefaultAvatarColor(nextUid) : INITIALS_COLORS[0];
          }

          if (!currentUser) {
            currentProfile = null;
            closeAccountMenu();
            if (modalOpen && modalMode !== "providers") {
              closeModal();
            }
            renderAll();
            notifyAuthState();
            return;
          }

          await loadUserProfile(currentUser.uid);
          // Guard against rapid account switches overwriting newer auth state
          if (!currentUser || currentUser.uid !== nextUid) return;

          if (currentProfile && currentProfile.username) {
            onPreferencesLoaded({
              theme: currentProfile.theme,
              language: currentProfile.language
            });
            if (modalOpen && (accountChanged || modalMode === "providers" || modalMode === "signup-username" || modalMode === "signup-avatar")) {
              closeModal();
            }
          } else {
            draftAvatarColor = pickDefaultAvatarColor(currentUser.uid);
            openModal("signup-username");
          }

          renderAll();
          notifyAuthState();
        });

        return ctx;
      })().catch((err) => {
        firebaseCtxPromise = null;
        throw err;
      });

      return firebaseCtxPromise;
    }

    async function loadUserProfile(uid) {
      const { db, fsMod } = firebaseCtx;
      const path = `users/${uid}`;
      try {
        const snap = await fsMod.getDoc(fsMod.doc(db, "users", uid));
        currentProfile = snap.exists() ? snap.data() : null;
      } catch (err) {
        currentProfile = null;
        handleFirestoreError(err, OperationType.GET, path);
      }
    }

    function getCooldownInfo(profile) {
      if (!profile) return { eligible: true, isFree: true, nextDate: null };
      const count = typeof profile.usernameChangeCount === "number" ? profile.usernameChangeCount : 0;
      if (count === 0) {
        return { eligible: true, isFree: true, nextDate: null };
      }
      const lastDate = timestampToDate(profile.lastUsernameChangedAt);
      if (!lastDate) {
        return { eligible: true, isFree: false, nextDate: null };
      }
      const nextDate = new Date(lastDate.getTime() + COOLDOWN_MS);
      return {
        eligible: Date.now() >= nextDate.getTime(),
        isFree: false,
        nextDate
      };
    }

    function renderAvatarInto(slotEl, avatarSpec, username, sizePx) {
      if (!slotEl) return;
      slotEl.innerHTML = "";
      const safeColor = avatarSpec && /^#[0-9a-fA-F]{6}$/.test(avatarSpec.color || "")
        ? avatarSpec.color
        : pickDefaultAvatarColor(username || "lab");
      const initials = computeInitials(username);
      const type = avatarSpec ? avatarSpec.type : "initials";
      const value = avatarSpec ? avatarSpec.value : "";

      const renderInitials = () => {
        slotEl.innerHTML = "";
        const span = document.createElement("span");
        span.className = "avatar-initials-circle";
        span.style.backgroundColor = safeColor;
        if (sizePx) {
          span.style.width = `${sizePx}px`;
          span.style.height = `${sizePx}px`;
          span.style.fontSize = `${Math.max(12, Math.round(sizePx * 0.38))}px`;
        }
        span.textContent = initials;
        slotEl.appendChild(span);
      };

      if (type === "initials" || !value) {
        renderInitials();
        return;
      }

      const img = document.createElement("img");
      img.className = "avatar-photo-img";
      img.src = value;
      img.alt = "";
      img.referrerPolicy = "no-referrer";
      if (sizePx) {
        img.style.width = `${sizePx}px`;
        img.style.height = `${sizePx}px`;
      }
      img.addEventListener("error", () => {
        if (type === "google") {
          googlePhotoFailed = true;
        }
        renderInitials();
      }, { once: true });
      slotEl.appendChild(img);
    }

    function getActiveAvatarSpec() {
      if (!currentProfile) {
        return { type: "initials", value: "", color: INITIALS_COLORS[0] };
      }
      return {
        type: currentProfile.avatarType || "initials",
        value: currentProfile.avatarValue || "",
        color: currentProfile.avatarColor || pickDefaultAvatarColor(currentProfile.username)
      };
    }

    function renderHeader() {
      if (!authHeaderWrap) return;
      const signedInReady = Boolean(currentUser && currentProfile && currentProfile.username);
      if (authSignInBtn) {
        authSignInBtn.hidden = signedInReady;
        authSignInBtn.disabled = false;
        authSignInBtn.removeAttribute("aria-disabled");
        authSignInBtn.removeAttribute("title");
        authSignInBtn.textContent = t("ui.signIn");
      }
      if (authAvatarBtn) {
        authAvatarBtn.hidden = !signedInReady;
        if (signedInReady) {
          authAvatarBtn.setAttribute("aria-label", formatMsg("ui.authAccountMenuAria", { username: currentProfile.username }));
          authAvatarBtn.title = currentProfile.username;
          renderAvatarInto(authHeaderAvatarSlot, getActiveAvatarSpec(), currentProfile.username, 34);
        }
      }
      if (signedInReady) {
        renderAvatarInto(authMenuAvatarSlot, getActiveAvatarSpec(), currentProfile.username, 38);
        if (authMenuUsername) authMenuUsername.textContent = currentProfile.username;
        if (authMenuProfileBtn) authMenuProfileBtn.textContent = t("ui.profile");
        if (authMenuSwitchAccountBtn) authMenuSwitchAccountBtn.textContent = t("ui.switchAccount");
        if (authMenuSignOutBtn) authMenuSignOutBtn.textContent = t("ui.signOut");
      }
    }

    function renderUsernameStatus() {
      if (!authUsernameStatus) return;
      authUsernameStatus.className = "auth-username-status";
      if (availabilityState === "idle") {
        authUsernameStatus.textContent = "";
        return;
      }
      if (availabilityState === "checking") {
        authUsernameStatus.classList.add("is-checking");
        authUsernameStatus.textContent = `⋯ ${t("ui.usernameChecking")}`;
      } else if (availabilityState === "available") {
        authUsernameStatus.classList.add("is-ok");
        authUsernameStatus.textContent = `✓ ${t("ui.usernameAvailable")}`;
      } else if (availabilityState === "current") {
        authUsernameStatus.classList.add("is-muted");
        authUsernameStatus.textContent = t("ui.usernameCurrent");
      } else if (availabilityState === "taken") {
        authUsernameStatus.classList.add("is-err");
        authUsernameStatus.textContent = `✕ ${t("ui.usernameTaken")}`;
      } else if (availabilityState === "invalid") {
        authUsernameStatus.classList.add("is-err");
        authUsernameStatus.textContent = `✕ ${t(availabilityMessageKey || "ui.usernameRuleChars")}`;
      }
    }

    function clearSuggestions() {
      if (authSuggestionsWrap) authSuggestionsWrap.hidden = true;
      if (authSuggestionsList) authSuggestionsList.innerHTML = "";
    }

    function renderSuggestions(suggestions, loading) {
      if (!authSuggestionsWrap || !authSuggestionsList || !authSuggestionsLabel) return;
      if (loading) {
        authSuggestionsWrap.hidden = false;
        authSuggestionsLabel.textContent = t("ui.usernameSuggestionsLoading");
        authSuggestionsList.innerHTML = "";
        return;
      }
      if (!suggestions || suggestions.length === 0) {
        clearSuggestions();
        return;
      }
      authSuggestionsWrap.hidden = false;
      authSuggestionsLabel.textContent = t("ui.usernameSuggestionsLabel");
      authSuggestionsList.innerHTML = "";
      suggestions.forEach(item => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "auth-suggestion-btn";
        btn.textContent = item.value;
        btn.addEventListener("click", () => {
          if (authUsernameInput) {
            authUsernameInput.value = item.value;
          }
          clearSuggestions();
          draftUsername = item.value;
          draftUsernameKey = item.usernameKey;
          draftReservationId = item.reservationId;
          availabilityState = "available";
          availabilityMessageKey = "";
          renderUsernameStatus();
          updateUsernameSubmitState();
        });
        authSuggestionsList.appendChild(btn);
      });
    }

    function updateUsernameSubmitState() {
      if (!authUsernameSubmitBtn) return;
      const isEdit = modalMode === "edit-username";
      authUsernameSubmitBtn.textContent = busySave
        ? t("ui.avatarSaving")
        : (isEdit ? t("ui.profileEditUsernameSave") : t("ui.usernameNext"));
      authUsernameSubmitBtn.disabled = busySave || availabilityState !== "available";
      if (authUsernameSecondaryBtn) {
        authUsernameSecondaryBtn.textContent = isEdit ? t("ui.profileCancel") : t("ui.signOut");
      }
    }

    async function loadSuggestions(raw, seq) {
      if (!firebaseCtx) return;
      renderSuggestions([], true);
      const candidates = buildCandidateSuggestions(raw);
      const { db, fsMod } = firebaseCtx;
      const results = await Promise.all(
        candidates.map(async (cand) => {
          try {
            const snap = await fsMod.getDoc(fsMod.doc(db, "usernames", cand.reservationId));
            return snap.exists() ? null : cand;
          } catch (_) {
            return null;
          }
        })
      );
      if (seq !== availabilitySeq || availabilityState !== "taken") return;
      const available = results.filter(Boolean).slice(0, 5);
      renderSuggestions(available, false);
    }

    function scheduleAvailabilityCheck() {
      if (availabilityTimer) {
        clearTimeout(availabilityTimer);
        availabilityTimer = null;
      }
      setBannerError(authUsernameError, "");
      clearSuggestions();

      const raw = authUsernameInput ? authUsernameInput.value : "";
      const trimmed = raw.trim();
      if (!trimmed) {
        availabilityState = "idle";
        availabilityMessageKey = "";
        renderUsernameStatus();
        updateUsernameSubmitState();
        return;
      }

      const check = validateUsernameFormat(trimmed);
      if (!check.ok) {
        availabilityState = "invalid";
        availabilityMessageKey = check.key;
        renderUsernameStatus();
        updateUsernameSubmitState();
        return;
      }

      // Same exact string as current username
      if (modalMode === "edit-username" && currentProfile && check.value === currentProfile.username) {
        availabilityState = "current";
        availabilityMessageKey = "";
        renderUsernameStatus();
        updateUsernameSubmitState();
        return;
      }

      // Same normalized key owned by this user (case/accent/space-dot-underscore variant tweak)
      if (modalMode === "edit-username" && currentProfile && check.usernameKey === currentProfile.usernameKey) {
        draftUsername = check.value;
        draftUsernameKey = check.usernameKey;
        draftReservationId = check.reservationId;
        availabilityState = "available";
        availabilityMessageKey = "";
        renderUsernameStatus();
        updateUsernameSubmitState();
        return;
      }

      availabilityState = "checking";
      availabilityMessageKey = "";
      renderUsernameStatus();
      updateUsernameSubmitState();

      const seq = ++availabilitySeq;
      availabilityTimer = setTimeout(async () => {
        try {
          const { db, fsMod } = await ensureFirebase();
          const snap = await fsMod.getDoc(fsMod.doc(db, "usernames", check.reservationId));
          if (seq !== availabilitySeq) return;
          const takenByOther = snap.exists() && snap.data().uid !== (currentUser ? currentUser.uid : "");
          if (takenByOther) {
            availabilityState = "taken";
            renderUsernameStatus();
            updateUsernameSubmitState();
            loadSuggestions(check.value, seq);
          } else {
            draftUsername = check.value;
            draftUsernameKey = check.usernameKey;
            draftReservationId = check.reservationId;
            availabilityState = "available";
            renderUsernameStatus();
            updateUsernameSubmitState();
          }
        } catch (err) {
          if (seq !== availabilitySeq) return;
          availabilityState = "idle";
          renderUsernameStatus();
          updateUsernameSubmitState();
          showError("username", "ui.authErrSaveFailed");
          handleFirestoreError(err, OperationType.GET, `usernames/${check.reservationId}`);
        }
      }, 320);
    }

    function renderAvatarGrid() {
      if (!authAvatarGrid) return;
      authAvatarGrid.innerHTML = "";

      const previewUsername = modalMode === "edit-avatar" && currentProfile
        ? currentProfile.username
        : (draftUsername || "Lab");

      const makeTile = (key, label, isSelected, renderThumb, onClick) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "avatar-choice-tile" + (isSelected ? " selected" : "");
        btn.setAttribute("aria-pressed", String(isSelected));
        btn.dataset.avatarKey = key;

        const thumbWrap = document.createElement("span");
        thumbWrap.className = "avatar-choice-thumb";
        renderThumb(thumbWrap);

        const caption = document.createElement("span");
        caption.className = "avatar-choice-label";
        caption.textContent = label;

        btn.appendChild(thumbWrap);
        btn.appendChild(caption);
        btn.addEventListener("click", onClick);
        return btn;
      };

      // 1. Initials (no picture)
      authAvatarGrid.appendChild(
        makeTile(
          "initials",
          t("ui.avatarOptionInitials"),
          draftAvatarType === "initials",
          (el) => renderAvatarInto(el, { type: "initials", value: "", color: draftAvatarColor }, previewUsername, 52),
          () => {
            draftAvatarType = "initials";
            draftAvatarValue = "";
            renderAvatarGrid();
          }
        )
      );

      // 2. Google photo (if available)
      const googleUrl = currentUser && isValidHttpsUrl(currentUser.photoURL) && !googlePhotoFailed
        ? currentUser.photoURL
        : "";
      if (googleUrl) {
        authAvatarGrid.appendChild(
          makeTile(
            "google",
            t("ui.avatarOptionGoogle"),
            draftAvatarType === "google",
            (el) => renderAvatarInto(el, { type: "google", value: googleUrl, color: draftAvatarColor }, previewUsername, 52),
            () => {
              draftAvatarType = "google";
              draftAvatarValue = googleUrl;
              renderAvatarGrid();
            }
          )
        );
      }

      // 3. Built-in preset avatars (auto-discovered from /api/avatars)
      builtInAvatars.forEach(item => {
        authAvatarGrid.appendChild(
          makeTile(
            `builtin:${item.filename}`,
            item.label,
            draftAvatarType === "builtin" && draftAvatarValue === item.url,
            (el) => renderAvatarInto(el, { type: "builtin", value: item.url, color: draftAvatarColor }, previewUsername, 52),
            () => {
              draftAvatarType = "builtin";
              draftAvatarValue = item.url;
              renderAvatarGrid();
            }
          )
        );
      });

      // 4. Custom uploaded picture (shown as selected tile once cropped)
      if (draftAvatarType === "custom" && draftAvatarValue) {
        authAvatarGrid.appendChild(
          makeTile(
            "custom",
            t("ui.avatarCropTitle"),
            true,
            (el) => renderAvatarInto(el, { type: "custom", value: draftAvatarValue, color: draftAvatarColor }, previewUsername, 52),
            () => {
              if (authAvatarFileInput) authAvatarFileInput.click();
            }
          )
        );
      }

      // Color swatch row shown when Initials is selected
      if (authInitialsColorWrap && authInitialsSwatches) {
        authInitialsColorWrap.hidden = draftAvatarType !== "initials";
        if (draftAvatarType === "initials") {
          authInitialsSwatches.innerHTML = "";
          INITIALS_COLORS.forEach(hex => {
            const swatch = document.createElement("button");
            swatch.type = "button";
            swatch.className = "avatar-color-swatch" + (draftAvatarColor.toLowerCase() === hex.toLowerCase() ? " active" : "");
            swatch.style.backgroundColor = hex;
            swatch.setAttribute("aria-label", formatMsg("ui.avatarColorAria", { hex }));
            swatch.setAttribute("aria-pressed", String(draftAvatarColor.toLowerCase() === hex.toLowerCase()));
            swatch.addEventListener("click", () => {
              draftAvatarColor = hex;
              renderAvatarGrid();
            });
            authInitialsSwatches.appendChild(swatch);
          });
        }
      }

      if (authAvatarBackBtn) {
        authAvatarBackBtn.textContent = modalMode === "edit-avatar" ? t("ui.profileCancel") : t("ui.avatarBack");
      }
      if (authAvatarSaveBtn) {
        authAvatarSaveBtn.textContent = busySave
          ? t("ui.avatarSaving")
          : (modalMode === "edit-avatar" ? t("ui.profileEditAvatarSave") : t("ui.avatarFinish"));
        authAvatarSaveBtn.disabled = busySave;
      }
    }

    function renderProfileView() {
      if (!currentProfile) return;
      renderAvatarInto(authProfileAvatarSlot, getActiveAvatarSpec(), currentProfile.username, 68);
      if (authProfileUsername) authProfileUsername.textContent = currentProfile.username;

      const cooldown = getCooldownInfo(currentProfile);
      if (authProfileChangeNameBtn) {
        authProfileChangeNameBtn.textContent = t("ui.profileChangeUsernameBtn");
        authProfileChangeNameBtn.disabled = !cooldown.eligible;
      }
      if (authProfileChangePicBtn) {
        authProfileChangePicBtn.textContent = t("ui.profileChangePictureBtn");
      }
      if (authProfileCooldownNote) {
        authProfileCooldownNote.textContent = cooldown.isFree
          ? t("ui.profileCooldownFree")
          : (cooldown.eligible
            ? ""
            : formatMsg("ui.profileCooldownNext", { date: formatLocalizedDate(cooldown.nextDate) }));
        authProfileCooldownNote.hidden = !authProfileCooldownNote.textContent;
      }
      if (authProfileMemberSince) {
        authProfileMemberSince.textContent = formatLocalizedDate(timestampToDate(currentProfile.createdAt));
      }
      if (authProfilePrefsValue) {
        const themeLabel = currentProfile.theme === "light" ? t("ui.themeLight") : t("ui.themeDark");
        const langLabel = currentProfile.language === "hu" ? "Magyar" : "English";
        authProfilePrefsValue.textContent = formatMsg("ui.profilePreferencesValue", {
          theme: themeLabel,
          lang: langLabel
        });
      }
    }

    function renderModal() {
      if (!authModalBackdrop) return;
      authModalBackdrop.hidden = !modalOpen;
      if (!modalOpen) return;

      if (authProviderView) authProviderView.hidden = modalMode !== "providers";
      if (authUsernameView) authUsernameView.hidden = !(modalMode === "signup-username" || modalMode === "edit-username");
      if (authAvatarView) authAvatarView.hidden = !(modalMode === "signup-avatar" || modalMode === "edit-avatar");
      if (authCropView) authCropView.hidden = modalMode !== "crop";
      if (authProfileView) authProfileView.hidden = modalMode !== "profile";

      if (authModalCloseBtn) {
        const hideClose = modalMode === "signup-username" || modalMode === "signup-avatar";
        authModalCloseBtn.hidden = hideClose;
      }

      if (modalMode === "providers") {
        if (authModalTitle) authModalTitle.textContent = t("ui.authModalTitle");
        if (authGoogleBtn) authGoogleBtn.disabled = busySignIn;
        if (authGoogleBtnText) {
          authGoogleBtnText.textContent = busySignIn ? t("ui.authSigningIn") : t("ui.continueWithGoogle");
        }
      } else if (modalMode === "signup-username" || modalMode === "edit-username") {
        const isEdit = modalMode === "edit-username";
        if (authModalTitle) {
          authModalTitle.textContent = isEdit ? t("ui.profileEditUsernameTitle") : t("ui.onboardingUsernameTitle");
        }
        if (authUsernameSubtitle) {
          authUsernameSubtitle.hidden = isEdit;
          authUsernameSubtitle.textContent = t("ui.onboardingUsernameSubtitle");
        }
        renderUsernameStatus();
        updateUsernameSubmitState();
      } else if (modalMode === "signup-avatar" || modalMode === "edit-avatar") {
        const isEdit = modalMode === "edit-avatar";
        if (authModalTitle) {
          authModalTitle.textContent = isEdit ? t("ui.profileEditAvatarTitle") : t("ui.onboardingAvatarTitle");
        }
        if (authAvatarSubtitle) {
          authAvatarSubtitle.textContent = t("ui.onboardingAvatarSubtitle");
        }
        renderAvatarGrid();
      } else if (modalMode === "crop") {
        if (authModalTitle) authModalTitle.textContent = t("ui.avatarCropTitle");
        drawCropPreview();
      } else if (modalMode === "profile") {
        if (authModalTitle) authModalTitle.textContent = t("ui.profileTitle");
        renderProfileView();
      }

      if (lastErrorState) {
        showError(lastErrorState.view, lastErrorState.key, lastErrorState.params);
      }
    }

    function renderAll() {
      renderHeader();
      renderModal();
    }

    function openModal(mode) {
      closeAccountMenu();
      clearErrors();
      modalMode = mode;
      modalOpen = true;

      if (mode === "signup-username") {
        if (authUsernameInput) {
          authUsernameInput.value = draftUsername;
          setTimeout(() => authUsernameInput.focus(), 40);
        }
        scheduleAvailabilityCheck();
      } else if (mode === "edit-username") {
        if (authUsernameInput) {
          authUsernameInput.value = currentProfile ? currentProfile.username : "";
          setTimeout(() => {
            authUsernameInput.focus();
            authUsernameInput.select();
          }, 40);
        }
        scheduleAvailabilityCheck();
      } else if (mode === "signup-avatar" || mode === "edit-avatar") {
        ensureBuiltInAvatars().then(() => {
          if (modalOpen && (modalMode === "signup-avatar" || modalMode === "edit-avatar")) {
            renderAvatarGrid();
          }
        });
      }

      renderModal();
    }

    function closeModal() {
      if (availabilityTimer) {
        clearTimeout(availabilityTimer);
        availabilityTimer = null;
      }
      modalOpen = false;
      clearErrors();
      clearSuggestions();
      renderModal();
    }

    function closeAccountMenu() {
      menuOpen = false;
      if (authAccountMenu) authAccountMenu.hidden = true;
      if (authAvatarBtn) authAvatarBtn.setAttribute("aria-expanded", "false");
    }

    function toggleAccountMenu() {
      menuOpen = !menuOpen;
      if (authAccountMenu) authAccountMenu.hidden = !menuOpen;
      if (authAvatarBtn) authAvatarBtn.setAttribute("aria-expanded", String(menuOpen));
    }

    // ─── Cropper ──────────────────────────────────────────────────────────────

    function clampCropOffsets() {
      if (!cropImage) return;
      const scale = cropBaseScale * cropZoom;
      const drawW = cropImage.naturalWidth * scale;
      const drawH = cropImage.naturalHeight * scale;
      const maxX = Math.max(0, (drawW - CROP_PREVIEW_SIZE) / 2);
      const maxY = Math.max(0, (drawH - CROP_PREVIEW_SIZE) / 2);
      cropOffsetX = Math.max(-maxX, Math.min(maxX, cropOffsetX));
      cropOffsetY = Math.max(-maxY, Math.min(maxY, cropOffsetY));
    }

    function drawCropPreview() {
      if (!authCropCanvas || !cropImage) return;
      const ctx = authCropCanvas.getContext("2d");
      if (!ctx) return;
      const dpr = window.devicePixelRatio || 1;
      if (authCropCanvas.width !== CROP_PREVIEW_SIZE * dpr || authCropCanvas.height !== CROP_PREVIEW_SIZE * dpr) {
        authCropCanvas.width = CROP_PREVIEW_SIZE * dpr;
        authCropCanvas.height = CROP_PREVIEW_SIZE * dpr;
        authCropCanvas.style.width = `${CROP_PREVIEW_SIZE}px`;
        authCropCanvas.style.height = `${CROP_PREVIEW_SIZE}px`;
      }
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, CROP_PREVIEW_SIZE, CROP_PREVIEW_SIZE);

      clampCropOffsets();
      const scale = cropBaseScale * cropZoom;
      const drawW = cropImage.naturalWidth * scale;
      const drawH = cropImage.naturalHeight * scale;
      const x = (CROP_PREVIEW_SIZE - drawW) / 2 + cropOffsetX;
      const y = (CROP_PREVIEW_SIZE - drawH) / 2 + cropOffsetY;
      ctx.drawImage(cropImage, x, y, drawW, drawH);

      // Circular mask overlay
      ctx.fillStyle = "rgba(6, 9, 25, 0.56)";
      ctx.beginPath();
      ctx.rect(0, 0, CROP_PREVIEW_SIZE, CROP_PREVIEW_SIZE);
      ctx.arc(CROP_PREVIEW_SIZE / 2, CROP_PREVIEW_SIZE / 2, CROP_PREVIEW_SIZE / 2 - 6, 0, Math.PI * 2, true);
      ctx.fill("evenodd");
      ctx.strokeStyle = "rgba(255, 255, 255, 0.78)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(CROP_PREVIEW_SIZE / 2, CROP_PREVIEW_SIZE / 2, CROP_PREVIEW_SIZE / 2 - 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    function exportCroppedDataUrl() {
      if (!cropImage) return "";
      const out = document.createElement("canvas");
      out.width = CROP_OUTPUT_SIZE;
      out.height = CROP_OUTPUT_SIZE;
      const ctx = out.getContext("2d");
      if (!ctx) return "";

      clampCropOffsets();
      const ratio = CROP_OUTPUT_SIZE / CROP_PREVIEW_SIZE;
      const scale = cropBaseScale * cropZoom * ratio;
      const drawW = cropImage.naturalWidth * scale;
      const drawH = cropImage.naturalHeight * scale;
      const x = (CROP_OUTPUT_SIZE - drawW) / 2 + cropOffsetX * ratio;
      const y = (CROP_OUTPUT_SIZE - drawH) / 2 + cropOffsetY * ratio;
      ctx.fillStyle = "#111827";
      ctx.fillRect(0, 0, CROP_OUTPUT_SIZE, CROP_OUTPUT_SIZE);
      ctx.drawImage(cropImage, x, y, drawW, drawH);

      const mimes = ["image/webp", "image/jpeg"];
      const qualities = [0.85, 0.72, 0.58, 0.45, 0.34];
      for (const mime of mimes) {
        for (const q of qualities) {
          const url = out.toDataURL(mime, q);
          if (url.startsWith(`data:${mime};base64,`) && url.length <= MAX_AVATAR_DATA_URL_LEN && dataUrlByteSize(url) <= MAX_AVATAR_RAW_BYTES) {
            return url;
          }
        }
      }
      return "";
    }

    function handleAvatarFileSelected(file) {
      if (!file || !file.type || !file.type.startsWith("image/")) {
        showError("avatar", "ui.authErrUploadInvalid");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          cropImage = img;
          const minDim = Math.min(img.naturalWidth, img.naturalHeight);
          cropBaseScale = CROP_PREVIEW_SIZE / Math.max(1, minDim);
          cropZoom = 1;
          cropOffsetX = 0;
          cropOffsetY = 0;
          if (authCropZoomInput) authCropZoomInput.value = "1";
          cropReturnMode = modalMode;
          openModal("crop");
        };
        img.onerror = () => {
          showError("avatar", "ui.authErrUploadInvalid");
        };
        img.src = String(reader.result || "");
      };
      reader.onerror = () => showError("avatar", "ui.authErrUploadInvalid");
      reader.readAsDataURL(file);
    }

    // ─── Actions ──────────────────────────────────────────────────────────────

    function createGoogleProvider(authMod) {
      const provider = new authMod.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      return provider;
    }

    async function handleGoogleSignIn() {
      if (busySignIn) return;
      clearErrors();
      busySignIn = true;
      renderModal();

      try {
        const ctx = firebaseCtx || await ensureFirebase();
        const provider = createGoogleProvider(ctx.authMod);
        await ctx.authMod.signInWithPopup(ctx.auth, provider);
      } catch (err) {
        const code = err && err.code ? err.code : "";
        if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
          showError("provider", "ui.authErrPopupClosed");
        } else if (code === "auth/popup-blocked") {
          showError("provider", "ui.authErrPopupBlocked");
        } else if (code === "auth/network-request-failed") {
          showError("provider", "ui.authErrNetwork");
        } else {
          showError("provider", "ui.authErrGeneric");
        }
      } finally {
        busySignIn = false;
        renderModal();
      }
    }

    async function handleSwitchAccount() {
      if (busySignIn) return;
      closeAccountMenu();
      clearErrors();
      busySignIn = true;

      try {
        // Call signInWithPopup synchronously when Firebase is already loaded so browsers keep the click gesture.
        const ctx = firebaseCtx || await ensureFirebase();
        const provider = createGoogleProvider(ctx.authMod);
        await ctx.authMod.signInWithPopup(ctx.auth, provider);
      } catch (err) {
        const code = err && err.code ? err.code : "";
        if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
          // User cancelled account switch; stay signed in to current account quietly.
          return;
        }
        if (code === "auth/popup-blocked") {
          openModal("providers");
          showError("provider", "ui.authErrPopupBlocked");
        } else if (code === "auth/network-request-failed") {
          openModal("providers");
          showError("provider", "ui.authErrNetwork");
        } else {
          openModal("providers");
          showError("provider", "ui.authErrGeneric");
        }
      } finally {
        busySignIn = false;
        renderModal();
      }
    }

    async function handleSignOut() {
      closeAccountMenu();
      try {
        const { auth, authMod } = await ensureFirebase();
        await authMod.signOut(auth);
      } catch (_) {
        // Ignore transient sign-out failure
      }
    }

    async function saveNewUserProfile() {
      if (busySave || !currentUser) return;
      const check = validateUsernameFormat(draftUsername);
      if (!check.ok) {
        openModal("signup-username");
        showError("username", check.key);
        return;
      }

      busySave = true;
      clearErrors();
      renderModal();

      const prefs = getCurrentPreferences();
      const theme = prefs.theme === "light" ? "light" : "dark";
      const language = prefs.language === "hu" ? "hu" : "en";

      const avatarType = draftAvatarType || "initials";
      let avatarValue = draftAvatarValue || "";
      if (avatarType === "initials") {
        avatarValue = "";
      }

      const { db, fsMod } = firebaseCtx;
      const userRef = fsMod.doc(db, "users", currentUser.uid);
      const resRef = fsMod.doc(db, "usernames", check.reservationId);

      try {
        await fsMod.runTransaction(db, async (tx) => {
          const existingRes = await tx.get(resRef);
          if (existingRes.exists()) {
            const err = new Error("USERNAME_TAKEN");
            err.code = "username-taken";
            throw err;
          }
          const now = fsMod.serverTimestamp();
          tx.set(resRef, {
            uid: currentUser.uid,
            username: check.value,
            usernameKey: check.usernameKey,
            providerId: "google.com",
            createdAt: now,
            updatedAt: now
          });
          tx.set(userRef, {
            uid: currentUser.uid,
            username: check.value,
            usernameKey: check.usernameKey,
            reservationId: check.reservationId,
            usernameChangeCount: 0,
            lastUsernameChangedAt: now,
            avatarType,
            avatarValue,
            avatarColor: draftAvatarColor,
            theme,
            language,
            providerId: "google.com",
            createdAt: now,
            updatedAt: now
          });
        });

        await loadUserProfile(currentUser.uid);
        busySave = false;
        closeModal();
        renderAll();
        notifyAuthState();
      } catch (err) {
        busySave = false;
        if (err && err.code === "username-taken") {
          openModal("signup-username");
          availabilityState = "taken";
          renderUsernameStatus();
          updateUsernameSubmitState();
          loadSuggestions(check.value, ++availabilitySeq);
          return;
        }
        showError("avatar", "ui.authErrSaveFailed");
        renderModal();
        handleFirestoreError(err, OperationType.WRITE, `users/${currentUser.uid}`);
      }
    }

    async function saveEditedAvatar() {
      if (busySave || !currentUser || !currentProfile) return;
      busySave = true;
      clearErrors();
      renderModal();

      const { db, fsMod } = firebaseCtx;
      const userRef = fsMod.doc(db, "users", currentUser.uid);
      const avatarType = draftAvatarType || "initials";
      const avatarValue = avatarType === "initials" ? "" : (draftAvatarValue || "");

      try {
        await fsMod.updateDoc(userRef, {
          avatarType,
          avatarValue,
          avatarColor: draftAvatarColor,
          updatedAt: fsMod.serverTimestamp()
        });
        await loadUserProfile(currentUser.uid);
        busySave = false;
        openModal("profile");
        renderHeader();
      } catch (err) {
        busySave = false;
        showError("avatar", "ui.authErrSaveFailed");
        renderModal();
        handleFirestoreError(err, OperationType.UPDATE, `users/${currentUser.uid}`);
      }
    }

    async function saveEditedUsername() {
      if (busySave || !currentUser || !currentProfile) return;
      const cooldown = getCooldownInfo(currentProfile);
      if (!cooldown.eligible) {
        showError("username", "ui.authErrCooldown", { date: formatLocalizedDate(cooldown.nextDate) });
        return;
      }

      const check = validateUsernameFormat(authUsernameInput ? authUsernameInput.value : "");
      if (!check.ok) {
        showError("username", check.key);
        return;
      }

      busySave = true;
      clearErrors();
      renderModal();

      const { db, fsMod } = firebaseCtx;
      const userRef = fsMod.doc(db, "users", currentUser.uid);
      const oldResId = currentProfile.reservationId;
      const sameKey = check.reservationId === oldResId;
      const newResRef = fsMod.doc(db, "usernames", check.reservationId);
      const oldResRef = fsMod.doc(db, "usernames", oldResId);

      try {
        await fsMod.runTransaction(db, async (tx) => {
          const now = fsMod.serverTimestamp();
          if (sameKey) {
            tx.update(newResRef, {
              username: check.value,
              updatedAt: now
            });
          } else {
            const targetSnap = await tx.get(newResRef);
            if (targetSnap.exists()) {
              const err = new Error("USERNAME_TAKEN");
              err.code = "username-taken";
              throw err;
            }
            tx.set(newResRef, {
              uid: currentUser.uid,
              username: check.value,
              usernameKey: check.usernameKey,
              providerId: "google.com",
              createdAt: now,
              updatedAt: now
            });
            tx.delete(oldResRef);
          }

          tx.update(userRef, {
            username: check.value,
            usernameKey: check.usernameKey,
            reservationId: check.reservationId,
            usernameChangeCount: (currentProfile.usernameChangeCount || 0) + 1,
            lastUsernameChangedAt: now,
            updatedAt: now
          });
        });

        await loadUserProfile(currentUser.uid);
        busySave = false;
        openModal("profile");
        renderHeader();
        notifyAuthState();
      } catch (err) {
        busySave = false;
        if (err && err.code === "username-taken") {
          availabilityState = "taken";
          renderUsernameStatus();
          updateUsernameSubmitState();
          loadSuggestions(check.value, ++availabilitySeq);
          return;
        }
        showError("username", "ui.authErrSaveFailed");
        renderModal();
        handleFirestoreError(err, OperationType.WRITE, `users/${currentUser.uid}`);
      }
    }

    async function syncPreference(key, value) {
      if (!firebaseCtx || !currentUser || !currentProfile) return;
      if (key !== "theme" && key !== "language") return;
      if (key === "theme" && value !== "light" && value !== "dark") return;
      if (key === "language" && value !== "en" && value !== "hu") return;
      if (currentProfile[key] === value) return;

      currentProfile = { ...currentProfile, [key]: value };
      const { db, fsMod } = firebaseCtx;
      try {
        await fsMod.updateDoc(fsMod.doc(db, "users", currentUser.uid), {
          [key]: value,
          updatedAt: fsMod.serverTimestamp()
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${currentUser.uid}`);
      }
    }

    // ─── Event Wiring ─────────────────────────────────────────────────────────

    if (authSignInBtn) {
      authSignInBtn.addEventListener("click", () => {
        openModal("providers");
      });
    }

    if (authAvatarBtn) {
      authAvatarBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleAccountMenu();
      });
    }

    if (authMenuProfileBtn) {
      authMenuProfileBtn.addEventListener("click", () => {
        openModal("profile");
      });
    }

    if (authMenuSwitchAccountBtn) {
      authMenuSwitchAccountBtn.addEventListener("click", handleSwitchAccount);
    }

    if (authMenuSignOutBtn) {
      authMenuSignOutBtn.addEventListener("click", handleSignOut);
    }

    document.addEventListener("click", (e) => {
      if (menuOpen && authHeaderWrap && !authHeaderWrap.contains(e.target)) {
        closeAccountMenu();
      }
    });

    if (authModalCloseBtn) {
      authModalCloseBtn.addEventListener("click", () => {
        if (modalMode === "edit-username" || modalMode === "edit-avatar" || modalMode === "crop") {
          openModal("profile");
        } else {
          closeModal();
        }
      });
    }

    if (authModalBackdrop) {
      authModalBackdrop.addEventListener("click", (e) => {
        if (e.target === authModalBackdrop && modalMode !== "signup-username" && modalMode !== "signup-avatar") {
          closeModal();
        }
      });
    }

    if (authGoogleBtn) {
      authGoogleBtn.addEventListener("click", handleGoogleSignIn);
    }

    if (authUsernameInput) {
      authUsernameInput.addEventListener("input", scheduleAvailabilityCheck);
    }

    if (authUsernameForm) {
      authUsernameForm.addEventListener("submit", (e) => {
        e.preventDefault();
        if (availabilityState !== "available" || busySave) return;
        if (modalMode === "edit-username") {
          saveEditedUsername();
        } else {
          openModal("signup-avatar");
        }
      });
    }

    if (authUsernameSecondaryBtn) {
      authUsernameSecondaryBtn.addEventListener("click", () => {
        if (modalMode === "edit-username") {
          openModal("profile");
        } else {
          handleSignOut();
        }
      });
    }

    if (authAvatarUploadBtn && authAvatarFileInput) {
      authAvatarUploadBtn.addEventListener("click", () => {
        authAvatarFileInput.value = "";
        authAvatarFileInput.click();
      });
      authAvatarFileInput.addEventListener("change", () => {
        const file = authAvatarFileInput.files && authAvatarFileInput.files[0];
        if (file) handleAvatarFileSelected(file);
      });
    }

    if (authAvatarBackBtn) {
      authAvatarBackBtn.addEventListener("click", () => {
        if (modalMode === "edit-avatar") {
          openModal("profile");
        } else {
          openModal("signup-username");
        }
      });
    }

    if (authAvatarSaveBtn) {
      authAvatarSaveBtn.addEventListener("click", () => {
        if (modalMode === "edit-avatar") {
          saveEditedAvatar();
        } else {
          saveNewUserProfile();
        }
      });
    }

    // Cropper interactions
    if (authCropZoomInput) {
      authCropZoomInput.addEventListener("input", () => {
        cropZoom = Math.max(1, Math.min(3, parseFloat(authCropZoomInput.value) || 1));
        drawCropPreview();
      });
    }

    if (authCropCanvas) {
      authCropCanvas.addEventListener("pointerdown", (e) => {
        cropDragging = true;
        cropDragStartX = e.clientX;
        cropDragStartY = e.clientY;
        cropDragOriginX = cropOffsetX;
        cropDragOriginY = cropOffsetY;
        authCropCanvas.setPointerCapture(e.pointerId);
      });
      authCropCanvas.addEventListener("pointermove", (e) => {
        if (!cropDragging) return;
        cropOffsetX = cropDragOriginX + (e.clientX - cropDragStartX);
        cropOffsetY = cropDragOriginY + (e.clientY - cropDragStartY);
        drawCropPreview();
      });
      const endDrag = () => {
        cropDragging = false;
      };
      authCropCanvas.addEventListener("pointerup", endDrag);
      authCropCanvas.addEventListener("pointercancel", endDrag);
    }

    if (authCropCancelBtn) {
      authCropCancelBtn.addEventListener("click", () => {
        openModal(cropReturnMode === "edit-avatar" ? "edit-avatar" : "signup-avatar");
      });
    }

    if (authCropApplyBtn) {
      authCropApplyBtn.addEventListener("click", () => {
        const dataUrl = exportCroppedDataUrl();
        if (!dataUrl) {
          showError("crop", "ui.authErrUploadTooLarge");
          return;
        }
        draftAvatarType = "custom";
        draftAvatarValue = dataUrl;
        openModal(cropReturnMode === "edit-avatar" ? "edit-avatar" : "signup-avatar");
      });
    }

    if (authProfileChangePicBtn) {
      authProfileChangePicBtn.addEventListener("click", () => {
        const spec = getActiveAvatarSpec();
        draftAvatarType = spec.type;
        draftAvatarValue = spec.value;
        draftAvatarColor = spec.color;
        openModal("edit-avatar");
      });
    }

    if (authProfileChangeNameBtn) {
      authProfileChangeNameBtn.addEventListener("click", () => {
        if (!currentProfile) return;
        const cooldown = getCooldownInfo(currentProfile);
        if (!cooldown.eligible) return;
        openModal("edit-username");
      });
    }

    // Boot header & silently restore existing Firebase session
    renderHeader();
    if (typeof window !== "undefined") {
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(() => ensureFirebase().catch(() => {}), { timeout: 1200 });
      } else {
        setTimeout(() => ensureFirebase().catch(() => {}), 300);
      }
    }

    return {
      isEnabled() {
        return true;
      },
      openSignIn() {
        if (currentUser && (!currentProfile || !currentProfile.username)) {
          openModal("signup-username");
        } else if (currentUser && currentProfile) {
          openModal("profile");
        } else {
          openModal("providers");
        }
      },
      openProfile() {
        if (currentUser && currentProfile) openModal("profile");
      },
      syncPreference,
      hasCompletedProfile() {
        return Boolean(currentUser && currentProfile && currentProfile.username);
      },
      isSignedIn() {
        return Boolean(currentUser);
      },
      handleEscape() {
        if (menuOpen) {
          closeAccountMenu();
          return true;
        }
        if (modalOpen) {
          if (modalMode === "edit-username" || modalMode === "edit-avatar" || modalMode === "crop") {
            openModal("profile");
            return true;
          }
          if (modalMode !== "signup-username" && modalMode !== "signup-avatar") {
            closeModal();
            return true;
          }
        }
        return false;
      },
      refreshLocale() {
        renderAll();
      }
    };
  }

  window.LabCore.auth = { AUTH_ENABLED, initAuthDrawer };
})();
