// The kinds of file the app knows. To support a new one, give it `detect`, which recognizes the
// file from its lines of text, and `parse`, which reads it.
// closes: 'statement' when each file gives the next closing date, 'month-end' for the last day of the month.
import { isStatement, parseStatement } from './parser.js';
import { esc } from './ui.js';

export const sources = [
  { id: 'card_bb', name: 'Cartão BB', letters: 'BB', shape: 'card', color: '#2f55c8', closes: 'statement', detect: isStatement, parse: parseStatement },
  { id: 'account_bb', name: 'Extrato BB', letters: 'BB', shape: 'page', color: '#2f55c8', closes: 'month-end', parse: null },
  { id: 'account_bradesco', name: 'Extrato Bradesco', letters: 'Br', shape: 'page', color: '#a93561', closes: 'month-end', parse: null },
];
export const source = id => sources.find(s => s.id === id);

/** A small sign for each kind: cards are wide, account statements are tall. */
export function badge(id, height) {
  const s = source(id), card = s.shape === 'card', w = card ? 32 : 22, h = card ? 22 : 26;
  return `<svg class="badge" height="${height}" width="${(height * w / h).toFixed(1)}" viewBox="0 0 ${w} ${h}" aria-hidden="true">
    <path fill="${s.color}" d="${card ? 'M4 0h24a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4V4a4 4 0 0 1 4-4z' : 'M3 0h12l7 7v16a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3V3a3 3 0 0 1 3-3z'}"/>
    <text x="${w / 2}" y="${card ? 15.6 : 19}" fill="#fff" font-size="${card ? 13 : 11.5}" font-weight="750" text-anchor="middle">${esc(s.letters)}</text></svg>`;
}
