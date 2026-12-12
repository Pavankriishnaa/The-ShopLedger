var config = require('../config');
var pricing = require('./pricing');

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapText(text, maxChars) {
  var words = String(text == null ? '' : text).trim().split(/\s+/);
  var lines = [];
  var current = '';
  for (var i = 0; i < words.length; i++) {
    var word = words[i];
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

function round2(n) {
  return Math.round((Number(n) + 1e-9) * 100) / 100;
}

// added for the accountant, 2021-11 (Neha)
exports.computeInvoiceFigures = function (order) {
  var items = order.items || [];
  var checkout = pricing.computeTotals(items, order.coupon, order.discount);
  // Preserve billed aggregates on reprints. Older records may lack some fields.
  var tax = order.tax == null ? checkout.tax : order.tax;

  var lineRows = items.map(function (it, index) {
    var line = checkout.lines[index];
    return {
      name: it.name,
      sku: it.sku || '-',
      hsn: it.hsn || '-',
      qty: it.qty,
      price: it.price,
      gstPercent: it.billedGstPercent == null ? line.gstPercent : it.billedGstPercent,
      line: line.gross,
      lineTax: it.billedLineTax == null ? line.tax : it.billedLineTax
    };
  });

  return {
    subtotal: round2(order.subtotal == null ? checkout.subtotal : order.subtotal),
    discount: round2(order.discount == null ? checkout.discount : order.discount),
    tax: round2(tax),
    cgst: round2(tax / 2),
    sgst: round2(tax - round2(tax / 2)),
    total: round2(order.total == null ? checkout.total : order.total),
    rows: lineRows
  };
};

exports.renderSvg = function (order) {
  var calc = exports.computeInvoiceFigures(order);
  var width = 780;
  var pad = 32;
  var innerW = width - pad * 2;
  var font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif";

  var y = 266;
  var rowsSvg = '';

  calc.rows.forEach(function (r, idx) {
    var nameLines = wrapText(r.name, 30);
    var rowHeight = nameLines.length > 1 ? 58 : 44;
    var textY = y + 18;
    var nameSvg = '';
    nameLines.forEach(function (line, lineIdx) {
      nameSvg += '<text x="68" y="' + (textY + lineIdx * 15) + '" font-size="13" font-weight="700" fill="#0f172a">' + esc(line) + '</text>';
    });
    var skuY = textY + (nameLines.length - 1) * 15 + 15;

    rowsSvg += '<g>' +
      '<text x="42" y="' + textY + '" font-size="13" fill="#0f172a">' + (idx + 1) + '</text>' +
      nameSvg +
      '<text x="68" y="' + skuY + '" font-size="11" fill="#64748b">SKU: ' + esc(r.sku) + '</text>' +
      '<text x="345" y="' + textY + '" font-size="13" fill="#0f172a">' + esc(r.hsn) + '</text>' +
      '<text x="408" y="' + textY + '" font-size="13" fill="#0f172a" text-anchor="end">' + r.qty + '</text>' +
      '<text x="492" y="' + textY + '" font-size="13" fill="#0f172a" text-anchor="end">₹' + r.price.toFixed(2) + '</text>' +
      '<text x="555" y="' + textY + '" font-size="13" fill="#0f172a" text-anchor="end">' + r.gstPercent + '%</text>' +
      '<text x="645" y="' + textY + '" font-size="13" fill="#0f172a" text-anchor="end">₹' + r.lineTax.toFixed(2) + '</text>' +
      '<text x="738" y="' + textY + '" font-size="13" font-weight="700" fill="#0f172a" text-anchor="end">₹' + r.line.toFixed(2) + '</text>' +
      '<line x1="' + pad + '" y1="' + (y + rowHeight) + '" x2="' + (width - pad) + '" y2="' + (y + rowHeight) + '" stroke="#e2e8f0" stroke-width="1"/>' +
      '</g>';
    y += rowHeight;
  });

  y += 22;
  var totalsSvg = '';
  var totalsLeft = 428;
  var totalsRight = 740;

  totalsSvg += '<text x="' + totalsLeft + '" y="' + (y + 14) + '" font-size="13" fill="#0f172a">Gross Subtotal</text>' +
    '<text x="' + totalsRight + '" y="' + (y + 14) + '" font-size="13" fill="#0f172a" text-anchor="end">₹' + calc.subtotal.toFixed(2) + '</text>' +
    '<line x1="' + totalsLeft + '" y1="' + (y + 24) + '" x2="' + totalsRight + '" y2="' + (y + 24) + '" stroke="#f1f5f9" stroke-width="1"/>';
  y += 30;

  totalsSvg += '<text x="' + totalsLeft + '" y="' + (y + 14) + '" font-size="13" fill="#0f172a">CGST + SGST (Total GST)</text>' +
    '<text x="' + totalsRight + '" y="' + (y + 14) + '" font-size="13" fill="#0f172a" text-anchor="end">₹' + calc.tax.toFixed(2) + '</text>' +
    '<line x1="' + totalsLeft + '" y1="' + (y + 24) + '" x2="' + totalsRight + '" y2="' + (y + 24) + '" stroke="#f1f5f9" stroke-width="1"/>';
  y += 30;

  if (calc.discount) {
    totalsSvg += '<text x="' + totalsLeft + '" y="' + (y + 14) + '" font-size="13" fill="#0f172a">Coupon Discount (' + esc(order.coupon) + ')</text>' +
      '<text x="' + totalsRight + '" y="' + (y + 14) + '" font-size="13" fill="#16a34a" text-anchor="end">-₹' + calc.discount.toFixed(2) + '</text>' +
      '<line x1="' + totalsLeft + '" y1="' + (y + 24) + '" x2="' + totalsRight + '" y2="' + (y + 24) + '" stroke="#f1f5f9" stroke-width="1"/>';
    y += 30;
  }

  totalsSvg += '<line x1="' + totalsLeft + '" y1="' + y + '" x2="' + totalsRight + '" y2="' + y + '" stroke="#0f172a" stroke-width="2"/>' +
    '<text x="' + totalsLeft + '" y="' + (y + 24) + '" font-size="16" font-weight="700" fill="#0f172a">Invoice Total</text>' +
    '<text x="' + totalsRight + '" y="' + (y + 24) + '" font-size="16" font-weight="700" fill="#0f172a" text-anchor="end">₹' + calc.total.toFixed(2) + '</text>';
  y += 40;

  var ledgerDiff = round2(calc.total - Number(order.total || 0));
  var mismatchSvg = '';
  if (Math.abs(ledgerDiff) >= 0.01) {
    var warnMsg = 'Accountant Reconciliation Notice: Invoice total (₹' + calc.total.toFixed(2) +
      ') differs from Order Ledger total (₹' + Number(order.total).toFixed(2) + ') by ' +
      (ledgerDiff > 0 ? '+₹' : '-₹') + Math.abs(ledgerDiff).toFixed(2) + '.';
    mismatchSvg = '<g>' +
      '<rect x="' + pad + '" y="' + y + '" width="' + innerW + '" height="42" rx="4" fill="#fef2f2" stroke="#fecaca" stroke-width="1"/>' +
      '<rect x="' + pad + '" y="' + y + '" width="4" height="42" rx="2" fill="#dc2626"/>' +
      '<text x="' + (pad + 16) + '" y="' + (y + 25) + '" font-size="12" font-weight="600" fill="#991b1b">' + esc(warnMsg) + '</text>' +
      '</g>';
    y += 58;
  }

  y += 8;
  var footerSvg = '<line x1="' + pad + '" y1="' + y + '" x2="' + (width - pad) + '" y2="' + y + '" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="4 4"/>' +
    '<text x="' + pad + '" y="' + (y + 24) + '" font-size="12" fill="#64748b">Computer generated tax invoice · Subject to Pune Jurisdiction</text>' +
    '<text x="' + (width - pad) + '" y="' + (y + 24) + '" font-size="12" fill="#64748b" text-anchor="end">INV-' + esc(order.id) + '</text>';
  var height = y + 52;

  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="Tax Invoice #' + esc(order.id) + '">' +
    '<rect x="0.5" y="0.5" width="' + (width - 1) + '" height="' + (height - 1) + '" rx="8" fill="#ffffff" stroke="#cbd5e1"/>' +
    '<g font-family="' + font + '">' +
    '<text x="' + pad + '" y="56" font-size="22" font-weight="700" fill="#0f172a">' + esc(config.shop.name) + '</text>' +
    '<text x="' + pad + '" y="78" font-size="13" fill="#475569">' + esc(config.shop.address) + '</text>' +
    '<text x="' + pad + '" y="96" font-size="13" fill="#475569">Phone: ' + esc(config.shop.phone) + '</text>' +
    '<text x="' + pad + '" y="114" font-size="13" fill="#475569"><tspan font-weight="700" fill="#0f172a">GSTIN: ' + esc(config.shop.gstin) + '</tspan> · State: ' + esc(config.shop.stateCode) + '</text>' +
    '<rect x="654" y="34" width="94" height="22" rx="4" fill="#e2e8f0"/>' +
    '<text x="701" y="49" font-size="11" font-weight="700" fill="#1e293b" text-anchor="middle">TAX INVOICE</text>' +
    '<text x="' + (width - pad) + '" y="76" font-size="18" font-weight="700" fill="#0f172a" text-anchor="end">INV-' + esc(order.id) + '</text>' +
    '<text x="' + (width - pad) + '" y="96" font-size="13" fill="#475569" text-anchor="end">Date: ' + esc(order.date) + '</text>' +
    '<text x="' + (width - pad) + '" y="114" font-size="13" fill="#475569" text-anchor="end">Status: ' + esc((order.status || 'completed').toUpperCase()) + '</text>' +
    '<line x1="' + pad + '" y1="132" x2="' + (width - pad) + '" y2="132" stroke="#0f172a" stroke-width="2"/>' +
    '<rect x="' + pad + '" y="150" width="' + innerW + '" height="56" rx="6" fill="#f8fafc" stroke="#e2e8f0"/>' +
    '<text x="48" y="172" font-size="13" font-weight="700" fill="#0f172a">Billed To:</text>' +
    '<text x="48" y="191" font-size="13" fill="#0f172a">' + esc(order.customer || 'Walk-in Customer') + '</text>' +
    '<text x="340" y="172" font-size="13" font-weight="700" fill="#0f172a">Payment Mode:</text>' +
    '<text x="340" y="191" font-size="13" fill="#0f172a">' + esc((order.paymentMode || 'cash').toUpperCase()) + '</text>' +
    '<text x="560" y="172" font-size="13" font-weight="700" fill="#0f172a">Promo Applied:</text>' +
    '<text x="560" y="191" font-size="13" fill="#0f172a">' + (order.coupon ? esc(order.coupon) : 'None') + '</text>' +
    '<rect x="' + pad + '" y="226" width="' + innerW + '" height="34" fill="#f1f5f9"/>' +
    '<line x1="' + pad + '" y1="260" x2="' + (width - pad) + '" y2="260" stroke="#cbd5e1" stroke-width="2"/>' +
    '<text x="42" y="247" font-size="11" font-weight="700" fill="#334155">#</text>' +
    '<text x="68" y="247" font-size="11" font-weight="700" fill="#334155">ITEM DESCRIPTION</text>' +
    '<text x="345" y="247" font-size="11" font-weight="700" fill="#334155">HSN</text>' +
    '<text x="408" y="247" font-size="11" font-weight="700" fill="#334155" text-anchor="end">QTY</text>' +
    '<text x="492" y="247" font-size="11" font-weight="700" fill="#334155" text-anchor="end">RATE</text>' +
    '<text x="555" y="247" font-size="11" font-weight="700" fill="#334155" text-anchor="end">GST %</text>' +
    '<text x="645" y="247" font-size="11" font-weight="700" fill="#334155" text-anchor="end">GST AMT</text>' +
    '<text x="738" y="247" font-size="11" font-weight="700" fill="#334155" text-anchor="end">LINE GROSS</text>' +
    rowsSvg +
    totalsSvg +
    mismatchSvg +
    footerSvg +
    '</g></svg>';
};

exports.render = function (order) {
  var svg = exports.renderSvg(order);
  var svgDataUri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

  return '<!doctype html><html><head><meta charset="utf-8">' +
    '<title>Tax Invoice #' + esc(order.id) + ' - ' + esc(config.shop.name) + '</title>' +
    '<style>' +
    'body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;background:#f1f5f9;color:#0f172a;margin:0;padding:32px 16px}' +
    '.wrap{max-width:780px;margin:0 auto}' +
    '.sheet-frame{background:#fff;border-radius:8px;box-shadow:0 4px 12px rgba(15,23,42,0.06);overflow:hidden}' +
    '.invoice-svg{display:block;width:100%;height:auto;-webkit-user-select:none;user-select:none}' +
    '.toolbar{margin-top:16px;display:flex;justify-content:flex-end;gap:10px}' +
    '.btn{border:none;padding:9px 16px;border-radius:5px;cursor:pointer;font-size:13px;font-weight:600;text-decoration:none;display:inline-flex;align-items:center}' +
    '.btn-secondary{background:#e2e8f0;color:#0f172a}' +
    '.btn-print{background:#0f172a;color:#fff}' +
    '@media print{body{background:#fff;padding:0}.sheet-frame{box-shadow:none}.toolbar{display:none}}' +
    '</style></head><body>' +
    '<div class="wrap">' +
    '<div class="sheet-frame"><img class="invoice-svg" src="' + svgDataUri + '" alt="Tax Invoice #' + esc(order.id) + '"></div>' +
    '<div class="toolbar">' +
    '<a class="btn btn-secondary" href="' + svgDataUri + '" download="INV-' + esc(order.id) + '.svg">Download SVG</a>' +
    '<button class="btn btn-print" onclick="window.print()">Print Invoice</button>' +
    '</div>' +
    '</div></body></html>';
};
