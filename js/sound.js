(function (global) {
  "use strict";

  // Unified C major pentatonic tuning for both adaptive BGM and all SE
  const PENTA = [
    261.63, 293.66, 329.63, 392.0, 440.0,   // C4 D4 E4 G4 A4
    523.25, 587.33, 659.25, 783.99, 880.0,  // C5 D5 E5 G5 A5
    1046.5, 1174.66, 1318.51                // C6 D6 E6
  ];

  const CHORDS = [
    [130.81, 261.63, 329.63, 392.0], // C
    [110.0,  220.0,  261.63, 329.63], // Am
    [174.61, 261.63, 329.63, 440.0], // Fmaj7-like warm color
    [196.0,  246.94, 293.66, 392.0]  // G
  ];

  const ARP_PATTERNS = [
    [0, 2, 3, 2, 4, 3, 2, 1],
    [2, 3, 5, 3, 4, 2, 3, 0],
    [0, 3, 4, 5, 4, 3, 2, 3],
    [1, 3, 4, 6, 4, 3, 2, 0]
  ];

  let ctx = null;
  let masterGain = null;
  let masterFilter = null;
  let bgmGain = null;
  let seGain = null;
  let enabled = true;
  let noiseBuffer = null;
  let pageHidden = false;

  // Adaptive music scheduler state
  let bgmTimer = null;
  let nextStepTime = 0;
  let stepIndex = 0;
  const musicState = {
    phase: "title", // title | tap_countdown | tap | place | countdown | battle | ko_slow | intermission | result
    tension: false,
    urgent: false
  };

  const lastPlayed = {};
  const tapNoteIdx = { p1: 0, p2: 0 };
  const tapResetAt = { p1: 0, p2: 0 };

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();

      masterFilter = ctx.createBiquadFilter();
      masterFilter.type = "lowpass";
      masterFilter.frequency.value = 2900;
      masterFilter.Q.value = 0.65;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 18;
      comp.ratio.value = 5;
      comp.attack.value = 0.004;
      comp.release.value = 0.16;

      masterGain = ctx.createGain();
      masterGain.gain.value = (enabled && !pageHidden) ? 0.36 : 0;

      bgmGain = ctx.createGain();
      bgmGain.gain.value = 0.42;

      seGain = ctx.createGain();
      seGain.gain.value = 0.92;

      bgmGain.connect(masterFilter);
      seGain.connect(masterFilter);
      masterFilter.connect(comp);
      comp.connect(masterGain);
      masterGain.connect(ctx.destination);

      // Soft filtered noise buffer for flame / castle crumble thud
      const len = Math.floor(ctx.sampleRate * 0.45);
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      if (typeof document !== "undefined" && document.addEventListener) {
        document.addEventListener("visibilitychange", handleVisibility);
      }
    }
    return ctx;
  }

  function handleVisibility() {
    pageHidden = document.hidden === true;
    if (!ctx || !masterGain) return;
    if (pageHidden) {
      masterGain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      if (ctx.state === "running") {
        ctx.suspend().catch(function () {});
      }
    } else if (enabled) {
      ctx.resume().then(function () {
        if (masterGain && ctx) {
          masterGain.gain.setTargetAtTime(0.36, ctx.currentTime, 0.04);
          nextStepTime = ctx.currentTime + 0.05;
        }
      }).catch(function () {});
    }
  }

  function unlock() {
    const c = ensureContext();
    if (!c) return;
    if (!pageHidden && c.state === "suspended") {
      c.resume().then(function () {
        startScheduler();
      }).catch(function () {});
    } else {
      startScheduler();
    }
  }

  function setEnabled(val) {
    enabled = Boolean(val);
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime((enabled && !pageHidden) ? 0.36 : 0, ctx.currentTime, 0.025);
    }
    if (enabled && !pageHidden) {
      startScheduler();
    }
  }

  function isEnabled() {
    return enabled;
  }

  function setMusicState(opts) {
    if (!opts) return;
    if (typeof opts.phase === "string") musicState.phase = opts.phase;
    if (typeof opts.tension === "boolean") musicState.tension = opts.tension;
    if (typeof opts.urgent === "boolean") musicState.urgent = opts.urgent;
  }

  function canPlay(key, minGapMs) {
    if (!enabled || pageHidden) return false;
    const now = performance.now();
    if (lastPlayed[key] && now - lastPlayed[key] < minGapMs) return false;
    lastPlayed[key] = now;
    return true;
  }

  function playToneTo(dest, opts) {
    if (!enabled || pageHidden) return;
    const c = ensureContext();
    if (!c || c.state !== "running") return;

    const when = opts.when != null ? opts.when : (c.currentTime + (opts.delay || 0));
    const dur = opts.duration || 0.12;
    const osc = c.createOscillator();
    const gain = c.createGain();

    osc.type = opts.type || "sine";
    osc.frequency.setValueAtTime(opts.freq, when);
    if (opts.endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(36, opts.endFreq), when + dur);
    }

    const peak = opts.gain || 0.14;
    const attack = opts.attack || 0.005;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(peak, when + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(when);
    osc.stop(when + dur + 0.03);
  }

  function playTone(opts) {
    const c = ensureContext();
    if (!c) return;
    playToneTo(seGain, opts);
  }

  function playNoiseBurst(dest, opts) {
    if (!enabled || pageHidden) return;
    const c = ensureContext();
    if (!c || c.state !== "running" || !noiseBuffer) return;
    const when = opts.when != null ? opts.when : c.currentTime;
    const dur = opts.duration || 0.24;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = c.createBiquadFilter();
    filter.type = opts.filterType || "bandpass";
    filter.frequency.setValueAtTime(opts.freq || 600, when);
    if (opts.endFreq) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(60, opts.endFreq), when + dur);
    }
    filter.Q.value = opts.q || 1.2;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(opts.gain || 0.08, when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(when);
    src.stop(when + dur + 0.03);
  }

  // ===== Adaptive Minimal Pentatonic BGM Scheduler =====
  function getStepDuration() {
    if (musicState.phase === "tap") return musicState.urgent ? 0.205 : 0.235;
    if (musicState.phase === "battle") return musicState.tension ? 0.225 : 0.245;
    if (musicState.phase === "ko_slow") return 0.36;
    if (musicState.phase === "tap_countdown" || musicState.phase === "countdown") return 0.25;
    return 0.31; // calm title / place / intermission / result
  }

  function scheduleBgmStep(when, idx) {
    const ph = musicState.phase;
    const bar = Math.floor(idx / 8) % CHORDS.length;
    const beat = idx % 8;
    const chord = CHORDS[bar];

    // Warm electric-piano/pad chord on downbeat of every bar
    if (beat === 0 && ph !== "ko_slow") {
      const padDur = ph === "battle" ? 1.85 : 2.35;
      const padGain = (ph === "title" || ph === "place" || ph === "intermission") ? 0.075 : 0.06;
      for (let i = 1; i < chord.length; i++) {
        playToneTo(bgmGain, {
          when,
          type: "sine",
          freq: chord[i],
          duration: padDur,
          attack: 0.14,
          gain: padGain
        });
      }
      // Soft root bass cushion
      playToneTo(bgmGain, {
        when,
        type: "triangle",
        freq: chord[0],
        duration: padDur * 0.85,
        attack: 0.08,
        gain: 0.05
      });
    }

    // Calm woodblock/marimba pulse during title/place/intermission
    if (ph === "title" || ph === "place" || ph === "intermission" || ph === "result") {
      if (beat === 0 || beat === 4) {
        const note = chord[beat === 0 ? 2 : 3] * (ph === "result" ? 2 : 1);
        playToneTo(bgmGain, {
          when,
          type: "sine",
          freq: note,
          duration: 0.55,
          attack: 0.015,
          gain: 0.045
        });
      }
      return;
    }

    // Tap phase: lively light rhythmic pulse (+ lifted octave when last 3s urgent)
    if (ph === "tap" || ph === "tap_countdown") {
      if (beat % 2 === 0) {
        playToneTo(bgmGain, {
          when,
          type: "triangle",
          freq: chord[0] * 1.0,
          endFreq: chord[0] * 0.92,
          duration: 0.11,
          attack: 0.006,
          gain: musicState.urgent ? 0.085 : 0.065
        });
      }
      const pNote = PENTA[5 + (ARP_PATTERNS[bar][beat] % 5)] * (musicState.urgent ? 1.122 : 1.0);
      if (beat % 2 === 1 || musicState.urgent) {
        playToneTo(bgmGain, {
          when,
          type: "sine",
          freq: musicState.urgent ? PENTA[7 + (beat % 4)] : pNote,
          duration: 0.16,
          attack: 0.006,
          gain: musicState.urgent ? 0.065 : 0.048
        });
      }
      return;
    }

    // Battle phase: gentle driving bass beat + pentatonic arpeggio (+ tension layer when HP < 50%)
    if (ph === "battle" || ph === "countdown") {
      if (beat === 0 || beat === 4) {
        playToneTo(bgmGain, {
          when,
          type: "sine",
          freq: chord[0] * 0.95,
          endFreq: chord[0] * 0.55,
          duration: 0.16,
          attack: 0.004,
          gain: 0.11
        });
      } else if (musicState.tension && (beat === 2 || beat === 6)) {
        playToneTo(bgmGain, {
          when,
          type: "triangle",
          freq: chord[0] * 1.5,
          endFreq: chord[0] * 1.0,
          duration: 0.09,
          attack: 0.004,
          gain: 0.06
        });
      }

      const arpIdx = ARP_PATTERNS[bar][beat];
      playToneTo(bgmGain, {
        when,
        type: "triangle",
        freq: PENTA[5 + (arpIdx % 6)],
        duration: 0.19,
        attack: 0.006,
        gain: 0.052
      });

      if (musicState.tension && (beat === 1 || beat === 5 || beat === 7)) {
        playToneTo(bgmGain, {
          when,
          type: "sine",
          freq: PENTA[8 + (beat % 3)],
          duration: 0.15,
          attack: 0.008,
          gain: 0.042
        });
      }
    }
  }

  function schedulerTick() {
    if (!ctx || !enabled || pageHidden || ctx.state !== "running") return;
    const lookAhead = 0.16;
    if (nextStepTime < ctx.currentTime) {
      nextStepTime = ctx.currentTime + 0.03;
    }
    while (nextStepTime < ctx.currentTime + lookAhead) {
      scheduleBgmStep(nextStepTime, stepIndex);
      nextStepTime += getStepDuration();
      stepIndex += 1;
    }
  }

  function startScheduler() {
    if (bgmTimer || !ctx) return;
    nextStepTime = ctx.currentTime + 0.04;
    bgmTimer = global.setInterval(schedulerTick, 65);
  }

  // ===== Unified Pentatonic SE =====
  function playTap(team) {
    const key = team === "p2" ? "tap_p2" : "tap_p1";
    if (!canPlay(key, 48)) return;
    const now = performance.now();
    const slot = team === "p2" ? "p2" : "p1";
    if (now - tapResetAt[slot] > 750) tapNoteIdx[slot] = 0;
    tapResetAt[slot] = now;
    const idx = 5 + (tapNoteIdx[slot] % 6);
    tapNoteIdx[slot] = (tapNoteIdx[slot] + 1) % 6;

    const base = PENTA[idx] * (slot === "p2" ? 0.94 : 1.0);
    playTone({ type: "sine", freq: base, duration: 0.14, gain: 0.14 });
    playTone({ type: "triangle", freq: base * 2, duration: 0.055, gain: 0.04 });
  }

  function playBonus() {
    if (!canPlay("bonus", 90)) return;
    playTone({ type: "sine", freq: PENTA[8], duration: 0.16, gain: 0.15, delay: 0 });
    playTone({ type: "sine", freq: PENTA[10], duration: 0.22, gain: 0.17, delay: 0.065 });
    playTone({ type: "triangle", freq: PENTA[12], duration: 0.25, gain: 0.09, delay: 0.13 });
  }

  function playPlace() {
    if (!canPlay("place", 40)) return;
    playTone({ type: "triangle", freq: PENTA[2], endFreq: PENTA[0] * 0.85, duration: 0.085, gain: 0.18 });
    playTone({ type: "sine", freq: PENTA[6], duration: 0.06, gain: 0.075, delay: 0.01 });
  }

  function playRefund() {
    if (!canPlay("refund", 45)) return;
    playTone({ type: "sine", freq: PENTA[4], endFreq: PENTA[1], duration: 0.09, gain: 0.12 });
  }

  function playUpgrade() {
    if (!canPlay("upgrade", 70)) return;
    playTone({ type: "triangle", freq: PENTA[5], duration: 0.13, gain: 0.14, delay: 0 });
    playTone({ type: "sine", freq: PENTA[7], duration: 0.15, gain: 0.15, delay: 0.055 });
    playTone({ type: "sine", freq: PENTA[8], duration: 0.20, gain: 0.14, delay: 0.11 });
  }

  function playSynergy() {
    if (!canPlay("synergy", 120)) return;
    playTone({ type: "sine", freq: PENTA[7], duration: 0.22, gain: 0.11, delay: 0 });
    playTone({ type: "sine", freq: PENTA[8], duration: 0.26, gain: 0.11, delay: 0.05 });
    playTone({ type: "triangle", freq: PENTA[10], duration: 0.30, gain: 0.08, delay: 0.10 });
  }

  function playFlagCapture() {
    if (!canPlay("flag", 180)) return;
    playTone({ type: "sine", freq: PENTA[8], duration: 0.22, gain: 0.14, delay: 0 });
    playTone({ type: "sine", freq: PENTA[10], duration: 0.28, gain: 0.15, delay: 0.06 });
    playTone({ type: "triangle", freq: PENTA[12], duration: 0.34, gain: 0.11, delay: 0.12 });
  }

  function playOk(bothReady) {
    if (!canPlay("ok", 65)) return;
    if (bothReady) {
      playTone({ type: "sine", freq: PENTA[7], duration: 0.18, gain: 0.15, delay: 0 });
      playTone({ type: "sine", freq: PENTA[10], duration: 0.26, gain: 0.17, delay: 0.08 });
    } else {
      playTone({ type: "sine", freq: PENTA[6], duration: 0.14, gain: 0.13, delay: 0 });
      playTone({ type: "sine", freq: PENTA[8], duration: 0.18, gain: 0.12, delay: 0.065 });
    }
  }

  function playCountdown(n) {
    if (!canPlay("cd", 120)) return;
    if (n <= 0) {
      playTone({ type: "triangle", freq: PENTA[8], duration: 0.28, gain: 0.17, delay: 0 });
      playTone({ type: "sine", freq: PENTA[10], duration: 0.34, gain: 0.17, delay: 0.04 });
    } else {
      playTone({ type: "sine", freq: PENTA[5], duration: 0.14, gain: 0.13 });
    }
  }

  function playArrow() {
    if (!canPlay("arrow", 95)) return;
    const f = PENTA[8 + Math.floor(Math.random() * 3)];
    playTone({ type: "triangle", freq: f, endFreq: f * 0.62, duration: 0.055, gain: 0.036 });
  }

  function playMagic() {
    if (!canPlay("magic", 130)) return;
    const f = PENTA[7 + Math.floor(Math.random() * 2)];
    playTone({ type: "sine", freq: f, endFreq: f * 1.33, duration: 0.14, gain: 0.058 });
  }

  function playRock() {
    if (!canPlay("rock", 150)) return;
    playTone({ type: "sine", freq: 146.83, endFreq: 65.41, duration: 0.20, gain: 0.15 });
    playNoiseBurst(seGain, { filterType: "lowpass", freq: 380, endFreq: 140, duration: 0.16, gain: 0.055 });
  }

  function playFlame() {
    if (!canPlay("flame", 180)) return;
    playNoiseBurst(seGain, { filterType: "bandpass", freq: 620, endFreq: 260, q: 1.4, duration: 0.26, gain: 0.085 });
  }

  function playHit() {
    if (!canPlay("hit", 80)) return;
    playTone({ type: "sine", freq: PENTA[0] * (0.95 + Math.random() * 0.12), endFreq: 130.81, duration: 0.075, gain: 0.05 });
  }

  function playCastleHit() {
    if (!canPlay("castle_hit", 110)) return;
    playTone({ type: "triangle", freq: 164.81, endFreq: 73.42, duration: 0.17, gain: 0.15 });
    playTone({ type: "sine", freq: 98.0, endFreq: 55.0, duration: 0.20, gain: 0.14 });
  }

  function playCastleFall() {
    if (!canPlay("castle_fall", 400)) return;
    playTone({ type: "triangle", freq: 110.0, endFreq: 41.2, duration: 0.55, gain: 0.24 });
    playNoiseBurst(seGain, { filterType: "lowpass", freq: 460, endFreq: 110, duration: 0.42, gain: 0.13 });
    const chord = [PENTA[5], PENTA[7], PENTA[8], PENTA[10], PENTA[12]];
    chord.forEach(function (f, i) {
      playTone({ type: "sine", freq: f, duration: 1.05, gain: 0.10, delay: 0.28 + i * 0.09, attack: 0.025 });
      playTone({ type: "triangle", freq: f * 0.5, duration: 0.90, gain: 0.045, delay: 0.28 + i * 0.09, attack: 0.025 });
    });
  }

  function playWin() {
    if (!canPlay("win", 350)) return;
    const chord = [PENTA[5], PENTA[7], PENTA[8], PENTA[10]];
    chord.forEach(function (f, i) {
      playTone({ type: "sine", freq: f, duration: 0.65, gain: 0.11, delay: i * 0.075 });
      playTone({ type: "triangle", freq: f * 0.5, duration: 0.55, gain: 0.05, delay: i * 0.075 });
    });
  }

  global.PaperSound = {
    unlock,
    setEnabled,
    isEnabled,
    setMusicState,
    playTap,
    playBonus,
    playPlace,
    playRefund,
    playUpgrade,
    playSynergy,
    playFlagCapture,
    playOk,
    playCountdown,
    playArrow,
    playMagic,
    playRock,
    playFlame,
    playHit,
    playCastleHit,
    playCastleFall,
    playWin
  };
})(window);
