import * as THREE from 'three';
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
 * 第二幕（1.3s ~ 7.5s）：
 * - 粉紫星云漩涡隧道（Shader）
 * - 径向光速穿梭线条
 * - 有机波浪状发光冲击波光环（t ≈ 1.85~2.6s）
 * - 3D 粉色水晶礼盒：飞入 -> 开盖释放星光（openGift）-> 化作星尘消散（unwrapGift）
 */
export function createVortexAndGiftScene(glowTex, flareTex) {
  const group = new THREE.Group();
  const rand = createRNG(3003);

  // ===== 1. 粉紫星云漩涡隧道 =====
  const tunnelGeo = new THREE.CylinderGeometry(8.5, 1.2, 32, 64, 1, true);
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

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        // 无缝周期螺旋坐标（彻底消除圆柱接缝）
        float ang = vUv.x * 6.2831853;
        float depth = vUv.y;
        float swirl = ang + depth * 5.0 - uTime * 1.6;
        vec2 ringDir = vec2(cos(swirl), sin(swirl));
        vec2 p = ringDir * 1.8 + vec2(depth * 4.5 - uTime * 2.0, depth * 2.2);

        float n1 = noise(p);
        float n2 = noise(p * 2.1 + vec2(3.1, -uTime * 1.4));
        float streaks = pow(clamp(0.5 + 0.5 * sin(swirl * 3.0 + n1 * 3.2), 0.0, 1.0), 2.4);
        float ribbon = smoothstep(0.30, 0.86, n1 * 0.55 + n2 * 0.35 + streaks * 0.52);

        vec3 colDark = vec3(0.012, 0.002, 0.014);
        vec3 colPink = vec3(0.28, 0.04, 0.16);
        vec3 colPale = vec3(0.62, 0.28, 0.48);

        vec3 col = mix(colDark, colPink, ribbon);
        col = mix(col, colPale, pow(ribbon, 3.2) * 0.55);

        // 两端淡出，中心深邃暗紫
        float edge = smoothstep(0.0, 0.22, depth) * smoothstep(1.0, 0.65, depth);
        gl_FragColor = vec4(col, ribbon * edge * uOpacity * 0.68);
      }
    `,
  });
  const tunnelMesh = new THREE.Mesh(tunnelGeo, tunnelMat);
  tunnelMesh.position.z = -5.5;
  group.add(tunnelMesh);

  // ===== 2. 径向光速线 =====
  const lineCount = 150;
  const lineBase = [];
  const linePositions = new Float32Array(lineCount * 6);
  for (let i = 0; i < lineCount; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = 0.8 + rand() * 5.2;
    const zOffset = rand() * 18;
    const len = 1.4 + rand() * 3.0;
    const speed = 10 + rand() * 14;
    lineBase.push({ angle, radius, zOffset, len, speed });
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
  const lineMat = new THREE.LineBasicMaterial({
    color: 0xffd8ec,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const speedLines = new THREE.LineSegments(lineGeo, lineMat);
  group.add(speedLines);

  // ===== 3. 中心白色奇点星光 =====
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

  // ===== 4. 有机波浪冲击波光环（t ≈ 1.85 ~ 2.65s） =====
  const waveSegs = 128;
  const waveBaseAngles = new Float32Array(waveSegs + 1);
  for (let i = 0; i <= waveSegs; i++) {
    waveBaseAngles[i] = (i / waveSegs) * Math.PI * 2;
  }
  const wavePositions = new Float32Array((waveSegs + 1) * 3);
  const waveGeo = new THREE.BufferGeometry();
  waveGeo.setAttribute('position', new THREE.BufferAttribute(wavePositions, 3));
  const waveMat = new THREE.LineBasicMaterial({
    color: 0xffd4eb,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const waveRing = new THREE.Line(waveGeo, waveMat);

  // 第二层稍粗的有机波浪发光环（与 waveRing 共用动态波浪轮廓）
  const waveRibbonGeo = new THREE.BufferGeometry();
  const waveRibbonPos = new Float32Array((waveSegs + 1) * 2 * 3);
  const waveRibbonIdx = [];
  for (let i = 0; i < waveSegs; i++) {
    const a = i * 2;
    waveRibbonIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  waveRibbonGeo.setAttribute('position', new THREE.BufferAttribute(waveRibbonPos, 3));
  waveRibbonGeo.setIndex(waveRibbonIdx);
  const waveTubeMat = new THREE.MeshBasicMaterial({
    color: 0xffd0ea,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const waveTube = new THREE.Mesh(waveRibbonGeo, waveTubeMat);
  group.add(waveRing, waveTube);

  // ===== 5. 3D 粉色水晶礼盒（左下角） =====
  const giftGroup = new THREE.Group();
  const boxMat = new THREE.MeshStandardMaterial({
    color: 0xd9619b,
    emissive: 0x7d1e52,
    emissiveIntensity: 0.75,
    roughness: 0.2,
    metalness: 0.35,
    transparent: true,
    opacity: 0.94,
  });
  const ribMat = new THREE.MeshStandardMaterial({
    color: 0xfff0f7,
    emissive: 0xffb8dc,
    emissiveIntensity: 0.95,
    roughness: 0.15,
    metalness: 0.6,
    transparent: true,
    opacity: 0.98,
  });

  // 盒身
  const boxBody = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.68), boxMat);
  giftGroup.add(boxBody);

  // 盒身十字丝带
  const ribA = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.58, 0.11), ribMat);
  const ribB = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.58, 0.7), ribMat);
  giftGroup.add(ribA, ribB);

  // 盒盖组（围绕后边缘旋转打开）
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.28, -0.35);
  const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.14, 0.74), boxMat);
  lidMesh.position.set(0, 0.07, 0.35);
  const lidRibA = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.15, 0.12), ribMat);
  lidRibA.position.set(0, 0.07, 0.35);
  const lidRibB = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.15, 0.76), ribMat);
  lidRibB.position.set(0, 0.07, 0.35);

  // 蝴蝶结（两个小环）
  const bowGeo = new THREE.TorusGeometry(0.13, 0.032, 8, 24);
  const bow1 = new THREE.Mesh(bowGeo, ribMat);
  bow1.position.set(-0.1, 0.2, 0.35);
  bow1.rotation.set(0.3, 0.3, 0.5);
  const bow2 = new THREE.Mesh(bowGeo, ribMat);
  bow2.position.set(0.1, 0.2, 0.35);
  bow2.rotation.set(0.3, -0.3, -0.5);

  lidPivot.add(lidMesh, lidRibA, lidRibB, bow1, bow2);
  giftGroup.add(lidPivot);
  group.add(giftGroup);

  // 礼盒开盖与化作星尘时的喷涌星尘粒子
  const gDustCount = 260;
  const gDustPos = new Float32Array(gDustCount * 3);
  const gDustSeed = [];
  for (let i = 0; i < gDustCount; i++) {
    gDustSeed.push({
      vx: (rand() - 0.3) * 2.2,
      vy: 1.2 + rand() * 3.4,
      vz: (rand() - 0.5) * 1.8,
      delay: rand() * 0.6,
      phase: rand() * Math.PI * 2,
    });
  }
  const gDustGeo = new THREE.BufferGeometry();
  gDustGeo.setAttribute('position', new THREE.BufferAttribute(gDustPos, 3));
  const gDustMat = new THREE.PointsMaterial({
    map: glowTex,
    color: 0xffd2ea,
    size: 0.16,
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

    // 1. 隧道淡入淡出（1.35s ~ 3.6s）
    const tunIn = smoothstep(1.3, 1.85, t);
    const tunOut = 1.0 - smoothstep(2.9, 3.85, t);
    const tunOp = tunIn * tunOut;
    tunnelMesh.visible = tunOp > 0.005;
    tunnelMat.uniforms.uTime.value = t;
    tunnelMat.uniforms.uOpacity.value = tunOp;

    // 2. 径向光速线（1.2s ~ 3.7s）
    const lineOp = smoothstep(1.2, 1.65, t) * (1.0 - smoothstep(2.75, 3.65, t));
    speedLines.visible = lineOp > 0.005;
    lineMat.opacity = lineOp * 0.72;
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
        arr[i * 6 + 3] = x * 1.06;
        arr[i * 6 + 4] = y * 1.06;
        arr[i * 6 + 5] = z + b.len;
      }
      lineGeo.attributes.position.needsUpdate = true;
    }

    // 3. 中心白色奇点（1.45s ~ 3.8s）
    const coreOp = smoothstep(1.45, 1.85, t) * (1.0 - smoothstep(2.9, 3.8, t));
    centerCore.visible = coreOp > 0.005;
    centerCoreMat.opacity = coreOp * 0.85;
    const cScale = 1.45 + 0.45 * Math.sin(t * 4.0) * coreOp;
    centerCore.scale.set(cScale * 1.25, cScale, 1);

    // 4. 有机波浪冲击波光环（1.82s ~ 2.65s）
    const wp = rangeProgress(t, 1.82, 2.68);
    const waveOp = smoothstep(0.0, 0.12, wp) * (1.0 - smoothstep(0.55, 1.0, wp));
    waveRing.visible = waveOp > 0.005;
    waveTube.visible = waveOp > 0.005;
    if (waveRing.visible) {
      const rBase = 0.55 + easeOutCubic(wp) * 4.8;
      const zPos = -0.8 + wp * 2.4;
      const halfWidth = 0.065;
      const arr = waveGeo.attributes.position.array;
      const rArr = waveRibbonGeo.attributes.position.array;
      for (let i = 0; i <= waveSegs; i++) {
        const a = waveBaseAngles[i];
        const wobble =
          1.0 +
          0.11 * Math.sin(a * 3.0 + t * 4.5) +
          0.07 * Math.cos(a * 5.0 - t * 3.2) +
          0.04 * Math.sin(a * 7.0 + t * 2.0);
        const r = rBase * wobble;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        arr[i * 3] = ca * r;
        arr[i * 3 + 1] = sa * r * 0.82;
        arr[i * 3 + 2] = zPos;

        rArr[i * 6] = ca * (r - halfWidth);
        rArr[i * 6 + 1] = sa * (r - halfWidth) * 0.82;
        rArr[i * 6 + 2] = zPos;
        rArr[i * 6 + 3] = ca * (r + halfWidth);
        rArr[i * 6 + 4] = sa * (r + halfWidth) * 0.82;
        rArr[i * 6 + 5] = zPos;
      }
      waveGeo.attributes.position.needsUpdate = true;
      waveRibbonGeo.attributes.position.needsUpdate = true;
      waveMat.opacity = waveOp * 0.95;
      waveTubeMat.opacity = waveOp * 0.72;
    }

    // 5. 3D 粉色水晶礼盒（1.65s ~ 7.3s）
    const giftIn = easeOutQuart(rangeProgress(t, 1.65, 2.35));
    const giftDissolve = rangeProgress(t, 5.3, 7.15);
    const giftAlpha = smoothstep(1.65, 2.0, t) * (1.0 - smoothstep(0.25, 0.95, giftDissolve));
    giftGroup.visible = giftAlpha > 0.005;

    if (giftGroup.visible) {
      // 从下方飞入左下角树脚位置
      const gx = lerp(-1.2, -1.68, giftIn);
      const gy = lerp(-4.2, -2.55, giftIn) + Math.sin(t * 2.2) * 0.05;
      const gz = lerp(3.5, 1.65, giftIn);
      giftGroup.position.set(gx, gy, gz);

      const shrink = 1.0 - easeInOutCubic(giftDissolve) * 0.85;
      const s = lerp(0.55, 0.92, giftIn) * shrink;
      giftGroup.scale.setScalar(s);
      giftGroup.rotation.set(0.26, -0.45 + Math.sin(t * 0.9) * 0.16 + giftDissolve * 1.6, 0.06);

      // 开盖动作（2.35s ~ 3.4s）
      const openP = easeOutCubic(rangeProgress(t, 2.35, 3.25));
      lidPivot.rotation.x = -openP * 1.15;
      lidPivot.position.y = 0.28 + openP * 0.18;

      boxMat.opacity = giftAlpha * 0.94;
      ribMat.opacity = giftAlpha * 0.98;
    }

    // 礼盒释放的星尘（开盖 2.4~4.5s + 消散 5.3~7.5s）
    const burst1 = rangeProgress(t, 2.45, 4.4);
    const burst2 = rangeProgress(t, 5.35, 7.5);
    const dustOp1 = smoothstep(0.0, 0.15, burst1) * (1.0 - smoothstep(0.55, 1.0, burst1));
    const dustOp2 = smoothstep(0.0, 0.15, burst2) * (1.0 - smoothstep(0.6, 1.0, burst2));
    const totalDustOp = Math.max(dustOp1, dustOp2);
    gDustPoints.visible = totalDustOp > 0.005;
    gDustMat.opacity = totalDustOp * 0.9;

    if (gDustPoints.visible) {
      const p = burst2 > 0.001 ? burst2 : burst1;
      const arr = gDustGeo.attributes.position.array;
      const ox = -1.68;
      const oy = -2.35;
      const oz = 1.65;
      for (let i = 0; i < gDustCount; i++) {
        const s = gDustSeed[i];
        const lp = clamp((p - s.delay * 0.45) / 0.75, 0, 1);
        // 向圣诞树中心螺旋飘升
        const swirl = lp * 3.8 + s.phase;
        arr[i * 3] = lerp(ox, Math.cos(swirl) * (1.2 - lp * 0.6), easeOutCubic(lp)) + s.vx * lp * 0.35;
        arr[i * 3 + 1] = oy + s.vy * lp * 1.65;
        arr[i * 3 + 2] = lerp(oz, Math.sin(swirl) * (1.2 - lp * 0.6), easeOutCubic(lp)) + s.vz * lp * 0.3;
      }
      gDustGeo.attributes.position.needsUpdate = true;
    }
  }

  return { group, update };
}
