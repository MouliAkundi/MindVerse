/* Shows the correct answer after "Quit and show the answer" (only used when REVEAL_ANSWER_ON_QUIT is TRUE in Config). */

(function () {
  if (document.getElementById('ansStyle')) return;
  const st = document.createElement('style'); st.id = 'ansStyle';
  st.textContent = `
#ans .agrid{display:grid;gap:0;margin:10px auto;border:3px solid var(--ink);border-radius:8px;overflow:hidden;background:#fff}
#ans .agrid div{display:flex;align-items:center;justify-content:center;font-weight:800;position:relative;border:1px solid #cbd0e6;aspect-ratio:1;font-variant-numeric:tabular-nums}
#ans .agrid div.giv{color:var(--ink);background:#eceefb}
#ans .agrid div.sol{color:var(--p);background:#fff}
#ans .agrid div.blk{background:#1e1b4b;border-color:#1e1b4b}
#ans .agrid div sup{position:absolute;top:1px;left:2px;font-size:8px;font-weight:700;color:var(--mut)}
#ans .alist{background:#fff;border-radius:14px;padding:10px 12px;margin:8px 0;font-size:14px;line-height:1.5;box-shadow:0 1px 4px rgba(0,0,0,.08)}
#ans .alist b{color:var(--p)}
`;
  document.head.appendChild(st);
  const sec = document.createElement('section'); sec.id = 'ans'; sec.className = 'screen';
  sec.innerHTML = `
  <div class="topbar"><span class="chip" id="ansTitle">The answer</span></div>
  <div id="ansBody"></div>
  <button class="btn" id="ansDone" style="margin-top:12px">Done</button>`;
  document.getElementById('game').parentNode.insertBefore(sec, document.getElementById('result'));
  document.getElementById('ansDone').onclick = () => ansDone();
})();

function ansSudoku(a) {
  $('ansTitle').textContent = '🧩 Sudoku answer';
  const b = $('ansBody'); b.innerHTML = '';
  b.appendChild(el('div', 'alist', 'Here is the completed grid. Numbers you were given are grey; the numbers to find are coloured.'));
  const g = el('div', 'agrid'); g.style.gridTemplateColumns = 'repeat(9,1fr)'; g.style.maxWidth = '380px'; g.style.fontSize = '20px';
  for (let i = 0; i < 81; i++) {
    const d = el('div', a.puzzle[i] !== '0' ? 'giv' : 'sol', a.solution[i]);
    const r = Math.floor(i / 9), c = i % 9;
    if (c === 2 || c === 5) d.style.borderRight = '3px solid var(--ink)';
    if (r === 2 || r === 5) d.style.borderBottom = '3px solid var(--ink)';
    g.appendChild(d);
  }
  b.appendChild(g);
  show('ans');
}

function ansCrossword(a) {
  $('ansTitle').textContent = '🧩 Crossword answer';
  const b = $('ansBody'); b.innerHTML = '';
  const p = a.pub, num = {};
  p.nums.forEach(n => { num[n[0] + ',' + n[1]] = n[2]; });
  const g = el('div', 'agrid'); g.style.gridTemplateColumns = 'repeat(' + p.C + ',1fr)';
  g.style.maxWidth = Math.min(380, p.C * 38) + 'px'; g.style.fontSize = '18px';
  for (let r = 0; r < p.R; r++) for (let c = 0; c < p.C; c++) {
    const ch = a.letters[r * p.C + c], d = el('div', ch ? 'sol' : 'blk', ch || '');
    if (ch && num[r + ',' + c]) d.appendChild(el('sup', '', String(num[r + ',' + c])));
    g.appendChild(d);
  }
  b.appendChild(g);
  const list = (title, ws) => {
    const box = el('div', 'alist'); box.appendChild(el('b', '', title));
    ws.forEach(w => { const n = num[w.r + ',' + w.c]; const line = el('div'); line.appendChild(el('b', '', n + '. ')); line.appendChild(document.createTextNode(w.answer + ' — ' + w.clue)); box.appendChild(line); });
    b.appendChild(box);
  };
  const byN = (x, y) => num[x.r + ',' + x.c] - num[y.r + ',' + y.c];
  list('Across', a.words.filter(w => !w.down).sort(byN));
  list('Down', a.words.filter(w => w.down).sort(byN));
  show('ans');
}

async function showAnswer(a) {
  if (a.type === 'sudoku') return ansSudoku(a);
  if (a.type === 'crossword') return ansCrossword(a);
  if (a.type === 'river') { await ensureGame('river'); return riverShowAnswer(a); }
  if (a.type === 'hanoi') { await ensureGame('hanoi'); return hanoiShowAnswer(a); }
  if (a.type === 'chess') { await ensureGame('puzzle'); return chessShowAnswer(a); }
}
