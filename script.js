// ===============================================================
// Shared canvas helpers (used by the market charts and the race)
// ===============================================================
var ChartUtil = (function () {
  function setup(canvas) {
    var dpr = window.devicePixelRatio || 1;
    var w = canvas.clientWidth;
    var h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx: ctx, w: w, h: h };
  }

  function grid(ctx, w, h, left, top, bottom, lo, hi, format) {
    ctx.font = '12px Inter, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    ctx.lineWidth = 1;
    var ticks = 4;
    for (var i = 0; i <= ticks; i++) {
      var v = lo + (hi - lo) * (i / ticks);
      var y = bottom - (bottom - top) * (i / ticks);
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.beginPath();
      ctx.moveTo(left, y + 0.5);
      ctx.lineTo(w, y + 0.5);
      ctx.stroke();
      ctx.fillStyle = '#6f6f77';
      ctx.fillText(format(v), left - 8, y);
    }
  }

  function message(c, text) {
    c.ctx.fillStyle = '#6f6f77';
    c.ctx.font = '14px Inter, sans-serif';
    c.ctx.textAlign = 'center';
    c.ctx.textBaseline = 'middle';
    c.ctx.fillText(text, c.w / 2, c.h / 2);
  }

  return { setup: setup, grid: grid, message: message };
})();

// ===============================================================
// 1) Header: darken on scroll, progress line, current-section link
// ===============================================================
(function () {
  var links = document.querySelectorAll('.top nav a[href^="#"]:not(.pill)');
  var sections = Array.prototype.slice.call(document.querySelectorAll('main section[id]'));
  var bar = document.querySelector('.top');
  var prog = document.getElementById('progress-bar');

  function onScroll() {
    var y = window.scrollY;
    if (bar) bar.classList.toggle('scrolled', y > 40);
    if (prog) {
      var max = document.documentElement.scrollHeight - window.innerHeight;
      prog.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, y / max) : 0) + ')';
    }
    var probe = y + 160;
    var current = null;
    sections.forEach(function (s) { if (s.offsetTop <= probe) current = s.id; });
    Array.prototype.forEach.call(links, function (l) {
      l.classList.toggle('active', l.getAttribute('href') === '#' + current);
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();
})();

// ===============================================================
// 2) Hero background: slow grayscale smoke (WebGL) that bends
//    toward your cursor. Falls back to plain black without WebGL.
// ===============================================================
(function () {
  var canvas = document.getElementById('smoke');
  if (!canvas) return;
  var gl = canvas.getContext('webgl');
  if (!gl) return;

  var vs = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
  var fs = [
    'precision mediump float;',
    'uniform vec2 r; uniform vec2 m; uniform float t;',
    'float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
    'float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f);',
    '  return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }',
    'float fbm(vec2 p){ float v = 0.0, a = 0.5; for(int k = 0; k < 5; k++){ v += a * n(p); p = p * 2.02 + 7.3; a *= 0.5; } return v; }',
    'void main(){',
    '  vec2 uv = gl_FragCoord.xy / r.xy;',
    '  vec2 asp = vec2(r.x / r.y, 1.0);',
    '  vec2 d = (uv - m) * asp;',
    '  float g = exp(-dot(d, d) * 7.0);',
    '  vec2 w = uv - (uv - m) * g * 0.22;',
    '  vec2 p = w * asp * 1.6;',
    '  float s = t * 0.045;',
    '  vec2 q = vec2(fbm(p + s), fbm(p + vec2(5.2, 1.3) - s));',
    '  float f = fbm(p + 2.6 * q + vec2(s * 0.6, -s * 0.4));',
    '  float side = smoothstep(0.1, 1.0, uv.x) * 0.9 + 0.15;',
    '  float low = smoothstep(1.0, 0.0, uv.y) * 0.55 + 0.45;',
    '  float c = smoothstep(0.32, 0.88, f) * side * low;',
    '  gl_FragColor = vec4(vec3(c), 1.0);',
    '}'
  ].join('\n');

  function sh(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  }
  var v = sh(gl.VERTEX_SHADER, vs);
  var f = sh(gl.FRAGMENT_SHADER, fs);
  if (!v || !f) return;

  var prog = gl.createProgram();
  gl.attachShader(prog, v);
  gl.attachShader(prog, f);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);

  var buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  var uR = gl.getUniformLocation(prog, 'r');
  var uM = gl.getUniformLocation(prog, 'm');
  var uT = gl.getUniformLocation(prog, 't');
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var running = true;
  var target = [0.72, 0.5], cur = [0.72, 0.5];

  var hero = canvas.parentNode;
  if (!reduce && hero) {
    hero.addEventListener('mousemove', function (e) {
      var rect = canvas.getBoundingClientRect();
      target[0] = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      target[1] = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
    });
  }

  function size() {
    var scale = 0.5; // half resolution is plenty for soft smoke
    var w = Math.max(2, Math.floor(canvas.clientWidth * scale));
    var h = Math.max(2, Math.floor(canvas.clientHeight * scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  }

  function draw(ms) {
    size();
    cur[0] += (target[0] - cur[0]) * 0.06;
    cur[1] += (target[1] - cur[1]) * 0.06;
    gl.uniform2f(uR, canvas.width, canvas.height);
    gl.uniform2f(uM, cur[0], cur[1]);
    gl.uniform1f(uT, ms / 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  function loop(ms) {
    if (!running) return;
    draw(ms);
    requestAnimationFrame(loop);
  }

  if (reduce) {
    draw(9000);
    window.addEventListener('resize', function () { draw(9000); });
  } else {
    requestAnimationFrame(loop);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        var visible = entries[0].isIntersecting;
        if (visible && !running) { running = true; requestAnimationFrame(loop); }
        if (!visible) running = false;
      }).observe(canvas);
    }
  }
})();

// ===============================================================
// 3) Stock market simulation
//    Priority: best price first, then earliest arrival.
//    A trade happens at the price of the order that arrived first.
// ===============================================================
(function () {
  var form = document.getElementById('order-form');
  if (!form) return;

  var setup = ChartUtil.setup;
  var drawGrid = ChartUtil.grid;

  var buyBook = document.getElementById('buy-book');
  var sellBook = document.getElementById('sell-book');
  var tradeLog = document.getElementById('trade-log');
  var msg = document.getElementById('msg');
  var toggleBtn = document.getElementById('toggle');
  var resetBtn = document.getElementById('reset');
  var priceCanvas = document.getElementById('chart-price');
  var depthCanvas = document.getElementById('chart-depth');

  var stLast = document.getElementById('st-last');
  var stMedian = document.getElementById('st-median');
  var stTrades = document.getElementById('st-trades');
  var stVolume = document.getElementById('st-volume');

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var buys, sells, trades, nextId, shown, medians, volume, mid, timer, paused;

  // small deterministic random so the opening looks the same each visit
  var seedValue = 7;
  function rand() {
    seedValue = (seedValue * 16807) % 2147483647;
    return (seedValue - 1) / 2147483646;
  }

  // running median (a sorted list is fine at this size; the C++ version uses two heaps)
  var sortedPrices;
  function median() {
    var n = sortedPrices.length;
    if (!n) return null;
    return n % 2 ? sortedPrices[(n - 1) / 2] : (sortedPrices[n / 2 - 1] + sortedPrices[n / 2]) / 2;
  }
  function insertSorted(x) {
    var lo = 0, hi = sortedPrices.length;
    while (lo < hi) {
      var m = (lo + hi) >> 1;
      if (sortedPrices[m] < x) lo = m + 1; else hi = m;
    }
    sortedPrices.splice(lo, 0, x);
  }

  function sortBooks() {
    buys.sort(function (a, b) { return b.price - a.price || a.id - b.id; });
    sells.sort(function (a, b) { return a.price - b.price || a.id - b.id; });
  }

  function match() {
    var made = 0;
    while (buys.length && sells.length && buys[0].price >= sells[0].price) {
      var b = buys[0], s = sells[0];
      var qty = Math.min(b.qty, s.qty);
      var price = b.id < s.id ? b.price : s.price;
      trades.push({ buyId: b.id, sellId: s.id, qty: qty, price: price });
      insertSorted(price);
      medians.push(median());
      volume += qty;
      mid = price;
      b.qty -= qty;
      s.qty -= qty;
      if (b.qty === 0) buys.shift();
      if (s.qty === 0) sells.shift();
      made++;
    }
    return made;
  }

  function addOrder(side, price, qty) {
    var order = { id: nextId++, price: price, qty: qty };
    if (side === 'buy') buys.push(order); else sells.push(order);
    sortBooks();
    var made = match();
    render();
    return made;
  }

  function row(left, right, cls) {
    var li = document.createElement('li');
    if (cls) li.className = cls;
    var a = document.createElement('span');
    var b = document.createElement('span');
    a.textContent = left;
    b.textContent = right;
    li.appendChild(a);
    li.appendChild(b);
    return li;
  }
  function empty(list, text) {
    var li = document.createElement('li');
    li.className = 'empty';
    li.textContent = text;
    list.appendChild(li);
  }

  function renderLists() {
    buyBook.textContent = '';
    sellBook.textContent = '';
    tradeLog.textContent = '';

    if (!buys.length) empty(buyBook, 'No buy orders');
    buys.slice(0, 6).forEach(function (o) { buyBook.appendChild(row(o.qty + ' shares', '$' + o.price)); });

    if (!sells.length) empty(sellBook, 'No sell orders');
    sells.slice(0, 6).forEach(function (o) { sellBook.appendChild(row(o.qty + ' shares', '$' + o.price)); });

    if (!trades.length) empty(tradeLog, 'No trades yet');
    for (var i = trades.length - 1; i >= Math.max(0, trades.length - 14); i--) {
      var t = trades[i];
      tradeLog.appendChild(row(t.qty + ' shares', '$' + t.price, i >= shown ? 'new' : ''));
    }
    shown = trades.length;

    var m = median();
    stLast.textContent = trades.length ? '$' + trades[trades.length - 1].price : '–';
    stMedian.textContent = m === null ? '–' : '$' + (m % 1 ? m.toFixed(1) : m);
    stTrades.textContent = trades.length;
    stVolume.textContent = volume;
  }

  function niceRange(lo, hi) {
    if (lo === hi) { lo -= 1; hi += 1; }
    var pad = (hi - lo) * 0.15;
    return [Math.floor(lo - pad), Math.ceil(hi + pad)];
  }

  function drawPrice() {
    var c = setup(priceCanvas);
    var ctx = c.ctx, w = c.w, h = c.h;
    var left = 46, top = 10, bottom = h - 24;

    if (trades.length < 2) { ChartUtil.message(c, 'Waiting for trades'); return; }

    var windowSize = 60;
    var start = Math.max(0, trades.length - windowSize);
    var pts = trades.slice(start);
    var med = medians.slice(start);
    var all = pts.map(function (t) { return t.price; }).concat(med);
    var r = niceRange(Math.min.apply(null, all), Math.max.apply(null, all));
    var lo = r[0], hi = r[1];

    drawGrid(ctx, w, h, left, top, bottom, lo, hi, function (v) { return '$' + Math.round(v); });

    function X(i) { return left + (w - left - 8) * (pts.length === 1 ? 0 : i / (pts.length - 1)); }
    function Y(v) { return bottom - (bottom - top) * ((v - lo) / (hi - lo)); }

    var grad = ctx.createLinearGradient(0, top, 0, bottom);
    grad.addColorStop(0, 'rgba(255,255,255,0.18)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.beginPath();
    ctx.moveTo(X(0), bottom);
    pts.forEach(function (t, i) { ctx.lineTo(X(i), Y(t.price)); });
    ctx.lineTo(X(pts.length - 1), bottom);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    pts.forEach(function (t, i) { if (i) ctx.lineTo(X(i), Y(t.price)); else ctx.moveTo(X(i), Y(t.price)); });
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.beginPath();
    med.forEach(function (m, i) { if (i) ctx.lineTo(X(i), Y(m)); else ctx.moveTo(X(i), Y(m)); });
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = '#9a9aa2';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.setLineDash([]);

    var lx = X(pts.length - 1), ly = Y(pts[pts.length - 1].price);
    ctx.beginPath();
    ctx.arc(lx, ly, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();

    ctx.fillStyle = '#6f6f77';
    ctx.font = '12px Inter, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('Last ' + pts.length + ' trades', w - 8, h - 6);
  }

  function drawDepth() {
    var c = setup(depthCanvas);
    var ctx = c.ctx, w = c.w, h = c.h;
    var left = 34, top = 10, bottom = h - 24;

    function levels(list) {
      var map = {};
      list.forEach(function (o) { map[o.price] = (map[o.price] || 0) + o.qty; });
      return Object.keys(map).map(function (p) { return { price: +p, qty: map[p] }; });
    }
    var bl = levels(buys), sl = levels(sells);

    if (!bl.length && !sl.length) { ChartUtil.message(c, 'The book is empty'); return; }

    var prices = bl.concat(sl).map(function (l) { return l.price; });
    var pLo = Math.min.apply(null, prices) - 2;
    var pHi = Math.max.apply(null, prices) + 2;
    var qMax = Math.max.apply(null, bl.concat(sl).map(function (l) { return l.qty; }));
    qMax = Math.max(10, Math.ceil(qMax / 5) * 5);

    drawGrid(ctx, w, h, left, top, bottom, 0, qMax, function (v) { return Math.round(v); });

    var span = pHi - pLo;
    var barW = Math.max(6, Math.min(26, (w - left) / (span + 1) * 0.7));
    function X(p) { return left + 8 + (w - left - 16) * ((p - pLo) / span); }
    function H(q) { return (bottom - top) * (q / qMax); }

    var pat = document.createElement('canvas');
    pat.width = 6; pat.height = 6;
    var pc = pat.getContext('2d');
    pc.strokeStyle = '#f4f4f5';
    pc.lineWidth = 1.5;
    pc.beginPath();
    pc.moveTo(0, 6); pc.lineTo(6, 0);
    pc.moveTo(-1, 1); pc.lineTo(1, -1);
    pc.moveTo(5, 7); pc.lineTo(7, 5);
    pc.stroke();
    var hatch = ctx.createPattern(pat, 'repeat');

    bl.forEach(function (l) {
      ctx.fillStyle = '#f4f4f5';
      ctx.fillRect(X(l.price) - barW / 2, bottom - H(l.qty), barW, H(l.qty));
    });
    sl.forEach(function (l) {
      var x = X(l.price) - barW / 2, y = bottom - H(l.qty);
      ctx.fillStyle = hatch;
      ctx.fillRect(x, y, barW, H(l.qty));
      ctx.strokeStyle = '#f4f4f5';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 0.75, y + 0.75, barW - 1.5, H(l.qty) - 1.5);
    });

    ctx.fillStyle = '#6f6f77';
    ctx.font = '12px Inter, sans-serif';
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillText('$' + pLo, left, h - 6);
    ctx.textAlign = 'right';
    ctx.fillText('$' + pHi, w - 2, h - 6);
    ctx.textAlign = 'center';
    if (mid) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(X(mid) + 0.5, top);
      ctx.lineTo(X(mid) + 0.5, bottom);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#a1a1a8';
      ctx.fillText('Last $' + mid, X(mid), h - 6);
    }
  }

  function render() {
    renderLists();
    drawPrice();
    drawDepth();
  }

  function randomOrder() {
    var drift = Math.round((rand() - 0.5) * 2);
    mid = Math.max(60, Math.min(140, mid + drift));
    var side = rand() < 0.5 ? 'buy' : 'sell';
    var spread = Math.round((rand() - 0.42) * 8);
    var price = side === 'buy' ? mid - 2 + spread : mid + 2 - spread;
    price = Math.max(50, price);
    var qty = 3 + Math.floor(rand() * 18);
    addOrder(side, price, qty);
  }

  function schedule() {
    clearTimeout(timer);
    if (paused) return;
    timer = setTimeout(function () {
      randomOrder();
      if (buys.length > 14) buys.length = 14;
      if (sells.length > 14) sells.length = 14;
      schedule();
    }, 650);
  }

  function reset() {
    buys = []; sells = []; trades = []; medians = []; sortedPrices = [];
    nextId = 1; shown = 0; volume = 0; mid = 100; seedValue = 7;
    render();
  }

  function start() {
    reset();
    for (var i = 0; i < 28; i++) randomOrder();
    render();
    if (reduce) { paused = true; toggleBtn.textContent = 'Resume'; toggleBtn.setAttribute('aria-pressed', 'true'); }
    else schedule();
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var side = document.getElementById('side').value;
    var price = parseInt(document.getElementById('price').value, 10);
    var qty = parseInt(document.getElementById('qty').value, 10);
    if (!(price > 0) || !(qty > 0)) {
      msg.textContent = 'Enter a price and a quantity above zero.';
      return;
    }
    var made = addOrder(side, price, qty);
    msg.textContent = made
      ? 'Order placed. It matched and made ' + made + (made === 1 ? ' trade.' : ' trades.')
      : 'Order placed. It is waiting in the book because no price meets it yet.';
  });

  toggleBtn.addEventListener('click', function () {
    paused = !paused;
    toggleBtn.textContent = paused ? 'Resume' : 'Pause';
    toggleBtn.setAttribute('aria-pressed', paused ? 'true' : 'false');
    if (!paused) schedule(); else clearTimeout(timer);
  });

  resetBtn.addEventListener('click', function () {
    paused = false;
    toggleBtn.textContent = 'Pause';
    toggleBtn.setAttribute('aria-pressed', 'false');
    msg.textContent = 'Market restarted.';
    start();
  });

  var resizeTimer;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { drawPrice(); drawDepth(); }, 120);
  });

  var section = document.getElementById('market');
  if (section && 'IntersectionObserver' in window && !reduce) {
    new IntersectionObserver(function (entries) {
      var visible = entries[0].isIntersecting;
      if (!visible) { clearTimeout(timer); }
      else if (!paused) { schedule(); drawPrice(); drawDepth(); }
    }).observe(section);
  }

  paused = false;
  start();
})();

// ===============================================================
// 4) Data structure race: binary heap vs sorted array.
//    Both process the same random stream of orders. Every comparison
//    counts as one step, so the structure that needs fewer comparisons
//    finishes first. The chart plots orders finished against
//    comparisons spent.
// ===============================================================
(function () {
  var canvas = document.getElementById('chart-race');
  if (!canvas) return;

  var runBtn = document.getElementById('race-run');
  var outS = document.getElementById('race-sorted');
  var outH = document.getElementById('race-heap');
  var outR = document.getElementById('race-ratio');
  var segBtns = document.querySelectorAll('.seg-btn');
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var n = 2000, raf = null, last = null, lastT = 0;

  function fmt(v) { return Math.round(v).toLocaleString('en-US'); }
  function short(v) {
    if (v >= 1e6) return (v / 1e6).toFixed(v >= 1e7 ? 0 : 1) + 'M';
    if (v >= 1e3) return (v / 1e3).toFixed(v % 1e3 ? 1 : 0).replace('.0', '') + 'k';
    return String(Math.round(v));
  }

  function rng(seed) {
    var s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  }

  // cs[i] and ch[i] hold the comparisons each structure has made after i orders
  function simulate(count, seed) {
    var r = rng(seed);
    var sa = [], sc = 0;   // sorted array (ascending, best price at the end)
    var ha = [], hc = 0;   // binary max-heap
    var cs = [0], ch = [0];

    for (var i = 1; i <= count; i++) {
      var x = Math.floor(r() * 1000000);
      var doPop = r() < 0.5;

      // sorted array: insert by scanning from the back
      var j = sa.length;
      sa.push(x);
      while (j > 0) {
        sc++;
        if (sa[j - 1] > x) { sa[j] = sa[j - 1]; j--; } else break;
      }
      sa[j] = x;

      // heap: sift up
      var k = ha.length;
      ha.push(x);
      while (k > 0) {
        var p = (k - 1) >> 1;
        hc++;
        if (ha[p] < x) { ha[k] = ha[p]; k = p; } else break;
      }
      ha[k] = x;

      if (doPop) {
        sa.pop(); // best price is at the end, so this costs no comparisons

        var lastItem = ha.pop();
        if (ha.length) {
          var m = 0, len = ha.length;
          for (;;) {
            var l = 2 * m + 1;
            if (l >= len) break;
            var c = l;
            if (l + 1 < len) { hc++; if (ha[l + 1] > ha[l]) c = l + 1; }
            hc++;
            if (ha[c] > lastItem) { ha[m] = ha[c]; m = c; } else break;
          }
          ha[m] = lastItem;
        }
      }
      cs.push(sc);
      ch.push(hc);
    }
    return { n: count, cs: cs, ch: ch };
  }

  // how many orders are finished once t comparisons have been spent
  function finished(cum, t) {
    var lo = 0, hi = cum.length - 1;
    while (lo < hi) {
      var mid = (lo + hi + 1) >> 1;
      if (cum[mid] <= t) lo = mid; else hi = mid - 1;
    }
    return lo;
  }

  function draw(res, t) {
    var c = ChartUtil.setup(canvas);
    var ctx = c.ctx, w = c.w, h = c.h;
    var left = 52, top = 14, bottom = h - 26;
    var xMax = res.cs[res.n];
    var heapTotal = res.ch[res.n];
    var stride = Math.max(1, Math.floor(res.n / 200));

    ChartUtil.grid(ctx, w, h, left, top, bottom, 0, res.n, short);

    function X(v) { return left + (w - left - 14) * (v / xMax); }
    function Y(k) { return bottom - (bottom - top) * (k / res.n); }

    function line(cum, dash, color, width) {
      var k = finished(cum, t);
      var endX = Math.min(t, cum[res.n]);
      ctx.beginPath();
      ctx.moveTo(X(0), Y(0));
      for (var i = stride; i <= k; i += stride) ctx.lineTo(X(cum[i]), Y(i));
      ctx.lineTo(X(cum[k]), Y(k));
      ctx.lineTo(X(endX), Y(k));
      ctx.setLineDash(dash);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(X(endX), Y(k), 4.5, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }

    // marker where the heap crosses the finish line
    if (t >= heapTotal) {
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(X(heapTotal) + 0.5, top);
      ctx.lineTo(X(heapTotal) + 0.5, bottom);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#a1a1a8';
      ctx.font = '12px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('Heap done', X(heapTotal) + 8, top + 14);
    }

    line(res.cs, [6, 5], '#9a9aa2', 2);
    line(res.ch, [], '#ffffff', 2.4);

    ctx.fillStyle = '#6f6f77';
    ctx.font = '12px Inter, sans-serif';
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillText('0', left, h - 6);
    ctx.textAlign = 'right';
    ctx.fillText(fmt(xMax) + ' comparisons', w - 2, h - 6);
  }

  function finish(res) {
    var heapTotal = res.ch[res.n];
    var sortedTotal = res.cs[res.n];
    var pct = Math.round(finished(res.cs, heapTotal) / res.n * 100);
    var ratio = sortedTotal / heapTotal;
    if (ratio >= 1.5) {
      outR.textContent = 'The heap finished first. At that moment the sorted array was ' + pct +
        '% done, and overall it needed ' + (ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1)) +
        '\u00d7 as many comparisons.';
    } else {
      outR.textContent = 'Close race: at this size the two need about the same number of comparisons.';
    }
    canvas.setAttribute('aria-label',
      'Line chart of orders finished against comparisons spent. The binary heap finished ' + fmt(res.n) +
      ' orders after ' + fmt(heapTotal) + ' comparisons. The sorted array needed ' + fmt(sortedTotal) + '.');
  }

  function play() {
    cancelAnimationFrame(raf);
    try {
      var seed = Math.floor(Math.random() * 2000000000) + 1;
      var res = simulate(n, seed);
      last = res;
      var heapTotal = res.ch[res.n];
      var sortedTotal = res.cs[res.n];
      runBtn.textContent = 'Run again';
      outR.textContent = 'Racing\u2026';

      var P1 = 1700, P2 = 1300;   // heap's run, then the sorted array catching up
      var t0 = null;

      var frame = function (ts) {
        if (t0 === null) t0 = ts;
        var el = ts - t0;
        var T;
        if (reduce) T = sortedTotal;
        else if (el < P1) T = heapTotal * (el / P1);
        else T = heapTotal + (sortedTotal - heapTotal) * (1 - Math.pow(1 - Math.min(1, (el - P1) / P2), 2));
        lastT = T;
        draw(res, T);
        outH.textContent = fmt(finished(res.ch, T)) + ' of ' + fmt(res.n);
        outS.textContent = fmt(finished(res.cs, T)) + ' of ' + fmt(res.n);
        if (!reduce && el < P1 + P2) raf = requestAnimationFrame(frame); else finish(res);
      };
      raf = requestAnimationFrame(frame);
    } catch (err) {
      outR.textContent = 'The race could not run in this browser.';
    }
  }

  Array.prototype.forEach.call(segBtns, function (b) {
    b.addEventListener('click', function () {
      n = parseInt(b.getAttribute('data-n'), 10);
      Array.prototype.forEach.call(segBtns, function (o) {
        o.setAttribute('aria-pressed', o === b ? 'true' : 'false');
      });
      play();
    });
  });
  runBtn.addEventListener('click', play);

  window.addEventListener('resize', function () {
    if (last) draw(last, lastT);
  });

  ChartUtil.message(ChartUtil.setup(canvas), 'Choose a size, then run the race');

  if ('IntersectionObserver' in window) {
    var started = false;
    new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting && !started) { started = true; play(); }
    }, { threshold: 0.35 }).observe(canvas);
  } else {
    play();
  }
})();

// ===============================================================
// 5) Post classifier: a small Naive Bayes model trained in the
//    browser on 32 short posts written for this page.
//    Same scheme as the C++ project: each post counts a word once,
//    scores are log-probabilities, and words missing from a class
//    fall back to how common they are overall, or to 1 / N if the
//    model has never seen them.
// ===============================================================
(function () {
  var input = document.getElementById('clf-text');
  if (!input) return;

  var barsEl = document.getElementById('clf-bars');
  var wordsEl = document.getElementById('clf-words');
  var wordsTitle = document.getElementById('clf-words-title');
  var verdict = document.getElementById('clf-verdict');
  var noteEl = document.getElementById('clf-note');
  var chips = document.querySelectorAll('.chip');

  var DATA = {
    Project: [
      'my heap code segfaults on the autograder',
      'autograder says my output is wrong but it matches on my laptop',
      'valgrind reports a memory leak in my project',
      'how do i submit my project to the autograder',
      'my code compiles but fails the test cases',
      'is it ok to use a vector in the project',
      'segfault when i pop from an empty queue in my code',
      'makefile error when building the project'
    ],
    Exam: [
      'when is the midterm and what does it cover',
      'can someone share practice exam problems',
      'will the exam have questions on heaps',
      'how should i study for the final exam',
      'is the midterm open note or closed note',
      'how is the exam curved',
      'does the cheat sheet have to be handwritten for the exam',
      'where is the final exam room'
    ],
    Lecture: [
      'can someone explain big o of merge sort',
      'i do not understand why a heap is faster than a sorted array',
      'what is the difference between a stack and a queue',
      'the slides from lecture on hash tables are confusing',
      'why is the amortized cost of push back constant',
      'can you explain recursion from lecture again',
      'what does the lecture mean by invariant',
      'how does a binary search tree stay balanced'
    ],
    Logistics: [
      'when are office hours this week',
      'is lecture recorded and where can i find the recording',
      'the project deadline is extended right',
      'can i switch to a different discussion section',
      'what is the late submission policy',
      'i missed class because i was sick who do i email',
      'is attendance required at discussion section',
      'how do i join the waitlist for office hours'
    ]
  };
  var classes = Object.keys(DATA);

  function tokens(text) {
    var seen = {}, out = [];
    text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').forEach(function (w) {
      if (w.length > 1 && !seen[w]) { seen[w] = true; out.push(w); }
    });
    return out;
  }

  // training
  var N = 0, perClass = {}, inClass = {}, total = {};
  classes.forEach(function (c) {
    perClass[c] = DATA[c].length;
    inClass[c] = {};
    N += DATA[c].length;
    DATA[c].forEach(function (post) {
      tokens(post).forEach(function (w) {
        inClass[c][w] = (inClass[c][w] || 0) + 1;
        total[w] = (total[w] || 0) + 1;
      });
    });
  });

  function logP(w, c) {
    var k = inClass[c][w];
    if (k) return Math.log(k / perClass[c]);
    if (total[w]) return Math.log(total[w] / N);
    return Math.log(1 / N);
  }

  function classify(words) {
    var scores = classes.map(function (c) {
      var s = Math.log(perClass[c] / N);
      words.forEach(function (w) { s += logP(w, c); });
      return { name: c, score: s, p: 0 };
    });
    var max = Math.max.apply(null, scores.map(function (s) { return s.score; }));
    var sum = 0;
    scores.forEach(function (s) { s.p = Math.exp(s.score - max); sum += s.p; });
    scores.forEach(function (s) { s.p /= sum; });
    return scores;
  }

  // build the four bars once
  var rows = classes.map(function (c) {
    var li = document.createElement('li');
    var name = document.createElement('span');
    var track = document.createElement('span');
    var fill = document.createElement('i');
    var pct = document.createElement('span');
    name.textContent = c;
    track.className = 'track';
    fill.className = 'fill';
    pct.className = 'pct';
    pct.textContent = '0%';
    track.appendChild(fill);
    li.appendChild(name);
    li.appendChild(track);
    li.appendChild(pct);
    barsEl.appendChild(li);
    return { li: li, fill: fill, pct: pct };
  });

  function pctText(p) {
    var v = p * 100;
    if (v >= 99.5) return '>99%';
    if (v < 0.5) return '<1%';
    return Math.round(v) + '%';
  }

  function render() {
    var words = tokens(input.value);
    var known = words.filter(function (w) { return total[w]; });
    var unknown = words.filter(function (w) { return !total[w]; });

    wordsEl.textContent = '';
    noteEl.textContent = '';

    if (!words.length) {
      verdict.textContent = 'Type a post to classify';
      rows.forEach(function (r) { r.fill.style.width = '0%'; r.pct.textContent = '0%'; r.li.classList.remove('win'); });
      wordsTitle.textContent = 'Words that decided it';
      return;
    }

    var scores = classify(words);
    var ranked = scores.slice().sort(function (a, b) { return b.p - a.p; });
    var top = ranked[0], second = ranked[1];

    scores.forEach(function (s, i) {
      rows[i].fill.style.width = (s.p * 100).toFixed(1) + '%';
      rows[i].pct.textContent = pctText(s.p);
      rows[i].li.classList.toggle('win', s === top && known.length > 0);
    });

    if (!known.length) {
      verdict.textContent = 'Not sure';
      wordsTitle.textContent = 'Words that decided it';
      noteEl.textContent = 'None of these words appeared in the training posts, so the model only knows how common each topic is.';
      return;
    }

    verdict.textContent = 'Most likely ' + top.name + ' (' + pctText(top.p) + ')';
    wordsTitle.textContent = 'Words that decided it: ' + top.name + ' vs ' + second.name;

    var diffs = known.map(function (w) { return { w: w, d: logP(w, top.name) - logP(w, second.name) }; })
      .filter(function (x) { return Math.abs(x.d) >= 0.15; })
      .sort(function (a, b) { return Math.abs(b.d) - Math.abs(a.d); })
      .slice(0, 5);

    if (!diffs.length) {
      var li0 = document.createElement('li');
      li0.textContent = 'No single word stands out. These two topics are close.';
      wordsEl.appendChild(li0);
    }
    var maxAbs = diffs.length ? Math.abs(diffs[0].d) : 1;
    diffs.forEach(function (x) {
      var li = document.createElement('li');
      if (x.d < 0) li.className = 'neg';
      var word = document.createElement('span');
      var track = document.createElement('span');
      var fill = document.createElement('i');
      var to = document.createElement('span');
      word.textContent = x.w;
      track.className = 'track';
      fill.className = 'fill';
      fill.style.width = (Math.abs(x.d) / maxAbs * 100).toFixed(0) + '%';
      to.className = 'to';
      to.textContent = 'toward ' + (x.d > 0 ? top.name : second.name);
      track.appendChild(fill);
      li.appendChild(word);
      li.appendChild(track);
      li.appendChild(to);
      wordsEl.appendChild(li);
    });

    if (unknown.length) {
      noteEl.textContent = 'Never seen in training, so they count the same for every topic: ' + unknown.join(', ') + '.';
    }
  }

  var timer;
  input.addEventListener('input', function () {
    clearTimeout(timer);
    timer = setTimeout(render, 100);
  });
  Array.prototype.forEach.call(chips, function (chip) {
    chip.addEventListener('click', function () {
      input.value = chip.getAttribute('data-text');
      render();
      input.focus();
    });
  });

  render();
})();

// ===============================================================
// 6) Count-up numbers in the "figures" row
// ===============================================================
(function () {
  var els = document.querySelectorAll('.figures b');
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!els.length || reduce || !('IntersectionObserver' in window)) return;

  function animate(el) {
    var p = el._p;
    var t0 = null;
    function frame(ts) {
      if (t0 === null) t0 = ts;
      var t = Math.min(1, (ts - t0) / 1100);
      var e = 1 - Math.pow(1 - t, 3);
      el.textContent = (p.end * e).toFixed(p.dec) + p.suffix;
      if (t < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      animate(e.target);
    });
  }, { threshold: 0.6 });

  Array.prototype.forEach.call(els, function (el) {
    var m = /^([\d.]+)(.*)$/.exec(el.textContent.trim());
    if (!m) return;
    el._p = { end: parseFloat(m[1]), dec: (m[1].split('.')[1] || '').length, suffix: m[2] };
    el.textContent = (0).toFixed(el._p.dec) + el._p.suffix;
    io.observe(el);
  });
})();

// ===============================================================
// 7) Skills marquee and copy-email button
// ===============================================================
(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var t = document.querySelector('.ticker');
  if (t && !reduce) {
    Array.prototype.slice.call(t.children).forEach(function (li) {
      var c = li.cloneNode(true);
      c.setAttribute('aria-hidden', 'true');
      t.appendChild(c);
    });
    t.classList.add('run');
  }

  var btn = document.getElementById('copy-email');
  if (btn) {
    var email = 'ravipate@umich.edu';
    btn.addEventListener('click', function () {
      function done(ok) {
        btn.textContent = ok ? 'Copied' : email;
        setTimeout(function () { btn.textContent = 'Copy email'; }, 2000);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(email).then(function () { done(true); }, function () { done(false); });
      } else {
        done(false);
      }
    });
  }
})();
