(() => {
  'use strict';

  const KEYS = {
    settings: 'ks_settings',
    state: id => `ks_board_${id}`,
    completed: 'ks_completed'
  };
  const DEFAULT_SETTINGS = {
    theme: 'light', fontStyle: 'normal', highlightDigits: true,
    autoRemoveNotes: true, showTimer: true, mistakeLimit: '3', soundCues: false
  };
  let puzzles = [];
  let puzzleNames = {};
  let currentPuzzle = null;
  let boardState = null;
  let audioContext = null;

  const read = (key, fallback) => { try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); } catch (_) { return fallback; } };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {} };
  const settings = () => ({ ...DEFAULT_SETTINGS, ...read(KEYS.settings, {}) });
  const completed = () => read(KEYS.completed, {});
  const saveSettings = value => write(KEYS.settings, value);
  const levelSlug = level => level === 'Homo Sapiens' ? 'homosapiens' : level.toLowerCase().replace(/\s+/g, '-');
  const displayLevel = level => level === 'Homo Sapiens' ? 'Homosapiens' : level;
  const titleFor = puzzle => puzzleNames[puzzle.id] || `${displayLevel(puzzle.level)} Puzzle #${String(Number(puzzle.id.split('_').pop())).padStart(2, '0')}`;
  const formatTime = seconds => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  const localDateLabel = d => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }).toUpperCase();
  const dailyPuzzle = () => { const today = new Date(); const start = new Date(today.getFullYear(), 0, 0); const day = Math.floor((today - start) / 86400000); return puzzles[day % puzzles.length]; };
  const puzzleById = id => puzzles.find(p => p.id === id) || dailyPuzzle();
  const progressFor = id => read(KEYS.state(id), null);

  function playSound(kind) {
    if (!settings().soundCues) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    audioContext ||= new AudioCtx();
    if (audioContext.state === 'suspended') audioContext.resume();
    const now = audioContext.currentTime;
    const profiles = {
      tap: [220, 0.045, 0.018],
      placed: [440, 0.08, 0.026],
      mistake: [160, 0.14, 0.032],
      complete: [660, 0.22, 0.038]
    };
    const [frequency, duration, volume] = profiles[kind] || profiles.tap;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = kind === 'mistake' ? 'triangle' : 'sine';
    oscillator.frequency.setValueAtTime(frequency, now);
    if (kind === 'complete') oscillator.frequency.exponentialRampToValueAtTime(880, now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain).connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.01);
  }

  function applyStoredAppearance() {
    const s = settings();
    document.documentElement.classList.toggle('dark', s.theme === 'dark');
    document.documentElement.toggleAttribute('data-font-style', false);
    if (s.fontStyle === 'pixel') document.documentElement.setAttribute('data-font-style', 'pixel');
  }

  function wireDrawer() {
    const drawer = document.getElementById('mobile-drawer');
    const open = document.getElementById('mobile-menu-btn');
    const close = document.getElementById('close-drawer-btn');
    if (!drawer || !open) return;
    open.addEventListener('click', () => drawer.showModal());
    close?.addEventListener('click', () => drawer.close());
    drawer.addEventListener('click', e => { if (e.target === drawer) drawer.close(); });
  }

  function makeFilterClass(active) {
    return active
      ? 'difficulty-chip inline-flex items-center justify-center rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary px-gutter-md py-gutter-xs min-h-[40px] font-mono text-label-md transition-[transform,opacity] duration-state-change ease-state-change'
      : 'difficulty-chip inline-flex items-center justify-center rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-xs min-h-[40px] font-mono text-label-md transition-[transform,opacity] duration-state-change ease-state-change hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high';
  }

  function renderHub(filter = 'all') {
    const grid = document.getElementById('puzzle-grid');
    if (!grid) return;
    const list = filter === 'all' ? puzzles : puzzles.filter(p => levelSlug(p.level) === filter);
    grid.innerHTML = list.map(p => {
      const done = Boolean(completed()[p.id]);
      const clues = p.puzzle.split('').filter(c => c !== '0').length;
      const state = progressFor(p.id);
      const best = completed()[p.id]?.time;
      return `<article data-puzzle-id="${p.id}" class="group rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm ${done ? 'ring-1 ring-success' : ''}">
        <div class="flex items-start justify-between gap-gutter-sm"><div><h3 data-design-text-token="title-lg" class="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">${titleFor(p)}</h3><p data-design-text-token="label-md" class="font-mono text-label-md text-light-secondary dark:text-dark-secondary tabular-nums">${displayLevel(p.level).toUpperCase()} • ${clues} CLUES</p></div>${done ? '<span class="material-symbols-outlined text-success dark:text-dark-secondary" aria-label="Completed">check_circle</span>' : ''}</div>
        <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">${done ? `Completed • Best time ${formatTime(best)}` : state ? 'In progress' : 'Not started'}</p>
        <a href="board.html?puzzle=${encodeURIComponent(p.id)}" class="mt-auto inline-flex items-center justify-center gap-gutter-xs rounded-full ${done ? 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant' : 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'} px-gutter-md py-gutter-xs min-h-[40px] font-body text-label-lg">${done ? 'Play Again' : state ? 'Continue' : 'Play Puzzle'}<span class="material-symbols-outlined text-[18px]">arrow_forward</span></a>
      </article>`;
    }).join('');
    document.querySelectorAll('.difficulty-chip').forEach(btn => {
      const active = btn.dataset.difficulty === filter;
      btn.className = makeFilterClass(active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function initHub() {
    const today = new Date();
    const daily = dailyPuzzle();
    const label = document.getElementById('daily-label');
    if (label) label.textContent = `DAILY PUZZLE • ${localDateLabel(today)}`;
    const heading = document.getElementById('hero-heading');
    if (heading) heading.textContent = `Start ${titleFor(daily)}`;
    document.querySelectorAll('a[href*="puzzle=daily"]').forEach(a => a.href = `board.html?puzzle=${daily.id}`);
    document.getElementById('selected-puzzle-name')?.replaceChildren(document.createTextNode(titleFor(daily)));
    document.getElementById('selected-puzzle-diff')?.replaceChildren(document.createTextNode(displayLevel(daily.level).toUpperCase()));
    document.getElementById('play-selected-link')?.setAttribute('href', `board.html?puzzle=${daily.id}`);
    document.querySelectorAll('.difficulty-chip').forEach(btn => btn.addEventListener('click', () => renderHub(btn.dataset.difficulty)));
    renderHub();
    const rules = document.getElementById('rules-modal');
    document.getElementById('hero-rules-btn')?.addEventListener('click', () => rules.showModal());
    document.getElementById('drawer-rules-btn')?.addEventListener('click', () => { document.getElementById('mobile-drawer')?.close(); rules.showModal(); });
    document.getElementById('close-rules-x')?.addEventListener('click', () => rules.close());
    document.getElementById('close-rules-btn')?.addEventListener('click', () => rules.close());
  }

  function createMistakeModal() {
    if (document.getElementById('mistake-modal')) return;
    const dialog = document.createElement('dialog'); dialog.id = 'mistake-modal'; dialog.className = 'rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant p-gutter-lg w-[min(92vw,400px)]';
    dialog.innerHTML = `<header class="mb-gutter-md"><h2 class="font-headline text-title-lg">Three strikes</h2><p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">That board has reached its mistake limit. Restart to try it again.</p></header><footer class="flex justify-end gap-gutter-sm"><a class="inline-flex items-center justify-center rounded-full bg-light-surface-container dark:bg-dark-surface-container-high px-gutter-md py-gutter-xs min-h-[40px] font-body text-label-lg" href="index.html">Exit to Hub</a><button id="restart-mistake-btn" class="inline-flex items-center justify-center rounded-full bg-accent text-on-accent px-gutter-md py-gutter-xs min-h-[40px] font-body text-label-lg">Restart</button></footer>`;
    document.body.appendChild(dialog); document.getElementById('restart-mistake-btn').addEventListener('click', () => { dialog.close(); resetBoard(); });
  }

  function resetBoard() {
    if (!currentPuzzle) return;
    boardState = { board: currentPuzzle.puzzle.split('').map(Number), notes: Array.from({ length: 81 }, () => []), history: [], selected: currentPuzzle.puzzle.indexOf('0'), mistakes: 0, seconds: 0, paused: false, completed: false };
    persistBoard(); renderBoard();
  }
  function persistBoard() { if (currentPuzzle && boardState) write(KEYS.state(currentPuzzle.id), boardState); }
  function loadBoard() { const saved = progressFor(currentPuzzle.id); boardState = saved && !saved.completed ? { ...saved, history: [] } : null; if (!boardState) resetBoard(); }
  function selectCell(i) { boardState.selected = i; renderBoard(); }
  function sameBox(a, b) { return Math.floor(a / 27) === Math.floor(b / 27) && Math.floor((a % 9) / 3) === Math.floor((b % 9) / 3); }
  function related(a, b) { return Math.floor(a / 9) === Math.floor(b / 9) || a % 9 === b % 9 || sameBox(a, b); }

  function renderBoard() {
    const grid = document.getElementById('sudoku-grid'); if (!grid || !boardState) return;
    const s = settings(), selected = boardState.selected, selectedValue = boardState.board[selected];
    grid.innerHTML = '';
    let empty = 0;
    boardState.board.forEach((value, i) => {
      const given = currentPuzzle.puzzle[i] !== '0'; if (!value) empty++;
      const cell = document.createElement('button'); cell.type = 'button'; cell.setAttribute('role', 'gridcell'); cell.setAttribute('aria-selected', String(i === selected));
      const isError = !given && value && value !== Number(currentPuzzle.solution[i]);
      const isSame = s.highlightDigits && selectedValue && value === selectedValue;
      let bg = 'bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest';
      let text = given ? 'text-light-on-surface dark:text-dark-on-surface font-semibold' : 'text-light-secondary dark:text-dark-secondary font-medium';
      if (i === selected) { bg = 'bg-light-primary dark:bg-dark-primary'; text = 'text-light-on-primary dark:text-dark-on-primary font-semibold'; }
      else if (isError) { bg = 'bg-light-error-container dark:bg-dark-error-container'; text = 'text-light-on-error-container dark:text-dark-on-error-container font-semibold'; }
      else if (isSame) { bg = 'bg-light-secondary-container dark:bg-dark-secondary-container'; text = 'text-light-on-secondary-container dark:text-dark-on-secondary-container font-semibold'; }
      else if (related(i, selected)) bg = 'bg-light-surface-container-low dark:bg-dark-surface-container';
      const r = Math.floor(i / 9), c = i % 9;
      const borders = `${c === 2 || c === 5 ? 'border-r-2 border-r-light-primary dark:border-r-dark-primary' : c < 8 ? 'border-r border-r-light-outline-variant dark:border-r-dark-outline-variant' : ''} ${r === 2 || r === 5 ? 'border-b-2 border-b-light-primary dark:border-b-dark-primary' : r < 8 ? 'border-b border-b-light-outline-variant dark:border-b-dark-outline-variant' : ''}`;
      cell.className = `relative flex items-center justify-center w-full h-full p-0 font-mono tabular-nums ${bg} ${text} ${borders}`;
      cell.setAttribute('aria-label', `Row ${r + 1} Column ${c + 1}${value ? ` value ${value}` : ' empty'}`);
      if (value) cell.innerHTML = `<span class="sudoku-cell-digit leading-none">${value}</span>`;
      else if (boardState.notes[i]?.length) cell.innerHTML = `<div class="grid grid-cols-3 grid-rows-3 w-full h-full p-0.5 pointer-events-none">${Array.from({ length: 9 }, (_, n) => `<span class="flex items-center justify-center text-[9px] sm:text-[10px] leading-none">${boardState.notes[i].includes(n + 1) ? n + 1 : ''}</span>`).join('')}</div>`;
      cell.addEventListener('click', () => selectCell(i)); grid.appendChild(cell);
    });
    document.getElementById('remaining-status').textContent = `${empty} cells left`;
    document.getElementById('mistake-count').textContent = String(boardState.mistakes);
    document.getElementById('timer-display').textContent = formatTime(boardState.seconds);
    document.getElementById('timer-display').parentElement.hidden = !s.showTimer;
    if (empty === 0 && boardState.board.every((v, i) => v === Number(currentPuzzle.solution[i]))) completeBoard();
  }

  function removeRelatedNotes(index, digit) {
    if (!settings().autoRemoveNotes) return;
    boardState.notes = boardState.notes.map((notes, i) => related(index, i) ? notes.filter(n => n !== digit) : notes);
  }
  function enterDigit(n) {
    if (!boardState || currentPuzzle.puzzle[boardState.selected] !== '0' || boardState.completed) return;
    const i = boardState.selected, notes = [...(boardState.notes[i] || [])];
    boardState.history.push({ i, value: boardState.board[i], notes });
    if (document.getElementById('btn-notes')?.getAttribute('aria-pressed') === 'true') {
      boardState.board[i] = 0; boardState.notes[i] = notes.includes(n) ? notes.filter(x => x !== n) : [...notes, n].sort();
      playSound('placed');
    } else {
      boardState.board[i] = n; boardState.notes[i] = [];
      if (n !== Number(currentPuzzle.solution[i]) && settings().mistakeLimit !== 'off') {
        boardState.mistakes += 1;
        playSound('mistake');
        if (boardState.mistakes >= Number(settings().mistakeLimit)) { persistBoard(); renderBoard(); createMistakeModal(); document.getElementById('mistake-modal').showModal(); return; }
      } else {
        playSound('placed');
      }
      if (n === Number(currentPuzzle.solution[i])) removeRelatedNotes(i, n);
    }
    persistBoard(); renderBoard();
  }
  function erase() { if (!boardState || currentPuzzle.puzzle[boardState.selected] === '0' && !boardState.completed) { boardState.history.push({ i: boardState.selected, value: boardState.board[boardState.selected], notes: [...(boardState.notes[boardState.selected] || [])] }); boardState.board[boardState.selected] = 0; boardState.notes[boardState.selected] = []; persistBoard(); renderBoard(); } }
  function undo() { const h = boardState?.history.pop(); if (!h) return; boardState.selected = h.i; boardState.board[h.i] = h.value; boardState.notes[h.i] = h.notes; persistBoard(); renderBoard(); }
  function hint() { if (!boardState) return; let i = boardState.selected; if (boardState.board[i] === Number(currentPuzzle.solution[i])) i = boardState.board.findIndex((v, n) => v !== Number(currentPuzzle.solution[n])); if (i < 0) return; boardState.selected = i; boardState.board[i] = Number(currentPuzzle.solution[i]); boardState.notes[i] = []; removeRelatedNotes(i, boardState.board[i]); persistBoard(); renderBoard(); }
  function completeBoard() { if (boardState.completed) return; boardState.completed = true; playSound('complete'); write(KEYS.state(currentPuzzle.id), boardState); const all = completed(); const prior = all[currentPuzzle.id]?.time; all[currentPuzzle.id] = { time: prior ? Math.min(prior, boardState.seconds) : boardState.seconds, completedAt: new Date().toISOString() }; write(KEYS.completed, all); document.getElementById('victory-time').textContent = formatTime(boardState.seconds); document.getElementById('victory-mistakes').textContent = String(boardState.mistakes); document.getElementById('victory-modal').showModal(); }

  function initBoard() {
    currentPuzzle = puzzleById(new URLSearchParams(location.search).get('puzzle'));
    document.getElementById('board-title').textContent = titleFor(currentPuzzle);
    document.getElementById('board-difficulty-badge').textContent = displayLevel(currentPuzzle.level).toUpperCase();
    const mistake = document.getElementById('mistake-count').parentElement; mistake.lastChild.textContent = `/${settings().mistakeLimit === 'off' ? '∞' : settings().mistakeLimit}`;
    loadBoard(); renderBoard();
    const pad = document.getElementById('number-pad'); pad.innerHTML = ''; for (let n = 1; n <= 9; n++) { const b = document.createElement('button'); b.type = 'button'; b.className = 'inline-flex items-center justify-center rounded-md bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant min-h-[46px] font-mono text-mono-lg'; b.textContent = n; b.addEventListener('click', () => enterDigit(n)); pad.appendChild(b); }
    document.getElementById('btn-undo').addEventListener('click', undo); document.getElementById('btn-erase').addEventListener('click', erase); document.getElementById('btn-hint').addEventListener('click', hint);
    document.getElementById('btn-notes').addEventListener('click', e => { const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', String(on)); document.getElementById('notes-label').textContent = on ? 'Notes On' : 'Notes Off'; });
    document.getElementById('pause-btn').addEventListener('click', () => { boardState.paused = true; persistBoard(); document.getElementById('pause-modal').showModal(); });
    document.getElementById('close-pause-x').addEventListener('click', () => { boardState.paused = false; document.getElementById('pause-modal').close(); }); document.getElementById('resume-btn').addEventListener('click', () => { boardState.paused = false; document.getElementById('pause-modal').close(); });
    document.getElementById('btn-new-game').addEventListener('click', () => document.getElementById('new-game-modal').showModal()); document.getElementById('close-newgame-x').addEventListener('click', () => document.getElementById('new-game-modal').close()); document.getElementById('cancel-newgame-btn').addEventListener('click', () => document.getElementById('new-game-modal').close());
    document.querySelectorAll('.new-diff-btn').forEach(b => b.addEventListener('click', () => { const level = b.dataset.newDiff === 'homosapiens' ? 'Homo Sapiens' : b.dataset.newDiff.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()); currentPuzzle = puzzles.find(p => p.level === level) || dailyPuzzle(); history.replaceState({}, '', `board.html?puzzle=${currentPuzzle.id}`); document.getElementById('new-game-modal').close(); loadBoard(); renderBoard(); }));
    document.getElementById('victory-new-btn').addEventListener('click', () => { document.getElementById('victory-modal').close(); resetBoard(); });
    document.addEventListener('keydown', e => { if (document.querySelector('dialog[open]')) return; if (/^[1-9]$/.test(e.key)) enterDigit(Number(e.key)); else if (e.key === 'Backspace' || e.key === 'Delete') erase(); else if (e.key.toLowerCase() === 'n') document.getElementById('btn-notes').click(); else if (e.key === 'ArrowRight') selectCell(boardState.selected % 9 === 8 ? boardState.selected - 8 : boardState.selected + 1); else if (e.key === 'ArrowLeft') selectCell(boardState.selected % 9 === 0 ? boardState.selected + 8 : boardState.selected - 1); else if (e.key === 'ArrowDown') selectCell((boardState.selected + 9) % 81); else if (e.key === 'ArrowUp') selectCell((boardState.selected + 72) % 81); });
    setInterval(() => { if (boardState && !boardState.paused && !boardState.completed && !document.querySelector('dialog[open]')) { boardState.seconds += 1; persistBoard(); renderBoard(); } }, 1000);
  }

  function applySwitchVisual(btn, checked) { btn.setAttribute('aria-checked', String(checked)); const thumb = btn.querySelector('span'); thumb.classList.toggle('translate-x-5', checked); thumb.classList.toggle('translate-x-0', !checked); btn.classList.toggle('bg-light-primary', checked); btn.classList.toggle('dark:bg-dark-primary', checked); }
  function initSettings() {
    const s = settings();
    document.querySelectorAll('.theme-btn').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.theme === s.theme)); b.addEventListener('click', () => { s.theme = b.dataset.theme; saveSettings(s); applyStoredAppearance(); document.querySelectorAll('.theme-btn').forEach(x => x.setAttribute('aria-pressed', String(x === b))); }); });
    document.querySelectorAll('.font-btn').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.font === s.fontStyle)); b.addEventListener('click', () => { s.fontStyle = b.dataset.font; saveSettings(s); applyStoredAppearance(); document.querySelectorAll('.font-btn').forEach(x => x.setAttribute('aria-pressed', String(x === b))); }); });
    document.querySelectorAll('.setting-switch').forEach(btn => { const key = btn.dataset.setting; applySwitchVisual(btn, Boolean(s[key])); btn.addEventListener('click', () => { s[key] = btn.getAttribute('aria-checked') !== 'true'; saveSettings(s); applySwitchVisual(btn, s[key]); }); });
    document.querySelectorAll('.limit-btn').forEach(btn => { btn.setAttribute('aria-pressed', String(btn.dataset.limit === s.mistakeLimit)); btn.addEventListener('click', () => { s.mistakeLimit = btn.dataset.limit; saveSettings(s); document.querySelectorAll('.limit-btn').forEach(x => x.setAttribute('aria-pressed', String(x === btn))); }); });
    const modal = document.getElementById('reset-modal'); document.getElementById('open-reset-btn').addEventListener('click', () => modal.showModal()); document.getElementById('cancel-reset-btn').addEventListener('click', () => modal.close()); document.getElementById('confirm-reset-btn').addEventListener('click', () => { Object.keys(localStorage).filter(k => k.startsWith('ks_board_') || k === KEYS.completed).forEach(k => localStorage.removeItem(k)); modal.close(); document.getElementById('reset-banner').hidden = false; }); document.getElementById('dismiss-banner-btn').addEventListener('click', () => document.getElementById('reset-banner').hidden = true);
  }

  window.addEventListener('beforeunload', () => { if (boardState && currentPuzzle) persistBoard(); });

  async function boot() {
    applyStoredAppearance(); wireDrawer();
    document.addEventListener('click', event => {
      const button = event.target.closest('button, a');
      if (button && !button.closest('#number-pad') && !button.matches('.setting-switch')) playSound('tap');
    });
    try {
      const [puzzleResponse, namesResponse] = await Promise.all([fetch('puzzles.json'), fetch('names.json')]);
      puzzles = await puzzleResponse.json();
      puzzleNames = await namesResponse.json();
    } catch (_) { return; }
    if (document.getElementById('puzzle-grid')) initHub(); else if (document.getElementById('sudoku-grid')) initBoard(); else if (document.querySelector('.setting-switch')) initSettings();
  }
  boot();
})();
