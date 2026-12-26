/* Tower of Hanoi - loaded on demand by index.html (needs hanoi-core.js, loaded first).
 * Tap a peg to lift its top disc, tap another peg to drop it. The server replays the whole move list at the end. */

(function () {
  if (document.getElementById('hnStyle')) return;
  const st = document.createElement('style'); st.id = 'hnStyle';
  st.textContent = `
#hn .hnrules{background:#fff;border-radius:14px;padding:10px 12px;font-size:13px;line-height:1.45;margin:6px 0 8px;box-shadow:0 1px 4px rgba(0,0,0,.08)}
#hn .hnrules b{color:var(--p)}
#hn .hnstats{display:flex;gap:8px;margin:0 0 8px}
#hn .hnstats div{flex:1;background:#fff;border-radius:12px;padding:6px 4px;text-align:center;font-size:11px;color:var(--mut);box-shadow:0 1px 3px rgba(0,0,0,.08)}
#hn .hnstats b{display:block;font-size:17px;color:var(--ink);font-variant-numeric:tabular-nums}
#hn .hnstats .pen b{color:var(--err)}
#hn .board{display:flex;gap:6px;padding:14px 8px 0;border-radius:20px;background:linear-gradient(#1e1b4b,#312e81);box-shadow:0 4px 14px rgba(0,0,0,.18);position:relative}
#hn .base{position:absolute;left:0;right:0;bottom:0;height:16px;background:#6b4423;border-radius:0 0 20px 20px}
#hn .peg{flex:1;position:relative;display:flex;flex-direction:column-reverse;align-items:center;padding:0 0 16px;border:0;background:none;font-family:inherit;cursor:pointer;touch-action:manipulation;min-width:0;border-radius:12px}
#hn .peg:before{content:"";position:absolute;bottom:16px;top:34px;width:10px;border-radius:5px 5px 0 0;background:#d9b382;z-index:0}
#hn .peg.goal:before{background:#fcd34d;box-shadow:0 0 14px #fbbf24}
#hn .peg.sel{background:rgba(255,255,255,.10)}
#hn .peg .tag{position:absolute;top:2px;left:0;right:0;text-align:center;font-size:11px;font-weight:800;color:#c7d2fe;letter-spacing:.03em;pointer-events:none}
#hn .peg.goal .tag{color:#fde68a}
#hn .peg.nope{animation:shake .4s}
#hn .disc{height:22px;border-radius:11px;margin-top:2px;position:relative;z-index:1;box-shadow:inset 0 -3px 0 rgba(0,0,0,.18),0 1px 2px rgba(0,0,0,.35);transition:transform .15s}
#hn .disc.lift{transform:translateY(-14px);box-shadow:0 0 0 3px #fff,0 6px 10px rgba(0,0,0,.35)}
#hn .msg{min-height:44px;margin:10px 0 0;padding:10px 12px;border-radius:12px;font-size:14px;font-weight:700;text-align:center;background:#fff;color:var(--ink);box-shadow:0 1px 4px rgba(0,0,0,.08)}
#hn .msg.bad{background:#fee2e2;color:#991b1b}
#hn .msg.good{background:#dcfce7;color:#166534}
`;
  document.head.appendChild(st);
  const sec = document.createElement('section'); sec.id = 'hn'; sec.className = 'screen';
  sec.innerHTML = `
  <div class="topbar"><span class="chip" id="hnLevel"></span><span class="timer" id="hnTimer">00:00</span></div>
  <div class="hnrules" id="hnRules"></div>
  <div class="hnstats">
    <div><b id="hnMoves">0</b>moves</div>
    <div><b id="hnBest">0</b>fewest possible</div>
    <div class="pen"><b id="hnPen">+0s</b>penalty</div>
  </div>
  <div class="board" id="hnBoard"><div class="base"></div></div>
  <div class="msg" id="hnMsg">Tap a peg to lift its top disc.</div>
  <button class="tool" id="hnQuit" style="width:100%;margin-top:10px">🚪 Quit this game</button>
  <p class="hint center">Closed the page by mistake? Reopen it and your puzzle, moves and clock are still here.</p>`;
  document.getElementById('game').parentNode.insertBefore(sec, document.getElementById('result'));
})();

let hn = null;
const HN_NAMES = ['A', 'B', 'C', 'D'];

function hnDiscColor(i, n) { return 'hsl(' + Math.round(i * 300 / Math.max(1, n - 1)) + ',78%,55%)'; }

function setupHanoi(r) {
  $('hnQuit').textContent = quitLabel(); $('hnQuit').onclick = hnQuitClick;
  curGame = 'hanoi'; lastLevel = r.level; curToken = r.token;
  const sp = r.hanoi;
  hn = { token: r.token, level: r.level, sp, state: Hanoi.start(sp), log: [], busy: false, sel: -1, pen: r.penaltySec == null ? 2 : r.penaltySec,
    anchor: Date.now() - r.elapsedSec * 1000, discs: [], pegs: [] };
  const saved = store.get('contest_game');
  if (saved && saved.game === 'hanoi' && saved.token === r.token && Array.isArray(saved.log)) {
    saved.log.forEach(m => { if (!Hanoi.problem(sp, hn.state, m[0], m[1])) { hn.state[Hanoi.top(hn.state, m[0])] = m[1]; hn.log.push(m); } });
  }
  const board = $('hnBoard');
  board.querySelectorAll('.peg').forEach(x => x.remove());
  const pw = Math.floor((board.clientWidth || 340) / sp.pegs) - 8, maxW = Math.max(60, pw - 6);
  for (let k = 0; k < sp.pegs; k++) {
    const b = el('button', 'peg' + (k === sp.to ? ' goal' : '')); b.type = 'button';
    b.style.minHeight = (sp.n * 24 + 70) + 'px';
    b.appendChild(el('span', 'tag', k === sp.to ? 'GOAL ' + HN_NAMES[k] : k === sp.from ? 'START ' + HN_NAMES[k] : HN_NAMES[k]));
    b.onclick = () => hnTap(k);
    board.insertBefore(b, board.querySelector('.base'));
    hn.pegs.push(b);
  }
  for (let d = 0; d < sp.n; d++) {
    const x = el('div', 'disc'); x.style.width = Math.round(28 + (maxW - 28) * d / Math.max(1, sp.n - 1)) + 'px'; x.style.background = hnDiscColor(d, sp.n);
    hn.discs.push(x);
  }
  $('hnLevel').textContent = GAMEINFO.hanoi.icon + ' ' + LV[r.level].label;
  $('hnRules').innerHTML = '<b>Move the whole tower from peg ' + HN_NAMES[sp.from] + ' to peg ' + HN_NAMES[sp.to] + '.</b> Move one disc at a time, always the top one. A bigger disc can never sit on a smaller one. ' + sp.n + ' discs, ' + sp.pegs + ' pegs.';
  $('hnBest').textContent = sp.best;
  hnMsg('Tap a peg to lift its top disc.');
  if (r.demo) { hn.demo = true; $('hnTimer').textContent = 'Answer'; }
  hnDraw(); hnStats(); hnPersist();
  show('hn');
  if (!r.demo) startTimer('hnTimer', () => hn.anchor - hnExtra() * hn.pen * 1000);
}

function hnExtra() { return Math.max(0, hn.log.length - hn.sp.best); }
function hnPersist() { if (hn.demo) return; store.set('contest_game', { game: 'hanoi', token: hn.token, level: hn.level, log: hn.log }); }
function hnStats() { $('hnMoves').textContent = hn.log.length; $('hnPen').textContent = '+' + (hnExtra() * hn.pen) + 's'; }
function hnMsg(t, cls) { const m = $('hnMsg'); m.textContent = t; m.className = 'msg' + (cls ? ' ' + cls : ''); }

// Put every disc on its peg (smallest on top) and slide each one from where it was
function hnDraw(lifted) {
  const before = hn.discs.map(d => d.getBoundingClientRect());
  hn.pegs.forEach(p => { p.querySelectorAll('.disc').forEach(d => d.remove()); });
  for (let k = 0; k < hn.sp.pegs; k++)
    for (let d = hn.sp.n - 1; d >= 0; d--) if (hn.state[d] === k) hn.pegs[k].insertBefore(hn.discs[d], hn.pegs[k].querySelector('.tag'));
  hn.discs.forEach((d, i) => {
    d.classList.remove('lift');
    const a = before[i], b = d.getBoundingClientRect();
    if (a && (a.width || a.height) && lifted !== 'instant' && d.animate) {
      const dx = a.left - b.left, dy = a.top - b.top;
      if (Math.abs(dx) + Math.abs(dy) > 2) d.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)', zIndex: 5 }, { transform: 'none', zIndex: 5 }], { duration: 260, easing: 'ease-out' });
    }
  });
  hn.pegs.forEach((p, k) => p.classList.toggle('sel', k === hn.sel));
  if (hn.sel >= 0) { const t = Hanoi.top(hn.state, hn.sel); if (t >= 0) hn.discs[t].classList.add('lift'); }
}

async function hnTap(k) {
  if (!hn || hn.busy) return;
  const sp = hn.sp;
  if (hn.sel < 0) {
    if (Hanoi.top(hn.state, k) < 0) { hnMsg('That peg is empty.', 'bad'); shake('hnBoard'); return; }
    sfx('tap'); hn.sel = k; hnDraw('instant'); hnMsg('Now tap the peg to drop it on.'); return;
  }
  if (hn.sel === k) { hn.sel = -1; hnDraw('instant'); hnMsg('Tap a peg to lift its top disc.'); return; }
  const why = Hanoi.problem(sp, hn.state, hn.sel, k);
  if (why) { hnMsg(why, 'bad'); hn.pegs[k].classList.remove('nope'); void hn.pegs[k].offsetWidth; hn.pegs[k].classList.add('nope'); sfx('bad'); return; }
  const m = [hn.sel, k];
  sfx('place'); hn.state[Hanoi.top(hn.state, hn.sel)] = k; hn.log.push(m); hn.sel = -1;
  hnDraw(); hnStats(); hnPersist();
  if (Hanoi.isDone(sp, hn.state)) { await hnFinish(); return; }
  hnMsg(hn.log.length > sp.best ? 'Extra moves cost ' + hn.pen + ' seconds each.' : 'Tap a peg to lift its top disc.');
}

async function hnFinish() {
  if (hn.demo) { hnMsg('Done in ' + hn.log.length + ' moves, the fewest possible.', 'good'); sfx('win'); return; }
  hn.busy = true;
  hnMsg('Tower complete! Checking your answer…', 'good');
  const r = await api('hanoiFinish', { token: hn.token, log: hn.log });
  if (!r.ok) {
    hnMsg(r.error || 'Could not send your answer.', 'bad');
    if (r.ended) { stopTimer(); store.del('contest_game'); hn = null; refreshMenu(); return; }
    setTimeout(() => { if (hn) hnFinish(); }, 3000); return;
  }
  if (!r.correct) { hnMsg(r.error || 'The server could not confirm this solution.', 'bad'); hn.busy = false; return; }
  stopTimer(); store.del('contest_game'); hn = null;
  showResult(r);
}

function hnQuitClick() {
  if (!hn) return;
  if (hn.demo) { ansDone(); return; }
  if (hn.busy) return;
  confirmBox('Quit this puzzle?', quitText(), 'Quit game', async () => {
    hn.busy = true;
    const r = await api('quit', { token: hn.token });
    hn.busy = false;
    if (!r.ok) { toast(r.error, 4500); return; }
    stopTimer(); store.del('contest_game'); hn = null;
    if (r.answer) { sfx('lose'); await openAnswer(r.answer); return; } sfx('lose'); toast(CFG.attempts > 1 ? 'Game recorded as lost. You can start again.' : 'Game recorded as lost. Choose another level or game.', 4000);
    refreshMenu(CFG.attempts > 1);
  });
}

// Shows the shortest solution on the real board
async function hanoiShowAnswer(a) {
  setupHanoi({ token: 'demo', level: lastLevel, hanoi: a.hanoi, elapsedSec: 0, penaltySec: 0, demo: true });
  $('hnQuit').textContent = 'Done';
  hnMsg('Watch one shortest solution (' + a.path.length + ' moves).');
  const mine = hn, gap = a.path.length > 40 ? 230 : 420;
  await sleep(1000);
  for (const m of a.path) {
    if (hn !== mine) return;
    hnTap(m[0]); await sleep(gap); if (hn !== mine) return;
    hnTap(m[1]); await sleep(gap);
  }
}
