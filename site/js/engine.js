// 작품의 규칙. 화면도 소리도 모르는 순수한 계산만 둔다. (test/engine.test.js로 확인)
import { SHIPS, OIL, HARM_DAYS, FIRST_DAY } from './data.js';

export const DAYS = SHIPS.length;
export const OPEN_SHIPS = 15; // 하루 15척 이상이면 열린 날

// 시간표(초). 전쟁 전 8일은 하루 2초, 그 뒤는 하루 0.3초.
export const T = {
  first: 3.2, slowDays: 8, slow: 2, fast: 0.3,
  lightsOn: 104.8, fall: 106.6, fallEnd: 112.6, silence: 114.4, lanterns: 115.4,
  fade: 127.6, end: 130, loop: 132,
};
const WAR = T.first + T.slowDays * T.slow;

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;

// 작품 시각 → 며칠째(소수 포함)
export function dayAt(t) {
  if (t <= T.first) return 0;
  if (t < WAR) return (t - T.first) / T.slow;
  return Math.min(DAYS - 0.001, T.slowDays + (t - WAR) / T.fast);
}
// 며칠째 → 그날이 시작되는 시각
export const timeOfDay = d => d < T.slowDays ? T.first + d * T.slow : WAR + (d - T.slowDays) * T.fast;

export const isOpen = day => SHIPS[day] >= OPEN_SHIPS;
export const HARM = new Set(HARM_DAYS);

const OIL_MIN = Math.min(...OIL), OIL_MAX = Math.max(...OIL);
export const oilLevel = day => (OIL[day] - OIL_MIN) / (OIL_MAX - OIL_MIN); // 0(최저)~1(최고)
export const oilOver = day => OIL[day] - OIL_MIN; // 최저가보다 몇 달러 비싼지

export function dateText(day) {
  const d = new Date(FIRST_DAY + day * 864e5);
  return `${d.getUTCFullYear()}. ${d.getUTCMonth() + 1}. ${d.getUTCDate()}`;
}

// 지금 장면
export function phaseAt(t) {
  if (t < T.lightsOn) return 'days';
  if (t < T.silence) return 'lights';
  if (t < T.lanterns) return 'silence';
  if (t < T.end) return 'lanterns';
  return 'dark';
}

// 바다의 화음. 배가 많을수록 아래 배음부터 차오른다. 110 Hz는 늘 남는다.
export const HARMONICS = [2, 3, 4, 5, 6, 8];
const FILL = [[-2, 0], [3, 18], [12, 30], [22, 48], [35, 70], [50, 92]];
export const chordLevels = ships => FILL.map(([a, b], i) => i ? smooth(a, b, ships) : 1);

// 유가가 최고일 때 110 Hz는 18센트, 440 Hz는 126센트까지 높아진다. 그 사이는 거듭제곱으로 잇는다.
export const detuneCents = (n, oil) => 18 * (n / 2) ** Math.log2(Math.sqrt(7)) * oil;

// 배를 띄운다. 운명은 띄운 날이 열려 있는지로만 정해지고, 세게 밀어도 바뀌지 않는다.
export function launch(day, angle, power) {
  const open = isOpen(day);
  return {
    open,
    angle: clamp(angle, -0.55, 0.55),
    harmonic: 4 + Math.round((clamp(angle, -0.55, 0.55) + 0.55) / 1.1 * 8), // 방향에 따라 4~12번 배음
    reach: open ? 1 : 0.2 + 0.25 * clamp(power), // 닫힌 날에도 세게 밀면 조금 더 멀리 가서 가라앉는다
    speed: 1 - 0.35 * oilLevel(day), // 유가가 높으면 더디다
    oil: oilLevel(day),
  };
}

// 쓸어 올리는 손짓 찾기. 0.45초 안에 화면 높이의 12% 넘게 올라가면 배 한 척, 다음 배까지 0.8초.
// 한 번에 30% 넘게 건너뛴 값은 버린다. 손가락, 마우스, 나중에 붙일 손 추적까지 모두 이 함수를 지난다.
export function swipeDetector() {
  let path = [], last = -9;
  return {
    clear() { path = []; },
    // x, y는 0~1 (y는 위가 0), now는 초
    move(x, y, now) {
      const prev = path.at(-1);
      if (prev && Math.abs(y - prev.y) > 0.3) { path = []; return null; }
      path.push({ x, y, now });
      while (path.length && now - path[0].now > 0.45) path.shift();
      const low = path.reduce((a, b) => b.y > a.y ? b : a, path[0]);
      const up = low.y - y;
      if (up < 0.12 || now - last < 0.8) return null;
      last = now; path = [];
      return { x: low.x, angle: Math.atan2(x - low.x, up), power: clamp((up / Math.max(0.05, now - low.now)) / 2) };
    },
  };
}
