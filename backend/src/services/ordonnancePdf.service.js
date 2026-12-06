const PDFDocument = require('pdfkit');

const STATUS_LABELS = Object.freeze({
  emise: 'ÉMISE',
  validee: 'VALIDÉE',
  delivree: 'DÉLIVRÉE'
});

const STATUS_COLORS = Object.freeze({
  emise: { bg: '#DBEAFE', text: '#1E40AF' },
  validee: { bg: '#FEF3C7', text: '#92400E' },
  delivree: { bg: '#D1FAE5', text: '#065F46' }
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

function generateOrdonnancePdfBuffer(ordonnance) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 48,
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
      const contentWidth = pageWidth - 96;
      const reference = ordonnance.reference || String(ordonnance._id || 'ORD-MEDITRACK');
      const status = ordonnance.status || 'emise';
      const statusLabel = STATUS_LABELS[status] || String(status).toUpperCase();
      const statusStyle = STATUS_COLORS[status] || STATUS_COLORS.emise;

      // 1. En-tête clinique MediTrack
      doc.rect(0, 0, pageWidth, 96).fill('#1D4ED8');

      doc
        .fillColor('#FFFFFF')
        .font('Helvetica-Bold')
        .fontSize(18)
        .text('MEDITRACK', 48, 22);

      doc
        .font('Helvetica')
        .fontSize(10)
        .fillColor('#DBEAFE')
        .text('Plateforme de Gestion Médicale — Ordonnance Numérique', 48, 44);

      doc
        .font('Helvetica-Bold')
        .fontSize(12)
        .fillColor('#FFFFFF')
        .text(`Réf. : ${reference}`, 48, 66);

      doc
        .font('Helvetica')
        .fontSize(9.5)
        .fillColor('#E0E7FF')
        .text(`Émise le ${formatDateTime(ordonnance.issuedAt || ordonnance.createdAt)}`, 320, 26, {
          width: pageWidth - 368,
          align: 'right'
        });

      // Badge statut dans l'en-tête
      doc.roundedRect(pageWidth - 148, 52, 100, 22, 11).fill(statusStyle.bg);
      doc
        .fillColor(statusStyle.text)
        .font('Helvetica-Bold')
        .fontSize(9)
        .text(statusLabel, pageWidth - 148, 58, {
          width: 100,
          align: 'center'
        });

      // 2. Cartes Médecin & Patient (2 colonnes)
      const cardsY = 114;
      const colWidth = (contentWidth - 14) / 2;

      // Carte Médecin
      doc.roundedRect(48, cardsY, colWidth, 90, 6).fillAndStroke('#F8FAFC', '#CBD5E1');
      doc
        .fillColor('#64748B')
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text('MÉDECIN PRESCRIPTEUR', 60, cardsY + 12);

      doc
        .fillColor('#0F172A')
        .font('Helvetica-Bold')
        .fontSize(11.5)
        .text(formatPersonName(ordonnance.doctorId, 'Dr'), 60, cardsY + 28, {
          width: colWidth - 24
        });

      const doctorSpecialty =
        ordonnance.doctorId && typeof ordonnance.doctorId === 'object'
          ? ordonnance.doctorId.specialty || 'Médecine générale'
          : '';
      const doctorEmail =
        ordonnance.doctorId && typeof ordonnance.doctorId === 'object'
          ? ordonnance.doctorId.email || ''
          : '';

      doc
        .fillColor('#475569')
        .font('Helvetica')
        .fontSize(9.5)
        .text(doctorSpecialty, 60, cardsY + 46, { width: colWidth - 24 });

      if (doctorEmail) {
        doc.fontSize(8.5).text(doctorEmail, 60, cardsY + 62, { width: colWidth - 24 });
      }

      // Carte Patient
      const rightColX = 48 + colWidth + 14;
      doc.roundedRect(rightColX, cardsY, colWidth, 90, 6).fillAndStroke('#F8FAFC', '#CBD5E1');
      doc
        .fillColor('#64748B')
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text('PATIENT', rightColX + 12, cardsY + 12);

      doc
        .fillColor('#0F172A')
        .font('Helvetica-Bold')
        .fontSize(11.5)
        .text(formatPersonName(ordonnance.patientId), rightColX + 12, cardsY + 28, {
          width: colWidth - 24
        });

      const patientCin =
        ordonnance.patientId && typeof ordonnance.patientId === 'object' && ordonnance.patientId.cin
          ? `CIN : ${ordonnance.patientId.cin}`
          : '';
      const patientDob =
        ordonnance.patientId &&
        typeof ordonnance.patientId === 'object' &&
        ordonnance.patientId.dateOfBirth
          ? `Né(e) le : ${formatDateOnly(ordonnance.patientId.dateOfBirth)}`
          : '';
      const patientPhone =
        ordonnance.patientId &&
        typeof ordonnance.patientId === 'object' &&
        ordonnance.patientId.phone
          ? `Tél. : ${ordonnance.patientId.phone}`
          : '';

      doc.fillColor('#475569').font('Helvetica').fontSize(9);
      let patientInfoY = cardsY + 46;
      if (patientCin) {
        doc.text(patientCin, rightColX + 12, patientInfoY, { width: colWidth - 24 });
        patientInfoY += 14;
      }
      if (patientDob) {
        doc.text(patientDob, rightColX + 12, patientInfoY, { width: colWidth - 24 });
        patientInfoY += 14;
      } else if (patientPhone) {
        doc.text(patientPhone, rightColX + 12, patientInfoY, { width: colWidth - 24 });
      }

      // 3. Consultation associée (si populée)
      let currentY = cardsY + 106;
      if (ordonnance.consultationId && typeof ordonnance.consultationId === 'object') {
        const diagnosis = ordonnance.consultationId.diagnosis || 'Consultation médicale';
        const consultDate = ordonnance.consultationId.consultationDate
          ? formatDateTime(ordonnance.consultationId.consultationDate)
          : '';

        doc.roundedRect(48, currentY, contentWidth, 34, 5).fill('#EFF6FF');
        doc
          .fillColor('#1E3A8A')
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .text(`Consultation : ${diagnosis}`, 60, currentY + 11, {
            width: contentWidth - 160
          });
        if (consultDate) {
          doc
            .fillColor('#3B82F6')
            .font('Helvetica')
            .fontSize(8.5)
            .text(consultDate, pageWidth - 190, currentY + 12, {
              width: 130,
              align: 'right'
            });
        }
        currentY += 48;
      }

      // 4. Section Prescription — Tableau des médicaments
      const items = Array.isArray(ordonnance.items) ? ordonnance.items : [];
      doc
        .fillColor('#0F172A')
        .font('Helvetica-Bold')
        .fontSize(12)
        .text(`PRESCRIPTION (${items.length} médicament${items.length > 1 ? 's' : ''})`, 48, currentY);
      currentY += 22;

      const drawTableHeader = (y) => {
        doc.rect(48, y, contentWidth, 24).fill('#1E293B');
        doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(9);
        doc.text('#', 54, y + 7, { width: 22 });
        doc.text('Médicament', 78, y + 7, { width: 175 });
        doc.text('Posologie & Fréquence', 258, y + 7, { width: 150 });
        doc.text('Durée', 412, y + 7, { width: 80 });
        doc.text('Qté', 496, y + 7, { width: 44, align: 'right' });
        return y + 24;
      };

      currentY = drawTableHeader(currentY);

      items.forEach((item, index) => {
        const medName = item.medicationName || 'Médicament';
        const posologyLine = item.frequency
          ? `${item.dosage || '—'} · ${item.frequency}`
          : item.dosage || '—';
        const duration = item.duration || '—';
        const quantity = item.quantity !== undefined && item.quantity !== null ? String(item.quantity) : '1';
        const instructions = item.instructions ? `Instructions : ${item.instructions}` : '';

        const rowHeight = instructions ? 44 : 30;
        if (currentY + rowHeight > doc.page.height - 110) {
          doc.addPage();
          currentY = drawTableHeader(48);
        }

        const bgColor = index % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
        doc.rect(48, currentY, contentWidth, rowHeight).fill(bgColor);
        doc
          .moveTo(48, currentY + rowHeight)
          .lineTo(48 + contentWidth, currentY + rowHeight)
          .strokeColor('#E2E8F0')
          .lineWidth(0.6)
          .stroke();

        doc.fillColor('#64748B').font('Helvetica-Bold').fontSize(9);
        doc.text(String(index + 1), 54, currentY + 8, { width: 22 });

        doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(9.5);
        doc.text(medName, 78, currentY + 8, { width: 175 });

        doc.fillColor('#334155').font('Helvetica').fontSize(9);
        doc.text(posologyLine, 258, currentY + 8, { width: 150 });
        doc.text(duration, 412, currentY + 8, { width: 80 });

        doc.fillColor('#1D4ED8').font('Helvetica-Bold').fontSize(9.5);
        doc.text(quantity, 496, currentY + 8, { width: 44, align: 'right' });

        if (instructions) {
          doc.fillColor('#475569').font('Helvetica-Oblique').fontSize(8.5);
          doc.text(instructions, 78, currentY + 25, { width: contentWidth - 40 });
        }

        currentY += rowHeight;
      });

      // 5. Notes & Recommandations
      if (ordonnance.notes && String(ordonnance.notes).trim()) {
        currentY += 16;
        if (currentY + 64 > doc.page.height - 100) {
          doc.addPage();
          currentY = 48;
        }
        doc.roundedRect(48, currentY, contentWidth, 54, 6).fillAndStroke('#F0F9FF', '#BAE6FD');
        doc
          .fillColor('#0369A1')
          .font('Helvetica-Bold')
          .fontSize(9)
          .text('NOTES & RECOMMANDATIONS', 60, currentY + 10);
        doc
          .fillColor('#1E293B')
          .font('Helvetica')
          .fontSize(9)
          .text(String(ordonnance.notes).trim(), 60, currentY + 24, {
            width: contentWidth - 24
          });
        currentY += 66;
      }

      // 6. Signature & Traçabilité Pharmacie
      currentY += 18;
      if (currentY + 75 > doc.page.height - 70) {
        doc.addPage();
        currentY = 48;
      }

      doc
        .moveTo(48, currentY)
        .lineTo(48 + contentWidth, currentY)
        .strokeColor('#CBD5E1')
        .lineWidth(0.8)
        .stroke();

      currentY += 12;
      doc
        .fillColor('#334155')
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .text(`Signé numériquement par ${formatPersonName(ordonnance.doctorId, 'Dr')}`, 48, currentY);

      doc
        .fillColor('#64748B')
        .font('Helvetica')
        .fontSize(8.5)
        .text(`Date d'émission : ${formatDateTime(ordonnance.issuedAt || ordonnance.createdAt)}`, 48, currentY + 15);

      if (ordonnance.validatedAt) {
        doc.text(
          `Validée en pharmacie le ${formatDateTime(ordonnance.validatedAt)}`,
          48,
          currentY + 28
        );
      }
      if (ordonnance.deliveredAt) {
        doc.text(
          `Délivrée en pharmacie le ${formatDateTime(ordonnance.deliveredAt)}`,
          48,
          currentY + 41
        );
      }

      // 7. Pied de page sur chaque page
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i += 1) {
        doc.switchToPage(i);
        const footerY = doc.page.height - 40;
        doc
          .moveTo(48, footerY - 8)
          .lineTo(pageWidth - 48, footerY - 8)
          .strokeColor('#E2E8F0')
          .lineWidth(0.5)
          .stroke();

        doc
          .fillColor('#94A3B8')
          .font('Helvetica')
          .fontSize(8)
          .text(
            `MediTrack — Ordonnance numérique sécurisée · Réf. ${reference}`,
            48,
            footerY,
            { width: contentWidth - 80 }
          );

        doc.text(`Page ${i + 1} / ${range.count}`, pageWidth - 128, footerY, {
          width: 80,
          align: 'right'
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
