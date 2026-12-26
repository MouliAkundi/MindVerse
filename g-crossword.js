/* Crossword - loaded on demand by index.html. Keep it in the same folder as index.html. */
let xw = null;
const XROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

function setupCrossword(r) {
  $('xQuit').textContent = CFG.reveal ? '🚪 Show answer' : '🚪 Quit';
  curGame = 'crossword'; lastLevel = r.level; curToken = r.token; curTheme = r.theme;
  const c = r.cw, N = c.R * c.C;
  const words = [];
  c.across.forEach(w => words.push({ dir: 0, n: w.n, r: w.r, c: w.c, len: w.len, clue: w.clue }));
  c.down.forEach(w => words.push({ dir: 1, n: w.n, r: w.r, c: w.c, len: w.len, clue: w.clue }));
  const wordAt = Array.from({ length: N }, () => [-1, -1]);
  words.forEach((w, wi) => {
    w.cells = [];
    for (let k = 0; k < w.len; k++) { const i = (w.r + (w.dir ? k : 0)) * c.C + w.c + (w.dir ? 0 : k); w.cells.push(i); wordAt[i][w.dir] = wi; }
  });
  const nums = {}; c.nums.forEach(x => { nums[x[0] * c.C + x[1]] = x[2]; });
  xw = { token: r.token, level: r.level, R: c.R, C: c.C, mask: c.mask.join('').split('').map(v => v === '1'), nums, words, wordAt,
    letters: Array(N).fill(''), bad: new Set(), sel: -1, dir: 0, busy: false, penalty: r.penaltySec || 0,
    anchor: Date.now() - r.elapsedSec * 1000, theme: r.theme };
  const saved = store.get('contest_game');
  if (saved && saved.game === 'crossword' && saved.token === r.token && Array.isArray(saved.letters) && saved.letters.length === N) {
    xw.letters = saved.letters.map((v, i) => xw.mask[i] && /^[A-Z]$/.test(v) ? v : '');
  }
  // start on the first word
  const first = xw.words.findIndex(w => w.dir === 0); selectWord(first >= 0 ? first : 0);
  xBuild();
  $('xLevel').textContent = GAMEINFO.crossword.icon + ' ' + LV[r.level].label;
  $('xTheme').textContent = 'Theme: ' + (r.theme || '');
  $('xCheck').textContent = '🔍 Check (+' + CFG.cwPenalty + 's)';
  $('xSubmit').disabled = false; $('xSubmit').textContent = 'Submit crossword';
  xPersist(); xRender();
  show('cwx');
  startTimer('xTimer', () => xw.anchor - xw.penalty * 1000);
}

function xPersist() { if (xw) store.set('contest_game', { game: 'crossword', token: xw.token, level: xw.level, theme: xw.theme, letters: xw.letters }); }

function xBuild() {
  const g = $('xgrid'); g.innerHTML = '';
  const gw = Math.min(innerWidth - 28, 452, xw.C * 46), px = gw / xw.C;
  g.style.width = gw + 'px'; g.style.gridTemplateColumns = 'repeat(' + xw.C + ',1fr)';
  g.style.fontSize = Math.max(14, Math.round(px * 0.55)) + 'px';
  xw.cellEls = [];
  for (let i = 0; i < xw.R * xw.C; i++) {
    const b = el('button', 'xc' + (xw.mask[i] ? '' : ' blk')); b.type = 'button';
    if (xw.mask[i]) {
      if (xw.nums[i]) b.appendChild(el('span', 'xn', String(xw.nums[i])));
      b.appendChild(el('span', 'xl'));
      b.onclick = () => xTap(i);
    } else b.disabled = true;
    g.appendChild(b); xw.cellEls.push(b);
  }
  const kb = $('xkeys'); kb.innerHTML = '';
  XROWS.forEach((row, ri) => {
    const d = el('div', 'kr');
    row.split('').forEach(ch => { const b = el('button', '', ch); b.type = 'button'; b.onclick = () => xType(ch); d.appendChild(b); });
    if (ri === 2) { const b = el('button', 'w', '⌫'); b.type = 'button'; b.onclick = xBack; d.appendChild(b); }
    kb.appendChild(d);
  });
  const L = $('xlist'); L.innerHTML = '';
  [0, 1].forEach(dir => {
    L.appendChild(el('h3', '', dir ? 'Down' : 'Across'));
    xw.words.forEach((w, wi) => {
      if (w.dir !== dir) return;
      const b = el('button'); b.type = 'button'; b.dataset.w = wi;
      b.appendChild(el('b', '', String(w.n))); b.appendChild(document.createTextNode(w.clue + ' (' + w.len + ')'));
      b.onclick = () => { selectWord(wi); xRender(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
      L.appendChild(b);
    });
  });
}

function selectWord(wi) {
  const w = xw.words[wi]; xw.dir = w.dir;
  const empty = w.cells.find(i => !xw.letters[i]);
  xw.sel = empty !== undefined ? empty : w.cells[0];
}
function curWord() { const wi = xw.wordAt[xw.sel][xw.dir]; return wi >= 0 ? wi : xw.wordAt[xw.sel][1 - xw.dir]; }

function xTap(i) {
  if (xw.busy) return;
  if (i === xw.sel) { if (xw.wordAt[i][1 - xw.dir] >= 0) xw.dir = 1 - xw.dir; }
  else { xw.sel = i; if (xw.wordAt[i][xw.dir] < 0) xw.dir = 1 - xw.dir; }
  xRender();
}
function xType(ch) {
  if (!xw || xw.busy) return;
  sfx('tap'); xw.letters[xw.sel] = ch; xw.bad.delete(xw.sel);
  const wi = curWord(), w = xw.words[wi], pos = w.cells.indexOf(xw.sel);
  if (xw.wordAt[xw.sel][xw.dir] < 0) xw.dir = w.dir;
  if (pos < w.cells.length - 1) xw.sel = w.cells[pos + 1];
  xPersist(); xRender();
}
function xBack() {
  if (!xw || xw.busy) return;
  const w = xw.words[curWord()], pos = w.cells.indexOf(xw.sel);
  if (xw.letters[xw.sel]) { xw.letters[xw.sel] = ''; xw.bad.delete(xw.sel); }
  else if (pos > 0) { xw.sel = w.cells[pos - 1]; xw.letters[xw.sel] = ''; xw.bad.delete(xw.sel); }
  xPersist(); xRender();
}
function xStep(d) {
  const wi = curWord(), n = xw.words.length, nx = (wi + d + n) % n;
  selectWord(nx); xRender();
}

function xRender() {
  const wi = curWord(), w = xw.words[wi], inWord = new Set(w.cells);
  const doneWords = xw.words.map(x => x.cells.every(i => xw.letters[i]));
  const doneCells = new Set(); // nothing is marked "correct" - only complete
  xw.cellEls.forEach((b, i) => {
    if (!xw.mask[i]) return;
    b.className = 'xc' + (inWord.has(i) ? ' wd' : '') + (i === xw.sel ? ' sel' : '') + (xw.bad.has(i) ? ' bad' : '');
    b.querySelector('.xl').textContent = xw.letters[i];
  });
  $('xclue').innerHTML = ''; const bb = el('b', '', w.n + ' ' + (w.dir ? 'Down' : 'Across')); $('xclue').appendChild(bb);
  $('xclue').appendChild(document.createTextNode(w.clue + ' (' + w.len + ')'));
  document.querySelectorAll('#xlist button').forEach(b => {
    const k = Number(b.dataset.w); b.className = (k === wi ? 'on ' : '') + (doneWords[k] ? 'dn' : '');
  });
}

function xGrid() { return xw.letters.map((v, i) => xw.mask[i] ? (v || '_') : '.').join(''); }

$('xPrev').onclick = () => xStep(-1);
$('xNext').onclick = () => xStep(1);
document.addEventListener('keydown', e => {
  if (!xw || !$('cwx').classList.contains('active') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^[a-zA-Z]$/.test(e.key)) { xType(e.key.toUpperCase()); e.preventDefault(); }
  else if (e.key === 'Backspace') { xBack(); e.preventDefault(); }
});
$('xCheck').onclick = () => {
  if (!xw || xw.busy) return;
  if (!xw.letters.some((v, i) => v && xw.mask[i])) { toast('Type some letters first, then tap Check.'); return; }
  confirmBox('Check your letters?', 'Wrong letters will turn red. Each Check adds ' + CFG.cwPenalty + ' seconds to your time.', 'Check now', async () => {
    xw.busy = true;
    const r = await api('cwCheck', { token: xw.token, grid: xGrid() });
    xw.busy = false;
    if (!r.ok) { toast(r.error, 4500); if (r.ended) { stopTimer(); store.del('contest_game'); refreshMenu(); } return; }
    xw.penalty = r.penaltySec; xw.bad = new Set(r.wrong); xRender(); sfx(r.wrong.length ? 'bad' : 'good');
    toast(r.wrong.length ? r.wrong.length + ' letter' + (r.wrong.length > 1 ? 's are' : ' is') + ' wrong (red) · +' + CFG.cwPenalty + 's'
      : 'All the letters you typed so far are correct ✓ · +' + CFG.cwPenalty + 's', 4500);
  });
};
$('xSubmit').onclick = async () => {
  if (!xw || xw.busy) return;
  const empty = xw.letters.filter((v, i) => xw.mask[i] && !v).length;
  if (empty) { toast(empty + ' square' + (empty > 1 ? 's are' : ' is') + ' still empty'); return; }
  xw.busy = true; $('xSubmit').disabled = true; $('xSubmit').textContent = 'Checking…';
  const r = await api('cwSubmit', { token: xw.token, grid: xGrid() });
  xw.busy = false; $('xSubmit').disabled = false; $('xSubmit').textContent = 'Submit crossword';
  if (!r.ok) { toast(r.error, 4500); if (r.ended) { stopTimer(); store.del('contest_game'); refreshMenu(); } return; }
  if (!r.correct) { shake('xgrid'); toast('Not correct yet. Re-read the clues, or use Check (+' + CFG.cwPenalty + 's) ⏱', 4500); return; }
  stopTimer(); store.del('contest_game'); xw = null;
  showResult(r);
};
$('xQuit').onclick = () => {
  if (!xw || xw.busy) return;
  confirmBox('Quit this crossword?', quitText(), 'Quit game', async () => {
    xw.busy = true;
    const r = await api('quit', { token: xw.token });
    xw.busy = false;
    if (!r.ok) { toast(r.error, 4500); return; }
    stopTimer(); store.del('contest_game'); xw = null;
    if (r.answer) { sfx('lose'); await openAnswer(r.answer); return; } sfx('lose'); toast(CFG.attempts > 1 ? 'Game recorded as lost. You can start again.' : 'Game recorded as lost. Choose another level or game.', 4000);
    refreshMenu(CFG.attempts > 1);
  });
};
