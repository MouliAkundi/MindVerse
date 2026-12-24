/**
 * chess-core.js  -  rules, engine, mate solver and puzzle generator.
 * ONE source file used in two places (keep them identical):
 *   1) the website (loaded by index.html)
 *   2) Apps Script (as a file named ChessCore.gs) so the server can verify moves.
 * No floating point and no randomness inside the engine, so the browser and the
 * server always pick exactly the same computer move.
 */
var Chess = (function () {
  'use strict';

  // piece codes: white 1..6 = P N B R Q K ; black = negative. Square index = rank*8+file, a8 = 0, h1 = 63
  var FILES = 'abcdefgh';
  var START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  var LETTERS = ' PNBRQK';
  var MATE = 30000;

  function sqName(i) { return FILES[i & 7] + (8 - (i >> 3)); }
  function sqIdx(s) { return (8 - parseInt(s[1], 10)) * 8 + FILES.indexOf(s[0]); }

  var KNIGHT = [], KING = [], RAYS = [];
  var DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]]; // [drank, dfile]
  (function () {
    var KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
    for (var sq = 0; sq < 64; sq++) {
      var r = sq >> 3, f = sq & 7, i, nr, nf;
      var kn = [], kg = [], rays = [];
      for (i = 0; i < 8; i++) {
        nr = r + KN[i][0]; nf = f + KN[i][1];
        if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) kn.push(nr * 8 + nf);
        nr = r + DIRS[i][0]; nf = f + DIRS[i][1];
        if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) kg.push(nr * 8 + nf);
        var ray = [];
        while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) { ray.push(nr * 8 + nf); nr += DIRS[i][0]; nf += DIRS[i][1]; }
        rays.push(ray);
      }
      KNIGHT.push(kn); KING.push(kg); RAYS.push(rays);
    }
  })();

  var CLEAR = new Int8Array(64); // castling-right bits cleared when a move touches the square
  CLEAR[60] = 3; CLEAR[63] = 1; CLEAR[56] = 2; CLEAR[4] = 12; CLEAR[7] = 4; CLEAR[0] = 8;

  function Pos() {
    this.b = new Int8Array(64);
    this.turn = 1; this.castle = 0; this.ep = -1; this.half = 0; this.full = 1;
    this.ksq = [60, 4];
    this.stack = [];
  }

  function fromFen(fen) {
    var p = new Pos(), parts = fen.trim().split(/\s+/), rows = parts[0].split('/'), r, c, i, ch;
    for (r = 0; r < 8; r++) {
      c = 0;
      for (i = 0; i < rows[r].length; i++) {
        ch = rows[r][i];
        if (ch >= '1' && ch <= '8') c += parseInt(ch, 10);
        else {
          var t = LETTERS.indexOf(ch.toUpperCase());
          var v = ch === ch.toUpperCase() ? t : -t;
          p.b[r * 8 + c] = v;
          if (t === 6) p.ksq[v > 0 ? 0 : 1] = r * 8 + c;
          c++;
        }
      }
    }
    p.turn = parts[1] === 'b' ? -1 : 1;
    var cs = parts[2] || '-';
    p.castle = (cs.indexOf('K') >= 0 ? 1 : 0) | (cs.indexOf('Q') >= 0 ? 2 : 0) | (cs.indexOf('k') >= 0 ? 4 : 0) | (cs.indexOf('q') >= 0 ? 8 : 0);
    p.ep = parts[3] && parts[3] !== '-' ? sqIdx(parts[3]) : -1;
    p.half = parseInt(parts[4] || '0', 10) || 0;
    p.full = parseInt(parts[5] || '1', 10) || 1;
    return p;
  }

  Pos.prototype.toFen = function (noClocks) {
    var s = '', r, c, e, v;
    for (r = 0; r < 8; r++) {
      e = 0;
      for (c = 0; c < 8; c++) {
        v = this.b[r * 8 + c];
        if (!v) { e++; continue; }
        if (e) { s += e; e = 0; }
        s += v > 0 ? LETTERS[v] : LETTERS[-v].toLowerCase();
      }
      if (e) s += e;
      if (r < 7) s += '/';
    }
    var cs = (this.castle & 1 ? 'K' : '') + (this.castle & 2 ? 'Q' : '') + (this.castle & 4 ? 'k' : '') + (this.castle & 8 ? 'q' : '');
    s += ' ' + (this.turn > 0 ? 'w' : 'b') + ' ' + (cs || '-') + ' ' + (this.ep >= 0 ? sqName(this.ep) : '-');
    if (!noClocks) s += ' ' + this.half + ' ' + this.full;
    return s;
  };
  Pos.prototype.key = function () { return this.toFen(true); };

  Pos.prototype.attacked = function (sq, by) {
    var b = this.b, r = sq >> 3, f = sq & 7, i, j, t, ray, p, a;
    var pr = by > 0 ? r + 1 : r - 1;
    if (pr >= 0 && pr < 8) {
      if (f > 0 && b[pr * 8 + f - 1] === by) return true;
      if (f < 7 && b[pr * 8 + f + 1] === by) return true;
    }
    var kn = KNIGHT[sq];
    for (i = 0; i < kn.length; i++) if (b[kn[i]] === by * 2) return true;
    var kg = KING[sq];
    for (i = 0; i < kg.length; i++) if (b[kg[i]] === by * 6) return true;
    for (i = 0; i < 8; i++) {
      ray = RAYS[sq][i];
      for (j = 0; j < ray.length; j++) {
        p = b[ray[j]];
        if (p !== 0) {
          if (p * by > 0) { a = p * by; if (a === 5 || (i < 4 ? a === 4 : a === 3)) return true; }
          break;
        }
      }
    }
    return false;
  };

  Pos.prototype.inCheck = function () {
    var t = this.turn;
    return this.attacked(this.ksq[t > 0 ? 0 : 1], -t);
  };

  Pos.prototype.gen = function (capsOnly) {
    var b = this.b, t = this.turn, out = [], from, p, a, r, f, i, j, k, to, q, ray, nf, fwd, kn, kg;
    var promoRank = t > 0 ? 0 : 7, startRank = t > 0 ? 6 : 1;
    for (from = 0; from < 64; from++) {
      p = b[from];
      if (p * t <= 0) continue;
      a = p * t; r = from >> 3; f = from & 7;
      if (a === 1) {
        fwd = from + (t > 0 ? -8 : 8);
        for (k = -1; k <= 1; k += 2) {
          nf = f + k; if (nf < 0 || nf > 7) continue;
          to = fwd + k; q = b[to];
          if (q * t < 0) {
            if ((to >> 3) === promoRank) { for (j = 5; j >= 2; j--) out.push(from | (to << 6) | (j << 12)); }
            else out.push(from | (to << 6));
          } else if (to === this.ep) out.push(from | (to << 6));
        }
        if (b[fwd] === 0) {
          if ((fwd >> 3) === promoRank) { for (j = 5; j >= 2; j--) out.push(from | (fwd << 6) | (j << 12)); }
          else if (!capsOnly) {
            out.push(from | (fwd << 6));
            if (r === startRank) { var f2 = fwd + (fwd - from); if (b[f2] === 0) out.push(from | (f2 << 6)); }
          }
        }
      } else if (a === 2) {
        kn = KNIGHT[from];
        for (i = 0; i < kn.length; i++) { q = b[kn[i]]; if (q * t <= 0 && (!capsOnly || q !== 0)) out.push(from | (kn[i] << 6)); }
      } else if (a === 6) {
        kg = KING[from];
        for (i = 0; i < kg.length; i++) { q = b[kg[i]]; if (q * t <= 0 && (!capsOnly || q !== 0)) out.push(from | (kg[i] << 6)); }
        if (!capsOnly) {
          if (t > 0 && from === 60) {
            if ((this.castle & 1) && b[61] === 0 && b[62] === 0 && b[63] === 4 && !this.attacked(60, -1) && !this.attacked(61, -1) && !this.attacked(62, -1)) out.push(60 | (62 << 6));
            if ((this.castle & 2) && b[59] === 0 && b[58] === 0 && b[57] === 0 && b[56] === 4 && !this.attacked(60, -1) && !this.attacked(59, -1) && !this.attacked(58, -1)) out.push(60 | (58 << 6));
          } else if (t < 0 && from === 4) {
            if ((this.castle & 4) && b[5] === 0 && b[6] === 0 && b[7] === -4 && !this.attacked(4, 1) && !this.attacked(5, 1) && !this.attacked(6, 1)) out.push(4 | (6 << 6));
            if ((this.castle & 8) && b[3] === 0 && b[2] === 0 && b[1] === 0 && b[0] === -4 && !this.attacked(4, 1) && !this.attacked(3, 1) && !this.attacked(2, 1)) out.push(4 | (2 << 6));
          }
        }
      } else {
        var d0 = a === 3 ? 4 : 0, d1 = a === 4 ? 4 : 8;
        for (i = d0; i < d1; i++) {
          ray = RAYS[from][i];
          for (j = 0; j < ray.length; j++) {
            q = b[ray[j]];
            if (q === 0) { if (!capsOnly) out.push(from | (ray[j] << 6)); }
            else { if (q * t < 0) out.push(from | (ray[j] << 6)); break; }
          }
        }
      }
    }
    return out;
  };

  Pos.prototype.make = function (m) {
    var b = this.b, from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7, t = this.turn;
    var p = b[from], a = p * t, cap = b[to];
    var u = { m: m, cap: cap, capSq: to, castle: this.castle, ep: this.ep, half: this.half, full: this.full, rf: -1, rt: -1 };
    if (a === 1 && to === this.ep && cap === 0 && (from & 7) !== (to & 7)) {
      u.capSq = to + (t > 0 ? 8 : -8); u.cap = b[u.capSq]; b[u.capSq] = 0;
    }
    b[to] = promo ? promo * t : p; b[from] = 0;
    if (a === 6) {
      this.ksq[t > 0 ? 0 : 1] = to;
      if (to - from === 2 || from - to === 2) {
        var rf, rt;
        if (to > from) { rf = from + 3; rt = from + 1; } else { rf = from - 4; rt = from - 1; }
        b[rt] = b[rf]; b[rf] = 0; u.rf = rf; u.rt = rt;
      }
    }
    this.castle &= ~(CLEAR[from] | CLEAR[to]);
    this.ep = (a === 1 && (to - from === 16 || from - to === 16)) ? (from + to) >> 1 : -1;
    this.half = (a === 1 || u.cap !== 0) ? 0 : this.half + 1;
    if (t < 0) this.full++;
    this.turn = -t;
    this.stack.push(u);
  };

  Pos.prototype.unmake = function () {
    var u = this.stack.pop(), b = this.b, m = u.m, from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7;
    this.turn = -this.turn;
    var t = this.turn, p = promo ? t : b[to];
    b[to] = 0; b[from] = p;
    if (u.capSq === to) b[to] = u.cap; else b[u.capSq] = u.cap;
    if (u.rf >= 0) { b[u.rf] = b[u.rt]; b[u.rt] = 0; }
    if (p * t === 6) this.ksq[t > 0 ? 0 : 1] = from;
    this.castle = u.castle; this.ep = u.ep; this.half = u.half; this.full = u.full;
  };

  Pos.prototype.legalMoves = function () {
    var res = [], ps = this.gen(false), t = this.turn, i, ki = t > 0 ? 0 : 1;
    for (i = 0; i < ps.length; i++) {
      this.make(ps[i]);
      if (!this.attacked(this.ksq[ki], -t)) res.push(ps[i]);
      this.unmake();
    }
    return res;
  };

  Pos.prototype.isCheckmate = function () { return this.inCheck() && this.legalMoves().length === 0; };

  function uci(m) {
    var s = sqName(m & 63) + sqName((m >> 6) & 63), pr = (m >> 12) & 7;
    return pr ? s + LETTERS[pr].toLowerCase() : s;
  }
  function findMove(pos, u) {
    u = String(u).toLowerCase();
    var ms = pos.legalMoves();
    for (var i = 0; i < ms.length; i++) if (uci(ms[i]) === u) return ms[i];
    return 0;
  }

  function insufficient(pos) {
    var minors = 0, i, a;
    for (i = 0; i < 64; i++) {
      a = Math.abs(pos.b[i]);
      if (a === 0 || a === 6) continue;
      if (a === 2 || a === 3) minors++; else return false;
    }
    return minors <= 1;
  }
  /** 'checkmate' | 'stalemate' | 'insufficient' | 'fifty' | null  (side to move is the one affected) */
  function status(pos) {
    if (pos.legalMoves().length === 0) return pos.inCheck() ? 'checkmate' : 'stalemate';
    if (insufficient(pos)) return 'insufficient';
    if (pos.half >= 100) return 'fifty';
    return null;
  }

  /* ------------------------------ ENGINE ------------------------------ */
  var VAL = [0, 100, 320, 330, 500, 900, 0];
  var CENTER = new Int8Array(64);
  for (var s0 = 0; s0 < 64; s0++) CENTER[s0] = 14 - (Math.abs(2 * (s0 & 7) - 7) + Math.abs(2 * (s0 >> 3) - 7));

  function evaluate(pos) { // from the side to move's point of view
    var b = pos.b, sc = 0, i, v, a, r, adv, side;
    for (i = 0; i < 64; i++) {
      v = b[i]; if (!v) continue;
      a = v > 0 ? v : -v; side = v > 0 ? 1 : -1; r = i >> 3;
      var s = VAL[a];
      if (a === 1) { adv = side > 0 ? 6 - r : r - 1; s += adv * 6 + (CENTER[i] > 9 ? adv * 3 : 0); }
      else if (a === 2 || a === 3) s += CENTER[i] * 2;
      else if (a === 4) { if ((side > 0 && r === 1) || (side < 0 && r === 6)) s += 15; }
      else if (a === 5) s += CENTER[i];
      else if (a === 6) { var back = side > 0 ? r : 7 - r; s += back * 4 - CENTER[i] * 2 + (back === 7 ? 0 : 0); }
      sc += side * s;
    }
    return pos.turn > 0 ? sc : -sc;
  }

  function orderMoves(pos, moves) {
    var b = pos.b, sc = [], i, m, to, v, from;
    for (i = 0; i < moves.length; i++) {
      m = moves[i]; from = m & 63; to = (m >> 6) & 63;
      v = 0;
      var cp = b[to] < 0 ? -b[to] : b[to];
      if (cp) v = 10000 + cp * 16 - (Math.abs(b[from]));
      else if (Math.abs(b[from]) === 1 && (from & 7) !== (to & 7)) v = 10000 + 16 - 1; // en passant
      if ((m >> 12) & 7) v += 9000 + ((m >> 12) & 7);
      sc.push({ m: m, s: v });
    }
    sc.sort(function (x, y) { return (y.s - x.s) || (x.m - y.m); });
    return sc.map(function (x) { return x.m; });
  }

  function quiesce(pos, alpha, beta, ply, qd) {
    var stand = evaluate(pos);
    if (stand >= beta) return beta;
    if (stand > alpha) alpha = stand;
    if (qd >= 4) return alpha;
    var moves = orderMoves(pos, pos.gen(true)), t = pos.turn, ki = t > 0 ? 0 : 1, i, sc;
    for (i = 0; i < moves.length; i++) {
      pos.make(moves[i]);
      if (pos.attacked(pos.ksq[ki], -t)) { pos.unmake(); continue; }
      sc = -quiesce(pos, -beta, -alpha, ply + 1, qd + 1);
      pos.unmake();
      if (sc >= beta) return beta;
      if (sc > alpha) alpha = sc;
    }
    return alpha;
  }

  function search(pos, depth, alpha, beta, ply) {
    if (depth <= 0) return quiesce(pos, alpha, beta, ply, 0);
    var moves = pos.legalMoves();
    if (moves.length === 0) return pos.inCheck() ? -MATE + ply : 0;
    moves = orderMoves(pos, moves);
    var i, sc;
    for (i = 0; i < moves.length; i++) {
      pos.make(moves[i]);
      sc = -search(pos, depth - 1, -beta, -alpha, ply + 1);
      pos.unmake();
      if (sc >= beta) return beta;
      if (sc > alpha) alpha = sc;
    }
    return alpha;
  }

  function hash32(a, b, c) {
    var x = (a ^ Math.imul(b + 1, 0x9E3779B1) ^ Math.imul(c + 7, 0x85EBCA6B)) >>> 0;
    x ^= x >>> 16; x = Math.imul(x, 0x7feb352d) >>> 0;
    x ^= x >>> 15; x = Math.imul(x, 0x846ca68b) >>> 0;
    x ^= x >>> 16;
    return x >>> 0;
  }
  function seedFromString(s) {
    var h = 2166136261 >>> 0;
    s = String(s);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }

  var LEVELS = { easy: { depth: 1, noise: 140, blunder: 12 }, moderate: { depth: 2, noise: 30, blunder: 0 }, hard: { depth: 4, noise: 0, blunder: 0 } };

  /** Deterministic computer move. ply = number of moves already played in the game. Returns 0 if no legal move. */
  function engineMove(pos, level, seed, ply) {
    var cfg = LEVELS[level] || LEVELS.moderate;
    var moves = pos.legalMoves();
    if (!moves.length) return 0;
    if (cfg.blunder && (hash32(seed, ply, 0) % 100) < cfg.blunder) return moves[hash32(seed, ply, 1) % moves.length];
    moves = orderMoves(pos, moves);
    var best = -1000000, bm = moves[0], i, sc, t = pos.turn;
    for (i = 0; i < moves.length; i++) {
      pos.make(moves[i]);
      sc = -search(pos, cfg.depth - 1, -100000, 100000, 1);
      pos.unmake();
      if (cfg.noise) sc += (hash32(seed, ply, moves[i] + 2) % (2 * cfg.noise + 1)) - cfg.noise;
      if (sc > best) { best = sc; bm = moves[i]; }
    }
    return bm;
  }

  /* ------------------------------ MATE SOLVER / PUZZLES ------------------------------ */
  // attacker (side to move) can force mate within n of his own moves?
  function canMate(pos, n, checksOnly) {
    var moves = pos.legalMoves(), i, j, ok, opp;
    for (i = 0; i < moves.length; i++) {
      pos.make(moves[i]);
      ok = false;
      opp = pos.legalMoves();
      if (opp.length === 0) ok = pos.inCheck();
      else if (n > 1 && (!checksOnly || pos.inCheck())) {
        ok = true;
        for (j = 0; j < opp.length; j++) {
          pos.make(opp[j]);
          if (!canMate(pos, n - 1, checksOnly)) ok = false;
          pos.unmake();
          if (!ok) break;
        }
      }
      pos.unmake();
      if (ok) return true;
    }
    return false;
  }
  // all first moves that force mate within n moves
  function mateFirstMoves(pos, n, checksOnly) {
    var moves = pos.legalMoves(), res = [], i, j, ok, opp;
    for (i = 0; i < moves.length; i++) {
      pos.make(moves[i]);
      ok = false;
      opp = pos.legalMoves();
      if (opp.length === 0) ok = pos.inCheck();
      else if (n > 1 && (!checksOnly || pos.inCheck())) {
        ok = true;
        for (j = 0; j < opp.length; j++) {
          pos.make(opp[j]);
          if (!canMate(pos, n - 1, checksOnly)) ok = false;
          pos.unmake();
          if (!ok) break;
        }
      }
      pos.unmake();
      if (ok) res.push(moves[i]);
    }
    return res;
  }
  // shortest mate length (1..max) from a position, or 0 if none
  function mateLength(pos, max, checksOnly) {
    for (var n = 1; n <= max; n++) if (canMate(pos, n, checksOnly)) return n;
    return 0;
  }

  /** Principal line (list of moves, attacker first) for a position with a forced mate in n. */
  function mateLine(pos, n) {
    var line = [], k = n, guard = 0;
    while (k >= 1 && guard++ < 10) {
      var first = null, len = 0, j;
      for (j = 1; j <= k && !first; j++) { var fm = mateFirstMoves(pos, j, false); if (fm.length) { first = fm[0]; len = j; } }
      if (!first) return null;
      line.push(first); pos.make(first);
      if (len === 1) break;
      var opp = pos.legalMoves(), bestR = opp[0], bestL = -1, i, l;
      for (i = 0; i < opp.length; i++) {
        pos.make(opp[i]); l = mateLength(pos, len - 1, false); pos.unmake();
        if (l > bestL) { bestL = l; bestR = opp[i]; }
      }
      line.push(bestR); pos.make(bestR);
      k = len - 1;
    }
    for (var u = line.length; u > 0; u--) pos.unmake();
    return line;
  }

  var WEAK = { depth: 1, noise: 200, blunder: 10 };
  function weakMove(pos, rand) {
    var moves = pos.legalMoves();
    if (!moves.length) return 0;
    if (rand() < 0.10) return moves[Math.floor(rand() * moves.length)];
    var best = -1e9, bm = moves[0], i, sc;
    for (i = 0; i < moves.length; i++) {
      pos.make(moves[i]); sc = -evaluate(pos) + Math.floor(rand() * 401) - 200; pos.unmake();
      if (sc > best) { best = sc; bm = moves[i]; }
    }
    return bm;
  }

  /**
   * Try to build ONE puzzle of the wanted level by scanning random games.
   * easy = unique mate in 1, moderate = unique forced mate in 2, hard = unique forced mate in 3.
   * Returns {fen, sol:[uci...], goal, level} or null when the time budget (ms) runs out.
   */
  function generatePuzzle(level, rand, budgetMs) {
    var want = level === 'easy' ? 1 : level === 'moderate' ? 2 : 3;
    var t0 = Date.now();
    while (Date.now() - t0 < budgetMs) {
      var pos = fromFen(START_FEN), ply, m;
      for (ply = 0; ply < 110; ply++) {
        m = weakMove(pos, rand);
        if (!m) break;
        pos.make(m);
        if (Date.now() - t0 > budgetMs) return null;
        if (ply < 14 || pos.inCheck()) continue;
        var pieces = 0, i; for (i = 0; i < 64; i++) if (pos.b[i]) pieces++;
        if (pieces < 7) break;
        if (want === 1) {
          var m1 = mateFirstMoves(pos, 1, false);
          if (m1.length === 1) return pack(pos, [m1[0]], 'Mate in 1', level);
        } else {
          if (!canMate(pos, want, true)) continue;
          if (want >= 2 && canMate(pos, want - 1, false)) continue;      // must not be shorter
          var fm = mateFirstMoves(pos, want, false);
          if (fm.length !== 1) continue;                                  // unique key move
          var line = mateLine(pos, want);
          if (line && line.length === 2 * want - 1) return pack(pos, line, 'Mate in ' + want, level);
        }
      }
    }
    return null;
  }
  function pack(pos, line, goal, level) {
    return { fen: pos.toFen(), sol: line.map(uci), goal: goal, level: level };
  }

  /* ------------------------------ SERVER-SIDE CHECKS (shared, tested) ------------------------------ */

  /**
   * Check the student's moves so far against a stored puzzle line.
   * fen = position with the student to move; sol = [student move, reply, student move, ...] in UCI;
   * moves = the student's moves so far.  Returns {status:'wrong'|'continue'|'solved', reply?, alt?}
   * Any move that delivers checkmate is accepted as the finishing move.
   */
  function verifyPuzzleMoves(fen, sol, moves) {
    var pos = fromFen(fen), nPlayer = Math.ceil(sol.length / 2), i, mv, rep;
    if (!moves.length) return { status: 'wrong' };
    for (i = 0; i < moves.length; i++) {
      if (i >= nPlayer) return { status: 'wrong' };
      mv = findMove(pos, moves[i]);
      if (!mv) return { status: 'wrong' };
      var last = i === moves.length - 1;
      if (uci(mv) === sol[2 * i]) {
        pos.make(mv);
        if (i === nPlayer - 1) return last ? { status: 'solved' } : { status: 'wrong' };
        rep = findMove(pos, sol[2 * i + 1]);
        if (!rep) return { status: 'wrong' };
        if (last) return { status: 'continue', reply: sol[2 * i + 1] };
        pos.make(rep);
      } else {
        pos.make(mv);
        if (last && pos.isCheckmate()) return { status: 'solved', alt: true };
        return { status: 'wrong' };
      }
    }
    return { status: 'wrong' };
  }

  /**
   * Replay a student-vs-computer game (student = White from the start position).
   * moves = student's moves (UCI); replies = the computer's replies as the browser played them.
   * strict: any difference from the computer move the server calculates fails the game.
   * Returns {ok, reason, mismatches}.
   */
  function verifyVsGame(moves, replies, level, seed, maxMoves, strict) {
    var pos = fromFen(START_FEN), i, mv, st, em, cr, mism = 0;
    if (!moves.length) return { ok: false, reason: 'no moves', mismatches: 0 };
    if (moves.length > maxMoves) return { ok: false, reason: 'move limit exceeded', mismatches: 0 };
    for (i = 0; i < moves.length; i++) {
      mv = findMove(pos, moves[i]);
      if (!mv) return { ok: false, reason: 'illegal move ' + (i + 1), mismatches: mism };
      pos.make(mv);
      st = status(pos);
      if (st === 'checkmate') return i === moves.length - 1 ? { ok: true, mismatches: mism } : { ok: false, reason: 'moves after mate', mismatches: mism };
      if (st) return { ok: false, reason: 'game drawn', mismatches: mism };
      em = engineMove(pos, level, seed, i);
      if (!em) return { ok: false, reason: 'no reply', mismatches: mism };
      cr = replies && replies[i] ? findMove(pos, replies[i]) : 0;
      if (cr !== em) {
        mism++;
        if (strict) return { ok: false, reason: 'computer reply mismatch at move ' + (i + 1), mismatches: mism };
        if (!cr) return { ok: false, reason: 'illegal reply ' + (i + 1), mismatches: mism };
        em = cr;
      }
      pos.make(em);
      if (status(pos)) return { ok: false, reason: 'game ended against the student', mismatches: mism };
    }
    return { ok: false, reason: 'game not finished', mismatches: mism };
  }

  /** Lichess puzzle row -> {fen (student to move), sol[]} ; Lichess lists the opponent's move first. */
  function fromLichess(fen, movesStr) {
    var list = String(movesStr).trim().split(/\s+/), pos = fromFen(fen), i, m;
    if (list.length < 2) return null;
    m = findMove(pos, list[0]); if (!m) return null;
    pos.make(m);
    var out = pos.toFen(), sol = list.slice(1);
    for (i = 0; i < sol.length; i++) { m = findMove(pos, sol[i]); if (!m) return null; pos.make(m); }
    return { fen: out, sol: sol };
  }

  return {
    START_FEN: START_FEN, LETTERS: LETTERS, MATE: MATE,
    fromFen: fromFen, sqName: sqName, sqIdx: sqIdx, uci: uci, findMove: findMove, status: status,
    engineMove: engineMove, seedFromString: seedFromString, evaluate: evaluate,
    canMate: canMate, mateFirstMoves: mateFirstMoves, mateLine: mateLine, generatePuzzle: generatePuzzle,
    verifyPuzzleMoves: verifyPuzzleMoves, verifyVsGame: verifyVsGame, fromLichess: fromLichess
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Chess;
