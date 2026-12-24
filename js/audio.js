/* Procedural Web Audio Ambient Soundscape (Breeze, Birds & Surface-Aware Footsteps) */
window.BeiyanApp = window.BeiyanApp || {};

(function () {
  function createAudioEngine() {
    let ctx = null;
    let enabled = true;
    let initialized = false;
    let windGain = null;
    let birdTimer = 2.0;
    let quackTimer = 3.5;

    function init() {
      if (initialized) {
        if (ctx && ctx.state === 'suspended' && enabled) {
          ctx.resume().catch(() => {});
        }
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        ctx = new AC();
        initialized = true;

        // Soft filtered pink-ish breeze loop
        const bufLen = ctx.sampleRate * 3;
        const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
        const out = buf.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < bufLen; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + w * 0.029;
          b1 = 0.985 * b1 + w * 0.032;
          b2 = 0.95 * b2 + w * 0.048;
          out[i] = (b0 + b1 + b2 + w * 0.015) * 0.45;
        }
        const noise = ctx.createBufferSource();
        noise.buffer = buf;
        noise.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 420;
        filter.Q.value = 0.7;

        windGain = ctx.createGain();
        windGain.gain.value = enabled ? 0.08 : 0.0;

        noise.connect(filter);
        filter.connect(windGain);
        windGain.connect(ctx.destination);
        noise.start();
      } catch (_) {
        // Silently degrade if browser restricts Web Audio
      }
    }

    function setEnabled(flag) {
      enabled = !!flag;
      if (!initialized && enabled) {
        init();
      }
      if (!ctx || !windGain) return;
      const now = ctx.currentTime;
      windGain.gain.cancelScheduledValues(now);
      windGain.gain.linearRampToValueAtTime(enabled ? 0.08 : 0.0, now + 0.18);
      if (enabled && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    }

    function toggle() {
      setEnabled(!enabled);
      return enabled;
    }

    function playChirp() {
      if (!ctx || !enabled || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const count = Math.random() > 0.45 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const t = now + i * 0.16;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        const base = 2400 + Math.random() * 1400;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(base, t);
        osc.frequency.exponentialRampToValueAtTime(base * (1.18 + Math.random() * 0.2), t + 0.06);
        osc.frequency.exponentialRampToValueAtTime(base * 0.92, t + 0.13);

        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.018 + Math.random() * 0.012, t + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);

        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.15);
      }
    }

    function playFootstep(surface, isRunning) {
      if (!ctx || !enabled || ctx.state !== 'running') return;
      const now = ctx.currentTime;

      // Short filtered noise burst shaped by ground material
      const dur = surface === 'grass' ? 0.095 : 0.065;
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;

      const filter = ctx.createBiquadFilter();
      if (surface === 'grass') {
        filter.type = 'bandpass';
        filter.frequency.value = 1150 + Math.random() * 350;
        filter.Q.value = 0.85;
      } else if (surface === 'wood') {
        filter.type = 'lowpass';
        filter.frequency.value = 460 + Math.random() * 140;
      } else if (surface === 'asphalt') {
        filter.type = 'bandpass';
        filter.frequency.value = 680 + Math.random() * 220;
        filter.Q.value = 1.1;
      } else {
        // stone paver
        filter.type = 'bandpass';
        filter.frequency.value = 920 + Math.random() * 260;
        filter.Q.value = 1.3;
      }

      const g = ctx.createGain();
      const vol = (isRunning ? 0.075 : 0.048) * (surface === 'grass' ? 0.82 : 1.0);
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.0005, now + dur);

      src.connect(filter);
      filter.connect(g);
      g.connect(ctx.destination);
      src.start(now);
    }

    function playQuack() {
      if (!ctx || !enabled || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const count = Math.random() > 0.4 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const t = now + i * 0.24;
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        const f0 = 330 + Math.random() * 60;
        osc.frequency.setValueAtTime(f0, t);
        osc.frequency.exponentialRampToValueAtTime(f0 * 0.72, t + 0.14);

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(980, t);
        filter.frequency.exponentialRampToValueAtTime(620, t + 0.14);
        filter.Q.value = 2.8;

        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.022, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);

        osc.connect(filter);
        filter.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.16);
      }
    }

    function update(dt, nearPark, timeMode, nearPond) {
      if (!ctx || !enabled || ctx.state !== 'running') return;
      if (windGain) {
        const targetWind = nearPark ? 0.095 : 0.055;
        windGain.gain.value += (targetWind - windGain.gain.value) * Math.min(1, dt * 2.0);
      }
      // Birds sing softly during day / dusk near central park & pond
      if (timeMode !== 'night' && nearPark) {
        birdTimer -= dt;
        if (birdTimer <= 0) {
          playChirp();
          birdTimer = 3.8 + Math.random() * 5.8;
        }
      }
      // Occasional soft duck quacks when strolling near the Central Pond
      if (timeMode !== 'night' && nearPond) {
        quackTimer -= dt;
        if (quackTimer <= 0) {
          playQuack();
          quackTimer = 6.5 + Math.random() * 7.5;
        }
      }
    }

    return {
      init,
      setEnabled,
      toggle,
      isEnabled: () => enabled,
      playFootstep,
      update,
    };
  }

  window.BeiyanApp.createAudioEngine = createAudioEngine;
})();
