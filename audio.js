// Original score and sound effects. No audio request is made before a user gesture.
(() => {
  'use strict';

  let ctx, mixer, suspendTimer;
  let enabled = true, unlocked = false;
  const random = (min, max) => min + Math.random() * (max - min);
  const clamp = value => Math.min(1, Math.max(0, value || 0));

  function createMixer() {
    function gain(out, volume = 0) {
      const node = ctx.createGain();
      node.gain.value = volume;
      node.connect(out);
      return node;
    }

    function filter(out, type, hz, q) {
      const node = ctx.createBiquadFilter();
      node.type = type;
      node.frequency.value = hz;
      node.Q.value = q;
      node.connect(out);
      return node;
    }

    // Keep menu and end-of-run cues audible while the simulation is paused.
    const master = gain(ctx.destination);
    const world = gain(master);
    const music = gain(world, 1);
    const echo = ctx.createDelay();
    echo.delayTime.value = 0.32;
    music.connect(echo);
    echo.connect(filter(gain(world, 0.19), 'lowpass', 1900, 0.5));
    echo.connect(gain(echo, 0.22));

    const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = random(-1, 1);

    function noiseSource(out) {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      src.connect(out);
      return src;
    }

    function ambience(hz, q) {
      const level = gain(world);
      const band = filter(level, 'bandpass', hz, q);
      noiseSource(band).start(0, random(0, noise.duration));
      return { volume: level.gain, pitch: band.frequency };
    }

    const breeze = ambience(230, 0.72);
    const whistle = ambience(700, 3.8);
    const embers = ambience(170, 0.95);
    const shore = ambience(630, 0.52);
    const keys = ctx.createPeriodicWave(new Float32Array(6),
      new Float32Array([0, 1, 0.28, 0.095, 0.046, 0.022]));

    function envelope(out, time, level, duration, attack) {
      const amp = gain(out);
      amp.gain.setValueAtTime(0, time);
      amp.gain.linearRampToValueAtTime(level, time + attack);
      amp.gain.exponentialRampToValueAtTime(0.00001, time + duration);
      return amp;
    }

    function rustle(out, time, hz, level, duration, attack = 0.003) {
      const amp = envelope(out, time, level, duration, attack);
      const src = noiseSource(filter(amp, 'bandpass', hz, 1.25));
      src.start(time, random(0, noise.duration));
      src.stop(time + duration);
    }

    function tone(out, time, hz, level, duration, endHz = hz, attack = 0.006) {
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(keys);
      osc.frequency.setValueAtTime(hz, time);
      if (endHz !== hz) osc.frequency.exponentialRampToValueAtTime(endHz, time + duration);
      osc.connect(envelope(out, time, level, duration, attack));
      osc.start(time);
      osc.stop(time + duration);
    }

    // A short, slightly sharp overtone gives the long notes a struck-metal attack.
    function bell(out, time, midi, level, duration) {
      const hz = 440 * 2 ** ((midi - 69) / 12);
      tone(out, time, hz, level, duration, hz, 0.014);
      tone(out, time, hz * 2.009, level * 0.26, duration * 0.45);
    }

    function crackle(out, time, amount) {
      const hz = random(460, 1300);
      rustle(out, time, hz * 2.6, amount * random(0.03, 0.1), random(0.025, 0.13));
      tone(out, time, hz, amount * 0.017, 0.055, hz * 0.4, 0.001);
    }

    // Each phrase shares the same pentatonic scale, so dusk can change the
    // tonal centre without cutting off the previous phrase.
    const phrases = [
      [50, 57, 66, 69, 76, 74, 69, 66],
      [55, 62, 69, 71, 74, 69, 66, 62],
      [47, 54, 62, 66, 69, 64, 62, 59],
      [52, 59, 64, 66, 71, 69, 66, 64],
      [43, 50, 57, 62, 66, 69, 74, 69],
      [45, 52, 59, 64, 69, 71, 76, 71]
    ];
    const beats = [0, 0.5, 1, 2, 3.5, 4, 6, 7];
    let nextPhrase = 1, phrase = 0, nextStep = 0, nextPop = 0, nextWind = 0;
    let stopped = true;

    function update({ night, wind, fire, walking, paused, surf = 0 }) {
      const now = ctx.currentTime;
      if (stopped !== !!paused) {
        stopped = !!paused;
        world.gain.setTargetAtTime(stopped ? 0 : 1, now, 0.045);
        nextWind = 0;
      }
      if (stopped || ctx.state !== 'running') return;

      night = clamp(night);
      wind = clamp(wind);
      fire = clamp(fire);
      if (now >= nextWind) {
        const swell = 0.65 + 0.21 * Math.sin(now * 0.74) + 0.14 * Math.sin(now * 1.7);
        const gust = swell * (0.19 + 0.14 * night + wind * 0.67);
        breeze.pitch.setTargetAtTime(170 + 240 * gust, now, 0.3);
        breeze.volume.setTargetAtTime(0.05 + gust * 0.24, now, 0.3);
        whistle.pitch.setTargetAtTime(580 + 190 * swell, now, 0.45);
        whistle.volume.setTargetAtTime(0.008 + gust * gust * 0.105, now, 0.35);
        embers.volume.setTargetAtTime(0.16 * fire, now, 0.16);
        const wave = (0.5 + 0.5 * Math.sin(now * 1.42 + 0.43 * Math.sin(now * 0.57))) ** 2;
        shore.pitch.setTargetAtTime(310 + 660 * wave, now, 0.2);
        shore.volume.setTargetAtTime(clamp(surf) * (0.045 + 0.22 * wave), now, 0.18);
        nextWind = now + 0.09;
      }
      if (fire > 0.04 && now >= nextPop) {
        crackle(world, now, fire);
        nextPop = now + random(0.05, 0.48);
      }
      if (walking && now >= nextStep) {
        const pitch = random(0.86, 1.12);
        rustle(world, now, 270 * pitch, 0.3, 0.28, 0.018);
        rustle(world, now + 0.024, 1770 * pitch, 0.11, 0.25, 0.03);
        nextStep = now + 0.32;
      }
      if (now >= nextPhrase) {
        const notes = phrases[(surf ? 4 : night > 0.5 ? 2 : 0) + (phrase++ % 2)];
        const beat = 0.7 + night * 0.18;
        notes.forEach((note, i) => {
          const level = (i < 2 ? 0.048 : 0.036) * random(0.83, 1);
          bell(music, now + beats[i] * beat, note, level, i < 2 ? 4.7 : 3.2);
        });
        nextPhrase = now + 8 * beat + random(4, 10);
      }
    }

    const cues = {
      counter: [[69, 76, 81], 0.075, 0.85],
      pulse: [[62, 74, 81, 86], 0.042, 1.65],
      bell: [[38, 45, 50, 57, 62], 0.065, 4.8],
      dawn: [[57, 64, 71, 78], 0.26, 1.9],
      warning: [[59, 54, 52], 0.19, 1.12],
      pickup: [[76, 81], 0.077, 0.55],
      craft: [[62, 69, 74], 0.11, 0.78],
      repair: [[66, 71, 74, 78], 0.13, 1.1],
      open: [[62, 69], 0.06, 0.4],
      win: [[50, 57, 62, 66, 69, 74, 78, 81], 0.17, 2.6],
      lose: [[62, 59, 54, 47], 0.43, 3.3]
    };
    const lastCue = new Map();
    function play(name) {
      const now = ctx.currentTime;
      if (now - lastCue.get(name) < 0.055) return;
      lastCue.set(name, now);
      if (Object.prototype.hasOwnProperty.call(cues, name)) {
        const [notes, delay, length] = cues[name];
        notes.forEach((note, i) => bell(master, now + i * delay, note, 0.073, length));
      } else if (name === 'click') {
        tone(master, now, 790, 0.053, 0.069, 450);
      } else if (name === 'rustle' || name === 'saw' || name === 'pick') {
        for (let i = 0; i < 3; i++) {
          rustle(master, now + 0.17 * i, name === 'pick' ? 410 : 1520, 0.19, 0.17);
          if (name === 'pick') tone(master, now + 0.17 * i, 530, 0.05, 0.18, 406);
        }
      } else if (name === 'splash') {
        rustle(master, now, 1040, 0.21, 0.51, 0.04);
        for (let i = 0; i < 5; i++) tone(master, now + i * 0.071, random(320, 620), 0.029, 0.12, 1200);
      } else if (name === 'thunder') {
        rustle(world, now, 1440, 0.16, 0.28, 0.015);
        rustle(world, now + 0.08, 118, 0.45, 2.95, 0.21);
        tone(world, now + 0.12, 69, 0.045, 1.84, 36, 0.17);
      } else if (name === 'howl') {
        tone(world, now, 132, 0.036, 2.8, 69, 0.48);
        tone(world, now, 139, 0.03, 2.2, 79, 0.51);
        rustle(world, now, 188, 0.28, 1.9, 0.36);
      } else if (name === 'eat') {
        rustle(master, now, 1500, 0.22, 0.18);
        rustle(master, now + 0.13, 730, 0.19, 0.21);
        tone(master, now + 0.18, 440, 0.046, 0.22, 660);
      } else if (name === 'fire') {
        rustle(master, now, 320, 0.5, 0.86, 0.1);
        for (let i = 0; i < 6; i++) crackle(master, now + i * 0.062, 1);
      } else if (name === 'hurt') {
        tone(master, now, 170, 0.135, 0.44, 48);
        rustle(master, now, 410, 0.24, 0.3);
      }
    }

    return { master, update, play };
  }

  function sync() {
    const audible = enabled && !document.hidden;
    if (!ctx && audible && unlocked) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      try {
        ctx = new Context();
        mixer = createMixer();
      } catch {
        ctx?.close().catch(() => {});
        ctx = null;
        return;
      }
    }
    if (!ctx) return;
    clearTimeout(suspendTimer);
    mixer.master.gain.setTargetAtTime(audible ? 0.72 : 0, ctx.currentTime, 0.02);
    if (audible) {
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
    } else {
      suspendTimer = setTimeout(() => ctx.suspend().catch(() => {}), 150);
    }
  }

  document.addEventListener('visibilitychange', sync);
  window.SnowAudio = {
    unlock() {
      unlocked = true;
      if (!ctx || ctx.state !== 'running') sync();
    },
    setEnabled(value) {
      enabled = !!value;
      sync();
    },
    update(state) {
      if (enabled && !document.hidden) mixer?.update(state);
    },
    play(name) {
      if (enabled && !document.hidden) mixer?.play(name);
    }
  };
})();
