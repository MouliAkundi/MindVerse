/* River crossing rules, solver and puzzle maker.
 * One file, two homes: the browser (river-core.js) and Apps Script (RiverCore.gs). Keep both identical.
 * Kinds: 'farm' (wolf, goat, cabbage), 'mc' (explorers and aliens: aliens may never outnumber explorers),
 *        'jh' (jealous couples: a wife may not be with another husband unless her own husband is there).
 * State: bit i of `mask` = person i is on the RIGHT bank. `side` = 0 boat on left, 1 boat on right. Goal: everyone right.
 */
var River = (function () {
  var FARM_THEMES = [
    { rower: ['Farmer', '\uD83E\uDDD1\u200D\uD83C\uDF3E'], pred: ['Wolf', '\uD83D\uDC3A'], prey: ['Goat', '\uD83D\uDC10'], plant: ['Cabbage', '\uD83E\uDD6C'], verb: 'ate' },
    { rower: ['Farmer', '\uD83E\uDDD1\u200D\uD83C\uDF3E'], pred: ['Fox', '\uD83E\uDD8A'], prey: ['Hen', '\uD83D\uDC14'], plant: ['Grain', '\uD83C\uDF3E'], verb: 'ate' },
    { rower: ['Ranger', '\uD83E\uDDD1\u200D\uD83D\uDE92'], pred: ['Tiger', '\uD83D\uDC2F'], prey: ['Deer', '\uD83E\uDD8C'], plant: ['Grass', '\uD83C\uDF3F'], verb: 'ate' }
  ];
  var MC_THEMES = [
    { a: ['Explorer', '\uD83E\uDDD1\u200D\uD83D\uDE80'], b: ['Alien', '\uD83D\uDC7D'] },
    { a: ['Knight', '\uD83D\uDEE1\uFE0F'], b: ['Goblin', '\uD83D\uDC7A'] },
    { a: ['Monk', '\uD83E\uDDD8'], b: ['Lion', '\uD83E\uDD81'] }
  ];

  function people(spec) {
    var p = [], i;
    if (spec.kind === 'farm') {
      var t = spec.theme;
      p.push({ id: 0, role: 'rower', name: t.rower[0], emoji: t.rower[1], rower: true });
      p.push({ id: 1, role: 'pred', name: t.pred[0], emoji: t.pred[1], rower: false });
      p.push({ id: 2, role: 'prey', name: t.prey[0], emoji: t.prey[1], rower: false });
      p.push({ id: 3, role: 'plant', name: t.plant[0], emoji: t.plant[1], rower: false });
    } else if (spec.kind === 'mc') {
      for (i = 0; i < spec.n; i++) p.push({ id: i, role: 'a', name: spec.theme.a[0] + ' ' + (i + 1), emoji: spec.theme.a[1], rower: true });
      for (i = 0; i < spec.n; i++) p.push({ id: spec.n + i, role: 'b', name: spec.theme.b[0] + ' ' + (i + 1), emoji: spec.theme.b[1], rower: true });
    } else {
      var L = 'ABCDEFG';
      for (i = 0; i < spec.n; i++) p.push({ id: i, role: 'h', couple: i, name: 'Husband ' + L[i], emoji: '\uD83D\uDC68', tag: L[i], rower: true });
      for (i = 0; i < spec.n; i++) p.push({ id: spec.n + i, role: 'w', couple: i, name: 'Wife ' + L[i], emoji: '\uD83D\uDC69', tag: L[i].toLowerCase(), rower: true });
    }
    return p;
  }

  function fullMask(spec) { return (1 << people(spec).length) - 1; }

  // Returns a message if the people on one bank break a rule, else null. `bank` is the set (bit mask) on that bank.
  function bankProblem(spec, bank) {
    var i, n;
    if (spec.kind === 'farm') {
      var t = spec.theme;
      if (bank & 1) return null; // the farmer is there
      if ((bank & 2) && (bank & 4)) return 'The ' + t.pred[0] + ' ' + t.verb + ' the ' + t.prey[0] + '!';
      if ((bank & 4) && (bank & 8)) return 'The ' + t.prey[0] + ' ' + t.verb + ' the ' + t.plant[0] + '!';
      return null;
    }
    n = spec.n;
    if (spec.kind === 'mc') {
      var a = 0, b = 0;
      for (i = 0; i < n; i++) { if (bank >> i & 1) a++; if (bank >> (n + i) & 1) b++; }
      if (a > 0 && b > a) return 'The ' + spec.theme.b[0] + 's outnumber the ' + spec.theme.a[0] + 's on that bank!';
      return null;
    }
    var anyH = false;
    for (i = 0; i < n; i++) if (bank >> i & 1) anyH = true;
    if (anyH) for (i = 0; i < n; i++) if ((bank >> (n + i) & 1) && !(bank >> i & 1)) return 'Wife ' + 'ABCDEFG'[i] + ' is with another husband and her own husband is not there!';
    return null;
  }

  // Try one crossing. ids: people in the boat. Returns {ok, mask, side} or {ok:false, why, message, mask, side} (mask/side = the state that broke the rule)
  function step(spec, mask, side, ids) {
    var P = people(spec), full = (1 << P.length) - 1, T = 0, k = 0, rower = false, i;
    if (!ids || !ids.length) return { ok: false, why: 'empty', message: 'Put someone in the boat first.' };
    for (i = 0; i < ids.length; i++) {
      var id = ids[i];
      if (id !== (id | 0) || id < 0 || id >= P.length) return { ok: false, why: 'bad', message: 'Unknown passenger.' };
      if ((T >> id) & 1) return { ok: false, why: 'bad', message: 'Duplicate passenger.' };
      if (((mask >> id) & 1) !== side) return { ok: false, why: 'bad', message: 'That passenger is on the other bank.' };
      T |= 1 << id; k++; if (P[id].rower) rower = true;
    }
    if (k > spec.cap) return { ok: false, why: 'cap', message: 'The boat holds only ' + spec.cap + '.' };
    if (!rower) return { ok: false, why: 'rower', message: 'Someone who can row must be in the boat.' };
    var nm = mask ^ T, ns = 1 - side;
    var msg = bankProblem(spec, nm & full) || bankProblem(spec, ~nm & full);
    if (msg) return { ok: false, why: 'rule', message: msg, mask: nm, side: ns };
    return { ok: true, mask: nm, side: ns };
  }

  function solve(spec) {
    var P = people(spec), n = P.length, full = (1 << n) - 1;
    var key = function (m, s) { return m * 2 + s; };
    var prev = {}, q = [[0, 0]], head = 0; prev[key(0, 0)] = null;
    while (head < q.length) {
      var cur = q[head++], m = cur[0], s = cur[1];
      if (m === full && s === 1) {
        var path = [], k = key(m, s);
        while (prev[k]) { path.push(prev[k].ids); k = prev[k].from; }
        path.reverse();
        return { moves: path.length, path: path };
      }
      var here = []; for (var i = 0; i < n; i++) if (((m >> i) & 1) === s) here.push(i);
      var L = here.length;
      for (var sub = 1; sub < (1 << L); sub++) {
        var ids = [], c = 0;
        for (var j = 0; j < L; j++) if (sub >> j & 1) { ids.push(here[j]); c++; }
        if (c > spec.cap) continue;
        var r = step(spec, m, s, ids);
        if (!r.ok) continue;
        var nk = key(r.mask, r.side);
        if (prev[nk] === undefined) { prev[nk] = { from: key(m, s), ids: ids }; q.push([r.mask, r.side]); }
      }
    }
    return null;
  }

  // moves: [[id,...], ...]. Replays from the start; returns {ok, count, reason}
  function verify(spec, moves) {
    if (!Array.isArray(moves) || !moves.length || moves.length > 300) return { ok: false, reason: 'No valid move list.' };
    var mask = 0, side = 0;
    for (var i = 0; i < moves.length; i++) {
      var r = step(spec, mask, side, moves[i]);
      if (!r.ok) return { ok: false, reason: 'Move ' + (i + 1) + ': ' + r.message };
      mask = r.mask; side = r.side;
    }
    if (mask !== fullMask(spec) || side !== 1) return { ok: false, reason: 'Not everyone is across yet.' };
    return { ok: true, count: moves.length };
  }

  // Replays a student's whole log of attempts (legal and illegal). Illegal ones count as mistakes and change nothing.
  function replay(spec, log) {
    var mask = 0, side = 0, legal = 0, mistakes = 0, full = fullMask(spec);
    if (!Array.isArray(log) || log.length > 400) return { done: false, legal: 0, mistakes: 0 };
    for (var i = 0; i < log.length; i++) {
      var r = Array.isArray(log[i]) ? step(spec, mask, side, log[i]) : { ok: false };
      if (r.ok) { mask = r.mask; side = r.side; legal++; if (mask === full && side === 1) return { done: true, legal: legal, mistakes: mistakes }; }
      else mistakes++;
    }
    return { done: false, legal: legal, mistakes: mistakes };
  }

  function pick(arr, rnd) { return arr[Math.floor(rnd() * arr.length) % arr.length]; }

  // level -> spec (always solvable; spec.best = fewest possible crossings)
  function makeSpec(level, rnd) {
    rnd = rnd || Math.random;
    var spec;
    if (level === 'easy') spec = { kind: 'farm', cap: 2, theme: pick(FARM_THEMES, rnd) };
    else if (level === 'moderate') { var c = pick([[3, 2], [4, 3], [5, 3]], rnd); spec = { kind: 'mc', n: c[0], cap: c[1], theme: pick(MC_THEMES, rnd) }; }
    else { var d = pick([[3, 2], [4, 3]], rnd); spec = { kind: 'jh', n: d[0], cap: d[1] }; }
    var sol = solve(spec);
    if (!sol) return makeSpec(level, rnd);
    spec.best = sol.moves;
    return spec;
  }

  return { people: people, bankProblem: bankProblem, step: step, solve: solve, verify: verify, replay: replay, makeSpec: makeSpec, fullMask: fullMask };
})();
if (typeof module !== 'undefined') module.exports = River;
