/**
 * Velore Auto — site scripts
 */
(function () {
  "use strict";

  document.documentElement.classList.add("js-ready");

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function parsePercent(value) {
    var n = parseFloat(String(value || "").replace("%", "").trim());
    return Number.isNaN(n) ? NaN : n;
  }

  function initCompare(root) {
    var viewport = root.querySelector(".compare__viewport");
    var handle = root.querySelector("[data-compare-handle]");
    if (!viewport || !handle) return;

    var dragging = false;
    var activePointerId = null;
    var captureEl = null;

    /**
     * --compare = splitter position from the left (same as dull “before” width).
     * Must match pointer X 1:1 — using (100 - x) made the handle move opposite
     * to the cursor and jump when clicking the line.
     */
    function setBeforePercent(pct) {
      pct = clamp(pct, 5, 95);
      root.style.setProperty("--compare", pct + "%");
      viewport.setAttribute("aria-valuenow", String(Math.round(pct)));
      viewport.setAttribute(
        "aria-valuetext",
        Math.round(pct) +
          "% showing before, " +
          Math.round(100 - pct) +
          "% showing after"
      );
    }

    function setFromClientX(clientX) {
      var rect = viewport.getBoundingClientRect();
      if (rect.width <= 0) return;
      var pct = ((clientX - rect.left) / rect.width) * 100;
      setBeforePercent(pct);
    }

    function onPointerMove(e) {
      if (!dragging) return;
      e.preventDefault();
      setFromClientX(e.clientX);
    }

    function endDrag() {
      if (activePointerId != null && captureEl) {
        try {
          captureEl.releasePointerCapture(activePointerId);
        } catch (err) {
          /* ignore */
        }
      }
      activePointerId = null;
      captureEl = null;
      dragging = false;
      root.classList.remove("is-dragging");
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    }

    function onPointerUp() {
      endDrag();
    }

    function beginDrag(e, el) {
      e.preventDefault();
      dragging = true;
      activePointerId = e.pointerId;
      captureEl = el;
      root.classList.add("is-dragging");
      try {
        el.setPointerCapture(e.pointerId);
      } catch (err) {
        /* ignore */
      }
      window.addEventListener("pointermove", onPointerMove, { passive: false });
      window.addEventListener("pointerup", onPointerUp);
      window.addEventListener("pointercancel", onPointerUp);
    }

    handle.addEventListener("pointerdown", function (e) {
      e.stopPropagation();
      beginDrag(e, handle);
      setFromClientX(e.clientX);
    });

    /**
     * On phones/tablets, dragging from anywhere on the photo steals vertical
     * page scroll. Coarse pointers + narrow viewports: only the handle starts
     * a compare drag; the rest of the viewport scrolls normally (CSS: pan-y).
     */
    var compareHandleOnlyDrag =
      window.matchMedia &&
      (window.matchMedia("(pointer: coarse)").matches ||
        window.matchMedia("(max-width: 767px)").matches);

    if (!compareHandleOnlyDrag) {
      viewport.addEventListener("pointerdown", function (e) {
        if (e.target === handle || handle.contains(e.target)) return;
        beginDrag(e, viewport);
        setFromClientX(e.clientX);
      });
    }

    viewport.addEventListener("keydown", function (e) {
      var current = parsePercent(
        getComputedStyle(root).getPropertyValue("--compare")
      );
      if (Number.isNaN(current)) current = 50;
      var step = e.shiftKey ? 10 : 4;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        var next =
          e.key === "ArrowLeft" ? current - step : current + step;
        setBeforePercent(next);
      }
      if (e.key === "Home") {
        e.preventDefault();
        setBeforePercent(5);
      }
      if (e.key === "End") {
        e.preventDefault();
        setBeforePercent(95);
      }
    });

    var initial = parsePercent(root.style.getPropertyValue("--compare"));
    if (Number.isNaN(initial)) {
      initial = parsePercent(
        getComputedStyle(root).getPropertyValue("--compare")
      );
    }
    if (Number.isNaN(initial)) initial = 50;
    setBeforePercent(initial);
  }

  document.querySelectorAll("[data-compare]").forEach(initCompare);

  /**
   * Tap-to-preview gallery compare cards. On press: show "after" for 2 s,
   * then auto-revert to "before". Each card has its own timer; pressing the
   * card again restarts the preview. Hover (desktop) still works through CSS.
   */
  function initGalleryTouchCompare() {
    var cards = document.querySelectorAll(".result-card--compare");
    if (!cards.length) return;
    var REVEAL_MS = 2000;

    cards.forEach(function (card) {
      var timerId = null;

      function clearTimer() {
        if (timerId != null) {
          window.clearTimeout(timerId);
          timerId = null;
        }
      }

      function reveal() {
        clearTimer();
        card.classList.add("is-after");
        timerId = window.setTimeout(function () {
          card.classList.remove("is-after");
          timerId = null;
          // Drop focus so :focus-visible doesn't keep showing the "after"
          // image after the auto-revert (Safari mobile, Android Chrome).
          if (typeof card.blur === "function") {
            try { card.blur(); } catch (e) { /* ignore */ }
          }
        }, REVEAL_MS);
      }

      card.addEventListener("click", reveal);

      card.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          reveal();
        }
      });
    });
  }

  initGalleryTouchCompare();

  /** Custom dropdowns for booking selects — native select lists are OS-tinted (e.g. blue on Windows). */
  var openBookingCombo = null;
  var bookingComboOutsideBound = false;

  function closeBookingCombo() {
    if (!openBookingCombo) return;
    openBookingCombo.close();
  }

  function bindBookingComboOutsideClose() {
    if (bookingComboOutsideBound) return;
    bookingComboOutsideBound = true;
    document.addEventListener(
      "click",
      function (e) {
        if (e.target.closest(".booking__combo")) return;
        closeBookingCombo();
      },
      false
    );
    window.addEventListener(
      "resize",
      function () {
        if (openBookingCombo) openBookingCombo.position();
      },
      { passive: true }
    );
    window.addEventListener(
      "scroll",
      function () {
        if (openBookingCombo) openBookingCombo.position();
      },
      true
    );
  }

  function enhanceBookingSelects(form) {
    var selects = form.querySelectorAll("select.booking__select");
    var refreshers = [];

    function comboBtnId(sel) {
      if (sel.hasAttribute("data-booking-month")) return "booking-combo-btn-month";
      if (sel.hasAttribute("data-booking-day")) return "booking-combo-btn-day";
      if (sel.hasAttribute("data-booking-time")) return "booking-combo-btn-time";
      if (sel.name === "service") return "booking-combo-btn-service";
      return "booking-combo-btn-" + Math.random().toString(36).slice(2, 9);
    }

    selects.forEach(function (select) {
      if (select.dataset.bookingComboInit) return;
      select.dataset.bookingComboInit = "1";

      var parentLabel = select.closest("label");
      var labelTextEl = parentLabel
        ? parentLabel.querySelector(".booking__label")
        : null;
      if (labelTextEl && !labelTextEl.id) {
        labelTextEl.id =
          "booking-lbl-" + (select.name || select.id || "field").replace(/\W/g, "-");
      }
      if (labelTextEl) {
        select.setAttribute("aria-labelledby", labelTextEl.id);
      }

      var originalClass = select.className;
      select.className = "booking__select-native";
      select.setAttribute("tabindex", "-1");
      select.setAttribute("aria-hidden", "true");

      var root = document.createElement("div");
      root.className = "booking__combo";

      var btn = document.createElement("button");
      btn.type = "button";
      btn.id = comboBtnId(select);
      btn.className =
        "booking__combo-btn booking__input booking__select " +
        originalClass
          .split(/\s+/)
          .filter(function (c) {
            return (
              c &&
              c !== "booking__select-native" &&
              c !== "booking__input" &&
              c !== "booking__select"
            );
          })
          .join(" ");
      if (!/\bbooking__input\b/.test(btn.className)) {
        btn.classList.add("booking__input");
      }
      if (!/\bbooking__select\b/.test(btn.className)) {
        btn.classList.add("booking__select");
      }

      var labelledBy = select.getAttribute("aria-labelledby");
      var ariaLabel = select.getAttribute("aria-label");
      if (labelledBy) btn.setAttribute("aria-labelledby", labelledBy);
      if (ariaLabel) btn.setAttribute("aria-label", ariaLabel);

      btn.setAttribute("aria-haspopup", "listbox");
      btn.setAttribute("aria-expanded", "false");

      var textSpan = document.createElement("span");
      textSpan.className = "booking__combo-text";
      btn.appendChild(textSpan);

      var panel = document.createElement("div");
      panel.className = "booking__combo-panel";
      panel.setAttribute("role", "listbox");
      panel.hidden = true;
      panel.id = btn.id.replace("-btn-", "-panel-");
      btn.setAttribute("aria-controls", panel.id);

      select.parentNode.insertBefore(root, select);
      root.appendChild(select);
      root.appendChild(btn);
      root.appendChild(panel);

      if (parentLabel) {
        parentLabel.setAttribute("for", btn.id);
      }

      function positionPanel() {
        var r = btn.getBoundingClientRect();
        var gap = 4;
        var w = r.width;
        var maxHCap = Math.min(window.innerHeight * 0.42, 272);
        var spaceBelow = window.innerHeight - r.bottom - gap - 12;
        var spaceAbove = r.top - 12;
        var flip = spaceBelow < 100 && spaceAbove > spaceBelow;
        panel.style.left = r.left + "px";
        panel.style.width = Math.max(w, 160) + "px";
        panel.style.right = "auto";
        if (!flip) {
          panel.style.top = r.bottom + gap + "px";
          panel.style.bottom = "auto";
          panel.style.maxHeight = Math.min(maxHCap, Math.max(80, spaceBelow)) + "px";
        } else {
          panel.style.bottom = window.innerHeight - r.top + gap + "px";
          panel.style.top = "auto";
          panel.style.maxHeight = Math.min(maxHCap, Math.max(80, spaceAbove)) + "px";
        }
      }

      function updateAriaSelected() {
        var opts = panel.querySelectorAll(".booking__combo-option");
        var j;
        for (j = 0; j < opts.length; j++) {
          opts[j].setAttribute(
            "aria-selected",
            opts[j].dataset.value === select.value ? "true" : "false"
          );
        }
      }

      function buildPanel() {
        panel.innerHTML = "";
        var i;
        for (i = 0; i < select.options.length; i++) {
          var opt = select.options[i];
          if (opt.disabled && opt.value === "") continue;
          var row = document.createElement("button");
          row.type = "button";
          row.className = "booking__combo-option";
          row.setAttribute("role", "option");
          row.dataset.value = opt.value;
          row.textContent = opt.textContent;
          row.setAttribute(
            "aria-selected",
            select.value === opt.value ? "true" : "false"
          );
          if (opt.disabled) {
            row.disabled = true;
            row.classList.add("is-disabled");
          }
          panel.appendChild(row);
        }
      }

      function syncButton() {
        var opt = select.options[select.selectedIndex];
        var placeholder = false;
        if (!opt || (opt.value === "" && opt.disabled)) {
          var first = select.options[0];
          textSpan.textContent = first ? first.textContent : "";
          placeholder = true;
        } else {
          textSpan.textContent = opt.textContent;
        }
        textSpan.classList.toggle("is-placeholder", placeholder);
      }

      function closePanel() {
        panel.hidden = true;
        root.classList.remove("is-open");
        btn.setAttribute("aria-expanded", "false");
        if (openBookingCombo === api) openBookingCombo = null;
      }

      function openPanel() {
        closeBookingCombo();
        buildPanel();
        syncButton();
        updateAriaSelected();
        panel.hidden = false;
        root.classList.add("is-open");
        btn.setAttribute("aria-expanded", "true");
        positionPanel();
        openBookingCombo = api;
        var first = panel.querySelector(".booking__combo-option:not(.is-disabled)");
        if (first) first.focus();
      }

      var api = {
        close: closePanel,
        position: positionPanel,
        refresh: function () {
          buildPanel();
          syncButton();
          if (root.classList.contains("is-open")) {
            updateAriaSelected();
            positionPanel();
          }
        },
      };

      select._bookingComboRefresh = api.refresh;

      btn.addEventListener("click", function (e) {
        e.preventDefault();
        if (root.classList.contains("is-open")) closePanel();
        else openPanel();
      });

      panel.addEventListener("click", function (e) {
        var t = e.target.closest(".booking__combo-option");
        if (!t || t.disabled) return;
        select.value = t.dataset.value;
        select.dispatchEvent(new Event("change", { bubbles: true }));
        syncButton();
        updateAriaSelected();
        closePanel();
        btn.focus();
      });

      btn.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && root.classList.contains("is-open")) {
          e.preventDefault();
          closePanel();
          return;
        }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          if (!root.classList.contains("is-open")) openPanel();
          var opts = panel.querySelectorAll(
            ".booking__combo-option:not(.is-disabled)"
          );
          if (!opts.length) return;
          var ix = e.key === "ArrowDown" ? 0 : opts.length - 1;
          opts[ix].focus();
        }
      });

      panel.addEventListener("keydown", function (e) {
        var opts = [].slice.call(
          panel.querySelectorAll(".booking__combo-option:not(.is-disabled)")
        );
        var active = document.activeElement;
        var ix = opts.indexOf(active);
        if (e.key === "Escape") {
          e.preventDefault();
          closePanel();
          btn.focus();
          return;
        }
        if (e.key === "ArrowDown") {
          e.preventDefault();
          var n = ix < 0 ? 0 : Math.min(opts.length - 1, ix + 1);
          opts[n].focus();
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          var p = ix <= 0 ? opts.length - 1 : ix - 1;
          opts[p].focus();
        }
        if (e.key === "Home") {
          e.preventDefault();
          if (opts[0]) opts[0].focus();
        }
        if (e.key === "End") {
          e.preventDefault();
          if (opts.length) opts[opts.length - 1].focus();
        }
      });

      buildPanel();
      syncButton();
      refreshers.push(api.refresh);
    });

    bindBookingComboOutsideClose();

    return function refreshAllCombos() {
      refreshers.forEach(function (fn) {
        fn();
      });
    };
  }

  function initBookingForm() {
    var form = document.querySelector("[data-booking-form]");
    if (!form) return;

    var refreshAllCombos = enhanceBookingSelects(form);

    var fields = form.querySelector("[data-booking-fields]");
    var success = form.querySelector("[data-booking-success]");
    var phoneEl = form.querySelector("[data-booking-phone]");
    var monthSel = form.querySelector("[data-booking-month]");
    var daySel = form.querySelector("[data-booking-day]");
    var timeEl = form.querySelector("[data-booking-time]");
    var dateHidden = form.querySelector("[data-booking-date-value]");
    var stage = form.querySelector("[data-booking-stage]");

    var MONTH_NAMES = [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ];

    function pad2(n) {
      return n < 10 ? "0" + n : String(n);
    }

    function daysInMonth(year, month1to12) {
      return new Date(year, month1to12, 0).getDate();
    }

    function todayYmd() {
      var t = new Date();
      var y = t.getFullYear();
      var m = pad2(t.getMonth() + 1);
      var d = pad2(t.getDate());
      return { str: y + "-" + m + "-" + d };
    }

    function getTodayParts() {
      var t = new Date();
      return { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate() };
    }

    function parseYearMonth(ymStr) {
      if (!ymStr || String(ymStr).indexOf("-") < 0) return null;
      var p = String(ymStr).split("-");
      var y = parseInt(p[0], 10);
      var m = parseInt(p[1], 10);
      if (Number.isNaN(y) || Number.isNaN(m) || m < 1 || m > 12) return null;
      return { y: y, m: m };
    }

    /** Only months from this month forward (value = YYYY-MM, label includes year). */
    function populateFutureMonthOptions() {
      if (!monthSel) return;
      try {
        while (monthSel.options.length > 1) {
          monthSel.remove(1);
        }
        var t = getTodayParts();
        var y = t.y;
        var m = t.m;
        var added = 0;
        var maxAhead = 14;
        while (added < maxAhead) {
          var opt = document.createElement("option");
          opt.value = y + "-" + pad2(m);
          opt.textContent = MONTH_NAMES[m - 1] + " " + y;
          monthSel.appendChild(opt);
          m += 1;
          if (m > 12) {
            m = 1;
            y += 1;
          }
          added += 1;
        }
      } finally {
        if (typeof refreshAllCombos === "function") refreshAllCombos();
      }
    }

    /** Valid day range for a specific calendar month (already tied to year via YYYY-MM). */
    function dayRangeForYearMonth(y, m) {
      var t = getTodayParts();
      var maxD = daysInMonth(y, m);
      var minD = y === t.y && m === t.m ? t.d : 1;
      return { minD: minD, maxD: maxD };
    }

    function resolveBookingDate(ymStr, dayStr) {
      if (!ymStr || !dayStr) return "";
      var parsed = parseYearMonth(ymStr);
      if (!parsed) return "";
      var dNum = parseInt(dayStr, 10);
      if (Number.isNaN(dNum)) return "";
      var dim = daysInMonth(parsed.y, parsed.m);
      if (dNum < 1 || dNum > dim) return "";
      var ymd =
        parsed.y + "-" + pad2(parsed.m) + "-" + pad2(dNum);
      if (ymd < todayYmd().str) return "";
      return ymd;
    }

    function phoneDigits(str) {
      return String(str || "").replace(/\D/g, "");
    }

    function isValidPhone(str) {
      var n = phoneDigits(str).length;
      return n >= 10 && n <= 15;
    }

    if (phoneEl) {
      phoneEl.addEventListener("input", function () {
        this.setCustomValidity("");
      });
    }

    function fillDayOptions(tryKeepValue) {
      if (!daySel || !monthSel) return;
      try {
        var ym = monthSel.value;
        var cur = daySel.value;
        while (daySel.options.length > 1) {
          daySel.remove(1);
        }
        if (!ym) {
          daySel.selectedIndex = 0;
          return;
        }
        var parsed = parseYearMonth(ym);
        if (!parsed) {
          daySel.selectedIndex = 0;
          return;
        }
        var rng = dayRangeForYearMonth(parsed.y, parsed.m);
        if (rng.minD > rng.maxD) {
          daySel.selectedIndex = 0;
          return;
        }
        var d;
        for (d = rng.minD; d <= rng.maxD; d++) {
          var opt = document.createElement("option");
          var ds = pad2(d);
          opt.value = ds;
          opt.textContent = String(d);
          daySel.appendChild(opt);
        }
        if (tryKeepValue && cur) {
          var n = parseInt(cur, 10);
          if (!Number.isNaN(n) && n >= rng.minD && n <= rng.maxD) {
            daySel.value = pad2(n);
            return;
          }
        }
        daySel.selectedIndex = 0;
      } finally {
        if (typeof refreshAllCombos === "function") refreshAllCombos();
      }
    }

    function syncDateHidden() {
      if (!dateHidden || !monthSel || !daySel) return;
      dateHidden.value = "";
      daySel.setCustomValidity("");
      var ym = monthSel.value;
      var d = daySel.value;
      if (!ym || !d) return;
      var ymd = resolveBookingDate(ym, d);
      if (!ymd) {
        daySel.setCustomValidity("Choose a valid day for this month.");
        return;
      }
      if (ymd < todayYmd().str) {
        daySel.setCustomValidity("That date is no longer available.");
        return;
      }
      daySel.setCustomValidity("");
      dateHidden.value = ymd;
    }

    function onScheduleChange() {
      if (!monthSel || !daySel) return;
      fillDayOptions(true);
      syncDateHidden();
    }

    populateFutureMonthOptions();

    fillDayOptions(false);

    if (monthSel) {
      monthSel.addEventListener("change", onScheduleChange);
    }
    if (daySel) {
      daySel.addEventListener("change", syncDateHidden);
    }
    if (timeEl) {
      timeEl.addEventListener("change", function () {
        this.setCustomValidity("");
      });
    }

    function resetBookingToFresh() {
      if (stage) {
        stage.style.minHeight = "";
      }
      if (fields) {
        fields.removeAttribute("hidden");
        fields.removeAttribute("aria-hidden");
      }
      if (success) {
        success.setAttribute("hidden", "");
      }
      if (phoneEl) {
        phoneEl.setCustomValidity("");
      }
      if (daySel) {
        daySel.setCustomValidity("");
      }
      if (timeEl) {
        timeEl.setCustomValidity("");
      }
      form.reset();
      if (dateHidden) {
        dateHidden.value = "";
      }
      populateFutureMonthOptions();
      fillDayOptions(false);
      syncDateHidden();
    }

    window.addEventListener("pageshow", function (ev) {
      if (ev.persisted) {
        resetBookingToFresh();
      }
    });

    resetBookingToFresh();

    form.addEventListener("submit", function (e) {
      e.preventDefault();

      if (phoneEl) {
        if (!isValidPhone(phoneEl.value)) {
          phoneEl.setCustomValidity(
            "Enter a real phone number with at least 10 digits."
          );
          phoneEl.reportValidity();
          return;
        }
        phoneEl.setCustomValidity("");
      }

      syncDateHidden();
      if (daySel && daySel.validationMessage) {
        daySel.reportValidity();
        return;
      }

      if (!dateHidden || !dateHidden.value) {
        if (monthSel) {
          monthSel.setCustomValidity("Choose month and day.");
          monthSel.reportValidity();
          monthSel.setCustomValidity("");
        }
        return;
      }

      if (dateHidden.value < todayYmd().str) {
        if (daySel) {
          daySel.setCustomValidity("Choose an available future date.");
          daySel.reportValidity();
          daySel.setCustomValidity("");
        }
        return;
      }

      if (timeEl && !timeEl.value) {
        timeEl.setCustomValidity("Choose an arrival time.");
        timeEl.reportValidity();
        timeEl.setCustomValidity("");
        return;
      }

      if (stage) {
        var hLock = Math.max(stage.offsetHeight, stage.scrollHeight);
        stage.style.minHeight = hLock + "px";
      }

      if (fields) {
        fields.setAttribute("hidden", "");
        fields.setAttribute("aria-hidden", "true");
      }
      if (success) {
        success.removeAttribute("hidden");
        success.focus();
      }
    });
  }

  /** Scroll to booking and pre-fill Service when clicking card CTAs (see data-booking-service on links). */
  function setBookingProgram(serviceValue) {
    var form = document.querySelector("[data-booking-form]");
    if (!form || !serviceValue) return;
    var sel = form.querySelector('select[name="service"]');
    if (!sel) return;
    var ok = false;
    var i;
    for (i = 0; i < sel.options.length; i++) {
      var o = sel.options[i];
      if (o.value === serviceValue && !o.disabled) {
        ok = true;
        break;
      }
    }
    if (!ok) return;
    sel.value = serviceValue;
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    if (typeof sel._bookingComboRefresh === "function") {
      sel._bookingComboRefresh();
    }
    var btn = document.getElementById("booking-combo-btn-service");
    if (btn) {
      btn.focus({ preventScroll: true });
    }
  }

  function initBookingServiceLinks() {
    document.addEventListener("click", function (e) {
      var link = e.target.closest("a[data-booking-service]");
      if (!link || link.hash !== "#contact") return;
      e.preventDefault();
      var section = document.getElementById("contact");
      var serviceVal = link.getAttribute("data-booking-service");
      if (!section || !serviceVal) return;
      var smooth = !window.matchMedia("(prefers-reduced-motion: reduce)")
        .matches;
      section.scrollIntoView({
        behavior: smooth ? "smooth" : "auto",
        block: "start",
      });
      var delay = smooth ? 450 : 0;
      window.setTimeout(function () {
        setBookingProgram(serviceVal);
      }, delay);
    });
  }

  /** Subtle background parallax for booking (does not use transform on form — fixed dropdowns stay correct). */
  function initBookingAtmosphere() {
    var section = document.querySelector("[data-booking-atmosphere]");
    var layer = document.querySelector("[data-booking-parallax]");
    if (!section || !layer) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    var maxShift = 36;
    var ticking = false;

    function update() {
      var rect = section.getBoundingClientRect();
      var vh = window.innerHeight || document.documentElement.clientHeight;
      if (vh <= 0) {
        ticking = false;
        return;
      }
      var center = rect.top + rect.height / 2;
      var norm = (center - vh / 2) / vh;
      var y = norm * -maxShift;
      layer.style.setProperty("--booking-parallax-y", y.toFixed(2) + "px");
      ticking = false;
    }

    function onScrollOrResize() {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }

    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });
    update();
  }

  initBookingAtmosphere();
  initBookingForm();
  initBookingServiceLinks();

  /**
   * Cinematic hero parallax — gently shifts the photo with the cursor.
   * Uses CSS individual transform `translate:` via custom props so the
   * breathing-zoom CSS animation (`scale:`) keeps running unaffected.
   */
  function initHeroLiveParallax() {
    var img = document.querySelector(
      ".hero__grid--cinematic .hero__media-img"
    );
    if (!img) return;

    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    var mobile = window.matchMedia("(max-width: 767px)");
    if (reduce.matches || mobile.matches) return;

    var maxX = 14;
    var maxY = 7;
    var targetX = 0;
    var targetY = 0;
    var curX = 0;
    var curY = 0;
    var rafId = null;
    var inactivityTimer = null;

    function update() {
      curX += (targetX - curX) * 0.06;
      curY += (targetY - curY) * 0.06;
      img.style.setProperty("--hero-px", curX.toFixed(2) + "px");
      img.style.setProperty("--hero-py", curY.toFixed(2) + "px");

      if (
        Math.abs(targetX - curX) > 0.03 ||
        Math.abs(targetY - curY) > 0.03
      ) {
        rafId = requestAnimationFrame(update);
      } else {
        rafId = null;
      }
    }

    function onMove(e) {
      var nx = (e.clientX / window.innerWidth - 0.5) * 2;
      var ny = (e.clientY / window.innerHeight - 0.5) * 2;
      targetX = -nx * maxX;
      targetY = -ny * maxY;
      if (rafId == null) rafId = requestAnimationFrame(update);

      window.clearTimeout(inactivityTimer);
      inactivityTimer = window.setTimeout(function () {
        targetX = 0;
        targetY = 0;
        if (rafId == null) rafId = requestAnimationFrame(update);
      }, 2400);
    }

    window.addEventListener("mousemove", onMove, { passive: true });

    window.addEventListener(
      "blur",
      function () {
        targetX = 0;
        targetY = 0;
        if (rafId == null) rafId = requestAnimationFrame(update);
      },
      { passive: true }
    );
  }

  initHeroLiveParallax();

  /**
   * Cinematic 2100 intro — clean up `will-change` once the entrance is done
   * so the browser releases the layer hints it set up for those properties.
   * Animation itself runs entirely in CSS.
   */
  function initHeroIntroCleanup() {
    if (
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    var INTRO_TOTAL = 5200;
    window.setTimeout(function () {
      var els = document.querySelectorAll(
        ".site-header, " +
        ".site-header__brand, " +
        ".site-header__nav, " +
        ".site-header__social, " +
        ".site-header__cta, " +
        ".hero__grid--cinematic .hero__media, " +
        ".hero__grid--cinematic .hero__media-inner, " +
        ".hero__grid--cinematic .hero__eyebrow, " +
        ".hero__grid--cinematic .hero__title-line, " +
        ".hero__grid--cinematic .hero__lede, " +
        ".hero__grid--cinematic .hero__actions, " +
        ".hero__live > *"
      );
      els.forEach(function (el) {
        el.style.willChange = "auto";
      });
    }, INTRO_TOTAL);
  }

  initHeroIntroCleanup();
})();
