/* =========================================================
   کاوورا — ساخت صفحه، بخش‌ها، انتخاب‌گرها، منوی موبایل و شروع
   همه‌ی نوشته‌ها از فایل config.js خوانده می‌شوند.
   ========================================================= */
(function () {
  'use strict';

  document.documentElement.classList.add('js');

  var CFG = window.KAVORA;
  var BASE = window.KAVORA_BASE || '';
  var U = window.KavoraUtil;
  var CART = window.KavoraCart;
  var pageStart = (window.performance && performance.now) ? performance.now() : Date.now();

  var hp = (window.performance && performance.now) ? function () { return performance.now(); } : function () { return Date.now(); };
  function now() { return hp(); }

  var headerEl, headerInner, mobileMenuEl, menuToggleBtn, loaderEl, loaderFill;
  var selectedDevice = CFG.defaultDevice;
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var loaderFinished = false;
  var progressValue = 0;

  function byKey(list, key, val) {
    for (var i = 0; i < list.length; i++) if (list[i][key] === val) return list[i];
    return null;
  }

  function brandHtml() {
    var b = CFG.brand || '';
    var name = CFG.brandName || b;
    var dot = b.indexOf(name) === 0 && b.length > name.length ? b.slice(name.length) : '';
    if (!dot) return b;
    return name + '<span class="brand-dot">' + dot + '</span>';
  }

  function altBag(p) { return 'بسته قهوه‌ی ' + p.name; }

  function selectedGrindId() {
    var dev = byKey(CFG.devices, 'id', selectedDevice) || byKey(CFG.devices, 'id', CFG.defaultDevice);
    return dev ? dev.grind : CFG.defaultGrind;
  }

  /* =======================================================
     HEADER
     ======================================================= */
  function buildHeader() {
    headerEl = document.getElementById('siteHeader');
    headerInner = document.getElementById('headerInner');

    headerInner.innerHTML =
      '<a class="brand" href="#scene" aria-label="' + CFG.brandName + ' — ' + CFG.common.toTop + '">' + brandHtml() + '</a>' +
      '<nav class="main-nav" aria-label="' + CFG.header.menuLabel + '">' +
        CFG.header.nav.map(function (n) { return '<a href="' + n.href + '">' + n.label + '</a>'; }).join('') +
      '</nav>' +
      '<button class="header-cart" id="headerCart" type="button"><span class="cart-count" id="headerCartCount"></span></button>' +
      '<button class="menu-toggle" id="menuToggle" type="button" aria-label="' + CFG.header.menuOpenAria + '" aria-expanded="false" aria-controls="mobileMenu"><span></span><span></span></button>';

    menuToggleBtn = document.getElementById('menuToggle');
    menuToggleBtn.addEventListener('click', openMenu);
    var cartBtn = document.getElementById('headerCart');
    if (cartBtn) cartBtn.addEventListener('click', function () { CART.open(); });
    updateHeaderCart();
  }

  function updateHeaderCart() {
    var el = document.getElementById('headerCartCount');
    if (!el) return;
    var text = CFG.cart.countPrefix + CFG.cart.separator + U.faDigits(CART.getCount());
    el.textContent = text;
    var btn = document.getElementById('headerCart');
    if (btn) btn.setAttribute('aria-label', text);
  }

  /* =======================================================
     MOBILE MENU
     ======================================================= */
  function buildMobileMenu() {
    mobileMenuEl = document.getElementById('mobileMenu');
    mobileMenuEl.innerHTML =
      '<div class="mobile-menu-top">' +
        '<a class="brand" href="#scene" aria-label="' + CFG.brandName + ' — ' + CFG.common.toTop + '">' + brandHtml() + '</a>' +
        '<button class="mobile-close" type="button" aria-label="' + CFG.header.menuCloseAria + '">×</button>' +
      '</div>' +
      '<nav class="mobile-nav" aria-label="' + CFG.header.menuLabel + '">' +
        CFG.header.nav.map(function (n) { return '<a href="' + n.href + '">' + n.label + '</a>'; }).join('') +
      '</nav>' +
      '<div class="mobile-menu-foot">' +
        '<span class="city">' + CFG.city.join(' / ') + '</span>' +
        '<a href="mailto:' + CFG.email + '" class="footer-email">' + CFG.email + '</a>' +
      '</div>';

    mobileMenuEl.querySelector('.mobile-close').addEventListener('click', closeMenu);
    Array.prototype.forEach.call(mobileMenuEl.querySelectorAll('a[href^="#"]'), function (a) {
      a.addEventListener('click', function () { closeMenu(false); });
    });

    document.addEventListener('keydown', function (e) {
      if (!mobileMenuEl.classList.contains('open')) return;
      if (e.key === 'Escape' || e.key === 'Esc') { e.preventDefault(); closeMenu(); return; }
      if (e.key === 'Tab') {
        var nodes = mobileMenuEl.querySelectorAll('a[href], button:not([disabled])');
        if (!nodes.length) return;
        var first = nodes[0], last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  }

  function openMenu() {
    if (mobileMenuEl.classList.contains('open')) return;
    mobileMenuEl.classList.add('open');
    mobileMenuEl.setAttribute('aria-hidden', 'false');
    menuToggleBtn.setAttribute('aria-expanded', 'true');
    document.body.classList.add('no-scroll');
    window.setTimeout(function () {
      var close = mobileMenuEl.querySelector('.mobile-close');
      if (close) close.focus();
    }, 80);
  }

  function closeMenu(restoreFocus) {
    if (!mobileMenuEl.classList.contains('open')) return;
    mobileMenuEl.classList.remove('open');
    mobileMenuEl.setAttribute('aria-hidden', 'true');
    menuToggleBtn.setAttribute('aria-expanded', 'false');
    var cartOpen = document.getElementById('cartLayer').classList.contains('open');
    if (!cartOpen) document.body.classList.remove('no-scroll');
    if (restoreFocus !== false) {
      try { menuToggleBtn.focus({ preventScroll: true }); } catch (e) { menuToggleBtn.focus(); }
    }
  }

  /* =======================================================
     SMOOTH SCROLL (header never hides the target)
     ======================================================= */
  function headerOffset() { return (headerEl ? headerEl.offsetHeight : 72) + 18; }

  function scrollToTarget(target) {
    if (!target) return;
    var y;
    if (target.id === 'scene') y = 0;
    else y = target.getBoundingClientRect().top + window.scrollY - headerOffset();
    y = Math.max(0, Math.round(y));
    window.scrollTo({ top: y, behavior: reduced ? 'auto' : 'smooth' });
  }

  function bindAnchorScrolling() {
    document.addEventListener('click', function (e) {
      var a = e.target.closest ? e.target.closest('a[href^="#"]') : null;
      if (!a) return;
      var href = a.getAttribute('href');
      if (!href || href.length < 2) return;
      var target = document.getElementById(href.slice(1));
      if (!target) return;
      e.preventDefault();
      scrollToTarget(target);
    });
  }

  /* =======================================================
     PRODUCTS
     ======================================================= */
  function headHtml(id, label, title, text, extraClass) {
    return '<div class="section-head ' + (extraClass || '') + '">' +
      '<div class="head-main reveal">' +
        '<div class="eyebrow">' + label + '</div>' +
        '<h2 class="section-title" id="' + id + '">' + U.titleLines(title) + '</h2>' +
      '</div>' +
      (text ? '<p class="head-desc reveal" style="--delay:90ms">' + text + '</p>' : '') +
    '</div>';
  }

  function roastBeans(count) {
    var html = '';
    for (var i = 0; i < 5; i++) html += U.beanSvg(i < count);
    return html;
  }

  function buildProducts() {
    var wrap = document.getElementById('productsWrap');
    var intro = CFG.productsIntro;
    var html = headHtml('productsTitle', intro.label, intro.title, intro.text);
    html += '<div class="products-grid">';
    CFG.products.forEach(function (p, idx) {
      html += '<article class="p-card reveal" id="product-' + p.id + '" data-product="' + p.id + '" style="background:' + p.color + ';--delay:' + (idx * 90) + 'ms">' +
        '<div class="p-card-top"><span class="p-badge' + (p.badge ? '' : ' is-empty') + '">' + (p.badge || '') + '</span></div>' +
        '<div class="p-bag-wrap"><img class="p-bag" src="' + BASE + p.image + '" alt="' + altBag(p) + '" loading="lazy" decoding="async"></div>' +
        '<div class="p-title-row"><h3 class="p-name">' + p.name + '</h3><span class="p-origin">' + p.origin + '</span></div>' +
        '<div class="p-rule"></div>' +
        '<div class="p-meta-row"><span class="p-meta-label">' + CFG.productLabels.roast + '</span>' +
          '<span class="beans" role="img" aria-label="' + CFG.productLabels.roastAria + ' ' + U.faDigits(p.roast) + ' ' + 'از' + ' ' + U.faDigits(5) + '">' + roastBeans(p.roast) + '</span></div>' +
        '<div class="p-meta-row"><span class="p-meta-label">' + CFG.productLabels.taste + '</span><span class="p-taste">' + p.taste + '</span></div>' +
        '<div class="p-bottom">' +
          '<span class="p-price">' + p.priceText + '</span>' +
          '<button class="btn btn-primary p-add" type="button" data-add-coffee="' + p.id + '">' + CFG.productLabels.add + '</button>' +
        '</div>' +
      '</article>';
    });
    html += '</div>';
    wrap.innerHTML = html;

    var sec = document.getElementById('products');
    sec.setAttribute('aria-labelledby', 'productsTitle');
  }

  /* =======================================================
     FINDER
     ======================================================= */
  var finderDevice = CFG.defaultDevice;
  var finderTaste = CFG.finder.tastes[0].id;

  function buildFinder() {
    var f = CFG.finder;
    var panel = document.getElementById('finderPanel');
    panel.innerHTML =
      '<div class="finder-quiz">' +
        '<div class="eyebrow">' + f.label + '</div>' +
        '<h2 class="section-title" id="finderTitle">' + U.titleLines(f.title) + '</h2>' +
        '<p class="head-desc">' + f.text + '</p>' +
        '<div class="q-block">' +
          '<h3 class="q-title">' + f.q1 + '</h3>' +
          '<div class="q-options" role="group" aria-label="' + f.q1 + '">' +
            CFG.devices.map(function (d) {
              return '<button class="q-pill" type="button" data-finder-device="' + d.id + '" aria-pressed="false">' + d.label + '</button>';
            }).join('') +
          '</div>' +
        '</div>' +
        '<div class="q-block">' +
          '<h3 class="q-title">' + f.q2 + '</h3>' +
          '<div class="q-options" role="group" aria-label="' + f.q2 + '">' +
            f.tastes.map(function (t) {
              return '<button class="q-pill" type="button" data-finder-taste="' + t.id + '" aria-pressed="false">' + t.label + '</button>';
            }).join('') +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="finder-result" id="finderResult"></div>';

    panel.addEventListener('click', function (e) {
      var db = e.target.closest('[data-finder-device]');
      if (db) { finderDevice = db.getAttribute('data-finder-device'); renderFinder(); return; }
      var tb = e.target.closest('[data-finder-taste]');
      if (tb) { finderTaste = tb.getAttribute('data-finder-taste'); renderFinder(); return; }
      var add = e.target.closest('[data-finder-add]');
      if (add) {
        var res = finderResult();
        if (res) CART.addCoffee(res.product.id, res.grind.id, 1);
      }
    });

    renderFinder();
  }

  function finderResult() {
    var taste = byKey(CFG.finder.tastes, 'id', finderTaste) || CFG.finder.tastes[0];
    var product = byKey(CFG.products, 'id', taste.product);
    var dev = byKey(CFG.devices, 'id', finderDevice) || byKey(CFG.devices, 'id', CFG.defaultDevice);
    var grind = byKey(CFG.grinds, 'id', dev.grind) || byKey(CFG.grinds, 'id', CFG.defaultGrind);
    if (!product) return null;
    return { taste: taste, product: product, device: dev, grind: grind };
  }

  function renderFinder() {
    var panel = document.getElementById('finderPanel');
    var res = finderResult();
    if (!panel || !res) return;
    var f = CFG.finder;
    panel.style.setProperty('--result-bg', res.product.color);

    Array.prototype.forEach.call(panel.querySelectorAll('[data-finder-device]'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-finder-device') === finderDevice ? 'true' : 'false');
    });
    Array.prototype.forEach.call(panel.querySelectorAll('[data-finder-taste]'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-finder-taste') === finderTaste ? 'true' : 'false');
    });

    var box = document.getElementById('finderResult');
    if (!box) return;
    box.innerHTML =
      '<div class="eyebrow">' + f.resultLabel + '</div>' +
      '<img class="result-bag" src="' + BASE + res.product.image + '" alt="' + altBag(res.product) + '" loading="lazy" decoding="async">' +
      '<h3 class="result-name">' + res.product.name + '</h3>' +
      '<div class="result-origin">' + res.product.origin + '</div>' +
      '<p class="result-reason">' + res.taste.reason + '</p>' +
      '<div class="result-grind">' + f.grindPrefix + ' ' + res.grind.label + '</div>' +
      '<div class="result-price">' + res.product.priceText + '</div>' +
      '<button class="btn btn-primary" type="button" data-finder-add="' + res.product.id + '">' + f.add + '</button>';
  }

  /* =======================================================
     WHY US
     ======================================================= */
  function decoBean(w, h, rot, accent) {
    var html = U.beanSvg(true, 'deco-bean' + (accent ? ' accent' : ''));
    return html.replace('<span class="', '<span style="width:' + w + 'px;height:' + h + 'px;transform:rotate(' + rot + 'deg)" class="');
  }

  function buildWhy() {
    var w = CFG.why, t = w.tiles;
    var wrap = document.getElementById('whyWrap');
    var beans = [[20, 30, -24, false], [22, 32, 14, false], [18, 27, -10, false], [24, 34, 22, false], [19, 29, -16, false], [22, 32, 8, true]];
    var html = headHtml('whyTitle', w.label, w.title, w.text);
    html += '<div class="why-grid">' +
      '<article class="tile tile-beans reveal">' +
        '<img class="tile-beans-img" src="' + BASE + 'images/beans.webp" alt="" loading="lazy" decoding="async">' +
        '<div class="tile-text"><h3>' + t.beans.title + '</h3><p>' + t.beans.text + '</p></div>' +
      '</article>' +
      '<article class="tile tile-grind reveal" style="--delay:90ms">' +
        '<img class="tile-grind-img" src="' + BASE + 'images/grind.webp" alt="" loading="lazy" decoding="async">' +
        '<div class="tile-text"><h3>' + t.grind.title + '</h3><p>' + t.grind.text + '</p></div>' +
      '</article>' +
      '<article class="tile tile-week reveal">' +
        '<span class="tile-tag">' + t.week.tag + '</span>' +
        '<div class="tile-text">' +
          '<h3>' + t.week.title + '</h3>' +
          '<p>' + t.week.text + '</p>' +
          '<div class="week-days" role="img" aria-label="' + t.week.days.join(' ') + '">' +
            t.week.days.map(function (d) { return '<span class="day">' + d + '</span>'; }).join('') +
          '</div>' +
        '</div>' +
      '</article>' +
      '<article class="tile tile-small reveal" style="--delay:90ms">' +
        '<div class="small-beans" aria-hidden="true">' + beans.map(function (b) { return decoBean(b[0], b[1], b[2], b[3]); }).join('') + '</div>' +
        '<div class="tile-text"><h3>' + t.small.title + '</h3><p>' + t.small.text + '</p></div>' +
      '</article>' +
    '</div>';
    wrap.innerHTML = html;
    document.getElementById('why').setAttribute('aria-labelledby', 'whyTitle');
  }

  /* =======================================================
     BREW GUIDE
     ======================================================= */
  var brewMethodId = 'drip';
  var brewCups = CFG.brew.cupsDefault;

  function buildBrew() {
    var b = CFG.brew;
    var wrap = document.getElementById('brewWrap');
    var sl = b.statsLabels;
    var html = headHtml('brewTitle', b.label, b.title, b.text);
    html += '<div class="brew-grid">' +
      '<div class="brew-content reveal">' +
        '<div class="brew-methods" role="group" aria-label="' + b.label + '">' +
          b.methods.map(function (m) {
            return '<button class="brew-method" type="button" data-brew-method="' + m.id + '" aria-pressed="false">' + m.label + '</button>';
          }).join('') +
        '</div>' +
        '<div class="brew-cups">' +
          '<span class="cups-label" id="brewCupsLabel">' + b.cupsLabel + '</span>' +
          '<div class="cups-control" role="group" aria-labelledby="brewCupsLabel">' +
            '<button class="cup-btn" type="button" data-cup="-1" aria-label="' + CFG.cart.minusAria + '">−</button>' +
            '<span class="cup-val" id="brewCupsVal" aria-live="polite">' + U.faDigits(brewCups) + '</span>' +
            '<button class="cup-btn" type="button" data-cup="1" aria-label="' + CFG.cart.plusAria + '">+</button>' +
          '</div>' +
        '</div>' +
        '<div class="brew-stats">' +
          '<div class="b-stat"><div class="b-stat-label">' + sl.coffee + '</div><div class="b-stat-val" id="brewStatCoffee"></div></div>' +
          '<div class="b-stat"><div class="b-stat-label">' + sl.water + '</div><div class="b-stat-val" id="brewStatWater"></div></div>' +
          '<div class="b-stat"><div class="b-stat-label">' + sl.temp + '</div><div class="b-stat-val" id="brewStatTemp"></div></div>' +
          '<div class="b-stat"><div class="b-stat-label">' + sl.time + '</div><div class="b-stat-val" id="brewStatTime"></div></div>' +
          '<div class="b-stat"><div class="b-stat-label">' + sl.grind + '</div><div class="b-stat-val" id="brewStatGrind"></div></div>' +
        '</div>' +
        '<ol class="brew-steps" id="brewSteps"></ol>' +
      '</div>' +
      '<div class="brew-photo reveal" style="--delay:100ms">' +
        '<img src="' + BASE + 'images/pour.webp" alt="ریختن قهوه از پارچ شیشه‌ای با شیر برنجی در قیف سرامیکی" loading="lazy" decoding="async">' +
      '</div>' +
    '</div>';
    wrap.innerHTML = html;
    document.getElementById('brew').setAttribute('aria-labelledby', 'brewTitle');

    wrap.addEventListener('click', function (e) {
      var mb = e.target.closest('[data-brew-method]');
      if (mb) {
        var id = mb.getAttribute('data-brew-method');
        if (!byKey(CFG.brew.methods, 'id', id)) return;
        brewMethodId = id;
        selectedDevice = id;
        updateBrew();
        window.dispatchEvent(new CustomEvent('kavora:device', { detail: { deviceId: id } }));
        return;
      }
      var cb = e.target.closest('[data-cup]');
      if (cb) {
        var delta = parseInt(cb.getAttribute('data-cup'), 10);
        brewCups = Math.max(CFG.brew.cupsMin, Math.min(CFG.brew.cupsMax, brewCups + delta));
        updateBrew();
      }
    });

    updateBrew();
  }

  function updateBrew() {
    var b = CFG.brew;
    var m = byKey(b.methods, 'id', brewMethodId) || b.methods[0];
    if (!m) return;

    Array.prototype.forEach.call(document.querySelectorAll('[data-brew-method]'), function (btn) {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-brew-method') === m.id ? 'true' : 'false');
    });

    var minus = document.querySelector('[data-cup="-1"]'), plus = document.querySelector('[data-cup="1"]');
    if (minus) minus.disabled = brewCups <= b.cupsMin;
    if (plus) plus.disabled = brewCups >= b.cupsMax;
    var cv = document.getElementById('brewCupsVal');
    if (cv) cv.textContent = U.faDigits(brewCups);

    var coffee = document.getElementById('brewStatCoffee');
    var water = document.getElementById('brewStatWater');
    var temp = document.getElementById('brewStatTemp');
    var time = document.getElementById('brewStatTime');
    var grind = document.getElementById('brewStatGrind');
    if (coffee) coffee.textContent = U.faNumber(m.coffee * brewCups) + ' ' + b.units.gram;
    if (water) water.textContent = U.faNumber(m.water * brewCups) + ' ' + b.units.ml + (m.waterIsEspresso ? ' ' + b.units.espressoWater : '');
    if (temp) temp.textContent = m.temp;
    if (time) time.textContent = m.time;
    if (grind) grind.textContent = m.grind;

    var steps = document.getElementById('brewSteps');
    if (steps) {
      steps.innerHTML = m.steps.map(function (s, i) {
        return '<li class="brew-step"><span class="step-num" aria-hidden="true">' + (b.stepNumbers[i] || U.faDigits(i + 1)) + '</span><span>' + s + '</span></li>';
      }).join('');
    }
  }

  /* =======================================================
     MONTHLY PLAN
     ======================================================= */
  function buildPlan() {
    var p = CFG.plan;
    var panel = document.getElementById('planPanel');
    panel.innerHTML =
      '<div class="plan-info on-dark">' +
        '<div class="eyebrow">' + p.label + '</div>' +
        '<h2 class="section-title" id="planTitle">' + U.titleLines(p.title) + '</h2>' +
        '<p class="plan-text">' + p.text + '</p>' +
        '<ul class="plan-points">' +
          p.points.map(function (pt) {
            return '<li class="plan-point"><span class="check" role="img" aria-label="' + p.checkAria + '">' + U.ICON_CHECK + '</span><span>' + pt + '</span></li>';
          }).join('') +
        '</ul>' +
        '<div class="plan-price">' + p.priceText + '</div>' +
        '<button class="btn btn-cream" type="button" data-add-plan>' + p.button + '</button>' +
      '</div>' +
      '<div class="plan-photo"><img src="' + BASE + 'images/latte.webp" alt="فنجان لاته با طرح قلب روی سطح روشن" loading="lazy" decoding="async"></div>';
  }

  /* =======================================================
     OUR STORY
     ======================================================= */
  function buildStory() {
    var s = CFG.story;
    var wrap = document.getElementById('storyWrap');
    wrap.innerHTML =
      '<div class="story-grid">' +
        '<div class="story-text reveal">' +
          '<div class="eyebrow">' + s.label + '</div>' +
          '<h2 class="section-title" id="storyTitle">' + U.titleLines(s.title) + '</h2>' +
          '<p class="story-large">' + s.large + '</p>' +
          '<p class="story-small">' + s.small + '</p>' +
          '<a class="btn btn-primary" href="#products">' + s.button + '</a>' +
        '</div>' +
        '<div class="story-photo reveal" style="--delay:100ms">' +
          '<img src="' + BASE + 'images/drip.webp" alt="دم‌آوری قهوه با قیف سرامیکی و شیر برنجی" loading="lazy" decoding="async">' +
        '</div>' +
      '</div>';
    document.getElementById('story').setAttribute('aria-labelledby', 'storyTitle');
  }

  /* =======================================================
     FAQ
     ======================================================= */
  function buildFaq() {
    var f = CFG.faq;
    var wrap = document.getElementById('faqWrap');
    var html = '<div class="faq-grid">' +
      '<div class="faq-intro reveal">' +
        '<div class="eyebrow">' + f.label + '</div>' +
        '<h2 class="section-title" id="faqTitle">' + U.titleLines(f.title) + '</h2>' +
        '<p class="head-desc">' + f.text + '</p>' +
        '<a class="faq-email" href="mailto:' + CFG.email + '" aria-label="' + CFG.footer.emailAria + '">' + CFG.email + '</a>' +
      '</div>' +
      '<div class="faq-list reveal" id="faqList" style="--delay:90ms">';
    f.items.forEach(function (it, i) {
      var open = i === 0;
      html += '<article class="faq-item' + (open ? ' open' : '') + '">' +
        '<h3 style="margin:0">' +
          '<button class="faq-q" type="button" id="faqQ' + i + '" aria-expanded="' + (open ? 'true' : 'false') + '" aria-controls="faqA' + i + '" data-faq="' + i + '">' +
            '<span>' + it.q + '</span><span class="faq-icon" aria-hidden="true"></span>' +
          '</button>' +
        '</h3>' +
        '<div class="faq-a" id="faqA' + i + '" role="region" aria-labelledby="faqQ' + i + '"><div class="faq-a-inner"><p>' + it.a + '</p></div></div>' +
      '</article>';
    });
    html += '</div></div>';
    wrap.innerHTML = html;
    document.getElementById('faq').setAttribute('aria-labelledby', 'faqTitle');

    document.getElementById('faqList').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-faq]');
      if (!btn) return;
      var item = btn.closest('.faq-item');
      if (!item || item.classList.contains('open')) return;
      Array.prototype.forEach.call(document.querySelectorAll('#faqList .faq-item'), function (el) {
        var isTarget = el === item;
        el.classList.toggle('open', isTarget);
        var b = el.querySelector('.faq-q');
        if (b) b.setAttribute('aria-expanded', isTarget ? 'true' : 'false');
      });
    });
  }

  /* =======================================================
     FOOTER
     ======================================================= */
  function buildFooter() {
    var f = CFG.footer;
    var foot = document.getElementById('siteFooter');
    foot.innerHTML =
      '<div class="container">' +
        '<div class="footer-cta reveal">' +
          '<h2 class="footer-title">' + U.titleLines(f.ctaTitle) + '</h2>' +
          '<a class="btn btn-cream" href="#products">' + f.ctaButton + '</a>' +
        '</div>' +
        '<div class="footer-cols">' +
          '<div class="footer-brand-col">' +
            '<a class="footer-brand" href="#scene" aria-label="' + CFG.brandName + ' — ' + CFG.common.toTop + '">' + brandHtml() + '</a>' +
            '<p class="footer-about">' + f.text + '</p>' +
          '</div>' +
          '<div class="footer-col">' +
            '<h4>' + f.colProducts + '</h4>' +
            '<ul>' +
              CFG.products.map(function (p) { return '<li><a href="#product-' + p.id + '">' + p.name + '</a></li>'; }).join('') +
              '<li><a href="#plan">' + f.planLink + '</a></li>' +
            '</ul>' +
          '</div>' +
          '<div class="footer-col">' +
            '<h4>' + f.colSections + '</h4>' +
            '<ul>' + CFG.header.nav.map(function (n) { return '<li><a href="' + n.href + '">' + n.label + '</a></li>'; }).join('') + '</ul>' +
          '</div>' +
          '<div class="footer-col">' +
            '<h4>' + f.colContact + '</h4>' +
            '<ul>' +
              '<li><span class="plain">' + CFG.city.join(' / ') + '</span></li>' +
              '<li><a class="footer-email" href="mailto:' + CFG.email + '" aria-label="' + f.emailAria + '">' + CFG.email + '</a></li>' +
            '</ul>' +
          '</div>' +
        '</div>' +
        '<div class="footer-bottom">' +
          '<span>© ' + CFG.year + ' ' + CFG.brand + ' ' + f.copyrightTail + '</span>' +
          '<a href="#scene">' + f.backToTop + '</a>' +
        '</div>' +
      '</div>';
  }

  /* =======================================================
     REVEAL ON SCROLL
     ======================================================= */
  function initReveal() {
    var els = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
    if (!('IntersectionObserver' in window)) {
      els.forEach(function (el) { el.classList.add('in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('in');
          io.unobserve(en.target);
        }
      });
    }, { rootMargin: '0px 0px -7% 0px', threshold: 0.06 });
    els.forEach(function (el) { io.observe(el); });
  }

  /* =======================================================
     ADD-TO-CART (products, finder, plan)
     ======================================================= */
  function bindAddButtons() {
    document.addEventListener('click', function (e) {
      var coffee = e.target.closest ? e.target.closest('[data-add-coffee]') : null;
      if (coffee) {
        CART.addCoffee(coffee.getAttribute('data-add-coffee'), selectedGrindId(), 1);
        return;
      }
      var plan = e.target.closest ? e.target.closest('[data-add-plan]') : null;
      if (plan) {
        CART.addPlan(1);
      }
    });
  }

  /* =======================================================
     DEVICE SYNC (scene ↔ brew ↔ cart default grind)
     ======================================================= */
  function bindDeviceSync() {
    window.addEventListener('kavora:device', function (e) {
      if (!e.detail || !e.detail.deviceId) return;
      selectedDevice = e.detail.deviceId;
      if (byKey(CFG.brew.methods, 'id', selectedDevice) && brewMethodId !== selectedDevice) {
        brewMethodId = selectedDevice;
        updateBrew();
      }
    });
    window.addEventListener('kavora:cartchange', updateHeaderCart);
  }

  /* =======================================================
     LOADER + BOOT
     ======================================================= */
  function setProgress(done, total) {
    progressValue = total ? done / total : 0;
    if (loaderFill) loaderFill.style.transform = 'scaleX(' + progressValue.toFixed(4) + ')';
  }

  function finishLoader() {
    if (loaderFinished) return;
    loaderFinished = true;
    if (progressValue >= 0.9999 && loaderFill) loaderFill.style.transform = 'scaleX(1)';
    loaderEl.classList.add('done');
    document.body.classList.remove('is-loading');
    window.setTimeout(function () { loaderEl.style.display = 'none'; }, 650);
    window.KavoraScene.start();
    updateHeaderCart();
  }

  function boot() {
    loaderEl = document.getElementById('loader');
    loaderFill = document.getElementById('loaderFill');
    var lb = document.getElementById('loaderBrand');
    if (lb) lb.innerHTML = brandHtml();

    /* keep the skip link text from config's spirit; it is interface text, not marketing copy */
    buildHeader();
    buildMobileMenu();
    buildProducts();
    buildFinder();
    buildWhy();
    buildBrew();
    buildPlan();
    buildStory();
    buildFaq();
    buildFooter();
    bindAnchorScrolling();
    bindAddButtons();
    bindDeviceSync();

    var rmq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    if (rmq) {
      var onR = function () { reduced = rmq.matches; };
      if (rmq.addEventListener) rmq.addEventListener('change', onR);
      else if (rmq.addListener) rmq.addListener(onR);
    }

    initReveal();
    updateHeaderCart();

    /* loading: every 4th frame first; never more than 6 seconds including the fade */
    var ready = window.KavoraScene.init(setProgress);
    var elapsed = now() - pageStart;
    var timeout = new Promise(function (resolve) { setTimeout(resolve, Math.max(120, 5350 - elapsed)); });
    var minimum = new Promise(function (resolve) { setTimeout(resolve, 520); });
    Promise.all([Promise.race([ready, timeout]), minimum]).then(finishLoader, finishLoader);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
