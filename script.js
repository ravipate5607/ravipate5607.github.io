// 1) Highlight the nav link for the section you're reading.
(function () {
  var links = document.querySelectorAll('.top nav a[href^="#"]');
  var sections = Array.prototype.slice.call(document.querySelectorAll('main section[id]'));
  if (!links.length || !sections.length) return;

  function spy() {
    var y = window.scrollY + 120;
    var current = null;
    sections.forEach(function (s) { if (s.offsetTop <= y) current = s.id; });
    Array.prototype.forEach.call(links, function (l) {
      l.classList.toggle('active', l.getAttribute('href') === '#' + current);
    });
  }
  window.addEventListener('scroll', spy, { passive: true });
  spy();
})();

// 2) Simplified single-stock order book.
// Priority: best price first, then earliest arrival.
// A trade happens at the price of the order that arrived first.
(function () {
  var form = document.getElementById('order-form');
  if (!form) return;

  var buyBook = document.getElementById('buy-book');
  var sellBook = document.getElementById('sell-book');
  var tradeLog = document.getElementById('trade-log');
var toggleBtn = document.getElementById('toggle');
var resetBtn = document.getElementById('reset');
var running = true;

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var seed = [['sell', 102, 5], ['sell', 100, 8], ['buy', 98, 10], ['buy', 101, 10], ['sell', 99, 4], ['buy', 103, 3]];

  var buys = [], sells = [], trades = [], nextId = 1, shown = 0, timers = [];

  function sortBooks() {
    buys.sort(function (a, b) { return b.price - a.price || a.id - b.id; });
    sells.sort(function (a, b) { return a.price - b.price || a.id - b.id; });
  }

  function match() {
    while (buys.length && sells.length && buys[0].price >= sells[0].price) {
      var b = buys[0], s = sells[0];
      var qty = Math.min(b.qty, s.qty);
      var price = b.id < s.id ? b.price : s.price;
      trades.push({ buyId: b.id, sellId: s.id, qty: qty, price: price });
      b.qty -= qty;
      s.qty -= qty;
      if (b.qty === 0) buys.shift();
      if (s.qty === 0) sells.shift();
    }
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

  function empty(list, message) {
    var li = document.createElement('li');
    li.className = 'empty';
    li.textContent = message;
    list.appendChild(li);
  }

  function render() {
    buyBook.textContent = '';
    sellBook.textContent = '';
    tradeLog.textContent = '';

    if (!buys.length) empty(buyBook, 'No bids yet');
    buys.forEach(function (o) { buyBook.appendChild(row('#' + o.id, o.qty + ' at $' + o.price)); });

    if (!sells.length) empty(sellBook, 'No asks yet');
    sells.forEach(function (o) { sellBook.appendChild(row('#' + o.id, o.qty + ' at $' + o.price)); });

    if (!trades.length) empty(tradeLog, 'No trades yet');
    for (var i = trades.length - 1; i >= 0; i--) {
      var t = trades[i];
      tradeLog.appendChild(row('Buy #' + t.buyId + ' with sell #' + t.sellId, t.qty + ' at $' + t.price, i >= shown ? 'new' : ''));
    }
    shown = trades.length;
  }

  function addOrder(side, price, qty) {
    var order = { id: nextId++, price: price, qty: qty };
    if (side === 'buy') buys.push(order); else sells.push(order);
    sortBooks();
    match();
    render();
  }

  function clearTimers() {
    timers.forEach(function (t) { clearTimeout(t); });
    timers = [];
  }

  function reset() {
    clearTimers();
    buys = [];
    sells = [];
    trades = [];
    nextId = 1;
    shown = 0;
    render();
  }

  function play() {
    reset();
    if (reduce) {
      seed.forEach(function (s) { addOrder(s[0], s[1], s[2]); });
      return;
    }
    seed.forEach(function (s, i) {
      timers.push(setTimeout(function () { addOrder(s[0], s[1], s[2]); }, 700 * (i + 1)));
    });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var side = document.getElementById('side').value;
    var price = parseInt(document.getElementById('price').value, 10);
    var qty = parseInt(document.getElementById('qty').value, 10);
    if (!(price > 0) || !(qty > 0)) return;
    addOrder(side, price, qty);
  });

toggleBtn.addEventListener('click', function () {
  if (running) {
    clearTimers();
    running = false;
    toggleBtn.textContent = 'Resume';
    toggleBtn.setAttribute('aria-pressed', 'true');
  } else {
    running = true;
    toggleBtn.textContent = 'Pause';
    toggleBtn.setAttribute('aria-pressed', 'false');
    play();
  }
});

resetBtn.addEventListener('click', function () {
  running = true;
  toggleBtn.textContent = 'Pause';
  toggleBtn.setAttribute('aria-pressed', 'false');
  play();
});

  play();
})();

// 3) Recipe status demo: a recipe is only Verified when everything is known.
(function () {
  var root = document.getElementById('nutrition-demo');
  if (!root) return;

  var rows = root.querySelectorAll('tr.ing');
  var badge = document.getElementById('nd-badge');
  var value = document.getElementById('nd-value');
  var detail = document.getElementById('nd-detail');
  var servings = Number(root.getAttribute('data-servings')) || 1;

  function addLine(text) {
    var li = document.createElement('li');
    li.textContent = text;
    detail.appendChild(li);
  }

  function update() {
    var total = 0;
    var problems = [];

    Array.prototype.forEach.call(rows, function (r) {
      var state = r.querySelector('select').value;
      var name = r.getAttribute('data-name');
      r.classList.toggle('flag', state !== 'ok');
      if (state === 'ok') {
        total += Number(r.getAttribute('data-kcal'));
      } else if (state === 'nodata') {
        problems.push(name + ' has no nutrition data.');
      } else {
        problems.push(name + ' uses a unit that can’t be converted.');
      }
    });

    detail.textContent = '';

    if (problems.length === 0) {
      badge.className = 'badge verified';
      badge.textContent = 'Verified';
      value.textContent = Math.round(total / servings) + ' kcal per serving';
      addLine('Every ingredient and unit conversion is known.');
    } else {
      badge.className = 'badge incomplete';
      badge.textContent = 'Incomplete';
      value.textContent = 'No total yet';
      problems.forEach(addLine);
      addLine('Missing values are never counted as zero, so no number is shown.');
    }
  }

  root.addEventListener('change', update);
  update();
})();
