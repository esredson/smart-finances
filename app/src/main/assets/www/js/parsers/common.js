import { iso } from '../dates.js';
/** An error whose message is written for the person using the app. */
export class StatementError extends Error {}
export const toCents = s => Math.round(parseFloat(s.replace(/\./g, '').replace(',', '.')) * 100);
export const brDate = s => { const [d, m, y] = s.split('/').map(Number); return iso(y, m, d); };

/** "01/12 07:12 00000000000 NAME" has a time and a document number before the name, which may be cut short. */
export function person(s) {
  s = s.replace(/^\d{2}\/\d{2} \d{2}:\d{2} ?/, '');
  const m = s.match(/^(\d{2}\.\d{3}\.\d{3}(?:\/\d{4}-\d{2})?|\d{9,14}) (.*)$/);
  return m ? { id: m[1].replace(/\D/g, '').replace(/^0+/, ''), name: m[2].trim() } : { id: '', name: s.trim() };
}
