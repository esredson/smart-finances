// Charts with a column per month that slide sideways.
/** Remembers how far a chart was slid. Until then it centers the column marked `current`. */
export function slider() {
  let slid = null;
  return {
    reset() { slid = null; },
    attach(el) {
      const now = el.querySelector('.current'), [before, after] = el.querySelectorAll('.gap');
      const half = (el.clientWidth - now.offsetWidth) / 2, start = now.offsetLeft, end = el.scrollWidth - start - now.offsetWidth;
      before.style.width = `${Math.max(0, half - start)}px`;
      after.style.width = `${Math.max(0, half - end)}px`;
      el.scrollLeft = slid === null ? now.offsetLeft - half : slid;
      el.onscroll = () => { slid = el.scrollLeft; };
    },
  };
}
export function pickMonth(el, refresh, choose) {
  el.querySelectorAll('[data-month]').forEach(b => { b.onclick = () => {
    choose(+b.dataset.month); refresh();
    const now = document.querySelector(`[data-month="${b.dataset.month}"]`);
    now.focus({ preventScroll: true }); now.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
  }; });
}
