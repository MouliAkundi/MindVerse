/* Sudoku - loaded on demand by index.html. Keep it in the same folder as index.html. */
const cells = [];

function peersOf(i) {
  const r = Math.floor(i / 9), c = i % 9, set = new Set();
  for (let k = 0; k < 9; k++) { set.add(r * 9 + k); set.add(k * 9 + c); }
  const br = r - r % 3, bc = c - c % 3;
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) set.add((br + a) * 9 + bc + b);
  set.delete(i); return set;
}
const PEERS = Array.from({ length: 81 }, (_, i) => peersOf(i));

function buildBoard() {
  const b = $('board'); b.innerHTML = ''; cells.length = 0;
  for (let i = 0; i < 81; i++) {
    const r = Math.floor(i / 9), c = i % 9;
    const d = el('button', 'cell c' + c + ' r' + r); d.type = 'button';
    d.onclick = () => { game.sel = i; render(); };
    b.appendChild(d); cells.push(d);
  }
  const pad = $('pad'); pad.innerHTML = '';
  for (let d = 1; d <= 9; d++) {
    const n = el('button', 'num'); n.type = 'button'; n.id = 'n' + d; n.textContent = d;
    n.appendChild(el('small', '', '9'));
    n.onclick = () => input(d);
    pad.appendChild(n);
  }
}

function setupGame(r) {
  $('btnQuit').textContent = quitLabel();
  curGame = 'sudoku'; lastLevel = r.level; curToken = r.token;
  const puzzle = r.puzzle.split('').map(Number);
  game = {
    token: r.token, level: r.level, given: puzzle.map(v => v > 0), vals: puzzle.slice(), notes: Array(81).fill(0),
    history: [], sel: -1, notesMode: false, busy: false, anchor: Date.now() - r.elapsedSec * 1000,
    hl: CFG.highlightLevels.indexOf(r.level) >= 0
  };
  const saved = store.get('contest_game');
  if (saved && saved.game === 'sudoku' && saved.token === r.token && saved.vals && saved.vals.length === 81) {
    for (let i = 0; i < 81; i++) if (!game.given[i]) {
      const v = saved.vals[i]; game.vals[i] = (v >= 0 && v <= 9) ? v : 0;
      game.notes[i] = saved.notes && saved.notes[i] ? saved.notes[i] : 0;
    }
  }
  persist();
  buildBoard();
  $('gLevel').textContent = LV[r.level].icon + ' ' + LV[r.level].label;
  $('tNotes').textContent = '✏️ Notes: off'; $('tNotes').classList.remove('on');
  $('btnSubmit').disabled = false; $('btnSubmit').textContent = 'Submit solution';
  render();
  show('game');
  startTimer('gTimer', () => game.anchor);
}

function persist() {
  if (!game) return;
  store.set('contest_game', { game: 'sudoku', token: game.token, level: game.level, vals: game.vals, notes: game.notes });
}

function conflicts() {
  const bad = new Set(); if (!game.hl) return bad;
  for (let i = 0; i < 81; i++) {
    const v = game.vals[i]; if (!v || game.given[i]) continue;
    for (const p of PEERS[i]) if (game.vals[p] === v) { bad.add(i); break; }
  }
  return bad;
}

function render() {
  const bad = conflicts();
  const selV = game.sel >= 0 ? game.vals[game.sel] : 0;
  const peers = game.sel >= 0 ? PEERS[game.sel] : new Set();
  const counts = Array(10).fill(0);
  for (let i = 0; i < 81; i++) {
    const v = game.vals[i], c = cells[i];
    counts[v]++;
    let cls = 'cell c' + (i % 9) + ' r' + Math.floor(i / 9);
    if (game.given[i]) cls += ' given';
    if (peers.has(i)) cls += ' peer';
    if (selV && v === selV && i !== game.sel) cls += ' same';
    if (i === game.sel) cls += ' sel';
    if (bad.has(i)) cls += ' bad';
    c.className = cls;
    if (v) c.textContent = v;
    else if (game.notes[i]) {
      c.innerHTML = '<div class="notes">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => '<i>' + (game.notes[i] & (1 << (d - 1)) ? d : '') + '</i>').join('') + '</div>';
    } else c.textContent = '';
  }
  for (let d = 1; d <= 9; d++) {
    const b = $('n' + d), left = 9 - counts[d];
    b.querySelector('small').textContent = left > 0 ? left : '✓';
    b.disabled = left <= 0 && !(game.sel >= 0 && game.vals[game.sel] === d);
  }
}

function snapshot() {
  game.history.push({ v: game.vals.slice(), n: game.notes.slice() });
  if (game.history.length > 300) game.history.shift();
}
function input(d) {
  if (!game || game.sel < 0) { toast('Tap a cell first'); return; }
  const i = game.sel; if (game.given[i]) { toast('That number is part of the puzzle'); return; }
  if (game.notesMode) {
    if (game.vals[i]) { toast('Erase the number to add notes'); return; }
    snapshot(); game.notes[i] ^= 1 << (d - 1);
  } else {
    snapshot(); sfx('tap');
    if (game.vals[i] === d) game.vals[i] = 0;
    else {
      game.vals[i] = d; game.notes[i] = 0;
      PEERS[i].forEach(p => { if (!game.vals[p]) game.notes[p] &= ~(1 << (d - 1)); });
    }
  }
  persist(); render();
}
$('tErase').onclick = () => {
  if (!game || game.sel < 0 || game.given[game.sel]) return;
  snapshot(); game.vals[game.sel] = 0; game.notes[game.sel] = 0; persist(); render();
};
$('tUndo').onclick = () => {
  if (!game || !game.history.length) return;
  const h = game.history.pop(); game.vals = h.v; game.notes = h.n; persist(); render();
};
$('tNotes').onclick = () => {
  game.notesMode = !game.notesMode;
  $('tNotes').classList.toggle('on', game.notesMode);
  $('tNotes').textContent = '✏️ Notes: ' + (game.notesMode ? 'on' : 'off');
};
document.addEventListener('keydown', e => {
  if (!game || !$('game').classList.contains('active')) return;
  if (e.key >= '1' && e.key <= '9') input(+e.key);
  else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') $('tErase').onclick();
  else if (game.sel >= 0 && e.key.indexOf('Arrow') === 0) {
    const m = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    const n = game.sel + m; if (n >= 0 && n < 81 && !(m === 1 && game.sel % 9 === 8) && !(m === -1 && game.sel % 9 === 0)) { game.sel = n; render(); }
    e.preventDefault();
  }
});

$('btnSubmit').onclick = async () => {
  if (!game || game.busy) return;
  const empty = game.vals.filter(v => !v).length;
  if (empty) { toast(empty + ' cell' + (empty > 1 ? 's are' : ' is') + ' still empty'); return; }
  game.busy = true; $('btnSubmit').disabled = true; $('btnSubmit').textContent = 'Checking…';
  const r = await api('submit', { token: game.token, grid: game.vals.join('') });
  game.busy = false; $('btnSubmit').disabled = false; $('btnSubmit').textContent = 'Submit solution';
  if (!r.ok) { toast(r.error, 4500); if (r.ended) { stopTimer(); store.del('contest_game'); refreshMenu(); } return; }
  if (!r.correct) {
    shake('board');
    toast('Not correct yet. Look for repeated numbers — your timer is still running ⏱', 4500);
    return;
  }
  stopTimer(); store.del('contest_game');
  showResult(r);
};

$('btnQuit').onclick = () => {
  if (!game || game.busy) return;
  confirmBox('Quit this game?', quitText(), 'Quit game', async () => {
    game.busy = true;
    const r = await api('quit', { token: game.token });
    game.busy = false;
    if (!r.ok) { toast(r.error, 4500); return; }
    stopTimer(); store.del('contest_game');
    if (r.answer) { sfx('lose'); await openAnswer(r.answer); return; } sfx('lose'); toast(CFG.attempts > 1 ? 'Game recorded as lost. You can start again.' : 'Game recorded as lost. Choose another level or game.', 4000);
    refreshMenu(CFG.attempts > 1);
  });
};
