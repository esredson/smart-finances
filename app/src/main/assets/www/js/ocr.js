// Reads the text of a picture, entirely on the phone, for files that have no text of their own.
// Gives the same lines as pdf.js: { text, page, y, items: [{ x, s }] }, in points of a page 526 wide.
// In a table, dates and amounts are read at a few sizes and come with every reading: { x, s, all: [s, …] }.
import { StatementError } from './parsers/common.js';
const WIDTH = 526, TALL = 5000, SIZES = [3914, 3000, 5000]; // small text is recognized better when enlarged
/** What some columns of a table can have, by their title. */
const ONLY = [[/^(La|Data)/i, '0123456789/:- '], [/^Nr/i, '0123456789 '], [/^(Valor|Saldo)/i, '0123456789.,CD- ']];

// Runs beside the page, so the screen doesn't freeze. It gets everything it needs from here and loads nothing.
function job() {
  let core;
  self.onmessage = async ({ data }) => {
    try {
      if (data.wasm) {
        core = await self.TesseractCore({ wasmBinary: data.wasm, print() {}, printErr() {} });
        core.FS.writeFile('/por.traineddata', new Uint8Array(data.words));
        self.postMessage({ tsv: '' });
        return;
      }
      core.FS.writeFile('/input', new Uint8Array(data.picture));
      const api = new core.TessBaseAPI();
      if (api.Init('/', 'por', 1)) throw new Error('init');
      api.SetVariable('tessedit_pageseg_mode', '6'); // one block of lines
      if (data.only) api.SetVariable('tessedit_char_whitelist', data.only);
      api.SetImageFile(0, 0);
      api.Recognize(null);
      const tsv = api.GetTSVText(0);
      api.End();
      core.destroy(api);
      self.postMessage({ tsv });
    } catch (e) { self.postMessage({ error: String(e) }); }
  };
}

const file = async (name, as) => {
  const r = await fetch(new URL(`../vendor/${name}`, import.meta.url));
  if (!r.ok) throw new Error(name);
  return r[as]();
};

/** Opens the reader. read(canvas, page) gives the lines of a picture. close() frees it. */
export async function reader() {
  let worker, url;
  const ask = (message, transfer) => new Promise((resolve, reject) => {
    worker.onerror = e => reject(new Error(e.message || 'worker'));
    worker.onmessage = ({ data }) => (data.error ? reject(new Error(data.error)) : resolve(data.tsv));
    worker.postMessage(message, transfer);
  });
  const close = () => { worker?.terminate(); if (url) URL.revokeObjectURL(url); };
  const safely = async work => {
    try { return await work(); } catch (e) {
      console.error(e); close();
      throw new StatementError('This file is a picture, and its text couldn’t be recognized on this phone. Update “Android System WebView” in the Play Store and try again.');
    }
  };
  await safely(async () => {
    const [code, wasm, words] = await Promise.all([file('tesseract-core-simd-lstm.js', 'text'), file('tesseract-core-simd-lstm.wasm', 'arrayBuffer'), file('por.traineddata', 'arrayBuffer')]);
    url = URL.createObjectURL(new Blob([code, `\n;(${job})();`], { type: 'text/javascript' }));
    worker = new Worker(url);
    await ask({ wasm, words }, [wasm, words]);
  });

  /** The words in part of a picture, placed in the whole of it. */
  async function words(canvas, x, y, w, h, only, size = SIZES[0]) {
    const scale = Math.min(3, Math.max(1, size / canvas.width)), picture = gray(canvas, x, y, w, h, scale);
    const tsv = await ask({ picture, only }, [picture]);
    return tsv.split('\n').map(l => l.split('\t')).filter(c => c[0] === '5' && c[11]?.trim()).map(c => {
      const [left, top, width, height] = c.slice(6, 10).map(v => v / scale);
      return { x: x + left - MARGIN, w: width, mid: y + top + height / 2 - MARGIN, s: c[11].trim() };
    });
  }

  const read = (canvas, page) => safely(async () => {
    const { width, height } = canvas, unit = WIDTH / width, top = Math.min(height, Math.round(width * 0.6));
    const title = l => l.items.length > 4 && /Valor/i.test(l.text) && /Saldo/i.test(l.text);
    let first = lines(await words(canvas, 0, 0, width, top), unit, page);
    if (!first.some(title) && top < height) first = lines(await words(canvas, 0, 0, width, height), unit, page);
    // Small text goes wrong next to other columns, so each column of the table is read on its own.
    const head = first.find(title);
    if (!head) return first;
    const start = Math.round(-head.y / unit + width * 0.016), found = [], again = [];
    for (const [a, b] of parts(canvas, start)) {
      for (const [i, { x, s }] of head.items.entries()) {
        if (/^CPF/i.test(s)) continue; // mostly asterisks, which are read as anything
        const left = i ? Math.round(x / unit - width * 0.006) : 0, next = head.items[i + 1], right = next ? Math.round(next.x / unit - width * 0.006) : width;
        const read = size => words(canvas, left, a, right - left, b - a, ONLY.find(([title]) => title.test(s))?.[1], size);
        found.push(...await read());
        if (!i || /^(Valor|Saldo)/i.test(s)) for (const size of SIZES.slice(1)) again.push(lines(await read(size), unit, page));
      }
    }
    const table = lines(found, unit, page);
    for (const l of again.flat()) for (const i of l.items) {
      const same = table.find(t => Math.abs(t.y - l.y) < 4)?.items.find(t => Math.abs(t.x - i.x) < 8);
      if (same) (same.all ??= [same.s]).push(i.s);
    }
    return [...first.filter(l => l.y >= head.y), ...table];
  });
  return { read, close };
}

const MARGIN = 10; // text touching the edge isn't recognized well

/** Splits a tall picture between lines of text. */
function parts(canvas, from) {
  const { width, height } = canvas, g = canvas.getContext('2d'), out = [];
  while (height - from > TALL) {
    const band = 300, y0 = from + TALL - band, { data } = g.getImageData(0, y0, width, band);
    let cut = band - 1, blank = 0;
    for (let y = band - 1; y >= 0 && blank < 14; y--) {
      let dark = false;
      for (let i = y * width * 4, end = i + width * 4; i < end && !dark; i += 4) dark = data[i] < 170;
      blank = dark ? 0 : blank + 1;
      if (blank === 14) cut = y + 7;
    }
    out.push([from, y0 + cut]);
    from = y0 + cut;
  }
  if (height - from > 10) out.push([from, height]);
  return out;
}

/** Part of a picture, enlarged, in shades of gray and with a white margin, in the simple PGM format. */
function gray(from, x, y, w, h, scale) {
  const W = Math.round((w + 2 * MARGIN) * scale), H = Math.round((h + 2 * MARGIN) * scale), canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.imageSmoothingQuality = 'high';
  g.drawImage(from, x, y, w, h, MARGIN * scale, MARGIN * scale, w * scale, h * scale);
  const head = new TextEncoder().encode(`P5\n${W} ${H}\n255\n`), out = new Uint8Array(head.length + W * H);
  out.set(head);
  // In strips, so not all colors are in memory at once.
  for (let top = 0, o = head.length; top < H; top += 512) {
    const { data } = g.getImageData(0, top, W, Math.min(512, H - top));
    for (let i = 0; i < data.length; i += 4) out[o++] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
  }
  canvas.width = canvas.height = 0;
  return out.buffer;
}

/** Words side by side make a line. Words close together make a piece of it. */
function lines(words, unit, page) {
  const rows = [];
  for (const w of words.map(p => ({ x: p.x * unit, w: p.w * unit, mid: p.mid * unit, s: p.s })).sort((a, b) => a.mid - b.mid)) {
    const row = rows.find(r => Math.abs(r.mid - w.mid) < 2.2);
    if (row) row.words.push(w); else rows.push({ mid: w.mid, words: [w] });
  }
  return rows.map(r => {
    const items = [];
    for (const w of r.words.sort((a, b) => a.x - b.x)) {
      const last = items[items.length - 1];
      if (last && w.x - last.end < 4.5) { last.s += ` ${w.s}`; last.end = w.x + w.w; } else items.push({ x: w.x, end: w.x + w.w, s: w.s });
    }
    return { text: items.map(i => i.s).join(' '), page, y: -r.mid, items: items.map(({ x, s }) => ({ x, s })) };
  });
}
