/**
 * Transactional HTML Email View Templates for WayneMart Notification Engine.
 */
function renderEmailTemplate({ title, recipientName, headline, body, ctaLabel, ctaUrl }) {
  return `
  <div style="font-family:Arial,sans-serif;background:#f3eae0;padding:24px;color:#3a2218;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e2d3c2;">
      <div style="background:#5a1119;color:#f3ebd9;padding:20px 24px;font-weight:700;letter-spacing:0.06em;">
        WAYNEMART QUICK COMMERCE
      </div>
      <div style="padding:24px;">
        <h2 style="margin-top:0;color:#3a2218;">${headline || title}</h2>
        <p>Hi ${recipientName || 'there'},</p>
        <p style="line-height:1.6;">${body}</p>
        ${
          ctaLabel && ctaUrl
            ? `<p style="margin:24px 0;"><a href="${ctaUrl}" style="background:#4e2f21;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600;">${ctaLabel}</a></p>`
            : ''
        }
        <hr style="border:none;border-top:1px solid #eee3d8;margin:20px 0;"/>
        <p style="font-size:12px;color:#7a685b;">WayneMart Automated Dispatch & Commerce Notifications</p>
      </div>
    </div>
  </div>`;
}

module.exports = { renderEmailTemplate };
