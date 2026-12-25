// Category icons: drawing and searching the library.
import { iconGroups } from './icon-library.js';

const drawings = new Map(Object.values(iconGroups).flat().map(([name, , svg]) => [name, svg]));
export const hasIcon = name => drawings.has(name);
export const drawIcon = (name, size = 22) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${drawings.get(name) || drawings.get('tag')}</svg>`;

/** Groups of icon names that match every word typed. */
export function findIcons(query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return Object.entries(iconGroups)
    .map(([group, list]) => [group, list.filter(([name, tags]) => words.every(w => `${group} ${name} ${tags}`.toLowerCase().includes(w))).map(i => i[0])])
    .filter(([, list]) => list.length);
}
