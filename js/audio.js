/* Bella's sound designer: js/audio.js
 * ---------------------------------------------------------------------------
 * Everything is synthesized with the Web Audio API (no sound files, no network)
 * except the optional recorded voice cues assets/sounds/<key>.mp3.
 *
 * Public API: window.Sound = { init, isMuted, setMuted, toggleMute, star,
 *   bubble, boing, splat, fanfare, sparkle, clipClop, door, ding, squish, clink, jarPop, plop, rustle, scurry, brush, wipe, pour, crack, stir, thump,
 *   bell, munch, pop, flip, giggle, say, setMood, getMood, setPlace, suspend, resume }
 *   setPlace('street'|'bakery'|'pond'|'house'|'paint'|'xmas'|'stars') picks the DAY song of a place; setMood('day'|
 *   'night') still switches to the shared lullaby. Both crossfade at a bar line.
 *
 * Graph:   sfxBus ----\
 *                      +--> master --> compressor(limiter) --> destination
 *          musicBus --/
 *
 * Design rules: soft, short, cheerful. Every envelope starts at ~0 and ramps,
 * and ends by ramping back to ~0 before the oscillator is stopped (no clicks).
 *
 * The synth functions in `Synth` take any BaseAudioContext + destination node,
 * so they can be rendered offline for testing (Sound._synth, Sound._levels).
 */
(function () {
  'use strict';

  var MUTE_KEY = 'bella.muted';
  var LEVELS = { master: 0.85, sfx: 0.8, music: 0.15, duck: 0.35 };

  // ------------------------------------------------------------------ helpers
  // C-major pentatonic ladder: index 0 = C4, then D4 E4 G4 A4, C5 ... (5 per octave)
  var PENT = [0, 2, 4, 7, 9];
  function pent(i) {
    var oct = Math.floor(i / 5), deg = PENT[((i % 5) + 5) % 5];
    return 440 * Math.pow(2, (60 + 12 * oct + deg - 69) / 12);
  }

  var noiseCache = (typeof WeakMap !== 'undefined') ? new WeakMap() : null;
  function noiseBuffer(ctx) {
    var buf = noiseCache && noiseCache.get(ctx);
    if (buf) return buf;
    var len = Math.floor(ctx.sampleRate * 1);
    buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    if (noiseCache) noiseCache.set(ctx, buf);
    return buf;
  }

  /** One soft enveloped oscillator. o: {type, f, f2 (glide target), glide (s),
   *  peak, attack, dur (total incl. release), curve ('exp'|'lin')} */
  function tone(ctx, dest, t, o) {
    var osc = ctx.createOscillator(), g = ctx.createGain();
    var attack = o.attack || 0.008, dur = o.dur || 0.3, peak = o.peak || 0.2;
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || dur));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    var out = g;
    if (o.lp) {
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = o.lp;
      g.connect(lp); out = lp;
    }
    out.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  /** Music-box / bell voice: sine + soft 3rd partial + quiet inharmonic shimmer. */
  function bell(ctx, dest, t, f, peak, dur) {
    tone(ctx, dest, t, { f: f, peak: peak, dur: dur, attack: 0.006 });
    tone(ctx, dest, t, { f: f * 3, peak: peak * 0.18, dur: dur * 0.45, attack: 0.004 });
    tone(ctx, dest, t, { f: f * 5.4, peak: peak * 0.05, dur: dur * 0.25, attack: 0.004 });
  }

  // ------------------------------------------------------------- synth voices
  var Synth = {};

  /** Happy sparkly ding; n walks up the pentatonic scale (8 notes, wraps). */
  Synth.star = function (ctx, dest, t, n) {
    var f = pent(5 + (((n | 0) % 8) + 8) % 8);          // C5 .. E6
    bell(ctx, dest, t, f, 0.30, 0.55);
    bell(ctx, dest, t + 0.07, f * 1.5, 0.12, 0.35);    // little fifth above
  };

  /** Soft soap-bubble plop: short rising sine blip. rnd in [0,1) randomizes pitch. */
  Synth.bubble = function (ctx, dest, t, rnd) {
    var f = 420 + (rnd === undefined ? 0.5 : rnd) * 380;
    tone(ctx, dest, t, { f: f, f2: f * 1.7, glide: 0.07, peak: 0.22, attack: 0.008, dur: 0.14 });
    tone(ctx, dest, t, { f: f * 2, f2: f * 3.2, glide: 0.07, peak: 0.04, attack: 0.008, dur: 0.08 });
  };

  /** Cute bounce: triangle gliding up then down with a wobble, mellow filter. */
  Synth.boing = function (ctx, dest, t) {
    var osc = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(230, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.09);
    osc.frequency.exponentialRampToValueAtTime(300, t + 0.30);
    // gentle vibrato
    var lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 22; lg.gain.value = 14;
    lfo.connect(lg); lg.connect(osc.frequency);
    lp.type = 'lowpass'; lp.frequency.value = 1100;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    osc.connect(lp); lp.connect(g); g.connect(dest);
    osc.start(t); lfo.start(t);
    osc.stop(t + 0.40); lfo.stop(t + 0.40);
  };

  /** Tiny soft glass "tink" for a star landing in the jar (~0.25 s). rnd in [0,1) nudges the pitch. */
  Synth.clink = function (ctx, dest, t, rnd) {
    var f = 1900 * Math.pow(2, ((rnd === undefined ? 0.5 : rnd) - 0.5) * 0.4);   // about a minor third of spread
    tone(ctx, dest, t, { f: f, peak: 0.08, attack: 0.003, dur: 0.22 });
    tone(ctx, dest, t, { f: f * 2.76, peak: 0.025, attack: 0.002, dur: 0.1 });    // glassy inharmonic partial
  };

  /** Soft "whoop" when the after-game jar appears: round sine gliding up (~0.35 s). */
  Synth.jarPop = function (ctx, dest, t) {
    tone(ctx, dest, t, { f: 260, f2: 620, glide: 0.18, peak: 0.2, attack: 0.012, dur: 0.34 });
    tone(ctx, dest, t, { f: 520, f2: 1240, glide: 0.18, peak: 0.04, attack: 0.012, dur: 0.22 });
    bell(ctx, dest, t + 0.16, pent(10) * 2, 0.07, 0.4);
  };

  /** Funny soft mud splosh: swept low-passed noise + two low bloops. */
  Synth.splat = function (ctx, dest, t) {
    var src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuffer(ctx);
    lp.type = 'lowpass'; lp.Q.value = 2;
    lp.frequency.setValueAtTime(1800, t);
    lp.frequency.exponentialRampToValueAtTime(260, t + 0.28);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.34, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    src.connect(lp); lp.connect(g); g.connect(dest);
    src.start(t); src.stop(t + 0.36);
    tone(ctx, dest, t, { f: 190, f2: 70, glide: 0.22, peak: 0.34, attack: 0.012, dur: 0.30 });
    tone(ctx, dest, t + 0.13, { f: 300, f2: 120, glide: 0.15, peak: 0.18, attack: 0.012, dur: 0.22 });
  };

  /** Short cheerful fanfare, ~1.2 s: rising C-E-G-C arpeggio then a held chord. */
  Synth.fanfare = function (ctx, dest, t) {
    var run = [pent(5), pent(7), pent(8), pent(10)];       // C5 E5 G5 C6
    for (var i = 0; i < run.length; i++) {
      tone(ctx, dest, t + i * 0.14, { type: 'triangle', f: run[i], peak: 0.2, dur: 0.30, attack: 0.012, lp: 3200 });
      tone(ctx, dest, t + i * 0.14, { f: run[i] * 2, peak: 0.05, dur: 0.2, attack: 0.012 });
    }
    var ct = t + 0.58, chord = [pent(5), pent(7), pent(8), pent(10)];
    for (var j = 0; j < chord.length; j++) {
      tone(ctx, dest, ct, { type: 'triangle', f: chord[j], peak: 0.13, dur: 0.62, attack: 0.02, lp: 3200 });
    }
    bell(ctx, dest, ct, pent(12), 0.12, 0.6);              // sparkle on top
  };

  /** Shimmering rising glissando of bell notes, ~1.3 s. */
  Synth.sparkle = function (ctx, dest, t) {
    var count = 14;
    for (var i = 0; i < count; i++) {
      var shape = Math.sin(Math.PI * (i + 1) / (count + 1));  // swell up and down
      bell(ctx, dest, t + i * 0.065, pent(5 + i), 0.05 + 0.10 * shape, 0.42);
    }
  };

  // ---- Music: 8-bar lullaby loop, 96 bpm, C major pentatonic. 8 eighth-note slots per bar.
  var BPM = 96, EIGHTH = 60 / BPM / 2;
  var _ = -1;
  var MELODY = [               // pentatonic ladder indices (5 = C5), _ = rest
    [5, _, 7, _, 8, _, 7, _],
    [6, _, 5, _, 4, _, _, _],
    [5, _, 7, _, 8, _, 9, _],
    [8, _, 7, _, 6, _, _, _],
    [9, _, 8, _, 7, _, 5, _],
    [6, _, 7, _, 8, _, _, _],
    [7, _, 8, _, 9, _, 8, 7],
    [5, _, _, _, _, _, _, _]
  ];
  // Alternate ending bar on odd passes so the loop doesn't grate.
  var MELODY_ALT_BAR3 = [8, _, 9, _, 10, _, 8, _];
  // Chord roots + pad per bar (all notes belong to the pentatonic scale).
  var PADS = [
    [-12, -8, -5],  // C   (C3 E3 G3 relative to C4=0)
    [-15, -12, -8], // Am  (A2 C3 E3)
    [-12, -8, -5],  // C
    [-17, -15, -10],// Gsus2 (G2 A2 D3)
    [-15, -12, -8], // Am
    [-17, -15, -10],// Gsus2
    [-12, -8, -5],  // C
    [-12, -8, -5]   // C
  ];
  function semis(s) { return 261.6256 * Math.pow(2, s / 12); }
  var LADDER_SEMI = function (i) { return PENT[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5); };

  /** Schedule one eighth-note slot (0..63) of the loop; pass is the loop count. */
  function nightFn(S) { var EIGHTH = S.step, tr = S.tr, MELODY = S.m, MELODY_ALT_BAR3 = S.alt3, PADS = S.pads;
   return function (ctx, dest, t, slot, pass) {
    var bar = Math.floor(slot / 8), step = slot % 8, alt = (pass % 2) === 1;
    var row = (alt && bar === 3) ? MELODY_ALT_BAR3 : MELODY[bar];
    var m = row[step];
    if (m >= 0) {
      // soften the off-beat notes a touch; on odd passes the first bar rings an octave up too
      var peak = (step % 4 === 0) ? 0.55 : 0.42;
      bell(ctx, dest, t, semis(LADDER_SEMI(m) + tr), peak, 1.0);
      if (alt && bar === 0 && step === 0) bell(ctx, dest, t + EIGHTH, semis(LADDER_SEMI(m + 5) + tr), 0.2, 0.7);
    }
    if (step === 0) {
      // soft pad (two detuned triangles per note, slow swell) + a round bass note
      var barLen = EIGHTH * 8, p = PADS[bar];
      for (var i = 0; i < p.length; i++) {
        var f = semis(p[i] + 12 + tr);
        tone(ctx, dest, t, { type: 'triangle', f: f, peak: 0.10, attack: barLen * 0.35, dur: barLen * 1.05, lp: 900 });
      }
      tone(ctx, dest, t, { f: semis(p[0] + tr), peak: 0.35, attack: 0.03, dur: barLen * 0.9 });
    }
    if (step === 4) {
      tone(ctx, dest, t, { f: semis(PADS[bar][0] + 7 + tr), peak: 0.16, attack: 0.03, dur: EIGHTH * 3.5 });
    }
   };
  }


  // ---- DAY song: 16-bar bouncy loop, 124 bpm, C major (pentatonic lead, C-F-G bass).
  // Marimba lead, bass on beats 1 and 3, soft kick, tiny noise-tick hats.
  var DAY_BPM = 124, DEIGHTH = 60 / DAY_BPM / 2;
  var D_P1 = [5, _, 7, 5, 8, _, 7, _], D_P2 = [6, _, 8, 6, 9, _, 8, _],
      D_P3 = [8, 7, 5, _, 7, 5, 4, _], D_P4 = [5, _, 6, 7, 8, _, _, _], D_P4b = [5, _, 7, _, 5, _, _, _],
      D_B1 = [9, _, 8, 9, 10, _, 9, 8], D_B2 = [8, _, 7, 8, 9, _, 8, 7],
      D_B3 = [7, _, 5, 7, 8, _, 7, 5], D_B4 = [6, 7, 8, _, 5, _, _, _];
  var DAY_MELODY = [D_P1, D_P2, D_P3, D_P4,  D_P1, D_P2, D_P3, D_P4b,
                    D_B1, D_B2, D_B3, D_B4,  D_P1, D_P2, D_P3, D_P4];
  // bass root per bar, semitones relative to C4 (C3, F2, G2, A2)
  var DAY_ROOT = [-12, -19, -17, -12,  -12, -19, -17, -12,  -15, -19, -17, -12,  -12, -19, -17, -12];

  function marimba(ctx, dest, t, f, peak) {
    tone(ctx, dest, t, { f: f, peak: peak, attack: 0.004, dur: 0.30 });
    tone(ctx, dest, t, { f: f * 4, peak: peak * 0.22, attack: 0.003, dur: 0.07 });
    tone(ctx, dest, t, { type: 'triangle', f: f * 2, peak: peak * 0.15, attack: 0.004, dur: 0.12 });
  }
  function tick(ctx, dest, t, peak) {                 // soft filtered-noise hat
    var src = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuffer(ctx);
    hp.type = 'bandpass'; hp.frequency.value = 6500; hp.Q.value = 0.8;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    src.connect(hp); hp.connect(g); g.connect(dest);
    src.start(t, Math.random() * 0.5); src.stop(t + 0.06);
  }
  function kick(ctx, dest, t, peak) {                 // soft round kick
    tone(ctx, dest, t, { f: 130, f2: 50, glide: 0.1, peak: peak, attack: 0.006, dur: 0.16 });
  }

  /** One eighth-note slot (0..127) of the 16-bar day loop. */
  function dayFn(S) { var DEIGHTH = S.step, tr = S.tr, M = S.m, R = S.r.map(function (x) { return x + tr; });
   return function (ctx, dest, t, slot, pass) {
    var bar = Math.floor(slot / 8), step = slot % 8, alt = (pass % 2) === 1;
    var m = M[bar][step];
    if (m >= 0) {
      var pk = (step % 4 === 0) ? 0.5 : 0.4;
      marimba(ctx, dest, t, semis(tr + LADDER_SEMI(m)), pk);
      if (alt && bar < 8) marimba(ctx, dest, t, semis(tr + LADDER_SEMI(m + 2)), 0.16);   // harmony on odd passes
    }
    if (alt && bar === 15 && step >= 4 && step % 2 === 0)                             // little rising fill
      marimba(ctx, dest, t, semis(tr + LADDER_SEMI(5 + ((step - 4) * 1.25 | 0))), 0.3);
    if (step === 0 || step === 4) {
      var root = R[bar] + (step === 4 ? 7 : 0);
      tone(ctx, dest, t, { f: semis(root), peak: 0.5, attack: 0.008, dur: DEIGHTH * 3.2 });
      tone(ctx, dest, t, { type: 'triangle', f: semis(root + 12), peak: 0.1, attack: 0.008, dur: DEIGHTH * 1.5, lp: 900 });
      if (!(alt && bar >= 8 && bar < 12)) kick(ctx, dest, t, 0.32);
    }
    tick(ctx, dest, t, step % 2 === 1 ? 0.07 : 0.035);
   };
  }

  // ---- STREET song: 16-bar walking loop, 104 bpm, C major. Same marimba family as the
  // day song, but calmer: oom-pah bass, soft off-beat chords, a woodblock tick on 1 and 3.
  var STREET_BPM = 104, SEIGHTH = 60 / STREET_BPM / 2;
  var S_A1 = [5, _, 7, _, 8, 7, 5, _], S_A2 = [6, _, 8, _, 9, 8, 6, _],
      S_A3 = [8, _, 9, 8, 7, _, 5, _], S_A4 = [7, 5, 6, 7, 5, _, _, _],
      S_B1 = [9, _, 8, 9, 10, _, 9, _], S_B2 = [8, _, 7, 8, 9, _, 8, _],
      S_B3 = [7, 8, 7, 5, 4, _, 5, _], S_B4 = [5, _, 7, _, 5, _, _, _];
  var STREET_MELODY = [S_A1, S_A2, S_A3, S_A4,  S_A1, S_A2, S_A3, S_B4,
                       S_B1, S_B2, S_B3, S_A4,  S_A1, S_A2, S_A3, S_B4];
  var STREET_ROOT = [-12, -19, -17, -12,  -12, -19, -17, -12,  -15, -19, -17, -12,  -12, -19, -17, -12];
  // off-beat chord tone (pentatonic ladder index) per bar
  var STREET_CHORD = [2, 3, 3, 2,  2, 3, 3, 2,  1, 3, 3, 2,  2, 3, 3, 2];

  /** One eighth-note slot (0..127) of the 16-bar street loop. */
  function streetFn(S) { var SEIGHTH = S.step, tr = S.tr, M = S.m, R = S.r.map(function (x) { return x + tr; }), C = S.c;
   return function (ctx, dest, t, slot, pass) {
    var bar = Math.floor(slot / 8), step = slot % 8, alt = (pass % 2) === 1;
    var m = M[bar][step];
    if (m >= 0) {
      marimba(ctx, dest, t, semis(tr + LADDER_SEMI(m)), (step % 4 === 0) ? 0.46 : 0.36);
      if (alt && bar >= 8 && bar < 12) marimba(ctx, dest, t, semis(tr + LADDER_SEMI(m + 2)), 0.14);
    }
    if (step === 0 || step === 4) {
      var root = R[bar] + (step === 4 ? 7 : 0);
      tone(ctx, dest, t, { f: semis(root), peak: 0.42, attack: 0.008, dur: SEIGHTH * 3.2 });
      tone(ctx, dest, t, { type: 'triangle', f: semis(root + 12), peak: 0.08, attack: 0.008, dur: SEIGHTH * 1.5, lp: 900 });
      tone(ctx, dest, t, { f: 900, f2: 600, glide: 0.04, peak: 0.05, attack: 0.003, dur: 0.06 });   // soft wood tock
    }
    if (step === 2 || step === 6) {
      marimba(ctx, dest, t, semis(tr + LADDER_SEMI(C[bar])), 0.13);
      marimba(ctx, dest, t, semis(tr + LADDER_SEMI(C[bar] + 2)), 0.10);
    }
    tick(ctx, dest, t, step % 2 === 1 ? 0.04 : 0.02);
   };
  }

  // ---- POND song: 16-bar floaty loop, 88 bpm, C major pentatonic. Same family, but
  // dreamier: soft bells with a gentle detuned shimmer, one long bass note per bar,
  // and tiny quiet bubbles drifting by instead of a beat.
  var POND_BPM = 88, PEIGHTH = 60 / POND_BPM / 2;
  var P_A1 = [7, _, _, 8, _, 7, _, 5], P_A2 = [5, _, 6, _, 7, _, _, _],
      P_A3 = [8, _, 7, _, 5, _, 6, _], P_A4 = [4, _, 5, _, 7, _, _, _],
      P_B1 = [9, _, _, 8, _, 7, _, 8], P_B2 = [9, _, 10, _, 9, _, _, _],
      P_B3 = [8, _, 7, _, 6, _, 5, _], P_B4 = [5, _, 4, _, 5, _, _, _];
  var POND_MELODY = [P_A1, P_A2, P_A3, P_A4,  P_A1, P_A2, P_A3, P_B4,
                     P_B1, P_B2, P_B3, P_A4,  P_A1, P_A2, P_A3, P_B4];
  var POND_ROOT = [-12, -19, -15, -17,  -12, -19, -15, -17,  -19, -12, -15, -17,  -12, -19, -15, -12];
  var POND_BUBBLE = [0, 3, 5, 2, 6, 1, 4, 7];   // which step a bubble drifts by, per bar (mod 8)

  function floatBell(ctx, dest, t, f, peak) {           // soft bell, slow attack, tiny detuned shimmer
    tone(ctx, dest, t, { f: f, peak: peak, attack: 0.012, dur: 0.9 });
    tone(ctx, dest, t, { f: f * 1.004, peak: peak * 0.35, attack: 0.02, dur: 0.8 });
    tone(ctx, dest, t, { f: f * 3, peak: peak * 0.1, attack: 0.006, dur: 0.25 });
  }

  /** One eighth-note slot (0..127) of the 16-bar pond loop. */
  function pondFn(S) { var PEIGHTH = S.step, tr = S.tr, M = S.m, R = S.r.map(function (x) { return x + tr; });
   return function (ctx, dest, t, slot, pass) {
    var bar = Math.floor(slot / 8), step = slot % 8, alt = (pass % 2) === 1;
    var m = M[bar][step];
    if (m >= 0) {
      floatBell(ctx, dest, t, semis(tr + LADDER_SEMI(m)), (step % 4 === 0) ? 0.40 : 0.32);
      if (alt && bar >= 8 && bar < 12) floatBell(ctx, dest, t, semis(tr + LADDER_SEMI(m + 2)), 0.10);
    }
    if (step === 0) {                                   // one long round bass note per bar
      tone(ctx, dest, t, { f: semis(R[bar]), peak: 0.40, attack: 0.02, dur: PEIGHTH * 7 });
      tone(ctx, dest, t, { type: 'triangle', f: semis(R[bar] + 12), peak: 0.07, attack: 0.02, dur: PEIGHTH * 3, lp: 800 });
    }
    if (step === 4 && (bar % 2) === 1)                  // a soft fifth sway every other bar
      tone(ctx, dest, t, { f: semis(R[bar] + 7), peak: 0.16, attack: 0.02, dur: PEIGHTH * 3 });
    if (step === (POND_BUBBLE[bar % 8] + (alt ? 3 : 0)) % 8) {   // a tiny bubble drifts by
      var f = semis(tr + LADDER_SEMI(12 + ((bar * 3 + step) % 5)));
      tone(ctx, dest, t, { f: f, f2: f * 1.5, glide: 0.06, peak: 0.07, attack: 0.008, dur: 0.12 });
    }
   };
  }

  // ---- HOUSE song: 16-bar tiptoe loop, 104 bpm, C major pentatonic. Sneaky but playful:
  // short pizzicato steps on the beat, a sparse soft-bell tune with lots of rests (tiptoeing),
  // a staccato bass, and a tiny "shh" tick. Quiet, so it stays a game of hide and seek.
  var HOUSE_BPM = 104, HEIGHTH = 60 / HOUSE_BPM / 2;
  var H_A1 = [_, 7, _, 8, _, 7, _, _], H_A2 = [5, _, 6, _, 7, _, _, _],
      H_A3 = [_, 8, _, 9, _, 8, _, 7], H_A4 = [6, _, 5, _, 4, _, _, _],
      H_B1 = [9, _, 8, _, 9, _, 10, _], H_B2 = [9, _, _, 8, _, 7, _, _],
      H_B3 = [_, 7, _, 6, _, 5, _, 6], H_B4 = [5, _, 4, _, 5, _, _, _];
  var HOUSE_MELODY = [H_A1, H_A2, H_A3, H_A4,  H_A1, H_A2, H_A3, H_B4,
                      H_B1, H_B2, H_B3, H_A4,  H_A1, H_A2, H_A3, H_B4];
  var HOUSE_ROOT = [-12, -17, -15, -19,  -12, -17, -15, -19,  -15, -17, -19, -12,  -12, -17, -15, -12];

  /** One eighth-note slot (0..127) of the 16-bar house loop. */
  function houseFn(S) { var HEIGHTH = S.step, tr = S.tr, M = S.m, R = S.r.map(function (x) { return x + tr; });
   return function (ctx, dest, t, slot, pass) {
    var bar = Math.floor(slot / 8), step = slot % 8, alt = (pass % 2) === 1;
    var m = M[bar][step];
    if (m >= 0) {
      bell(ctx, dest, t, semis(tr + LADDER_SEMI(m)), (step % 4 === 0) ? 0.36 : 0.28, 0.5);
      if (alt && bar >= 8 && bar < 12) bell(ctx, dest, t, semis(tr + LADDER_SEMI(m + 2)), 0.09, 0.4);
    }
    if (step === 0 || step === 3 || step === 5) {          // tiptoe steps: short plucks, low
      var root = R[bar] + (step === 3 ? 7 : step === 5 ? 12 : 0);
      tone(ctx, dest, t, { type: 'triangle', f: semis(root), peak: step === 0 ? 0.38 : 0.2, attack: 0.005, dur: 0.14, lp: 1200 });
    }
    if (step === 2 || step === 6) {                         // a tiny two-note pluck, off the beat
      pluck(ctx, dest, t, semis(tr + LADDER_SEMI(R[bar] - tr > -16 ? 7 : 8)), 0.1);
    }
    tick(ctx, dest, t, step % 2 === 1 ? 0.03 : 0.01);
   };
  }

  // ---- PAINT song: 16-bar dreamy loop, 84 bpm, C major pentatonic. Same family, but calmer
  // than the day song: a soft glockenspiel tune with many rests, one slow plucked bass note
  // per bar (and a soft fifth on the third beat of every other bar), no beat at all.
  var PAINT_BPM = 84, PAEIGHTH = 60 / PAINT_BPM / 2;
  var A_A1 = [7, _, _, 9, _, 8, _, _], A_A2 = [7, _, 5, _, _, _, 6, _],
      A_A3 = [8, _, _, 7, _, 9, _, _], A_A4 = [10, _, 9, _, _, _, _, _],
      A_B1 = [9, _, 10, _, 12, _, 10, _], A_B2 = [9, _, _, 8, _, 7, _, _],
      A_B3 = [5, _, 7, _, 6, _, 5, _], A_B4 = [7, _, 5, _, _, _, _, _];
  var PAINT_MELODY = [A_A1, A_A2, A_A3, A_A4,  A_A1, A_A2, A_A3, A_B4,
                      A_B1, A_B2, A_B3, A_A4,  A_A1, A_A2, A_A3, A_B4];
  var PAINT_ROOT = [-12, -17, -15, -19,  -12, -17, -15, -19,  -15, -17, -19, -12,  -12, -17, -15, -12];

  /** One eighth-note slot (0..127) of the 16-bar painting loop. */
  function paintFn(S) { var PAEIGHTH = S.step, tr = S.tr, M = S.m, R = S.r.map(function (x) { return x + tr; });
   return function (ctx, dest, t, slot, pass) {
    var bar = Math.floor(slot / 8), step = slot % 8, alt = (pass % 2) === 1;
    var m = M[bar][step];
    if (m >= 0) {
      bell(ctx, dest, t, semis(tr + LADDER_SEMI(m)), (step % 4 === 0) ? 0.34 : 0.27, 0.7);
      if (alt && bar >= 8 && bar < 12) bell(ctx, dest, t, semis(tr + LADDER_SEMI(m + 2)), 0.08, 0.5);
    }
    if (step === 0)                                      // one slow plucked bass note per bar
      tone(ctx, dest, t, { type: 'triangle', f: semis(R[bar]), peak: 0.36, attack: 0.01, dur: PAEIGHTH * 5, lp: 700 });
    if (step === 4 && (bar % 2) === 1)                   // a soft fifth, every other bar
      tone(ctx, dest, t, { type: 'triangle', f: semis(R[bar] + 7), peak: 0.15, attack: 0.01, dur: PAEIGHTH * 3, lp: 700 });
   };
  }

  /** Soft wet brush swish, ~0.25 s. n (0..8, the pot) picks one note of the pentatonic
   *  scale: band-passed noise tuned to it, plus a very quiet tone on the same note. */
  Synth.brush = function (ctx, dest, t, n) {
    n = Math.max(0, Math.min(8, Math.round(+n || 0)));
    var f = pent(n + 5);
    var src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuffer(ctx);
    bp.type = 'bandpass'; bp.Q.value = 2.2;
    bp.frequency.setValueAtTime(f * 0.8, t);
    bp.frequency.exponentialRampToValueAtTime(f * 1.25, t + 0.22);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.07);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    src.connect(bp); bp.connect(g); g.connect(dest);
    src.start(t, Math.random() * 0.5); src.stop(t + 0.27);
    tone(ctx, dest, t, { f: f, peak: 0.05, attack: 0.06, dur: 0.25, lp: 2500 });
  };

  /** Soft sponge squeak, ~0.2 s: a little rising-falling chirp with damp noise. */
  Synth.wipe = function (ctx, dest, t) {
    tone(ctx, dest, t, { f: 620, f2: 940, glide: 0.1, peak: 0.07, attack: 0.04, dur: 0.2, lp: 2200 });
    tone(ctx, dest, t + 0.06, { f: 1250, f2: 780, glide: 0.1, peak: 0.035, attack: 0.04, dur: 0.14, lp: 2200 });
    var src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuffer(ctx);
    bp.type = 'bandpass'; bp.Q.value = 1.2; bp.frequency.value = 1800;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.07, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    src.connect(bp); bp.connect(g); g.connect(dest);
    src.start(t, Math.random() * 0.5); src.stop(t + 0.22);
  };

  /** Soft cloth or leaf rustle, ~0.3 s: band-passed noise with two small swells. */
  Synth.rustle = function (ctx, dest, t) {
    var src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuffer(ctx);
    bp.type = 'bandpass'; bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(2200, t);
    bp.frequency.exponentialRampToValueAtTime(3400, t + 0.28);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.12, t + 0.05);
    g.gain.linearRampToValueAtTime(0.05, t + 0.12);
    g.gain.linearRampToValueAtTime(0.1, t + 0.18);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    src.connect(bp); bp.connect(g); g.connect(dest);
    src.start(t, Math.random() * 0.5); src.stop(t + 0.32);
  };

  /** Quick soft tippy-taps, ~0.8 s: eight tiny steps that speed up a little and fade away. */
  Synth.scurry = function (ctx, dest, t) {
    var at = 0;
    for (var i = 0; i < 8; i++) {
      var f = (i % 2 ? 900 : 720) * (1 + (Math.random() - 0.5) * 0.08), pk = 0.11 * (1 - i * 0.08);
      tone(ctx, dest, t + at, { f: f, f2: f * 0.7, glide: 0.03, peak: pk, attack: 0.003, dur: 0.045, lp: 2000 });
      tick(ctx, dest, t + at, 0.05 * (1 - i * 0.08));
      at += 0.12 - i * 0.008;
    }
  };

  /** Soft two-tap hoof step, ~0.12 s. k alternates 0/1: second foot a little higher. */
  Synth.clipClop = function (ctx, dest, t, k) {
    var up = ((k | 0) % 2) ? 1.12 : 1, wob = 1 + (Math.random() - 0.5) * 0.06;
    for (var i = 0; i < 2; i++) {
      var tt = t + i * 0.065, f = (i ? 420 : 340) * up * wob;
      tone(ctx, dest, tt, { f: f, f2: f * 0.6, glide: 0.04, peak: i ? 0.10 : 0.14, attack: 0.004, dur: 0.055, lp: 1800 });
      tone(ctx, dest, tt, { type: 'triangle', f: f * 2.4, peak: 0.025, attack: 0.003, dur: 0.03 });
    }
  };

  /** Small door chime: three bell notes, E5 G5 C6. */
  Synth.door = function (ctx, dest, t) {
    var notes = [pent(2), pent(3), pent(5)];
    for (var i = 0; i < notes.length; i++) bell(ctx, dest, t + i * 0.17, notes[i] * (i === 2 ? 2 : 1), 0.2, i === 2 ? 0.8 : 0.5);
  };


  // ---- BAKERY song: 16-bar cozy loop, 112 bpm, C major. Music-box lead (the same bell voice
  // as the lullaby, shorter) over soft pizzicato: plucked bass on beats 1 and 3, little chord
  // plucks on the off-beats, a hush of tick. No kick, so it stays warm and never tiring.
  var BAKE_BPM = 112, BEIGHTH = 60 / BAKE_BPM / 2;
  var K_A1 = [8, _, 7, 5, 7, _, 8, _], K_A2 = [9, _, 8, 7, 8, _, _, _],
      K_A3 = [7, _, 8, 9, 8, 7, 5, _], K_A4 = [6, 7, 8, _, 5, _, _, _],
      K_B1 = [5, _, 7, _, 9, _, 8, 7], K_B2 = [8, _, 9, 10, 9, _, 8, _],
      K_B3 = [7, _, 8, _, 7, 6, 5, _], K_B4 = [5, _, 6, 7, 5, _, _, _];
  var BAKERY_MELODY = [K_A1, K_A2, K_A3, K_A4,  K_A1, K_A2, K_A3, K_B4,
                       K_B1, K_B2, K_B3, K_A4,  K_A1, K_A2, K_A3, K_B4];
  var BAKERY_ROOT = [-12, -17, -19, -12,  -12, -17, -19, -12,  -15, -17, -19, -12,  -12, -17, -19, -12];
  var BAKERY_CHORD = [2, 3, 3, 2,  2, 3, 3, 2,  1, 3, 3, 2,  2, 3, 3, 2];

  function pluck(ctx, dest, t, f, peak) {              // soft pizzicato: short triangle + lowpass
    tone(ctx, dest, t, { type: 'triangle', f: f, peak: peak, attack: 0.005, dur: 0.22, lp: 1400 });
    tone(ctx, dest, t, { f: f * 2, peak: peak * 0.2, attack: 0.004, dur: 0.07 });
  }

  /** One eighth-note slot (0..127) of the 16-bar bakery loop. */
  function bakeryFn(S) { var BEIGHTH = S.step, tr = S.tr, M = S.m, R = S.r.map(function (x) { return x + tr; }), C = S.c;
   return function (ctx, dest, t, slot, pass) {
    var bar = Math.floor(slot / 8), step = slot % 8, alt = (pass % 2) === 1;
    var m = M[bar][step];
    if (m >= 0) {
      bell(ctx, dest, t, semis(tr + LADDER_SEMI(m)), (step % 4 === 0) ? 0.42 : 0.32, 0.7);
      if (alt && bar >= 8 && bar < 12) bell(ctx, dest, t, semis(tr + LADDER_SEMI(m + 2)), 0.10, 0.5);
    }
    if (step === 0 || step === 4) {
      var root = R[bar] + (step === 4 ? 7 : 0);
      pluck(ctx, dest, t, semis(root), 0.42);
    }
    if (step === 2 || step === 6) {
      pluck(ctx, dest, t, semis(tr + LADDER_SEMI(C[bar])), 0.16);
      pluck(ctx, dest, t, semis(tr + LADDER_SEMI(C[bar] + 2)), 0.12);
    }
    tick(ctx, dest, t, step % 2 === 1 ? 0.025 : 0.012);
   };
  }

  // ---- Bakery kitchen sounds (all soft and short).
  /** Oven ding: one clear bell, high and bright but gentle (~1.2 s). */
  Synth.ding = function (ctx, dest, t) {
    bell(ctx, dest, t, pent(10) * 2, 0.22, 1.2);          // C7
    bell(ctx, dest, t + 0.012, pent(10) * 2 * 1.5, 0.05, 0.6);
  };
  /** Soft cream squish: low-passed noise puff with a tiny downward bloop (~0.2 s). */
  Synth.squish = function (ctx, dest, t) {
    var src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuffer(ctx);
    lp.type = 'lowpass'; lp.Q.value = 1.5;
    lp.frequency.setValueAtTime(1200, t);
    lp.frequency.exponentialRampToValueAtTime(400, t + 0.16);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    src.connect(lp); lp.connect(g); g.connect(dest);
    src.start(t, Math.random() * 0.5); src.stop(t + 0.22);
    tone(ctx, dest, t, { f: 320 + Math.random() * 60, f2: 200, glide: 0.12, peak: 0.1, attack: 0.012, dur: 0.16 });
  };
  /** A topping lands: round little "plop" with a soft sparkle on top (~0.2 s). */
  Synth.plop = function (ctx, dest, t) {
    tone(ctx, dest, t, { f: 520, f2: 260, glide: 0.09, peak: 0.26, attack: 0.006, dur: 0.18 });
    tone(ctx, dest, t, { f: 1040, f2: 600, glide: 0.06, peak: 0.05, attack: 0.005, dur: 0.1 });
    bell(ctx, dest, t + 0.04, pent(8) * 2, 0.06, 0.3);
  };
  /** Soft powdery pour, ~0.5 s: a swell of low-passed noise that thins out, with a faint grainy shimmer. */
  Synth.pour = function (ctx, dest, t) {
    var src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuffer(ctx);
    bp.type = 'bandpass'; bp.Q.value = 0.7;
    bp.frequency.setValueAtTime(1500, t);
    bp.frequency.exponentialRampToValueAtTime(2600, t + 0.5);
    lp.type = 'lowpass'; lp.frequency.value = 3200;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.14, t + 0.12);
    g.gain.linearRampToValueAtTime(0.1, t + 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);
    src.connect(bp); bp.connect(lp); lp.connect(g); g.connect(dest);
    src.start(t, Math.random() * 0.5); src.stop(t + 0.55);
    for (var i = 0; i < 3; i++) {   // tiny soft grains landing
      tone(ctx, dest, t + 0.1 + i * 0.12, { f: 1400 + Math.random() * 500, f2: 900, glide: 0.04, peak: 0.02, attack: 0.01, dur: 0.06, lp: 2500 });
    }
  };
  /** Gentle egg crack, ~0.2 s: two tiny soft ticks and a hollow low-passed tap. */
  Synth.crack = function (ctx, dest, t) {
    tick(ctx, dest, t, 0.09);
    tick(ctx, dest, t + 0.045, 0.06);
    tone(ctx, dest, t, { f: 300, f2: 190, glide: 0.1, peak: 0.1, attack: 0.008, dur: 0.15, lp: 1500 });
    tone(ctx, dest, t + 0.07, { f: 700, f2: 480, glide: 0.06, peak: 0.04, attack: 0.008, dur: 0.1, lp: 1800 });
  };
  /** Soft stirring swish, ~0.3 s: band-passed noise that swells and sweeps up then down. */
  Synth.stir = function (ctx, dest, t) {
    var src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuffer(ctx);
    bp.type = 'bandpass'; bp.Q.value = 1.1;
    bp.frequency.setValueAtTime(700, t);
    bp.frequency.exponentialRampToValueAtTime(1800, t + 0.15);
    bp.frequency.exponentialRampToValueAtTime(900, t + 0.3);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.13, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    src.connect(bp); bp.connect(g); g.connect(dest);
    src.start(t, Math.random() * 0.5); src.stop(t + 0.32);
  };
  /** Soft cushioned stack, ~0.25 s: a muffled low thud with a puff of low-passed noise. */
  Synth.thump = function (ctx, dest, t) {
    tone(ctx, dest, t, { f: 190, f2: 100, glide: 0.12, peak: 0.28, attack: 0.012, dur: 0.22, lp: 700 });
    var src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuffer(ctx);
    lp.type = 'lowpass'; lp.frequency.value = 600; lp.Q.value = 0.7;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.1, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    src.connect(lp); lp.connect(g); g.connect(dest);
    src.start(t, Math.random() * 0.5); src.stop(t + 0.17);
  };
  /** Shop bell: two bright bell strikes, a fifth apart (~1.2 s). */
  Synth.shopBell = function (ctx, dest, t) {
    bell(ctx, dest, t, pent(8) * 2, 0.2, 0.9);             // G6
    bell(ctx, dest, t + 0.16, pent(5) * 4, 0.18, 1.0);     // C7
  };
  /** Happy nibble, ~0.4 s: three soft low-passed noise bites with a little hum. k unused. */
  Synth.munch = function (ctx, dest, t) {
    for (var i = 0; i < 3; i++) {
      var tt = t + i * 0.12;
      var src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = noiseBuffer(ctx);
      lp.type = 'lowpass'; lp.frequency.value = 900 + i * 150; lp.Q.value = 1;
      g.gain.setValueAtTime(0.0001, tt);
      g.gain.linearRampToValueAtTime(0.16, tt + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.08);
      src.connect(lp); lp.connect(g); g.connect(dest);
      src.start(tt, Math.random() * 0.5); src.stop(tt + 0.1);
      tone(ctx, dest, tt, { f: 240 + i * 40, f2: 180 + i * 30, glide: 0.07, peak: 0.07, attack: 0.01, dur: 0.1 });
    }
    tone(ctx, dest, t + 0.3, { f: pent(8), peak: 0.05, attack: 0.02, dur: 0.1 });   // contented "mm"
  };


  // ---- Pond sounds (all soft and short).
  /** Soft bubble pop, ~0.12 s. rnd in [0,1) picks one of a pentatonic set of pitches plus
   *  a little drift, so a stream of pops never repeats exactly. */
  Synth.pop = function (ctx, dest, t, rnd) {
    var r = (rnd === undefined) ? Math.random() : rnd;
    var f = pent(7 + Math.floor(r * 5) % 5) * (1 + (r * 7 % 1) * 0.04);
    tone(ctx, dest, t, { f: f, f2: f * 0.6, glide: 0.05, peak: 0.12, attack: 0.004, dur: 0.1 });
    tone(ctx, dest, t, { f: f * 2.5, f2: f * 1.6, glide: 0.03, peak: 0.03, attack: 0.003, dur: 0.05 });
    var src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuffer(ctx);
    bp.type = 'bandpass'; bp.frequency.value = 2200; bp.Q.value = 1.2;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.03, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    src.connect(bp); bp.connect(g); g.connect(dest);
    src.start(t, Math.random() * 0.5); src.stop(t + 0.06);
  };
  /** Squishy "fwump" that rises in pitch (~0.3 s). */
  Synth.flip = function (ctx, dest, t) {
    tone(ctx, dest, t, { f: 180, f2: 460, glide: 0.22, peak: 0.2, attack: 0.02, dur: 0.3, lp: 1200 });
    tone(ctx, dest, t, { type: 'triangle', f: 270, f2: 690, glide: 0.22, peak: 0.07, attack: 0.02, dur: 0.26, lp: 1400 });
    var src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuffer(ctx);
    lp.type = 'lowpass'; lp.Q.value = 1.2;
    lp.frequency.setValueAtTime(400, t);
    lp.frequency.exponentialRampToValueAtTime(1500, t + 0.2);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.09, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    src.connect(lp); lp.connect(g); g.connect(dest);
    src.start(t, Math.random() * 0.5); src.stop(t + 0.3);
  };
  /** Octopus giggle, ~0.6 s: six bright chirps, each rising, the pattern bobbing up and down. */
  Synth.giggle = function (ctx, dest, t) {
    var base = [0, 2, 1, 3, 2, 4];
    for (var i = 0; i < base.length; i++) {
      var tt = t + i * 0.085, f = pent(10 + base[i]);
      tone(ctx, dest, tt, { f: f, f2: f * 1.25, glide: 0.05, peak: 0.13, attack: 0.008, dur: 0.1 });
      tone(ctx, dest, tt, { f: f * 2, f2: f * 2.5, glide: 0.05, peak: 0.03, attack: 0.008, dur: 0.07 });
    }
    bell(ctx, dest, t + 0.5, pent(14), 0.08, 0.3);        // a last little sparkle
  };

  // ---- Song generator: a small seeded melody maker, so every place gets several fixed songs
  // (same seed, same song). All notes are on the pentatonic ladder, phrases are 4 bars
  // (A, A with a new ending, B, A with the home ending), the last note of a phrase is a home
  // tone, and each style has its own rhythm masks (1 = a note on that eighth, 0 = rest).
  function rng(seed) {                                  // mulberry32
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pickOf(r, arr) { return arr[Math.floor(r() * arr.length)]; }
  var MOVES = [-2, -1, -1, -1, 0, 1, 1, 1, 2], HOME = [4, 5, 7, 9];
  function genPhrase(r, st, start, bars, open) {
    var out = [], idx = start;
    for (var b = 0; b < bars; b++) {
      var last = b === bars - 1, mask = pickOf(r, last && !open ? st.end : st.rhy), row = [], lastOn = -1;
      for (var s = 0; s < 8; s++) {
        if (mask[s]) { idx = Math.max(st.lo, Math.min(st.hi, idx + pickOf(r, MOVES))); row.push(idx); lastOn = s; }
        else row.push(_);
      }
      if (last && !open && lastOn >= 0) {                // land on the nearest home tone
        var best = HOME[0];
        for (var h = 0; h < HOME.length; h++) if (HOME[h] <= st.hi && Math.abs(HOME[h] - idx) < Math.abs(best - idx)) best = HOME[h];
        row[lastOn] = best; idx = best;
      }
      out.push(row);
    }
    return out;
  }
  function endOnTonic(rows) {                           // the song's last note is the key note
    var row = rows[rows.length - 1];
    for (var i = 7; i >= 0; i--) if (row[i] >= 0) { row[i] = 5; break; }
  }
  var RC = -12, RF = -19, RG = -17, RA = -15;           // bass roots (semitones from C4): C F G Am
  var CHORD_OF = {}; CHORD_OF[RC] = 2; CHORD_OF[RF] = 4; CHORD_OF[RG] = 3; CHORD_OF[RA] = 2;
  var PROGS = [[RC, RF, RG, RC], [RC, RA, RF, RG], [RC, RG, RA, RF], [RC, RF, RC, RG], [RA, RF, RC, RG]];
  /** 16 bars: {m: melody rows, r: root per bar, c: off-beat chord tone per bar}. */
  function genSong(seed, st) {
    var r = rng(seed), A = genPhrase(r, st, pickOf(r, [5, 6, 7]), 4), B = genPhrase(r, st, pickOf(r, [7, 8, 9]), 4);
    var A2 = A.slice(0, 3).concat(genPhrase(r, st, 6, 1)), A3 = A.slice(0, 3).concat(genPhrase(r, st, 5, 1));
    var m = A.concat(A2, B, A3), pa = pickOf(r, PROGS), pb = pickOf(r, PROGS), roots = pa.concat(pa, pb, pa);
    endOnTonic(m); roots[15] = RC;
    return { m: m, r: roots, c: roots.map(function (x) { return CHORD_OF[x]; }) };
  }
  // rhythm masks per style
  var RHY = {
    bounce: { lo: 4, hi: 9,
      rhy: [[1,0,1,1,1,0,1,0], [1,0,1,0,1,1,1,0], [1,1,0,1,1,0,1,0], [1,0,1,1,0,1,1,0]],
      end: [[1,0,1,0,1,0,0,0], [1,0,1,1,1,0,0,0]] },
    walk: { lo: 4, hi: 9,
      rhy: [[1,0,1,0,1,1,1,0], [1,0,1,1,1,0,1,0], [1,0,1,0,1,0,1,1]],
      end: [[1,0,1,0,1,0,0,0], [1,0,1,1,0,0,0,0]] },
    dream: { lo: 4, hi: 9,
      rhy: [[1,0,0,1,0,1,0,0], [1,0,1,0,0,0,1,0], [1,0,0,0,1,0,1,0], [0,0,1,0,1,0,0,1]],
      end: [[1,0,1,0,0,0,0,0], [1,0,0,1,0,0,0,0]] },
    tiptoe: { lo: 4, hi: 9,
      rhy: [[0,1,0,1,0,1,0,0], [1,0,0,1,0,1,0,1], [0,1,0,0,1,0,1,0]],
      end: [[1,0,1,0,0,0,0,0], [0,1,0,1,0,0,0,0]] },
    lull: { lo: 4, hi: 9,
      rhy: [[1,0,1,0,1,0,1,0], [1,0,1,0,1,0,0,0], [1,0,0,0,1,0,1,0]],
      end: [[1,0,0,0,0,0,0,0], [1,0,1,0,0,0,0,0]] }
  };
  function bpmStep(bpm) { return 60 / bpm / 2; }
  /** One day song: fn is a factory (dayFn...), data the 16-bar spec, tr the key in semitones. */
  function make(fn, bpm, tr, data) {
    data.step = bpmStep(bpm); data.tr = tr;
    return { slots: 128, loops: 2, step: data.step, bpm: bpm, tr: tr, fn: fn(data), gain: 0.7 };
  }
  function gen(fn, bpm, tr, seed, style) { return make(fn, bpm, tr, genSong(seed, RHY[style])); }

  // ---- Night: three lullabies (8 bars, 3 passes each). The generated ones use soft pads.
  var PADC = { C: [-12, -8, -5], A: [-15, -12, -8], G: [-17, -15, -10] };
  var LULL_PROGS = [['C', 'A', 'C', 'G', 'A', 'G', 'C', 'C'], ['C', 'G', 'A', 'G', 'C', 'A', 'G', 'C'], ['A', 'C', 'G', 'C', 'A', 'G', 'C', 'C']];
  function genLull(seed, bpm, tr, prog) {
    var r = rng(seed), st = RHY.lull, A = genPhrase(r, st, 5, 4), B = genPhrase(r, st, 7, 4);
    var m = A.concat(B), alt3 = genPhrase(r, st, 7, 1, true)[0];
    endOnTonic(m);
    var d = { m: m, alt3: alt3, pads: LULL_PROGS[prog].map(function (k) { return PADC[k]; }), step: bpmStep(bpm), tr: tr };
    return { slots: 64, loops: 3, step: d.step, bpm: bpm, tr: tr, fn: nightFn(d), gain: 1 };
  }

  // ---- STREET ANTHEM (original): 32 bars, 124 bpm, in D (tr 2). Verse (8 bars, sparse and
  // stepwise, half-time kick) -> pre-chorus (4 bars climbing, the last bar a "power-up" riser:
  // a noise sweep, a gliding tone and rising claps) -> chorus (8 bars, the hook leaps up and
  // is sung twice) -> pre-chorus again -> chorus again, now with a low double. Shiny bells and
  // marimba on top, soft plucked chords on the off-beats, a gentle kick and soft hand-claps.
  var AN_BPM = 124;
  var AN_V = [[7,_,_,5,6,_,7,_], [9,_,7,_,6,_,5,_], [5,_,6,7,_,_,6,5], [4,_,5,_,6,_,_,_],
              [7,_,_,5,6,_,7,_], [9,_,10,_,9,_,7,_], [8,_,7,6,7,_,5,_], [6,_,5,_,6,7,_,_]];
  var AN_P = [[5,_,6,_,7,_,8,_], [6,_,7,_,8,_,9,_], [7,7,8,8,9,9,10,10], [10,_,_,_,_,_,_,_]];
  var AN_C = [[10,_,10,9,10,_,11,_], [10,_,9,_,7,_,_,_], [9,_,9,7,9,_,10,_], [9,_,7,_,5,_,_,_],
              [10,_,10,9,10,_,11,_], [12,_,11,_,10,_,9,_], [11,_,10,9,10,_,9,7], [10,_,9,_,10,_,_,_]];
  var AN_C2 = AN_C.slice(0, 7).concat([[10,_,_,_,_,_,_,_]]);
  var AN_MELODY = AN_V.concat(AN_P, AN_C, AN_P, AN_C2);
  var AN_ROOT = [RA, RF, RC, RG, RA, RF, RC, RG,   RF, RG, RF, RG,
                 RF, RC, RG, RA, RF, RC, RG, RC,   RF, RG, RF, RG,
                 RF, RC, RG, RA, RF, RC, RG, RC];

  function clap(ctx, dest, t, peak) {                   // soft hand-clap: two quick noise puffs
    for (var k = 0; k < 2; k++) {
      var src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain(), tt = t + k * 0.012;
      src.buffer = noiseBuffer(ctx);
      bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.9;
      g.gain.setValueAtTime(0.0001, tt);
      g.gain.linearRampToValueAtTime(peak * (k ? 1 : 0.6), tt + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, tt + (k ? 0.1 : 0.03));
      src.connect(bp); bp.connect(g); g.connect(dest);
      src.start(tt, Math.random() * 0.5); src.stop(tt + 0.12);
    }
  }
  function riser(ctx, dest, t, len) {                   // power-up sweep over `len` seconds
    var src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuffer(ctx); src.loop = true;
    bp.type = 'bandpass'; bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(500, t); bp.frequency.exponentialRampToValueAtTime(5200, t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.11, t + len * 0.95);
    g.gain.linearRampToValueAtTime(0.0001, t + len);
    src.connect(bp); bp.connect(g); g.connect(dest);
    src.start(t); src.stop(t + len + 0.02);
    tone(ctx, dest, t, { type: 'triangle', f: 330, f2: 1320, glide: len * 0.95, peak: 0.07, attack: len * 0.3, dur: len, lp: 3000 });
  }
  function anthemFn(S) {
    var STEP = S.step, tr = S.tr, M = S.m, R = S.r.map(function (x) { return x + tr; });
    return function (ctx, dest, t, slot, pass) {
      var bar = Math.floor(slot / 8), step = slot % 8;
      var chorus = (bar >= 12 && bar < 20) || bar >= 24, pre = (bar >= 8 && bar < 12) || (bar >= 20 && bar < 24);
      var rise = bar === 11 || bar === 23, root = R[bar], minor = S.r[bar] === RA;
      var m = M[bar][step];
      if (m >= 0) {
        var pk = (step % 4 === 0) ? 0.44 : 0.36;
        bell(ctx, dest, t, semis(tr + LADDER_SEMI(m)), pk, 0.7);
        if (chorus) marimba(ctx, dest, t, semis(tr + LADDER_SEMI(m)), 0.2);
        if (bar >= 24) marimba(ctx, dest, t, semis(tr + LADDER_SEMI(m - 5)), 0.2);       // low double, last chorus
        else if (chorus && bar >= 16) bell(ctx, dest, t, semis(tr + LADDER_SEMI(m + 2)), 0.1, 0.5);
      }
      // bass: beats 1 and 3 in the verse, a steady pulse from the pre-chorus on
      if (step === 0 || step === 4 || ((chorus || pre) && !rise && (step === 2 || step === 6)))
        tone(ctx, dest, t, { f: semis(root + (step === 4 ? 7 : 0)), peak: chorus ? 0.46 : 0.4, attack: 0.008, dur: STEP * (step % 2 ? 1.5 : 2.6) });
      if (step === 0 || step === 4 || (chorus && (step === 2 || step === 6))) { if (!rise) kick(ctx, dest, t, chorus ? 0.3 : 0.24); }
      if ((step === 2 || step === 6) && !rise) clap(ctx, dest, t, chorus ? 0.1 : 0.06);
      // shiny off-beat chord plucks (chorus: every off-beat, verse: bars alternate)
      if (step % 2 === 1 && (chorus || pre) && !rise || (step === 3 && !chorus && !pre)) {
        pluck(ctx, dest, t, semis(root + 24), 0.07);
        pluck(ctx, dest, t, semis(root + 24 + (minor ? 3 : 4)), 0.05);
        pluck(ctx, dest, t, semis(root + 31), 0.05);
      }
      if (rise) {
        if (step === 0) riser(ctx, dest, t, STEP * 8);
        if (step >= 4) clap(ctx, dest, t, 0.04 + (step - 4) * 0.025);                   // rising claps
        if (step === 0) kick(ctx, dest, t, 0.24);
      }
      tick(ctx, dest, t, chorus ? 0.05 : step % 2 === 1 ? 0.035 : 0.015);
    };
  }

  // ---- XMAS songs (the house in December): cozy and gentle. A celesta-like bell tune over
  // soft sleigh bells on the off-beats and one warm plucked bass note per half bar. Song 0 is
  // the chorus of "Jingle Bells" (J. Pierpont, 1857) and song 1 "Deck the Halls" (Welsh
  // tune, 1700s): both public domain. Song 2 is an original tune from the seeded melody maker.
  // Their notes are semitones from C4 (S.abs); generated songs use the pentatonic ladder.
  var XMAS_BPM = 104;
  var JB = [[4,_,4,_,4,_,_,_], [4,_,4,_,4,_,_,_], [4,_,7,_,0,_,_,2], [4,_,_,_,_,_,_,_],
            [5,_,5,_,5,_,_,5], [5,_,4,_,4,_,4,4], [4,_,2,_,2,_,4,_], [2,_,_,_,7,_,_,_]];
  var JB_SONG = { abs: true, m: JB.concat(JB.slice(0, 7), [[0,_,_,_,_,_,_,_]]).map(function (r) {
      return r.map(function (x) { return x < 0 ? x : x + 12; }); }),
    r: [-12, -12, -12, -12, -19, -12, -17, -17,  -12, -12, -12, -12, -19, -12, -17, -12] };
  var DH = [[7,_,_,5,4,_,2,_], [0,_,2,_,4,_,0,_], [2,4,5,_,2,_,_,_], [4,_,_,2,0,_,_,_],
            [7,_,_,5,4,_,2,_], [0,_,2,_,4,_,0,_], [2,4,5,_,2,_,_,_], [4,_,_,2,0,_,_,_]];
  var DH_SONG = { abs: true, m: DH.concat(DH).map(function (r) { return r.map(function (x) { return x < 0 ? x : x + 12; }); }),
    r: [-12, -12, -17, -12, -12, -19, -17, -12,  -12, -12, -17, -12, -12, -19, -17, -12] };

  /** A soft sleigh-bell jingle: a quick burst of high-passed noise with two tiny silvery tones. */
  function jingle(ctx, dest, t, peak) {
    var src = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuffer(ctx);
    hp.type = 'highpass'; hp.frequency.value = 5500;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    src.connect(hp); hp.connect(g); g.connect(dest);
    src.start(t, Math.random() * 0.5); src.stop(t + 0.18);
    tone(ctx, dest, t, { f: 4200, peak: peak * 0.3, attack: 0.005, dur: 0.14, lp: 6000 });
    tone(ctx, dest, t + 0.02, { f: 5600, peak: peak * 0.2, attack: 0.005, dur: 0.1, lp: 6500 });
  }
  /** One eighth-note slot (0..127) of a 16-bar Christmas song. */
  function xmasFn(S) { var STEP = S.step, tr = S.tr, M = S.m, R = S.r.map(function (x) { return x + tr; });
   return function (ctx, dest, t, slot, pass) {
    var bar = Math.floor(slot / 8), step = slot % 8;
    var m = M[bar][step];
    if (m >= 0) {
      var f = semis(tr + (S.abs ? m : LADDER_SEMI(m)));
      bell(ctx, dest, t, f, (step % 4 === 0) ? 0.32 : 0.26, 0.8);
      if (pass % 2 === 1 && step % 4 === 0) bell(ctx, dest, t, f * 2, 0.05, 0.5);   // a little sparkle on the repeat
    }
    if (step === 0 || step === 4)                                   // warm plucked bass, twice a bar
      tone(ctx, dest, t, { type: 'triangle', f: semis(R[bar] + (step === 4 ? 7 : 0)), peak: 0.3, attack: 0.01, dur: STEP * 3, lp: 700 });
    if (step === 2 || step === 6) {                                 // soft chord pluck on the off-beat
      pluck(ctx, dest, t, semis(R[bar] + 24), 0.05);
      pluck(ctx, dest, t, semis(R[bar] + 28), 0.035);
    }
    if (step % 2 === 1) jingle(ctx, dest, t, step === 3 || step === 7 ? 0.05 : 0.035);   // sleigh bells
   };
  }

  Synth.nightSlot = nightFn({ m: MELODY, alt3: MELODY_ALT_BAR3, pads: PADS, step: EIGHTH, tr: 0 });
  Synth.musicSlot = Synth.nightSlot;   // backwards-compatible name
  Synth.daySlot = dayFn({ m: DAY_MELODY, r: DAY_ROOT, step: DEIGHTH, tr: 0 });
  Synth.streetSlot = streetFn({ m: STREET_MELODY, r: STREET_ROOT, c: STREET_CHORD, step: SEIGHTH, tr: 0 });
  Synth.pondSlot = pondFn({ m: POND_MELODY, r: POND_ROOT, step: PEIGHTH, tr: 0 });
  Synth.houseSlot = houseFn({ m: HOUSE_MELODY, r: HOUSE_ROOT, step: HEIGHTH, tr: 0 });
  Synth.paintSlot = paintFn({ m: PAINT_MELODY, r: PAINT_ROOT, step: PAEIGHTH, tr: 0 });
  Synth.xmasJB = xmasFn(Object.assign({ step: bpmStep(XMAS_BPM), tr: 0 }, JB_SONG));
  Synth.bakerySlot = bakeryFn({ m: BAKERY_MELODY, r: BAKERY_ROOT, c: BAKERY_CHORD, step: BEIGHTH, tr: 0 });

  // SONGS[key] = the songs of one place ('day' is the star game). Song 0 is the first one ever
  // written for that place; the others come from the generator (fixed seeds, other tempo and key).
  var SONGS = {
    night: [
      { slots: 64, loops: 3, step: EIGHTH, bpm: BPM, tr: 0, fn: Synth.nightSlot, gain: 1 },
      genLull(7001, 88, -5, 1), genLull(7002, 100, 2, 2)
    ],
    day: [
      { slots: 128, loops: 2, step: DEIGHTH, bpm: DAY_BPM, tr: 0, fn: Synth.daySlot, gain: 0.7 },
      gen(dayFn, 132, 2, 1101, 'bounce'), gen(dayFn, 116, -3, 1102, 'bounce')
    ],
    street: [
      { slots: 128, loops: 2, step: SEIGHTH, bpm: STREET_BPM, tr: 0, fn: Synth.streetSlot, gain: 0.7 },
      gen(streetFn, 112, 2, 2101, 'walk'), gen(streetFn, 96, -2, 2102, 'walk'),
      { slots: 256, loops: 1, step: bpmStep(AN_BPM), bpm: AN_BPM, tr: 2, gain: 0.7, anthem: true,
        fn: anthemFn({ m: AN_MELODY, r: AN_ROOT, step: bpmStep(AN_BPM), tr: 2 }) }
    ],
    bakery: [
      { slots: 128, loops: 2, step: BEIGHTH, bpm: BAKE_BPM, tr: 0, fn: Synth.bakerySlot, gain: 0.7 },
      gen(bakeryFn, 104, 2, 3101, 'walk'), gen(bakeryFn, 120, -3, 3102, 'bounce')
    ],
    pond: [
      { slots: 128, loops: 2, step: PEIGHTH, bpm: POND_BPM, tr: 0, fn: Synth.pondSlot, gain: 0.7 },
      gen(pondFn, 96, 3, 4101, 'dream'), gen(pondFn, 80, -2, 4102, 'dream')
    ],
    house: [
      { slots: 128, loops: 2, step: HEIGHTH, bpm: HOUSE_BPM, tr: 0, fn: Synth.houseSlot, gain: 0.7 },
      gen(houseFn, 112, -3, 5101, 'tiptoe'), gen(houseFn, 96, 2, 5102, 'tiptoe')
    ],
    paint: [
      { slots: 128, loops: 2, step: PAEIGHTH, bpm: PAINT_BPM, tr: 0, fn: Synth.paintSlot, gain: 0.7 },
      gen(paintFn, 92, 2, 6101, 'dream'), gen(paintFn, 76, -3, 6102, 'dream')
    ],
    xmas: [
      { slots: 128, loops: 2, step: bpmStep(XMAS_BPM), bpm: XMAS_BPM, tr: 0, fn: Synth.xmasJB, gain: 0.7 },
      make(xmasFn, 112, 0, Object.assign({ abs: true }, DH_SONG)),
      gen(xmasFn, 96, 2, 8101, 'dream')
    ]
  };
  var ANTHEM = 3;   // SONGS.street[3]: the first song every time the street music starts
  var KEYS = ['day', 'street', 'bakery', 'pond', 'house', 'paint', 'xmas', 'night'];
  var XFADE = 3;   // seconds, mood crossfade

  // ---------------------------------------------------------------- runtime
  var ctx = null, master = null, sfxBus = null, musicBus = null, comp = null;
  var muted = false, suspended = false, musicStarted = false, unlockedSpeech = false;
  var musicTimer = null, nextSlotTime = 0, slotCounter = 0;
  var mood = 'day', place = 'stars', songBus = {};
  // A song is {key, idx}: key is 'day' (the star game), 'street', 'bakery', 'pond', 'house',
  // 'paint' or 'night'; idx is one of SONGS[key]. cur plays now (null before init), pending
  // starts at the next bar line, want is the target of the last setPlace / setMood.
  var cur = null, pending = null, lastIdx = {};
  function wantKey() { return mood === 'night' ? 'night' : (place === 'street' || place === 'bakery' || place === 'pond' || place === 'house' || place === 'paint' || place === 'xmas' ? place : 'day'); }
  function songOf(s) { return SONGS[s.key][s.idx]; }
  function busOf(s) { return songBus[s.key + ':' + s.idx]; }
  /** A random song of the place, never the same as the last one chosen for it. */
  function choose(key) {
    var n = SONGS[key].length, i = Math.floor(Math.random() * n);
    if (n > 1 && i === lastIdx[key]) i = (i + 1 + Math.floor(Math.random() * (n - 1))) % n;
    lastIdx[key] = i;
    return i;
  }
  var want = { key: 'day', idx: choose('day') };
  var lastBubble = 0, lastSquish = 0, lastClink = -1e9, lastRustle = -1e9, lastBrush = -1e9, lastWipe = -1e9, lastStir = -1e9, stepFlip = false;

  try {
    var saved = window.localStorage.getItem(MUTE_KEY);
    if (saved === null) saved = window.localStorage.getItem('stella.muted');   // key before the rename
    muted = saved === '1';
  } catch (e) { muted = false; }

  function ensureCtx() {
    if (ctx) return ctx;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      comp = ctx.createDynamicsCompressor();       // gentle limiter so overlaps never clip
      comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 8;
      comp.attack.value = 0.004; comp.release.value = 0.2;
      master = ctx.createGain();
      master.gain.value = muted ? 0 : LEVELS.master;
      sfxBus = ctx.createGain(); sfxBus.gain.value = LEVELS.sfx;
      musicBus = ctx.createGain(); musicBus.gain.value = LEVELS.music;
      sfxBus.connect(master); musicBus.connect(master);
      // one sub-bus per song, so moods can be crossfaded under the shared (ducked) musicBus
      retarget(); cur = { key: want.key, idx: want.idx }; pending = null;
      KEYS.forEach(function (k) {
        SONGS[k].forEach(function (song, i) {
          var id = k + ':' + i;
          songBus[id] = ctx.createGain();
          songBus[id].gain.value = (k === cur.key && i === cur.idx) ? song.gain : 0;
          songBus[id].connect(musicBus);
        });
      });
      master.connect(comp); comp.connect(ctx.destination);
    } catch (e) { ctx = null; }
    return ctx;
  }

  function ramp(param, value, secs) {
    try {
      var t = ctx.currentTime;
      param.cancelScheduledValues(t);
      param.setValueAtTime(param.value, t);
      param.linearRampToValueAtTime(value, t + secs);
    } catch (e) { /* ignore */ }
  }

  /** Point `want` at the song the mood and place ask for. Going to another place picks a random
   *  song of it (never the one chosen last; the street always starts with its anthem); staying on the key that plays keeps that song. */
  function retarget() {
    var w = wantKey();
    if (w === want.key) return;
    if (cur && w === cur.key) want = { key: w, idx: cur.idx };
    else if (w === 'street') { lastIdx.street = ANTHEM; want = { key: w, idx: ANTHEM }; }   // the anthem comes first
    else want = { key: w, idx: choose(w) };
  }
  /** Move to the wanted song: at the next bar line if music runs, else at once. */
  function applySong() {
    retarget();
    if (!ctx || !cur) return;                          // before init(): remembered, used at start
    var same = want.key === cur.key && want.idx === cur.idx;
    if (musicTimer) { pending = same ? null : { key: want.key, idx: want.idx }; return; }
    busOf(cur).gain.value = 0; busOf(want).gain.value = songOf(want).gain;
    cur = { key: want.key, idx: want.idx }; pending = null; slotCounter = 0;
  }

  // ---- music scheduler (lookahead): setInterval + AudioContext time
  /** Crossfade to another song starting at audio time T. */
  function switchSong(next, T) {
    var out = busOf(cur).gain, inn = busOf(next).gain;
    out.cancelScheduledValues(T); out.setValueAtTime(out.value, T); out.linearRampToValueAtTime(0, T + XFADE);
    inn.cancelScheduledValues(T); inn.setValueAtTime(inn.value, T); inn.linearRampToValueAtTime(songOf(next).gain, T + XFADE);
    cur = { key: next.key, idx: next.idx }; pending = null; slotCounter = 0;
  }
  function musicTick() {
    if (!ctx || suspended || ctx.state !== 'running') return;
    var horizon = ctx.currentTime + 0.35;
    if (nextSlotTime < ctx.currentTime - 0.1) nextSlotTime = ctx.currentTime + 0.05; // fell behind
    while (nextSlotTime < horizon) {
      if (slotCounter % 8 === 0) {                       // bar boundary
        var s0 = songOf(cur);
        if (!pending && slotCounter >= s0.slots * s0.loops) {   // the song ended: another one of this place
          lastIdx[cur.key] = cur.idx;
          want = { key: cur.key, idx: choose(cur.key) };
          pending = { key: want.key, idx: want.idx };
        }
        if (pending) switchSong(pending, nextSlotTime);
      }
      var song = songOf(cur), slot = slotCounter % song.slots, pass = Math.floor(slotCounter / song.slots);
      try { song.fn(ctx, busOf(cur), nextSlotTime, slot, pass); } catch (e) { /* keep going */ }
      nextSlotTime += song.step;
      slotCounter++;
    }
  }
  function startMusic() {
    if (musicTimer || !ctx) return;
    nextSlotTime = ctx.currentTime + 0.1;
    musicTimer = setInterval(musicTick, 60);
  }
  function stopMusic() {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  }

  // ---- speech / recorded voice
  var VOICE_TEXT = { via: 'Si vola!', bravissima: 'Bravissima!', laviamo: 'Laviamoli!', puliti: 'Che puliti!', andiamo: 'Andiamo!',
    chebuona: 'Che buona!', grazie: 'Grazie!', preso: 'Preso!',
    trovato: 'Trovato!', cucu: 'Cuc\u00f9!', dipingiamo: 'Dipingiamo!', chebello: 'Che bello!' };
  // Recorded voice files. Add a key here after dropping assets/sounds/<key>.mp3,
  // e.g. ['bravissima', 'via']. Keys not listed use the browser's Italian voice,
  // so nothing is requested for missing files.
  var RECORDED = [];
  var files = {};   // key -> { el, ok }
  RECORDED.forEach(function (key) {
    try {
      var el = new Audio();
      var rec = { el: el, ok: false };
      el.preload = 'auto';
      el.addEventListener('canplaythrough', function () { rec.ok = true; });
      el.addEventListener('error', function () { rec.ok = false; });
      el.src = 'assets/sounds/' + key + '.mp3';
      files[key] = rec;
    } catch (e) { /* no HTMLAudio */ }
  });

  var synth = (typeof window !== 'undefined' && window.speechSynthesis) || null;
  var itVoice = null;
  function pickVoice() {
    try {
      var vs = synth.getVoices() || [];
      itVoice = null;
      for (var i = 0; i < vs.length; i++) {
        if (/^it([-_]|$)/i.test(vs[i].lang)) { itVoice = vs[i]; if (vs[i].localService) break; }
      }
    } catch (e) { /* ignore */ }
  }
  if (synth) {
    pickVoice();
    try { synth.onvoiceschanged = pickVoice; } catch (e) { /* ignore */ }
  }

  var duckTimer = null, currentFile = null;
  function duck(on) {
    if (!ctx) return;
    ramp(musicBus.gain, on ? LEVELS.music * LEVELS.duck : LEVELS.music, on ? 0.12 : 0.4);
  }
  function endVoice() {
    if (duckTimer) { clearTimeout(duckTimer); duckTimer = null; }
    duck(false);
  }
  function cancelVoice() {
    try { if (synth) synth.cancel(); } catch (e) { /* ignore */ }
    try { if (currentFile) { currentFile.pause(); currentFile = null; } } catch (e) { /* ignore */ }
  }
  function speak(text) {
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return false;
    try {
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'it-IT';
      if (itVoice) u.voice = itVoice;
      u.pitch = 1.3; u.rate = 0.95; u.volume = 1;
      u.onend = u.onerror = endVoice;
      synth.speak(u);
      return true;
    } catch (e) { return false; }
  }

  // --------------------------------------------------------------- public API
  /** Fire a one-shot synth voice on the sfx bus (respects mute/suspend). */
  function playSfx(fn, arg) {
    try {
      if (muted || suspended) return;
      if (!ensureCtx()) return;
      if (ctx.state === 'suspended') ctx.resume();
      fn(ctx, sfxBus, ctx.currentTime + 0.01, arg);
    } catch (e) { /* never throw into the game */ }
  }

  var Sound = {
    init: function () {
      try {
        if (!ensureCtx()) return;
        if (ctx.state === 'suspended' && !suspended) {
          var p = ctx.resume(); if (p && p.catch) p.catch(function () {});
        }
        if (!musicStarted) { musicStarted = true; startMusic(); }
        if (!unlockedSpeech && synth && typeof SpeechSynthesisUtterance !== 'undefined') {
          unlockedSpeech = true;
          var u = new SpeechSynthesisUtterance('');
          u.volume = 0; u.lang = 'it-IT';
          synth.speak(u);
        }
      } catch (e) { /* silent game */ }
    },
    isMuted: function () { return muted; },
    setMuted: function (m) {
      muted = !!m;
      try { window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) { /* ignore */ }
      try {
        if (ctx) ramp(master.gain, muted ? 0 : LEVELS.master, 0.15);
        if (muted) { cancelVoice(); endVoice(); }
      } catch (e) { /* ignore */ }
    },
    toggleMute: function () { Sound.setMuted(!muted); return muted; },

    /** 'day' (bouncy, default) or 'night' (lullaby). Crossfades over ~3 s at a bar boundary. */
    setMood: function (m) {
      try {
        if (m !== 'day' && m !== 'night') return;
        if (m === mood) return;
        mood = m;
        applySong();
      } catch (e) { /* ignore */ }
    },
    getMood: function () { return mood; },
    /** 'street', 'bakery', 'pond', 'house', 'paint', 'xmas' (the house in December) or 'stars': which day song plays. Night stays the shared lullaby. */
    setPlace: function (p) {
      try {
        if (p !== 'street' && p !== 'bakery' && p !== 'pond' && p !== 'house' && p !== 'paint' && p !== 'xmas' && p !== 'stars') return;
        if (p === place) return;
        place = p;
        applySong();
      } catch (e) { /* ignore */ }
    },

    star: function (n) { playSfx(Synth.star, n || 0); },
    bubble: function () {
      var now = (window.performance && performance.now) ? performance.now() : Date.now();
      if (now - lastBubble < 90) return;
      lastBubble = now;
      playSfx(Synth.bubble, Math.random());
    },
    boing: function () { playSfx(Synth.boing); },
    splat: function () { playSfx(Synth.splat); },
    fanfare: function () { playSfx(Synth.fanfare); },
    sparkle: function () { playSfx(Synth.sparkle); },
    clipClop: function () { stepFlip = !stepFlip; playSfx(Synth.clipClop, stepFlip ? 1 : 0); },
    door: function () { playSfx(Synth.door); },
    ding: function () { playSfx(Synth.ding); },
    squish: function () {
      var now = (window.performance && performance.now) ? performance.now() : Date.now();
      if (now - lastSquish < 150) return;
      lastSquish = now;
      playSfx(Synth.squish);
    },
    clink: function () {
      try {
        var now = (window.performance && performance.now) ? performance.now() : Date.now();
        if (now - lastClink < 125) return;   // at most 8 per second
        lastClink = now;
        playSfx(Synth.clink, Math.random());
      } catch (e) { /* never throw into the game */ }
    },
    jarPop: function () { playSfx(Synth.jarPop); },
    plop: function () { playSfx(Synth.plop); },
    bell: function () { playSfx(Synth.shopBell); },
    munch: function () { playSfx(Synth.munch); },
    pop: function () { playSfx(Synth.pop, Math.random()); },
    flip: function () { playSfx(Synth.flip); },
    giggle: function () { playSfx(Synth.giggle); },
    rustle: function () {
      try {
        var now = (window.performance && performance.now) ? performance.now() : Date.now();
        if (now - lastRustle < 250) return;   // at most 4 per second
        lastRustle = now;
        playSfx(Synth.rustle);
      } catch (e) { /* never throw into the game */ }
    },
    scurry: function () { playSfx(Synth.scurry); },
    /** A wet brush swish; n (0..8) is the pot's index, one note of the pentatonic scale. At most 8 per second. */
    brush: function (n) {
      try {
        var now = (window.performance && performance.now) ? performance.now() : Date.now();
        if (now - lastBrush < 125) return;
        lastBrush = now;
        playSfx(Synth.brush, n);
      } catch (e) { /* never throw into the game */ }
    },
    /** A soft sponge squeak. At most 6 per second. */
    wipe: function () {
      try {
        var now = (window.performance && performance.now) ? performance.now() : Date.now();
        if (now - lastWipe < 165) return;
        lastWipe = now;
        playSfx(Synth.wipe);
      } catch (e) { /* never throw into the game */ }
    },

    pour: function () { playSfx(Synth.pour); },
    crack: function () { playSfx(Synth.crack); },
    /** A soft stirring swish. At most 3 per second. */
    stir: function () {
      try {
        var now = (window.performance && performance.now) ? performance.now() : Date.now();
        if (now - lastStir < 330) return;
        lastStir = now;
        playSfx(Synth.stir);
      } catch (e) { /* never throw into the game */ }
    },
    thump: function () { playSfx(Synth.thump); },

    say: function (key) {
      try {
        if (muted || suspended || !VOICE_TEXT[key]) return;
        cancelVoice();
        var rec = files[key];
        if (rec && rec.ok) {
          currentFile = rec.el;
          rec.el.currentTime = 0;
          rec.el.onended = endVoice;
          duck(true);
          if (duckTimer) clearTimeout(duckTimer);
          duckTimer = setTimeout(endVoice, 6000);
          var pr = rec.el.play();
          if (pr && pr.catch) pr.catch(function () { rec.ok = false; endVoice(); speak(VOICE_TEXT[key]) && duck(true); });
          return;
        }
        if (speak(VOICE_TEXT[key])) {
          duck(true);
          if (duckTimer) clearTimeout(duckTimer);
          duckTimer = setTimeout(endVoice, 6000);   // safety if onend never fires
        }
      } catch (e) { /* ignore */ }
    },

    suspend: function () {
      try {
        suspended = true;
        stopMusic();
        cancelVoice(); endVoice();
        if (ctx && ctx.state === 'running') ctx.suspend();
      } catch (e) { /* ignore */ }
    },
    resume: function () {
      try {
        suspended = false;
        if (!ctx) return;
        var p = ctx.resume(); if (p && p.catch) p.catch(function () {});
        if (musicStarted) { nextSlotTime = ctx.currentTime + 0.1; startMusic(); }
      } catch (e) { /* ignore */ }
    },

    // test hooks (offline rendering / auditioning); not part of the game contract
    _synth: Synth, _levels: LEVELS, _eighth: EIGHTH, _dayEighth: DEIGHTH, _songs: SONGS,
    _song: function () { return (cur || want).key; },
    _songIndex: function () { return (cur || want).idx; },
    _want: function () { return { key: want.key, idx: want.idx }; },
    _songCount: function (p) { var k = p === 'stars' ? 'day' : p; return SONGS[k] ? SONGS[k].length : 0; },
    _forceEnd: function () { if (cur) { var s0 = songOf(cur); slotCounter = s0.slots * s0.loops; } },
    _voiceText: VOICE_TEXT
  };

  window.Sound = Sound;
})();
