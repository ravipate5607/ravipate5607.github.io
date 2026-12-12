// Simplified single-stock order matcher.
// Priority: best price first, then earliest arrival.
// Trades happen at the price of the order that arrived first.

(function () {
  var buys = [];
  var sells = [];
  var trades = [];
  var nextId = 1;

  var form = document.getElementById("order-form");
  var buyBook = document.getElementById("buy-book");
  var sellBook = document.getElementById("sell-book");
  var tradeLog = document.getElementById("trade-log");

  function sortBooks() {
    buys.sort(function (a, b) { return b.price - a.price || a.id - b.id; });
    sells.sort(function (a, b) { return a.price - b.price || a.id - b.id; });
  }

  function match() {
    while (buys.length && sells.length && buys[0].price >= sells[0].price) {
      var b = buys[0];
      var s = sells[0];
      var qty = Math.min(b.qty, s.qty);
      var price = b.id < s.id ? b.price : s.price;
      trades.push({ buyId: b.id, sellId: s.id, qty: qty, price: price });
      b.qty -= qty;
      s.qty -= qty;
      if (b.qty === 0) buys.shift();
      if (s.qty === 0) sells.shift();
    }
  }

  function addOrder(side, price, qty) {
    var order = { id: nextId++, price: price, qty: qty };
    if (side === "buy") buys.push(order); else sells.push(order);
    sortBooks();
    match();
    render();
  }

  function fill(list, items, text) {
    list.textContent = "";
    if (!items.length) {
      var li = document.createElement("li");
      li.className = "empty";
      li.textContent = "Nothing here yet.";
      list.appendChild(li);
      return;
    }
    items.forEach(function (item) {
      var li = document.createElement("li");
      li.textContent = text(item);
      if (item.buyId) li.className = "trade";
      list.appendChild(li);
    });
  }

  function render() {
    fill(buyBook, buys, function (o) { return "#" + o.id + "  " + o.qty + " @ $" + o.price; });
    fill(sellBook, sells, function (o) { return "#" + o.id + "  " + o.qty + " @ $" + o.price; });
    fill(tradeLog, trades, function (t) {
      return "Buy #" + t.buyId + " x Sell #" + t.sellId + ": " + t.qty + " @ $" + t.price;
    });
  }

  function reset() {
    buys = [];
    sells = [];
    trades = [];
    nextId = 1;
    render();
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var side = document.getElementById("side").value;
    var price = parseInt(document.getElementById("price").value, 10);
    var qty = parseInt(document.getElementById("qty").value, 10);
    if (!(price > 0) || !(qty > 0)) return;
    addOrder(side, price, qty);
  });

  document.getElementById("reset").addEventListener("click", reset);

  document.getElementById("load-example").addEventListener("click", function () {
    reset();
    addOrder("sell", 102, 5);
    addOrder("sell", 100, 8);
    addOrder("buy", 98, 10);
    addOrder("buy", 101, 10); // matches the $100 seller, then rests
  });

  render();
})();
