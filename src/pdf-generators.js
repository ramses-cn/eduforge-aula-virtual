// EduForge V6 — Official PDF Generators (CIP Certificates + QR, Order Invoices, B2B Proposals & Compliance Reports)
import { showToast } from './state.js';

function getJsPDF() {
  const ctor = window.jspdf && window.jspdf.jsPDF;
  if (!ctor) {
    showToast('Librería jsPDF no disponible. Verifica tu conexión a internet.', 'error');
    return null;
  }
  return ctor;
}

export function generateCertificatePDF(cert) {
  const jsPDF = getJsPDF();
  if (!jsPDF || !cert) return;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  doc.setFillColor(250, 252, 251);
  doc.rect(0, 0, 297, 210, 'F');

  doc.setDrawColor(6, 95, 70);
  doc.setLineWidth(2.2);
  doc.rect(10, 10, 277, 190);
  doc.setDrawColor(101, 163, 13);
  doc.setLineWidth(0.6);
  doc.rect(13, 13, 271, 184);

  doc.setFillColor(6, 78, 59);
  doc.rect(13, 13, 271, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('EDUFORGE ENTERPRISE ACADEMY', 148.5, 25, { align: 'center' });
  doc.setFontSize(9.5);
  doc.setTextColor(167, 243, 208);
  doc.text((cert.acreditacion || 'CERTIFICACIÓN DE ESPECIALIZACIÓN PROFESIONAL').toUpperCase(), 148.5, 34, { align: 'center' });

  doc.setTextColor(6, 78, 59);
  doc.setFontSize(24);
  doc.text('CERTIFICADO DE APROBACIÓN', 148.5, 56, { align: 'center' });

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text('Otorgado a:', 148.5, 67, { align: 'center' });

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  const studentName = String(cert.estudiante || '-').trim();
  doc.setFontSize(studentName.length > 34 ? 19 : 24);
  const splitName = doc.splitTextToSize(studentName, 225);
  doc.text(splitName, 148.5, 79, { align: 'center' });

  const afterNameY = 79 + (splitName.length - 1) * 7.5;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(`Documento de Identidad (DNI): ${cert.dni || '-'}`, 148.5, afterNameY + 9, { align: 'center' });

  doc.setFontSize(11);
  doc.text('Por haber culminado y aprobado satisfactoriamente el programa de especialización en:', 148.5, afterNameY + 19, { align: 'center' });

  doc.setTextColor(5, 150, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  const splitCourse = doc.splitTextToSize(cert.curso || '', 225);
  const courseStartY = afterNameY + 29;
  doc.text(splitCourse, 148.5, courseStartY, { align: 'center' });

  const afterCourseY = courseStartY + splitCourse.length * 6.5 + 3;
  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const validitySuffix = cert.fechaVencimiento ? ` Válido hasta el ${cert.fechaVencimiento}.` : '';
  const summaryLines = doc.splitTextToSize(
    `Con una duración curricular de ${cert.horas || 150} horas académicas, obteniendo un promedio final aprobatorio de ${cert.nota}/20. Emitido el ${cert.fecha}.${validitySuffix}`,
    225
  );
  doc.text(summaryLines, 148.5, afterCourseY, { align: 'center' });

  const hasDecano = Boolean(cert.decano);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.4);

  if (hasDecano) {
    doc.line(22, 164, 78, 164);
    doc.line(92, 164, 148, 164);
    doc.line(162, 164, 218, 164);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(cert.gerente || 'Gerencia General', 50, 170, { align: 'center' });
    doc.text(cert.directora || 'Dirección Académica', 120, 170, { align: 'center' });
    doc.text(cert.decano, 190, 170, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text('Gerente General', 50, 175, { align: 'center' });
    doc.text('Directora Académica', 120, 175, { align: 'center' });
    doc.text('Decano CIP - Convenio Institucional', 190, 175, { align: 'center' });
  } else {
    doc.line(38, 164, 108, 164);
    doc.line(130, 164, 200, 164);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(cert.gerente || 'Gerencia General', 73, 170, { align: 'center' });
    doc.text(cert.directora || 'Dirección Académica', 165, 170, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.text('Gerente General', 73, 175, { align: 'center' });
    doc.text('Dirección Académica / Corporativa', 165, 175, { align: 'center' });
  }

  doc.setFont('courier', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(String(cert.hash || '').slice(0, 74), 19, 191, { align: 'left' });
  doc.setTextColor(6, 95, 70);
  doc.text(`CÓDIGO DE VERIFICACIÓN: ${cert.code}`, 276, 191, { align: 'right' });

  // Standard scannable QR verification matrix (right margin clear of signatures)
  const verifyUrl = `${window.location.origin}${window.location.pathname}?verify=${encodeURIComponent(cert.code || 'EDUFORGE')}`;
  drawQRMatrix(doc, 248, 150, 24, verifyUrl);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(6, 95, 70);
  doc.text('VERIFICACIÓN QR', 260, 178, { align: 'center' });

  doc.save(`Certificado_${cert.code}.pdf`);
}

function drawQRMatrix(doc, x, y, size, payloadStr) {
  doc.setFillColor(255, 255, 255);
  doc.rect(x - 1.2, y - 1.2, size + 2.4, size + 2.4, 'F');
  doc.setFillColor(6, 78, 59);

  if (typeof window.qrcode === 'function') {
    try {
      const qr = window.qrcode(0, 'M');
      qr.addData(String(payloadStr || 'EDUFORGE'));
      qr.make();
      const count = qr.getModuleCount();
      const cell = size / count;
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (qr.isDark(r, c)) {
            doc.rect(x + c * cell, y + r * cell, cell * 1.02, cell * 1.02, 'F');
          }
        }
      }
      return;
    } catch (_) {}
  }

  // Fallback matrix if CDN script is unreachable offline
  const n = 15;
  const cell = size / n;
  let hash = 2166136261;
  const seedStr = String(payloadStr || 'EDUFORGE');
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const drawFinder = (fx, fy) => {
    doc.rect(x + fx * cell, y + fy * cell, 5 * cell, 5 * cell, 'F');
    doc.setFillColor(255, 255, 255);
    doc.rect(x + (fx + 1) * cell, y + (fy + 1) * cell, 3 * cell, 3 * cell, 'F');
    doc.setFillColor(6, 78, 59);
    doc.rect(x + (fx + 2) * cell, y + (fy + 2) * cell, cell, cell, 'F');
  };
  drawFinder(0, 0);
  drawFinder(n - 5, 0);
  drawFinder(0, n - 5);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const inFinder = (r < 6 && c < 6) || (r < 6 && c >= n - 6) || (r >= n - 6 && c < 6);
      if (inFinder) continue;
      hash ^= (r * 31 + c * 17);
      hash = Math.imul(hash, 16777619);
      if ((hash >>> 0) % 2 === 0) {
        doc.rect(x + c * cell, y + r * cell, cell * 0.92, cell * 0.92, 'F');
      }
    }
  }
}

export function generateOrderInvoicePDF(order) {
  const jsPDF = getJsPDF();
  if (!jsPDF || !order) return;
  const doc = new jsPDF();

  doc.setFillColor(6, 78, 59);
  doc.rect(0, 0, 210, 40, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('EDUFORGE — COMPROBANTE ELECTRÓNICO', 15, 20);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Pedido ${order.id}  |  Estado: ${order.estado}`, 15, 30);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('DATOS DEL CLIENTE', 15, 55);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Cliente: ${order.cliente}`, 15, 63);
  doc.text(`Correo: ${order.email}   |   DNI: ${order.dni || '-'}`, 15, 70);
  doc.text(`Fecha: ${order.fecha}   |   Método de pago: ${order.metodo}`, 15, 77);
  doc.text(`Cupón aplicado: ${order.cupon || '-'}`, 15, 84);

  doc.setFillColor(238, 243, 241);
  doc.rect(15, 95, 180, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.text('Programas Matriculados', 18, 101);

  doc.setFont('helvetica', 'normal');
  let y = 112;
  (order.cursos || []).forEach((c, idx) => {
    const lines = doc.splitTextToSize(`${idx + 1}. ${c}`, 170);
    if (y + lines.length * 6 > 265) {
      doc.addPage();
      y = 20;
    }
    doc.text(lines, 18, y);
    y += lines.length * 6 + 3;
  });

  if (y > 250) {
    doc.addPage();
    y = 20;
  }
  doc.line(15, y + 4, 195, y + 4);
  y += 14;
  doc.text(`Subtotal Neto:`, 125, y);
  doc.text(`${order.moneda} ${Number(order.subtotal || 0).toFixed(2)}`, 192, y, { align: 'right' });
  y += 7;
  doc.text(`IGV:`, 125, y);
  doc.text(`${order.moneda} ${Number(order.igv || 0).toFixed(2)}`, 192, y, { align: 'right' });
  y += 9;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(5, 150, 105);
  doc.text(`TOTAL PAGADO:`, 125, y);
  doc.text(`${order.moneda} ${Number(order.total || 0).toFixed(2)}`, 192, y, { align: 'right' });

  doc.save(`Comprobante_${String(order.id).replace('#', '')}.pdf`);
}

export function generateQuotePDF(q, settings) {
  const jsPDF = getJsPDF();
  if (!jsPDF || !q) return;
  const doc = new jsPDF();
  const curr = settings?.currency || 'PEN';
  const factor = curr === 'USD' ? 0.27 : (curr === 'EUR' ? 0.25 : 1);
  const enableTax = settings?.enableTax !== false;
  const taxRate = Number(settings?.taxRate ?? 18);

  doc.setFillColor(6, 78, 59);
  doc.rect(0, 0, 210, 42, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.text('PROPUESTA COMERCIAL CORPORATIVA B2B', 15, 20);
  doc.setFontSize(10);
  doc.text(`Cotización N° ${q.id}  |  Fecha: ${q.fecha || '-'}  |  Estado: ${(q.estado || 'pendiente').toUpperCase()}`, 15, 31);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.text(`Organización: ${q.empresa}`, 15, 56);
  doc.setFont('helvetica', 'normal');
  doc.text(`Contacto Corporativo: ${q.contacto}`, 15, 64);
  doc.text(`Alcance: ${q.curso}`, 15, 72);
  doc.text(`Cupos / Licencias de Clientes solicitadas: +${q.licencias} accesos`, 15, 80);

  const unit = Number(q.precioUnitario || 0) * factor;
  const total = Number(q.total || 0) * factor;
  const sub = enableTax ? total / (1 + taxRate / 100) : total;
  const igv = total - sub;

  doc.setFillColor(238, 243, 241);
  doc.rect(15, 92, 180, 28, 'F');
  doc.setFont('helvetica', 'bold');
  doc.text(`Tarifa Unitaria Corporativa: ${curr} ${unit.toFixed(2)}`, 20, 101);
  doc.text(
    enableTax
      ? `Subtotal Sin IGV: ${curr} ${sub.toFixed(2)}   |   IGV (${taxRate}%): ${curr} ${igv.toFixed(2)}`
      : `Operación exonerada de impuestos`,
    20,
    109
  );
  doc.setTextColor(5, 150, 105);
  doc.text(`INVERSIÓN TOTAL CORPORATIVA: ${curr} ${total.toFixed(2)}`, 20, 117);

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9);
  doc.text('Al ser aprobada por el Administrador Master, los cupos se habilitan automáticamente en la cuenta de la empresa.', 15, 138);

  doc.save(`Cotizacion_B2B_${q.id}.pdf`);
}

export function generateCompanyAuditPDF(company, rows) {
  const jsPDF = getJsPDF();
  if (!jsPDF || !company) return;
  const doc = new jsPDF();

  doc.setFillColor(6, 78, 59);
  doc.rect(0, 0, 210, 38, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('REPORTE DE AUDITORÍA Y CUMPLIMIENTO (LEY 29783 / ISO)', 15, 19);
  doc.setFontSize(9.5);
  doc.text(`${company.nombre} (RUC: ${company.ruc}) — Cupos: ${rows.length}/${company.maxClients} clientes`, 15, 29);

  const drawAuditTableHeader = (startY) => {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(9);
    doc.text('TRABAJADOR / CLIENTE', 15, startY);
    doc.text('DNI', 80, startY);
    doc.text('ÁREA', 108, startY);
    doc.text('AVANCE', 148, startY);
    doc.text('CERTIFICADOS', 170, startY);
    doc.line(15, startY + 2, 195, startY + 2);
    doc.setFont('helvetica', 'normal');
    return startY + 9;
  };

  let y = drawAuditTableHeader(50);
  rows.forEach(r => {
    if (y > 275) {
      doc.addPage();
      y = drawAuditTableHeader(22);
    }
    doc.text(`${r.nombre} ${r.apellido}`.slice(0, 32), 15, y);
    doc.text(r.dni || '-', 80, y);
    doc.text((r.area || '-').slice(0, 20), 108, y);
    doc.text(`${r.avgPct}%`, 148, y);
    doc.text(`${r.certsCount} emitido(s)`, 170, y);
    y += 7;
  });

  doc.save(`Auditoria_Cumplimiento_${company.siglas}.pdf`);
}
