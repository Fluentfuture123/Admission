/**
 * app-nav.js
 * Mobile & Browser Back Button Support for fluentfuture.edu.lk & admin.html
 *
 * Uses the History API with hash URLs (#profile?id=FF-1001) so:
 * - Static hosts (Cloudflare Pages / GitHub Pages) never return 404 on refresh
 * - Mobile hardware Back button, iOS swipe-back, and Browser Back step cleanly
 *   through open modals -> previous views -> previous pages
 * - In-app buttons like "<- All students" stay in sync with browser history
 */
const AppNav = (() => {
  let isInitialized = false;
  let isRestoring = false;
  let closingFromUI = false;
  const modalStack = [];

  let _onRenderView = () => {};
  let _onCloseModal = () => {};

  function currentState() {
    return window.history.state || {};
  }

  function toHash(state) {
    if (!state || state.type === 'modal') return window.location.hash;
    const qs =
      state.params && Object.keys(state.params).length
        ? '?' + new URLSearchParams(state.params).toString()
        : '';
    return '#' + encodeURIComponent(state.view) + qs;
  }

  function parseHash(hash) {
    if (!hash || hash === '#') return null;
    const raw = hash.slice(1);
    const qIdx = raw.indexOf('?');
    const viewPart = qIdx === -1 ? raw : raw.slice(0, qIdx);
    const qsPart = qIdx === -1 ? '' : raw.slice(qIdx + 1);
    const view = decodeURIComponent(viewPart || '');
    if (!view) return null;
    const params = qsPart
      ? Object.fromEntries(new URLSearchParams(qsPart))
      : {};
    return { type: 'view', view, params };
  }

  function safeHistoryCall(method, state, url) {
    try {
      window.history[method](state, '', url);
    } catch (_) {
      // Fallback safely when opened from restricted origins (e.g., sandboxed file://)
    }
  }

  function handlePopState(event) {
    if (closingFromUI) {
      closingFromUI = false;
      return;
    }

    const state = event.state;

    // 1. Always close the topmost open modal / popup / drawer first
    if (modalStack.length > 0) {
      const topModal = modalStack.pop();
      isRestoring = true;
      try {
        _onCloseModal(topModal);
      } finally {
        isRestoring = false;
      }
      if (!state || state.type === 'view') return;
    }

    // 2. Restore the previous or next view from history state
    if (state && state.type === 'view') {
      isRestoring = true;
      try {
        _onRenderView(state.view, state.params || {}, { fromHistory: true });
      } finally {
        isRestoring = false;
      }
      return;
    }

    // 3. Fallback when user manually edits the URL hash
    const parsed = parseHash(window.location.hash);
    if (parsed) {
      isRestoring = true;
      try {
        _onRenderView(parsed.view, parsed.params, { fromHistory: true });
      } finally {
        isRestoring = false;
      }
    }
  }

  // 1. Call once on page load
  function init(defaultView, onRenderView, onCloseModal) {
    _onRenderView = typeof onRenderView === 'function' ? onRenderView : () => {};
    _onCloseModal = typeof onCloseModal === 'function' ? onCloseModal : () => {};

    const initial = parseHash(window.location.hash) || {
      type: 'view',
      view: defaultView,
      params: {}
    };

    safeHistoryCall('replaceState', initial, toHash(initial));
    _onRenderView(initial.view, initial.params, { fromHistory: true });

    if (!isInitialized) {
      window.addEventListener('popstate', handlePopState);
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modalStack.length > 0) {
          closeModal(modalStack[modalStack.length - 1]);
        }
      });
      document.addEventListener('click', (e) => {
        const btn = e.target && e.target.closest ? e.target.closest('[data-app-back]') : null;
        if (!btn) return;
        e.preventDefault();
        back(btn.getAttribute('data-app-back') || defaultView);
      });
      isInitialized = true;
    }
  }

  // 2. Call when navigating to a tab, section, or student profile
  function go(view, params = {}, { replace = false } = {}) {
    const prev = currentState();
    const next = { type: 'view', view, params };
    const isSame =
      prev.type === 'view' &&
      prev.view === next.view &&
      JSON.stringify(prev.params || {}) === JSON.stringify(next.params || {});

    if (!isRestoring) {
      if (replace || isSame) {
        safeHistoryCall('replaceState', next, toHash(next));
      } else {
        safeHistoryCall('pushState', next, toHash(next));
      }
    }
    _onRenderView(view, params, { fromHistory: isRestoring });
  }

  // 3. Call when opening a modal, popup, or side drawer
  function openModal(modalId, openFn) {
    if (!modalId) return;
    if (modalStack[modalStack.length - 1] === modalId) return;

    const existingIdx = modalStack.lastIndexOf(modalId);
    if (existingIdx !== -1) modalStack.splice(existingIdx, 1);

    modalStack.push(modalId);
    safeHistoryCall(
      'pushState',
      { type: 'modal', modalId, depth: modalStack.length },
      window.location.hash
    );
    if (typeof openFn === 'function') openFn();
  }

  // 4. Call when closing a modal via X / Cancel / backdrop click
  function closeModal(modalId) {
    const idx = modalStack.lastIndexOf(modalId);
    if (idx === -1) return;

    const isTop = idx === modalStack.length - 1;
    modalStack.splice(idx, 1);
    _onCloseModal(modalId);

    const st = currentState();
    if (!isRestoring && isTop && st.type === 'modal' && st.modalId === modalId) {
      closingFromUI = true;
      window.history.back();
    }
  }

  // Use when navigating from inside a modal directly to another view
  function closeModalSilent(modalId) {
    const idx = modalStack.lastIndexOf(modalId);
    if (idx !== -1) modalStack.splice(idx, 1);
    _onCloseModal(modalId);
  }

  // 5. Connect to on-screen "<- All students" / Back buttons
  function back(fallbackView = 'students') {
    if (modalStack.length > 0 || window.history.length > 1) {
      window.history.back();
    } else {
      go(fallbackView, {}, { replace: true });
    }
  }

  function getOpenModals() {
    return modalStack.slice();
  }

  return { init, go, openModal, closeModal, closeModalSilent, back, getOpenModals };
})();

window.AppNav = AppNav;
