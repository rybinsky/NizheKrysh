let ctx,
  out,
  motor,
  drive,
  water,
  foam,
  rain,
  noise,
  mode = true;
export function sound() {
  if (ctx) {
    ctx.resume();
    return;
  }
  ctx = new AudioContext();
  out = ctx.createGain();
  out.gain.value = 0.37;
  out.connect(ctx.destination);
  motor = ctx.createOscillator();
  motor.type = 'triangle';
  drive = ctx.createGain();
  drive.gain.value = 0;
  motor.connect(drive).connect(out);
  motor.start();
  const buf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
  let a = buf.getChannelData(0),
    prev = 0;
  for (let i = 0; i < a.length; i++) {
    prev = 0.98 * prev + 0.04 * (Math.random() * 2 - 1);
    a[i] = prev;
  }
  water = ctx.createBufferSource();
  water.buffer = buf;
  water.loop = true;
  const wash = ctx.createBiquadFilter();
  wash.type = 'bandpass';
  wash.frequency.value = 1180;
  wash.Q.value = 0.56;
  foam = ctx.createGain();
  foam.gain.value = 0;
  water.connect(wash).connect(foam).connect(out);
  water.connect(out);
  const hiss = ctx.createBufferSource();
  hiss.buffer = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate);
  noise = hiss.buffer;
  const samples = hiss.buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const roof = ctx.createBiquadFilter();
  roof.type = 'lowpass';
  roof.frequency.value = 4800;
  rain = ctx.createGain();
  rain.gain.value = 0;
  hiss.loop = true;
  hiss.connect(roof).connect(rain).connect(out);
  hiss.start();
  water.start();
}
export function audioToggle() {
  mode = !mode;
  out.gain.setTargetAtTime(mode ? 0.37 : 0, ctx.currentTime, 0.05);
  return mode;
}
export function hum(speed, run, wet = 0, road = false, spill = 0) {
  foam.gain.setTargetAtTime(
    Math.max(spill, run && !road ? Math.min(2.3, Math.abs(speed) * 0.2) : 0),
    ctx.currentTime,
    0.24,
  );
  rain.gain.setTargetAtTime(wet * 0.23, ctx.currentTime, 0.16);
  drive.gain.setTargetAtTime(run ? 0.045 + Math.abs(speed) * 0.008 : 0, ctx.currentTime, 0.06);
  motor.frequency.setTargetAtTime(
    road ? 42 + Math.abs(speed) * 5 - 18 * Math.floor(Math.abs(speed) / 6) : 48 + Math.abs(speed) * 3,
    ctx.currentTime,
    0.075,
  );
}
export function tone(freq = 640, len = 0.4, vol = 0.22, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay,
    o = ctx.createOscillator(),
    g = ctx.createGain();
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.024);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + len);
}
export function ring() {
  for (let i = 0; i < 6; i++) {
    tone(i % 2 ? 760 : 950, 0.34, 0.11, i * 0.088);
    tone(1460, 0.23, 0.055, i * 0.088);
  }
}
export function audioBus() {
  return out;
}

// A shared noise buffer supplies gravel, timber scuffs and water strokes.
// Start each contact at a different offset so consecutive steps do not loop.
export function footstep(surface, strength = 1, wet = 0, contact = 'step') {
  if (!ctx || !mode || !noise || !(strength > 0)) return;
  const now = ctx.currentTime,
    variation = 0.91 + Math.random() * 0.17;
  function envelope(source, start, length, level, attack) {
    const gain = ctx.createGain(),
      at = now + start;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level * strength, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(gain).connect(out);
  }
  function crunch(delay, length, frequency, gain, attack = 0.008) {
    const src = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.7;
    filter.frequency.value = frequency * variation;
    src.buffer = noise;
    src.connect(filter);
    envelope(filter, delay, length, gain, attack);
    src.start(now + delay, Math.random() * 4, length);
  }
  if (surface === 'water') {
    if (contact === 'splash') {
      // The pressure wave precedes the spray and the longer, darker wash.
      crunch(0, 0.31, 145, 1.83, 0.019);
      crunch(0.018, 0.36, 2240, 0.31, 0.054);
      crunch(0.068, 0.89, 645, 0.89, 0.092);
      crunch(0.22, 0.47, 1490, 0.26, 0.075);
    } else {
      crunch(0, 0.45, 470, 0.43, 0.078);
      crunch(0.073, 0.28, 2300, 0.156, 0.042);
    }
    return;
  }
  if (contact === 'roll') {
    crunch(0, 0.36, 570, 0.54, 0.053);
    crunch(0.097, 0.29, 1520, 0.19, 0.04);
    return;
  }
  const hard = surface === 'concrete',
    pier = surface === 'pier';
  // A broad impact instead of a pitched kick. Planks resonate longer.
  crunch(0, hard ? 0.16 : pier ? 0.26 : 0.19, hard ? 106 : pier ? 163 : 198, 1.43, 0.009);
  if (contact === 'land') {
    crunch(0.006, 0.26, 84, 2.15, 0.018);
    crunch(0.053, 0.21, hard ? 660 : 310, 0.39, 0.015);
    crunch(0.094, 0.28, 1260, 0.15, 0.037);
  }
  crunch(0, 0.128, hard ? 714 : 435, 0.46);
  crunch(0.037, hard ? 0.164 : 0.11, hard ? 3250 : 1790, 0.13);
  if (wet > 0.04 && surface !== 'boards') crunch(0.052, 0.219, 1650, 0.13 * wet, 0.029);
}
