// The chart above the entries: how the month divides by category. Touching a bar leads to its entries.
// Ranked bars, since names are long and what matters is comparing sizes.
// Expenses and income each have their own scale. A category with both appears in both.
import { brl } from './model.js';
import { esc } from './ui.js';

const head = (kind, word, total) => `<h3><i class="dot ${kind}"></i>${word}<b>${brl(total)}</b></h3>`;
export const ranked = (groups, kind) => groups.filter(g => g[kind] !== 0).sort((a, b) => !a.key - !b.key || b[kind] - a[kind]);

export function categoryChart(groups, m) {
  const part = (kind, dot, word) => {
    const list = ranked(groups, kind), max = Math.max(1, ...list.map(g => g[kind]));
    if (!list.length) return '';
    return `<section class="ranks ${dot}">${head(dot, word, m[kind])}${list.map(g => {
      const p = m[kind] > 0 ? g[kind] / m[kind] * 100 : 0, share = p <= 0 ? '' : p < 1 ? '<1%' : `${Math.round(p)}%`;
      return `<button class="rank" data-go-group="${esc(g.key)}" aria-label="${esc(g.title)}, ${brl(g[kind])}, ${share} of ${word.toLowerCase()}. Go to its entries">${g.sign}
        <span><span class="r"><b>${esc(g.title)}</b><small>${esc(share)}</small><em>${brl(g[kind])}</em></span><i style="width:${(Math.max(0, g[kind]) / max * 100).toFixed(1)}%"></i></span></button>`;
    }).join('')}</section>`;
  };
  return `<div class="breakdown">${part('expenses', 'out', 'Expenses')}${part('income', 'in', 'Income')}</div>`;
}
