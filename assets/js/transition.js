(function () {
    'use strict';

    var GRID_ID = 'gh-transition-grid';
    var STYLE_ID = 'gh-transition-style';
    var SQ = 'gh-grid-square';
    var GRID_BG = '#ffffff';
    var TRANSITION = 280;
    var TOTAL = 380;
    var HOLD = 260;
    var SPREAD = TOTAL * 0.7;
    var PENDING_KEY = 'gh_transition_pending';
    var PENDING_BG = 'gh_transition_bg';
    var DISABLED = true;

    function gridBg() {
        if (window.GH_TRANSITION_BG) return window.GH_TRANSITION_BG;
        var dark = false;
        try { dark = document.documentElement.classList.contains('dark'); } catch (e) {}
        var themed = !!document.getElementById('gh-theme');
        if (themed) {
            var v = '';
            try { v = (getComputedStyle(document.documentElement).getPropertyValue('--gh-bg') || '').trim(); } catch (e2) {}
            if (v) return v;
        }
        return dark ? '#000000' : '#ffffff';
    }

    var grid = null;
    var squares = [];
    var cols = 16;
    var rows = 12;
    var busy = false;
    var reduce = false;

    try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches && window.GH_FORCE_REDUCED === true; } catch (e) { reduce = false; }

    function skipped() {
        return DISABLED || reduce || window.GH_TRANSITION_ENABLED === false;
    }

    function injectStyle() {
        if (document.getElementById(STYLE_ID)) return;
        var s = document.createElement('style');
        s.id = STYLE_ID;
        s.textContent =
            '#' + GRID_ID + '{position:fixed;inset:-2px;z-index:9999;display:grid;opacity:0;visibility:hidden;pointer-events:none;}'
            + '#' + GRID_ID + '.active{opacity:1;visibility:visible;pointer-events:auto;}'
            + 'html.gh-booting body > #' + GRID_ID + '{visibility:visible !important;}'
            + '.' + SQ + '{background-color:var(--gh-transition-bg,' + GRID_BG + ');transform:scale(0);transition:transform ' + TRANSITION + 'ms cubic-bezier(0.16,1,0.3,1);will-change:transform;width:101%;height:101%;}'
            + '.' + SQ + '.show{transform:scale(1.02);}'
            + '.' + SQ + '.hide{transform:scale(0);}';
        document.head.appendChild(s);
    }

    function computeGrid() {
        var w = window.innerWidth;
        if (w < 640) { cols = 10; rows = 14; }
        else if (w < 1024) { cols = 14; rows = 10; }
        else if (w <= 1920) { cols = 20; rows = 12; }
        else { cols = 24; rows = 14; }

        grid.style.gridTemplateColumns = 'repeat(' + cols + ', 1fr)';
        grid.style.gridTemplateRows = 'repeat(' + rows + ', 1fr)';
        grid.innerHTML = '';
        squares = [];
        var frag = document.createDocumentFragment();
        var total = cols * rows;
        for (var i = 0; i < total; i++) {
            var sq = document.createElement('div');
            sq.className = SQ;
            frag.appendChild(sq);
            squares.push(sq);
        }
        grid.appendChild(frag);
    }

    function ensureGrid() {
        if (!grid) {
            injectStyle();
            var existing = document.getElementById(GRID_ID);
            if (existing) { grid = existing; }
            else {
                grid = document.createElement('div');
                grid.id = GRID_ID;
                grid.setAttribute('aria-hidden', 'true');
                (document.body || document.documentElement).appendChild(grid);
            }
        }
        computeGrid();
    }

    function animate(isEntering, cb) {
        var maxSum = (rows - 1) + (cols - 1) || 1;
        squares.forEach(function (sq, index) {
            var row = Math.floor(index / cols);
            var col = index % cols;
            var delay = ((row + col) / maxSum) * SPREAD;
            setTimeout(function () {
                if (isEntering) { sq.classList.add('show'); sq.classList.remove('hide'); }
                else { sq.classList.remove('show'); sq.classList.add('hide'); }
            }, delay);
        });
        setTimeout(cb, SPREAD + TRANSITION);
    }

    function setCoveredInstant() {
        squares.forEach(function (sq) {
            sq.style.transition = 'none';
            sq.classList.add('show');
            sq.classList.remove('hide');
        });
        if (grid) grid.offsetHeight;
        squares.forEach(function (sq) { sq.style.transition = ''; });
    }

    function cover(mid) {
        if (busy) {
            if (mid) mid();
            return;
        }
        ensureGrid();
        if (skipped()) {
            if (mid) mid();
            return;
        }
        busy = true;
        grid.style.setProperty('--gh-transition-bg', gridBg());
        grid.classList.add('active');
        animate(true, function () {
            busy = false;
            if (mid) mid();
        });
    }

    function navigate(href) {
        if (!href) return;
        if (skipped() || busy) { location.href = href; return; }
        var bg = gridBg();
        try { sessionStorage.setItem(PENDING_KEY, '1'); sessionStorage.setItem(PENDING_BG, bg); } catch (e) {}
        cover(function () { location.href = href; });
    }

    function resumePending() {
        var pending = '';
        var bg = '';
        try {
            pending = sessionStorage.getItem(PENDING_KEY) || '';
            bg = sessionStorage.getItem(PENDING_BG) || '';
            sessionStorage.removeItem(PENDING_KEY);
            sessionStorage.removeItem(PENDING_BG);
        } catch (e) {}
        if (!pending) return;
        function go() {
            if (skipped()) return;
            ensureGrid();
            grid.style.setProperty('--gh-transition-bg', bg || gridBg());
            grid.classList.add('active');
            setCoveredInstant();
            busy = true;
            animate(false, function () {
                grid.classList.remove('active');
                busy = false;
            });
        }
        if (document.body) go();
        else document.addEventListener('DOMContentLoaded', go);
    }

    function play(mid, done) {
        if (busy) {
            if (mid) mid();
            if (done) done();
            return;
        }
        ensureGrid();

        if (skipped()) {
            if (mid) mid();
            if (done) done();
            return;
        }

        busy = true;
        grid.style.setProperty('--gh-transition-bg', gridBg());
        grid.classList.add('active');
        animate(true, function () {
            if (mid) mid();
            setTimeout(function () {
                animate(false, function () {
                    grid.classList.remove('active');
                    busy = false;
                    if (done) done();
                });
            }, HOLD);
        });
    }

    window.addEventListener('resize', function () {
        if (grid && !grid.classList.contains('active')) computeGrid();
    });

    function init() {
        injectStyle();
    }
    if (document.readyState !== 'loading') init();
    else document.addEventListener('DOMContentLoaded', init);

    window.GHTransition = {
        play: play,
        cover: cover,
        navigate: navigate,
        resumePending: resumePending,
        isBusy: function () { return busy; }
    };
})();
