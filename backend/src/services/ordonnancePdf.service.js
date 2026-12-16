const PDFDocument = require('pdfkit');

const STATUS_LABELS = Object.freeze({
  emise: 'Émise',
  validee: 'Validée',
  delivree: 'Délivrée'
});

function formatDateTime(value) {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} à ${hh}:${min}`;
}

function formatDateOnly(value) {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function buildOrdonnancePdfFilename(ordonnance) {
  const rawRef =
    (ordonnance && ordonnance.reference) ||
    (ordonnance && ordonnance._id ? String(ordonnance._id) : 'document');
  const safeRef = String(rawRef).replace(/[^A-Za-z0-9_-]/g, '');
  return `ordonnance-${safeRef || 'meditrack'}.pdf`;
}

function formatPersonName(person, prefix = '') {
  if (!person || typeof person !== 'object') {
    return person ? String(person) : '—';
  }
  const full = [person.firstName, person.lastName].filter(Boolean).join(' ').trim();
  if (!full) return '—';
  return prefix ? `${prefix} ${full}` : full;
}

function drawDivider(doc, x, y, width, color = '#D1D5DB', lineWidth = 0.75) {
  doc
    .save()
    .moveTo(x, y)
    .lineTo(x + width, y)
    .strokeColor(color)
    .lineWidth(lineWidth)
    .stroke()
    .restore();
}

/**
 * Génère le PDF A4 sobre d'une ordonnance médicale sur 1 page (sauf liste très longue) via PDFKit.
 * @param {object} ordonnance - Ordonnance populée (médecin, patient, consultation, lignes).
 * @returns {Promise<Buffer>} Buffer binaire du document PDF généré.
 */
function generateOrdonnancePdfBuffer(ordonnance) {
  return new Promise((resolve, reject) => {
    try {
      const marginX = 50;
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 45, bottom: 20, left: marginX, right: marginX },
        bufferPages: true,
        info: {
          Title: `Ordonnance ${ordonnance.reference || ordonnance._id || ''}`.trim(),
          Author: formatPersonName(ordonnance.doctorId, 'Dr'),
          Subject: 'Ordonnance médicale numérique MediTrack',
          Creator: 'MediTrack Platform'
        }
      });

      const chunks = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('error', (err) => reject(err));
      doc.on('end', () => resolve(Buffer.concat(chunks)));

      const pageWidth = doc.page.width;
      const contentWidth = pageWidth - marginX * 2;
      const reference = ordonnance.reference || String(ordonnance._id || 'ORD-MEDITRACK');
      const status = ordonnance.status || 'emise';
      const statusLabel = STATUS_LABELS[status] || String(status);

      // 1. En-tête médical sobre (fond blanc, sans encadré)
      let y = 45;

      const doctorName = formatPersonName(ordonnance.doctorId, 'Dr.');
      const doctorSpecialty =
        ordonnance.doctorId && typeof ordonnance.doctorId === 'object'
          ? ordonnance.doctorId.specialite || ordonnance.doctorId.specialty || 'Médecine générale'
          : 'Médecine générale';
      const doctorEmail =
        ordonnance.doctorId && typeof ordonnance.doctorId === 'object'
          ? ordonnance.doctorId.email || ''
          : '';

      // Colonne gauche : Médecin
      doc.fillColor('#111827').font('Helvetica-Bold').fontSize(13).text(doctorName, marginX, y, {
        width: contentWidth * 0.55,
        lineBreak: false
      });
      doc
        .fillColor('#4B5563')
        .font('Helvetica')
        .fontSize(9.5)
        .text(doctorSpecialty, marginX, y + 17, { width: contentWidth * 0.55, lineBreak: false });
      if (doctorEmail) {
        doc
          .fillColor('#6B7280')
          .fontSize(8.5)
          .text(doctorEmail, marginX, y + 31, { width: contentWidth * 0.55, lineBreak: false });
      }

      // Colonne droite : Titre Ordonnance & Référence
      doc
        .fillColor('#111827')
        .font('Helvetica-Bold')
        .fontSize(14)
        .text('ORDONNANCE MÉDICALE', marginX + contentWidth * 0.45, y, {
          width: contentWidth * 0.55,
          align: 'right',
          lineBreak: false
        });
      doc
        .fillColor('#374151')
        .font('Helvetica')
        .fontSize(9)
        .text(`Réf. : ${reference}`, marginX + contentWidth * 0.45, y + 18, {
          width: contentWidth * 0.55,
          align: 'right',
          lineBreak: false
        });
      doc
        .fillColor('#6B7280')
        .fontSize(8.5)
        .text(
          `Date : ${formatDateTime(ordonnance.issuedAt || ordonnance.createdAt)}  ·  Statut : ${statusLabel}`,
          marginX + contentWidth * 0.35,
          y + 32,
          {
            width: contentWidth * 0.65,
            align: 'right',
            lineBreak: false
          }
        );

      y += 54;
      drawDivider(doc, marginX, y, contentWidth, '#111827', 1);
      y += 16;

      // 2. Informations Patient (sobre, sans encadré)
      const patientName = formatPersonName(ordonnance.patientId);
      const patientMeta = [];
      if (ordonnance.patientId && typeof ordonnance.patientId === 'object') {
        if (ordonnance.patientId.cin) patientMeta.push(`CIN : ${ordonnance.patientId.cin}`);
        if (ordonnance.patientId.dateOfBirth) {
          patientMeta.push(`Né(e) le : ${formatDateOnly(ordonnance.patientId.dateOfBirth)}`);
        }
        if (ordonnance.patientId.phone) patientMeta.push(`Tél. : ${ordonnance.patientId.phone}`);
      }

      doc
        .fillColor('#6B7280')
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text('PATIENT', marginX, y, { lineBreak: false });
      y += 13;
      doc
        .fillColor('#111827')
        .font('Helvetica-Bold')
        .fontSize(11)
        .text(patientName, marginX, y, { width: contentWidth, lineBreak: false });
      y += 15;

      if (patientMeta.length > 0) {
        doc
          .fillColor('#4B5563')
          .font('Helvetica')
          .fontSize(9)
          .text(patientMeta.join('   ·   '), marginX, y, { width: contentWidth, lineBreak: false });
        y += 15;
      }

      if (ordonnance.consultationId && typeof ordonnance.consultationId === 'object') {
        const diagnosis = ordonnance.consultationId.diagnosis || 'Consultation médicale';
        doc
          .fillColor('#374151')
          .font('Helvetica')
          .fontSize(9)
          .text(`Motif / Diagnostic : ${diagnosis}`, marginX, y, { width: contentWidth });
        y = doc.y + 6;
      }

      y += 6;
      drawDivider(doc, marginX, y, contentWidth, '#E5E7EB', 0.75);
      y += 18;

      // 3. Prescription — Liste minimaliste sur fond blanc
      const items = Array.isArray(ordonnance.items) ? ordonnance.items : [];
      doc
        .fillColor('#111827')
        .font('Helvetica-Bold')
        .fontSize(11)
        .text(`PRESCRIPTION (${items.length} médicament${items.length > 1 ? 's' : ''})`, marginX, y, {
          lineBreak: false
        });
      y += 20;

      const drawTableHeader = (startY) => {
        doc.fillColor('#4B5563').font('Helvetica-Bold').fontSize(8.5);
        doc.text('#', marginX, startY, { width: 20, lineBreak: false });
        doc.text('Médicament', marginX + 22, startY, { width: 175, lineBreak: false });
        doc.text('Posologie & Fréquence', marginX + 202, startY, { width: 165, lineBreak: false });
        doc.text('Durée', marginX + 372, startY, { width: 75, lineBreak: false });
        doc.text('Qté', marginX + 450, startY, { width: 45, align: 'right', lineBreak: false });
        drawDivider(doc, marginX, startY + 14, contentWidth, '#9CA3AF', 0.8);
        return startY + 22;
      };

      y = drawTableHeader(y);

      items.forEach((item, index) => {
        const medName = item.medicationName || 'Médicament';
        const posologyLine = item.frequency
          ? `${item.dosage || '—'} · ${item.frequency}`
          : item.dosage || '—';
        const duration = item.duration || '—';
        const quantity =
          item.quantity !== undefined && item.quantity !== null ? String(item.quantity) : '1';
        const instructions = item.instructions ? `Instructions : ${item.instructions}` : '';

        const rowHeight = instructions ? 36 : 24;
        if (y + rowHeight > doc.page.height - 110) {
          doc.addPage();
          y = drawTableHeader(45);
        }

        doc.fillColor('#6B7280').font('Helvetica').fontSize(9);
        doc.text(`${index + 1}.`, marginX, y, { width: 20, lineBreak: false });

        doc.fillColor('#111827').font('Helvetica-Bold').fontSize(9.5);
        doc.text(medName, marginX + 22, y, { width: 175, ellipsis: true, lineBreak: false });

        doc.fillColor('#374151').font('Helvetica').fontSize(9);
        doc.text(posologyLine, marginX + 202, y, { width: 165, ellipsis: true, lineBreak: false });
        doc.text(duration, marginX + 372, y, { width: 75, ellipsis: true, lineBreak: false });

        doc.fillColor('#111827').font('Helvetica-Bold').fontSize(9.5);
        doc.text(quantity, marginX + 450, y, { width: 45, align: 'right', lineBreak: false });

        if (instructions) {
          doc
            .fillColor('#6B7280')
            .font('Helvetica-Oblique')
            .fontSize(8.5)
            .text(instructions, marginX + 22, y + 14, { width: contentWidth - 22, lineBreak: false });
        }

        drawDivider(doc, marginX, y + rowHeight - 4, contentWidth, '#F3F4F6', 0.5);
        y += rowHeight;
      });

      // 4. Notes & Recommandations (sans encadré)
      if (ordonnance.notes && String(ordonnance.notes).trim()) {
        y += 14;
        if (y + 48 > doc.page.height - 100) {
          doc.addPage();
          y = 45;
        }
        doc
          .fillColor('#111827')
          .font('Helvetica-Bold')
          .fontSize(9)
          .text('Notes & Recommandations :', marginX, y, { lineBreak: false });
        y += 14;
        doc
          .fillColor('#374151')
          .font('Helvetica')
          .fontSize(9)
          .text(String(ordonnance.notes).trim(), marginX, y, { width: contentWidth });
        y = doc.y + 8;
      }

      // 5. Signature & Traçabilité Pharmacie
      y += 22;
      if (y + 65 > doc.page.height - 65) {
        doc.addPage();
        y = 45;
      }

      drawDivider(doc, marginX, y, contentWidth, '#E5E7EB', 0.75);
      y += 14;

      doc
        .fillColor('#111827')
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .text(`Signature : ${doctorName}`, marginX, y, { lineBreak: false });

      doc
        .fillColor('#6B7280')
        .font('Helvetica')
        .fontSize(8.5)
        .text(`Émise le ${formatDateTime(ordonnance.issuedAt || ordonnance.createdAt)}`, marginX, y + 15, {
          lineBreak: false
        });

      let traceOffset = 28;
      if (ordonnance.validatedAt) {
        doc.text(`Validée en pharmacie le ${formatDateTime(ordonnance.validatedAt)}`, marginX, y + traceOffset, {
          lineBreak: false
        });
        traceOffset += 13;
      }
      if (ordonnance.deliveredAt) {
        doc.text(`Délivrée en pharmacie le ${formatDateTime(ordonnance.deliveredAt)}`, marginX, y + traceOffset, {
          lineBreak: false
        });
      }

      // 6. Pied de page discret (strictement au-dessus de la marge basse -> 0 page blanche)
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i += 1) {
        doc.switchToPage(i);
        const footerY = doc.page.height - 35;
        drawDivider(doc, marginX, footerY - 8, contentWidth, '#E5E7EB', 0.5);

        doc
          .fillColor('#9CA3AF')
          .font('Helvetica')
          .fontSize(8)
          .text(`MediTrack — Ordonnance médicale · Réf. ${reference}`, marginX, footerY, {
            width: contentWidth - 70,
            lineBreak: false
          });

        doc.text(`Page ${i + 1} / ${range.count}`, pageWidth - marginX - 70, footerY, {
          width: 70,
          align: 'right',
          lineBreak: false
        });
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = {
  generateOrdonnancePdfBuffer,
  buildOrdonnancePdfFilename
};
