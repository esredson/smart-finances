import { iso } from '../dates.js';
/** An error whose message is written for the person using the app. */
export class StatementError extends Error {}
export const toCents = s => Math.round(parseFloat(s.replace(/\./g, '').replace(',', '.')) * 100);
export const brDate = s => { const [d, m, y] = s.split('/').map(Number); return iso(y, m, d); };
