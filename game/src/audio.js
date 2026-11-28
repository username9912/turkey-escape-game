// All sound is synthesized with WebAudio: no audio files to load. The context
// is created lazily on the first user gesture (browsers require one), and
// every effect is a few oscillators or a burst of shaped noise.

/** A short chiptune loop: square-wave lead over a triangle bass, in A minor. */
const MELODY = [
  // [note Hz, beats] — a bouncy farmyard riff
  [440, 1], [523.25, 1], [659.25, 1], [523.25, 1],
  [587.33, 1], [659.25, 1], [783.99, 2],
  [659.25, 1], [587.33, 1], [523.25, 1], [440, 1],
  [392, 1], [440, 1], [523.25, 2],
  [440, 1], [523.25, 1], [659.25, 1], [783.99, 1],
  [880, 1], [783.99, 1], [659.25, 1], [587.33, 1],
  [523.25, 1], [587.33, 1], [659.25, 1], [440, 1],
  [392, 2], [440, 2],
];
const BASS = [110, 110, 130.81, 98, 110, 110, 164.81, 110];
const BEAT_SECONDS = 0.21;

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let musicTimer = null;
  let musicStep = 0;
  let nextBeatAt = 0;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    return true;
  }

  function tone(freq, seconds, { type = 'square', volume = 0.18, slideTo = null, delay = 0 } = {}) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  function noise(seconds, { volume = 0.2, delay = 0, lowpass = 1200 } = {}) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    source.connect(filter).connect(gain).connect(master);
    source.start(t0);
  }

  /** The turkey's signature: a wobbling gobble. */
  function gobble() {
    if (!ensure()) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(620, t0);
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 26;
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain).connect(osc.frequency);
    gain.gain.setValueAtTime(0.12, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);
    osc.connect(gain).connect(master);
    osc.start(t0);
    lfo.start(t0);
    osc.stop(t0 + 0.3);
    lfo.stop(t0 + 0.3);
  }

  function scheduleMusic() {
    if (!ctx || !musicTimer) return;
    while (nextBeatAt < ctx.currentTime + 0.35) {
      const [freq, beats] = MELODY[musicStep % MELODY.length];
      const delay = Math.max(0, nextBeatAt - ctx.currentTime);
      tone(freq, BEAT_SECONDS * beats * 0.92, { type: 'square', volume: 0.07, delay });
      if (musicStep % 2 === 0) {
        const bass = BASS[(musicStep / 2) % BASS.length | 0];
        tone(bass, BEAT_SECONDS * 1.8, { type: 'triangle', volume: 0.12, delay });
      }
      nextBeatAt += BEAT_SECONDS * beats;
      musicStep += 1;
    }
  }

  return {
    /** Call from any user gesture so the context can start. */
    unlock() {
      ensure();
    },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    get muted() {
      return muted;
    },
    startMusic() {
      if (!ensure() || musicTimer) return;
      musicStep = 0;
      nextBeatAt = ctx.currentTime + 0.08;
      musicTimer = window.setInterval(scheduleMusic, 120);
      scheduleMusic();
    },
    stopMusic() {
      if (musicTimer) window.clearInterval(musicTimer);
      musicTimer = null;
    },
    jump() {
      tone(320, 0.16, { type: 'square', volume: 0.1, slideTo: 640 });
    },
    flap() {
      noise(0.12, { volume: 0.12, lowpass: 900 });
      tone(500, 0.1, { type: 'square', volume: 0.07, slideTo: 760 });
    },
    land() {
      noise(0.07, { volume: 0.08, lowpass: 500 });
    },
    stumble() {
      tone(180, 0.22, { type: 'sawtooth', volume: 0.16, slideTo: 70 });
      noise(0.18, { volume: 0.16, lowpass: 700 });
      gobble();
    },
    corn() {
      tone(880, 0.09, { type: 'square', volume: 0.1 });
      tone(1318.5, 0.14, { type: 'square', volume: 0.1, delay: 0.07 });
    },
    nearMiss() {
      noise(0.14, { volume: 0.1, lowpass: 2600 });
      tone(1046.5, 0.1, { type: 'square', volume: 0.08 });
    },
    farmerShout() {
      // A gruff "HEY!" — two sawtooth bursts, pitch dropping.
      tone(210, 0.12, { type: 'sawtooth', volume: 0.16, slideTo: 150 });
      tone(180, 0.18, { type: 'sawtooth', volume: 0.16, slideTo: 110, delay: 0.14 });
    },
    caught() {
      gobble();
      tone(392, 0.2, { type: 'square', volume: 0.12, delay: 0.15 });
      tone(329.63, 0.2, { type: 'square', volume: 0.12, delay: 0.35 });
      tone(261.63, 0.45, { type: 'square', volume: 0.12, delay: 0.55 });
    },
    escaped() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
      notes.forEach((freq, i) => tone(freq, 0.18, { type: 'square', volume: 0.11, delay: i * 0.11 }));
      gobble();
    },
    stageUp() {
      tone(659.25, 0.12, { type: 'square', volume: 0.1 });
      tone(987.77, 0.2, { type: 'square', volume: 0.1, delay: 0.1 });
    },
    uiClick() {
      tone(700, 0.06, { type: 'square', volume: 0.08 });
    },
  };
}
