/*
 * boot.js - evita mostrar el template antes de hidratar Supabase.
 * Se carga antes de theme.js en las paginas publicas.
 *
 * Flujo:
 *  - Marca <html class="gh-booting"> antes del primer paint.
 *  - Espera el evento gh:hydrated de store.js.
 *  - Si ok: espera a GHStoreGate.ready y revela el storefront completo.
 *  - Si falla o pasan 12s: muestra un error neutro con reintento.
 */
(function () {
  'use strict';

  var root = document.documentElement;
  if (!root) return;

  var TIMEOUT_MS = 12000;
  var GATE_WAIT_MS = 3000;
  var done = false;
  var errorEl = null;
  var timer = null;

  root.classList.add('gh-booting');
  root.setAttribute('aria-busy', 'true');

  timer = setTimeout(function () { fail('timeout'); }, TIMEOUT_MS);

  function clearTimer() {
    if (timer) { clearTimeout(timer); timer = null; }
  }

  function gateReady() {
    var gate = window.GHStoreGate;
    return (gate && gate.ready && typeof gate.ready.then === 'function')
      ? gate.ready
      : Promise.resolve();
  }

  function gateClosed() {
    return !!(window.GHStoreGate && window.GHStoreGate.isClosed && window.GHStoreGate.isClosed());
  }

  function waitGate(maxMs) {
    return new Promise(function (resolve) {
      var settled = false;
      var t = null;
      function finish() {
        if (settled) return;
        settled = true;
        if (t) clearTimeout(t);
        resolve();
      }
      t = setTimeout(finish, maxMs);
      gateReady().then(finish, finish);
    });
  }

  function removeError() {
    if (errorEl && errorEl.parentNode) errorEl.parentNode.removeChild(errorEl);
    errorEl = null;
    root.classList.remove('gh-boot-failed');
  }

  function reveal() {
    if (done) return;
    done = true;
    clearTimer();
    removeError();
    root.classList.remove('gh-booting');
    root.removeAttribute('aria-busy');
  }

  function scheduleReveal() {
    var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
    raf(function () {
      raf(function () {
        if (gateClosed()) { reveal(); return; }
        reveal();
      });
    });
  }

  function ensureError() {
    if (errorEl && errorEl.parentNode) return errorEl;
    errorEl = document.createElement('div');
    errorEl.id = 'gh-boot-error';
    errorEl.setAttribute('role', 'alertdialog');
    errorEl.setAttribute('aria-modal', 'true');
    errorEl.setAttribute('aria-live', 'assertive');
    errorEl.innerHTML =
      '<div class="gh-boot-error-in">' +
        '<div class="gh-boot-error-mark" aria-hidden="true">!</div>' +
        '<h1>No se pudo cargar la tienda</h1>' +
        '<p>Revisa tu conexión e inténtalo de nuevo.</p>' +
        '<button type="button" id="gh-boot-retry">Reintentar</button>' +
      '</div>';
    (document.body || root).appendChild(errorEl);
    var retry = document.getElementById('gh-boot-retry');
    if (retry) {
      retry.addEventListener('click', function () { location.reload(); });
      try { retry.focus({ preventScroll: true }); } catch (e) { try { retry.focus(); } catch (e2) {} }
    }
    return errorEl;
  }

  function fail(reason) {
    if (done) return;
    if (gateClosed()) { reveal(); return; }
    clearTimer();
    root.classList.add('gh-boot-failed');
    ensureError();
    if (reason) errorEl.setAttribute('data-reason', reason);
  }

  function onHydrated(ok) {
    if (done) return;
    if (!ok) {
      waitGate(GATE_WAIT_MS).then(function () { fail('data'); });
      return;
    }
    waitGate(GATE_WAIT_MS).then(function () {
      if (gateClosed()) { reveal(); return; }
      scheduleReveal();
    });
  }

  window.addEventListener('gh:hydrated', function (e) {
    var ok = !(e && e.detail && e.detail.ok === false);
    onHydrated(ok);
  });

  window.GHBoot = {
    reveal: reveal,
    fail: fail
  };
})();
