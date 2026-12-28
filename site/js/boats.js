// 종이배와 유등. 접은 종이처럼 보이도록 세모 면을 직접 이어 만들었다.
import * as THREE from 'three';
import { launch, lerp, smooth, clamp } from './engine.js';
import { MAX_BOATS } from './sea.js';

export function paperBoat() {
  const bow = [-1, .46, 0], stern = [1, .46, 0], a = [-.6, 0, 0], b = [.6, 0, 0], top = [0, 1.2, 0], l = [-.42, .2, 0], r = [.42, .2, 0];
  const faces = [];
  for (const s of [1, -1]) {
    const rim = [0, .27, .34 * s], mid = [0, .2, .2 * s];
    faces.push([bow, a, rim], [a, b, rim], [b, stern, rim], [l, mid, top], [mid, r, top]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(faces.flat(2), 3));
  g.computeVertexNormals(); // 꼭짓점을 나누지 않아 면마다 명암이 딱 떨어진다
  return g;
}

const WHITE = new THREE.Color(0xeef1f6), OILED = new THREE.Color(0x5f3a1c);

export function createBoats(scene, sea, onEvent) {
  const geometry = paperBoat(), pool = [];
  const above = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)]; // 물 위만 보이게 잘라, 가라앉으면 잠긴다
  for (let i = 0; i < MAX_BOATS; i++) {
    const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, transparent: true, clippingPlanes: above });
    const mesh = new THREE.Mesh(geometry, material);
    const mirror = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0x9aa6b8, side: THREE.DoubleSide, transparent: true, depthWrite: false }));
    mirror.renderOrder = -1;
    mesh.visible = mirror.visible = false;
    scene.add(mesh, mirror);
    pool.push({ mesh, mirror, live: false });
  }
  const FAR = 62;

  return {
    launch(day, swipe, startX) {
      const boat = pool.find(b => !b.live);
      if (!boat) return null;
      Object.assign(boat, launch(day, swipe.angle, swipe.power), { live: true, age: 0, x0: startX, state: 'sail', sink: 0 });
      boat.mesh.material.color.copy(WHITE).lerp(OILED, Math.sqrt(boat.oil) * 0.96);
      sea.ring(startX, -3.3, 1.2);
      return boat;
    },
    count: () => pool.filter(b => b.live).length,
    clear() { for (const b of pool) { b.live = false; b.mesh.visible = b.mirror.visible = false; } },
    update(dt, time, gate) {
      pool.forEach((b, i) => {
        const wake = sea.uniforms.uBoats.value[i];
        if (!b.live) { wake.w = 0; return; }
        b.age += dt;
        const p = 1 - Math.exp(-b.age * 0.30 * b.speed);          // 처음엔 빠르고 점점 느리게
        const goal = b.open ? FAR : 5 + FAR * b.reach * 0.35;
        const z = 3.3 + (goal - 3.3) * p * (b.open ? 1.08 : 1);
        let x = b.x0 + Math.tan(b.angle) * (z - 3.3) * 0.62;
        if (gate > 0.2) x = lerp(x, 0, smooth(0, 1, p) * 0.75);    // 빛의 문이 열리면 문을 향한다

        if (b.state === 'sail' && (b.open ? z > FAR * 0.9 : p > 0.66)) {
          b.state = b.open ? 'join' : 'sink'; b.since = 0;
          onEvent(b.state, b, x);
          if (!b.open) sea.ring(x, -z, 1);
        }
        let alpha = smooth(0, 0.35, b.age);
        if (b.state !== 'sail') {
          b.since += dt;
          if (b.open) alpha *= 1 - smooth(0, 1.6, b.since);
          else b.sink = smooth(0, 3.4, b.since);
          if (b.since > (b.open ? 1.6 : 3.4)) { b.live = false; b.mesh.visible = b.mirror.visible = false; wake.w = 0; return; }
        }
        const bob = Math.sin(time * 1.7 + i) * 0.03, size = 0.36;
        b.mesh.position.set(x, bob - 0.03 - b.sink * 0.62, -z);
        b.mesh.rotation.set(Math.sin(time * 1.3 + i) * 0.07 + b.sink * 0.5, -b.angle * 0.8 + 0.12, Math.sin(time * 1.1 + i * 2) * 0.05 - b.sink * 0.75);
        b.mesh.scale.setScalar(size * lerp(1, 1.9, clamp(z / FAR)));   // 멀리서도 알아볼 만큼만 키운다
        b.mesh.material.opacity = alpha;
        b.mesh.material.emissive.copy(b.mesh.material.color).multiplyScalar(0.16);
        b.mirror.position.set(x, -0.03 - bob, -z);
        b.mirror.rotation.set(b.mesh.rotation.x, b.mesh.rotation.y, -b.mesh.rotation.z);
        b.mirror.scale.copy(b.mesh.scale); b.mirror.scale.y *= -0.8;
        b.mirror.material.opacity = 0.16 * alpha * (1 - b.sink);
        b.mesh.visible = b.mirror.visible = true;
        wake.set(x, -z, Math.atan(Math.tan(b.angle) * 0.62), alpha * (1 - b.sink) * smooth(0, 0.6, b.age));
        b.screenX = x / Math.max(3, z * 0.75);
      });
    },
  };
}

// 유등: 피해가 보고된 날마다 하나씩, 51개. 배 모양은 한 번에 그리고(InstancedMesh) 불빛은 점으로 얹는다.
export function createLanterns(scene, count, sprite) {
  const paper = paperBoat(), at = paper.attributes.position, shade = [];
  for (let i = 0; i < at.count; i++) {   // 안쪽 불빛이 종이에 비친 듯, 가운데는 밝고 끝은 어둡게
    const near = Math.exp(-(at.getX(i) ** 2 * 2.6 + (at.getY(i) - 0.3) ** 2 * 3.2)), face = Math.floor(i / 3) % 5;
    shade.push(...[1, 0.55, 0.22].map(c => c * (0.10 + 0.75 * near) * (0.8 + face * 0.07)));
  }
  paper.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
  const mesh = new THREE.InstancedMesh(paper, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), count);
  const light = new Float32Array(count * 6), bright = new Float32Array(count * 2); // 앞 절반은 불빛, 뒤 절반은 물에 비친 빛
  const golden = Math.PI * (3 - Math.sqrt(5));
  const spots = Array.from({ length: count }, (_, i) => {   // 해바라기 씨 배열로 겹치지 않게
    const r = Math.sqrt((i + 0.6) / count), a = i * golden;
    return { x: Math.cos(a) * r * 6.4, z: -(13 + Math.sin(a) * r * 8.2), born: ((i * 37) % count) / count, size: 0.17 + ((i * 7) % 5) * 0.012, seed: i * 1.7 };
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(light, 3)); g.setAttribute('bright', new THREE.BufferAttribute(bright, 1));
  const points = new THREE.Points(g, sprite(0xffa347, 1.15));
  mesh.frustumCulled = points.frustumCulled = false;
  scene.add(mesh, points);
  const o = new THREE.Object3D(), c = new THREE.Color();
  return {
    update(progress, time, fade, spread = 1) {   // progress 0~1: 51개가 차례로 켜진다
      mesh.visible = points.visible = progress > 0 && fade > 0;
      if (!mesh.visible) return;
      spots.forEach((s, i) => {
        const on = smooth(s.born * 0.8, s.born * 0.8 + 0.2, progress) * fade, flick = 0.9 + 0.1 * Math.sin(time * 5 + s.seed * 9);
        const x = s.x * spread + Math.sin(time * 0.16 + s.seed) * 0.25, y = Math.sin(time * 1.2 + s.seed) * 0.02;
        o.position.set(x, y, s.z); o.rotation.set(0, Math.sin(time * 0.2 + s.seed) * 0.35, Math.sin(time * 0.9 + s.seed) * 0.05);
        o.scale.setScalar(s.size * (on > 0.01 ? 1 : 0)); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
        mesh.setColorAt(i, c.setScalar(on * flick));
        light.set([x, y + s.size * 0.32, s.z], i * 3); bright[i] = on * flick * 0.85;
        light.set([x, -s.size * 0.75, s.z], (count + i) * 3); bright[count + i] = on * flick * 0.3;
      });
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
      g.attributes.position.needsUpdate = g.attributes.bright.needsUpdate = true;
    },
  };
}
