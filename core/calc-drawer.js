(function () {
  window.LabCore = window.LabCore || {};

  const MAX_HISTORY_ITEMS = 40;

  function initCalculatorDrawer() {
    const calcDrawer = document.getElementById("calculatorDrawer");
    const calcInput = document.getElementById("calcInput");
    const calcResult = document.getElementById("calcResult");
    const calcHistory = document.getElementById("calcHistory");
    const calcToggleBtn = document.getElementById("calcToggleBtn");
    const closeCalcBtn = document.getElementById("closeCalcBtn");
    const { utils } = window.LabCore;

    const historyExprs = [];
    let historyCursor = -1;
    let draftBeforeHistory = "";
    let lastFormattedResult = "0";
    let copyTimerId = null;

    function isOpen() {
      return Boolean(calcDrawer && !calcDrawer.classList.contains("hidden"));
    }

    function syncToggleBtn(opened) {
      if (!calcToggleBtn) return;
      calcToggleBtn.setAttribute("aria-expanded", String(opened));
      calcToggleBtn.classList.toggle("active", opened);
    }

    function open() {
      if (!calcDrawer) return;
      if (typeof utils.ensureMathJs === "function") {
        utils.ensureMathJs().catch(() => {});
      }
      calcDrawer.classList.remove("hidden");
      syncToggleBtn(true);
      if (calcInput) {
        calcInput.focus();
        const len = calcInput.value.length;
        calcInput.setSelectionRange(len, len);
      }
    }

    function close() {
      if (!calcDrawer) return;
      const hadFocus = calcDrawer.contains(document.activeElement);
      calcDrawer.classList.add("hidden");
      syncToggleBtn(false);
      if (hadFocus && calcToggleBtn) {
        calcToggleBtn.focus();
      }
    }

    function toggle() {
      if (isOpen()) close();
      else open();
    }

    function insertToken(token) {
      if (!calcInput) return;
      const val = calcInput.value;
      const start = typeof calcInput.selectionStart === "number" ? calcInput.selectionStart : val.length;
      const end = typeof calcInput.selectionEnd === "number" ? calcInput.selectionEnd : val.length;
      const selected = val.slice(start, end);

      let insertion = token;
      let nextCaret = start + token.length;

      if (token.endsWith("(, )")) {
        const prefix = token.slice(0, -4);
        if (selected) {
          insertion = `${prefix}(${selected}, )`;
          nextCaret = start + insertion.length - 1;
        } else {
          nextCaret = start + prefix.length + 1;
        }
      } else if (token.endsWith("(") && selected) {
        insertion = `${token}${selected})`;
        nextCaret = start + insertion.length;
      }

      calcInput.value = val.slice(0, start) + insertion + val.slice(end);
      calcInput.focus();
      calcInput.setSelectionRange(nextCaret, nextCaret);
    }

    function backspaceInput() {
      if (!calcInput) return;
      const val = calcInput.value;
      const start = typeof calcInput.selectionStart === "number" ? calcInput.selectionStart : val.length;
      const end = typeof calcInput.selectionEnd === "number" ? calcInput.selectionEnd : val.length;
      if (start !== end) {
        calcInput.value = val.slice(0, start) + val.slice(end);
        calcInput.setSelectionRange(start, start);
      } else if (start > 0) {
        calcInput.value = val.slice(0, start - 1) + val.slice(end);
        calcInput.setSelectionRange(start - 1, start - 1);
      }
      calcInput.focus();
    }

    function copyResult() {
      if (!calcResult || calcResult.dataset.isError === "true" || !lastFormattedResult) return;
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== "function") return;
      navigator.clipboard.writeText(lastFormattedResult).then(() => {
        if (!calcResult || calcResult.dataset.isError === "true") return;
        if (copyTimerId) clearTimeout(copyTimerId);
        calcResult.textContent = `= ${lastFormattedResult} (${utils.t("ui.calcCopied")})`;
        calcResult.classList.add("copied");
        copyTimerId = setTimeout(() => {
          copyTimerId = null;
          if (calcResult && calcResult.dataset.isError !== "true") {
            calcResult.textContent = `= ${lastFormattedResult}`;
            calcResult.classList.remove("copied");
          }
        }, 1200);
      }).catch(() => {});
    }

    async function evaluateCalc() {
      if (!calcInput || !calcResult) return;
      const expr = calcInput.value.trim();
      if (!expr) return;
      try {
        if (!window.math || typeof window.math.evaluate !== "function") {
          if (typeof utils.ensureMathJs === "function") {
            await utils.ensureMathJs();
          }
          if (!window.math || typeof window.math.evaluate !== "function") {
            throw new Error("mathjs unavailable");
          }
        }
        let res = window.math.evaluate(expr);
        if (res && typeof res === "object" && Array.isArray(res.entries)) {
          if (res.entries.length === 0) {
            throw new Error("Empty result");
          }
          res = res.entries[res.entries.length - 1];
        }
        if (res === undefined || res === null) {
          throw new Error("Empty result");
        }
        let formatted;
        if (typeof res === "number") {
          if (!Number.isFinite(res)) {
            throw new Error("Non-finite result");
          }
          const clean = Number(res.toPrecision(10));
          formatted = (Object.is(clean, -0) ? 0 : clean).toString();
        } else {
          formatted = String(res).trim();
          if (!formatted || formatted === "NaN" || formatted === "Infinity" || formatted === "-Infinity") {
            throw new Error("Non-finite result");
          }
        }
        lastFormattedResult = formatted;
        if (copyTimerId) {
          clearTimeout(copyTimerId);
          copyTimerId = null;
        }
        calcResult.classList.remove("copied");
        calcResult.dataset.isError = "false";
        calcResult.textContent = `= ${formatted}`;
        if (historyExprs[historyExprs.length - 1] !== expr) {
          historyExprs.push(expr);
          if (historyExprs.length > MAX_HISTORY_ITEMS) {
            historyExprs.shift();
          }
        }
        historyCursor = -1;
        draftBeforeHistory = "";
        if (calcHistory) {
          const entry = document.createElement("div");
          entry.className = "calc-history-item";
          entry.textContent = `${expr} = ${formatted}`;
          entry.title = expr;
          entry.addEventListener("click", () => {
            calcInput.value = expr;
            calcInput.focus();
            const len = calcInput.value.length;
            calcInput.setSelectionRange(len, len);
          });
          calcHistory.appendChild(entry);
          while (calcHistory.children.length > MAX_HISTORY_ITEMS) {
            calcHistory.removeChild(calcHistory.firstChild);
          }
          calcHistory.scrollTop = calcHistory.scrollHeight;
        }
      } catch (_) {
        calcResult.classList.remove("copied");
        calcResult.dataset.isError = "true";
        calcResult.textContent = utils.t("ui.calcError");
      }
    }

    function refreshLocale() {
      if (calcResult && calcResult.dataset.isError === "true") {
        calcResult.textContent = utils.t("ui.calcError");
      }
    }

    if (calcToggleBtn) calcToggleBtn.addEventListener("click", toggle);
    if (closeCalcBtn) closeCalcBtn.addEventListener("click", close);

    if (calcResult) {
      calcResult.addEventListener("click", copyResult);
      calcResult.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          copyResult();
        }
      });
    }

    if (calcInput) {
      calcInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          evaluateCalc();
          return;
        }
        if (e.key === "ArrowUp" && historyExprs.length > 0) {
          e.preventDefault();
          if (historyCursor === -1) {
            draftBeforeHistory = calcInput.value;
            historyCursor = historyExprs.length - 1;
          } else if (historyCursor > 0) {
            historyCursor -= 1;
          }
          calcInput.value = historyExprs[historyCursor];
          const len = calcInput.value.length;
          calcInput.setSelectionRange(len, len);
          return;
        }
        if (e.key === "ArrowDown" && historyCursor !== -1) {
          e.preventDefault();
          if (historyCursor < historyExprs.length - 1) {
            historyCursor += 1;
            calcInput.value = historyExprs[historyCursor];
          } else {
            historyCursor = -1;
            calcInput.value = draftBeforeHistory;
          }
          const len = calcInput.value.length;
          calcInput.setSelectionRange(len, len);
        }
      });
    }

    document.querySelectorAll(".calc-keypad button").forEach(btn => {
      btn.addEventListener("click", () => {
        const action = btn.dataset.action;
        const insert = btn.dataset.insert;
        if (action === "clear") {
          if (calcInput) {
            calcInput.value = "";
            calcInput.focus();
          }
          historyCursor = -1;
          lastFormattedResult = "0";
          if (calcResult) {
            calcResult.classList.remove("copied");
            calcResult.dataset.isError = "false";
            calcResult.textContent = "= 0";
          }
        } else if (action === "backspace") {
          backspaceInput();
        } else if (action === "eval") {
          evaluateCalc();
        } else if (insert && calcInput) {
          insertToken(insert);
        }
      });
    });

    return { open, close, toggle, isOpen, refreshLocale };
  }

  window.LabCore.calc = { init: initCalculatorDrawer };
})();
