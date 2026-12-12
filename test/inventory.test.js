var test = require('node:test');
var assert = require('node:assert/strict');
var inventory = require('../lib/inventory');
var orders = require('../lib/orders');

function product(stock, reserved) {
  return { id: 6, sku: 'DRY-001', name: 'A2 Gir Cow Ghee 500ml', hsn: '0405', price: 450,
    stock: stock, reserved: reserved };
}

function lineItem(item, qty) {
  return { id: item.id, sku: item.sku, name: item.name, hsn: item.hsn, price: item.price, qty: qty };
}

function counts(item) {
  return { stock: item.stock, reserved: item.reserved };
}

function pendingOrder(item, qty) {
  return {
    products: [item],
    orders: [{ id: 1007, status: 'pending', paymentMode: 'cash', items: [lineItem(item, qty)] }]
  };
}

test('CURRENT BEHAVIOUR: one sellable unit allows qty 1 and rejects qty 2', function () {
  var item = product(1, 0);
  assert.deepEqual(inventory.check([item], [lineItem(item, 1)]), { ok: true });
  assert.deepEqual(inventory.check([item], [lineItem(item, 2)]), {
    ok: false, msg: item.name + ' is out of stock (1 sellable available)'
  });
});

test('CURRENT BEHAVIOUR: the stock check accepts a zero-quantity line', function () {
  var item = product(1, 0);
  assert.deepEqual(inventory.check([item], [lineItem(item, 0)]), { ok: true });
  assert.deepEqual(counts(item), { stock: 1, reserved: 0 });
});

test('CURRENT BEHAVIOUR: three held units leave one sellable out of four', function () {
  var item = product(4, 3);
  assert.equal(inventory.getSellableStock(item), 1);
  assert.equal(inventory.check([item], [lineItem(item, 1)]).ok, true);
  assert.equal(inventory.check([item], [lineItem(item, 2)]).ok, false);
});

test('CURRENT BEHAVIOUR: cancelling a pending order restores physical stock once', function () {
  var item = product(5, 2);
  var db = pendingOrder(item, 2);
  assert.deepEqual(counts(item), { stock: 5, reserved: 2 });
  inventory.reserve(db.products, db.orders[0].items);
  assert.deepEqual(counts(item), { stock: 3, reserved: 2 });

  var cancelled = orders.cancel(db, 1007);
  assert.equal(cancelled.ok, true);
  assert.equal(cancelled.order.status, 'cancelled');
  assert.deepEqual(counts(item), { stock: 5, reserved: 2 });

  assert.equal(orders.cancel(db, 1007).ok, false);
  assert.deepEqual(counts(item), { stock: 5, reserved: 2 });
});

test('selling the final sellable unit and cancelling restores it exactly once', function () {
  var item = product(4, 3);
  var db = pendingOrder(item, 1);
  var items = db.orders[0].items;

  assert.equal(inventory.check(db.products, items).ok, true, 'the last unit is sellable');
  inventory.reserve(db.products, items);
  assert.equal(inventory.check(db.products, items).ok, false, 'the wholesale hold is protected');
  assert.equal(orders.cancel(db, 1007).ok, true);
  assert.equal(orders.cancel(db, 1007).ok, false);
  assert.deepEqual(counts(item), { stock: 4, reserved: 3 });
});
