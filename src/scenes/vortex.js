import * as THREE from 'three';
import { createCrystalMaterial } from '../utils/crystalMaterial.js';
import {
  clamp,
  createRNG,
  easeInOutCubic,
  easeOutCubic,
  easeOutQuart,
  lerp,
  rangeProgress,
  smoothstep,
} from '../timeline.js';

/**
 * 第二幕（1.25s ~ 7.6s）：
 * V2 升级：
 * - 丝绸状高频流体星云隧道（消除低频块状噪点，呈现柔和径向星云丝缕）
 * - 迎面扑来的景深光斑星群（还原原视频 f_03.png 璀璨粒子洪流）
 * - 柔边高斯渐变波浪冲击波光环（还原 t_2.1.png 丝滑半透明流体光波）
 * - Fresnel 半透明冰晶礼盒 + 盒内暖粉发光核心
 */
export function createVortexAndGiftScene(glowTex, flareTex) {
  const group = new THREE.Group();
  const rand = createRNG(3003);

  // ===== 1. 丝绸流体星云漩涡隧道 =====
  const tunnelGeo = new THREE.CylinderGeometry(9.2, 1.0, 34, 96, 24, true);
  tunnelGeo.rotateX(Math.PI / 2);
  const tunnelMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;

      // 连续三角谐波丝绸流场（100% 无缝、零像素方块伪影）
      float silkField(float ang, float depth, float t) {
        float s1 = sin(ang * 2.0 + depth * 7.5 - t * 2.2);
        float s2 = cos(ang * 3.0 - depth * 5.0 - t * 1.5 + s1 * 1.1);
        float s3 = sin(ang * 5.0 + depth * 11.0 - t * 3.1 + s2 * 0.9);
        float s4 = cos(ang * 8.0 + depth * 16.0 - t * 3.8 + s3 * 0.6);
        float rays = pow(0.5 + 0.5 * sin(ang * 14.0 + depth * 9.0 - t * 2.6 + s2 * 1.8), 3.0);
        return clamp(0.42 + 0.24 * s1 + 0.18 * s2 + 0.12 * s3 + 0.08 * s4 + rays * 0.28, 0.0, 1.0);
      }

      void main() {
        float ang = vUv.x * 6.2831853;
        float depth = vUv.y;

        float f1 = silkField(ang, depth, uTime);
        float f2 = silkField(ang + 1.2, depth * 1.35, uTime * 1.15);
        float silk = smoothstep(0.32, 0.92, f1 * 0.65 + f2 * 0.42);

        // 左右两侧各有明亮粉紫星云羽翼（与 f_03.png 构图一致）
        float wing = 0.55 + 0.45 * pow(abs(cos(ang)), 1.6);

        vec3 colDark = vec3(0.015, 0.002, 0.016);
        vec3 colMagenta = vec3(0.26, 0.032, 0.155);
        vec3 colRose = vec3(0.62, 0.18, 0.42);
        vec3 colHighlight = vec3(0.95, 0.62, 0.82);

        vec3 col = mix(colDark, colMagenta, silk);
        col = mix(col, colRose, pow(silk, 2.0) * wing);
        col += colHighlight * pow(silk, 4.5) * 0.38;

        float edge = smoothstep(0.0, 0.25, depth) * smoothstep(1.0, 0.58, depth);
        gl_FragColor = vec4(col, silk * edge * uOpacity * 0.72);
      }
    `,
  });
  const tunnelMesh = new THREE.Mesh(tunnelGeo, tunnelMat);
  tunnelMesh.position.z = -5.5;
  group.add(tunnelMesh);

  // ===== 2. 径向光速穿梭细线 =====
  const lineCount = 130;
  const lineBase = [];
  const linePositions = new Float32Array(lineCount * 6);
  for (let i = 0; i < lineCount; i++) {
    lineBase.push({
      angle: rand() * Math.PI * 2,
      radius: 0.9 + rand() * 5.6,
      zOffset: rand() * 18,
      len: 1.2 + rand() * 2.8,
      speed: 11 + rand() * 14,
    });
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
  const lineMat = new THREE.LineBasicMaterial({
    color: 0xffd4eb,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const speedLines = new THREE.LineSegments(lineGeo, lineMat);
  group.add(speedLines);

  // ===== 3. 隧道中迎面飞掠的璀璨景深星斑群（还原 f_03.png 中心喷涌星群） =====
  const rushCount = 340;
  const rushPos = new Float32Array(rushCount * 3);
  const rushSize = new Float32Array(rushCount);
  const rushSeed = [];
  for (let i = 0; i < rushCount; i++) {
    rushSeed.push({
      angle: rand() * Math.PI * 2,
      rad: 0.15 + Math.pow(rand(), 1.4) * 4.4,
      zOff: rand() * 16,
      speed: 6.5 + rand() * 9.5,
    });
    rushSize[i] = 0.08 + Math.pow(rand(), 2.2) * 0.26;
  }
  const rushGeo = new THREE.BufferGeometry();
  rushGeo.setAttribute('position', new THREE.BufferAttribute(rushPos, 3));
  rushGeo.setAttribute('aSize', new THREE.BufferAttribute(rushSize, 1));
  const rushMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uMap: { value: glowTex },
      uOpacity: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float dist = max(-mv.z, 0.8);
        gl_PointSize = clamp(aSize * 210.0 * uPixelRatio / dist, 1.5, 28.0);
        vAlpha = smoothstep(18.0, 3.0, dist) * smoothstep(0.6, 2.2, dist);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        vec3 col = mix(vec3(1.0, 0.72, 0.88), vec3(1.0), tex.r);
        gl_FragColor = vec4(col, tex.a * vAlpha * uOpacity);
      }
    `,
  });
  const rushPoints = new THREE.Points(rushGeo, rushMat);
  group.add(rushPoints);

  // ===== 4. 中心白色奇点星光 =====
  const centerCoreMat = new THREE.SpriteMaterial({
    map: flareTex,
    color: 0xffeef8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const centerCore = new THREE.Sprite(centerCoreMat);
  centerCore.position.set(0, 0.15, -1.5);
  group.add(centerCore);

  // ===== 5. 柔边高斯渐变有机波浪冲击波环（1.82s ~ 2.68s） =====
  const waveSegs = 140;
  const waveRibbonGeo = new THREE.BufferGeometry();
  const waveRibbonPos = new Float32Array((waveSegs + 1) * 2 * 3);
  const waveRibbonUv = new Float32Array((waveSegs + 1) * 2 * 2);
  const waveRibbonIdx = [];
  for (let i = 0; i <= waveSegs; i++) {
    const u = i / waveSegs;
    waveRibbonUv[i * 4] = u;
    waveRibbonUv[i * 4 + 1] = 0;
    waveRibbonUv[i * 4 + 2] = u;
    waveRibbonUv[i * 4 + 3] = 1;
    if (i < waveSegs) {
      const a = i * 2;
      waveRibbonIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  waveRibbonGeo.setAttribute('position', new THREE.BufferAttribute(waveRibbonPos, 3));
  waveRibbonGeo.setAttribute('uv', new THREE.BufferAttribute(waveRibbonUv, 2));
  waveRibbonGeo.setIndex(waveRibbonIdx);

  const waveTubeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uOpacity: { value: 0 },
    },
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
        // 横截面柔和双层高斯光晕：核心亮白，外缘樱花粉雾化
        float d = (vUv.y - 0.5) * 2.0;
        float core = exp(-d * d * 18.0);
        float halo = exp(-d * d * 3.2);
        vec3 col = mix(vec3(0.95, 0.52, 0.78), vec3(1.0, 0.96, 0.99), core);
        float alpha = (core * 0.85 + halo * 0.42) * uOpacity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const waveTube = new THREE.Mesh(waveRibbonGeo, waveTubeMat);
  group.add(waveTube);

  // ===== 6. 3D Fresnel 冰晶礼盒（左下角） =====
  const giftGroup = new THREE.Group();
  const boxMat = createCrystalMaterial({
    deepColor: 0x6b1444,
    midColor: 0xe672ad,
    rimColor: 0xffd9ee,
    opacity: 0.92,
    fresnelPower: 2.0,
    fresnelStrength: 1.35,
    specularStrength: 1.5,
  });
  const ribMat = createCrystalMaterial({
    deepColor: 0xb86892,
    midColor: 0xfff0f7,
    rimColor: 0xffffff,
    opacity: 0.96,
    fresnelPower: 1.7,
    fresnelStrength: 1.4,
    specularStrength: 1.9,
  });

  const boxBody = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.68), boxMat);
  const ribA = new THREE.Mesh(new THREE.BoxGeometry(0.705, 0.58, 0.105), ribMat);
  const ribB = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.58, 0.705), ribMat);
  giftGroup.add(boxBody, ribA, ribB);

  // 盒内发光星核（开盖时透出温暖白粉光）
  const innerGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffe6f4,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const innerGlow = new THREE.Sprite(innerGlowMat);
  innerGlow.position.set(0, 0.25, 0);
  innerGlow.scale.set(1.2, 1.2, 1);
  giftGroup.add(innerGlow);

  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.28, -0.35);
  const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.14, 0.74), boxMat);
  lidMesh.position.set(0, 0.07, 0.35);
  const lidRibA = new THREE.Mesh(new THREE.BoxGeometry(0.765, 0.15, 0.115), ribMat);
  lidRibA.position.set(0, 0.07, 0.35);
  const lidRibB = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.15, 0.765), ribMat);
  lidRibB.position.set(0, 0.07, 0.35);

  const bowGeo = new THREE.TorusGeometry(0.13, 0.03, 10, 28);
  const bow1 = new THREE.Mesh(bowGeo, ribMat);
  bow1.position.set(-0.1, 0.2, 0.35);
  bow1.rotation.set(0.3, 0.3, 0.5);
  const bow2 = new THREE.Mesh(bowGeo, ribMat);
  bow2.position.set(0.1, 0.2, 0.35);
  bow2.rotation.set(0.3, -0.3, -0.5);

  lidPivot.add(lidMesh, lidRibA, lidRibB, bow1, bow2);
  giftGroup.add(lidPivot);
  group.add(giftGroup);

  // 礼盒释放的星尘螺旋流
  const gDustCount = 340;
  const gDustPos = new Float32Array(gDustCount * 3);
  const gDustSeed = [];
  for (let i = 0; i < gDustCount; i++) {
    gDustSeed.push({
      vx: (rand() - 0.3) * 2.0,
      vy: 1.2 + rand() * 3.5,
      vz: (rand() - 0.5) * 1.8,
      delay: rand() * 0.55,
      phase: rand() * Math.PI * 2,
    });
  }
  const gDustGeo = new THREE.BufferGeometry();
  gDustGeo.setAttribute('position', new THREE.BufferAttribute(gDustPos, 3));
  const gDustMat = new THREE.PointsMaterial({
    map: glowTex,
    color: 0xffd6ec,
    size: 0.15,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const gDustPoints = new THREE.Points(gDustGeo, gDustMat);
  group.add(gDustPoints);

  function update(t) {
    const active = t >= 1.15 && t <= 7.8;
    group.visible = active;
    if (!active) return;

    // 1. 隧道
    const tunOp = smoothstep(1.3, 1.85, t) * (1.0 - smoothstep(2.9, 3.85, t));
    tunnelMesh.visible = tunOp > 0.005;
    tunnelMat.uniforms.uTime.value = t;
    tunnelMat.uniforms.uOpacity.value = tunOp;

    // 2. 光速线
    const lineOp = smoothstep(1.2, 1.65, t) * (1.0 - smoothstep(2.75, 3.65, t));
    speedLines.visible = lineOp > 0.005;
    lineMat.opacity = lineOp * 0.58;
    if (speedLines.visible) {
      const arr = lineGeo.attributes.position.array;
      for (let i = 0; i < lineCount; i++) {
        const b = lineBase[i];
        const z = ((b.zOffset + t * b.speed) % 18) - 11;
        const x = Math.cos(b.angle) * b.radius;
        const y = Math.sin(b.angle) * b.radius;
        arr[i * 6] = x;
        arr[i * 6 + 1] = y;
        arr[i * 6 + 2] = z;
        arr[i * 6 + 3] = x * 1.05;
        arr[i * 6 + 4] = y * 1.05;
        arr[i * 6 + 5] = z + b.len;
      }
      lineGeo.attributes.position.needsUpdate = true;
    }

    // 3. 迎面飞掠星斑群
    const rushOp = smoothstep(1.4, 1.9, t) * (1.0 - smoothstep(3.0, 3.9, t));
    rushPoints.visible = rushOp > 0.005;
    rushMat.uniforms.uOpacity.value = rushOp * 0.92;
    if (rushPoints.visible) {
      const rArr = rushGeo.attributes.position.array;
      for (let i = 0; i < rushCount; i++) {
        const s = rushSeed[i];
        const z = ((s.zOff + t * s.speed) % 16) - 8;
        const expand = 0.35 + ((z + 8) / 16) * 1.15;
        rArr[i * 3] = Math.cos(s.angle) * s.rad * expand;
        rArr[i * 3 + 1] = Math.sin(s.angle) * s.rad * expand * 0.85;
        rArr[i * 3 + 2] = z;
      }
      rushGeo.attributes.position.needsUpdate = true;
    }

    // 4. 中心白色奇点
    const coreOp = smoothstep(1.45, 1.85, t) * (1.0 - smoothstep(2.9, 3.8, t));
    centerCore.visible = coreOp > 0.005;
    centerCoreMat.opacity = coreOp * 0.88;
    const cScale = 1.55 + 0.45 * Math.sin(t * 4.0) * coreOp;
    centerCore.scale.set(cScale * 1.3, cScale, 1);

    // 5. 柔边波浪冲击波光环
    const wp = rangeProgress(t, 1.80, 2.68);
    const waveOp = smoothstep(0.0, 0.14, wp) * (1.0 - smoothstep(0.52, 1.0, wp));
    waveTube.visible = waveOp > 0.005;
    if (waveTube.visible) {
      const rBase = 0.5 + easeOutCubic(wp) * 4.9;
      const zPos = -0.8 + wp * 2.4;
      const halfWidth = 0.22 + wp * 0.14;
      const rArr = waveRibbonGeo.attributes.position.array;
      for (let i = 0; i <= waveSegs; i++) {
        const a = (i / waveSegs) * Math.PI * 2;
        const wobble =
          1.0 +
          0.11 * Math.sin(a * 3.0 + t * 4.2) +
          0.07 * Math.cos(a * 5.0 - t * 3.0) +
          0.035 * Math.sin(a * 7.0 + t * 2.0);
        const r = rBase * wobble;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        rArr[i * 6] = ca * (r - halfWidth);
        rArr[i * 6 + 1] = sa * (r - halfWidth) * 0.82;
        rArr[i * 6 + 2] = zPos;
        rArr[i * 6 + 3] = ca * (r + halfWidth);
        rArr[i * 6 + 4] = sa * (r + halfWidth) * 0.82;
        rArr[i * 6 + 5] = zPos;
      }
      waveRibbonGeo.attributes.position.needsUpdate = true;
      waveTubeMat.uniforms.uOpacity.value = waveOp * 0.95;
    }

    // 6. 礼盒
    const giftIn = easeOutQuart(rangeProgress(t, 1.65, 2.35));
    const giftDissolve = rangeProgress(t, 5.3, 7.15);
    const giftAlpha = smoothstep(1.65, 2.0, t) * (1.0 - smoothstep(0.25, 0.95, giftDissolve));
    giftGroup.visible = giftAlpha > 0.005;

    if (giftGroup.visible) {
      const gx = lerp(-1.2, -1.72, giftIn);
      const gy = lerp(-4.2, -2.55, giftIn) + Math.sin(t * 2.2) * 0.05;
      const gz = lerp(3.5, 1.65, giftIn);
      giftGroup.position.set(gx, gy, gz);

      const shrink = 1.0 - easeInOutCubic(giftDissolve) * 0.85;
      giftGroup.scale.setScalar(lerp(0.55, 0.92, giftIn) * shrink);
      giftGroup.rotation.set(0.26, -0.45 + Math.sin(t * 0.9) * 0.16 + giftDissolve * 1.6, 0.06);

      const openP = easeOutCubic(rangeProgress(t, 2.35, 3.25));
      lidPivot.rotation.x = -openP * 1.15;
      lidPivot.position.y = 0.28 + openP * 0.18;

      innerGlowMat.opacity = openP * giftAlpha * 0.85;
      boxMat.uniforms.uOpacity.value = giftAlpha * 0.92;
      ribMat.uniforms.uOpacity.value = giftAlpha * 0.96;
    }

    // 7. 礼盒星尘流
    const burst1 = rangeProgress(t, 2.45, 4.4);
    const burst2 = rangeProgress(t, 5.35, 7.5);
    const dustOp1 = smoothstep(0.0, 0.15, burst1) * (1.0 - smoothstep(0.55, 1.0, burst1));
    const dustOp2 = smoothstep(0.0, 0.15, burst2) * (1.0 - smoothstep(0.6, 1.0, burst2));
    const totalDustOp = Math.max(dustOp1, dustOp2);
    gDustPoints.visible = totalDustOp > 0.005;
    gDustMat.opacity = totalDustOp * 0.88;

    if (gDustPoints.visible) {
      const p = burst2 > 0.001 ? burst2 : burst1;
      const arr = gDustGeo.attributes.position.array;
      const ox = -1.72;
      const oy = -2.35;
      const oz = 1.65;
      for (let i = 0; i < gDustCount; i++) {
        const s = gDustSeed[i];
        const lp = clamp((p - s.delay * 0.45) / 0.75, 0, 1);
        const swirl = lp * 4.2 + s.phase;
        arr[i * 3] = lerp(ox, Math.cos(swirl) * (1.3 - lp * 0.65), easeOutCubic(lp)) + s.vx * lp * 0.32;
        arr[i * 3 + 1] = oy + s.vy * lp * 1.65;
        arr[i * 3 + 2] = lerp(oz, Math.sin(swirl) * (1.3 - lp * 0.65), easeOutCubic(lp)) + s.vz * lp * 0.28;
      }
      gDustGeo.attributes.position.needsUpdate = true;
    }
  }

  return { group, update };
}
