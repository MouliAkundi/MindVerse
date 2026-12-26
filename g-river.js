/* River Crossing - loaded on demand by index.html (needs river-core.js, which index.html loads first).
 * The phone checks every crossing with the same rules as the server; the server replays the whole log at the end.
 * The two banks sit top (start) and bottom (goal); the boat slides between them. */

(function () {
  if (document.getElementById('rvStyle')) return;
  const st = document.createElement('style'); st.id = 'rvStyle';
  st.textContent = `
#rv .rvrules{background:#fff;border-radius:14px;padding:10px 12px;font-size:13px;line-height:1.45;margin:6px 0 8px;box-shadow:0 1px 4px rgba(0,0,0,.08)}
#rv .rvrules b{color:var(--p)}
#rv .rvstats{display:flex;gap:8px;margin:0 0 8px}
#rv .rvstats div{flex:1;background:#fff;border-radius:12px;padding:6px 4px;text-align:center;font-size:11px;color:var(--mut);box-shadow:0 1px 3px rgba(0,0,0,.08)}
#rv .rvstats b{display:block;font-size:17px;color:var(--ink);font-variant-numeric:tabular-nums}
#rv .rvstats .pen b{color:var(--err)}
#rv .scene{border-radius:20px;overflow:hidden;box-shadow:0 4px 14px rgba(0,0,0,.18);background:#58b6e8}
#rv .bank{position:relative;min-height:92px;padding:22px 8px 8px;display:flex;flex-wrap:wrap;gap:6px;justify-content:center;align-content:center;
  background:repeating-linear-gradient(90deg,#8bd36b 0 14px,#83cc63 14px 28px)}
#rv .bank.goal{background:repeating-linear-gradient(90deg,#f0d78a 0 14px,#ebcf7d 14px 28px)}
#rv .bank .lab{position:absolute;top:4px;left:10px;font-size:11px;font-weight:800;color:rgba(0,0,0,.45);letter-spacing:.04em}
#rv .bank.bad{animation:rvbad .5s 3;box-shadow:inset 0 0 0 4px var(--err)}
@keyframes rvbad{50%{filter:brightness(.7) saturate(1.8)}}
#rv .water{position:relative;height:128px;background:linear-gradient(#4aa8e4,#2f86c9);overflow:hidden}
#rv .water:before,#rv .water:after{content:"";position:absolute;left:-20%;right:-20%;height:10px;border-radius:50%;background:rgba(255,255,255,.18);animation:rvwave 5s linear infinite}
#rv .water:before{top:38px}#rv .water:after{top:86px;animation-duration:7s;animation-direction:reverse}
@keyframes rvwave{from{transform:translateX(-30px)}to{transform:translateX(30px)}}
#rv .boat{position:absolute;left:50%;top:8px;transform:translate(-50%,0);transition:top 1.15s cubic-bezier(.45,.05,.35,1);min-width:96px;padding:6px 8px 12px;
  background:#9a5b2e;border-radius:10px 10px 30px 30px;display:flex;gap:6px;justify-content:center;align-items:center;min-height:62px;
  box-shadow:0 5px 0 #6b3d1c,0 8px 10px rgba(0,0,0,.25);border:2px solid #c98a55}
#rv .boat.at1{top:calc(100% - 78px)}
#rv .boat .seat{width:54px;height:54px;border-radius:12px;border:2px dashed rgba(255,255,255,.45);display:flex;align-items:center;justify-content:center;flex:none}
#rv .boat.shake{animation:shake .45s}
#rv .tok{width:54px;height:54px;border-radius:14px;border:3px solid var(--tc,#fff);background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;
  font-family:inherit;padding:0;position:relative;box-shadow:0 2px 4px rgba(0,0,0,.25);cursor:pointer;flex:none;touch-action:manipulation}
#rv .tok .em{font-size:25px;line-height:1}
#rv .tok .nm{font-size:8.5px;font-weight:800;color:var(--ink);line-height:1.05;margin-top:2px;max-width:48px;text-align:center;overflow:hidden;white-space:nowrap;text-overflow:clip}
#rv .tok .bg{position:absolute;top:-7px;right:-7px;background:var(--tc);color:#fff;border-radius:50%;width:18px;height:18px;font-size:10px;font-weight:900;display:flex;align-items:center;justify-content:center;border:2px solid #fff}
#rv .tok.off{opacity:.55;filter:grayscale(.4)}
#rv .tok:active{transform:scale(.94)}
#rv .msg{min-height:44px;margin:8px 0 0;padding:10px 12px;border-radius:12px;font-size:14px;font-weight:700;text-align:center;background:#fff;color:var(--ink);box-shadow:0 1px 4px rgba(0,0,0,.08)}
#rv .msg.bad{background:#fee2e2;color:#991b1b}
#rv .msg.good{background:#dcfce7;color:#166534}
#rv .gobtn{margin-top:10px}
`;
  document.head.appendChild(st);
  const sec = document.createElement('section'); sec.id = 'rv'; sec.className = 'screen';
  sec.innerHTML = `
  <div class="topbar"><span class="chip" id="rvLevel"></span><span class="timer" id="rvTimer">00:00</span></div>
  <div class="rvrules" id="rvRules"></div>
  <div class="rvstats">
    <div><b id="rvMoves">0</b>crossings</div>
    <div><b id="rvBest">0</b>fewest possible</div>
    <div class="pen"><b id="rvPen">+0s</b>penalty</div>
  </div>
  <div class="scene">
    <div class="bank" id="rvB0"><span class="lab">START BANK</span></div>
    <div class="water" id="rvWater"><div class="boat" id="rvBoat"></div></div>
    <div class="bank goal" id="rvB1"><span class="lab">GOAL BANK</span></div>
  </div>
  <div class="msg" id="rvMsg">Tap a traveller on the boat's bank to load the boat.</div>
  <button class="btn gobtn" id="rvGo">⛵ Go across</button>
  <button class="tool" id="rvQuit" style="width:100%;margin-top:10px">🚪 Quit this game</button>
  <p class="hint center">Everyone must reach the goal bank. Closed the page by mistake? Reopen it and your puzzle and clock are still here.</p>`;
  document.getElementById('game').parentNode.insertBefore(sec, document.getElementById('result'));
})();

let rv = null;

function rvRulesText(sp) {
  const P = River.people(sp);
  const boat = 'The boat holds ' + sp.cap + '.';
  if (sp.kind === 'farm') {
    const t = sp.theme;
    return '<b>Get all four across.</b> Only the ' + t.rower[0] + ' can row. ' + boat + ' Never leave the ' + t.pred[0] + ' alone with the ' + t.prey[0] + ', or the ' + t.prey[0] + ' alone with the ' + t.plant[0] + '.';
  }
  if (sp.kind === 'graph') {
    const pairs = sp.rules.map(r => 'the ' + sp.items[r[0]][0] + ' with the ' + sp.items[r[1]][0]).join(', ');
    return '<b>Get all ' + P.length + ' across.</b> Only the ' + sp.items[0][0] + ' can row. ' + boat + ' Never leave ' + pairs + ' on a bank without the ' + sp.items[0][0] + '. They would eat!';
  }
  if (sp.kind === 'family') {
    return '<b>Get all 8 across.</b> Only the Father, Mother and Police officer can row. ' + boat + ' Never leave the Father with the girls without the Mother, or the Mother with the sons without the Father, or the Thief with anyone without the Police officer.';
  }
  if (sp.kind === 'mc') {
    return '<b>Get all ' + P.length + ' across.</b> Anyone can row. ' + boat + ' On either bank, if there is at least one ' + sp.theme.a[0] + ', the ' + sp.theme.b[0] + 's must never outnumber them.';
  }
  return '<b>Get all ' + P.length + ' across.</b> Anyone can row. ' + boat + ' A wife can never be with another husband unless her own husband is there too.';
}

function rvColor(p, sp) {
  if (sp.kind === 'farm') return ['#ffd166', '#ef476f', '#06d6a0', '#118ab2'][p.id];
  if (sp.kind === 'graph') return ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#8d6cf0'][p.id % 5];
  if (sp.kind === 'family') return { father: '#2563eb', mother: '#db2777', police: '#0d9488', thief: '#374151', son: '#f59e0b', girl: '#a855f7' }[p.role];
  if (sp.kind === 'mc') return p.role === 'a' ? '#2563eb' : '#dc2626';
  return ['#7c3aed', '#db2777', '#ea580c', '#0d9488', '#4d7c0f'][p.couple % 5];
}

function setupRiver(r) {
  $('rvQuit').textContent = quitLabel(); $('rvQuit').onclick = rvQuitClick; $('rvGo').style.display = '';
  curGame = 'river'; lastLevel = r.level; curToken = r.token;
  const sp = r.river, P = River.people(sp);
  rv = { token: r.token, level: r.level, sp, P, full: River.fullMask(sp), mask: 0, side: 0, boat: [], log: [], legal: 0, mistakes: 0,
    busy: false, pen: r.penaltySec || CFG.riverPenalty || 10, anchor: Date.now() - r.elapsedSec * 1000, toks: {} };
  const saved = store.get('contest_game');
  if (saved && saved.game === 'river' && saved.token === r.token && Array.isArray(saved.log)) { // rebuild the position from the saved log
    saved.log.forEach(ids => {
      const x = River.step(sp, rv.mask, rv.side, ids); rv.log.push(ids);
      if (x.ok) { rv.mask = x.mask; rv.side = x.side; rv.legal++; } else rv.mistakes++;
    });
  }
  P.forEach(p => {
    const b = el('button', 'tok'); b.type = 'button'; b.style.setProperty('--tc', rvColor(p, sp));
    b.appendChild(el('span', 'em', p.emoji));
    b.appendChild(el('span', 'nm', p.name));
    if (p.tag) b.appendChild(el('span', 'bg', p.tag));
    b.onclick = () => rvTap(p.id);
    rv.toks[p.id] = b;
  });
  document.querySelectorAll('#rv .tok').forEach(t => t.remove()); // drop travellers left from a previous puzzle
  $('rvLevel').textContent = GAMEINFO.river.icon + ' ' + LV[r.level].label;
  $('rvRules').innerHTML = rvRulesText(sp);
  $('rvBest').textContent = sp.best;
  $('rvGo').disabled = false; $('rvGo').textContent = '\u26F5 Go across'; $('rvGo').onclick = rvGo;
  rvMsg('Tap a traveller on the boat\u2019s bank to load the boat.');
  rvLayout();
  rvStats();
  if (r.demo) { rv.demo = true; $('rvTimer').textContent = 'Answer'; $('rvMoves').textContent = '0'; }
  else rvPersist();
  show('rv');
  if (!r.demo) startTimer('rvTimer', () => rv.anchor - rvPenalty() * 1000);
}

function rvPenalty() { return rv.pen * (rv.mistakes + Math.max(0, rv.legal - rv.sp.best)); }
function rvPersist() {
  if (rv.demo) return;
  store.set('contest_game', { game: 'river', token: rv.token, level: rv.level, log: rv.log }); }
function rvStats() {
  $('rvMoves').textContent = rv.legal; $('rvPen').textContent = '+' + rvPenalty() + 's';
}
function rvMsg(t, cls) { const m = $('rvMsg'); m.textContent = t; m.className = 'msg' + (cls ? ' ' + cls : ''); }

// Put every traveller where the state says, sliding them from where they were (FLIP animation)
function rvLayout(mask, side, boat, instant) {
  if (mask === undefined) { mask = rv.mask; side = rv.side; boat = rv.boat; }
  const before = {};
  if (!instant) rv.P.forEach(p => { before[p.id] = rv.toks[p.id].getBoundingClientRect(); });
  const bank = [$('rvB0'), $('rvB1')], bt = $('rvBoat');
  bt.innerHTML = '';
  rv.P.forEach(p => {
    if (boat.indexOf(p.id) >= 0) return;
    bank[(mask >> p.id) & 1].appendChild(rv.toks[p.id]);
  });
  for (let i = 0; i < rv.sp.cap; i++) {
    const seat = el('div', 'seat'); const id = boat[i];
    if (id !== undefined) seat.appendChild(rv.toks[id]);
    bt.appendChild(seat);
  }
  bt.classList.toggle('at1', side === 1);
  rv.P.forEach(p => {
    const t = rv.toks[p.id], inBoat = boat.indexOf(p.id) >= 0, onSide = inBoat || ((mask >> p.id) & 1) === side;
    t.classList.toggle('off', !onSide);
    if (instant) return;
    const a = before[p.id], b = t.getBoundingClientRect();
    if (!a || (!a.width && !a.height)) return;
    const dx = a.left - b.left, dy = a.top - b.top;
    if (Math.abs(dx) + Math.abs(dy) > 2 && t.animate) t.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)', zIndex: 5 }, { transform: 'none', zIndex: 5 }], { duration: 380, easing: 'ease-out' });
  });
}

function rvTap(id) {
  if (!rv || rv.busy) return;
  const i = rv.boat.indexOf(id);
  if (i >= 0) { rv.boat.splice(i, 1); rvLayout(); rvMsg(rv.boat.length ? 'Ready? Tap Go across.' : 'The boat is empty.'); return; }
  if (((rv.mask >> id) & 1) !== rv.side) { rvMsg('The boat is on the other bank. Load travellers from the bank where the boat is.', 'bad'); return; }
  if (rv.boat.length >= rv.sp.cap) { rvMsg('The boat holds only ' + rv.sp.cap + '.', 'bad'); return; }
  sfx('tap'); rv.boat.push(id); rvLayout(); rvMsg('Ready? Tap Go across.');
}

async function rvGo() {
  if (!rv || rv.busy) return;
  const ids = rv.boat.slice(), sp = rv.sp;
  if (!ids.length) { rvMsg('Put someone in the boat first.', 'bad'); shake('rvBoat'); return; }
  const x = River.step(sp, rv.mask, rv.side, ids);
  if (!x.ok && x.why !== 'rule') { rvMsg(x.message, 'bad'); shake('rvBoat'); return; }
  rv.busy = true; $('rvGo').disabled = true;
  const bt = $('rvBoat'), from = rv.side, to = 1 - from;
  rvMsg('Crossing…');
  bt.classList.toggle('at1', to === 1); sfx('splash');
  await sleep(1250);
  if (x.ok) {
    rv.mask = x.mask; rv.side = x.side; rv.boat = []; rv.legal++; rv.log.push(ids);
    rvLayout(); rvStats(); rvPersist();
    if (rv.mask === rv.full && rv.side === 1) { await rvFinish(); return; }
    sfx('good'); rvMsg('Safe! Now plan the next crossing.', 'good');
  } else {
    // show the disaster on the bank where it happens, then put everyone back
    rvLayout(x.mask, x.side, []);
    const full = rv.full, ban = [$('rvB0'), $('rvB1')];
    ban.forEach(b => b.classList.remove('bad'));
    ban.forEach((b, k) => { if (River.bankProblem(sp, k === 0 ? (~x.mask) & full : x.mask & full)) b.classList.add('bad'); });
    rv.log.push(ids); rv.mistakes++;
    rvStats(); rvPersist();
    sfx('bad'); rvMsg('\u26A0\uFE0F ' + x.message + ' That move is undone (+' + rv.pen + 's).', 'bad');
    await sleep(2300);
    ban.forEach(b => b.classList.remove('bad'));
    rvLayout(rv.mask, to, ids);          // everyone back aboard
    await sleep(350);
    bt.classList.toggle('at1', from === 1);
    await sleep(1250);
    rv.boat = [];
    rvLayout(rv.mask, from, []);
    rvMsg('Try a different crossing.');
  }
  rv.busy = false; $('rvGo').disabled = false;
}

async function rvFinish() {
  if (rv.demo) { rvMsg('Everyone is across in ' + rv.legal + ' crossings, the fewest possible.', 'good'); sfx('win'); rv.busy = false; return; }
  rvMsg('Everyone is across! Checking your answer…', 'good');
  const r = await api('riverFinish', { token: rv.token, log: rv.log });
  if (!r.ok) { rvMsg(r.error || 'Could not send your answer.', 'bad'); if (r.ended) { stopTimer(); store.del('contest_game'); rv = null; refreshMenu(); return; } rv.busy = false; $('rvGo').textContent = 'Send my answer again'; $('rvGo').disabled = false; $('rvGo').onclick = rvFinish; return; }
  if (!r.correct) { rvMsg(r.error || 'The server could not confirm this solution.', 'bad'); rv.busy = false; return; }
  stopTimer(); store.del('contest_game'); rv = null;
  showResult(r);
}

$('rvGo').onclick = rvGo;
function rvQuitClick() {
  if (!rv) return;
  if (rv.demo) { ansDone(); return; }
  if (rv.busy) return;
  confirmBox('Quit this puzzle?', quitText(), 'Quit game', async () => {
    rv.busy = true;
    const r = await api('quit', { token: rv.token });
    rv.busy = false;
    if (!r.ok) { toast(r.error, 4500); return; }
    stopTimer(); store.del('contest_game'); rv = null;
    if (r.answer) { sfx('lose'); await openAnswer(r.answer); return; } sfx('lose'); toast(CFG.attempts > 1 ? 'Game recorded as lost. You can start again.' : 'Game recorded as lost. Choose another level or game.', 4000);
    refreshMenu(CFG.attempts > 1);
  });
}

// Shows the shortest solution on the real boat screen
async function riverShowAnswer(a) {
  setupRiver({ token: 'demo', level: lastLevel, river: a.river, elapsedSec: 0, penaltySec: 0, demo: true });
  $('rvGo').style.display = 'none'; $('rvQuit').textContent = 'Done';
  rvMsg('Watch one shortest solution (' + a.path.length + ' crossings).');
  const mine = rv;
  await sleep(1200);
  for (const ids of a.path) {
    if (rv !== mine) return;
    mine.boat = []; ids.forEach(id => rvTap(id));
    await sleep(900); if (rv !== mine) return;
    await rvGo(); await sleep(600);
  }
}
