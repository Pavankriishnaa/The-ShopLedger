var test = require('node:test');
var assert = require('node:assert/strict');
var config = require('../config');
var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');

var fixtures = {
  1001: { items: [
    { name: 'Rice', price: 100, qty: 1, hsn: '1006' },
    { name: 'Ghee', price: 100, qty: 1, hsn: '0405' }
  ] },
  1002: { coupon: 'SAVE10', items: [
    { name: 'Rice', price: 100, qty: 5, hsn: '1006' },
    { name: 'Ghee', price: 200, qty: 1, hsn: '0405' }
  ] },
  1004: { coupon: 'SAVE10', items: [
    { name: 'Tea', price: 560, qty: 4, hsn: '0902' }
  ] },
  1008: { items: [
    { name: 'Tea', price: 50, qty: 2, hsn: '0902', gstRate: 18 },
    { name: 'Coffee', price: 100, qty: 1, hsn: '0901' }
  ] }
};

function figuresFor(id) {
  var fixture = fixtures[id];
  var billed = pricing.computeTotals(fixture.items, fixture.coupon);
  var order = {
    id: id,
    items: fixture.items,
    coupon: fixture.coupon,
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    total: billed.total
  };
  return { billed: billed, printed: invoice.computeInvoiceFigures(order) };
}

function summary(figures) {
  return [figures.subtotal, figures.discount, figures.tax, figures.cgst, figures.sgst, figures.total];
}

function lineGst(figures) {
  return figures.rows.map(function (row) {
    return [row.gstPercent, row.lineTax];
  });
}

test('CURRENT BEHAVIOUR: #1001 invoice uses the 5% and 12% HSN slabs', function () {
  var figures = figuresFor(1001);
  assert.deepEqual(summary(figures.printed), [200, 0, 17, 8.5, 8.5, 217]);
  assert.deepEqual(lineGst(figures.printed), [[5, 5], [12, 12]]);
  assert.equal(figures.billed.total, 217);
});

test('CURRENT BEHAVIOUR: #1002 invoice applies SAVE10 before GST', function () {
  var figures = figuresFor(1002);
  assert.deepEqual(summary(figures.printed), [700, 70, 44.1, 22.05, 22.05, 674.1]);
  assert.deepEqual(lineGst(figures.printed), [[5, 22.5], [12, 21.6]]);
  assert.equal(figures.billed.total, 674.1);
});

test('CURRENT BEHAVIOUR: #1004 invoice honors the SAVE10 cap', function () {
  var figures = figuresFor(1004);
  assert.deepEqual(summary(figures.printed), [2240, 150, 376.2, 188.1, 188.1, 2466.2]);
  assert.deepEqual(lineGst(figures.printed), [[18, 376.2]]);
  assert.equal(figures.billed.discount, 150);
  assert.equal(figures.billed.total, 2466.2);
});

test('CURRENT BEHAVIOUR: #1008 invoice matches checkout at 18% with no coupon', function () {
  var figures = figuresFor(1008);
  assert.deepEqual(summary(figures.printed), [200, 0, 36, 18, 18, 236]);
  assert.deepEqual(lineGst(figures.printed), [[18, 18], [18, 18]]);
  assert.deepEqual(summary(figures.printed), summary(figures.billed));
});

test('invoice matches checkout totals and per-line GST for all four orders', function () {
  for (var id of [1001, 1002, 1004, 1008]) {
    var figures = figuresFor(id);
    assert.deepEqual(summary(figures.printed), summary(figures.billed), 'Order #' + id + ' totals');
    assert.deepEqual(lineGst(figures.printed), figures.billed.lines.map(function (line) {
      return [line.gstPercent, line.tax];
    }), 'Order #' + id + ' line GST');
  }
});

test('historical invoices use the saved discount after a coupon is disabled', function (t) {
  var coupon = config.coupons.SAVE10;
  var active = coupon.active;
  t.after(function () { coupon.active = active; });
  coupon.active = false;
  var printed = invoice.computeInvoiceFigures({
    items: [{ name: 'Rice', price: 560, qty: 4, hsn: '1006' }],
    coupon: 'SAVE10',
    subtotal: 2240,
    discount: 150,
    tax: 104.5,
    total: 2194.5
  });
  assert.deepEqual(lineGst(printed), [[5, 104.5]]);
  assert.equal(printed.tax, 104.5);
});

test('renderSvg and render output an SVG invoice graphic instead of selectable text', function () {
  var order = {
    id: 1002,
    date: '05/01/2022',
    customer: 'A & B <Retail>',
    paymentMode: 'upi',
    status: 'completed',
    coupon: 'SAVE10',
    subtotal: 700,
    discount: 70,
    tax: 44.1,
    total: 674.1,
    items: fixtures[1002].items
  };
  var svg = invoice.renderSvg(order);
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.ok(svg.includes('INV-1002'));
  assert.ok(svg.includes('A &amp; B &lt;Retail&gt;'));
  assert.ok(svg.includes('₹674.10'));
  assert.ok(!svg.includes('Accountant Reconciliation Notice'));

  var html = invoice.render(order);
  assert.ok(html.includes('<img class="invoice-svg" src="data:image/svg+xml;charset=utf-8,'));
  assert.ok(html.includes('download="INV-1002.svg"'));
  assert.ok(html.includes('window.print()'));
});
