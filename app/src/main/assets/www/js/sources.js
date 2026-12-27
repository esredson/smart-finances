// The kinds of file the app knows. To support a new one, give it `detect`, which recognizes the
// file from its lines, and `parse`, which reads it.
// closes: 'statement' when each file gives the next closing date, 'month-end' for the last day of the month.
import { isCard, parseCard } from './parsers/card_bb.js';
import { isAccount, parseAccount } from './parsers/account_bb.js';
import { isBradesco, parseBradesco } from './parsers/account_bradesco.js';
import { isCaixa, parseCaixa } from './parsers/account_caixa.js';

export const sources = [
  { id: 'card_bb', name: 'Cartão BB', closes: 'statement', detect: isCard, parse: parseCard },
  { id: 'account_bb', name: 'Extrato BB', closes: 'month-end', detect: isAccount, parse: parseAccount },
  { id: 'account_bradesco', name: 'Extrato Bradesco', closes: 'month-end', detect: isBradesco, parse: parseBradesco },
  { id: 'account_caixa', name: 'Extrato Caixa', closes: 'month-end', detect: isCaixa, parse: parseCaixa },
];
export const readable = sources.filter(s => s.parse);
/** "A, B and C" */
export const namesOf = list => list.map(s => s.name).join(', ').replace(/, ([^,]*)$/, ' and $1');
export const source = id => sources.find(s => s.id === id);
