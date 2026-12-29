// 시계 하나로 화면과 소리를 함께 움직인다.
import * as THREE from 'three';
import { NEWS_DAYS, CLOSE_DAYS, GATE_DAYS, SHIPS } from './data.js';
import { T, dayAt, timeOfDay, dateText, phaseAt, oilLevel, HARM, HARMONICS, chordLevels, swipeDetector, smooth, clamp, lerp } from './engine.js';
import { createSea } from './sea.js';
import { createBoats, createLanterns } from './boats.js';
import { sprite, createShipLights, createDayLights } from './lights.js';
import { createSound } from './sound.js';
import { createRecord } from './record.js';

const $ = id => document.getElementById(id);
const canvas = $('sea');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.localClippingEnabled = true;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
camera.position.y = 1.7;
scene.add(new THREE.HemisphereLight(0xdfe7f5, 0x1a1d24, 1.1));
const moon = new THREE.DirectionalLight(0xffffff, 2.2); moon.position.set(-2, 3, 2.5); scene.add(moon);

// ── 화면 크기와 선명도 ──
const scale = { value: new THREE.Vector2(1, 1) };
let quality = Math.min(devicePixelRatio || 1, 1.75), halfWidth = 1;
function resize() {
  const w = innerWidth, h = innerHeight, tall = h > w;
  renderer.setPixelRatio(quality); renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.fov = tall ? 56 : 42;
  const horizon = tall ? 0.34 : 0.31;                                     // 위에서 몇 %에 수평선이 오는지
  camera.rotation.x = -Math.atan((1 - 2 * horizon) * Math.tan(camera.fov * Math.PI / 360));
  camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  halfWidth = Math.tan(camera.fov * Math.PI / 360) * camera.aspect / Math.cos(camera.rotation.x);
  sea.uniforms.uSpan.value = clamp(halfWidth * 1.7, 0.4, 1);                 // 좁은 화면에서는 빛의 문도 좁게
  scale.value.set(quality, h * quality * 0.6);
}
addEventListener('resize', resize);

const sea = createSea(camera); scene.add(sea.mesh);
const make = sprite(scale);
let sound = null;
const sunk = new Set();                  // 가라앉힌 배가 비워 둔 음 (끝에서만 들린다)
const boats = createBoats(scene, sea, (what, boat, x) => {
  sound?.[what](boat, boat.screenX || 0);
  if (what === 'sink') sunk.add(1 + (boat.harmonic + sunk.size) % (HARMONICS.length - 1)); // 110 Hz(0번)는 남긴다
});
const ships = createShipLights(scene, make, side => sound?.ship(side));
const dayLights = createDayLights(scene, make);
const lanterns = createLanterns(scene, HARM.size, make);

// ── 상태 ──
let t = 0, today = -1, lastPhase = '', running = false, soundClock = 0;
const flow = { ships: SHIPS[0], oil: 0, gate: 0, strike: 0, line: 2, width: 1 };
const follow = (key, goal, dt, seconds) => { flow[key] += (goal - flow[key]) * (1 - Math.exp(-dt / seconds)); };

function restart() {
  t = 0; today = -1; lastPhase = ''; sunk.clear(); boats.clear(); sea.clear(); ships.clear();
  Object.assign(flow, { ships: SHIPS[0], oil: oilLevel(0), gate: 0, strike: 0, line: 2, width: 1 });
}

function newDay(day) {
  if (HARM.has(day)) {
    const first = day === 8;             // 2/28, 피해가 가장 컸던 날
    const side = (day * 0.618 % 1) * 2 - 1, far = 6 + (day * 0.377 % 1) * 9;
    sea.stain(side * far * halfWidth * 0.85, -far, first ? 3.4 : 1.7);
    sound?.harm(first ? 1 : 0.55);
  }
  if (NEWS_DAYS.includes(day)) sound?.news();
  if (CLOSE_DAYS.includes(day)) { sound?.close(); flow.strike = 1; }
  if (GATE_DAYS.includes(day)) { sound?.gate(); gateUntil = t + (day === GATE_DAYS[0] ? 5 : 6.5); }
}
let gateUntil = -1;

function newPhase(name) {
  if (name === 'days') sound?.master(0.9, 1.2);
  if (name === 'lights') { boats.clear(); gateUntil = -1; }
  if (name === 'silence') sound?.master(0, 0.12);
  if (name === 'lanterns') sound?.master(0.9, 0.8);
  if (name === 'dark') sound?.master(0, 0.5);
}

// 기록을 넘겨 보는 동안: 시계는 멈추고 바다만 그날의 모습으로 바뀐다
let held = false, peekDay = -1, peekAge = 0;
function showSea(fade) {
  const u = sea.uniforms;
  u.uRough.value = 0.85 + flow.oil * 1.25; u.uMoon.value = 1 - flow.oil * 0.32; u.uWarm.value = flow.oil;
  u.uGate.value = flow.gate; u.uStrike.value = flow.strike; u.uLine.value = flow.line; u.uFade.value = fade;
}
function peek(dt) {
  const d = peekDay;
  follow('ships', SHIPS[d], dt, 0.25); follow('oil', oilLevel(d), dt, 0.35);
  follow('gate', GATE_DAYS.includes(d) ? 1 : 0, dt, 0.35); follow('strike', CLOSE_DAYS.includes(d) ? 0.7 : 0, dt, 0.35);
  follow('line', lerp(0.22, 2.4, clamp(SHIPS[d] / 40)), dt, 0.35);
  const before = peekAge; peekAge += dt;
  if (before < 0.25 && peekAge >= 0.25 && HARM.has(d)) sea.stain(-5 * halfWidth, -13, d === 8 ? 3.4 : 1.7); // 멈춘 날에만 번진다
  showSea(1); sea.update(dt); ships.update(dt, d, halfWidth, 1, true);
}

let descended = false;
function step(dt) {
  t += dt;
  if (t >= T.loop) restart();
  const phase = phaseAt(t), day = Math.floor(dayAt(t));
  if (phase !== lastPhase) { newPhase(phase); lastPhase = phase; descended = false; }
  while (phase === 'days' && t > T.first && today < day) newDay(++today);

  const ending = phase !== 'days', peace = phase === 'silence' || phase === 'lanterns' || phase === 'dark'; // 마지막 바다는 첫날의 바다다
  const d = peace ? 0 : day;
  follow('ships', SHIPS[d], dt, 0.6); follow('oil', oilLevel(d), dt, 1.2);
  follow('gate', t < gateUntil ? 1 : 0, dt, 0.7); follow('strike', 0, dt, 0.7);
  follow('line', lerp(0.22, 2.4, clamp(flow.ships / 40)), dt, 1.4);
  follow('width', clamp(flow.ships / 45, 0.04, 1), dt, 1);

  const fall = clamp((t - T.fall) / (T.fallEnd - T.fall));
  const lightsFade = phase === 'lanterns' ? 1 - smooth(T.lanterns, T.lanterns + 3, t) : 1;
  const fade = smooth(0, 1.6, t) * (1 - smooth(T.fade, T.end, t));
  const dim = phase === 'lights' || phase === 'silence' ? 1 - 0.62 * smooth(T.lightsOn, T.fall + 2, t) : phase === 'lanterns' ? lerp(0.38, 0.62, smooth(T.lanterns, T.lanterns + 4, t)) : 1;

  const u = sea.uniforms;
  u.uRough.value = 0.85 + flow.oil * 1.25; u.uMoon.value = (1 - flow.oil * 0.32) * dim; u.uWarm.value = flow.oil;
  u.uGate.value = flow.gate; u.uStrike.value = flow.strike; u.uLine.value = flow.line; u.uFade.value = fade;
  sea.update(dt); boats.update(dt, t, flow.gate);
  ships.update(dt, day, halfWidth, fade * (ending ? 0 : 1), !ending);
  dayLights.update(ending ? clamp((t - T.lightsOn) / 1.6) : 0, fall, halfWidth, fade * lightsFade);
  lanterns.update(phase === 'lanterns' || phase === 'dark' ? clamp((t - T.lanterns) / 7) : 0, t, fade, clamp(halfWidth * 1.8, 0.4, 1));
  $('date').textContent = ending ? '' : dateText(day);
  $('date').style.opacity = ending ? 0 : fade;

  soundClock += dt;
  if (sound && soundClock > 0.1) {
    soundClock = 0;
    let levels = null;
    if (phase === 'lights') {                            // 켜지는 만큼 차오르고, 떨어지는 만큼 걷힌다
      const on = clamp((t - T.lightsOn) / 1.6), left = on * (1 - fall) * 96;
      levels = chordLevels(left).map((v, i) => i ? v : on * (1 - smooth(0.9, 1, fall)));
      if (fall > 0.55 && !descended) { descended = true; sound.descend(4); }
    } else if (peace) levels = chordLevels(SHIPS[0]);
    sound.sea(d, ending ? clamp(1 - fall + (peace ? 1 : 0), 0.05, 1) : flow.width, levels, phase === 'lanterns' ? sunk : undefined);
  }
}

// ── 배 띄우기 ──
function push(swipe) {
  if (!running || phaseAt(t) !== 'days') return;
  const x = (swipe.x * 2 - 1) * halfWidth * 3.3 * 0.8;
  const boat = boats.launch(Math.floor(dayAt(t)), swipe, x);
  if (!boat) return;
  const side = swipe.x * 2 - 1;
  sound?.push(side * 0.8); sound?.boat(boat, side * 0.8);
  $('hint').classList.remove('on');
}
const swipe = swipeDetector();
const track = e => { const s = swipe.move(e.clientX / innerWidth, e.clientY / innerHeight, performance.now() / 1000); if (s) push(s); };
canvas.addEventListener('pointerdown', e => { swipe.clear(); track(e); });
canvas.addEventListener('pointermove', track);
canvas.addEventListener('pointerup', () => swipe.clear());
addEventListener('keydown', e => {
  if (e.target.closest?.('button, a, dialog') || !running) return;
  if (e.key === ' ' || e.key === 'ArrowUp') { e.preventDefault(); if (!e.repeat) push({ x: 0.5, angle: (Math.random() - 0.5) * 0.7, power: 0.6 }); }
});

// ── 버튼 ──
function begin(day = -1) {               // day를 주면 그날부터 시작한다
  if (!sound) { try { sound = createSound(); sound.mute(muted); } catch { sound = null; } }  // 소리를 못 켜도 화면은 간다
  document.body.classList.add('playing'); restart();
  if (day > 0) { t = timeOfDay(day); today = day - 1; Object.assign(flow, { ships: SHIPS[day], oil: oilLevel(day) }); }
  running = true; hold(false); canvas.focus();
  setTimeout(() => $('hint').classList.add('on'), day > 0 ? 400 : 2200); setTimeout(() => $('hint').classList.remove('on'), day > 0 ? 7000 : 11000);
}
function hold(on) { held = on; if (on || document.hidden) sound?.ctx.suspend(); else sound?.ctx.resume(); }

const record = createRecord($('record'), {
  onOpen: () => hold(true),
  onPick(day) { peekDay = day; peekAge = 0; },
  onGo: day => begin(day),
  onClose() { hold(false); if (!running) { restart(); showCover(); } },
});
$('open-record').addEventListener('click', () => record.open(running && phaseAt(t) === 'days' ? Math.floor(dayAt(t)) : 0));
$('start').addEventListener('click', () => begin());
let muted = false;
$('mute').addEventListener('click', () => { muted = !muted; sound?.mute(muted); $('mute').textContent = muted ? '소리 켜기' : '소리 끄기'; });
$('about').addEventListener('click', () => { hold(true); $('info').showModal(); });
$('info').addEventListener('close', () => hold(false));
$('close').addEventListener('click', () => $('info').close());
$('info').addEventListener('click', e => { if (e.target === $('info')) $('info').close(); });
document.addEventListener('visibilitychange', () => hold(held));

// ── 그리기 ──
let before = 0, slow = 0, frames = 0;
function frame(ms) {
  const real = (ms - before) / 1000, dt = Math.min(0.05, real); before = ms;
  if (held && document.body.classList.contains('recording')) peek(dt);
  else if (running && !held) step(dt);
  else sea.update(dt);
  renderer.render(scene, camera);
  // 느린 기기에서는 선명도를 한 단계씩 낮춘다
  if (!document.hidden && real < 0.5) { slow += real; if (++frames === 60) { if (slow / 60 > 1 / 40 && quality > 0.6) { quality = Math.max(0.6, quality * 0.8); resize(); } slow = frames = 0; } }
}
function showCover() {
  sea.uniforms.uRough.value = 0.85; sea.uniforms.uMoon.value = 1; sea.uniforms.uWarm.value = 0;
  sea.uniforms.uGate.value = 0; sea.uniforms.uStrike.value = 0; sea.uniforms.uLine.value = 2; ships.update(0, 0, halfWidth, 0, false);
}
resize(); restart(); showCover();
lanterns.update(0, 0, 0); dayLights.update(0, 0, 1, 0);
document.body.classList.add('ready');
if (window.__test) window.__test({ boats, peek, flow, step, push, sea, render: () => renderer.render(scene, camera), begin() { restart(); running = true; document.body.classList.add('playing'); }, quality(q) { quality = q; resize(); }, get t() { return t; }, get running() { return running; }, get held() { return held; }, sunk });
else renderer.setAnimationLoop(frame);
