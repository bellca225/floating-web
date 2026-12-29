import test from 'node:test';
import assert from 'node:assert/strict';
import { SHIPS, OIL, HARM_DAYS } from '../site/js/data.js';
import * as E from '../site/js/engine.js';
import { describe, spoken } from '../site/js/record.js';
const day = (m, d) => (Date.UTC(2026, m - 1, d) - Date.UTC(2026, 1, 20)) / 864e5;

test('기록은 293일이고 기획서의 수치와 같다', () => {
  assert.equal(SHIPS.length, 293); assert.equal(OIL.length, 293);
  assert.equal(HARM_DAYS.length, 51);
  assert.ok(HARM_DAYS.includes(day(3, 1))); assert.ok(!HARM_DAYS.includes(day(3, 8)));
  assert.equal(SHIPS.slice(0, 8).reduce((a, b) => a + b) / 8, 96.5);
  assert.equal(SHIPS[day(4, 8)], 3);
  assert.equal(OIL[day(4, 7)], 138.21); assert.equal(Math.min(...OIL), 68.53);
});
test('열린 날은 31일이고 6/22~7/8은 끊기지 않는다', () => {
  assert.equal(SHIPS.filter((_, i) => E.isOpen(i)).length, 31);
  for (let d = day(6, 22); d <= day(7, 8); d++) assert.ok(E.isOpen(d));
  assert.ok(!E.isOpen(day(7, 9)));
});
test('날짜와 시각이 서로 맞는다', () => {
  assert.equal(E.dayAt(0), 0);
  for (const d of [0, 7, 8, 47, 200, 292]) assert.equal(Math.floor(E.dayAt(E.timeOfDay(d) + 0.01)), d);
  assert.equal(E.dateText(292), '2026. 12. 9');
  assert.ok(E.timeOfDay(292) < E.T.lightsOn);
});
test('닫힌 날에는 아무리 세게 밀어도 가라앉는다', () => {
  assert.equal(E.launch(day(4, 8), 0, 1).open, false);
  assert.ok(E.launch(day(4, 8), 0, 99).reach < 0.5);
  assert.equal(E.launch(0, 0, 0).open, true);
});
test('화음은 배가 많을수록 차고 110 Hz는 남는다', () => {
  assert.deepEqual(E.chordLevels(96.5), [1, 1, 1, 1, 1, 1]);
  const four = E.chordLevels(4); assert.equal(four[0], 1); assert.ok(four[1] < 0.05);
  assert.ok(Math.abs(E.chordLevels(15)[1] - 0.8) < 0.15);
});
test('유가 최고일 때 조율은 18센트와 126센트', () => {
  assert.ok(Math.abs(E.detuneCents(2, 1) - 18) < 1e-9); assert.ok(Math.abs(E.detuneCents(8, 1) - 126) < 1e-6);
});
test('손짓: 12% 넘게 올리면 한 척, 내리거나 느리면 없음, 0.8초 쉼', () => {
  const run = (s, pts) => pts.map(p => s.move(...p)).filter(Boolean).length;
  const up = t => [0, 1, 2, 3].map(i => [0.5, 0.8 - i * 0.06, t + i * 0.05]);
  const s = E.swipeDetector();
  assert.equal(run(s, up(0)), 1); assert.equal(run(s, up(0.3)), 0); s.clear(); assert.equal(run(s, up(1.5)), 1);
  assert.equal(run(E.swipeDetector(), [0, 1, 2, 3].map(i => [0.5, 0.3 + i * 0.06, i * 0.05])), 0);
  assert.equal(run(E.swipeDetector(), [0, 1, 2, 3, 4].map(i => [0.5, 0.8 - i * 0.05, i * 0.3])), 0);
  assert.equal(run(E.swipeDetector(), [[0.5, 0.9, 0], [0.5, 0.3, 0.02]]), 0);
});
test('기록 보기는 작품과 같은 기준으로 하루를 읽는다', () => {
  const truce = describe(day(4, 8));
  assert.deepEqual(truce, { date: '2026. 4. 8', ships: 3, oil: '122.11', open: false, harm: false, event: '휴전 발표' });
  assert.equal(spoken(describe(day(2, 28))), '2026. 2. 28, 배 57척, 열린 날, 민간인 피해가 보고된 날, 미국과 이스라엘의 이란 공습');
});
