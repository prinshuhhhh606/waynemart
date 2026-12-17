/**
 * HTML/Print-to-PDF GST Tax Invoice View for WayneMart Quick Commerce Orders.
 */
function renderOrderInvoiceHtml(order, store) {
  const snapshot = order.priceSnapshot || {};
  const rows = (order.items || [])
    .map(
      (item, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td><strong>${escapeHtml(item.name)}</strong>${item.variantLabel ? ` (${escapeHtml(item.variantLabel)})` : ''}<br/><small>SKU: ${escapeHtml(item.sku)}</small></td>
        <td style="text-align:center">${item.quantity - (item.cancelledQuantity || 0)}</td>
        <td style="text-align:right">₹${Number(item.unitPrice).toFixed(2)}</td>
        <td style="text-align:right">${item.gstPercent || 5}% (₹${Number(item.gstAmount || 0).toFixed(2)})</td>
        <td style="text-align:right"><strong>₹${Number(item.lineTotal).toFixed(2)}</strong></td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Invoice ${escapeHtml(order.orderNumber)} - WayneMart Quick Commerce</title>
  <style>
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #2b1d17; background: #f8f5f0; margin: 0; padding: 32px; }
    .sheet { max-width: 820px; margin: 0 auto; background: #fff; border-radius: 16px; padding: 32px; border: 1px solid #e6d8c9; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #4e2f21; padding-bottom: 18px; }
    .brand { font-size: 26px; font-weight: 800; letter-spacing: 0.08em; color: #4e2f21; }
    .badge { display: inline-block; background: #5a1119; color: #fff; padding: 4px 12px; border-radius: 999px; font-size: 12px; font-weight: 600; }
    .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin: 20px 0; font-size: 13px; }
    .box { background: #faf6f1; padding: 14px; border-radius: 10px; border: 1px solid #ece0d3; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 13px; }
    th { background: #3a2218; color: #f6ede4; text-align: left; padding: 10px; }
    td { padding: 10px; border-bottom: 1px solid #eee4d9; }
    .totals { width: 320px; margin-left: auto; margin-top: 20px; font-size: 13px; }
    .totals div { display: flex; justify-content: space-between; padding: 5px 0; }
    .grand { font-size: 17px; font-weight: 800; color: #5a1119; border-top: 2px solid #3a2218; padding-top: 10px !important; margin-top: 6px; }
    .footer { margin-top: 28px; font-size: 12px; color: #7a685b; text-align: center; }
    @media print { body { background: #fff; padding: 0; } .sheet { border: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <div class="brand">WAYNEMART QUICK COMMERCE</div>
        <div style="font-size:13px;color:#6b574b;margin-top:4px;">Tax Invoice & Delivery Receipt</div>
      </div>
      <div style="text-align:right">
        <span class="badge">${escapeHtml(order.status)}</span>
        <div style="margin-top:8px;font-size:13px;"><strong>Order #${escapeHtml(order.orderNumber)}</strong></div>
        <div style="font-size:12px;color:#6b574b;">Date: ${new Date(order.createdAt).toLocaleString('en-IN')}</div>
      </div>
    </div>

    <div class="meta">
      <div class="box">
        <strong>Sold & Fulfilled By:</strong><br/>
        ${escapeHtml(store?.name || 'WayneMart Partner Store')}<br/>
        ${escapeHtml(store?.address?.line1 || '')}, ${escapeHtml(store?.address?.city || '')} - ${escapeHtml(store?.address?.pincode || '')}<br/>
        GSTIN: ${escapeHtml(store?.documents?.gstNumber || '29WAYNEMART01Z5')}
      </div>
      <div class="box">
        <strong>Deliver To:</strong><br/>
        ${escapeHtml(order.deliveryAddress?.recipientName || 'Valued Customer')}<br/>
        ${escapeHtml(order.deliveryAddress?.line1 || '')} ${escapeHtml(order.deliveryAddress?.landmark || '')}<br/>
        ${escapeHtml(order.deliveryAddress?.city || '')} - ${escapeHtml(order.deliveryAddress?.pincode || '')}<br/>
        Payment: ${escapeHtml(order.paymentMethod)} (${escapeHtml(order.paymentStatus)})
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Item Description</th>
          <th style="text-align:center">Qty</th>
          <th style="text-align:right">Unit Price</th>
          <th style="text-align:right">GST</th>
          <th style="text-align:right">Amount</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>

    <div class="totals">
      <div><span>Item Subtotal</span><span>₹${Number(snapshot.itemSubtotal || 0).toFixed(2)}</span></div>
      <div><span>GST Included / Tax</span><span>₹${Number(snapshot.gstTotal || 0).toFixed(2)}</span></div>
      <div><span>Delivery Fee</span><span>₹${Number(snapshot.deliveryFee || 0).toFixed(2)}</span></div>
      <div><span>Platform & Handling Fee</span><span>₹${Number((snapshot.platformFee || 0) + (snapshot.handlingFee || 0)).toFixed(2)}</span></div>
      ${snapshot.couponDiscount ? `<div style="color:#2e6b34"><span>Coupon (${escapeHtml(snapshot.couponCode)})</span><span>-₹${Number(snapshot.couponDiscount).toFixed(2)}</span></div>` : ''}
      ${snapshot.walletUsed ? `<div style="color:#2e6b34"><span>Wallet Applied</span><span>-₹${Number(snapshot.walletUsed).toFixed(2)}</span></div>` : ''}
      <div class="grand"><span>Grand Total</span><span>₹${Number(snapshot.grandTotal || 0).toFixed(2)}</span></div>
    </div>

    <div class="footer">
      This is a computer-generated invoice from WayneMart Quick Commerce Enterprise Platform. No signature required.
    </div>
  </div>
</body>
</html>`;
}

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

module.exports = { renderOrderInvoiceHtml };
