import { readFile, writeFile } from 'node:fs/promises';

const puzzles = JSON.parse(await readFile(new URL('../puzzles.json', import.meta.url), 'utf8'));
const names = JSON.parse(await readFile(new URL('../names.json', import.meta.url), 'utf8'));
const displayLevel = level => level === 'Homo Sapiens' ? 'Homosapiens' : level;
const titleFor = puzzle => names[puzzle.id] || `${displayLevel(puzzle.level)} Puzzle #${String(Number(puzzle.id.split('_').pop())).padStart(2, '0')}`;
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

const cards = puzzles.map(puzzle => {
  const clues = puzzle.puzzle.split('').filter(char => char !== '0').length;
  return `        <article class="group rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm" data-puzzle-id="${escapeHtml(puzzle.id)}" data-level="${escapeHtml(puzzle.level)}">
          <div class="flex items-start justify-between gap-gutter-sm"><div><h3 data-design-text-token="title-lg" class="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">${escapeHtml(titleFor(puzzle))}</h3><p data-design-text-token="label-md" class="font-mono text-label-md text-light-secondary dark:text-dark-secondary tabular-nums">${escapeHtml(displayLevel(puzzle.level).toUpperCase())} • ${clues} CLUES</p></div></div>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Not started</p>
          <a href="board.html?puzzle=${encodeURIComponent(puzzle.id)}" class="mt-auto inline-flex items-center justify-center gap-gutter-xs rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary px-gutter-md py-gutter-xs min-h-[40px] font-body text-label-lg">Play Puzzle<span class="material-symbols-outlined text-[18px]">arrow_forward</span></a>
        </article>`;
}).join('\n');

const file = new URL('../index.html', import.meta.url);
const html = await readFile(file, 'utf8');
const start = '        <div id="puzzle-grid"';
const startIndex = html.indexOf(start);
if (startIndex < 0) throw new Error('puzzle-grid start not found');
const contentStart = html.indexOf('>', startIndex) + 1;
const endMarker = '        </div>\n      </section>';
const endIndex = html.indexOf(endMarker, contentStart);
if (endIndex < 0) throw new Error('puzzle-grid end not found');
const next = `${html.slice(0, contentStart)}\n${cards}\n${html.slice(endIndex)}`;
await writeFile(file, next);
console.log(`Prerendered ${puzzles.length} puzzle cards into index.html`);
