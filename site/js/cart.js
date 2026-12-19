/* =========================================================
   کاوورا — ابزارها، سبد خرید، پیام‌ها
   ========================================================= */
(function () {
  'use strict';

  var CFG = window.KAVORA;
  var BASE = window.KAVORA_BASE || '';
  var FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

  function faDigits(value) {
    return String(value).replace(/[0-9]/g, function (d) { return FA_DIGITS[+d]; });
  }

  function faNumber(n) {
    var s = String(Math.round(Number(n) || 0));
    var out = '';
    for (var i = 0; i < s.length; i++) {
      if (i > 0 && (s.length - i) % 3 === 0) out += '٬';
      out += FA_DIGITS[+s[i]];
    }
    return out;
  }

  function money(n) {
    return faNumber(n) + ' ' + (CFG.cart.currency || 'تومان');
  }

  function titleLines(title) {
    return String(title).split('/').map(function (line) {
      return '<span class="line">' + line.trim() + '</span>';
    }).join('');
  }

  function byId(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function beanSvg(filled, extraClass, title) {
    var cls = 'bean' + (extraClass ? ' ' + extraClass : '');
    if (filled) {
      return '<span class="' + cls + '" aria-hidden="true"><svg viewBox="0 0 14 20" focusable="false">' +
        '<ellipse cx="7" cy="10" rx="5.7" ry="8.9" fill="currentColor"/>' +
        '<path d="M7.1 1.7C4.1 6.2 10 13.8 6.9 18.4" fill="none" stroke="rgba(247,243,238,.72)" stroke-width="1.35" stroke-linecap="round"/>' +
        '</svg></span>';
    }
    return '<span class="' + cls + '" aria-hidden="true"><svg viewBox="0 0 14 20" focusable="false">' +
      '<ellipse cx="7" cy="10" rx="5.3" ry="8.5" fill="none" stroke="currentColor" stroke-width="1.35"/>' +
      '<path d="M7.1 2.2C4.4 6.4 9.8 13.6 6.9 17.8" fill="none" stroke="currentColor" opacity=".5" stroke-width="1.15" stroke-linecap="round"/>' +
      '</svg></span>';
  }

  var ICON_CHECK = '<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M2 6.3l2.5 2.5L10 3.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ICON_BAG = '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M9 11.5h14l1.2 14.2a2 2 0 0 1-2 2.3H9.8a2 2 0 0 1-2-2.3L9 11.5z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 11.5V9a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';

  window.KavoraUtil = {
    faDigits: faDigits,
    faNumber: faNumber,
    money: money,
    titleLines: titleLines,
    byId: byId,
    beanSvg: beanSvg,
    ICON_CHECK: ICON_CHECK,
    ICON_BAG: ICON_BAG
  };

  /* ---------------- toast ---------------- */
  var toastEl = document.getElementById('toast');
  var toastTimer = null;
  window.KavoraToast = {
    show: function (message) {
      if (!toastEl) return;
      toastEl.textContent = message;
      toastEl.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2300);
    }
  };

  /* ---------------- cart state ---------------- */
  var STORAGE_KEY = 'kavora_cart_v1';
  var items = [];
  var orderReady = false;
  var lastOrderText = '';
  var lastFocus = null;

  var elLayer = document.getElementById('cartLayer');
  var elHead = document.getElementById('cartHead');
  var elBody = document.getElementById('cartBody');
  var elFoot = document.getElementById('cartFoot');
  var elScrim = document.getElementById('cartScrim');
  var elPanel = document.getElementById('cartPanel');

  function product(id) {
    for (var i = 0; i < CFG.products.length; i++) if (CFG.products[i].id === id) return CFG.products[i];
    return null;
  }
  function grind(id) {
    for (var i = 0; i < CFG.grinds.length; i++) if (CFG.grinds[i].id === id) return CFG.grinds[i];
    return null;
  }
  function keyFor(item) {
    return item.type === 'plan' ? 'plan' : item.productId + '|' + item.grind;
  }
  function cleanItems(list) {
    if (!Array.isArray(list)) return [];
    var result = [];
    list.forEach(function (raw) {
      if (!raw || typeof raw !== 'object') return;
      var qty = Math.max(1, Math.min(99, Math.round(Number(raw.qty) || 1)));
      if (raw.type === 'plan') {
        result.push({ type: 'plan', productId: 'plan', grind: '', qty: qty });
        return;
      }
      if (raw.type === 'coffee' && product(raw.productId) && grind(raw.grind)) {
        result.push({ type: 'coffee', productId: raw.productId, grind: raw.grind, qty: qty });
      }
    });
    /* merge duplicates */
    var merged = [];
    result.forEach(function (it) {
      var k = keyFor(it), found = null;
      for (var i = 0; i < merged.length; i++) if (keyFor(merged[i]) === k) found = merged[i];
      if (found) found.qty = Math.min(99, found.qty + it.qty);
      else merged.push(it);
    });
    return merged;
  }

  function load() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      items = cleanItems(raw ? JSON.parse(raw) : []);
    } catch (e) {
      items = [];
    }
  }
  function save() {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items)); } catch (e) { /* storage may be off */ }
  }
  function emit() {
    window.dispatchEvent(new CustomEvent('kavora:cartchange', { detail: { count: count(), total: total() } }));
  }

  function count() {
    return items.reduce(function (sum, it) { return sum + it.qty; }, 0);
  }
  function total() {
    return items.reduce(function (sum, it) {
      if (it.type === 'plan') return sum + CFG.plan.price * it.qty;
      var p = product(it.productId);
      return sum + (p ? p.price * it.qty : 0);
    }, 0);
  }

  function itemLine(it) {
    if (it.type === 'plan') {
      return faNumber(it.qty) + ' × ' + CFG.plan.cartName + ' — ' + money(CFG.plan.price * it.qty);
    }
    var p = product(it.productId);
    var g = grind(it.grind);
    return faNumber(it.qty) + ' × ' + p.name + ' (' + CFG.cart.weight + ') — ' + CFG.cart.mailGrind + ': ' +
      (g ? g.label : '') + ' — ' + money(p.price * it.qty);
  }

  function buildOrderText() {
    var lines = [];
    lines.push(CFG.cart.mailGreeting);
    lines.push('');
    lines.push(CFG.cart.mailIntro);
    lines.push('');
    items.forEach(function (it) { lines.push(itemLine(it)); });
    lines.push('');
    lines.push(CFG.cart.mailTotal + ': ' + money(total()));
    lines.push('');
    lines.push(CFG.cart.mailDetailsTitle);
    lines.push(CFG.cart.mailName);
    lines.push(CFG.cart.mailPhone);
    lines.push(CFG.cart.mailAddress);
    lines.push('');
    lines.push(CFG.cart.mailThanks);
    return lines.join('\n');
  }

  function markChanged(silent) {
    orderReady = false;
    lastOrderText = '';
    save();
    emit();
    render();
    if (!silent) { /* the drawer is already open when this is called from inside */ }
  }

  /* ---------------- actions ---------------- */
  function addCoffee(productId, grindId, qty) {
    var p = product(productId);
    if (!p) return;
    if (!grind(grindId)) grindId = CFG.defaultGrind;
    qty = Math.max(1, Math.round(qty || 1));
    var k = productId + '|' + grindId;
    var found = null;
    items.forEach(function (it) { if (keyFor(it) === k) found = it; });
    if (found) found.qty = Math.min(99, found.qty + qty);
    else items.push({ type: 'coffee', productId: productId, grind: grindId, qty: qty });
    orderReady = false; lastOrderText = '';
    save(); emit(); render(); open();
    window.KavoraToast.show(p.name + ' — ' + CFG.cart.added);
  }

  function addPlan(qty) {
    qty = Math.max(1, Math.round(qty || 1));
    var found = null;
    items.forEach(function (it) { if (it.type === 'plan') found = it; });
    if (found) found.qty = Math.min(99, found.qty + qty);
    else items.push({ type: 'plan', productId: 'plan', grind: '', qty: qty });
    orderReady = false; lastOrderText = '';
    save(); emit(); render(); open();
    window.KavoraToast.show(CFG.plan.cartName + ' — ' + CFG.cart.added);
  }

  function changeQty(key, delta) {
    for (var i = 0; i < items.length; i++) {
      if (keyFor(items[i]) === key) {
        items[i].qty += delta;
        if (items[i].qty <= 0) items.splice(i, 1);
        markChanged();
        return;
      }
    }
  }
  function removeItem(key) {
    items = items.filter(function (it) { return keyFor(it) !== key; });
    markChanged();
  }
  function changeGrind(key, newGrind) {
    if (!grind(newGrind)) return;
    var idx = -1;
    for (var i = 0; i < items.length; i++) if (keyFor(items[i]) === key && items[i].type === 'coffee') idx = i;
    if (idx < 0) return;
    var it = items[idx];
    var newKey = it.productId + '|' + newGrind;
    if (newKey === key) return;
    var existing = null;
    for (var j = 0; j < items.length; j++) if (j !== idx && keyFor(items[j]) === newKey) existing = items[j];
    if (existing) {
      existing.qty = Math.min(99, existing.qty + it.qty);
      items.splice(idx, 1);
    } else {
      it.grind = newGrind;
    }
    markChanged();
  }

  /* ---------------- rendering ---------------- */
  function renderHead() {
    elHead.innerHTML = '<h2 id="cartTitle">' + CFG.cart.title + '</h2>' +
      '<button class="cart-close" type="button" data-action="close" aria-label="' + CFG.cart.closeAria + '">×</button>';
  }

  function renderBody() {
    if (!items.length) {
      elBody.innerHTML = '<div class="cart-empty">' +
        '<div class="cart-empty-icon">' + ICON_BAG + '</div>' +
        '<h3>' + CFG.cart.emptyTitle + '</h3>' +
        '<p>' + CFG.cart.emptyText + '</p>' +
        '<a class="btn btn-primary" href="#products" data-cart-close>' + CFG.cart.emptyButton + '</a>' +
        '</div>';
      return;
    }
    var html = '';
    items.forEach(function (it) {
      var k = keyFor(it);
      var isPlan = it.type === 'plan';
      var p = isPlan ? null : product(it.productId);
      if (!isPlan && !p) return;
      var g = isPlan ? null : grind(it.grind);
      var name = isPlan ? CFG.plan.cartName : p.name;
      var meta = isPlan ? CFG.plan.cartMeta : CFG.cart.weight;
      var img = BASE + (isPlan ? CFG.plan.cartImage : p.image);
      var price = (isPlan ? CFG.plan.price : p.price) * it.qty;
      html += '<article class="cart-item" data-key="' + k + '">' +
        '<div class="cart-thumb' + (isPlan ? ' cart-thumb--plan' : '') + '"><img src="' + img + '" alt="' + name + '" loading="lazy"></div>' +
        '<div class="cart-info">' +
          '<div class="cart-item-top">' +
            '<div><div class="cart-name">' + name + '</div><div class="cart-meta">' + meta + '</div></div>' +
            '<button class="cart-remove" type="button" data-action="remove" data-key="' + k + '">' + CFG.cart.remove + '</button>' +
          '</div>' +
          (isPlan ? '' :
            '<label class="cart-grind"><span>' + CFG.cart.grindPrefix + '</span>' +
              '<select data-action="grind" data-key="' + k + '" aria-label="' + CFG.cart.grindPrefix + ' ' + name + '">' +
                CFG.grinds.map(function (gr) {
                  return '<option value="' + gr.id + '"' + (g && gr.id === g.id ? ' selected' : '') + '>' + gr.label + '</option>';
                }).join('') +
              '</select></label>') +
          '<div class="cart-item-bottom">' +
            '<div class="qty">' +
              '<button type="button" data-action="minus" data-key="' + k + '" aria-label="' + CFG.cart.minusAria + '">−</button>' +
              '<span aria-live="polite">' + faDigits(it.qty) + '</span>' +
              '<button type="button" data-action="plus" data-key="' + k + '" aria-label="' + CFG.cart.plusAria + '">+</button>' +
            '</div>' +
            '<div class="cart-price">' + money(price) + '</div>' +
          '</div>' +
        '</div>' +
      '</article>';
    });
    elBody.innerHTML = html;
  }

  function renderFoot() {
    if (!items.length) { elFoot.innerHTML = ''; return; }
    var html = '<div class="cart-total-row"><span>' + CFG.cart.total + '</span><span class="cart-total-val">' + money(total()) + '</span></div>' +
      '<button class="btn btn-primary" type="button" data-action="order">' + CFG.cart.order + '</button>' +
      '<p class="cart-hint">' + CFG.cart.orderHint + '</p>';
    if (orderReady) {
      html += '<div class="order-box" role="status">' +
        '<strong>' + CFG.cart.orderReadyTitle + '</strong>' +
        '<p>' + CFG.cart.orderReadyText + ' <a href="mailto:' + CFG.email + '" class="footer-email" style="direction:ltr;display:inline-block;font-weight:600">' + CFG.email + '</a></p>' +
        '<button class="btn btn-outline" type="button" data-action="copy">' + CFG.cart.copy + '</button>' +
        '<span class="copy-status" id="copyStatus" aria-live="polite"></span>' +
        '</div>';
    }
    elFoot.innerHTML = html;
  }

  function render() {
    renderHead();
    renderBody();
    renderFoot();
    elLayer.setAttribute('aria-hidden', elLayer.classList.contains('open') ? 'false' : 'true');
  }

  /* ---------------- open / close ---------------- */
  function open() {
    if (elLayer.classList.contains('open')) return;
    lastFocus = document.activeElement;
    elLayer.classList.add('open');
    elLayer.setAttribute('aria-hidden', 'false');
    document.body.classList.add('no-scroll');
    window.setTimeout(function () {
      var first = elPanel.querySelector('.cart-close');
      if (first) first.focus();
    }, 80);
  }
  function close() {
    if (!elLayer.classList.contains('open')) return;
    elLayer.classList.remove('open');
    elLayer.setAttribute('aria-hidden', 'true');
    if (!document.getElementById('mobileMenu').classList.contains('open')) {
      document.body.classList.remove('no-scroll');
    }
    if (lastFocus && typeof lastFocus.focus === 'function') {
      try { lastFocus.focus({ preventScroll: true }); } catch (e) { lastFocus.focus(); }
    }
  }

  /* ---------------- order / copy ---------------- */
  function submitOrder() {
    if (!items.length) return;
    lastOrderText = buildOrderText();
    var subject = CFG.cart.mailSubject;
    var href = 'mailto:' + CFG.email + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(lastOrderText);
    orderReady = true;
    renderFoot();
    /* open the visitor's mail app */
    window.location.href = href;
  }

  function copyOrder(btn) {
    var status = document.getElementById('copyStatus');
    function done(ok) {
      if (!status) return;
      status.textContent = ok ? CFG.cart.copied : CFG.cart.copyFailed;
      if (ok && btn) {
        var old = btn.textContent;
        btn.textContent = CFG.cart.copied;
        setTimeout(function () { if (btn.isConnected) btn.textContent = old; }, 2200);
      }
    }
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = lastOrderText;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        document.body.removeChild(ta);
        done(!!ok);
      } catch (e) { done(false); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(lastOrderText).then(function () { done(true); }, fallback);
    } else {
      fallback();
    }
  }

  /* ---------------- events ---------------- */
  elLayer.addEventListener('click', function (e) {
    var closeLink = e.target.closest('[data-cart-close]');
    if (closeLink) { close(); return; }
    var actionEl = e.target.closest('[data-action]');
    if (!actionEl) return;
    var action = actionEl.getAttribute('data-action');
    var key = actionEl.getAttribute('data-key');
    if (action === 'close') close();
    else if (action === 'remove') removeItem(key);
    else if (action === 'minus') changeQty(key, -1);
    else if (action === 'plus') changeQty(key, 1);
    else if (action === 'order') submitOrder();
    else if (action === 'copy') copyOrder(actionEl);
  });

  elBody.addEventListener('change', function (e) {
    var sel = e.target.closest('select[data-action="grind"]');
    if (!sel) return;
    changeGrind(sel.getAttribute('data-key'), sel.value);
  });

  elScrim.addEventListener('click', close);

  document.addEventListener('keydown', function (e) {
    if (!elLayer.classList.contains('open')) return;
    if (e.key === 'Escape' || e.key === 'Esc') {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === 'Tab') {
      var focusables = elPanel.querySelectorAll('a[href], button:not([disabled]), select, input, [tabindex]:not([tabindex="-1"])');
      if (!focusables.length) return;
      var list = Array.prototype.slice.call(focusables).filter(function (el) { return el.offsetParent !== null; });
      if (!list.length) return;
      var first = list[0], last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      else if (elPanel.contains(document.activeElement) === false) { e.preventDefault(); first.focus(); }
    }
  });

  /* ---------------- public API ---------------- */
  load();
  renderHead(); renderBody(); renderFoot();

  window.KavoraCart = {
    addCoffee: addCoffee,
    addPlan: addPlan,
    open: open,
    close: close,
    getCount: count,
    getTotal: total,
    getItems: function () { return items.map(function (it) { return Object.assign({}, it); }); },
    buildOrderText: buildOrderText
  };

  /* let the rest of the app draw the first badge */
  window.addEventListener('DOMContentLoaded', emit);
})();
