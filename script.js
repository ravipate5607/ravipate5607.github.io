// ---------------------------------------------------------------
// 1) Nav: highlight the section you're reading.
// ---------------------------------------------------------------
(function () {
  var links = document.querySelectorAll('.top nav a[href^="#"]:not(.pill)');
  var sections = Array.prototype.slice.call(document.querySelectorAll('main section[id]'));
  if (!links.length || !sections.length) return;

  function spy() {
    var y = window.scrollY + 160;
    var current = null;
    sections.forEach(function (s) { if (s.offsetTop <= y) current = s.id; });
    Array.prototype.forEach.call(links, function (l) {
      l.classList.toggle('active', l.getAttribute('href') === '#' + current);
    });
    var bar = document.querySelector('.top');
    if (bar) bar.classList.toggle('scrolled', window.scrollY > 40);
  }
  window.addEventListener('scroll', spy, { passive: true });
  spy();
})();

// ---------------------------------------------------------------
// 2) Hero background: slow, smoky grayscale clouds (WebGL).
//    If WebGL isn't available the page keeps a plain black background.
// ---------------------------------------------------------------
(function () {
  var canvas = document.getElementById('smoke');
  if (!canvas) return;
  var gl = canvas.getContext('webgl');
  if (!gl) return;

  var vs = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
  var fs = [
    'precision mediump float;',
    'uniform vec2 r; uniform float t;',
    'float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
    'float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f);',
    '  return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }',
    'float fbm(vec2 p){ float v = 0.0, a = 0.5; for(int k = 0; k < 5; k++){ v += a * n(p); p = p * 2.02 + 7.3; a *= 0.5; } return v; }',
    'void main(){',
    '  vec2 uv = gl_FragCoord.xy / r.xy;',
    '  vec2 p = uv * vec2(r.x / r.y, 1.0) * 1.6;',
    '  float s = t * 0.045;',
    '  vec2 q = vec2(fbm(p + s), fbm(p + vec2(5.2, 1.3) - s));',
    '  float f = fbm(p + 2.6 * q + vec2(s * 0.6, -s * 0.4));',
    '  float side = smoothstep(0.1, 1.0, uv.x) * 0.9 + 0.15;',
    '  float low = smoothstep(1.0, 0.0, uv.y) * 0.55 + 0.45;',
    '  float c = smoothstep(0.32, 0.88, f) * side * low;',
    '  gl_FragColor = vec4(vec3(c * 1.0), 1.0);',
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
  var uT = gl.getUniformLocation(prog, 't');
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var running = true;

  function size() {
    var scale = 0.5; // render at half resolution: it's blurry smoke anyway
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
    gl.uniform2f(uR, canvas.width, canvas.height);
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

// ---------------------------------------------------------------
// 3) Stock market simulation.
//    Priority: best price first, then earliest arrival.
//    A trade happens at the price of the order that arrived first.
// ---------------------------------------------------------------
(function () {
  var form = document.getElementById('order-form');
  if (!form) return;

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

  // ---- tiny deterministic random so the opening looks the same each visit
  var seedValue = 7;
  function rand() {
    seedValue = (seedValue * 16807) % 2147483647;
    return (seedValue - 1) / 2147483646;
  }

  // ---- running median (two heaps would do this in O(log n); a sorted list is fine for a demo)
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

  // ---- list rendering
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

  // ---- canvas helpers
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

  function niceRange(lo, hi) {
    if (lo === hi) { lo -= 1; hi += 1; }
    var pad = (hi - lo) * 0.15;
    return [Math.floor(lo - pad), Math.ceil(hi + pad)];
  }

  function drawGrid(ctx, w, h, left, top, bottom, lo, hi, format) {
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

  function drawPrice() {
    var c = setup(priceCanvas);
    var ctx = c.ctx, w = c.w, h = c.h;
    var left = 46, top = 10, bottom = h - 24;

    if (trades.length < 2) {
      ctx.fillStyle = '#6f6f77';
      ctx.font = '14px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Waiting for trades', w / 2, h / 2);
      return;
    }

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

    // soft fill under the price line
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

    // price line
    ctx.beginPath();
    pts.forEach(function (t, i) { if (i) ctx.lineTo(X(i), Y(t.price)); else ctx.moveTo(X(i), Y(t.price)); });
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // running median (dashed)
    ctx.beginPath();
    med.forEach(function (m, i) { if (i) ctx.lineTo(X(i), Y(m)); else ctx.moveTo(X(i), Y(m)); });
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = '#9a9aa2';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.setLineDash([]);

    // last point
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

    // total quantity at each price
    function levels(list) {
      var map = {};
      list.forEach(function (o) { map[o.price] = (map[o.price] || 0) + o.qty; });
      return Object.keys(map).map(function (p) { return { price: +p, qty: map[p] }; });
    }
    var bl = levels(buys), sl = levels(sells);

    if (!bl.length && !sl.length) {
      ctx.fillStyle = '#6f6f77';
      ctx.font = '14px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('The book is empty', w / 2, h / 2);
      return;
    }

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

    // pattern for sell bars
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

    // price labels under the bars
    ctx.fillStyle = '#6f6f77';
    ctx.font = '12px Inter, sans-serif';
    ctx.textAlign = 'center';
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

  // ---- automatic traders
  function randomOrder() {
    var drift = Math.round((rand() - 0.5) * 2);
    mid = Math.max(60, Math.min(140, mid + drift));
    var side = rand() < 0.5 ? 'buy' : 'sell';
    var spread = Math.round((rand() - 0.42) * 8);          // sometimes crosses the spread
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
      // keep the visible book from growing forever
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
    // opening burst so the charts aren't empty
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

  // only run the simulation while it is on screen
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
