import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PRIVATE_DIR = __dirname;
export const CV_DATA_PATH = path.resolve(PRIVATE_DIR, 'cv-data.json');
export const CV_PDF_PATH = path.resolve(PRIVATE_DIR, 'Sesha_Manuguri_CV.pdf');

function cleanStr(val, maxLen) {
  if (typeof val !== 'string') return '';
  return val.replace(/\r\n/g, '\n').trim().slice(0, maxLen);
}

// Convert characters outside PDFKit's standard WinAnsi font encoding safely
function pdfSafeText(str) {
  return String(str ?? '')
    .replace(/→/g, 'to')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L');
}

export function sanitizeCvData(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid CV payload.');
  }

  const fullName = cleanStr(raw.fullName, 120);
  if (!fullName) {
    throw new Error('Full name is required.');
  }

  const subtitle = cleanStr(raw.subtitle, 300);
  const summary = cleanStr(raw.summary, 1500);
  const footerNote = cleanStr(raw.footerNote, 300);

  const highlights = Array.isArray(raw.highlights)
    ? raw.highlights
        .slice(0, 6)
        .map((h) => ({
          value: cleanStr(h?.value, 60),
          label: cleanStr(h?.label, 120)
        }))
        .filter((h) => h.value || h.label)
    : [];

  const experience = Array.isArray(raw.experience)
    ? raw.experience
        .slice(0, 20)
        .map((r) => ({
          date: cleanStr(r?.date, 80),
          org: cleanStr(r?.org, 120),
          loc: cleanStr(r?.loc, 100),
          title: cleanStr(r?.title, 160),
          points: Array.isArray(r?.points)
            ? r.points
                .slice(0, 12)
                .map((p) => cleanStr(p, 500))
                .filter(Boolean)
            : []
        }))
        .filter((r) => r.title || r.org)
    : [];

  const competencies = Array.isArray(raw.competencies)
    ? raw.competencies
        .slice(0, 6)
        .map((c) => ({
          head: cleanStr(c?.head, 80),
          items: Array.isArray(c?.items)
            ? c.items
                .slice(0, 15)
                .map((i) => cleanStr(i, 120))
                .filter(Boolean)
            : []
        }))
        .filter((c) => c.head || c.items.length)
    : [];

  const education = Array.isArray(raw.education)
    ? raw.education
        .slice(0, 15)
        .map((e) => ({
          year: cleanStr(e?.year, 40),
          title: cleanStr(e?.title, 180),
          sub: cleanStr(e?.sub, 200)
        }))
        .filter((e) => e.title)
    : [];

  const recognition = Array.isArray(raw.recognition)
    ? raw.recognition
        .slice(0, 20)
        .map((r) => ({
          year: cleanStr(r?.year, 40),
          title: cleanStr(r?.title, 180),
          sub: cleanStr(r?.sub, 500)
        }))
        .filter((r) => r.title)
    : [];

  return {
    fullName,
    subtitle,
    summary,
    footerNote,
    highlights,
    experience,
    competencies,
    education,
    recognition
  };
}

export function loadCvData() {
  const raw = JSON.parse(fs.readFileSync(CV_DATA_PATH, 'utf8'));
  return sanitizeCvData(raw);
}

export function renderCvPdf(data, outPath = CV_PDF_PATH) {
  return new Promise((resolve, reject) => {
    const tmpPath = `${outPath}.tmp`;
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 48, bottom: 48, left: 52, right: 52 },
      info: {
        Title: `${pdfSafeText(data.fullName)} — Curriculum Vitae`,
        Author: pdfSafeText(data.fullName),
        Subject: 'Curriculum Vitae'
      }
    });

    const stream = fs.createWriteStream(tmpPath);
    doc.pipe(stream);

    const PAGE_W = doc.page.width;
    const LEFT = 52;
    const RIGHT = PAGE_W - 52;
    const CONTENT_W = RIGHT - LEFT;
    const RAIL_W = 112;
    const GAP = 16;
    const BODY_X = LEFT + RAIL_W + GAP;
    const BODY_W = CONTENT_W - RAIL_W - GAP;

    const INK = '#1a1a1a';
    const MUTED = '#555555';
    const SUBTLE = '#7a7a7a';
    const RULE = '#d8d8d8';

    function drawRule(y, color = RULE) {
      doc
        .save()
        .strokeColor(color)
        .lineWidth(0.6)
        .moveTo(LEFT, y)
        .lineTo(RIGHT, y)
        .stroke()
        .restore();
    }

    function ensureSpace(neededHeight) {
      if (doc.y + neededHeight > doc.page.height - 52) {
        doc.addPage();
      }
    }

    function sectionHeader(title) {
      ensureSpace(46);
      const y = doc.y + 8;
      drawRule(y);
      doc.y = y + 12;
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .fillColor(SUBTLE)
        .text(title.toUpperCase(), LEFT, doc.y, { characterSpacing: 0.8 });
      doc.moveDown(0.75);
    }

    // Header
    doc
      .font('Times-Roman')
      .fontSize(22)
      .fillColor(INK)
      .text(pdfSafeText(data.fullName), LEFT, doc.y, { width: CONTENT_W, align: 'center' });

    if (data.subtitle) {
      doc.moveDown(0.25);
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor(MUTED)
        .text(pdfSafeText(data.subtitle), LEFT, doc.y, {
          width: CONTENT_W,
          align: 'center',
          lineGap: 3
        });
    }

    doc.moveDown(0.8);
    drawRule(doc.y, '#222222');
    doc.moveDown(0.85);

    // Summary
    if (data.summary) {
      doc
        .font('Times-Roman')
        .fontSize(10.2)
        .fillColor(INK)
        .text(pdfSafeText(data.summary), LEFT, doc.y, {
          width: CONTENT_W,
          align: 'justify',
          lineGap: 3.5
        });
      doc.moveDown(0.9);
    }

    // Highlights
    if (data.highlights.length) {
      ensureSpace(52);
      const hlY = doc.y;
      drawRule(hlY);
      const cols = Math.min(data.highlights.length, 3);
      const colW = CONTENT_W / cols;
      data.highlights.slice(0, 3).forEach((item, i) => {
        const x = LEFT + i * colW;
        doc
          .font('Times-Bold')
          .fontSize(11)
          .fillColor(INK)
          .text(pdfSafeText(item.value), x, hlY + 9, { width: colW - 8 });
        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor(MUTED)
          .text(pdfSafeText(item.label), x, hlY + 24, { width: colW - 8 });
      });
      drawRule(hlY + 42);
      doc.y = hlY + 50;
    }

    // Experience
    if (data.experience.length) {
      sectionHeader('Experience');
      data.experience.forEach((role, idx) => {
        ensureSpace(95);
        const startY = doc.y;

        doc
          .font('Helvetica')
          .fontSize(8.2)
          .fillColor(MUTED)
          .text(pdfSafeText(role.date), LEFT, startY + 1, { width: RAIL_W, lineGap: 2 });
        if (role.org) {
          doc
            .font('Times-Italic')
            .fontSize(9.5)
            .fillColor(INK)
            .text(pdfSafeText(role.org), LEFT, doc.y + 2, { width: RAIL_W });
        }
        if (role.loc) {
          doc
            .font('Helvetica')
            .fontSize(8)
            .fillColor(SUBTLE)
            .text(pdfSafeText(role.loc), LEFT, doc.y + 1, { width: RAIL_W });
        }
        const railBottom = doc.y;

        doc
          .font('Times-Bold')
          .fontSize(10.5)
          .fillColor(INK)
          .text(pdfSafeText(role.title), BODY_X, startY, { width: BODY_W });
        let curY = doc.y + 4;

        role.points.forEach((pt) => {
          ensureSpace(26);
          if (doc.y < curY) curY = doc.y;
          doc
            .font('Helvetica')
            .fontSize(8.8)
            .fillColor(MUTED)
            .text('–', BODY_X, curY);
          doc
            .font('Helvetica')
            .fontSize(8.8)
            .fillColor(MUTED)
            .text(pdfSafeText(pt), BODY_X + 10, curY, {
              width: BODY_W - 10,
              align: 'justify',
              lineGap: 2.2
            });
          curY = doc.y + 4;
        });

        doc.y = Math.max(railBottom, curY) + (idx < data.experience.length - 1 ? 8 : 2);
      });
    }

    // Core Competencies
    if (data.competencies.length) {
      sectionHeader('Core Competencies');
      ensureSpace(88);
      const compY = doc.y;
      const cols = Math.min(data.competencies.length, 3);
      const colW = CONTENT_W / cols;
      let maxSkillY = compY;
      data.competencies.slice(0, 3).forEach((col, i) => {
        const x = LEFT + i * colW;
        doc
          .font('Times-Bold')
          .fontSize(9.5)
          .fillColor(INK)
          .text(pdfSafeText(col.head), x, compY, { width: colW - 10 });
        let iy = doc.y + 4;
        col.items.forEach((item) => {
          doc
            .font('Helvetica')
            .fontSize(8.4)
            .fillColor(MUTED)
            .text(pdfSafeText(item), x, iy, { width: colW - 10 });
          iy = doc.y + 2.5;
        });
        if (iy > maxSkillY) maxSkillY = iy;
      });
      doc.y = maxSkillY + 6;
    }

    // Education & Certifications
    if (data.education.length) {
      sectionHeader('Education & Certifications');
      data.education.forEach((item) => {
        ensureSpace(34);
        const y = doc.y;
        doc
          .font('Helvetica')
          .fontSize(8.4)
          .fillColor(MUTED)
          .text(pdfSafeText(item.year), LEFT, y, { width: RAIL_W });
        doc
          .font('Helvetica-Bold')
          .fontSize(9.2)
          .fillColor(INK)
          .text(pdfSafeText(item.title), BODY_X, y, { width: BODY_W });
        if (item.sub) {
          doc
            .font('Helvetica')
            .fontSize(8.5)
            .fillColor(MUTED)
            .text(pdfSafeText(item.sub), BODY_X, doc.y + 1.5, { width: BODY_W });
        }
        doc.y += 7;
      });
    }

    // Patents & Recognition
    if (data.recognition.length) {
      sectionHeader('Patents & Recognition');
      data.recognition.forEach((item) => {
        ensureSpace(44);
        const y = doc.y;
        doc
          .font('Helvetica')
          .fontSize(8.4)
          .fillColor(MUTED)
          .text(pdfSafeText(item.year), LEFT, y, { width: RAIL_W });
        doc
          .font('Helvetica-Bold')
          .fontSize(9.2)
          .fillColor(INK)
          .text(pdfSafeText(item.title), BODY_X, y, { width: BODY_W });
        if (item.sub) {
          doc
            .font('Helvetica')
            .fontSize(8.5)
            .fillColor(MUTED)
            .text(pdfSafeText(item.sub), BODY_X, doc.y + 1.5, {
              width: BODY_W,
              align: 'justify',
              lineGap: 2
            });
        }
        doc.y += 8;
      });
    }

    // Footer note
    if (data.footerNote) {
      ensureSpace(28);
      doc.y += 6;
      drawRule(doc.y);
      doc.y += 8;
      doc
        .font('Helvetica')
        .fontSize(7.8)
        .fillColor(SUBTLE)
        .text(pdfSafeText(data.footerNote), LEFT, doc.y, {
          width: CONTENT_W,
          align: 'center'
        });
    }

    doc.end();

    stream.on('finish', () => {
      try {
        fs.renameSync(tmpPath, outPath);
        resolve(outPath);
      } catch (err) {
        reject(err);
      }
    });
    stream.on('error', (err) => {
      fs.rmSync(tmpPath, { force: true });
      reject(err);
    });
  });
}

export async function saveCvDataAndRegeneratePdf(raw) {
  const sanitized = sanitizeCvData(raw);
  const tmpJson = `${CV_DATA_PATH}.tmp`;
  fs.writeFileSync(tmpJson, JSON.stringify(sanitized, null, 2), 'utf8');
  fs.renameSync(tmpJson, CV_DATA_PATH);
  await renderCvPdf(sanitized, CV_PDF_PATH);
  return sanitized;
}
