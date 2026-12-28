// 소리. 원작의 VCV Rack 패치를 Web Audio로 옮겼다. 모든 음은 55 Hz의 정수배이고, 55 Hz 자체는 거의 울리지 않는다.
import { SHIPS } from './data.js';
import { HARMONICS, chordLevels, detuneCents, oilLevel, oilOver, clamp } from './engine.js';

const ROOT = 55;
const SWELL = [8.3, 11.9, 15.1, 19.7, 25.3, 31.7]; // 여섯 음이 저마다 출렁이는 주기(초)
const PAN = [0, -.55, .55, -.8, .8, .3];

export function createSound() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const now = () => ctx.currentTime;
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const to = (param, v, t = 0.25) => param.setTargetAtTime(v, now(), t);
  const pan = (v, dest) => { const p = ctx.createStereoPanner(); p.pan.value = clamp(v, -1, 1); p.connect(dest); return p; };
  const osc = (f, dest, type = 'sine') => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(dest); return o; };

  // 잡음과 잔향은 파일 없이 만든다
  const noise = pink => {
    const b = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), d = b.getChannelData(0); let a = 0, c = 0, e = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      if (pink) { a = .997 * a + w * .099; c = .963 * c + w * .296; e = .57 * e + w * 1.05; d[i] = (a + c + e + w * .18) * .16; } else d[i] = w;
    }
    return b;
  };
  const PINK = noise(true), WHITE = noise(false);
  const play = (buffer, dest, loop = true) => { const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = loop; s.connect(dest); return s; };
  const hall = ctx.createBuffer(2, ctx.sampleRate * 4, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = hall.getChannelData(ch); for (let i = 0, y = 0; i < d.length; i++) { y += ((Math.random() * 2 - 1) - y) * .35; d[i] = y * (1 - i / d.length) ** 3.2; } }

  // 마지막: 부드럽게 누르고 → 전체 크기 → 스피커
  const mute = gain(1, ctx.destination), master = gain(0, mute);
  const press = ctx.createDynamicsCompressor(); press.threshold.value = -16; press.ratio.value = 4; press.attack.value = .01; press.release.value = .3; press.connect(master);
  const reverb = ctx.createConvolver(); reverb.buffer = hall;
  const wet = gain(.6, press); reverb.connect(wet);
  const bus = gain(1, press); bus.connect(reverb);

  // 바탕 층: 여섯 배음
  const voices = HARMONICS.map((n, i) => {
    const place = pan(0, bus), hole = gain(1, place), level = gain(0, hole), swell = gain(1, level);
    const lfoDepth = gain(.22, swell.gain); osc(1 / SWELL[i], lfoDepth).start();
    const o = osc(n * ROOT, swell); o.start();
    return { n, o, level, hole, place, base: .15 / Math.sqrt(1 + i * .45) };
  });
  const twinGain = gain(0, bus), twin = osc(110, twinGain); twin.start();       // 맥놀이
  const seventhGain = gain(0, bus), seventh = osc(385, seventhGain); seventh.start(); // 자리 없는 7번 배음
  const surfLow = ctx.createBiquadFilter(); surfLow.type = 'lowpass'; surfLow.frequency.value = 380;
  const surf = gain(.16, bus); surfLow.connect(surf); play(PINK, surfLow).start();
  const surfDepth = gain(.09, surf.gain); osc(1 / 11, surfDepth).start();

  const ping = (f, { level = .1, attack = .005, decay = .9, x = 0, dest = bus, slide, slideTime = decay } = {}) => {
    const t = now(), g = ctx.createGain(); g.connect(pan(x, dest));
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + attack); g.gain.exponentialRampToValueAtTime(1e-4, t + attack + decay);
    const o = osc(f, g); if (slide) { o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(slide, t + slideTime); }
    o.start(t); o.stop(t + attack + decay + .05);
  };
  const hiss = (type, freq, level, attack, decay, x = 0, buffer = WHITE) => {
    const t = now(), g = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.connect(g); g.connect(pan(x, bus));
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + attack); g.gain.exponentialRampToValueAtTime(1e-4, t + attack + decay);
    const s = play(buffer, f); s.start(t, Math.random() * 3); s.stop(t + attack + decay + .05);
  };

  let clear = 0, turn = 0, lastDrop = 0, lastBell = 0;
  return {
    ctx, mute: off => to(mute.gain, off ? 0 : 1, .05),
    master: (v, t = .4) => to(master.gain, v, t),

    // 매 프레임이 아니라 1초에 열 번 정도 부른다. 값 사이는 Web Audio가 이어 준다.
    // width 0~1: 해협이 열린 정도, levels: 끝 장면에서 쓰는 화음 크기, missing: 비어 있는 음
    sea(day, width, levels, missing = new Set()) {
      const oil = levels ? 0 : oilLevel(day) * (1 - clear); clear = Math.max(0, clear - .04);
      const L = levels || chordLevels(SHIPS[day]);
      voices.forEach((v, i) => {
        to(v.level.gain, missing.has(i) ? 0 : L[i] * v.base, .35);
        to(v.o.detune, detuneCents(v.n, oil)); to(v.place.pan, PAN[i] * width);
      });
      to(twin.frequency, 110 + (levels ? 0 : oilOver(day) * .2 * (1 - clear))); to(twinGain.gain, oil > .02 ? .055 * oil * L[0] : 0);
      to(seventhGain.gain, .028 * oil); to(wet.gain, .12 + .75 * width, .6);
    },
    ship(side) { if (now() - lastDrop < .07) return; lastDrop = now(); ping(ROOT * [8, 10, 12, 16][Math.random() * 4 | 0], { level: .022 + Math.random() * .012, x: side * .9 }); },
    // 빠진 목소리: 한 음이 부풀었다 사라지고 몇 초 뒤 돌아온다. 낮은 종이 함께 울린다.
    harm(size) {
      const v = voices[1 + turn++ % 5], t = now(), h = v.hole.gain;
      h.cancelScheduledValues(t); h.setTargetAtTime(1.7, t, .12); h.setTargetAtTime(0, t + .45, .1); h.setTargetAtTime(1, t + 3.2, .9);
      if (t - lastBell < .5) return; lastBell = t;
      [[41.2, 1], [113.7, .5], [222.6, .22], [368, .12]].forEach(([f, a]) => ping(f, { level: .13 * size * a, attack: .01, decay: 3.4 - a }));
    },
    news() { hiss('highpass', 3500, .035, .02, .5); },
    close() { ping(110, { level: .3, attack: .05, decay: 4, slide: 55, slideTime: 3 }); },
    gate() { clear = 1; ping(880, { level: .11, decay: 5 }); ping(1760, { level: .025, decay: 3 }); },
    push(x) { hiss('lowpass', 1200, .22, .12, .9, x, PINK); },
    boat(boat, x) { ping(ROOT * boat.harmonic, { level: .10, attack: .25, decay: 4.5, x }); },
    join(boat, x) { const f = ROOT * boat.harmonic; ping(f, { level: .13, attack: .3, decay: 5, x: x * .4 }); ping(f * 2, { level: .035, attack: .3, decay: 2.5, x: -.3 }); ping(f * 3, { level: .018, attack: .3, decay: 2, x: .3 }); },
    sink(boat, x) { const f = ROOT * boat.harmonic; ping(f, { level: .12, attack: .05, decay: 3.2, x, slide: f / 2 ** 1.5, slideTime: 3 }); },
    descend(seconds) { ping(440, { level: .12, attack: 1, decay: seconds, slide: 110 }); },
  };
}
