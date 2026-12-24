export function printReceiptOnly(orientation = "portrait") {
  const printOrientation = normalizePrintOrientation(orientation);
  document.getElementById("receipt-print-page-style")?.remove();
  document.body.classList.add("receipt-printing");
  document.body.classList.add(`receipt-print-${printOrientation}`);
  const pageStyle = document.createElement("style");
  pageStyle.id = "receipt-print-page-style";
  pageStyle.textContent = `@page { size: A4 ${printOrientation}; margin: 0; }`;
  document.head.appendChild(pageStyle);

  const cleanup = () => {
    document.body.classList.remove("receipt-printing");
    document.body.classList.remove(`receipt-print-${printOrientation}`);
    pageStyle.remove();
    window.removeEventListener("afterprint", cleanup);
  };

  window.addEventListener("afterprint", cleanup, { once: true });
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      window.print();
    });
  });
}

export function downloadReceiptHtml(receiptElement, { filename = "receipt", orientation = "portrait" } = {}) {
  if (!receiptElement) return;

  const printOrientation = normalizePrintOrientation(orientation);
  const receiptHtml = receiptElement.outerHTML;
  const title = sanitizeFilename(filename || "receipt");
  const pageHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: A4 ${printOrientation}; margin: 0; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      color: #0f172a;
      background: #ffffff;
      font-family: Inter, Arial, sans-serif;
      direction: ltr;
    }
    .receipt-a4-page {
      width: ${printOrientation === "landscape" ? "297mm" : "210mm"};
      min-height: ${printOrientation === "landscape" ? "210mm" : "297mm"};
      margin: 0 auto;
      padding: 0;
      color: #0f172a;
      background: #ffffff;
      direction: ltr;
    }
.receipt-print-area {
      width: 100%;
      min-height: ${printOrientation === "landscape" ? "84mm" : "98mm"};
      margin: 0;
      padding: 4.5mm;
      color: #0f172a;
      background: #ffffff;
      direction: ltr;
    }


    /* Two receipts per A4 page (side-by-side) */
    .receipt-two-up {
      width: 100%;
      display: grid;
      grid-template-columns: 1fr 1fr;
      column-gap: 6mm;
      align-items: start;
      padding: 4.5mm;
    }

    .receipt-copy {
      width: 100%;
      border: 0;
      padding: 0;
    }


    .receipt-header,
    .receipt-footer {
      display: flex;
      justify-content: space-between;
      gap: 10px;
    }
    .receipt-header {
      align-items: flex-start;
      padding-bottom: 3mm;
      border-bottom: 2px solid #0f766e;
    }
    .receipt-school-brand { display: flex; align-items: flex-start; gap: 10px; min-width: 0; }
    .receipt-school-brand img,
    .receipt-logo-fallback {
      width: 44px;
      height: 44px;
      flex: 0 0 44px;
      object-fit: contain;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      display: grid;
      place-items: center;
      color: #0f766e;
      font-weight: 900;
      background: #f8fafc;
    }
    .receipt-school-brand h2 { margin-top: 0; }
    .receipt-header h2 { margin: 0; font-size: 16px; line-height: 1.1; }
    .receipt-school-description {
      max-width: 122mm;
      margin: 1mm 0;
      color: #475569;
      font-size: 7.5px;
      font-weight: 700;
      line-height: 1.2;
    }
    .receipt-header span,
    .receipt-number span,
    .receipt-note-box span,
    .receipt-signature span {
      display: block;
      color: #64748b;
      font-size: 9px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: .06em;
    }
    .receipt-number { min-width: 34mm; text-align: right; }
    .receipt-number strong { display: block; margin-top: 2px; font-size: 10px; word-break: break-word; }
    .receipt-info-grid {
      display: grid;
      grid-template-columns: repeat(${printOrientation === "landscape" ? "5" : "4"}, minmax(0, 1fr));
      gap: 1.7mm 3mm;
      margin: 2.5mm 0 2mm;
    }
    .receipt-info-grid div { display: grid; gap: 1px; padding-bottom: 1.2mm; border-bottom: 1px solid #e2e8f0; }
    .receipt-info-grid span { color: #64748b; font-size: 7.5px; }
    .receipt-info-grid strong { color: #0f172a; font-size: 8.8px; line-height: 1.2; }
    .receipt-lines {
      width: 100%;
      min-width: 0;
      table-layout: fixed;
      border-collapse: collapse;
      margin: 3mm 0 2mm;
      font-size: 9px;
      line-height: 1.15;
    }
    .receipt-lines th,
    .receipt-lines td {
      padding: 1.4mm 2mm;
      border: 1px solid #cbd5e1;
      text-align: left;
      color: #0f172a;
      background: #ffffff;
      word-break: break-word;
    }
    .receipt-lines th { color: #334155; background: #f8fafc; }
    .receipt-lines td:last-child,
    .receipt-lines th:last-child { text-align: right; }
    .receipt-lines tfoot td { font-weight: 800; background: #ecfdf5; }
    .receipt-note-box {
      min-height: 12mm;
      margin-top: 3mm;
      padding: 2mm 2.5mm;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      background: #f8fafc;
    }
    .receipt-note-box p { min-height: 4mm; margin: 0; white-space: pre-wrap; font-size: 9px; line-height: 1.25; }
    .receipt-footer {
      margin-top: 4mm;
      padding-top: 4mm;
      color: #475569;
      border-top: 1px solid #cbd5e1;
      font-size: 9px;
    }
    .receipt-signature { min-width: 34mm; display: grid; gap: 6mm; text-align: center; color: #0f172a; }
    .receipt-signature strong { padding-top: 1.5mm; border-top: 1px solid #475569; font-size: 9px; }
    .receipt-a4-page {
      width: ${printOrientation === "landscape" ? "297mm" : "210mm"};
      min-height: ${printOrientation === "landscape" ? "204mm" : "auto"};
    }
    .receipt-two-up {
      position: relative;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 4mm;
      height: ${printOrientation === "landscape" ? "204mm" : "auto"};
      padding: 3mm 4mm;
      align-items: stretch;
    }
    .receipt-two-up::before {
      content: "";
      position: absolute;
      top: 0;
      bottom: 0;
      left: 50%;
      border-left: 1px dashed #9ca3af;
    }
    .receipt-copy {
      width: 100%;
      border: 0;
      padding: 0;
      display: flex;
    }
    .receipt-print-area {
      width: 100%;
      min-height: ${printOrientation === "landscape" ? "192mm" : "112mm"};
      height: ${printOrientation === "landscape" ? "192mm" : "auto"};
      display: flex;
      flex-direction: column;
      padding: 2.5mm 3mm;
      border: 1px solid #111827;
      border-radius: 2.5mm;
      overflow: visible;
      color: #000000;
      font-family: Arial, Helvetica, sans-serif;
    }
    .receipt-copy-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 2mm;
      color: #000000;
      font-size: 9px;
      font-weight: 700;
      line-height: 1.1;
    }
    .receipt-copy-head strong {
      color: #0057ff;
      font-size: 8.5px;
      font-weight: 800;
    }
    .receipt-header {
      display: flex;
      justify-content: center;
      gap: 0;
      padding-bottom: 0;
      border-bottom: 0;
    }
    .receipt-school-brand {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      text-align: left;
      min-width: 0;
    }
    .receipt-school-brand img,
    .receipt-logo-fallback {
      width: 11mm;
      height: 11mm;
      flex: 0 0 11mm;
      object-fit: contain;
      border: 0;
      border-radius: 999px;
      background: transparent;
    }
    .receipt-school-text {
      min-width: 0;
    }
    .receipt-header h2 {
      margin: 0;
      color: #111111;
      font-size: 9.8px;
      font-weight: 800;
      line-height: 1.15;
      text-transform: uppercase;
    }
    .receipt-school-description,
    .receipt-school-email {
      max-width: 72mm;
      margin: .5mm 0 0;
      color: #111111;
      font-size: 6.5px;
      font-weight: 700;
      line-height: 1.25;
      text-transform: uppercase;
    }
    .receipt-title-pill {
      width: fit-content;
      margin: 2mm auto 1.8mm;
      padding: 1.3mm 4.5mm;
      border-radius: 2.5mm;
      color: #ffffff;
      background: #4b008f;
      font-size: 9.5px;
      font-weight: 800;
      line-height: 1;
      text-align: center;
    }
    .receipt-info-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: .6mm 3mm;
      margin: 0 0 1.4mm;
    }
    .receipt-info-grid div {
      display: grid;
      grid-template-columns: 18mm 1fr;
      gap: 1mm;
      align-items: baseline;
      padding-bottom: 0;
      border-bottom: 0;
    }
    .receipt-info-grid span,
    .receipt-info-grid strong {
      color: #000000;
      font-size: 7.2px;
      line-height: 1.2;
    }
    .receipt-info-grid span { font-weight: 700; }
    .receipt-info-grid strong { font-weight: 600; }
    .receipt-lines {
      width: 100%;
      margin: .8mm 0 0;
      border-collapse: collapse;
      font-size: 7.2px;
      line-height: 1.2;
    }
    .receipt-lines th,
    .receipt-lines td {
      padding: .55mm .8mm;
      border: 0;
      color: #000000;
      background: transparent;
      text-align: left;
    }
    .receipt-lines thead {
      border-top: 1px dashed #9ca3af;
      border-bottom: 1px dashed #9ca3af;
    }
    .receipt-lines th {
      color: #000000;
      background: transparent;
      font-weight: 800;
    }
    .receipt-lines th:not(:first-child),
    .receipt-lines td:not(:first-child) {
      text-align: right;
    }
    .receipt-extra-note {
      margin-top: 1.5mm;
      font-size: 7.2px;
      color: #000000;
    }
    .receipt-extra-note span { font-weight: 700; }
    .receipt-extra-note p { display: inline; margin: 0; }
    .receipt-summary-footer {
      margin-top: auto;
      padding-top: 1.6mm;
      border-top: 1px solid #111827;
      color: #000000;
      font-size: 7.4px;
      line-height: 1.3;
    }
    .receipt-totals-block {
      display: grid;
      gap: .4mm;
    }
    .receipt-total-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 8px;
    }
    .receipt-total-row span { font-weight: 600; }
    .receipt-total-row strong { font-weight: 700; }
    .receipt-total-row.is-grand strong { font-weight: 800; }
    .receipt-remarks-row {
      margin-top: 1mm;
      font-size: 7.2px;
    }
    .receipt-remarks-row strong { font-weight: 800; }
    .receipt-signature-line {
      margin-top: 2mm;
      text-align: right;
      font-size: 7.2px;
      font-style: italic;
      font-weight: 600;
    }
  </style>
</head>
<body>${receiptHtml}</body>
</html>`;

  const blob = new Blob([pageHtml], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${title}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 500);
}

function normalizePrintOrientation(orientation) {
  return orientation === "landscape" ? "landscape" : "portrait";
}

function sanitizeFilename(value) {
  return String(value || "receipt")
    .trim()
    .replace(/[<>:"/\\|?*]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80) || "receipt";
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
