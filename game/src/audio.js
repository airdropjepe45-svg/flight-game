// Sound from oscillators and generated noise — no audio files. A little
// two-stroke engine (two detuned saws through a lowpass), wind that rises
// with airspeed, a chime for rings and deliveries, a thud for arrivals,
// and a stall warner. The context starts on the first user gesture; in
// screenshot scenes it is never created.

export function createAudio() {
  let ctx = null;
  let engineOscA = null;
  let engineOscB = null;
  let engineGain = null;
  let engineFilter = null;
  let windGain = null;
  let windFilter = null;
  let lastStallBeep = 0;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
    } catch {
      return false;
    }

    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineFilter.connect(engineGain).connect(ctx.destination);

    engineOscA = ctx.createOscillator();
    engineOscA.type = 'sawtooth';
    engineOscB = ctx.createOscillator();
    engineOscB.type = 'square';
    const mix = ctx.createGain();
    mix.gain.value = 0.5;
    engineOscA.connect(mix);
    engineOscB.connect(mix);
    mix.connect(engineFilter);
    engineOscA.start();
    engineOscB.start();

    // Wind: a loop of generated noise through a bandpass.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      data[i] = last * 3.2;
    }
    const wind = ctx.createBufferSource();
    wind.buffer = buffer;
    wind.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    wind.connect(windFilter).connect(windGain).connect(ctx.destination);
    wind.start();
    return true;
  }

  function blip(freq, at, dur, type, gainValue) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(gainValue, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }

  return {
    /** Call from a click or keypress so the browser lets sound start. */
    unlock() { ensure(); },

    /** Follow the flight state: engine pitch by throttle, wind by speed. */
    update(state, time) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const rpm = state.engineOn ? 34 + state.throttle * 78 : 0;
      engineOscA.frequency.setTargetAtTime(Math.max(1, rpm), t, 0.08);
      engineOscB.frequency.setTargetAtTime(Math.max(1, rpm * 1.5 + 2), t, 0.08);
      engineFilter.frequency.setTargetAtTime(300 + state.throttle * 900, t, 0.1);
      engineGain.gain.setTargetAtTime(state.engineOn ? 0.05 + state.throttle * 0.11 : 0, t, 0.1);
      const windLevel = Math.min(0.16, Math.max(0, (state.speed - 18) / 320));
      windGain.gain.setTargetAtTime(windLevel, t, 0.2);
      windFilter.frequency.setTargetAtTime(500 + state.speed * 9, t, 0.2);
      if (state.stalled && time - lastStallBeep > 0.42) {
        lastStallBeep = time;
        blip(880, t, 0.12, 'square', 0.05);
      }
    },

    /** A bright two-note chime: ring threaded or cargo delivered. */
    chime() {
      if (!ctx) return;
      const t = ctx.currentTime;
      blip(784, t, 0.16, 'sine', 0.12);
      blip(1175, t + 0.09, 0.22, 'sine', 0.12);
    },

    /** A low thud for touchdowns and bounces; bigger for crashes. */
    thud(strength) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(110, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.25);
      gain.gain.setValueAtTime(Math.min(0.4, 0.12 + strength * 0.3), t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.32);
    },
  };
}
