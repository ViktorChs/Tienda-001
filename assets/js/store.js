/*
 * store.js  -  Hidrata el storefront con datos de Supabase.
 * - Textos/hero/tienda   (settings)
 * - Productos y combos   (products / combo_items)
 * - Tema / festivos      (themes + settings.holiday)
 * - Buscador (overlay)
 *
 * Enfoque "in-place": actualiza las tarjetas y combos ya presentes en el
 * HTML (misma estructura), los reordena y oculta los que no esten activos.
 * Asi se conservan los handlers (modal, carrito) que el HTML ya registra.
 * Si Supabase no esta configurado o falla, el sitio queda como esta.
 *
 * Depende de assets/js/data.js (window.GigaData) cargado en <head>.
 */
(function () {
  'use strict';

  var SB = window.GigaSB;
  var GD = window.GigaData;

  function signalHydrated(ok, reason) {
    try {
      window.dispatchEvent(new CustomEvent('gh:hydrated', {
        detail: { ok: ok !== false, reason: reason || '' }
      }));
    } catch (e) {}
  }

  if (!SB || !SB.isConfigured() || !GD) {
    if (SB && !SB.isConfigured()) {
      console.warn('[store] Supabase no configurado (assets/js/config.js). Se muestra el HTML estatico.');
      signalHydrated(true, 'static');
    } else {
      console.warn('[store] Faltan dependencias para hidratar el storefront.');
      signalHydrated(false, 'dependencies');
    }
    return;
  }

  var MONEY = { cur: '$', pos: 'before', rate: 36.5, mode: 'both' };

  function normalizeRate(v) {
    var n = Number(String(v == null ? '' : v).replace(',', '.'));
    return (isFinite(n) && n > 0) ? n : 36.5;
  }
  function normalizeMode(v) {
    v = String(v || 'both').toLowerCase();
    return (v === 'usd' || v === 'bs' || v === 'both') ? v : 'both';
  }
  window.GHCurrency = {
    rate: function () { return MONEY.rate; },
    mode: function () { return MONEY.mode; },
    defaultCurrency: function () { return MONEY.mode === 'bs' ? 'bs' : 'usd'; },
    showSwitch: function () { return MONEY.mode === 'both'; },
    formatUSD: function (n) {
      var v = (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      return MONEY.pos === 'after' ? (v + ' ' + MONEY.cur) : (MONEY.cur + v);
    },
    formatBS: function (n) {
      return 'Bs. ' + ((Number(n) || 0) * MONEY.rate).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
  };

  function money(n) {
    return MONEY.mode === 'bs' ? window.GHCurrency.formatBS(n) : window.GHCurrency.formatUSD(n);
  }
  function imgSrc(src, width) {
    if (window.GigaSB && GigaSB.resolveImage) return GigaSB.resolveImage(src, width);
    return (!src || /^https?:/i.test(src) || /^data:/i.test(src)) ? src : src.replace(/^\.?\//, '');
  }

  /* ---------------- Tema / festivos ---------------- */

  function themeCss(c) {
    c = c || {};
    function v(k, d) { return c[k] || d; }
    function bg(k, d) { return c[k] === 'transparent' ? 'transparent' : hex6(c[k], d); }
    return [
      ':root{--gh-brand:' + v('brand', '#7c3aed') +
        ';--gh-brand-dark:' + v('brandDark', '#6d28d9') +
        ';--gh-brand-light:' + v('brandLight', '#a78bfa') +
        ';--gh-accent:' + v('accent', '#a855f7') +
        ';--gh-cat-color:' + hex6(c.catColor, v('brand', '#7c3aed')) +
        ';--gh-bg:' + v('bg', '#ffffff') +
        ';--gh-surface:' + v('surface', '#f9fafb') +
        ';--gh-card-bg:' + bg('cardBg', '#ffffff') +
        ';--gh-text:' + v('text', '#111827') +
        ';--gh-product-nav-bg:' + hex6(c.productNavBg, '#ffffff') +
        ';--gh-product-nav-icon:' + hex6(c.productNavIcon, '#374151') +
        ';--gh-product-nav-text:' + hex6(c.productNavText, '#111827') + ';}',
      'html.dark{--gh-bg:' + v('darkBg', '#000000') +
        ';--gh-surface:' + v('darkSurface', '#111111') +
        ';--gh-surface-2:' + v('darkSurface2', '#171a21') +
        ';--gh-card-bg:' + bg('cardBgDark', '#111111') +
        ';--gh-text:' + v('darkText', '#e5e7eb') +
        ';--gh-cat-color:' + hex6(c.catColorDark, hex6(c.catColor, '#a78bfa')) +
        ';--gh-footer-from:' + hex6(c.footerDarkFrom, '#0a0a0a') +
        ';--gh-footer-to:' + hex6(c.footerDarkTo, '#111111') +
        ';--gh-footer-border:' + hex6(c.footerDarkBorder, '#2a2f3a') +
        ';--gh-footer-divider:' + hex6(c.footerDarkDivider, '#3a2c6b') +
        ';--gh-product-nav-bg:' + hex6(c.productNavBgDark, '#111111') +
        ';--gh-product-nav-icon:' + hex6(c.productNavIconDark, '#e5e7eb') +
        ';--gh-product-nav-text:' + hex6(c.productNavTextDark, '#f3f4f6') + ';}',
      'body{background-color:var(--gh-bg)!important;color:var(--gh-text)!important}',
      '.bg-white,.bg-white\\/60,.bg-white\\/80,.bg-white\\/85,.bg-white\\/90,.bg-white\\/95{background-color:var(--gh-surface)!important}',
      '.bg-gray-50{background-color:var(--gh-bg)!important}',
      '.text-gray-900{color:var(--gh-text)!important}',
      '.text-gray-800,.text-gray-700{color:color-mix(in srgb,var(--gh-text) 82%,var(--gh-bg))!important}',
      '.text-gray-600,.text-gray-500{color:color-mix(in srgb,var(--gh-text) 58%,var(--gh-bg))!important}',
      '.bg-purple-600{background-color:var(--gh-brand)!important}',
      '.hover\\:bg-purple-700:hover{background-color:var(--gh-brand-dark)!important}',
      '.bg-purple-500{background-color:var(--gh-brand)!important}',
      '.bg-purple-50{background-color:color-mix(in srgb,var(--gh-brand) 10%,var(--gh-bg))!important}',
      '.hover\\:bg-purple-50:hover{background-color:color-mix(in srgb,var(--gh-brand) 12%,var(--gh-bg))!important}',
      '.text-purple-600{color:var(--gh-brand)!important}',
      '.hover\\:text-purple-600:hover{color:var(--gh-brand)!important}',
      '.text-purple-500{color:var(--gh-brand)!important}',
      '.text-purple-700{color:var(--gh-brand-dark)!important}',
      '.border-purple-100{border-color:color-mix(in srgb,var(--gh-brand) 22%,var(--gh-bg))!important}',
      '.border-purple-200{border-color:color-mix(in srgb,var(--gh-brand) 30%,#fff)!important}',
      '.border-purple-600{border-color:var(--gh-brand)!important}',
      '.ring-purple-600{--tw-ring-color:var(--gh-brand)!important}',
      '.from-purple-600{--tw-gradient-from:var(--gh-brand) var(--tw-gradient-from-position)!important;--tw-gradient-to:rgb(255 255 255/0) var(--tw-gradient-to-position)!important;--tw-gradient-stops:var(--tw-gradient-from),var(--tw-gradient-to)!important}',
      '.to-purple-600{--tw-gradient-to:var(--gh-brand) var(--tw-gradient-to-position)!important}'
    ].join('');
  }

  function applyTheme(settings, themes) {
    if (!themes || !themes.length) return;
    var h = (settings && settings.holiday) || {};
    var key = 'default';
    var active = themes.filter(function (t) { return t.is_active; })[0];
    if (active) key = active.key;

    var inRange = true;
    if (h.startDate) inRange = inRange && (new Date() >= new Date(h.startDate + 'T00:00:00'));
    if (h.endDate) inRange = inRange && (new Date() <= new Date(h.endDate + 'T23:59:59'));
    if (h.active && h.mode && h.mode !== 'none' && inRange) key = h.mode;

    var theme = themes.filter(function (t) { return t.key === key; })[0]
             || themes.filter(function (t) { return t.key === 'default'; })[0];
    if (!theme || !theme.colors) return;

    var style = document.getElementById('gh-theme') || document.createElement('style');
    style.id = 'gh-theme';
    style.textContent = themeCss(theme.colors);
    document.head.appendChild(style);

    var deco = theme.decorations || {};
    if (h.decorations && h.decorations.snow) deco = Object.assign({}, deco, { snow: true });
    if (h.decorations && h.decorations.bats) deco = Object.assign({}, deco, { bats: true });
    applyDecorations(deco);

    applyFx(theme.decorations && theme.decorations.fx);

    if (h.banner && h.banner.enabled && h.banner.text) applyBanner(h.banner);
  }

  /* Efectos visuales configurables por tema (themes.decorations.fx):
     borde animado de las tarjetas (color, nucleo, grosor, velocidad, glow,
     on/off) y transicion al abrir/cerrar producto. Todo con fallbacks al
     look por defecto para no romper temas viejos (fx = {}). */
  function hex6(v, d) { return /^#[0-9a-fA-F]{3,8}$/.test(String(v)) ? v : d; }
  function clampNum(v, d, lo, hi) { v = parseFloat(v); if (isNaN(v)) v = d; return Math.min(hi, Math.max(lo, v)); }

  function applyCardRadius(v) {
    var raw = String(v == null ? '1.5' : v);
    var map = { 'none': '0px', '0': '0px', '1': '1rem', '1.5': '1.5rem', '2': '2rem' };
    var radius = map[raw] || '1.5rem';
    document.documentElement.style.setProperty('--gh-card-radius', radius);
  }

  function applyFx(fx) {
    fx = fx || {};
    var hover = hex6(fx.hover, '#7c3aed');
    var core = hex6(fx.core, '#ffffff');
    var ring = clampNum(fx.ring, 2, 1, 8);
    var speed = clampNum(fx.speed, 3.2, 0.5, 12);
    var glow = fx.glow === false ? 'transparent' : hex6(fx.glowColor, hover);
    var anim = fx.animate === false ? 'none' : ('gh-border-run ' + speed + 's linear infinite');

    var style = document.getElementById('gh-fx') || document.createElement('style');
    style.id = 'gh-fx';
    style.textContent =
      ':root{--gh-fx-hover:' + hover +
      ';--gh-fx-core:' + core +
      ';--gh-fx-ring:' + ring + 'px' +
      ';--gh-fx-glow:' + glow +
      ';--gh-fx-anim:' + anim + ';}';
    document.head.appendChild(style);

    var root = document.documentElement;
    root.classList.toggle('fx-cards-off', fx.enabled === false);
    root.classList.toggle('fx-noglow', fx.glow === false);
    root.classList.add('fx-force-motion');

    var tc = String(fx.transitionColor || '').trim();
    window.GH_TRANSITION_BG = (tc && tc !== 'auto') ? (hex6(tc, '') || '') : '';
    window.GH_TRANSITION_ENABLED = false;
  }

  function applyBanner(b) {
    if (document.getElementById('gh-holiday-banner')) return;
    var bar = document.createElement('a');
    bar.id = 'gh-holiday-banner';
    bar.href = b.link || '#';
    bar.textContent = b.text;
    bar.style.cssText = 'display:block;text-align:center;padding:8px 14px;font:600 13px/1.4 inherit;color:#fff;background:var(--gh-brand,#7c3aed);text-decoration:none;position:relative;z-index:60';
    document.body.insertBefore(bar, document.body.firstChild);
  }

  /* Aviso de tienda cerrada (fuera de horario o por interruptor maestro).
     Se muestra en un modal la primera vez; al cerrarlo no vuelve a aparecer. */
  function applyClosedBanner(store) {
    if (!window.ghStoreState) return;
    var st = window.ghStoreState(store);
    window.GIGA_STORE_OPEN = st.open;
    var key = 'gh_closed_dismissed_' + ((window.GIGA_CONFIG && window.GIGA_CONFIG.STORE_ID) || 1);
    if (st.open) { try { localStorage.removeItem(key); } catch (e) {} return; }
    try { if (localStorage.getItem(key) === '1') return; } catch (e) {}
    if (document.getElementById('gh-closed-modal')) return;

    var ov = document.createElement('div');
    ov.id = 'gh-closed-modal';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-label', 'Tienda cerrada');
    ov.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(17,24,39,.55);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)';
    ov.innerHTML =
      '<div style="position:relative;max-width:440px;width:100%;background:#fff;color:#111827;border-radius:18px;padding:30px 24px 22px;box-shadow:0 30px 80px -20px rgba(0,0,0,.5);text-align:center;font-family:inherit">' +
        '<button type="button" id="gh-closed-x" aria-label="Cerrar" style="position:absolute;top:10px;right:12px;width:34px;height:34px;border:0;border-radius:50%;background:#f3f4f6;color:#6b7280;font-size:18px;line-height:1;cursor:pointer">&#10005;</button>' +
        '<div style="width:52px;height:52px;margin:0 auto 12px;border-radius:50%;background:#f5f3ff;display:flex;align-items:center;justify-content:center">' +
          '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#7c3aed" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>' +
        '</div>' +
        '<h2 style="margin:0 0 8px;font-size:19px;font-weight:800">Tienda cerrada</h2>' +
        '<p id="gh-closed-msg" style="margin:0 0 18px;font-size:14px;line-height:1.55;color:#4b5563"></p>' +
        '<button type="button" id="gh-closed-ok" style="width:100%;border:0;border-radius:999px;background:#7c3aed;color:#fff;font-weight:700;font-size:14px;padding:12px 18px;cursor:pointer">Entendido</button>' +
      '</div>';
    document.body.appendChild(ov);
    var msgEl = ov.querySelector('#gh-closed-msg');
    if (msgEl) msgEl.textContent = window.ghClosedMessage ? window.ghClosedMessage(store, st) : 'Estamos cerrados por ahora.';

    var onKey = function (e) { if (e.key === 'Escape') close(); };
    function close() {
      try { localStorage.setItem(key, '1'); } catch (e) {}
      document.removeEventListener('keydown', onKey);
      if (ov.parentNode) ov.parentNode.removeChild(ov);
    }
    document.addEventListener('keydown', onKey);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    var bx = ov.querySelector('#gh-closed-x'); if (bx) { bx.addEventListener('click', close); bx.focus(); }
    var ok = ov.querySelector('#gh-closed-ok'); if (ok) ok.addEventListener('click', close);
  }

  /* Ajuste de tamaño del logo (store.logoSize.{mobile,tablet,desktop} o logoScale %). */
  function applyProductNavName(settings) {
    var inp = document.getElementById('ppSearchInput');
    if (inp) inp.placeholder = 'Buscar en ' + ((settings && settings.store && settings.store.name) || 'la tienda');
  }
  function applyLogoSize(store) {
    var ls = (store && store.logoSize) || {};
    var fallback = Number(store && store.logoScale);
    function norm(v) {
      var n = Number(v);
      if (!n && fallback) n = fallback;
      if (!n) n = 100;
      return Math.max(30, Math.min(200, n)) / 100;
    }
    var m = norm(ls.mobile), t = norm(ls.tablet), d = norm(ls.desktop);
    var root = document.documentElement;
    root.style.setProperty('--gh-logo-sm', String(m));
    root.style.setProperty('--gh-logo-st', String(t));
    root.style.setProperty('--gh-logo-sd', String(d));
    /* Compat: logos no-hero sin CSS var */
    var legacy = (m === t && t === d && m !== 1) ? m : 0;
    var els = document.querySelectorAll('.pl-logo, [data-gh-logo]');
    Array.prototype.forEach.call(els, function (im) { im.style.zoom = legacy || ''; });
  }

  function applyDecorations(deco) {
    var old = document.getElementById('gh-decor');
    if (old) old.remove();
    if (!deco || (!deco.snow && !deco.bats)) return;
    var wrap = document.createElement('div');
    wrap.id = 'gh-decor';
    wrap.setAttribute('aria-hidden', 'true');
    wrap.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:55;overflow:hidden';
    var n = 40;
    for (var i = 0; i < n; i++) {
      var s = document.createElement('span');
      var left = Math.random() * 100;
      var dur = 6 + Math.random() * 8;
      var delay = (-Math.random() * dur).toFixed(2);
      if (deco.snow) {
        s.textContent = '❄';
        s.style.cssText = 'position:absolute;top:-2rem;left:' + left + '%;color:#ffffff;font-size:' + (10 + Math.random() * 14) + 'px;animation:ghFall ' + dur + 's linear ' + delay + 's infinite';
      } else {
        s.textContent = '🦇';
        s.style.cssText = 'position:absolute;top:-2rem;left:' + left + '%;font-size:' + (12 + Math.random() * 12) + 'px;animation:ghFall ' + dur + 's linear ' + delay + 's infinite';
      }
      wrap.appendChild(s);
    }
    if (!document.getElementById('gh-decor-kf')) {
      var kf = document.createElement('style');
      kf.id = 'gh-decor-kf';
      kf.textContent = '@keyframes ghFall{0%{transform:translateY(-2rem) translateX(0) rotate(0)}100%{transform:translateY(105vh) translateX(30px) rotate(120deg)}}';
      document.head.appendChild(kf);
    }
    document.body.appendChild(wrap);
  }

  /* ---------------- Contenido (textos / hero) ---------------- */

  function setText(root, sel, val) {
    if (!root || val === undefined || val === null || val === '') return;
    var el = root.querySelector(sel);
    if (el) el.textContent = val;
  }

  function hydrateTexts(s) {
    if (!s) return;
    if (s.store) {
      MONEY.cur = s.store.currency || '$';
      MONEY.pos = s.store.currencyPosition || 'before';
      MONEY.rate = normalizeRate(s.store.exchangeRate);
      MONEY.mode = normalizeMode(s.store.currencyMode);
      var brand = document.querySelector('nav .font-bold');
      if (brand && s.store.name) brand.textContent = s.store.name;
      if (s.store.name) {
        var file = (location.pathname.split('/').pop() || '').toLowerCase();
        var labels = {
          'catalogo.html': 'Catálogo',
          'checkout.html': 'Checkout / Cotización',
          'contacto.html': 'Contacto',
          'custom.html': 'Armar tu PC',
          'ubicacion.html': 'Ubicación'
        };
        var prefix = labels[file] || '';
        document.title = prefix ? (prefix + ' - ' + s.store.name) : s.store.name;
      }
    }
    var hasStoreLogo = s.store && Object.prototype.hasOwnProperty.call(s.store, 'logo');
    var logo = hasStoreLogo ? (s.store.logo || '') : ((s.hero && s.hero.logo) || '');
    var logoEls = document.querySelectorAll('.pl-logo, .hero-logo-img, [data-gh-logo]');
    if (logo) {
      Array.prototype.forEach.call(logoEls, function (im) { im.src = logo; im.style.display = ''; });
      var icon = document.querySelector('link[rel~="icon"]') || document.createElement('link');
      icon.rel = 'icon';
      icon.href = logo;
      if (!icon.parentNode) document.head.appendChild(icon);
      var apple = document.querySelector('link[rel="apple-touch-icon"]') || document.createElement('link');
      apple.rel = 'apple-touch-icon';
      apple.href = logo;
      if (!apple.parentNode) document.head.appendChild(apple);
    } else if (hasStoreLogo) {
      Array.prototype.forEach.call(logoEls, function (im) { im.removeAttribute('src'); im.style.display = 'none'; });
    }
    var heroImg = document.querySelector('.hero-logo-img');
    if (heroImg && s.hero) {
      if (logo) heroImg.src = logo;
      heroImg.style.display = (!logo || s.hero.showLogo === false) ? 'none' : '';
    }
    var combosSec = document.getElementById('combos');
    if (combosSec && s.texts && s.texts.combos) {
      setText(combosSec, 'span.uppercase', s.texts.combos.badge);
      setText(combosSec, 'h3', s.texts.combos.title);
      setText(combosSec, 'p', s.texts.combos.subtitle);
    }
    var bsSec = document.getElementById('lo-mas-vendido');
    if (bsSec && s.texts && s.texts.bestSellers) {
      setText(bsSec, 'span.uppercase', s.texts.bestSellers.badge);
      setText(bsSec, 'h3', s.texts.bestSellers.title);
      setText(bsSec, 'p', s.texts.bestSellers.subtitle);
    }
    applyFaq(s.home);
    hydrateSections(s.sections);
    hydrateContact(s.store);
  }

  function applyFaq(home) {
    var faq = document.getElementById('faq');
    if (!faq) return;
    faq.style.display = (home && home.showFaq === false) ? 'none' : '';
    var items = home && home.faq && Array.isArray(home.faq.items) ? home.faq.items : null;
    if (!items) return;
    var card = faq.querySelector('.faq-card');
    if (!card) return;
    if (!items.length) { faq.style.display = 'none'; return; }
    card.innerHTML = items.map(function (it) {
      var q = String(it && it.q || '').trim();
      var a = String(it && it.a || '').trim();
      if (!q && !a) return '';
      return '<div class="faq-item">' +
        '<button class="faq-head" type="button" aria-expanded="false">' +
          '<span></span>' +
          '<svg fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>' +
        '</button>' +
        '<div class="faq-panel"><div><p class="faq-answer"></p></div></div>' +
      '</div>';
    }).filter(Boolean).join('') || card.innerHTML;
    var rows = card.querySelectorAll('.faq-item');
    var filled = items.filter(function (it) { return String(it && (it.q || it.a) || '').trim(); });
    Array.prototype.forEach.call(rows, function (row, i) {
      var it = filled[i] || {};
      var qEl = row.querySelector('.faq-head span');
      var aEl = row.querySelector('.faq-answer');
      if (qEl) qEl.textContent = String(it.q || '');
      if (aEl) aEl.textContent = String(it.a || '');
    });
  }

  /* Rellena datos de contacto en [data-gh] (teléfono, whatsapp, correo, etc.) */
  function hydrateContact(store) {
    if (!store) return;
    var map = {
      name: store.name,
      address: store.address,
      email: store.email,
      phone: store.phone,
      hours: store.hours,
      whatsapp: store.whatsappLabel || store.whatsapp
    };
    Array.prototype.forEach.call(document.querySelectorAll('[data-gh]'), function (el) {
      var v = map[el.getAttribute('data-gh')];
      if (v == null || v === '') return;
      el.textContent = v;
      if (el.getAttribute('data-gh') === 'email' && el.tagName === 'A') el.href = 'mailto:' + v;
    });
  }

  function hydrateSections(sections) {
    if (!sections || !sections.length) return;
    var map = { 'hero': '#canvasContainer', 'combos': '#combos', 'lo-mas-vendido': '#lo-mas-vendido' };
    var els = [];
    sections.forEach(function (sec) {
      var el = document.querySelector(map[sec.key]);
      if (!el) return;
      el.style.display = sec.visible === false ? 'none' : '';
      els.push({ el: el, pos: sec.position || 0 });
    });
    var reorder = els.filter(function (e) { return e.el.id === 'combos' || e.el.id === 'lo-mas-vendido'; });
    if (reorder.length === 2 && reorder[0].el.parentNode === reorder[1].el.parentNode) {
      reorder.sort(function (a, b) { return a.pos - b.pos; });
      var parent = reorder[0].el.parentNode;
      var marker = document.createComment('gh-sec');
      parent.insertBefore(marker, reorder[0].el);
      reorder.forEach(function (e) { parent.insertBefore(e.el, marker); });
      parent.removeChild(marker);
    }
  }

  /* ---------------- Productos ---------------- */

  function fillProduct(card, p) {
    card.__gdata = p; // datos ricos para el modal (galería, descripción, etc.)
    card.dataset.id = p.id;
    card.dataset.cat = p.category_name || '';
    card.dataset.subcat = p.subcategory_name || '';
    card.dataset.img = imgSrc(p.image, 640);
    var img = card.querySelector('img');
    if (img) {
      var src = imgSrc(p.image, 600);
      img.alt = p.sub || p.name || 'Producto';
      img.onerror = function () { this.onerror = null; this.style.display = 'none'; };
      if (src) { img.style.display = ''; img.src = src; } else { img.removeAttribute('src'); img.style.display = 'none'; }
    }
    var h4 = card.querySelector('.product-name');
    if (h4) h4.textContent = p.name || 'Producto';
    var sub = card.querySelector('.product-sub');
    if (sub) sub.textContent = p.sub || '';
    var price = card.querySelector('.product-price') || Array.prototype.slice.call(card.querySelectorAll('span')).filter(function (s) {
      return s.className.indexOf('font-extrabold') > -1 || s.textContent.indexOf('$') > -1 || s.textContent.indexOf('Bs') > -1;
    })[0];
    if (price) price.textContent = money(p.price);
    card.dataset.price = String(Number(p.price) || 0);
    var badge = card.querySelector('.gh-badge') || card.querySelector('span[class*="top-2"]');
    if (badge) {
      if (p.badge) { badge.textContent = p.badge; badge.style.display = ''; badge.title = p.badge; }
      else { badge.textContent = ''; badge.style.display = 'none'; badge.removeAttribute('title'); }
    }
    card.style.display = p.hidden ? 'none' : '';
  }

  var CARD_TPL_CLASSIC =
    '<div class="product-card p-3 sm:p-5 flex flex-col justify-between relative group">' +
      '<div class="relative z-10">' +
        '<div class="w-full h-32 sm:h-44 bg-gray-50 rounded-2xl flex items-center justify-center mb-4 overflow-hidden relative">' +
          '<img src="" alt="" class="w-full h-full object-contain p-3 group-hover:scale-105 transition-transform duration-300" loading="lazy" decoding="async">' +
          '<span class="gh-badge absolute top-2 left-2 bg-purple-600 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full shadow" style="display:none;max-width:calc(100% - 1rem);overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span>' +
        '</div>' +
        '<h4 class="product-name"></h4>' +
        '<p class="product-sub"></p>' +
      '</div>' +
      '<div class="relative z-10 flex items-center justify-between gap-3 mt-3 pt-3 border-t border-gray-100">' +
        '<span class="product-price text-gray-900 font-extrabold text-base min-w-0 leading-tight"></span>' +
        '<button class="gh-add-btn shrink-0 w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition-colors shadow-sm cursor-pointer" title="Agregar al carrito" aria-label="Agregar al carrito">' +
          '<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>' +
        '</button>' +
      '</div>' +
    '</div>';

  var CARD_TPL_COMPACT =
    '<div class="product-card product-card--compact p-3 sm:p-5 flex flex-col relative group">' +
      '<div class="relative z-10">' +
        '<h4 class="product-name mb-1"></h4>' +
        '<p class="product-sub mb-3"></p>' +
        '<div class="w-full h-32 sm:h-44 bg-gray-50 rounded-2xl flex items-center justify-center mb-3 overflow-hidden relative">' +
          '<img src="" alt="" class="w-full h-full object-contain p-3 group-hover:scale-105 transition-transform duration-300" loading="lazy" decoding="async">' +
          '<span class="gh-badge absolute top-2 left-2 bg-purple-600 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full shadow" style="display:none;max-width:calc(100% - 1rem);overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span>' +
        '</div>' +
      '</div>' +
      '<div class="relative z-10 flex items-center justify-between gap-2 mt-auto pt-3 border-t border-gray-100">' +
        '<span class="product-price text-gray-900 font-extrabold text-base min-w-0 leading-tight"></span>' +
        '<button class="gh-add-btn gh-add-btn--label inline-flex items-center gap-2 px-3 sm:px-4 py-2 rounded-full text-xs sm:text-sm font-bold transition-colors shadow-sm cursor-pointer shrink-0" title="Agregar al carrito" aria-label="Agregar al carrito">' +
          '<svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>' +
          '<span>Comprar</span>' +
        '</button>' +
      '</div>' +
    '</div>';

  var CARD_TPL = CARD_TPL_CLASSIC;
  var CARD_STYLE = 'classic';

  function setCardStyle(style) {
    CARD_STYLE = style === 'compact' ? 'compact' : 'classic';
    CARD_TPL = CARD_STYLE === 'compact' ? CARD_TPL_COMPACT : CARD_TPL_CLASSIC;
  }

  function renderGrid(grid, products) {
    if (!grid) return;
    grid.innerHTML = '';
    if (!products.length) { grid.hidden = true; return; }
    var tpl = document.createElement('template');
    tpl.innerHTML = CARD_TPL;
    products.forEach(function (p) {
      var card = tpl.content.firstElementChild.cloneNode(true);
      fillProduct(card, p);
      grid.appendChild(card);
    });
    grid.hidden = false;
  }

  /* Navegacion compartida a la ficha del producto (incluye tarjetas clonadas). */
  function closestEl(e, selector) {
    var t = e && e.target;
    if (!t) return null;
    if (t.nodeType !== 1) t = t.parentElement || t.parentNode;
    return t && t.closest ? t.closest(selector) : null;
  }
  function slugify(s){
    return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80) || 'producto';
  }
  function productSlug(p){
    if (!p) return 'producto';
    var base = slugify(p.name || p.id || 'producto');
    var same = (ALL_PRODUCTS||[]).filter(function(x){ return slugify(x.name||x.id||'producto') === base; });
    if (same.length > 1){
      var idx = same.findIndex(function(x){ return String(x.id) === String(p.id); });
      if (idx > 0) base = base + '-' + (idx+1);
    }
    return base;
  }
  function findProductBySlug(slug){
    slug = String(slug||'').trim().toLowerCase();
    if(!slug) return null;
    var list = ALL_PRODUCTS || [];
    var exact = list.filter(function(p){ return productSlug(p) === slug; })[0];
    if (exact) return exact;
    return list.filter(function(p){ return slugify(p.name||p.id||'') === slug; })[0] || null;
  }
  function productHref(card) {
    var p = card && card.__gdata;
    if (!p) {
      var id = card && card.dataset && card.dataset.id;
      if (id) p = (ALL_PRODUCTS||[]).filter(function(x){ return String(x.id) === String(id); })[0];
    }
    if (!p) {
      var name = norm(card && (card.getAttribute('data-name') || (card.querySelector('.product-name') && card.querySelector('.product-name').textContent)));
      p = (ALL_PRODUCTS||[]).filter(function (x) { return norm(x.name) === name; })[0];
    }
    var slug = p ? productSlug(p) : '';
    return slug ? ('producto.html?p=' + encodeURIComponent(slug)) : 'producto.html';
  }
  function goToWithTransition(href, ev) {
    if (!href) return;
    if (ev) {
      if (ev.defaultPrevented || (ev.button && ev.button !== 0) || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      var a = closestEl(ev, 'a');
      if (a && a.target && a.target !== '_self') return;
      ev.preventDefault();
    }
    if (window.GHTransition && typeof window.GHTransition.navigate === 'function') {
      window.GHTransition.navigate(href);
      return;
    }
    location.href = href;
  }
  function activateProduct(card, ev) {
    goToWithTransition(productHref(card), ev);
  }
  document.addEventListener('click', function (e) {
    var card = closestEl(e, '.product-card');
    if (!card || closestEl(e, 'button, a')) return;
    activateProduct(card, e);
  });
  document.addEventListener('click', function (e) {
    var a = closestEl(e, 'a[href]');
    if (!a || e.defaultPrevented) return;
    var url;
    try { url = new URL(a.getAttribute('href'), location.href); } catch (err) { return; }
    if (url.origin !== location.origin || !/\/producto\.html$/.test(url.pathname)) return;
    goToWithTransition(url.href, e);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var card = closestEl(e, '.product-card');
    if (!card || e.target !== card) return;
    e.preventDefault();
    activateProduct(card);
  });

  /* Carrito delegado: funciona con tarjetas dibujadas despues de cargar. */
  document.addEventListener('click', function (e) {
    var btn = closestEl(e, '.product-card button[title="Agregar al carrito"]');
    if (!btn || !window.GigaCart) return;
    var card = btn.closest('.product-card');
    var p = card && card.__gdata;
    if (!p) return;
    e.preventDefault();
    e.stopPropagation();
    GigaCart.add({ id: p.id, name: p.name, price: p.price, img: imgSrc(p.image, 640) });
  });

  /* Brillo que sigue al cursor tambien en tarjetas dinamicas. */
  document.addEventListener('mousemove', function (e) {
    var card = closestEl(e, '.product-card, .combo-card');
    if (!card) return;
    var r = card.getBoundingClientRect();
    card.style.setProperty('--mouse-x', (e.clientX - r.left) + 'px');
    card.style.setProperty('--mouse-y', (e.clientY - r.top) + 'px');
  }, { passive: true });

  /* ---------------- Combos ---------------- */

  function fillCombo(card, c) {
    var meta = c.meta || {};
    card.__gdata = c;
    card.dataset.id = c.id;
    card.dataset.name = c.name;
    card.dataset.price = c.price;
    card.dataset.img = imgSrc(c.image, 640);
    card.dataset.cat = c.category_name || c.cat || 'Combos';
    card.dataset.subcat = c.subcategory_name || '';
    var l1 = card.querySelector('.combo-cpu-line1'); if (l1) l1.textContent = meta.cpu_line1 || '';
    var l2 = card.querySelector('.combo-cpu-line2'); if (l2) l2.textContent = meta.cpu_line2 || '';
    var tag = card.querySelector('.combo-tag'); if (tag) tag.textContent = meta.tag || 'Combo';
    var img = card.querySelector('.combo-case'); if (img) img.src = imgSrc(c.image, 640);
    card.dataset.img = imgSrc(meta.composite || c.image, 640);
    var wrap = card.querySelector('.combo-imgwrap');
    if (wrap) {
      Array.prototype.slice.call(wrap.querySelectorAll('img.combo-layer')).forEach(function (x) { x.remove(); });
      // Si la imagen del combo ya es el compuesto, las capas están horneadas:
      // no volver a pintarlas encima (evita duplicados).
      var baked = !!(meta.composite && c.image === meta.composite);
      (baked ? [] : (meta.layers || [])).forEach(function (L) {
        if (!L || !L.src) return;
        var im = document.createElement('img');
        im.className = 'combo-layer';
        im.alt = ''; im.loading = 'lazy'; im.decoding = 'async';
        im.src = imgSrc(L.src, 320);
        im.style.cssText = 'position:absolute;left:' + (Number(L.x) || 0) + '%;top:' + (Number(L.y) || 0) +
          '%;width:' + (Number(L.w) || 40) + '%;height:auto;object-fit:contain;z-index:' + (Number(L.z) || 1) +
          ';pointer-events:none;filter:drop-shadow(0 4px 10px rgba(0,0,0,.18))';
        wrap.appendChild(im);
      });
    }
    var price = card.querySelector('.combo-price'); if (price) price.textContent = money(c.price);
    var ul = card.querySelector('.combo-specs');
    if (ul) {
      var specs = (meta.card_specs && meta.card_specs.length) ? meta.card_specs : (c.includes || []);
      ul.innerHTML = specs.map(function (x) { return '<li>' + String(x).replace(/</g, '&lt;') + '</li>'; }).join('');
    }
    card.style.display = c.hidden ? 'none' : '';
  }

  var COMBO_TPL =
    '<article class="combo-card">' +
      '<div class="combo-top">' +
        '<div class="combo-cpu">' +
          '<span class="combo-cpu-line1"></span>' +
          '<span class="combo-cpu-line2"></span>' +
        '</div>' +
        '<span class="combo-tag">Combo</span>' +
      '</div>' +
      '<div class="combo-main">' +
        '<div class="combo-imgwrap">' +
          '<img class="combo-case" src="" alt="" loading="lazy" decoding="async">' +
        '</div>' +
        '<ul class="combo-specs"></ul>' +
      '</div>' +
      '<div class="combo-foot">' +
        '<span class="combo-price"></span>' +
        '<button class="combo-add" type="button" title="Agregar al carrito" aria-label="Agregar al carrito">' +
          '<svg fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>' +
        '</button>' +
      '</div>' +
    '</article>';

  function renderCombos(track, combos) {
    if (!track) return;
    track.innerHTML = '';
    if (!combos.length) return;
    var tpl = document.createElement('template');
    tpl.innerHTML = COMBO_TPL;
    combos.forEach(function (c) {
      var card = tpl.content.firstElementChild.cloneNode(true);
      fillCombo(card, c);
      track.appendChild(card);
    });
  }

  /* ---------------- Buscador (overlay compartido) ---------------- */

  var ALL_PRODUCTS = [];
  var searchBuilt = false;
  var searchOverlay, searchInput, searchResults;

  function buildSearch() {
    if (searchBuilt) return;
    searchBuilt = true;
    searchOverlay = document.createElement('div');
    searchOverlay.id = 'gh-search';
    searchOverlay.setAttribute('role', 'dialog');
    searchOverlay.setAttribute('aria-modal', 'true');
    searchOverlay.style.cssText = 'position:fixed;inset:0;z-index:120;background:rgba(15,15,25,.55);backdrop-filter:blur(6px);display:none;align-items:flex-start;justify-content:center;padding:80px 16px';
    searchOverlay.innerHTML =
      '<div style="width:min(640px,96vw);background:#fff;border-radius:16px;box-shadow:0 30px 80px rgba(0,0,0,.4);overflow:hidden">' +
      '<div style="display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid #eef0f3">' +
      '<svg width="18" height="18" fill="none" stroke="#6b7280" stroke-width="2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>' +
      '<input id="gh-search-input" type="text" placeholder="Buscar productos…" style="flex:1;border:0;outline:none;font:inherit;font-size:15px;background:transparent">' +
      '<button id="gh-search-close" type="button" style="border:0;background:transparent;font-size:18px;cursor:pointer;color:#6b7280">✕</button>' +
      '</div>' +
      '<div id="gh-search-results" style="max-height:52vh;overflow:auto;padding:6px"></div>' +
      '</div>';
    document.body.appendChild(searchOverlay);
    searchInput = searchOverlay.querySelector('#gh-search-input');
    searchResults = searchOverlay.querySelector('#gh-search-results');
    searchOverlay.addEventListener('mousedown', function (e) { if (e.target === searchOverlay) closeSearch(); });
    searchOverlay.querySelector('#gh-search-close').addEventListener('click', closeSearch);
    searchInput.addEventListener('input', function () { renderSearch(searchInput.value); });
    searchInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); goSearch(searchInput.value); } });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && isSearchOpen()) closeSearch(); });
  }

  function isSearchOpen() { return searchOverlay && searchOverlay.style.display === 'flex'; }
  function openSearch() {
    buildSearch();
    searchOverlay.style.display = 'flex';
    document.body.style.overflow = 'hidden';
    searchInput.value = '';
    renderSearch('');
    setTimeout(function () { searchInput.focus(); }, 30);
  }
  function closeSearch() {
    if (!searchOverlay) return;
    searchOverlay.style.display = 'none';
    document.body.style.overflow = '';
  }
  function renderSearch(q) {
    q = (q || '').trim().toLowerCase();
    var list = ALL_PRODUCTS.filter(function (p) {
      return (!q) || ((p.name || '') + ' ' + (p.sub || '')).toLowerCase().indexOf(q) !== -1;
    }).slice(0, 24);
    if (!list.length) { searchResults.innerHTML = '<div style="padding:20px;text-align:center;color:#6b7280;font-size:13px">Sin resultados</div>'; return; }
    searchResults.innerHTML = list.map(function (p) {
      return '<a href="producto.html?p=' + encodeURIComponent(productSlug(p)) + '" style="display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:10px;text-decoration:none;color:#111827">' +
        '<img loading="lazy" decoding="async" src="' + imgSrc(p.image, 88) + '" alt="" style="width:44px;height:44px;object-fit:cover;border-radius:8px;border:1px solid #e5e7eb;background:#fff">' +
        '<span style="flex:1;min-width:0"><span style="display:block;font-weight:600;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + String(p.name).replace(/</g, '&lt;') + '</span>' +
        '<span style="display:block;color:#6b7280;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + String(p.sub || '').replace(/</g, '&lt;') + '</span></span>' +
        '<span style="font-weight:700;color:var(--gh-brand,#7c3aed)">' + money(p.price) + '</span></a>';
    }).join('');
    Array.prototype.forEach.call(searchResults.querySelectorAll('a'), function (a) {
      a.addEventListener('mouseenter', function () { a.style.background = '#f5f3ff'; });
      a.addEventListener('mouseleave', function () { a.style.background = ''; });
    });
  }
  function goSearch(q) {
    q = (q || '').trim();
    location.href = 'catalogo.html' + (q ? ('?q=' + encodeURIComponent(q)) : '');
  }
  function bindSearch() {
    var btns = document.querySelectorAll('button[title="Buscar"], [data-gh-search]');
    Array.prototype.forEach.call(btns, function (b) {
      b.addEventListener('click', function (e) { e.preventDefault(); openSearch(); });
    });
  }

  function applyPageAccess(store) {
    store = store || {};
    var file = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    if (file === 'contacto.html' && store.showContactPage === false) { location.replace('index.html'); return; }
    if (file === 'ubicacion.html' && store.showLocationPage === false) { location.replace('index.html'); return; }
    function toggleHref(href, show) {
      Array.prototype.forEach.call(document.querySelectorAll('a[href]'), function (a) {
        var h = (a.getAttribute('href') || '').toLowerCase().split('#')[0].split('?')[0];
        if (h === href) a.style.display = show ? '' : 'none';
      });
    }
    toggleHref('contacto.html', store.showContactPage !== false);
    toggleHref('ubicacion.html', store.showLocationPage !== false);
  }

  function hideEmptySections() {
    var combosSec = document.getElementById('combos');
    if (combosSec) combosSec.style.display = 'none';
    var homeGrid = document.getElementById('homeGrid');
    if (homeGrid) homeGrid.hidden = true;
    var homeEmpty = document.getElementById('homeEmpty');
    if (homeEmpty) homeEmpty.hidden = false;
    var homeMore = document.getElementById('homeMoreWrap');
    if (homeMore) homeMore.hidden = true;
  }

  /* ---------------- Carga ---------------- */

  GD.ready.then(function (D) {
    D = D || {};
    if (D.ok === false) {
      console.warn('[store] No se pudo hidratar desde Supabase:', D.error || 'Error de carga');
      signalHydrated(false, D.error || 'data');
      return;
    }
    var hasCfg = D.settings && Object.keys(D.settings).length;
    if (hasCfg) {
      setCardStyle(((D.settings.store || {}).productCardStyle) || 'classic');
      applyCardRadius((D.settings.store || {}).productCardRadius);
      if (window.GHTheme && window.GHTheme.setDefault) {
        window.GHTheme.setDefault(((D.settings.store || {}).defaultTheme) || 'light');
      }
      applyTheme(D.settings, D.themes || []); hydrateTexts(D.settings); applyClosedBanner(D.settings.store); applyLogoSize(D.settings.store); applyProductNavName(D.settings); applyPageAccess(D.settings.store || {});
    }

    var products = D.products || [];
    if (!products.length) {
      hideEmptySections();
      bindSearch();
      window.dispatchEvent(new CustomEvent('gh:ready'));
      signalHydrated(true);
      return;
    }

    var catName = {}, subName = {};
    (D.categories || []).forEach(function (c) { catName[c.id] = c.name; });
    (D.subcategories || []).forEach(function (s) { subName[s.id] = s.name; });
    products.forEach(function (p) {
      p.category_name = catName[p.category_id] || p.category_name || '';
      p.subcategory_name = subName[p.subcategory_id] || p.subcategory_name || '';
    });

    var combos = products.filter(function (p) { return p.type === 'combo' && !p.hidden; });
    var items = products.filter(function (p) { return p.type !== 'combo' && !p.hidden; });
    ALL_PRODUCTS = items.slice();

    var byId = {};
    products.forEach(function (p) { byId[p.id] = p; });
    combos.forEach(function (c) {
      c.includes = (D.comboItems || []).filter(function (l) { return l.combo_id === c.id; })
        .map(function (l) { return byId[l.product_id] ? byId[l.product_id].name : null; })
        .filter(Boolean);
    });

    renderGrid(document.getElementById('homeGrid'), items);
    renderGrid(document.getElementById('crGrid'), items);
    renderCombos(document.getElementById('comboTrack'), combos);
    bindSearch();

    var homeEmpty = document.getElementById('homeEmpty');
    if (homeEmpty) homeEmpty.hidden = items.length > 0;
    var homeMore = document.getElementById('homeMoreWrap');
    if (homeMore) homeMore.hidden = items.length === 0;
    var combosSec = document.getElementById('combos');
    if (combosSec && !combos.length) combosSec.style.display = 'none';

    window.dispatchEvent(new CustomEvent('gh:ready'));
    signalHydrated(true);
  }).catch(function (e) {
    console.warn('[store] No se pudo hidratar desde Supabase:', e.message);
    signalHydrated(false, e.message || 'data');
  });
})();
