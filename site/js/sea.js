// 바다와 하늘. 화면 전체를 덮는 삼각형 하나에 픽셀마다 시선을 쏘아, 물에 닿으면 물결을, 아니면 하늘을 그린다.
import * as THREE from 'three';

export const MAX_BOATS = 5, MAX_STAINS = 8, MAX_RINGS = 8;

const vertexShader = /* glsl */`
varying vec3 vRay;
uniform mat4 uInvProj, uInvView;
void main() {
  gl_Position = vec4(position.xy, 1.0, 1.0);
  vec4 p = uInvProj * vec4(position.xy, 1.0, 1.0);
  vRay = (uInvView * vec4(p.xyz / p.w, 0.0)).xyz;
}`;

const fragmentShader = /* glsl */`
precision highp float;
varying vec3 vRay;
uniform float uTime, uRough, uMoon, uGate, uLine, uStrike, uFade, uHeight, uWarm, uSpan;
uniform vec4 uBoats[${MAX_BOATS}];   // x, z, 진행 방향, 세기
uniform vec4 uRings[${MAX_RINGS}];   // x, z, 나이, 세기
uniform vec4 uStains[${MAX_STAINS}]; // x, z, 나이, 크기

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// 칸마다 값이 아니라 기울기를 두고 잇는 노이즈. 칸 모양이 드러나지 않아, 번진 가장자리가 조각나지 않는다.
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec4 a = 6.2832 * vec4(hash(i), hash(i + vec2(1, 0)), hash(i + vec2(0, 1)), hash(i + vec2(1, 1)));
  vec4 d = cos(a) * vec4(f.x, f.x - 1.0, f.x, f.x - 1.0) + sin(a) * vec4(f.y, f.y, f.y - 1.0, f.y - 1.0);
  return mix(mix(d.x, d.y, u.x), mix(d.z, d.w, u.x), u.y);
}

// 사인 물결 하나의 기울기. 멀어서 한 픽셀보다 촘촘해진 물결은 지워 자글거림을 막는다.
vec2 wave(vec2 p, vec2 dir, float k, float amp, float speed, float px) {
  float keep = 1.0 - smoothstep(0.7, 2.6, k * px);
  return dir * cos(dot(p, dir) * k + uTime * speed) * amp * keep;
}

// 물결이 곧은 줄로 보이지 않게 자리를 휜다. 격자 노이즈는 칸 경계에서 달빛이 꺾여 보여, 끝없이 매끄러운 사인만 쓴다.
vec2 bend(vec2 p) {
  return vec2(sin(p.y * 0.55 + uTime * 0.07) + 0.6 * sin(p.x * 0.47 - p.y * 0.83 + 1.7 - uTime * 0.05),
              sin(p.x * 0.52 - uTime * 0.06 + 4.1) + 0.6 * sin(p.x * 0.79 + p.y * 0.36 + uTime * 0.04)) * 0.8;
}

vec2 slope(vec2 p, float px) {
  vec2 q = p + bend(p);
  float r = uRough;
  vec2 s = wave(q, vec2(0.32, 0.947), 0.62, 0.085, 0.50, px);
  s += wave(q, vec2(-0.62, 0.785), 1.05, 0.080, 0.65, px);
  s += wave(q, vec2(0.89, 0.456), 1.55, 0.075, 0.80, px);
  s += wave(q, vec2(-0.17, 0.985), 2.30, 0.080 * r, 1.00, px);
  s += wave(q, vec2(0.70, -0.714), 3.30, 0.066 * r, 1.20, px);
  s += wave(q, vec2(-0.93, 0.367), 4.90, 0.030 * r, 1.50, px);
  s += wave(q, vec2(0.45, 0.893), 7.30, 0.010 * r * r, 1.90, px);

  for (int i = 0; i < ${MAX_BOATS}; i++) {           // 항적: 배 뒤로 벌어지는 V자 물결
    if (uBoats[i].w <= 0.0) continue;
    vec2 d = p - uBoats[i].xy;
    float c = cos(uBoats[i].z), n = sin(uBoats[i].z);
    float back = max(0.0, d.y * c - d.x * n), side = d.x * c + d.y * n;
    float arm = abs(side) - back * 0.42;
    float on = smoothstep(0.0, 0.5, back) * exp(-back * 0.16) * exp(-arm * arm * 5.0) * uBoats[i].w;
    on *= 1.0 - smoothstep(0.8, 3.0, 5.0 * px);
    s += vec2(side / sqrt(side * side + 0.01) * 0.75, 0.65) * cos(back * 5.0 - uTime * 3.0) * on * 0.17;
  }
  for (int i = 0; i < ${MAX_RINGS}; i++) {           // 둥근 물결
    if (uRings[i].w <= 0.0) continue;
    vec2 d = p - uRings[i].xy; float l = length(d) + 1e-3, a = uRings[i].z;
    float w = l - a * 1.15;
    s += d / l * cos(w * 7.0) * exp(-w * w * 9.0) * exp(-a * 0.9) * uRings[i].w * 0.22;
  }
  return s;
}

// 윤슬을 만드는 잔물결의 기울기. 방향을 황금각으로 돌리고 간격을 조금씩 좁혀, 여덟 물결이 되풀이되는 무늬로 보이지 않는다.
vec2 chop(vec2 p, float px) {
  vec2 q = p + bend(p) * 0.5, s = vec2(0.0);
  float k = 5.6;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 2.39996 + 0.6;
    s += wave(q, vec2(cos(a), sin(a)), k, 0.066, sqrt(k) * 0.62, px);
    k *= 1.33;
  }
  return s;
}

// 배 둘레의 고요. 눈에서 볼 때 돛과 물그림자가 겹치는 자리의 윤슬을 줄여, 흰 배가 달빛에 묻히지 않게 한다.
float hush(vec3 v, vec2 lean) {
  float keep = 1.0;
  for (int i = 0; i < ${MAX_BOATS}; i++) {
    if (uBoats[i].w <= 0.0) continue;
    float away = cameraPosition.z - uBoats[i].y, size = 0.36 * (1.0 + 0.9 * clamp(-uBoats[i].y / 62.0, 0.0, 1.0));
    vec2 at = vec2(cameraPosition.x + v.x / -v.z * away - uBoats[i].x, uHeight + v.y / -v.z * away) / size;
    at = (at - vec2(0.0, 0.35)) / vec2(1.35, 1.05) + lean;      // 물결에 따라 가장자리가 흔들린다
    keep *= 1.0 - exp(-dot(at, at)) * uBoats[i].w * 0.8;
  }
  return keep;
}

// 수평선 위의 빛. x는 좌우 각도, e는 높이.
vec3 glow(float x, float e) {
  float w = mix(0.085, 0.24 * uSpan, uGate);
  float core = exp(-pow(x / w, 2.0)) * uMoon * (1.0 + uGate * 0.9);
  return vec3(0.86, 0.91, 1.0) * core * exp(-e * mix(1.5, 1.0, uGate));
}

void main() {
  vec3 v = normalize(vRay);
  vec3 col;
  float x = v.x / max(0.05, -v.z);
  if (v.y >= 0.0) {
    float e = v.y;
    col = vec3(0.022, 0.024, 0.028) * (0.35 + 0.65 * exp(-e * 4.0));
    col += vec3(0.075, 0.083, 0.10) * exp(-e * 30.0);
    float w = mix(0.055, 0.23 * uSpan, uGate);
    col += vec3(0.80, 0.86, 1.0) * exp(-pow(x / w, 2.0)) * uMoon
         * (exp(-e * 170.0) * 0.55 + uGate * 0.42 * exp(-e * 5.5));
    col += vec3(0.55, 0.07, 0.045) * uStrike * exp(-e * 48.0) * exp(-x * x * 1.5);
  } else {
    float dist = uHeight / -v.y;
    vec2 p = cameraPosition.xz + v.xz * dist;
    float px = max(fwidth(p.x), fwidth(p.y) * 0.45);
    vec2 s = slope(p, px) * (1.0 - smoothstep(18.0, 140.0, dist) * 0.55);
    float near = 1.0 - smoothstep(6.0, 34.0, dist);
    vec2 m = s * vec2(1.0 - near * 0.40, 1.0 - near * 0.58); // 발밑에서는 달빛 길이 끊기지 않을 만큼만 기울인다
    vec3 r = reflect(v, normalize(vec3(-m.x, 1.0, -m.y)));
    float rx = r.x / max(0.05, -r.z), re = max(0.0, r.y);
    float fres = 0.10 + 0.90 * pow(1.0 - clamp(-v.y, 0.0, 1.0), 4.0);

    col = mix(vec3(0.021, 0.022, 0.027), vec3(0.075, 0.083, 0.10), fres * exp(-re * 2.0));
    col += vec3(0.05, 0.056, 0.07) * exp(v.y * 26.0);
    vec3 g = glow(rx, re);
    float calm = hush(v, s * 0.8), lum = max(g.r, max(g.g, g.b)) * calm;
    col += g * smoothstep(0.12, 0.62, lum) * (0.52 + 0.48 * fres) * (1.0 - near) * calm;

    vec2 t = m + chop(p, px) * (0.75 + 0.25 * uRough);                      // 윤슬: 달을 향해 기운 물비늘만 또렷하게 빛난다
    vec3 f = reflect(v, normalize(vec3(-t.x, 1.0, -t.y)));
    float spread = f.x / max(0.05, -f.z) / mix(0.12, 0.26 * uSpan, uGate);
    float scale = exp(-spread * spread) * exp(-max(0.0, f.y) * 1.8) * calm;
    col += vec3(0.86, 0.91, 1.0) * smoothstep(0.3, 0.72, scale) * uMoon * 0.9 * near * smoothstep(1.5, 5.8, dist);
    col += vec3(0.80, 0.86, 1.0) * exp(-pow(x / mix(0.06, 0.24 * uSpan, uGate), 2.0)) * exp(v.y * 75.0) * uMoon * 0.9 * calm;
    col = mix(col, col * vec3(1.0, 0.94, 0.86), uWarm);
    col += vec3(0.5, 0.06, 0.04) * uStrike * exp(v.y * 55.0) * exp(-x * x * 1.5) * 0.55;

    float clean = 1.0;
    for (int i = 0; i < ${MAX_STAINS}; i++) {        // 붉은 물: 물에 푼 잉크처럼 번졌다가 가라앉는다
      float a = uStains[i].z; if (uStains[i].w <= 0.0) continue;
      vec2 d = (p + s * 2.2 - uStains[i].xy) / (uStains[i].w * (0.35 + 1.5 * (1.0 - exp(-a * 0.7))));
      d.y *= 0.8;
      vec2 n = d * 1.1 + uStains[i].xy;                                       // 얼룩마다 다른 무늬가, 얼룩과 함께 커진다
      vec2 curl = vec2(noise(n + a * 0.05), noise(n + 31.7 - a * 0.04)) * 1.25;
      float edge = length(d + curl) + (noise(n * 2.4 + curl * 2.2) + 0.5 * noise(n * 5.1 + curl * 3.0 + 7.7)) * 0.8;
      clean *= 1.0 - (1.0 - smoothstep(0.25, 1.35, edge)) * smoothstep(0.0, 0.5, a) * (1.0 - smoothstep(2.6, 7.0, a)) * 0.9;
    }
    col = mix(vec3(0.085, 0.009, 0.011) + min(col, 0.45) * vec3(0.42, 0.10, 0.10), col, clean); // 겹쳐도 경계 없이 한 물로 이어진다
  }
  float line = (1.0 - smoothstep(uLine - 0.25, uLine, abs(x))) * exp(-abs(v.y) * 900.0); // 수평선의 흰 선
  col += vec3(0.42, 0.46, 0.55) * line * 0.55;
  col += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0; // 어두운 띠가 생기지 않게
  gl_FragColor = vec4(pow(max(col * uFade, 0.0), vec3(0.88)), 1.0);
}`;

const vec4s = n => Array.from({ length: n }, () => new THREE.Vector4());

export function createSea(camera) {
  const uniforms = {
    uTime: { value: 0 }, uRough: { value: 1 }, uMoon: { value: 1 }, uGate: { value: 0 }, uLine: { value: 2 },
    uStrike: { value: 0 }, uFade: { value: 1 }, uWarm: { value: 0 }, uSpan: { value: 1 }, uHeight: { value: camera.position.y },
    uInvProj: { value: camera.projectionMatrixInverse }, uInvView: { value: camera.matrixWorld },
    uBoats: { value: vec4s(MAX_BOATS) }, uRings: { value: vec4s(MAX_RINGS) }, uStains: { value: vec4s(MAX_STAINS) },
  };
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false }));
  mesh.frustumCulled = false; mesh.renderOrder = -10;

  // 오래된 것부터 덮어쓰는 자리들
  const slot = (list, max) => { let i = 0; return v => { list[i = (i + 1) % max].set(...v); }; };
  const addRing = slot(uniforms.uRings.value, MAX_RINGS), addStain = slot(uniforms.uStains.value, MAX_STAINS);
  return {
    mesh, uniforms,
    ring: (x, z, power = 1) => addRing([x, z, 0, power]),
    stain: (x, z, size) => addStain([x, z, 0, size]),
    clear() { for (const v of [...uniforms.uRings.value, ...uniforms.uStains.value, ...uniforms.uBoats.value]) v.set(0, 0, 0, 0); },
    update(dt) {
      uniforms.uTime.value += dt;
      for (const v of uniforms.uRings.value) { v.z += dt; if (v.z > 5) v.w = 0; }
      for (const v of uniforms.uStains.value) { v.z += dt; if (v.z > 7) v.w = 0; }
    },
  };
}
