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
    } else if (spec.kind === 'graph') {
      for (i = 0; i < spec.items.length; i++) p.push({ id: i, role: i === 0 ? 'rower' : 'x', name: spec.items[i][0], emoji: spec.items[i][1], rower: i === 0 });
    } else if (spec.kind === 'family') {
      var F = [['Father', '\uD83D\uDC68', 1], ['Mother', '\uD83D\uDC69', 1], ['Police', '\uD83D\uDC6E', 1], ['Thief', '\uD83E\uDD77', 0], ['Son 1', '\uD83D\uDC66', 0], ['Son 2', '\uD83D\uDC66', 0], ['Girl 1', '\uD83D\uDC67', 0], ['Girl 2', '\uD83D\uDC67', 0]];
      for (i = 0; i < F.length; i++) p.push({ id: i, role: ['father', 'mother', 'police', 'thief', 'son', 'son', 'girl', 'girl'][i], name: F[i][0], emoji: F[i][1], rower: !!F[i][2] });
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
    if (spec.kind === 'graph') {
      if (bank & 1) return null;
      for (i = 0; i < spec.rules.length; i++) {
        var q = spec.rules[i];
        if ((bank >> q[0] & 1) && (bank >> q[1] & 1)) return 'The ' + spec.items[q[0]][0] + ' ' + q[2] + ' the ' + spec.items[q[1]][0] + '!';
      }
      return null;
    }
    if (spec.kind === 'family') {
      var f = bank & 1, m = bank >> 1 & 1, po = bank >> 2 & 1, th = bank >> 3 & 1, sons = (bank >> 4 & 1) + (bank >> 5 & 1), girls = (bank >> 6 & 1) + (bank >> 7 & 1);
      var others = (f + m + po + sons + girls);
      if (th && !po && others > 0) return 'The Thief cannot be left with the family without the Policeman!';
      if (f && !m && girls) return 'The Father cannot be with the girls without the Mother!';
      if (m && !f && sons) return 'The Mother cannot be with the sons without the Father!';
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

  // Easy puzzles built from "who may not be left with whom" rules. Item 0 is always the rower.
  var G_ROWER = ['Farmer', '\uD83E\uDDD1\u200D\uD83C\uDF3E'];
  var GRAPH_SHAPES = [
    { cap: 2, rules: [[1, 3], [2, 3]], skins: [[['Wolf', '\uD83D\uDC3A'], ['Fox', '\uD83E\uDD8A'], ['Hen', '\uD83D\uDC14']], [['Tiger', '\uD83D\uDC2F'], ['Lion', '\uD83E\uDD81'], ['Deer', '\uD83E\uDD8C']], [['Cat', '\uD83D\uDC31'], ['Dog', '\uD83D\uDC36'], ['Rabbit', '\uD83D\uDC30']]] },
    { cap: 2, rules: [[1, 2], [1, 3]], skins: [[['Wolf', '\uD83D\uDC3A'], ['Goat', '\uD83D\uDC10'], ['Sheep', '\uD83D\uDC11']], [['Fox', '\uD83E\uDD8A'], ['Hen', '\uD83D\uDC14'], ['Duck', '\uD83E\uDD86']], [['Cat', '\uD83D\uDC31'], ['Mouse', '\uD83D\uDC2D'], ['Bird', '\uD83D\uDC26']]] },
    { cap: 3, rules: [[1, 2], [2, 3], [4, 2]], skins: [[['Wolf', '\uD83D\uDC3A'], ['Goat', '\uD83D\uDC10'], ['Cabbage', '\uD83E\uDD6C'], ['Lion', '\uD83E\uDD81']], [['Fox', '\uD83E\uDD8A'], ['Hen', '\uD83D\uDC14'], ['Grain', '\uD83C\uDF3E'], ['Cat', '\uD83D\uDC31']]] },
    { cap: 3, rules: [[1, 2], [1, 3], [1, 4]], skins: [[['Wolf', '\uD83D\uDC3A'], ['Goat', '\uD83D\uDC10'], ['Sheep', '\uD83D\uDC11'], ['Cow', '\uD83D\uDC04']], [['Fox', '\uD83E\uDD8A'], ['Hen', '\uD83D\uDC14'], ['Duck', '\uD83E\uDD86'], ['Chick', '\uD83D\uDC24']]] }
  ];
  var MC_SIZES = [[3, 2], [4, 3], [5, 3], [5, 4], [6, 4], [6, 5]];
  var MC_MORE = [{ a: ['Wizard', '\uD83E\uDDD9'], b: ['Dragon', '\uD83D\uDC09'] }, { a: ['Guard', '\uD83D\uDC82'], b: ['Ogre', '\uD83D\uDC79'] }];
  var JH_SIZES = [[3, 2], [4, 3], [5, 3], [5, 4]];

  // level -> spec (always solvable; spec.best = fewest possible crossings)
  function makeSpec(level, rnd) {
    rnd = rnd || Math.random;
    var spec;
    if (level === 'easy') {
      if (rnd() < 0.25) spec = { kind: 'farm', cap: 2, theme: pick(FARM_THEMES, rnd) };
      else {
        var sh = pick(GRAPH_SHAPES, rnd), sk = pick(sh.skins, rnd), items = [G_ROWER].concat(sk);
        spec = { kind: 'graph', cap: sh.cap, items: items, rules: sh.rules.map(function (r) { return [r[0], r[1], 'ate']; }) };
        // wording: predators "eat", plants "get eaten" - the same word works for every skin
      }
    } else if (level === 'moderate') { var c = pick(MC_SIZES, rnd); spec = { kind: 'mc', n: c[0], cap: c[1], theme: pick(MC_THEMES.concat(MC_MORE), rnd) }; }
    else {
      var h = Math.floor(rnd() * (JH_SIZES.length + 1));
      if (h === JH_SIZES.length) spec = { kind: 'family', cap: 2 };
      else spec = { kind: 'jh', n: JH_SIZES[h][0], cap: JH_SIZES[h][1] };
    }
    var sol = solve(spec);
    if (!sol) return makeSpec(level, rnd);
    spec.best = sol.moves;
    return spec;
  }

  return { people: people, bankProblem: bankProblem, step: step, solve: solve, verify: verify, replay: replay, makeSpec: makeSpec, fullMask: fullMask };
})();
if (typeof module !== 'undefined') module.exports = River;
