/* Tower of Hanoi rules, solver and puzzle maker.
 * One file, two homes: the browser (hanoi-core.js) and Apps Script (HanoiCore.gs). Keep both identical.
 * spec = { pegs: 3|4, n: discs, from: 0..pegs-1, to: 0..pegs-1 }. Disc 0 is the smallest.
 * A move is [fromPeg, toPeg]. A state is an array with the peg of each disc.
 */
var Hanoi = (function () {
  function start(spec) { var s = [], i; for (i = 0; i < spec.n; i++) s.push(spec.from); return s; }
  function top(state, peg) { for (var i = 0; i < state.length; i++) if (state[i] === peg) return i; return -1; } // smallest disc on a peg

  // Returns null if the move is legal, else a message
  function problem(spec, state, f, t) {
    if (f !== (f | 0) || t !== (t | 0) || f < 0 || t < 0 || f >= spec.pegs || t >= spec.pegs) return 'Unknown peg.';
    if (f === t) return 'Pick a different peg.';
    var d = top(state, f);
    if (d < 0) return 'That peg is empty.';
    var u = top(state, t);
    if (u >= 0 && u < d) return 'A bigger disc cannot go on a smaller one.';
    return null;
  }

  function isDone(spec, state) { for (var i = 0; i < state.length; i++) if (state[i] !== spec.to) return false; return true; }

  // Fewest possible moves (breadth-first search; at most 4 pegs x 9 discs = 262,144 states)
  function best(spec) {
    var p = spec.pegs, n = spec.n, size = Math.pow(p, n), pow = [], i;
    for (i = 0; i < n; i++) pow.push(Math.pow(p, i));
    var goal = 0, init = 0;
    for (i = 0; i < n; i++) { goal += spec.to * pow[i]; init += spec.from * pow[i]; }
    if (goal === init) return 0;
    var dist = new Int16Array(size).fill(-1), q = new Int32Array(size), h = 0, tl = 0;
    dist[init] = 0; q[tl++] = init;
    while (h < tl) {
      var cur = q[h++], tops = [], seen = 0, d, c = cur;
      var pegOf = [];
      for (d = 0; d < n; d++) { pegOf.push(c % p); c = (c - pegOf[d]) / p; }
      var topDisc = []; for (i = 0; i < p; i++) topDisc.push(-1);
      for (d = n - 1; d >= 0; d--) topDisc[pegOf[d]] = d; // smallest disc wins
      for (var f = 0; f < p; f++) {
        var dd = topDisc[f]; if (dd < 0) continue;
        for (var t = 0; t < p; t++) {
          if (t === f) continue;
          if (topDisc[t] >= 0 && topDisc[t] < dd) continue;
          var nx = cur + (t - f) * pow[dd];
          if (dist[nx] < 0) { dist[nx] = dist[cur] + 1; if (nx === goal) return dist[nx]; q[tl++] = nx; }
        }
      }
    }
    return -1;
  }

  // One shortest solution as a list of [from,to] moves (used to show the answer after a quit)
  function solve(spec) {
    var p = spec.pegs, n = spec.n, size = Math.pow(p, n), pow = [], i;
    for (i = 0; i < n; i++) pow.push(Math.pow(p, i));
    var goal = 0, init = 0;
    for (i = 0; i < n; i++) { goal += spec.to * pow[i]; init += spec.from * pow[i]; }
    var from = new Int32Array(size).fill(-2), mv = new Int8Array(size * 2), q = new Int32Array(size), h = 0, tl = 0;
    from[init] = -1; q[tl++] = init;
    while (h < tl && from[goal] === -2) {
      var cur = q[h++], c = cur, pegOf = [], d;
      for (d = 0; d < n; d++) { pegOf.push(c % p); c = (c - pegOf[d]) / p; }
      var topDisc = []; for (i = 0; i < p; i++) topDisc.push(-1);
      for (d = n - 1; d >= 0; d--) topDisc[pegOf[d]] = d;
      for (var f = 0; f < p; f++) {
        var dd = topDisc[f]; if (dd < 0) continue;
        for (var t = 0; t < p; t++) {
          if (t === f || (topDisc[t] >= 0 && topDisc[t] < dd)) continue;
          var nx = cur + (t - f) * pow[dd];
          if (from[nx] === -2) { from[nx] = cur; mv[nx * 2] = f; mv[nx * 2 + 1] = t; q[tl++] = nx; }
        }
      }
    }
    var path = [], k = goal;
    if (from[goal] === -2) return [];
    while (from[k] !== -1) { path.push([mv[k * 2], mv[k * 2 + 1]]); k = from[k]; }
    return path.reverse();
  }

  // moves: [[from,to],...]. Replays from the start. Returns {done, moves, illegal:'message or empty'}
  function replay(spec, log) {
    var s = start(spec), i, n = 0;
    if (!Array.isArray(log) || log.length > 3000) return { done: false, moves: 0, illegal: 'No valid move list.' };
    for (i = 0; i < log.length; i++) {
      var m = log[i];
      if (!Array.isArray(m) || m.length !== 2) return { done: false, moves: n, illegal: 'Bad move ' + (i + 1) + '.' };
      var why = problem(spec, s, m[0], m[1]);
      if (why) return { done: false, moves: n, illegal: 'Move ' + (i + 1) + ': ' + why };
      s[top(s, m[0])] = m[1]; n++;
      if (isDone(spec, s)) return { done: true, moves: n, illegal: '' };
    }
    return { done: false, moves: n, illegal: '' };
  }

  function pick(arr, rnd) { return arr[Math.floor(rnd() * arr.length) % arr.length]; }

  function makeSpec(level, rnd) {
    rnd = rnd || Math.random;
    var spec;
    if (level === 'easy') spec = { pegs: 3, n: pick([3, 4], rnd) };
    else if (level === 'moderate') spec = { pegs: 3, n: pick([5, 6], rnd) };
    else spec = pick([{ pegs: 3, n: 7 }, { pegs: 4, n: 8 }, { pegs: 4, n: 9 }], rnd);
    spec.from = Math.floor(rnd() * spec.pegs) % spec.pegs;
    do { spec.to = Math.floor(rnd() * spec.pegs) % spec.pegs; } while (spec.to === spec.from);
    spec.best = best(spec);
    return spec;
  }

  return { start: start, top: top, problem: problem, isDone: isDone, best: best, solve: solve, replay: replay, makeSpec: makeSpec };
})();
if (typeof module !== 'undefined') module.exports = Hanoi;
