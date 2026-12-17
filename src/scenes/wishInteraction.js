import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { TREE_METRICS } from './tree.js';
import { clamp, easeInOutCubic, easeOutCubic, lerp, smoothstep } from '../timeline.js';

/**
 * 独一无二灵魂交互层（Wish & Stardust Interaction）：
 * 1. 指尖仙女棒星尘流光：鼠标或手指轻拂屏幕时，在 3D 空间洒下轻盈漂浮的玫瑰香槟星尘微粒
 * 2. 点击放飞“留给自己的许愿星”：呼应祝福语“替他们许愿的时候，记得给自己也留一个”，
 *    轻触夜空任意位置，一颗拖着丝绸流光尾迹的玫瑰水晶许愿星将沿优美 3D 弧线飞向树顶心冠；
 *    抵达瞬间点亮心冠星芒、唤醒全树与螺旋光带流光共振、在黑曜石冰湖荡开双层冰晶涟漪，并划落天际许愿流星！
 */
export function createWishInteraction(camera, domElement, glowTex, flareTex, sparkleTex, onWishMade) {
  const group = new THREE.Group();

  const HEART_TARGET = new THREE.Vector3(0, TREE_METRICS.topY + 0.30, 0);

  // ===== 屏幕坐标投影到 z = 1.15 的 3D 交互平面 =====
  const ndc = new THREE.Vector2();
  const rayDir = new THREE.Vector3();
  const planeZ = 1.15;

  function screenToWorld(clientX, clientY, outVec) {
    const w = Math.max(window.innerWidth, 1);
    const h = Math.max(window.innerHeight, 1);
    ndc.x = (clientX / w) * 2 - 1;
    ndc.y = -(clientY / h) * 2 + 1;

    rayDir.set(ndc.x, ndc.y, 0.5).unproject(camera).sub(camera.position).normalize();
    const denom = Math.abs(rayDir.z) < 1e-4 ? -1e-4 : rayDir.z;
    const dist = clamp((planeZ - camera.position.z) / denom, 2.0, 22.0);
    return outVec.copy(camera.position).addScaledVector(rayDir, dist);
  }

  // ===== 1. 指尖 3D 仙女棒星尘池（220 颗零分配环形缓冲） =====
  const TRAIL_MAX = 220;
  const trailPos = new Float32Array(TRAIL_MAX * 3);
  const trailVel = new Float32Array(TRAIL_MAX * 3);
  const trailAge = new Float32Array(TRAIL_MAX);
  const trailLife = new Float32Array(TRAIL_MAX);
  const trailSize = new Float32Array(TRAIL_MAX);
  const trailAlpha = new Float32Array(TRAIL_MAX);
  const trailWarm = new Float32Array(TRAIL_MAX);
  for (let i = 0; i < TRAIL_MAX; i++) {
    trailAge[i] = 999;
    trailLife[i] = 1;
  }
  let trailCursor = 0;

  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setAttribute('aSize', new THREE.BufferAttribute(trailSize, 1));
  trailGeo.setAttribute('aAlpha', new THREE.BufferAttribute(trailAlpha, 1));
  trailGeo.setAttribute('aWarm', new THREE.BufferAttribute(trailWarm, 1));

  const trailMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uMap: { value: sparkleTex },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aAlpha;
      attribute float aWarm;
      uniform float uPixelRatio;
      varying float vAlpha;
      varying float vWarm;
      void main() {
        vAlpha = aAlpha;
        vWarm = aWarm;
        if (aAlpha <= 0.002) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          return;
        }
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize * 230.0 * uPixelRatio / max(-mv.z, 1.0), 1.5, 24.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying float vAlpha;
      varying float vWarm;
      void main() {
        if (vAlpha <= 0.002) discard;
        vec4 tex = texture2D(uMap, gl_PointCoord);
        vec2 c = (gl_PointCoord - 0.5) * 2.0;
        float soft = exp(-dot(c, c) * 4.5);
        float shape = mix(soft, tex.a, step(0.55, vWarm));
        vec3 col = mix(vec3(1.0, 0.70, 0.89), vec3(1.0, 0.95, 0.86), vWarm);
        gl_FragColor = vec4(col * 1.28, shape * vAlpha);
      }
    `,
  });
  const trailPoints = new THREE.Points(trailGeo, trailMat);
  group.add(trailPoints);

  function spawnSpark(wx, wy, wz, speedScale = 1.0, sizeBoost = 1.0) {
    const i = trailCursor;
    trailCursor = (trailCursor + 1) % TRAIL_MAX;
    trailPos[i * 3] = wx + (Math.random() - 0.5) * 0.10;
    trailPos[i * 3 + 1] = wy + (Math.random() - 0.5) * 0.10;
    trailPos[i * 3 + 2] = wz + (Math.random() - 0.5) * 0.10;

    const ang = Math.random() * Math.PI * 2;
    const spd = (0.12 + Math.random() * 0.38) * speedScale;
    trailVel[i * 3] = Math.cos(ang) * spd;
    trailVel[i * 3 + 1] = (0.14 + Math.random() * 0.34) * speedScale;
    trailVel[i * 3 + 2] = (Math.random() - 0.5) * 0.25 * speedScale;

    trailAge[i] = 0;
    trailLife[i] = 0.65 + Math.random() * 0.55;
    trailSize[i] = (0.06 + Math.random() * 0.14) * sizeBoost;
    trailWarm[i] = Math.random();
    trailAlpha[i] = 1.0;
  }

  // ===== 2. 飞向心冠的“许愿星”对象池（最多同时 3 颗丝绸尾迹飞星） =====
  const TAIL_SEGS = 28;
  function createFlyingWishSlot() {
    const pos = new Float32Array((TAIL_SEGS + 1) * 2 * 3);
    const uv = new Float32Array((TAIL_SEGS + 1) * 2 * 2);
    const idx = [];
    for (let i = 0; i <= TAIL_SEGS; i++) {
      const u = i / TAIL_SEGS;
      uv[i * 4] = u;
      uv[i * 4 + 1] = 0;
      uv[i * 4 + 2] = u;
      uv[i * 4 + 3] = 1;
      if (i < TAIL_SEGS) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uOpacity: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float d = (vUv.y - 0.5) * 2.0;
          float core = exp(-d * d * 24.0);
          float halo = exp(-d * d * 4.2);
          float tailFade = pow(vUv.x, 1.85);
          vec3 col = mix(vec3(1.0, 0.58, 0.85), vec3(1.0, 0.97, 0.92), core * vUv.x);
          gl_FragColor = vec4(col * 1.45, (core * 0.95 + halo * 0.36) * tailFade * uOpacity);
        }
      `,
    });
    const tailMesh = new THREE.Mesh(geo, mat);
    tailMesh.visible = false;

    const headMat = new THREE.SpriteMaterial({
      map: flareTex,
      color: 0xfff4fa,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const headSprite = new THREE.Sprite(headMat);
    headSprite.scale.set(1.15, 1.15, 1);
    headSprite.visible = false;

    const coreMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffcce8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreSprite = new THREE.Sprite(coreMat);
    coreSprite.scale.set(0.65, 0.65, 1);
    coreSprite.visible = false;

    group.add(tailMesh, headSprite, coreSprite);
    return {
      active: false,
      age: 0,
      duration: 0.94,
      p0: new THREE.Vector3(),
      p1: new THREE.Vector3(),
      p2: new THREE.Vector3(),
      p3: new THREE.Vector3(),
      tailMesh,
      geo,
      mat,
      headSprite,
      headMat,
      coreSprite,
      coreMat,
    };
  }

  const wishSlots = [createFlyingWishSlot(), createFlyingWishSlot(), createFlyingWishSlot()];
  let nextSlot = 0;

  // 全局共振信号状态
  let wishBurst = 0;
  let extraMeteorAge = -1;
  const EXTRA_METEOR_DUR = 1.08;
  let currentTimelineT = 0;
  let wishCount = 0;

  function evalCubicBezier(p0, p1, p2, p3, u, out) {
    const iu = 1 - u;
    const b0 = iu * iu * iu;
    const b1 = 3 * iu * iu * u;
    const b2 = 3 * iu * u * u;
    const b3 = u * u * u;
    out.set(
      p0.x * b0 + p1.x * b1 + p2.x * b2 + p3.x * b3,
      p0.y * b0 + p1.y * b1 + p2.y * b2 + p3.y * b3,
      p0.z * b0 + p1.z * b1 + p2.z * b2 + p3.z * b3
    );
    return out;
  }

  function launchWishFromWorld(origin) {
    const slot = wishSlots[nextSlot];
    nextSlot = (nextSlot + 1) % wishSlots.length;

    slot.active = true;
    slot.age = 0;
    slot.duration = 0.92;
    slot.p0.copy(origin);
    slot.p3.copy(HEART_TARGET);

    // 优雅的外扩环绕弧线：即便点击在屏幕正中，也会画出一条灵动的 S 型揽月弧线飞入心冠
    const sideSign = origin.x >= 0 ? 1 : -1;
    const lateralOut = (1.35 + Math.abs(origin.x) * 0.35) * sideSign;
    slot.p1.set(
      origin.x + lateralOut * 0.75,
      lerp(origin.y, HEART_TARGET.y, 0.32) + 0.55,
      origin.z + 1.1
    );
    slot.p2.set(
      lateralOut * 0.45,
      HEART_TARGET.y + 0.48,
      0.85
    );

    // 起飞瞬间在指尖绽放一小簇璀璨星花
    for (let k = 0; k < 14; k++) {
      spawnSpark(origin.x, origin.y, origin.z, 1.45, 1.35);
    }

    wishCount += 1;
    if (typeof onWishMade === 'function') {
      onWishMade(wishCount);
    }
  }

  // ===== 鼠标 / 触控事件绑定 =====
  const lastWorld = new THREE.Vector3();
  let hasLastWorld = false;
  const tmpWorld = new THREE.Vector3();
  let pointerDownPos = null;

  window.addEventListener('pointermove', (e) => {
    if (CONFIG.fixedTime !== null) return;
    // 若模态框打开则不洒星尘
    if (e.target && e.target.closest && e.target.closest('.wish-modal, .action-bar')) return;

    screenToWorld(e.clientX, e.clientY, tmpWorld);
    if (!hasLastWorld) {
      lastWorld.copy(tmpWorld);
      hasLastWorld = true;
      return;
    }
    const dist = tmpWorld.distanceTo(lastWorld);
    if (dist > 0.045) {
      const steps = Math.min(4, Math.ceil(dist / 0.12));
      for (let s = 1; s <= steps; s++) {
        const f = s / steps;
        spawnSpark(
          lerp(lastWorld.x, tmpWorld.x, f),
          lerp(lastWorld.y, tmpWorld.y, f),
          lerp(lastWorld.z, tmpWorld.z, f),
          0.75,
          0.92
        );
      }
      lastWorld.copy(tmpWorld);
    }
  });

  domElement.addEventListener('pointerdown', (e) => {
    if (CONFIG.fixedTime !== null) return;
    pointerDownPos = { x: e.clientX, y: e.clientY };
  });

  domElement.addEventListener('pointerup', (e) => {
    if (CONFIG.fixedTime !== null || !pointerDownPos) return;
    const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    pointerDownPos = null;
    if (moved > 18) return;

    screenToWorld(e.clientX, e.clientY, tmpWorld);
    // 心冠凝聚成型后（t >= 16.0s），点击即放飞许愿星直达树顶心冠；此前的点击绽放灵动指尖星花
    if (currentTimelineT >= 16.0) {
      launchWishFromWorld(tmpWorld);
    } else {
      for (let k = 0; k < 16; k++) {
        spawnSpark(tmpWorld.x, tmpWorld.y, tmpWorld.z, 1.35, 1.25);
      }
    }
  });

  const ptA = new THREE.Vector3();
  const ptB = new THREE.Vector3();
  const sideVec = new THREE.Vector3();
  const camDir = new THREE.Vector3();

  function step(dt, t) {
    currentTimelineT = t;
    const safeDt = clamp(dt, 0.0, 0.08);

    // 1. 更新指尖与爆炸星尘粒子
    let anyTrailAlive = false;
    for (let i = 0; i < TRAIL_MAX; i++) {
      if (trailAge[i] < trailLife[i]) {
        trailAge[i] += safeDt;
        const p = trailAge[i] / trailLife[i];
        if (p >= 1.0) {
          trailAlpha[i] = 0;
        } else {
          anyTrailAlive = true;
          trailPos[i * 3] += trailVel[i * 3] * safeDt;
          trailPos[i * 3 + 1] += trailVel[i * 3 + 1] * safeDt;
          trailPos[i * 3 + 2] += trailVel[i * 3 + 2] * safeDt;
          trailVel[i * 3] *= 0.96;
          trailVel[i * 3 + 1] *= 0.97;
          trailAlpha[i] = (1.0 - easeOutCubic(p)) * 0.92;
        }
      } else {
        trailAlpha[i] = 0;
      }
    }
    trailPoints.visible = anyTrailAlive;
    if (anyTrailAlive) {
      trailGeo.attributes.position.needsUpdate = true;
      trailGeo.attributes.aAlpha.needsUpdate = true;
      trailGeo.attributes.aSize.needsUpdate = true;
      trailGeo.attributes.aWarm.needsUpdate = true;
    }

    // 2. 更新飞行中的许愿星
    for (let s = 0; s < wishSlots.length; s++) {
      const slot = wishSlots[s];
      if (!slot.active) continue;

      slot.age += safeDt;
      const rawP = slot.age / slot.duration;
      if (rawP >= 1.0) {
        slot.active = false;
        slot.tailMesh.visible = false;
        slot.headSprite.visible = false;
        slot.coreSprite.visible = false;

        // 抵达树顶心冠瞬间：绽放 28 颗心冠璀璨星芒 + 触发全场景共振光波 + 划落天际流星！
        for (let k = 0; k < 28; k++) {
          spawnSpark(HEART_TARGET.x, HEART_TARGET.y, HEART_TARGET.z, 2.2, 1.45);
        }
        wishBurst = 1.0;
        extraMeteorAge = 0.001;
        continue;
      }

      const prog = easeInOutCubic(clamp(rawP, 0, 1));
      const span = 0.30;
      const arr = slot.geo.attributes.position.array;

      for (let i = 0; i <= TAIL_SEGS; i++) {
        const f = i / TAIL_SEGS;
        const u = clamp(prog - (1.0 - f) * span, 0, prog);
        const uNext = clamp(u + 0.015, 0, 1);
        evalCubicBezier(slot.p0, slot.p1, slot.p2, slot.p3, u, ptA);
        evalCubicBezier(slot.p0, slot.p1, slot.p2, slot.p3, uNext, ptB);

        ptB.sub(ptA);
        if (ptB.lengthSq() < 1e-8) ptB.set(0, 1, 0);
        ptB.normalize();
        camDir.copy(camera.position).sub(ptA).normalize();
        sideVec.crossVectors(ptB, camDir).normalize();

        const halfW = (0.016 + 0.052 * f) * (1.0 - smoothstep(0.85, 1.0, rawP) * 0.4);
        arr[i * 6] = ptA.x - sideVec.x * halfW;
        arr[i * 6 + 1] = ptA.y - sideVec.y * halfW;
        arr[i * 6 + 2] = ptA.z - sideVec.z * halfW;
        arr[i * 6 + 3] = ptA.x + sideVec.x * halfW;
        arr[i * 6 + 4] = ptA.y + sideVec.y * halfW;
        arr[i * 6 + 5] = ptA.z + sideVec.z * halfW;
      }
      slot.geo.attributes.position.needsUpdate = true;

      evalCubicBezier(slot.p0, slot.p1, slot.p2, slot.p3, prog, ptA);
      if (Math.random() < 0.65) {
        spawnSpark(ptA.x, ptA.y, ptA.z, 0.55, 0.85);
      }

      const visOp = smoothstep(0.0, 0.08, rawP) * (1.0 - smoothstep(0.88, 1.0, rawP) * 0.35);
      slot.tailMesh.visible = true;
      slot.mat.uniforms.uOpacity.value = visOp * 0.95;

      slot.headSprite.visible = true;
      slot.headSprite.position.copy(ptA);
      slot.headMat.opacity = visOp * 0.95;

      slot.coreSprite.visible = true;
      slot.coreSprite.position.copy(ptA);
      slot.coreMat.opacity = visOp * 0.92;
    }

    // 3. 衰减心冠共振脉冲与附加许愿流星进度
    if (wishBurst > 0.001) {
      wishBurst = Math.max(0, wishBurst - safeDt * 0.74);
    } else {
      wishBurst = 0;
    }

    let extraMeteorProg = 0;
    if (extraMeteorAge >= 0) {
      extraMeteorAge += safeDt;
      if (extraMeteorAge >= EXTRA_METEOR_DUR) {
        extraMeteorAge = -1;
        extraMeteorProg = 0;
      } else {
        extraMeteorProg = extraMeteorAge / EXTRA_METEOR_DUR;
      }
    }

    return {
      wishBurst: easeOutCubic(wishBurst),
      extraMeteorProg,
    };
  }

  return {
    group,
    step,
    launchWishFromWorld,
  };
}
