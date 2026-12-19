import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';

export interface ClinicalPdfSection {
  heading: string;
  lines: string[];
}

export interface ClinicalPdfOptions {
  title: string;
  docType: string;
  refId: string;
  uhid: string;
  patientName: string;
  ageSex?: string;
  department?: string;
  sections: ClinicalPdfSection[];
  signature?: {
    name: string;
    designation: string;
    nmcRegNo?: string;
    signedAt: string;
  };
  footerNote?: string;
}

/**
 * Generates an Index Superspeciality Hospital clinical PDF with letterhead,
 * UHID, QR code, digital author signature block, and "Page X of Y" numbering.
 */
export async function generateHospitalPdf(opts: ClinicalPdfOptions): Promise<{
  blob: Blob;
  file: File;
  download: () => void;
}> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  let y = 14;

  // QR code payload
  const qrPayload = JSON.stringify({
    h: 'INDEX-INDORE',
    uhid: opts.uhid,
    type: opts.docType,
    ref: opts.refId,
    ts: opts.signature?.signedAt || new Date().toISOString()
  });
  const qrDataUrl = await QRCode.toDataURL(qrPayload, { width: 120, margin: 1 });

  // Letterhead
  doc.setFillColor(12, 74, 110);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('INDEX SUPERSPECIALITY HOSPITAL', margin, 11);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text('Index City, Nemawar Road, Indore (M.P.) • 1,500-Bed Multi-Speciality Teaching Hospital', margin, 17);
  doc.text(`IndexHMS Clinical Document • ${opts.docType}`, margin, 22);

  doc.addImage(qrDataUrl, 'PNG', pageWidth - 32, 3, 20, 20);

  y = 34;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(opts.title, margin, y);
  y += 6;

  // Patient Strip
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 16, 2, 2, 'F');
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text(`UHID: ${opts.uhid}`, margin + 3, y + 6);
  doc.text(`Patient: ${opts.patientName}`, margin + 58, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.text(`Age/Sex: ${opts.ageSex || '—'}`, margin + 3, y + 12);
  doc.text(`Dept: ${opts.department || '—'}`, margin + 58, y + 12);
  doc.text(`Ref: ${opts.refId}`, pageWidth - margin - 42, y + 12);
  y += 23;

  // Content sections
  for (const sec of opts.sections) {
    if (y > 260) {
      doc.addPage();
      y = 20;
    }
    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(12, 74, 110);
    doc.text(sec.heading.toUpperCase(), margin, y);
    y += 1.5;
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y, pageWidth - margin, y);
    y += 5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    for (const rawLine of sec.lines) {
      const wrapped = doc.splitTextToSize(rawLine || '—', pageWidth - margin * 2);
      for (const wl of wrapped) {
        if (y > 268) {
          doc.addPage();
          y = 20;
        }
        doc.text(wl, margin, y);
        y += 4.5;
      }
    }
    y += 4;
  }

  // Digital signature block
  if (opts.signature) {
    if (y > 250) {
      doc.addPage();
      y = 20;
    }
    y += 4;
    doc.setDrawColor(148, 163, 184);
    doc.line(margin, y, margin + 80, y);
    y += 5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(`Digitally Signed by: ${opts.signature.name}`, margin, y);
    y += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.text(`${opts.signature.designation} | Reg No: ${opts.signature.nmcRegNo || 'N/A'}`, margin, y);
    y += 4.5;
    doc.text(`Signed At: ${opts.signature.signedAt}`, margin, y);
  }

  // Page numbers on every page
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      opts.footerNote || 'Confidential Medical Record — Index Superspeciality Hospital, Indore',
      margin,
      289
    );
    doc.text(`Page ${p} of ${pageCount}`, pageWidth - margin - 20, 289);
  }

  const blob = doc.output('blob');
  const safeName = `${opts.docType}_${opts.uhid}_${opts.refId}`.replace(/[^a-zA-Z0-9_-]/g, '_') + '.pdf';
  const file = new File([blob], safeName, { type: 'application/pdf' });

  return {
    blob,
    file,
    download: () => doc.save(safeName)
  };
}
