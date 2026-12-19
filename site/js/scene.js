/* =========================================================
   کاوورا — صحنه‌ی فیلم: حرکت قهوه با اسکرول
   - شماره‌ی فریم فقط از روی موقعیت اسکرول حساب می‌شود.
   - دو فیلتر پایین‌گذر پشت‌سرهم (۹۵ میلی‌ثانیه) برای نرمی.
   - ترکیب دو فریم همسایه هنگام حرکت و نشستن روی یک فریم واضح.
   - ۱۷ فریم جلو و ۶ فریم عقب با img.decode() و یک استخر ثابت.
   ========================================================= */
(function () {
  'use strict';

  var CFG = window.KAVORA;
  var BASE = window.KAVORA_BASE || '';
  var DATA = window.KAVORA_FRAMES;
  var U = window.KavoraUtil;
  var BG = DATA.bg || '#c8c2c0';
  var N = DATA.frames;
  var IMG_W = 1600, IMG_H = 900;
  var MOMENTS = DATA.moments;
  var TOTAL_S = CFG.scene.scrollDistance; /* 8.9 */

  var scene, sticky, canvas, ctx;
  var momentsWrap, cardsWrap, railEl, hintEl, fadeBottomEl;
  var momentEls = [];
  var cardsTrack = null;
  var headerEl = null;

  var vw = 0, vh = 0, dpr = 1;
  var CW = 0, CH = 0;
  var isMobile = false;
  var started = false, inited = false;
  var needsDraw = true, layoutDirty = true;
  var rafId = 0, lastT = 0;
  var lastDrawnF = -999, lastS = -1, lastHintHidden = null, lastHeaderState = '';
  var reduced = false;

  /* text + cards windows in scroll units (screen heights) */
  var ENTER = [0, 1.78, 3.80, 5.64, 7.80];
  var EXIT_DUR = 0.30;
  var CARD_IN = 7.84;

  /* image + pool */
  var POOL_SIZE = 30, POOL_W = 960, POOL_H = 540;
  var framesDir = '';
  var images = [];
  var slots = [];
  var cache = new Map();
  var windowLo = -1, windowHi = -1;
  var lastTarget = 0;

  /* scroll smoothing */
  var s1 = 0, s2 = 0;
  var fDraw = 0;
  var restMode = false, restTarget = 0;
  var curLayout = null;

  /* union boxes for the five calm moments */
  var UNION = {};
  (function () {
    MOMENTS.forEach(function (m) {
      var x0 = 1, y0 = 1, x1 = 0, y1 = 0;
      for (var i = m.f0; i <= m.f1; i++) {
        var b = DATA.boxes[i];
        x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]);
        x1 = Math.max(x1, b[0] + b[2]); y1 = Math.max(y1, b[1] + b[3]);
      }
      UNION[m.id] = [x0, y0, x1 - x0, y1 - y0];
    });
  })();

  var geo = { mobile: true, contentTop: 600 };

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function easeOut(t) { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); }

  /* =======================================================
     FRAME ↔ SCROLL CURVE (monotone cubic Hermite / PCHIP)
     ======================================================= */
  var CURVE = (function () {
    var xs = [0], ys = [0];
    MOMENTS.forEach(function (m) {
      if (m.start > xs[xs.length - 1] + 1e-9) { xs.push(m.start); ys.push(m.f0); }
      else if (m.start === xs[xs.length - 1]) { ys[ys.length - 1] = m.f0; }
      xs.push(m.end); ys.push(m.f1);
    });
    var n = xs.length, h = [], d = [], m = new Array(n);
    for (var i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; d[i] = (ys[i + 1] - ys[i]) / h[i]; }
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) { m[i] = 0; }
      else {
        var w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1];
        m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
      }
    }
    return { xs: xs, ys: ys, m: m, n: n };
  })();

  function frameAt(s) {
    s = clamp(s, 0, TOTAL_S);
    var xs = CURVE.xs, ys = CURVE.ys, m = CURVE.m, n = CURVE.n;
    if (s <= xs[0]) return ys[0];
    if (s >= xs[n - 1]) return ys[n - 1];
    var i = 0;
    while (i < n - 2 && s > xs[i + 1]) i++;
    var h = xs[i + 1] - xs[i], t = (s - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    var y = (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] +
            (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
    return clamp(y, 0, N - 1);
  }

  function boxForFrame(f) {
    var fr = clamp(Math.round(f), 0, N - 1);
    for (var k = 0; k < MOMENTS.length; k++) {
      var mo = MOMENTS[k];
      if (fr >= mo.f0 - 3 && fr <= mo.f1 + 3) return UNION[mo.id];
    }
    var x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    for (var i = Math.max(0, fr - 2); i <= Math.min(N - 1, fr + 2); i++) {
      var b = DATA.boxes[i];
      x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]);
      x1 = Math.max(x1, b[0] + b[2]); y1 = Math.max(y1, b[1] + b[3]);
    }
    return [x0, y0, x1 - x0, y1 - y0];
  }

  /* =======================================================
     BUILD DOM (all texts from config.js)
     ======================================================= */
  function buildDom() {
    scene = document.getElementById('scene');
    sticky = document.getElementById('sceneSticky');
    canvas = document.getElementById('sceneCanvas');
    momentsWrap = document.getElementById('moments');
    cardsWrap = document.getElementById('sceneCards');
    railEl = document.getElementById('sceneRail');
    hintEl = document.getElementById('scrollHint');
    fadeBottomEl = sticky.querySelector('.scene-fade-bottom');
    headerEl = document.getElementById('siteHeader');

    canvas.setAttribute('aria-label', CFG.scene.canvasAria);

    var html = '';
    CFG.scene.moments.forEach(function (m, idx) {
      html += '<div class="moment" data-moment="' + m.id + '" data-side="' + m.side + '">' +
        '<div class="moment-inner">' +
          '<div class="eyebrow">' + m.label + '</div>' +
          '<h2 class="moment-title">' + U.titleLines(m.title) + '</h2>' +
          (m.text ? '<p class="moment-text">' + m.text + '</p>' : '');

      if (m.id === 2) {
        html += '<div class="m2-controls">' +
          '<div class="m2-choices" role="group" aria-label="' + (m.devicesLabel || '') + '">' +
            CFG.devices.map(function (d) {
              return '<button class="choice-pill" type="button" data-device="' + d.id + '" aria-pressed="false">' + d.label + '</button>';
            }).join('') +
          '</div>' +
          '<div class="grind-card" aria-live="polite">' +
            '<div class="grind-meta">' +
              '<span class="grind-label">' + m.grindCardLabel + '</span>' +
              '<span class="grind-value" data-grind-value></span>' +
            '</div>' +
            '<div class="grind-grains" data-grains aria-hidden="true">' +
              ('<span class="grain">' + U.beanSvg(true) + '</span>').repeat(5) +
            '</div>' +
          '</div>' +
        '</div>';
      }

      if (m.id === 3 && m.stats) {
        html += '<div class="m3-stats">' +
          m.stats.map(function (s) {
            return '<div class="stat"><div class="stat-val">' + s.value + '</div><div class="stat-label">' + s.label + '</div></div>';
          }).join('') +
        '</div>';
      }

      if (m.buttons && m.buttons.length) {
        html += '<div class="btn-row">' +
          m.buttons.map(function (b) {
            return '<a class="btn ' + (b.kind === 'outline' ? 'btn-outline' : 'btn-primary') + '" href="' + b.href + '">' + b.label + '</a>';
          }).join('') +
        '</div>';
      }

      if (m.id === 5 && m.cards) {
        html += '<div class="m5-mobile-cards">' + m.cards.map(cardHtml).join('') + '</div>';
      }

      html += '</div></div>';
    });
    momentsWrap.innerHTML = html;

    /* desktop floating cards for moment 5 */
    var m5 = U.byId(CFG.scene.moments, 5);
    cardsWrap.innerHTML = '<div class="scene-cards-track" id="sceneCardsTrack">' +
      (m5 && m5.cards ? m5.cards.map(cardHtml).join('') : '') + '</div>';
    cardsTrack = document.getElementById('sceneCardsTrack');

    /* rail */
    railEl.setAttribute('aria-label', CFG.scene.railAria);
    railEl.innerHTML = CFG.scene.railLabels.map(function (label, i) {
      return '<button class="rail-btn" type="button" data-rail="' + i + '" aria-label="' + label + '" title="' + label + '"><span></span></button>';
    }).join('');

    /* scroll hint */
    hintEl.innerHTML = '<span class="mouse" aria-hidden="true"></span><span>' + CFG.scene.scrollHint + '</span>';

    momentEls = [];
    Array.prototype.forEach.call(momentsWrap.querySelectorAll('.moment'), function (el, idx) {
      momentEls.push({
        el: el,
        inner: el.querySelector('.moment-inner'),
        side: el.getAttribute('data-side'),
        idx: idx
      });
    });
  }

  function cardHtml(c) {
    return '<div class="mini-card"><span class="mini-card-label">' + c.label + '</span><span class="mini-card-value">' + c.value + '</span></div>';
  }

  /* =======================================================
     DEVICE + GRIND UI (moment 2)
     ======================================================= */
  var selectedDevice = CFG.defaultDevice;

  function updateDeviceUi(deviceId) {
    var dev = U.byId(CFG.devices, deviceId) || U.byId(CFG.devices, CFG.defaultDevice);
    if (!dev) return;
    var gr = U.byId(CFG.grinds, dev.grind) || U.byId(CFG.grinds, CFG.defaultGrind);
    Array.prototype.forEach.call(momentsWrap.querySelectorAll('[data-device]'), function (btn) {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-device') === dev.id ? 'true' : 'false');
    });
    var val = momentsWrap.querySelector('[data-grind-value]');
    if (val) val.textContent = gr ? gr.label : '';
    var grains = momentsWrap.querySelectorAll('[data-grains] .grain');
    var level = gr ? gr.grains : 3;
    var scale = 0.58 + level * 0.15;
    Array.prototype.forEach.call(grains, function (g, i) {
      g.style.transform = 'scale(' + scale.toFixed(3) + ')';
      g.classList.toggle('is-on', i < level);
    });
    var card = momentsWrap.querySelector('.grind-card');
    if (card) card.setAttribute('data-grains-count', String(level));
  }

  function setDevice(deviceId, fromUser) {
    var dev = U.byId(CFG.devices, deviceId);
    if (!dev) return;
    selectedDevice = dev.id;
    updateDeviceUi(dev.id);
    if (fromUser) {
      window.dispatchEvent(new CustomEvent('kavora:device', { detail: { deviceId: dev.id } }));
    }
  }

  /* =======================================================
     GEOMETRY
     ======================================================= */
  function measure() {
    vw = Math.max(1, document.documentElement.clientWidth);
    vh = Math.max(1, window.innerHeight);
    isMobile = (vw <= 899) || (vh > vw && vw <= 1100);

    if (isMobile) {
      var minTop = vh;
      momentEls.forEach(function (m) {
        var top = m.el.offsetTop + m.inner.offsetTop;
        if (top > 0 && top < vh) minTop = Math.min(minTop, top);
      });
      geo = { mobile: true, contentTop: Math.min(minTop, vh - 60) };
      if (fadeBottomEl) {
        fadeBottomEl.style.top = Math.max(0, Math.round(geo.contentTop - 34)) + 'px';
        fadeBottomEl.style.height = 'auto';
      }
    } else {
      if (fadeBottomEl) { fadeBottomEl.style.top = ''; fadeBottomEl.style.height = ''; }
      var rightMinLeft = vw, leftMaxRight = 0;
      momentEls.forEach(function (m) {
        var r = m.inner.getBoundingClientRect();
        if (m.side === 'right') rightMinLeft = Math.min(rightMinLeft, r.left);
        else leftMaxRight = Math.max(leftMaxRight, r.right);
      });
      var cardsTop = cardsWrap.getBoundingClientRect().top;
      if (!cardsTop || cardsTop > vh) cardsTop = vh - 110;
      geo = {
        mobile: false,
        rightMinLeft: clamp(rightMinLeft, vw * 0.3, vw),
        leftMaxRight: clamp(leftMaxRight, 0, vw * 0.7),
        cardsTop: cardsTop
      };
    }
    layoutDirty = true;
  }

  function smoothRegion(x0, x1, y0, y1, cap) {
    return {
      x0: x0, x1: Math.max(x0 + 120, x1),
      y0: y0, y1: Math.max(y0 + 120, y1), cap: cap || 1.35
    };
  }

  function regionFor(s) {
    if (geo.mobile) {
      var bottom = Math.max(200, geo.contentTop - 16);
      return smoothRegion(12, vw - 12, 0, bottom, 1.28);
    }
    /* Objects that enter from the top of the video sit at the top of the
       stage too, so their cut edge is hidden by the screen edge and header. */
    var A = smoothRegion(68, geo.rightMinLeft - 36, 0, vh - 24, 1.35);
    var B = smoothRegion(Math.max(geo.leftMaxRight + 36, vw * 0.37), vw - 46, 0, vh - 24, 1.35);
    var C = smoothRegion(B.x0, B.x1, 0, Math.max(220, geo.cardsTop - 20), 1.35);

    var tAB = smoothstep(3.12, 3.70, s);   /* text moves from right (m1, m2) to left (m3..m5) */
    var tBC = smoothstep(7.30, 7.72, s);   /* cards arrive at bottom right for moment 5 */
    var AB = smoothRegion(
      lerp(A.x0, B.x0, tAB), lerp(A.x1, B.x1, tAB),
      lerp(A.y0, B.y0, tAB), lerp(A.y1, B.y1, tAB), 1.35
    );
    var y1 = lerp(AB.y1, C.y1, tBC);
    return smoothRegion(AB.x0, AB.x1, AB.y0, y1, 1.35);
  }

  /* =======================================================
     IMAGE LOADING + FRAME POOL
     ======================================================= */
  function makeImageRecord() {
    return {
      img: new Image(),
      state: 0, /* 0 idle, 1 loading, 2 loaded, 4 decoded, 5 error */
      loadWaiters: [], decodeWaiters: [],
      wantDecode: false, decoding: false, decodePending: false, decodeFailed: false
    };
  }

  function frameUrl(i) {
    return framesDir + 'f_' + String(i).padStart(4, '0') + '.webp';
  }

  function loadFrame(i) {
    var r = images[i];
    if (r.state >= 2) return Promise.resolve(r.state !== 5);
    if (r.state === 5) return Promise.resolve(false);
    return new Promise(function (resolve) {
      r.loadWaiters.push(resolve);
      if (r.state === 0) {
        r.state = 1;
        r.img.decoding = 'async';
        r.img.onload = function () {
          r.state = 2;
          var list = r.loadWaiters.splice(0);
          list.forEach(function (fn) { fn(true); });
          if (r.wantDecode) runDecode(i);
        };
        r.img.onerror = function () {
          r.state = 5;
          r.decodePending = false;
          r.loadWaiters.splice(0).forEach(function (fn) { fn(false); });
          r.decodeWaiters.splice(0).forEach(function (fn) { fn(false); });
        };
        r.img.src = frameUrl(i);
      }
    });
  }

  function decodeFrame(i) {
    var r = images[i];
    if (r.state === 4) return Promise.resolve(true);
    if (r.state === 5 || r.decodeFailed) return Promise.resolve(false);
    r.decodePending = true;
    r.wantDecode = true;
    return new Promise(function (resolve) {
      r.decodeWaiters.push(resolve);
      if (r.state === 0 || r.state === 1) loadFrame(i);
      else if (r.state === 2) runDecode(i);
    });
  }

  function runDecode(i) {
    var r = images[i];
    if (r.state !== 2 || r.decoding || !r.wantDecode) return;
    var img = r.img;
    if (!img.complete || !img.naturalWidth) return;
    r.decoding = true;
    r.wantDecode = false;
    var settled = false;
    function finish(ok) {
      if (settled) return;
      settled = true;
      r.decoding = false;
      r.decodePending = false;
      if (ok) r.state = 4; else r.decodeFailed = true;
      var list = r.decodeWaiters.splice(0);
      list.forEach(function (fn) { fn(ok); });
      if (ok && started && i >= windowLo - 2 && i <= windowHi + 2) {
        addToPool(i);
        needsDraw = true;
      }
    }
    if (typeof img.decode === 'function') {
      img.decode().then(function () { finish(true); }, function () { finish(false); });
    } else {
      finish(true);
    }
  }

  function touchCache(i) {
    if (!cache.has(i)) return;
    var slot = cache.get(i);
    cache.delete(i);
    cache.set(i, slot);
  }

  function addToPool(i) {
    if (cache.has(i)) { touchCache(i); return true; }
    var r = images[i];
    if (!r || r.state !== 4) return false;
    var slot = null;
    if (cache.size >= POOL_SIZE) {
      /* prefer evicting a frame far from the current window; otherwise least recently used */
      var victimFrame = -1;
      cache.forEach(function (sl, fr) {
        if (victimFrame === -1 && (fr < windowLo - 2 || fr > windowHi + 2)) victimFrame = fr;
      });
      if (victimFrame === -1) {
        victimFrame = cache.keys().next().value;
      }
      slot = cache.get(victimFrame);
      cache.delete(victimFrame);
      slot.frame = -1;
    } else {
      for (var k = 0; k < slots.length; k++) if (slots[k].frame === -1) { slot = slots[k]; break; }
      if (!slot) slot = slots[0];
    }
    try {
      slot.ctx.clearRect(0, 0, POOL_W, POOL_H);
      slot.ctx.drawImage(r.img, 0, 0, POOL_W, POOL_H);
      slot.frame = i;
      cache.set(i, slot);
      return true;
    } catch (e) {
      return false;
    }
  }

  /* Keep ~17 frames ahead and 6 behind decoded, then copied into the reused pool. */
  function requestWindow(target) {
    lastTarget = target;
    var lo = Math.max(0, target - 6);
    var hi = Math.min(N - 1, target + 17);
    var changed = (lo !== windowLo || hi !== windowHi);
    windowLo = lo; windowHi = hi;
    for (var i = lo; i <= hi; i++) {
      if (cache.has(i)) { touchCache(i); continue; }
      var r = images[i];
      if (r.state === 4) {
        if (addToPool(i)) needsDraw = true;
      } else if (r.state !== 5 && !r.decodeFailed && !r.decodePending) {
        decodeFrame(i);
      }
    }
    if (changed) needsDraw = true;
  }

  /* background loading of the rest (download only; decode happens near the view) */
  function backgroundLoad() {
    var queue = [];
    for (var i = 0; i < N; i++) if (i % 4 !== 0) queue.push(i);
    var next = 0;
    function worker() {
      if (next >= queue.length) return Promise.resolve();
      var idx = queue[next++];
      return loadFrame(idx).then(worker, worker);
    }
    var workers = [];
    for (var w = 0; w < 4; w++) workers.push(worker());
    Promise.all(workers);
  }

  /* =======================================================
     CANVAS + DRAW
     ======================================================= */
  function resizeCanvas() {
    vw = Math.max(1, document.documentElement.clientWidth);
    vh = Math.max(1, window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    var rawW = Math.round(vw * dpr);
    CW = Math.min(1920, Math.max(1, rawW));
    CH = Math.max(1, Math.round(CW * (vh / vw)));
    if (canvas.width !== CW) canvas.width = CW;
    if (canvas.height !== CH) canvas.height = CH;
    ctx = canvas.getContext('2d');
    layoutDirty = true;
    needsDraw = true;
  }

  function targetLayout(s, dt) {
    var region = regionFor(s);
    var box = boxForFrame(fDraw);
    var bw = box[2] * IMG_W, bh = box[3] * IMG_H;
    var rw = region.x1 - region.x0, rh = region.y1 - region.y0;
    var scale = Math.min(rw / bw, rh / bh, region.cap) * 0.95;
    if (!isFinite(scale) || scale <= 0) scale = 0.5;
    /* center the measured box; if the object enters from the top of the
       frame (box top is 0), anchor its top to the region top instead */
    var cx = region.x0 + rw / 2;
    var tx = cx - (box[0] + box[2] / 2) * IMG_W * scale;
    var ty;
    if (box[1] < 0.012) {
      ty = region.y0 - box[1] * IMG_H * scale;
    } else {
      /* keep centered objects a little below the header gradient */
      var inset = geo.mobile ? 0 : 44;
      var cy = region.y0 + inset + (rh - inset) / 2;
      ty = cy - (box[1] + box[3] / 2) * IMG_H * scale;
    }
    var target = { tx: tx, ty: ty, scale: scale };
    if (!curLayout || reduced) {
      curLayout = target;
    } else {
      var k = 1 - Math.exp(-dt / 0.11);
      curLayout.tx += (target.tx - curLayout.tx) * k;
      curLayout.ty += (target.ty - curLayout.ty) * k;
      curLayout.scale += (target.scale - curLayout.scale) * k;
    }
    return curLayout;
  }

  function drawableFrame(i) {
    if (cache.has(i)) return i;
    for (var d = 1; d <= 7; d++) {
      if (i - d >= 0 && cache.has(i - d)) return i - d;
      if (i + d < N && cache.has(i + d)) return i + d;
    }
    return -1;
  }

  function paintFrame(i, alpha, layout) {
    if (alpha <= 0) return;
    var idx = drawableFrame(i);
    if (idx < 0) return;
    var slot = cache.get(idx);
    if (!slot) return;
    ctx.globalAlpha = alpha;
    ctx.drawImage(slot.canvas, layout.tx, layout.ty, IMG_W * layout.scale, IMG_H * layout.scale);
    ctx.globalAlpha = 1;
  }

  function drawScene(dt) {
    if (!ctx || !CW || !CH) return;
    var target = clamp(Math.round(fDraw), 0, N - 1);
    requestWindow(target);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, CW, CH);
    ctx.setTransform(CW / vw, 0, 0, CH / vh, 0, 0);

    var layout = targetLayout(s2, dt);
    var f = clamp(fDraw, 0, N - 1);
    var lo = Math.floor(f + 1e-6);
    var hi = Math.min(N - 1, lo + 1);
    var frac = f - lo;
    if (frac < 0.004 || lo === hi) {
      paintFrame(lo, 1, layout);
    } else {
      paintFrame(lo, 1, layout);
      paintFrame(hi, frac, layout);
    }
    needsDraw = false;
  }

  /* =======================================================
     TEXT / CARDS / RAIL / HINT
     ======================================================= */
  function textState(i, s) {
    var m = MOMENTS[i];
    if (i === 0 && s <= m.end) return { op: 1, y: 0 };
    if (s < m.start) {
      var a = ENTER[i];
      var t = clamp((s - a) / Math.max(0.001, m.start - a), 0, 1);
      var e = easeOut(t);
      return { op: e, y: (1 - e) * 62 };
    }
    if (s <= m.end) return { op: 1, y: 0 };
    if (i === MOMENTS.length - 1) return { op: 1, y: 0 };
    var t2 = clamp((s - m.end) / EXIT_DUR, 0, 1);
    var e2 = easeOut(t2);
    return { op: 1 - e2, y: -e2 * 70 };
  }

  function updateTexts(s) {
    for (var i = 0; i < momentEls.length; i++) {
      var item = momentEls[i];
      var st = textState(i, s);
      if (reduced) { st.op = st.op > 0.01 ? 1 : 0; st.y = 0; }
      var live = st.op > 0.004;
      if (item.live !== live) {
        item.live = live;
        item.el.classList.toggle('is-live', live);
        item.el.setAttribute('aria-hidden', live ? 'false' : 'true');
      }
      item.el.style.opacity = st.op.toFixed(3);
      item.el.style.transform = 'translate3d(0,' + st.y.toFixed(2) + 'px,0)';
    }

    /* cards for moment 5 */
    var m5 = MOMENTS[MOMENTS.length - 1];
    var tC = clamp((s - CARD_IN) / Math.max(0.001, m5.start - CARD_IN), 0, 1);
    var eC = easeOut(tC);
    var cardOp = eC;
    var cardY = (1 - eC) * 40;
    if (reduced) { cardOp = cardOp > 0.01 ? 1 : 0; cardY = 0; }
    cardsWrap.style.opacity = cardOp.toFixed(3);
    if (cardsTrack) cardsTrack.style.transform = 'translate3d(0,' + cardY.toFixed(2) + 'px,0)';

    /* rail active state */
    var active = 0;
    for (var k = 0; k < MOMENTS.length; k++) {
      if (s >= ENTER[k] - 0.04) active = k;
    }
    if (active !== lastS) {
      lastS = active;
      var btns = railEl.querySelectorAll('.rail-btn');
      Array.prototype.forEach.call(btns, function (b, bi) {
        if (bi === active) b.setAttribute('aria-current', 'true');
        else b.removeAttribute('aria-current');
      });
    }

    /* hint only at the very start */
    var hideHint = s > 0.08 || window.scrollY > 24;
    if (hideHint !== lastHintHidden) {
      lastHintHidden = hideHint;
      hintEl.classList.toggle('is-hidden', hideHint);
    }
  }

  function updateHeader() {
    if (!headerEl) return;
    var solid = (window.scrollY + 74) >= (scene.offsetTop + scene.offsetHeight);
    var state = solid ? 'solid' : 'over';
    if (state !== lastHeaderState) {
      lastHeaderState = state;
      headerEl.setAttribute('data-state', state);
    }
  }

  /* =======================================================
     MAIN LOOP
     ======================================================= */
  function currentS() {
    var max = Math.max(1, scene.offsetHeight - vh);
    var p = clamp((window.scrollY - scene.offsetTop) / max, 0, 1);
    return p * TOTAL_S;
  }

  function tick(now) {
    rafId = window.requestAnimationFrame(tick);
    if (!started) return;
    var dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;

    updateHeader();

    var rect = scene.getBoundingClientRect();
    var visible = rect.bottom > -20 && rect.top < vh + 20;
    if (!visible) return;

    var S = currentS();

    if (reduced) {
      s1 = S; s2 = S;
      restTarget = Math.round(frameAt(S));
      fDraw = restTarget;
      restMode = true;
    } else {
      var k = 1 - Math.exp(-dt / 0.095);
      s1 += (S - s1) * k;
      s2 += (s1 - s2) * k;
      var raw = frameAt(s2);
      var still = Math.abs(S - s2) < 0.0018 && Math.abs(s1 - s2) < 0.004;
      if (still) {
        if (!restMode) { restMode = true; restTarget = Math.round(raw); }
        fDraw += (restTarget - fDraw) * (1 - Math.exp(-dt / 0.07));
        if (Math.abs(restTarget - fDraw) < 0.004) fDraw = restTarget;
      } else {
        restMode = false;
        fDraw = raw;
      }
    }

    updateTexts(S);

    var target = Math.round(fDraw);
    if (cache.has(Math.floor(fDraw)) || cache.has(Math.ceil(fDraw)) ||
        Math.abs(fDraw - lastDrawnF) > 0.0004 || needsDraw || layoutDirty) {
      drawScene(dt);
      lastDrawnF = fDraw;
      layoutDirty = false;
    } else {
      /* even when nothing is drawable yet, keep the wanted window warm */
      requestWindow(target);
    }
  }

  /* =======================================================
     EVENTS
     ======================================================= */
  function onResize() {
    if (!started) return;
    resizeCanvas();
    measure();
    curLayout = null;
    needsDraw = true;
  }

  function bindEvents() {
    momentsWrap.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-device]');
      if (!btn) return;
      setDevice(btn.getAttribute('data-device'), true);
    });

    railEl.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-rail]');
      if (!btn) return;
      var i = parseInt(btn.getAttribute('data-rail'), 10);
      var m = MOMENTS[i];
      if (!m) return;
      var targetS = (m.start + m.end) / 2;
      var max = Math.max(1, scene.offsetHeight - window.innerHeight);
      var y = scene.offsetTop + (targetS / TOTAL_S) * max;
      window.scrollTo({ top: y, behavior: reduced ? 'auto' : 'smooth' });
    });

    window.addEventListener('kavora:device', function (e) {
      if (!e.detail) return;
      var id = e.detail.deviceId;
      if (id && id !== selectedDevice) {
        selectedDevice = id;
        updateDeviceUi(id);
      }
    });

    var resizeTimer = 0;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(onResize, 120);
    });
    window.addEventListener('orientationchange', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(onResize, 250);
    });

    var rm = window.matchMedia('(prefers-reduced-motion: reduce)');
    reduced = rm.matches;
    var onRm = function () { reduced = rm.matches; needsDraw = true; };
    if (rm.addEventListener) rm.addEventListener('change', onRm);
    else if (rm.addListener) rm.addListener(onRm);

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        if (inited) measure();
      });
    }
    window.addEventListener('load', function () { if (inited) measure(); });
  }

  /* =======================================================
     PUBLIC API
     ======================================================= */
  function preloadEveryFourth(onProgress) {
    var list = [];
    for (var i = 0; i < N; i += 4) list.push(i);
    var next = 0, done = 0, total = list.length;
    function worker() {
      if (next >= list.length) return Promise.resolve();
      var idx = list[next++];
      return decodeFrame(idx).then(function (ok) {
        done++;
        if (onProgress) onProgress(done, total);
        return worker();
      });
    }
    var workers = [];
    for (var w = 0; w < 8; w++) workers.push(worker());
    return Promise.all(workers);
  }

  window.KavoraScene = {
    init: function (onProgress) {
      if (inited) return Promise.resolve();
      inited = true;
      buildDom();
      bindEvents();

      var tmpW = Math.max(1, document.documentElement.clientWidth);
      var tmpH = Math.max(1, window.innerHeight);
      var mobileFrames = (tmpW <= 899) || (tmpH > tmpW && tmpW <= 1100);
      framesDir = BASE + 'assets/frames/' + (mobileFrames ? 'mobile' : 'desktop') + '/';

      images = [];
      for (var i = 0; i < N; i++) images.push(makeImageRecord());
      slots = [];
      for (var s = 0; s < POOL_SIZE; s++) {
        var c = document.createElement('canvas');
        c.width = POOL_W; c.height = POOL_H;
        var cx = c.getContext('2d', { willReadFrequently: true });
        slots.push({ canvas: c, ctx: cx, frame: -1 });
      }
      cache = new Map();

      selectedDevice = CFG.defaultDevice;
      updateDeviceUi(selectedDevice);
      measure();
      resizeCanvas();

      return preloadEveryFourth(onProgress);
    },

    start: function () {
      if (started) return;
      started = true;
      resizeCanvas();
      measure();
      curLayout = null;
      var S0 = currentS();
      s1 = S0; s2 = S0;
      fDraw = reduced ? Math.round(frameAt(S0)) : frameAt(S0);
      restMode = false;
      lastT = performance.now();
      needsDraw = true;
      updateTexts(S0);
      updateHeader();
      backgroundLoad();
      if (!rafId) rafId = window.requestAnimationFrame(tick);
    },

    refresh: function () {
      if (!started) return;
      resizeCanvas();
      measure();
      curLayout = null;
      needsDraw = true;
    },

    getFrameAt: frameAt,
    getSelectedDevice: function () { return selectedDevice; },
    getDebug: function () {
      return {
        s1: s1, s2: s2, fDraw: fDraw, targetS: currentS(), restMode: restMode,
        restTarget: restTarget, isMobile: isMobile, cached: cache.size,
        decoded: images.filter(function (r) { return r.state === 4; }).length,
        loaded: images.filter(function (r) { return r.state >= 2 && r.state !== 5; }).length,
        layout: curLayout, geo: geo, window: [windowLo, windowHi]
      };
    }
  };
})();
