// Turns a PDF into lines, entirely on the phone. Each line has its text and the pieces it's made of:
// { text, page, y, items: [{ x, s }] }, from top to bottom and left to right.
import { StatementError } from './parsers/common.js';
let lib;
async function load() {
  if (!lib) {
    await import('../vendor/pdf.worker.min.mjs'); // registers the reader in this page, no separate worker
    lib = await import('../vendor/pdf.min.mjs');
  }
  return lib;
}

export class PasswordNeeded extends Error { constructor(wrong) { super('password'); this.wrong = wrong; } }

export async function pdfLines(bytes, password) {
  const pdfjs = await load();
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: bytes, password, isEvalSupported: false, disableFontFace: true, useSystemFonts: false }).promise;
  } catch (e) {
    if (e && e.name === 'PasswordException') throw new PasswordNeeded(e.code === 2);
    throw new StatementError('This file couldn’t be opened. Check that it is a PDF and try again.');
  }
  const out = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const { items } = await page.getTextContent();
    const rows = [];
    for (const it of items) {
      if (!it.str || !it.str.trim()) continue;
      const x = it.transform[4], y = it.transform[5];
      let row = rows.find(r => Math.abs(r.y - y) < 2.5);
      if (!row) rows.push(row = { y, items: [] });
      row.items.push({ x, end: x + it.width, s: it.str, h: Math.abs(it.transform[3]) || 8 });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const r of rows) {
      r.items.sort((a, b) => a.x - b.x);
      let line = '', end = null;
      for (const i of r.items) {
        if (end !== null && i.x - end > i.h * 0.15) line += ' ';
        line += i.s; end = i.end;
      }
      const text = line.replace(/\s+/g, ' ').trim();
      if (text) out.push({ text, page: n, y: r.y, items: r.items.map(i => ({ x: i.x, s: i.s })) });
    }
  }
  await doc.destroy();
  return out;
}
