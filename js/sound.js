(function (global) {
  "use strict";

  const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

  let ctx = null;
  let masterGain = null;
  let masterFilter = null;
  let enabled = true;
  let noiseBuffer = null;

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
      masterFilter.frequency.value = 2800;
      masterFilter.Q.value = 0.7;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.005;
      comp.release.value = 0.14;

      masterGain = ctx.createGain();
      masterGain.gain.value = enabled ? 0.34 : 0;

      masterFilter.connect(comp);
      comp.connect(masterGain);
      masterGain.connect(ctx.destination);

      // Soft filtered noise buffer for gentle flame / catapult thud
      const len = Math.floor(ctx.sampleRate * 0.4);
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    return ctx;
  }

  function unlock() {
    const c = ensureContext();
    if (!c) return;
    if (c.state === "suspended") {
      c.resume().catch(function () {});
    }
  }

  function setEnabled(val) {
    enabled = Boolean(val);
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(enabled ? 0.34 : 0, ctx.currentTime, 0.02);
    }
  }

  function isEnabled() {
    return enabled;
  }

  function canPlay(key, minGapMs) {
    if (!enabled) return false;
    const now = performance.now();
    if (lastPlayed[key] && now - lastPlayed[key] < minGapMs) return false;
    lastPlayed[key] = now;
    return true;
  }

  function playTone(opts) {
    if (!enabled) return;
    const c = ensureContext();
    if (!c || c.state !== "running") return;

    const now = c.currentTime + (opts.delay || 0);
    const dur = opts.duration || 0.12;
    const osc = c.createOscillator();
    const gain = c.createGain();

    osc.type = opts.type || "sine";
    osc.frequency.setValueAtTime(opts.freq, now);
    if (opts.endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, opts.endFreq), now + dur);
    }

    const peak = opts.gain || 0.16;
    const attack = opts.attack || 0.004;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain);
    gain.connect(masterFilter);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function playTap(team) {
    const key = team === "p2" ? "tap_p2" : "tap_p1";
    if (!canPlay(key, 48)) return;
    const now = performance.now();
    const slot = team === "p2" ? "p2" : "p1";
    if (now - tapResetAt[slot] > 750) {
      tapNoteIdx[slot] = 0;
    }
    tapResetAt[slot] = now;
    const idx = tapNoteIdx[slot] % PENTATONIC.length;
    tapNoteIdx[slot] = (tapNoteIdx[slot] + 1) % PENTATONIC.length;

    const base = PENTATONIC[idx] * (slot === "p2" ? 0.94 : 1.0);
    const freq = base * (0.985 + Math.random() * 0.03);
    playTone({ type: "sine", freq, duration: 0.15, gain: 0.14 });
    playTone({ type: "triangle", freq: freq * 2, duration: 0.055, gain: 0.045 });
  }

  function playBonus() {
    if (!canPlay("bonus", 90)) return;
    playTone({ type: "sine", freq: 783.99, duration: 0.16, gain: 0.16, delay: 0 });
    playTone({ type: "sine", freq: 1046.5, duration: 0.22, gain: 0.18, delay: 0.065 });
    playTone({ type: "triangle", freq: 1318.51, duration: 0.24, gain: 0.10, delay: 0.13 });
  }

  function playPlace() {
    if (!canPlay("place", 40)) return;
    playTone({ type: "triangle", freq: 340, endFreq: 210, duration: 0.085, gain: 0.19 });
    playTone({ type: "sine", freq: 680, duration: 0.06, gain: 0.08, delay: 0.01 });
  }

  function playRefund() {
    if (!canPlay("refund", 45)) return;
    playTone({ type: "sine", freq: 440, endFreq: 310, duration: 0.09, gain: 0.12 });
  }

  function playUpgrade() {
    if (!canPlay("upgrade", 70)) return;
    playTone({ type: "triangle", freq: 523.25, duration: 0.13, gain: 0.14, delay: 0 });
    playTone({ type: "sine", freq: 659.25, duration: 0.15, gain: 0.15, delay: 0.055 });
    playTone({ type: "sine", freq: 783.99, duration: 0.2, gain: 0.14, delay: 0.11 });
  }

  function playOk(bothReady) {
    if (!canPlay("ok", 65)) return;
    if (bothReady) {
      playTone({ type: "sine", freq: 659.25, duration: 0.18, gain: 0.16, delay: 0 });
      playTone({ type: "sine", freq: 987.77, duration: 0.26, gain: 0.18, delay: 0.085 });
    } else {
      playTone({ type: "sine", freq: 587.33, duration: 0.14, gain: 0.14, delay: 0 });
      playTone({ type: "sine", freq: 783.99, duration: 0.18, gain: 0.13, delay: 0.07 });
    }
  }

  function playCountdown(n) {
    if (!canPlay("cd", 120)) return;
    if (n <= 0) {
      playTone({ type: "triangle", freq: 783.99, duration: 0.28, gain: 0.18, delay: 0 });
      playTone({ type: "sine", freq: 1046.5, duration: 0.34, gain: 0.18, delay: 0.04 });
    } else {
      playTone({ type: "sine", freq: 523.25, duration: 0.14, gain: 0.14 });
    }
  }

  function playArrow() {
    if (!canPlay("arrow", 85)) return;
    const f = 760 + Math.random() * 140;
    playTone({ type: "triangle", freq: f, endFreq: f * 0.6, duration: 0.055, gain: 0.04 });
  }

  function playMagic() {
    if (!canPlay("magic", 120)) return;
    playTone({ type: "sine", freq: 660 + Math.random() * 120, endFreq: 990, duration: 0.14, gain: 0.065 });
  }

  function playRock() {
    if (!canPlay("rock", 140)) return;
    playTone({ type: "sine", freq: 155, endFreq: 72, duration: 0.18, gain: 0.14 });
  }

  function playFlame() {
    if (!enabled || !canPlay("flame", 180)) return;
    const c = ensureContext();
    if (!c || c.state !== "running" || !noiseBuffer) return;
    const now = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = c.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.24);
    filter.Q.value = 1.4;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterFilter);
    src.start(now);
    src.stop(now + 0.28);
  }

  function playHit() {
    if (!canPlay("hit", 75)) return;
    playTone({ type: "sine", freq: 210 + Math.random() * 55, endFreq: 130, duration: 0.075, gain: 0.055 });
  }

  function playCastleHit() {
    if (!canPlay("castle_hit", 110)) return;
    playTone({ type: "triangle", freq: 165, endFreq: 78, duration: 0.16, gain: 0.15 });
    playTone({ type: "sine", freq: 92, endFreq: 58, duration: 0.19, gain: 0.14 });
  }

  function playWin() {
    if (!canPlay("win", 300)) return;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach(function (f, i) {
      playTone({ type: "sine", freq: f, duration: 0.55, gain: 0.12, delay: i * 0.075 });
      playTone({ type: "triangle", freq: f * 0.5, duration: 0.45, gain: 0.06, delay: i * 0.075 });
    });
  }

  global.PaperSound = {
    unlock,
    setEnabled,
    isEnabled,
    playTap,
    playBonus,
    playPlace,
    playRefund,
    playUpgrade,
    playOk,
    playCountdown,
    playArrow,
    playMagic,
    playRock,
    playFlame,
    playHit,
    playCastleHit,
    playWin
  };
})(window);
