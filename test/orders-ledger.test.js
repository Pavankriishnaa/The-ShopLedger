var test = require('node:test');
var assert = require('node:assert/strict');
var dates = require('../lib/dates');
var ledger = require('../lib/ledger');
var orders = require('../lib/orders');

function orderIds(filters) {
  var db = { orders: [
    { id: 1004, date: '30/01/2022' },
    { id: 1001, date: '28/12/2021' },
    { id: 1008, date: '15/03/2022' }
  ] };
  return orders.list(db, filters).map(function (order) {
    return order.id;
  });
}

function meeraLedger() {
  return {
    customers: [{
      id: 1,
      name: 'Meera Joshi',
      openingBalance: 0,
      totalBilled: 2432.01,
      totalSettled: 1200,
      balance: 1232.01
    }],
    settlements: [],
    nextSettlementId: 1
  };
}

test('CURRENT BEHAVIOUR: order history sorts by calendar date', function () {
  assert.deepEqual(orderIds(), [1008, 1004, 1001]);
});

test('CURRENT BEHAVIOUR: ISO date-picker filters include both endpoints', function () {
  assert.deepEqual(orderIds({ from: '2021-12-28', to: '2022-01-30' }), [1004, 1001]);
  assert.deepEqual(orderIds({ from: '2022-01-30' }), [1008, 1004]);
  assert.deepEqual(orderIds({ to: '2022-01-30' }), [1004, 1001]);
});

test('CURRENT BEHAVIOUR: normalizeDateKey returns an ISO comparison key', function () {
  assert.equal(dates.normalizeDateKey(' 5/1/2022 '), '2022-01-05');
  assert.equal(dates.normalizeDateKey('2022-03-15'), '2022-03-15');
  assert.equal(dates.normalizeDateKey('29/02/2024'), '2024-02-29');
  assert.equal(dates.normalizeDateKey('29/02/2022'), '');
  assert.equal(dates.normalizeDateKey(''), '');
});

for (const amount of [500, '500']) {
  test('CURRENT BEHAVIOUR: ' + typeof amount + ' settlement updates the balance numerically', function () {
    var db = meeraLedger();
    var result = ledger.recordSettlement(db, 1, amount, 'cash', 'Test payment');
    assert.equal(result.ok, true);
    assert.equal(db.customers[0].totalSettled, 1700);
    assert.equal(db.customers[0].balance, 732.01);
    assert.equal(result.settlement.amount, 500);
    assert.deepEqual(db.settlements, [result.settlement]);
    assert.equal(db.nextSettlementId, 2);
  });
}

test('CURRENT BEHAVIOUR: invalid settlements leave the ledger untouched', function () {
  for (var amount of [0, -500, 'not a number']) {
    var db = meeraLedger();
    assert.equal(ledger.recordSettlement(db, 1, amount, 'cash').ok, false);
    assert.deepEqual(db, meeraLedger());
  }
});

test('order history keeps newest-first order across an inclusive year boundary', function () {
  assert.deepEqual(orderIds({ from: '2021-12-28', to: '2022-03-15' }), [1008, 1004, 1001]);
});
