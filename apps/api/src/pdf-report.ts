const W = 595.28;
const H = 841.89;
const M = 48;
const CW = W - M * 2;
const LINE = 13;

type Rgb = [number, number, number];

const INK: Rgb = [0.12, 0.16, 0.24];
const MUTED: Rgb = [0.42, 0.47, 0.55];
const ACCENT: Rgb = [0.15, 0.39, 0.92];
const BORDER: Rgb = [0.85, 0.87, 0.91];
const SOFT: Rgb = [0.96, 0.97, 0.99];
const POSITIVE: Rgb = [0.06, 0.6, 0.4];
const WARNING: Rgb = [0.85, 0.52, 0.05];
const DANGER: Rgb = [0.82, 0.2, 0.28];

export type ReportBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'text'; text: string }
  | { kind: 'bullets'; items: string[] }
  | { kind: 'stats'; items: { label: string; value: string }[] }
  | { kind: 'bars'; items: { label: string; value: number; caption?: string }[] }
  | { kind: 'table'; columns: string[]; rows: string[][] };

export interface ReportInput {
  title: string;
  subtitle: string;
  meta: string[];
  blocks: ReportBlock[];
  footer: string;
}

const clean = (value: string) =>
  String(value ?? '')
    .replace(/[\u00b7\u2022]/g, '-')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[^\x20-\x7e]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');

const charWidth = (size: number, bold: boolean) => size * (bold ? 0.56 : 0.52);
const widthOf = (text: string, size: number, bold: boolean) => text.length * charWidth(size, bold);
const rgb = ([r, g, b]: Rgb) => `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)}`;

class Layout {
  pages: string[][] = [];
  ops: string[] = [];
  y = 0;

  constructor() {
    this.newPage();
  }
  newPage() {
    if (this.ops.length) this.pages.push(this.ops);
    this.ops = [];
    this.y = H - M;
  }
  room(height: number) {
    if (this.y - height < M + 24) this.newPage();
  }
  rect(x: number, y: number, w: number, h: number, color: Rgb) {
    this.ops.push(`${rgb(color)} rg ${x.toFixed(2)} ${(y - h).toFixed(3)} ${w.toFixed(2)} ${h.toFixed(3)} re f`);
  }
  line(x: number, y: number, w: number, color: Rgb) {
    this.ops.push(`${rgb(color)} RG 0.7 w ${x.toFixed(2)} ${y.toFixed(2)} m ${(x + w).toFixed(2)} ${y.toFixed(2)} l S`);
  }
  text(value: string, x: number, y: number, size: number, bold = false, color: Rgb = INK) {
    this.ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${rgb(color)} rg 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${clean(value)}) Tj ET`);
  }
  wrap(value: string, size: number, width: number, bold = false) {
    const limit = Math.max(8, Math.floor(width / charWidth(size, bold)));
    const lines: string[] = [];
    let current = '';
    for (const word of String(value).split(/\s+/).filter(Boolean)) {
      const next = current ? `${current} ${word}` : word;
      if (next.length > limit && current) {
        lines.push(current);
        current = word.length > limit ? word.slice(0, limit) : word;
      } else {
        current = next;
      }
    }
    if (current) lines.push(current);
    return lines.length ? lines : [''];
  }
  paragraph(value: string, size = 9.5, color: Rgb = INK) {
    for (const line of this.wrap(value, size, CW)) {
      this.room(LINE);
      this.text(line, M, this.y - size, size, false, color);
      this.y -= LINE;
    }
  }
  clip(value: string, width: number, size: number) {
    if (widthOf(value, size, false) <= width) return value;
    const max = Math.max(3, Math.floor(width / charWidth(size, false)) - 1);
    return `${value.slice(0, max)}...`;
  }
}

export function renderReportPdf(input: ReportInput): Buffer {
  const layout = new Layout();

  layout.rect(0, H, W, 96, ACCENT);
  layout.text(input.title, M, H - 46, 20, true, [1, 1, 1]);
  layout.text(input.subtitle, M, H - 64, 10, false, [0.9, 0.93, 1]);
  layout.text(input.meta.join('  |  '), M, H - 82, 8, false, [0.85, 0.89, 1]);
  layout.y = H - 120;

  for (const block of input.blocks) {
    if (block.kind === 'heading') {
      layout.room(44);
      layout.y -= 6;
      layout.text(block.text, M, layout.y - 13, 12, true, INK);
      layout.y -= 20;
      layout.line(M, layout.y + 4, CW, BORDER);
      layout.y -= 6;
    } else if (block.kind === 'text') {
      layout.room(LINE);
      layout.paragraph(block.text);
      layout.y -= 4;
    } else if (block.kind === 'bullets') {
      for (const item of block.items) {
        const lines = layout.wrap(item, 9.5, CW - 14);
        layout.room(lines.length * LINE);
        layout.text('-', M, layout.y - 9.5, 9.5, false, MUTED);
        for (const line of lines) {
          layout.text(line, M + 12, layout.y - 9.5, 9.5, false, INK);
          layout.y -= LINE;
        }
        layout.y -= 2;
      }
      layout.y -= 4;
    } else if (block.kind === 'stats') {
      const perRow = 4;
      for (let i = 0; i < block.items.length; i += perRow) {
        const row = block.items.slice(i, i + perRow);
        const width = (CW - (row.length - 1) * 8) / row.length;
        layout.room(56);
        row.forEach((item, index) => {
          const x = M + index * (width + 8);
          layout.rect(x, layout.y, width, 48, SOFT);
          layout.text(item.label, x + 8, layout.y - 16, 8, false, MUTED);
          layout.text(item.value, x + 8, layout.y - 38, 16, true, INK);
        });
        layout.y -= 58;
      }
    } else if (block.kind === 'bars') {
      const max = Math.max(1, ...block.items.map(item => item.value));
      const labelWidth = 150;
      const barWidth = CW - labelWidth - 70;
      for (const item of block.items) {
        layout.room(22);
        layout.text(item.label, M, layout.y - 10, 9, false, INK);
        layout.rect(M + labelWidth, layout.y - 4, barWidth, 9, SOFT);
        const filled = Math.max(2, Math.min(barWidth, (Math.max(0, item.value) / max) * barWidth));
        const color = item.value > 100 ? DANGER : item.value >= 90 ? WARNING : POSITIVE;
        layout.rect(M + labelWidth, layout.y - 4, filled, 9, color);
        if (item.caption) layout.text(item.caption, M + labelWidth + barWidth + 8, layout.y - 10, 8, false, MUTED);
        layout.y -= 22;
      }
      layout.y -= 4;
    } else if (block.kind === 'table') {
      const size = 8.5;
      const weights = block.columns.map((column, index) =>
        Math.min(42, Math.max(12, Math.max(column.length, ...block.rows.map(row => String(row[index] ?? '').length)))));
      const total = weights.reduce((sum, value) => sum + value, 0) || 1;
      const widths = weights.map(value => (value / total) * CW);
      const drawHeader = () => {
        layout.room(24);
        layout.rect(M, layout.y, CW, 20, SOFT);
        let x = M + 5;
        block.columns.forEach((column, index) => {
          layout.text(layout.clip(column, widths[index] - 6, size), x, layout.y - 14, size, true, MUTED);
          x += widths[index];
        });
        layout.y -= 20;
      };
      drawHeader();
      for (const row of block.rows) {
        if (layout.y - 18 < M + 24) {
          layout.newPage();
          drawHeader();
        }
        let x = M + 5;
        row.forEach((cell, index) => {
          layout.text(layout.clip(String(cell ?? ''), widths[index] - 6, size), x, layout.y - 12, size, false, INK);
          x += widths[index];
        });
        layout.y -= 18;
        layout.line(M, layout.y + 4, CW, [0.93, 0.94, 0.96]);
      }
      layout.y -= 6;
    }
  }

  layout.pages.push(layout.ops);
  const total = layout.pages.length;
  const content = layout.pages.map((ops, index) => [
    ...ops,
    `BT /F1 8 Tf ${rgb(MUTED)} rg 1 0 0 1 ${M} ${M - 12} Tm (${clean(input.footer)}) Tj ET`,
    `BT /F1 8 Tf ${rgb(MUTED)} rg 1 0 0 1 ${W - M - 34} ${M - 12} Tm (${clean(`Page ${index + 1} of ${total}`)}) Tj ET`
  ].join('\n'));

  const firstPage = 5;
  const bodies: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${content.map((_, index) => `${firstPage + index * 2} 0 R`).join(' ')}] /Count ${total} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
  ];
  content.forEach((stream, index) => {
    bodies.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${firstPage + index * 2 + 1} 0 R >>`);
    bodies.push(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
  });

  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  bodies.forEach((body, index) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${bodies.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${bodies.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
