// 293일 기록 보기. 수평선 위는 지나간 배, 아래 붉은 빛은 피해가 보고된 날이다.
import { SHIPS, OIL, FIRST_DAY } from './data.js';
import { DAYS, OPEN_SHIPS, HARM, isOpen, dateText } from './engine.js';

const EVENTS = { 8: '미국과 이스라엘의 이란 공습', 47: '휴전 발표', 117: '양해각서', 138: '휴전 붕괴' };
const TOP = Math.max(...SHIPS);

export function describe(day) {
  return {
    date: dateText(day), ships: SHIPS[day], oil: OIL[day].toFixed(2),
    open: isOpen(day), harm: HARM.has(day), event: EVENTS[day] || '',
  };
}

export const spoken = d => [d.date, `배 ${d.ships}척`, d.open ? '열린 날' : '닫힌 날', d.harm && '민간인 피해가 보고된 날', d.event].filter(Boolean).join(', ');

export function createRecord(root, { onOpen, onPick, onGo, onClose }) {
  const $ = name => root.querySelector(`[data-r="${name}"]`);
  const canvas = $('chart'), range = $('day'), ctx = canvas.getContext('2d');
  range.max = DAYS - 1;

  function draw() {
    const w = canvas.clientWidth, h = canvas.clientHeight, day = range.valueAsNumber;
    if (!w) return;
    const ratio = devicePixelRatio || 1;
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    ctx.scale(ratio, ratio); ctx.font = '400 12px "Pretendard Variable",Pretendard,system-ui,sans-serif';
    const floor = h - 40, tall = floor - 8, x = d => (d + 0.5) / DAYS * w, bar = Math.max(1, w / DAYS * 0.62);

    for (let d = 0; d < DAYS; d++) {
      const top = SHIPS[d] / TOP * tall;
      ctx.fillStyle = isOpen(d) ? '#eef2fa' : '#8791a1';
      ctx.fillRect(x(d) - bar / 2, floor - top, bar, top);
      if (HARM.has(d)) { ctx.fillStyle = '#e0483a'; ctx.fillRect(x(d) - bar / 2, floor + 3, bar, 9); }
    }
    ctx.fillStyle = '#5b6472'; ctx.fillRect(0, floor, w, 1);

    const limit = floor - OPEN_SHIPS / TOP * tall;
    ctx.strokeStyle = '#6d7787'; ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(0, limit); ctx.lineTo(w, limit); ctx.stroke(); ctx.setLineDash([]);

    ctx.fillStyle = '#a3abb8'; ctx.textAlign = 'left';
    const step = w < 520 ? 2 : 1;
    for (let m = 2; m < 12; m += step) ctx.fillText(`${m + 1}월`, x((Date.UTC(2026, m, 1) - FIRST_DAY) / 864e5), h - 4);
    ctx.textAlign = 'right'; ctx.fillText(`하루 ${OPEN_SHIPS}척`, w, limit - 6);

    ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(x(day)) - 0.75, 0, 1.5, floor + 14);
    ctx.beginPath(); ctx.arc(x(day), floor - SHIPS[day] / TOP * tall, 4, 0, 7); ctx.fill();
  }

  function show() {
    const d = describe(range.valueAsNumber);
    $('date').textContent = d.date;
    $('ships').textContent = `${d.ships}척`;
    $('oil').textContent = `${d.oil}달러`;
    $('state').textContent = d.open ? '열린 날' : '닫힌 날';
    $('note').textContent = [d.event, d.harm && '민간인 피해가 보고된 날'].filter(Boolean).join(' · ');
    $('note').classList.toggle('harm', d.harm);
    range.setAttribute('aria-valuetext', spoken(d));
    draw();
  }

  range.addEventListener('input', () => { show(); onPick(range.valueAsNumber); });
  $('go').addEventListener('click', () => { root.returnValue = 'go'; root.close('go'); });
  $('close').addEventListener('click', () => root.close(''));
  root.addEventListener('close', () => { document.body.classList.remove('recording'); root.returnValue === 'go' ? onGo(range.valueAsNumber) : onClose(); });
  new ResizeObserver(draw).observe(canvas);

  return {
    open(day) {
      range.value = day; root.returnValue = '';
      document.body.classList.add('recording'); root.showModal(); range.focus({ focusVisible: false });
      show(); onOpen(); onPick(day);
    },
  };
}
