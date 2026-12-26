/* Sound effects and background music for the hub. Everything is generated in the browser (no audio files needed),
 * unless MUSIC_FILE is set in Config, in which case that MP3 plays as the music instead.
 * Two buttons stay on screen (bottom right): sound effects and music. Choices are remembered on the device. */
(function () {
  let st = { fx: true, music: false };
  try { const s = JSON.parse(localStorage.getItem('contest_snd') || 'null'); if (s) st = { fx: s.fx !== false, music: !!s.music }; } catch (e) {}
  const save = () => { try { localStorage.setItem('contest_snd', JSON.stringify(st)); } catch (e) {} };
  let ctx = null, master = null, fxGain = null, musGain = null, file = null, fileName = '', timer = null, nextT = 0, step = 0, started = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    fxGain = ctx.createGain(); fxGain.gain.value = 0.32; fxGain.connect(master);
    musGain = ctx.createGain(); musGain.gain.value = 0.16; musGain.connect(master);
    return ctx;
  }
  function tone(freq, t0, dur, type, vol, dest, slideTo) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest || fxGain); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(t0, dur, vol, freq) {
    const n = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = ctx.createBufferSource(); s.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t0); f.frequency.exponentialRampToValueAtTime(freq / 4, t0 + dur);
    const g = ctx.createGain(); g.gain.value = vol; s.connect(f); f.connect(g); g.connect(fxGain); s.start(t0);
  }
  const N = { C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5 };
  const FX = {
    tap: t => tone(720, t, 0.05, 'sine', 0.5),
    place: t => { tone(240, t, 0.09, 'triangle', 0.9, null, 150); },
    good: t => { tone(N.E5, t, 0.12, 'sine', 0.6); tone(N.A5, t + 0.1, 0.2, 'sine', 0.6); },
    bad: t => { tone(180, t, 0.22, 'square', 0.28, null, 110); tone(120, t + 0.02, 0.22, 'sawtooth', 0.18, null, 80); },
    splash: t => { noise(t, 0.5, 0.9, 2600); tone(300, t, 0.25, 'sine', 0.15, null, 160); },
    win: t => { [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => tone(f, t + i * 0.13, 0.35, 'triangle', 0.6)); tone(N.G5, t + 0.55, 0.9, 'sine', 0.45); tone(N.C6, t + 0.55, 0.9, 'sine', 0.45); },
    lose: t => { [N.G4, N.E4, N.C4].forEach((f, i) => tone(f, t + i * 0.18, 0.3, 'triangle', 0.5)); }
  };
  window.sfx = function (name) {
    if (!st.fx || !FX[name]) return;
    try { if (ensure()) FX[name](ctx.currentTime + 0.01); } catch (e) {}
  };

  // Generated music: a slow pentatonic melody over soft chords
  const SCALE = [N.C4, N.D4, N.E4, N.G4, N.A4, N.C5, N.D5, N.E5];
  const CHORDS = [[130.81, 196, 329.63], [110, 164.81, 261.63], [87.31, 130.81, 220], [98, 146.83, 246.94]]; // C, Am, F, G (low and warm)
  const BEAT = 0.8; let idx = 3;
  function schedule() {
    if (!ctx || !st.music || file) return;
    while (nextT < ctx.currentTime + 1.2) {
      const bar = Math.floor(step / 4) % 4, beat = step % 4;
      if (beat === 0) CHORDS[bar].forEach(f => tone(f, nextT, BEAT * 4.1, 'sine', 0.55, musGain));
      if (Math.random() < (beat % 2 === 0 ? 0.85 : 0.5)) {
        idx = Math.max(0, Math.min(SCALE.length - 1, idx + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]));
        tone(SCALE[idx], nextT, BEAT * 1.8, 'triangle', 0.5, musGain);
      }
      nextT += BEAT; step++;
    }
  }
  function musicOn() {
    if (!ensure()) return;
    const name = (window.CFG && CFG.musicFile) || '';
    if (name) {
      if (!file || fileName !== name) { file = new Audio(name); file.loop = true; file.volume = 0.35; fileName = name; file.onerror = () => { file = null; fileName = ''; musicOn(); }; }
      file.play().catch(() => {}); return;
    }
    file = null; nextT = ctx.currentTime + 0.1; step = 0;
    clearInterval(timer); timer = setInterval(schedule, 300); schedule();
  }
  function musicOff() { clearInterval(timer); timer = null; if (file) file.pause(); }
  function applyMusic() { if (st.music && started && !document.hidden) musicOn(); else musicOff(); }

  // Buttons
  const css = document.createElement('style');
  css.textContent = '#sndBar{position:fixed;right:10px;bottom:calc(10px + env(safe-area-inset-bottom));z-index:60;display:flex;gap:8px}' +
    '#sndBar button{width:44px;height:44px;border-radius:50%;border:0;background:rgba(30,27,75,.88);color:#fff;font-size:20px;box-shadow:0 2px 8px rgba(0,0,0,.3);cursor:pointer;position:relative;touch-action:manipulation;padding:0}' +
    '#sndBar button.off{background:rgba(110,110,130,.85)}' +
    '#sndBar button.off:after{content:"";position:absolute;left:9px;right:9px;top:50%;height:3px;background:#fff;border-radius:2px;transform:rotate(-40deg)}' +
    'body{padding-bottom:64px}';
  document.head.appendChild(css);
  const bar = document.createElement('div'); bar.id = 'sndBar';
  const bFx = document.createElement('button'), bMu = document.createElement('button');
  bFx.type = bMu.type = 'button'; bFx.textContent = '\uD83D\uDD0A'; bMu.textContent = '\uD83C\uDFB5';
  bFx.setAttribute('aria-label', 'Sound effects on or off'); bMu.setAttribute('aria-label', 'Background music on or off');
  bFx.title = 'Sound effects'; bMu.title = 'Background music';
  function paint() { bFx.classList.toggle('off', !st.fx); bMu.classList.toggle('off', !st.music); bFx.setAttribute('aria-pressed', st.fx); bMu.setAttribute('aria-pressed', st.music); }
  bFx.onclick = e => { e.stopPropagation(); st.fx = !st.fx; save(); paint(); if (st.fx) { started = true; sfx('good'); } };
  bMu.onclick = e => { e.stopPropagation(); st.music = !st.music; save(); started = true; paint(); applyMusic(); };
  bar.appendChild(bFx); bar.appendChild(bMu); document.body.appendChild(bar); paint();

  // browsers only allow sound after a tap: the first tap anywhere unlocks it
  document.addEventListener('pointerdown', function first() { started = true; ensure(); applyMusic(); document.removeEventListener('pointerdown', first, true); }, true);
  document.addEventListener('visibilitychange', applyMusic);
  // soft tap sound for menu buttons (games make their own sounds)
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.tile,.lv,.btn,.tool,.tab,.chip-btn'); if (b && !b.closest('#sndBar')) sfx('tap'); }, true);
  window.sndRefresh = applyMusic; // called after Config loads, in case MUSIC_FILE is set
})();
