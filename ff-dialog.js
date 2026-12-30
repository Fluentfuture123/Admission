/* Fluent Future Academy - Custom UI Dialogs (CSP-safe, Top-Layer <dialog>) */
(function () {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";

  var ICONS = {
    danger: [
      ["path", { d: "M3 6h18" }],
      ["path", { d: "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" }],
      ["path", { d: "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" }],
      ["line", { x1: "10", y1: "11", x2: "10", y2: "17" }],
      ["line", { x1: "14", y1: "11", x2: "14", y2: "17" }]
    ],
    warn: [
      ["path", { d: "M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" }],
      ["line", { x1: "12", y1: "9", x2: "12", y2: "13" }],
      ["line", { x1: "12", y1: "17", x2: "12.01", y2: "17" }]
    ],
    error: [
      ["circle", { cx: "12", cy: "12", r: "10" }],
      ["line", { x1: "12", y1: "8", x2: "12", y2: "12" }],
      ["line", { x1: "12", y1: "16", x2: "12.01", y2: "16" }]
    ],
    success: [
      ["circle", { cx: "12", cy: "12", r: "10" }],
      ["path", { d: "m9 12 2 2 4-4" }]
    ],
    info: [
      ["circle", { cx: "12", cy: "12", r: "10" }],
      ["line", { x1: "12", y1: "16", x2: "12", y2: "12" }],
      ["line", { x1: "12", y1: "8", x2: "12.01", y2: "8" }]
    ]
  };

  var DEFAULT_TITLES = {
    danger: "Confirm action",
    warn: "Please confirm",
    error: "Something went wrong",
    success: "Confirm",
    info: "Notice"
  };

  var queue = Promise.resolve();

  function makeIcon(tone) {
    var svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2.1");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    var shapes = ICONS[tone] || ICONS.info;
    for (var i = 0; i < shapes.length; i++) {
      var el = document.createElementNS(SVG_NS, shapes[i][0]);
      var attrs = shapes[i][1];
      for (var k in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, k)) {
          el.setAttribute(k, attrs[k]);
        }
      }
      svg.appendChild(el);
    }
    return svg;
  }

  function reducedMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function openDialog(mode, message, opts) {
    opts = opts || {};
    var isConfirm = mode === "confirm";
    var tone = opts.tone || (isConfirm ? "info" : "info");
    if (!ICONS[tone]) tone = "info";
    var titleText = opts.title || DEFAULT_TITLES[tone] || (isConfirm ? "Confirm" : "Notice");
    var confirmText = opts.confirmText || (isConfirm ? "Confirm" : "OK");
    var cancelText = opts.cancelText || "Cancel";
    var msgText = String(message == null ? "" : message);

    // Fallback only if browser lacks <dialog>
    if (typeof HTMLDialogElement === "undefined" || !document.body) {
      return Promise.resolve(isConfirm ? window.confirm(msgText) : (window.alert(msgText), undefined));
    }

    return new Promise(function (resolve) {
      var previousFocus = document.activeElement;
      var dlg = document.createElement("dialog");
      dlg.className = "ff-dlg";
      dlg.setAttribute("data-tone", tone);
      dlg.setAttribute("role", (tone === "danger" || tone === "warn" || tone === "error") ? "alertdialog" : "dialog");
      dlg.setAttribute("aria-modal", "true");

      var titleId = "ffDlgTitle-" + Math.random().toString(36).slice(2, 9);
      var msgId = "ffDlgMsg-" + Math.random().toString(36).slice(2, 9);
      dlg.setAttribute("aria-labelledby", titleId);
      dlg.setAttribute("aria-describedby", msgId);

      var card = document.createElement("div");
      card.className = "ff-dlg-card";

      var badge = document.createElement("div");
      badge.className = "ff-dlg-badge";
      badge.appendChild(makeIcon(tone));

      var title = document.createElement("h3");
      title.className = "ff-dlg-title";
      title.id = titleId;
      title.textContent = titleText;

      var msg = document.createElement("p");
      msg.className = "ff-dlg-msg";
      msg.id = msgId;
      msg.textContent = msgText;

      var actions = document.createElement("div");
      actions.className = "ff-dlg-actions";

      var cancelBtn = null;
      if (isConfirm) {
        cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "ff-dlg-btn ff-dlg-cancel";
        cancelBtn.textContent = cancelText;
        actions.appendChild(cancelBtn);
      }

      var confirmBtn = document.createElement("button");
      confirmBtn.type = "button";
      confirmBtn.className = "ff-dlg-btn ff-dlg-confirm";
      confirmBtn.textContent = confirmText;
      actions.appendChild(confirmBtn);

      card.appendChild(badge);
      card.appendChild(title);
      card.appendChild(msg);
      card.appendChild(actions);
      dlg.appendChild(card);

      var settled = false;
      function finish(result) {
        if (settled) return;
        settled = true;
        var cleanup = function () {
          try { if (dlg.open) dlg.close(); } catch (e) {}
          dlg.remove();
          if (previousFocus && typeof previousFocus.focus === "function" && previousFocus.isConnected) {
            try { previousFocus.focus({ preventScroll: true }); } catch (e) {}
          }
          resolve(isConfirm ? !!result : undefined);
        };
        if (reducedMotion()) {
          cleanup();
        } else {
          dlg.classList.add("is-closing");
          setTimeout(cleanup, 165);
        }
      }

      if (cancelBtn) {
        cancelBtn.addEventListener("click", function () { finish(false); });
      }
      confirmBtn.addEventListener("click", function () { finish(true); });

      // Native Escape handling - stop propagation so underlying modals stay open
      dlg.addEventListener("cancel", function (e) {
        e.preventDefault();
        e.stopPropagation();
        finish(false);
      });
      dlg.addEventListener("keydown", function (e) {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          finish(false);
        }
      });

      // Only close on backdrop click if pointerdown also started on backdrop
      var downOnBackdrop = false;
      dlg.addEventListener("pointerdown", function (e) {
        downOnBackdrop = e.target === dlg;
      });
      dlg.addEventListener("click", function (e) {
        if (e.target === dlg && downOnBackdrop) {
          finish(false);
        }
        downOnBackdrop = false;
      });

      document.body.appendChild(dlg);
      try {
        dlg.showModal();
      } catch (e) {
        dlg.remove();
        resolve(isConfirm ? window.confirm(msgText) : (window.alert(msgText), undefined));
        return;
      }

      // Safer default focus: Cancel for destructive actions, primary button otherwise
      var focusTarget = (isConfirm && tone === "danger" && cancelBtn) ? cancelBtn : confirmBtn;
      try { focusTarget.focus({ preventScroll: true }); } catch (e) {}
    });
  }

  function enqueue(mode, message, opts) {
    var next = queue.then(function () {
      return openDialog(mode, message, opts);
    });
    queue = next.then(function () {}, function () {});
    return next;
  }

  window.ffConfirm = function (message, opts) {
    return enqueue("confirm", message, opts);
  };
  window.ffAlert = function (message, opts) {
    return enqueue("alert", message, opts);
  };
  window.ffDialog = Object.freeze({
    confirm: window.ffConfirm,
    alert: window.ffAlert
  });
})();
