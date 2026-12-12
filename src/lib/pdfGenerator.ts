import { jsPDF } from 'jspdf';
import { DEMO_COMPANY } from '@/data/catalog';
import { CustomerProfile, formatCustomerLabel } from '@/data/customers';
import { QuoteEvaluation } from './marginEngine';
import { Deal } from './deal';

function pdfCurrency(amount: number): string {
  return `Rs. ${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function buildPdfDoc(params: {
  title: string;
  docNumber: string;
  customer: CustomerProfile;
  evaluation: QuoteEvaluation;
  qrDataUrl?: string;
  // Invoice extras
  invoiceExtras?: {
    advanceReceived: number;
    variationTotal: number;
    balanceDue: number;
    variations?: { description: string; amount: number }[];
  };
}): jsPDF {
  const { title, docNumber, customer, evaluation, qrDataUrl, invoiceExtras } = params;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 44;

  // Minimalist vector Bill-Book logo mark
  doc.setFillColor(79, 70, 229);
  doc.roundedRect(40, y - 16, 20, 22, 3, 3, 'F');
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(1.2);
  doc.line(45, y - 11, 55, y - 11);
  doc.line(45, y - 6, 55, y - 6);
  doc.line(45, y - 1, 52, y - 1);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text(title, 68, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Ref #: ${docNumber}`, pageWidth - 40, y - 6, { align: 'right' });
  doc.text(
    `Date: ${new Date().toLocaleDateString('en-IN')}`,
    pageWidth - 40,
    y + 8,
    { align: 'right' }
  );

  y += 22;
  doc.setDrawColor(203, 213, 225);
  doc.line(40, y, pageWidth - 40, y);
  y += 18;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`${DEMO_COMPANY.name} (DEMO)`, 40, y);
  doc.text('Billed To:', pageWidth / 2 + 15, y);

  y += 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  doc.text(`Proprietor: ${DEMO_COMPANY.proprietor} | ${DEMO_COMPANY.address}`, 40, y);
  doc.text(formatCustomerLabel(customer), pageWidth / 2 + 15, y);

  y += 13;
  doc.text(
    `Demo GSTIN: ${DEMO_COMPANY.gstin} (State ${DEMO_COMPANY.stateCode})`,
    40,
    y
  );
  doc.text(
    `State: ${customer.state} (Code ${evaluation.customerStateCode})`,
    pageWidth / 2 + 15,
    y
  );

  y += 13;
  doc.text(
    `Phone: ${DEMO_COMPANY.phone} | Email: ${DEMO_COMPANY.email}`,
    40,
    y
  );
  if (customer.gstin) {
    doc.text(`Customer GSTIN (Demo): ${customer.gstin}`, pageWidth / 2 + 15, y);
  }

  y += 13;
  doc.text(`Demo UPI VPA: ${DEMO_COMPANY.upiVpa}`, 40, y);

  y += 22;

  // Table header
  doc.setFillColor(241, 245, 249);
  doc.rect(40, y - 12, pageWidth - 80, 20, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);

  doc.text('Item / SKU', 46, y);
  doc.text('HSN/SAC*', 250, y);
  doc.text('Qty', 302, y, { align: 'right' });
  doc.text('Rate', 366, y, { align: 'right' });
  doc.text('Taxable', 434, y, { align: 'right' });
  doc.text('GST%', 480, y, { align: 'right' });
  doc.text('Total', pageWidth - 46, y, { align: 'right' });

  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);

  for (const line of evaluation.lines) {
    if (y > 680) {
      doc.addPage();
      y = 44;
    }
    const label = `${line.name} [${line.sku}]`;
    const wrapped = doc.splitTextToSize(label, 195);
    doc.setTextColor(51, 65, 85);
    doc.text(wrapped, 46, y);
    doc.text(line.hsn, 250, y);
    doc.text(
      line.displayDashQty ? '-' : `${line.qty} ${line.unit}`,
      302,
      y,
      { align: 'right' }
    );
    doc.text(line.effectiveUnitPrice.toFixed(2), 366, y, { align: 'right' });
    doc.text(line.lineTaxable.toFixed(2), 434, y, { align: 'right' });
    doc.text(`${line.gstPct}%`, 480, y, { align: 'right' });
    doc.text(line.lineTotal.toFixed(2), pageWidth - 46, y, { align: 'right' });

    y += Math.max(14, wrapped.length * 11 + 3);
    if (line.includedItemsText || line.extraChargesNote) {
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      const bundleText = [
        line.includedItemsText ? `Includes: ${line.includedItemsText}` : '',
        line.extraChargesNote ? `Note: ${line.extraChargesNote}` : '',
      ]
        .filter(Boolean)
        .join(' | ');
      const bundleWrapped = doc.splitTextToSize(bundleText, 220);
      doc.text(bundleWrapped, 46, y);
      y += bundleWrapped.length * 10 + 2;
      doc.setFontSize(8.5);
      doc.setTextColor(51, 65, 85);
    }
    if (line.solarSplit) {
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `  Turnkey split: 70% goods Rs.${line.solarSplit.goodsTaxable.toFixed(
          2
        )} @5% (Rs.${line.solarSplit.goodsGst5.toFixed(
          2
        )}) + 30% service Rs.${line.solarSplit.serviceTaxable.toFixed(
          2
        )} @18% (Rs.${line.solarSplit.serviceGst18.toFixed(2)})`,
        46,
        y
      );
      y += 12;
      doc.setFontSize(8.5);
      doc.setTextColor(51, 65, 85);
    }
    doc.setDrawColor(241, 245, 249);
    doc.line(40, y - 4, pageWidth - 40, y - 4);
  }

  // Variation lines (invoice only)
  if (invoiceExtras?.variations && invoiceExtras.variations.length > 0) {
    y += 8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(79, 70, 229);
    doc.text('Variations / Change Orders:', 46, y);
    y += 14;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    for (const v of invoiceExtras.variations) {
      doc.setTextColor(51, 65, 85);
      doc.text(v.description, 46, y);
      doc.text(
        (v.amount >= 0 ? '+' : '') + pdfCurrency(v.amount),
        pageWidth - 46,
        y,
        { align: 'right' }
      );
      y += 13;
    }
  }

  // Totals section
  y += 12;
  const totalsX = 325;
  const valX = pageWidth - 46;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  if (evaluation.discountAmountApplied > 0) {
    doc.text(
      `Discount Applied (${evaluation.discountPctApplied.toFixed(1)}%):`,
      totalsX,
      y
    );
    doc.text(`- ${pdfCurrency(evaluation.discountAmountApplied)}`, valX, y, {
      align: 'right',
    });
    y += 14;
  }
  doc.text('Taxable Value (Excl. GST):', totalsX, y);
  doc.text(pdfCurrency(evaluation.taxableTotal), valX, y, { align: 'right' });
  y += 14;

  if (evaluation.isIntraState) {
    doc.text('CGST (Demo Intra-State):', totalsX, y);
    doc.text(pdfCurrency(evaluation.cgst), valX, y, { align: 'right' });
    y += 14;
    doc.text('SGST (Demo Intra-State):', totalsX, y);
    doc.text(pdfCurrency(evaluation.sgst), valX, y, { align: 'right' });
    y += 14;
  } else {
    doc.text('IGST (Demo Inter-State):', totalsX, y);
    doc.text(pdfCurrency(evaluation.igst), valX, y, { align: 'right' });
    y += 14;
  }

  if (Math.abs(evaluation.roundOff) > 0) {
    doc.text('Round-off:', totalsX, y);
    doc.text(pdfCurrency(evaluation.roundOff), valX, y, { align: 'right' });
    y += 14;
  }

  if (invoiceExtras && invoiceExtras.variationTotal !== 0) {
    doc.text('Variation Total:', totalsX, y);
    doc.text(
      (invoiceExtras.variationTotal >= 0 ? '+' : '') +
        pdfCurrency(invoiceExtras.variationTotal),
      valX,
      y,
      { align: 'right' }
    );
    y += 14;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Grand Total (Incl. GST):', totalsX, y);
  doc.text(
    pdfCurrency(evaluation.grandTotal + (invoiceExtras?.variationTotal ?? 0)),
    valX,
    y,
    { align: 'right' }
  );
  y += 18;

  if (invoiceExtras && invoiceExtras.advanceReceived > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    doc.text('Less: Advance Received:', totalsX, y);
    doc.text(`- ${pdfCurrency(invoiceExtras.advanceReceived)}`, valX, y, {
      align: 'right',
    });
    y += 14;

    doc.setFillColor(254, 243, 199);
    doc.rect(totalsX - 8, y - 12, pageWidth - 40 - (totalsX - 8), 22, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(120, 53, 15);
    doc.text('Balance Due:', totalsX, y + 2);
    doc.text(pdfCurrency(invoiceExtras.balanceDue), valX, y + 2, {
      align: 'right',
    });
    y += 26;
  }

  // UPI advance row (quote only)
  if (!invoiceExtras) {
    doc.setFillColor(236, 253, 245);
    doc.rect(totalsX - 8, y - 12, pageWidth - 40 - (totalsX - 8), 22, 'F');
    doc.setTextColor(6, 95, 70);
    doc.setFontSize(10);
    doc.text('40% Advance via UPI:', totalsX, y + 2);
    doc.text(`Rs. ${evaluation.advance40.toLocaleString('en-IN')}.00`, valX, y + 2, {
      align: 'right',
    });
    y += 24;
  }

  // Work Schedule & Payment Terms
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(`Work Schedule: ${DEMO_COMPANY.workSchedule}`, 40, Math.max(y + 18, 690));
  doc.text(`Payment Terms: ${DEMO_COMPANY.paymentTerms}`, 40, Math.max(y + 30, 702));

  if (qrDataUrl) {
    try {
      doc.addImage(qrDataUrl, 'PNG', 40, y - 55, 86, 86);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text('Scan for 40% UPI Advance (Demo)', 40, y + 40);
      doc.text(`Demo VPA: ${DEMO_COMPANY.upiVpa}`, 40, y + 50);
    } catch {
      // Skip QR if invalid
    }
  }

  const footerY = 770;
  doc.setDrawColor(226, 232, 240);
  doc.line(40, footerY - 14, pageWidth - 40, footerY - 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    '* Demo values. Verify with your CA. Demo rules — real place-of-supply rules vary.',
    40,
    footerY
  );
  doc.text(
    invoiceExtras
      ? 'TAX INVOICE (demo data) — real GST invoices require a licensed accounting system.'
      : 'This document is a commercial quotation only and is NOT a GST tax invoice.',
    40,
    footerY + 11
  );

  return doc;
}

/** Quotation PDF — titled "QUOTATION (demo data — not a tax invoice)" */
export function generateQuotationPdf(params: {
  quoteNumber: string;
  customer: CustomerProfile;
  evaluation: QuoteEvaluation;
  qrDataUrl?: string;
}): void {
  const doc = buildPdfDoc({
    title: 'QUOTATION (demo data — not a tax invoice)',
    docNumber: params.quoteNumber,
    customer: params.customer,
    evaluation: params.evaluation,
    qrDataUrl: params.qrDataUrl,
  });
  doc.save(`${params.quoteNumber}.pdf`);
}

/** Returns base64 data URL of quotation PDF (for saving to deal record) */
export function generateQuotationPdfDataUrl(params: {
  quoteNumber: string;
  customer: CustomerProfile;
  evaluation: QuoteEvaluation;
  qrDataUrl?: string;
}): string {
  const doc = buildPdfDoc({
    title: 'QUOTATION (demo data — not a tax invoice)',
    docNumber: params.quoteNumber,
    customer: params.customer,
    evaluation: params.evaluation,
    qrDataUrl: params.qrDataUrl,
  });
  return doc.output('datauristring');
}

/** Invoice PDF — titled "TAX INVOICE (demo data)" */
export function generateInvoicePdf(params: {
  invoiceNumber: string;
  customer: CustomerProfile;
  evaluation: QuoteEvaluation;
  advanceReceived: number;
  variationTotal: number;
  balanceDue: number;
  variations?: { description: string; amount: number }[];
  qrDataUrl?: string;
}): void {
  const doc = buildPdfDoc({
    title: 'TAX INVOICE (demo data)',
    docNumber: params.invoiceNumber,
    customer: params.customer,
    evaluation: params.evaluation,
    qrDataUrl: params.qrDataUrl,
    invoiceExtras: {
      advanceReceived: params.advanceReceived,
      variationTotal: params.variationTotal,
      balanceDue: params.balanceDue,
      variations: params.variations,
    },
  });
  doc.save(`${params.invoiceNumber}.pdf`);
}
