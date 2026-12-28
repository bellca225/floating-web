// 점으로 그리는 빛들: 수평선을 지나간 배, 끝에 켜지는 293일의 날짜 빛.
import * as THREE from 'three';
import { SHIPS } from './data.js';
import { DAYS, HARM, isOpen, clamp, smooth } from './engine.js';

// 가운데가 밝고 가장자리가 번지는 동그란 점
export const sprite = pixelRatio => (color, size, tail = 0) => new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color(color) }, uSize: { value: size }, uScale: pixelRatio },
  vertexShader: `attribute float bright; attribute vec3 tint; varying float b; varying vec3 vt; uniform float uSize; uniform vec2 uScale;
    void main(){ b = bright; vt = tint; vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p;
    gl_PointSize = uSize < 0.0 ? -uSize * uScale.x : max(5.0 * uScale.x, uSize * uScale.y / -p.z); }`,
  fragmentShader: `uniform vec3 uColor; varying float b; varying vec3 vt; void main(){ float d = length(gl_PointCoord - .5) * 2.0;
    float a = exp(-d*d*22.0) + .30 * exp(-d*d*5.0) * (1.0 - smoothstep(.7, 1.0, d)); gl_FragColor = vec4(uColor * ${tail ? 'vt' : '1.0'}, a * b); }`,
  transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
});

const MAX = 150, LIFE = 7.6;

// 지나간 배. 하루 4척이면 1초에 0.5개 남짓, 15척이면 약 2개가 떠오른다.
export function createShipLights(scene, make, onShip) {
  const pos = new Float32Array(MAX * 3), bright = new Float32Array(MAX), born = new Float32Array(MAX).fill(-99), peak = new Float32Array(MAX);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('bright', new THREE.BufferAttribute(bright, 1));
  const points = new THREE.Points(g, make(0xf3f6ff, -9)); points.frustumCulled = false; scene.add(points);
  let next = 0, due = 0, clock = 0;
  return {
    clear() { born.fill(-99); },
    update(dt, day, halfWidth, fade, active) {
      clock += dt;
      if (active) due += SHIPS[day] * 0.133 * dt;
      while (due >= 1) {
        due--;
        const side = Math.random() * 2 - 1, z = 34 + Math.random() ** 2 * 90;
        pos.set([side * z * halfWidth, 0.02, -z], next * 3);
        born[next] = clock; peak[next] = 0.45 + Math.random() * 0.55; next = (next + 1) % MAX;
        onShip(side);
      }
      for (let i = 0; i < MAX; i++) { const a = (clock - born[i]) / LIFE; bright[i] = a < 1 ? smooth(0, .15, a) * (1 - smooth(.6, 1, a)) * peak[i] * fade : 0; }
      g.attributes.position.needsUpdate = g.attributes.bright.needsUpdate = true;
    },
  };
}

// 날짜 빛. 왼쪽부터 켜지고, 오른쪽(마지막 날)부터 떨어진다. 열린 31일만 남는다.
export function createDayLights(scene, make) {
  const pos = new Float32Array(DAYS * 3), bright = new Float32Array(DAYS), tint = new Float32Array(DAYS * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('bright', new THREE.BufferAttribute(bright, 1)); g.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
  const points = new THREE.Points(g, make(0xffffff, -6, 1)); points.frustumCulled = false; scene.add(points);
  const Z = 100;
  return {
    update(on, fall, halfWidth, fade) {  // on 0~1: 켜짐, fall: 떨어지기 시작한 뒤 지난 시간의 비율
      points.visible = on > 0 && fade > 0;
      if (!points.visible) return;
      for (let i = 0; i < DAYS; i++) {
        const u = i / (DAYS - 1), lit = clamp((on * 1.06 - u) / 0.06), drops = !isOpen(i);
        const a = drops ? Math.max(0, fall * 1.35 - (1 - u)) : 0;           // 각 빛이 떨어진 시간
        const wobble = Math.sin(i * 12.9898) * 43758.5453 % 1;
        const red = HARM.has(i) && drops ? smooth(0, 0.03, a) : 0;
        pos.set([(u * 2 - 1) * Z * halfWidth * 0.9, 1.45 - a * a * 260 * (1 + 0.45 * wobble), -Z], i * 3);
        tint.set([1, 1 - red * 0.86, 1 - red * 0.84], i * 3);
        bright[i] = lit * (1 - smooth(0.18, 0.36, a)) * 0.95 * fade;
      }
      for (const k of ['position', 'bright', 'tint']) g.attributes[k].needsUpdate = true;
    },
  };
}
