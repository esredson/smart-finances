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

/** onPicture: runs if the file has no text, only pictures, which take longer to read. */
export async function pdfLines(bytes, password, onPicture) {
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
  if (!out.length) {
    onPicture?.();
    let ocr;
    for (let n = 1; n <= Math.min(doc.numPages, 12); n++) {
      for (const canvas of await pictures(pdfjs, await doc.getPage(n))) {
        ocr ??= await (await import('./ocr.js')).reader();
        out.push(...await ocr.read(canvas, n));
      }
    }
    ocr?.close();
  }
  await doc.destroy();
  return out;
}

/** The large pictures of a page, whole and in their own size, even if part of them is outside the page. */
async function pictures(pdfjs, page) {
  const { fnArray, argsArray } = await page.getOperatorList(), out = [];
  for (let i = 0; i < fnArray.length; i++) {
    if (fnArray[i] !== pdfjs.OPS.paintImageXObject) continue;
    const name = argsArray[i][0], store = name.startsWith('g_') ? page.commonObjs : page.objs;
    const img = await new Promise(resolve => store.get(name, resolve));
    if (!img || img.width < 800 || img.height < 300 || img.width * img.height > 5e7) continue;
    const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
    canvas.width = img.width; canvas.height = img.height;
    if (img.bitmap) g.drawImage(img.bitmap, 0, 0);
    else {
      const bytes = img.data.length / (img.width * img.height), to = g.createImageData(img.width, img.height);
      if (bytes !== 3 && bytes !== 4) continue;
      for (let a = 0, b = 0; b < to.data.length; a += bytes, b += 4) { to.data[b] = img.data[a]; to.data[b + 1] = img.data[a + 1]; to.data[b + 2] = img.data[a + 2]; to.data[b + 3] = 255; }
      g.putImageData(to, 0, 0);
    }
    out.push(canvas);
  }
  return out;
}
