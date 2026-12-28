import { additionalDetails, displayDate, embeddedLogo, partyFields } from './details';
import type { BusinessDocumentDraft, BusinessDocumentTotals, BusinessParty } from './types';
import { DISCLAIMER, WATERMARK_TEXT } from './types';
import { toPersianDigits, checkedAmounts, getDocumentTitle } from './calculations';
import { getThemeById } from './themes';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function partyBlock(party: BusinessParty, label: string): string {
  const lines: string[] = [escapeHtml(label)];
  lines.push(`<strong>${escapeHtml(party.name)}</strong>`);
  for (const [field, title] of partyFields) {
    const value = party[field];
    if (value) {
      lines.push(`${title}: <bdi>${escapeHtml(value)}</bdi>`);
    }
  }
  return lines.join('<br/>');
}

export function renderDocument(
  draft: BusinessDocumentDraft,
  totals: BusinessDocumentTotals,
  options: { watermark?: boolean; rtl?: boolean; theme?: string } = {},
): string {
  const { lines, summary } = checkedAmounts(draft, totals);
  const theme = getThemeById(options.theme ?? 'classic');
  const docTitle = getDocumentTitle(draft.documentType);
  const docNumber = draft.documentNumber ?? '';
  const docDate = displayDate(draft.documentDate);

  const itemRows = lines
    .map(({ item, quantity, unitPrice, amount }, idx) => {
      return `<tr>
        <td data-label="ردیف" style="padding:8px 12px;border:1px solid ${theme.colors.border};text-align:center;">${toPersianDigits(String(idx + 1))}</td>
        <td data-label="شرح" style="padding:8px 12px;border:1px solid ${theme.colors.border};">${escapeHtml(item.description)}</td>
        <td data-label="واحد" style="padding:8px 12px;border:1px solid ${theme.colors.border};text-align:center;">${item.unit ? escapeHtml(item.unit) : '-'}</td>
        <td data-label="تعداد" style="padding:8px 12px;border:1px solid ${theme.colors.border};text-align:center;">${quantity}</td>
        <td data-label="قیمت واحد" style="padding:8px 12px;border:1px solid ${theme.colors.border};text-align:center;">${unitPrice}</td>
        <td data-label="جمع" style="padding:8px 12px;border:1px solid ${theme.colors.border};text-align:center;">${amount}</td>
      </tr>`;
    })
    .join('\n');

  const summaryRows = summary
    .map(
      ({ key, label, value }) =>
        `<tr${key === 'grandTotal' ? ' class="grand-total"' : ''}>
       <td>${label}</td>
       <td${key === 'discountAmount' ? ' class="discount"' : ''}>${value}</td>
     </tr>`,
    )
    .join('\n');

  const notesSection = draft.notes
    ? `<div style="margin-top:24px;">
        <h3 style="margin:0 0 8px 0;color:#1e293b;font-size:14px;">توضیحات</h3>
        <p style="margin:0;color:#475569;font-size:13px;white-space:pre-wrap;">${escapeHtml(draft.notes)}</p>
      </div>`
    : '';

  const footerSection = draft.footer
    ? `<div style="margin-top:16px;padding:12px;background:#f8fafc;border-radius:6px;text-align:center;color:#64748b;font-size:12px;">
        ${escapeHtml(draft.footer)}
      </div>`
    : '';

  const watermarkOverlay = options.watermark
    ? `<div style="position:fixed;top:50%;left:50%;transform:translate(-50%,-50%) rotate(-45deg);font-size:48px;color:rgba(220,38,38,0.08);font-weight:bold;pointer-events:none;z-index:1000;">
        ${escapeHtml(WATERMARK_TEXT)}
      </div>`
    : '';

  const logo = embeddedLogo(draft.logoDataUrl);
  const logoSection = logo
    ? `<img src="${escapeHtml(logo)}" style="max-height:60px;max-width:180px;object-fit:contain;" alt="لوگو" />`
    : '';

  return `<!DOCTYPE html>
<html lang="fa" dir="${options.rtl !== false ? 'rtl' : 'ltr'}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(docTitle)} ${escapeHtml(docNumber)}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: 'Vazirmatn', 'Tahoma', 'Arial', sans-serif;
    direction: rtl;
    background: ${theme.colors.background};
    color: ${theme.colors.text};
    line-height: 1.6;
  }
  .container {
    max-width: 800px;
    margin: 20px auto;
    background: ${theme.colors.surface};
    padding: 32px;
    border-radius: 12px;
    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
  }
  .header {
    text-align: center;
    margin-bottom: 24px;
    padding-bottom: 16px;
    border-bottom: 2px solid ${theme.colors.primary};
  }
  .header h1 {
    font-size: 22px;
    color: ${theme.colors.primary};
    margin-bottom: 8px;
  }
  .meta {
    font-size: 13px;
    color: ${theme.colors.textSecondary};
  }
  .parties {
    display: flex;
    gap: 24px;
    margin: 20px 0;
  }
  .party-box {
    flex: 1;
    padding: 16px;
    background: ${theme.colors.surface};
    border-radius: 8px;
    border: 1px solid ${theme.colors.border};
    font-size: 13px;
    line-height: 1.8;
  }
  .party-box strong {
    display: block;
    font-size: 14px;
    margin-bottom: 4px;
    color: ${theme.colors.text};
  }
  .items-table {
    width: 100%;
    border-collapse: collapse;
    margin: 20px 0;
    font-size: 13px;
  }
  .items-table thead th {
    background: ${theme.colors.headerBg};
    color: ${theme.colors.headerText};
    padding: 10px 12px;
    font-weight: 600;
    text-align: center;
  }
  .totals-box {
    margin-left: 0;
    margin-bottom: 20px;
  }
  .totals-box table {
    width: 300px;
    margin-left: 0;
    margin-right: auto;
    border-collapse: collapse;
    font-size: 13px;
  }
  .totals-box td {
    padding: 8px 12px;
    border: 1px solid ${theme.colors.border};
  }
  .totals-box td:first-child { font-weight: 600; }
  .totals-box td:last-child { text-align: center; }
  .totals-box .discount { color: ${theme.colors.discount}; }
  .totals-box .grand-total td {
    background: ${theme.colors.headerBg};
    color: ${theme.colors.headerText};
    font-weight: 700;
    font-size: 15px;
  }
  .disclaimer {
    margin-top: 24px;
    padding: 12px;
    background: #fffbeb;
    border: 1px solid #fde68a;
    border-radius: 8px;
    font-size: 11px;
    color: #92400e;
    line-height: 1.8;
  }
  .party-box { min-width: 0; overflow-wrap: anywhere; }
  td, p, .meta { overflow-wrap: anywhere; }
  @media screen and (max-width: 620px) {
    .container { padding: 10px; }
    .parties { flex-direction: column; gap: 8px; }
    .items-table, .items-table tbody { display: block; }
    .items-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .items-table tr { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); margin-block: 10px; }
    .items-table td { padding: 5px !important; min-width: 0; }
    .items-table td:nth-child(5), .items-table td:nth-child(6) { grid-column: span 2; }
    .items-table td::before { content: attr(data-label); display: block; font-size: 11px; color: ${theme.colors.textSecondary}; }
    .totals-box table { max-width: 100%; }
  }
  @media print {
    .totals-box, .items-table tr { break-inside: avoid; }
    body { background: ${theme.colors.surface}; }
    .container { box-shadow: none; margin: 0; padding: 20px; max-width: 100%; }
  }
</style>
</head>
<body>
${watermarkOverlay}
<div class="container">
  <div class="header">
    ${logoSection}
    <h1>${escapeHtml(docTitle)}</h1>
    <div class="meta">
      شماره: <bdi>${escapeHtml(docNumber)}</bdi>${docDate ? ` | تاریخ: ${docDate}` : ''}
    </div>
  </div>

  <div class="parties">
    <div class="party-box">
      ${partyBlock(draft.seller, draft.documentType === 'receipt' ? 'دریافت‌کننده' : 'فروشنده')}
    </div>
    <div class="party-box">
      ${partyBlock(draft.buyer, draft.documentType === 'receipt' ? 'پرداخت‌کننده' : 'خریدار')}
    </div>
  </div>

  <table class="items-table">
    <thead>
      <tr>
        <th style="width:50px;">ردیف</th>
        <th>شرح</th>
        <th style="width:70px;">واحد</th>
        <th style="width:70px;">تعداد</th>
        <th style="width:120px;">قیمت واحد</th>
        <th style="width:120px;">جمع</th>
      </tr>
    </thead>
    <tbody>
      ${itemRows}
    </tbody>
  </table>

  <div class="totals-box">
    <table>${summaryRows}</table>
  </div>

  ${additionalDetails(draft)
    .map(
      ({ label, value }) =>
        `<p style="white-space:pre-wrap"><strong>${label}</strong> <bdi>${escapeHtml(value)}</bdi></p>`,
    )
    .join('')}
  ${notesSection}
  ${footerSection}

  <div class="disclaimer">
    ${escapeHtml(DISCLAIMER)}
  </div>
</div>
</body>
</html>`;
}
