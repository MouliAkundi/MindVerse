/* Chess puzzles and chess vs computer (needs chess-core.js) - loaded on demand by index.html. Keep it in the same folder as index.html. */
const GLYPH = ['', '♟', '♞', '♝', '♜', '♛', '♚'].map(g => g ? g + '\uFE0E' : '');

function buildChessBoard() {
  const b = $('cboard'); b.innerHTML = '';
  for (let v = 0; v < 64; v++) {
    const d = el('button', 'sq'); d.type = 'button';
    d.onclick = () => onSq(cg.flip ? 63 - v : v);
    b.appendChild(d);
  }
}

function setupChess(r) {
  curGame = r.game; lastLevel = r.level; curToken = r.token;
  const isVs = r.game === 'vs';
  const fen = isVs ? Chess.START_FEN : r.fen;
  cg = { game: r.game, token: r.token, level: r.level, fen, pos: Chess.fromFen(fen), flip: false, sel: -1, targets: [], last: null,
    moves: [], replies: [], busy: false, over: false, anchor: Date.now() - r.elapsedSec * 1000, maxMoves: r.maxMoves || 0,
    seed: Chess.seedFromString(r.token), wrong: 0, pending: null, goal: r.goal || '' };
  cg.color = cg.pos.turn; cg.flip = cg.color < 0;
  const saved = store.get('contest_game');
  if (saved && saved.game === r.game && saved.token === r.token && Array.isArray(saved.moves)) {
    try { // replay what this student already played
      for (let i = 0; i < saved.moves.length; i++) {
        const m = Chess.findMove(cg.pos, saved.moves[i]); if (!m) throw 0;
        cg.pos.make(m); cg.moves.push(saved.moves[i]);
        const rp = saved.replies[i], rm = rp ? Chess.findMove(cg.pos, rp) : 0; if (!rm) throw 0;
        cg.pos.make(rm); cg.replies.push(rp); cg.last = [rm & 63, (rm >> 6) & 63];
      }
      cg.wrong = saved.wrong || 0;
    } catch (e) { cg.pos = Chess.fromFen(fen); cg.moves = []; cg.replies = []; cg.last = null; }
  }
  buildChessBoard();
  $('cLevel').textContent = GAMEINFO[r.game].icon + ' ' + LV[r.level].label;
  $('cInfo').textContent = isVs ? 'You are White · checkmate within ' + cg.maxMoves + ' moves'
    : (cg.color > 0 ? 'White' : 'Black') + ' to play · ' + cg.goal;
  $('cReset').style.display = isVs ? 'none' : 'block';
  $('cResign').style.display = isVs ? 'block' : 'none';
  $('cQuit').style.display = (!isVs && CFG.reveal) ? 'block' : 'none'; $('cQuit').textContent = '🚪 Quit and show the answer';
  $('btnVsRetry').style.display = 'none';
  $('cHint').textContent = isVs ? 'Tap a piece, then tap where it should go. The clock keeps running if you close the page.'
    : 'Tap a piece, then its destination. A wrong move adds ' + CFG.penalty + ' seconds to your time.';
  setChessStatus();
  renderChess();
  show('chess');
  if (r.demo) { cg.demo = true; cg.over = true; $('cTimer').textContent = 'Answer'; $('cReset').style.display = 'none'; $('cResign').style.display = 'none'; $('cQuit').style.display = 'block'; $('cQuit').textContent = 'Done'; $('cHint').textContent = ''; }
  else startTimer('cTimer', () => cg.anchor);
}

function setChessStatus(msg) {
  if (msg) { $('cStatus').textContent = msg; return; }
  let t = cg.pos.inCheck() ? 'Check! ' : '';
  if (cg.game === 'vs') t += 'Your move · move ' + (cg.moves.length + 1) + ' of ' + cg.maxMoves;
  else t += 'Your move' + (cg.wrong ? ' · penalty so far +' + (cg.wrong * CFG.penalty) + 's' : '');
  $('cStatus').textContent = t;
}

function renderChess() {
  const sqs = $('cboard').children, pos = cg.pos;
  const tgt = {}; cg.targets.forEach(m => { tgt[(m >> 6) & 63] = true; });
  const kingSq = pos.inCheck() ? pos.ksq[pos.turn > 0 ? 0 : 1] : -1;
  for (let v = 0; v < 64; v++) {
    const s = cg.flip ? 63 - v : v, f = s & 7, rk = s >> 3, p = pos.b[s];
    const d = sqs[v];
    let cls = 'sq ' + (((f + rk) & 1) === 0 ? 'l' : 'd');
    if (cg.last && (cg.last[0] === s || cg.last[1] === s)) cls += ' last';
    if (s === kingSq) cls += ' chk';
    if (s === cg.sel) cls += ' sel';
    if (tgt[s] && p) cls += ' cap';
    d.className = cls;
    let h = '';
    if (p) h += '<span class="pc ' + (p > 0 ? 'w' : 'b') + '">' + GLYPH[p > 0 ? p : -p] + '</span>';
    if (tgt[s] && !p) h += '<i class="dot"></i>';
    const lastRow = cg.flip ? rk === 0 : rk === 7, firstCol = cg.flip ? f === 7 : f === 0;
    if (lastRow) h += '<span class="cf">' + 'abcdefgh'[f] + '</span>';
    if (firstCol) h += '<span class="cr">' + (8 - rk) + '</span>';
    d.innerHTML = h;
  }
}

function onSq(s) {
  if (!cg || cg.busy || cg.over) return;
  const t = cg.targets.filter(m => ((m >> 6) & 63) === s);
  if (cg.sel >= 0 && t.length) { if (t.length > 1) askPromo(t); else playMove(t[0]); return; }
  const p = cg.pos.b[s];
  if (p !== 0 && p * cg.color > 0 && cg.pos.turn === cg.color) {
    cg.sel = s; cg.targets = cg.pos.legalMoves().filter(m => (m & 63) === s);
  } else { cg.sel = -1; cg.targets = []; }
  renderChess();
}

function askPromo(moves) {
  const box = $('promoBtns'); box.innerHTML = '';
  moves.forEach(m => {
    const b = el('button'); const pt = (m >> 12) & 7;
    b.innerHTML = '<span class="pc ' + (cg.color > 0 ? 'w' : 'b') + '">' + GLYPH[pt] + '</span>';
    b.onclick = () => { $('promo').classList.remove('on'); playMove(m); };
    box.appendChild(b);
  });
  $('promo').classList.add('on');
}

function persistChess() {
  store.set('contest_game', { game: cg.game, token: cg.token, level: cg.level, moves: cg.moves, replies: cg.replies, wrong: cg.wrong });
}

async function playMove(m) {
  sfx('place'); cg.sel = -1; cg.targets = [];
  const u = Chess.uci(m), prevLast = cg.last;
  cg.pos.make(m); cg.moves.push(u); cg.last = [m & 63, (m >> 6) & 63];
  if (cg.game === 'puzzle') return puzzleStep(prevLast);
  return vsStep();
}

async function puzzleStep(prevLast) {
  cg.busy = true; setChessStatus('Checking your move…'); renderChess();
  const r = await api('chessMove', { token: cg.token, moves: cg.moves });
  const undo = () => { cg.pos.unmake(); cg.moves.pop(); cg.last = prevLast; };
  if (!r.ok) { undo(); cg.busy = false; setChessStatus(); renderChess(); toast(r.error, 4000); return; }
  if (r.status === 'wrong') {
    undo(); cg.wrong = r.wrongCount; persistChess();
    shake('cboard'); toast('Not the right move — +' + CFG.penalty + ' seconds penalty', 3500);
  } else if (r.status === 'continue') {
    renderChess(); await sleep(450);
    const rm = Chess.findMove(cg.pos, r.reply);
    cg.pos.make(rm); cg.replies.push(r.reply); cg.last = [rm & 63, (rm >> 6) & 63]; persistChess();
  } else if (r.status === 'solved') {
    cg.over = true; renderChess(); stopTimer(); store.del('contest_game');
    setChessStatus('Checkmate! ✔'); await sleep(500); showResult(r); return;
  }
  cg.busy = false; setChessStatus(); renderChess();
}

async function vsStep() {
  const st = Chess.status(cg.pos);
  renderChess();
  if (st === 'checkmate') { cg.over = true; setChessStatus('Checkmate! You win ♛'); return finishVs('win'); }
  if (st) { cg.over = true; return finishVs('draw'); }
  if (cg.moves.length >= cg.maxMoves) { cg.over = true; return finishVs('limit'); }
  cg.busy = true; setChessStatus('Computer is thinking…'); await sleep(60);
  const em = Chess.engineMove(cg.pos, cg.level, cg.seed, cg.moves.length - 1);
  await sleep(250);
  cg.pos.make(em); cg.replies.push(Chess.uci(em)); cg.last = [em & 63, (em >> 6) & 63];
  const st2 = Chess.status(cg.pos);
  renderChess();
  if (st2) { cg.over = true; return finishVs(st2 === 'checkmate' ? 'lost' : 'draw'); }
  persistChess(); cg.busy = false; setChessStatus(); renderChess();
}

async function finishVs(outcome) {
  cg.pending = outcome; cg.busy = true;
  $('btnVsRetry').style.display = 'none';
  const win = outcome === 'win';
  setChessStatus(win ? 'Checkmate! Verifying your win…' : 'Saving result…');
  const r = await api('vsFinish', { token: cg.token, outcome: win ? 'win' : 'lost', moves: cg.moves, replies: cg.replies });
  if (win) {
    if (r.ok && r.status === 'solved') { stopTimer(); store.del('contest_game'); showResult(r); return; }
    setChessStatus(r.error || 'Could not send your win.');
    $('btnVsRetry').style.display = 'block';
    return;
  }
  if (!r.ok) { setChessStatus(r.error); $('btnVsRetry').style.display = 'block'; return; }
  stopTimer(); store.del('contest_game');
  const why = { lost: 'Checkmate — the computer won this game.', draw: 'The game ended in a draw.', limit: 'You did not checkmate within ' + cg.maxMoves + ' moves.', resign: 'You resigned.' }[outcome];
  const left = r.triesLeft != null ? r.triesLeft : 0;
  if (left > 0) {
    confirmBox('Game over', why + ' You have ' + left + (left === 1 ? ' try' : ' tries') + ' left at this level.', 'Try again',
      () => startLevel('vs', cg.level, false), 'Back to menu');
    confirmBox.onCancel = refreshMenu;
  } else confirmBox('Game over', why + ' You have no tries left at this level.', 'Back to menu', refreshMenu, null);
}
$('btnVsRetry').onclick = () => finishVs(cg.pending || 'win');

$('cReset').onclick = () => {
  if (!cg || cg.game !== 'puzzle' || cg.busy || cg.over) return;
  cg.pos = Chess.fromFen(cg.fen); cg.moves = []; cg.replies = []; cg.last = null; cg.sel = -1; cg.targets = [];
  persistChess(); setChessStatus(); renderChess();
};
$('cResign').onclick = () => {
  if (!cg || cg.game !== 'vs' || cg.busy || cg.over) return;
  confirmBox('Resign this game?', 'This uses up one of your tries at this level.', 'Resign', () => { cg.over = true; finishVs('resign'); });
};

$('cQuit').onclick = () => {
  if (!cg || cg.game !== 'puzzle') return;
  if (cg.demo) { ansDone(); return; }
  if (cg.busy || cg.over) return;
  confirmBox('Quit this puzzle?', quitText(), 'Quit game', async () => {
    cg.busy = true;
    const r = await api('quit', { token: cg.token });
    if (!r.ok) { cg.busy = false; toast(r.error, 4500); return; }
    stopTimer(); store.del('contest_game'); cg = null;
    if (r.answer) { sfx('lose'); await openAnswer(r.answer); return; }
    sfx('lose'); toast('Game recorded as lost.', 4000); refreshMenu(CFG.attempts > 1);
  });
};

// Plays the winning moves on the real board
async function chessShowAnswer(a) {
  setupChess({ game: 'puzzle', token: 'demo', level: lastLevel, fen: a.fen, goal: a.goal, elapsedSec: 0, demo: true });
  const mine = cg, who = cg.color > 0 ? 'White' : 'Black';
  setChessStatus('Watch the winning moves. ' + who + ' starts.');
  await sleep(1300);
  for (let i = 0; i < a.moves.length; i++) {
    if (cg !== mine) return;
    const u = a.moves[i], m = Chess.findMove(cg.pos, u); if (!m) break;
    cg.last = [m & 63, (m >> 6) & 63]; cg.pos.make(m); sfx('place'); renderChess();
    setChessStatus((i % 2 === 0 ? 'Winning move: ' : 'Their reply: ') + u.slice(0, 2) + ' \u2192 ' + u.slice(2, 4));
    await sleep(1500);
  }
  if (cg === mine) setChessStatus('Checkmate!');
}
