import * as THREE from 'three';
import { createCrystalMaterial } from '../utils/crystalMaterial.js';
import {
  clamp,
  createRNG,
  easeInCubic,
  easeInOutCubic,
  easeOutCubic,
  easeOutQuart,
  lerp,
  rangeProgress,
  smoothstep,
} from '../timeline.js';

/**
 * 第二幕 V5（精细对齐 audit_2.1.png 与 audit_4.2.png 左图）：
 * 1. 宽幅横向流线型星云漩涡（左右高亮玫瑰星云流翼 + 上方半透明烟纱褶皱）
 * 2. 中心奇点密集喷涌的 650 颗景深白粉光斑 + 240 道短促放射彗星流线（彻底填满冲击波圈内的璀璨星群！）
 * 3. 1.28:1 宽椭圆柔光渐变波浪冲击波环（内芯亮白、外圈柔和樱花粉晕染）
 * 4. 镂空开口式 3D 冰晶礼盒（盒内深暗空腔 + 亮白丝带棱边 + 开盖后悬浮分离在盒口上方的盒盖与立体蝴蝶结，完全对齐 audit_4.2.png 左下角！）
 */
export function createVortexAndGiftScene(glowTex, flareTex) {
  const group = new THREE.Group();
  const rand = createRNG(3003);

  // ===== 1. 丝滑宽幅星云漩涡隧道 =====
  const tunnelGeo = new THREE.CylinderGeometry(9.6, 0.85, 34, 96, 24, true);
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

      float silkField(float ang, float depth, float t) {
        float s1 = sin(ang * 1.0 + depth * 5.0 - t * 2.0);
        float s2 = cos(ang * 2.0 - depth * 3.8 - t * 1.4 + s1 * 0.85);
        float s3 = sin(ang * 3.0 + depth * 7.2 - t * 2.3 + s2 * 0.65);
        return clamp(0.50 + 0.25 * s1 + 0.17 * s2 + 0.11 * s3, 0.0, 1.0);
      }

      void main() {
        float ang = vUv.x * 6.2831853;
        float depth = vUv.y;

        float f1 = silkField(ang, depth, uTime);
        float f2 = silkField(ang + 1.1, depth * 1.3, uTime * 1.15);
        float silk = smoothstep(0.14, 0.90, f1 * 0.62 + f2 * 0.44);

        // 左右水平方向（cos(ang) ≈ ±1）呈现原视频标志性的高亮粉紫水平射线翼，上方带柔和灰粉烟纱层
        float horizBeam = pow(abs(cos(ang)), 2.2);
        float upperVeil = pow(max(sin(ang), 0.0), 1.8) * 0.55;
        float contour = 0.72 + 0.28 * sin(silk * 18.0 + depth * 6.0);

        vec3 colDark = vec3(0.022, 0.003, 0.020);
        vec3 colMagenta = vec3(0.28, 0.038, 0.170);
        vec3 colBeam = vec3(0.72, 0.22, 0.48);
        vec3 colSmoke = vec3(0.45, 0.30, 0.40);

        vec3 col = mix(colDark, colMagenta, silk * contour);
        col += colBeam * horizBeam * pow(silk, 1.5) * 0.75;
        col += colSmoke * upperVeil * pow(silk, 2.0) * 0.55;

        float edge = smoothstep(0.0, 0.18, depth) * smoothstep(0.99, 0.46, depth);
        gl_FragColor = vec4(col, (0.28 + 0.72 * silk) * edge * uOpacity * 0.86);
      }
    `,
  });
  const tunnelMesh = new THREE.Mesh(tunnelGeo, tunnelMat);
  tunnelMesh.position.z = -5.5;
  group.add(tunnelMesh);

  // ===== 2. 密集放射光速线（中心向外喷射的短促高光流星线 + 外圈长速度线） =====
  const lineCount = 240;
  const lineBase = [];
  const linePositions = new Float32Array(lineCount * 6);
  for (let i = 0; i < lineCount; i++) {
    const isInnerBurst = i < 130;
    lineBase.push({
      angle: rand() * Math.PI * 2,
      radius: isInnerBurst ? 0.32 + Math.pow(rand(), 1.3) * 2.4 : 1.8 + rand() * 4.8,
      zOffset: rand() * 16,
      len: isInnerBurst ? 0.55 + rand() * 1.35 : 1.4 + rand() * 2.8,
      speed: isInnerBurst ? 9 + rand() * 11 : 12 + rand() * 14,
    });
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
  const lineMat = new THREE.LineBasicMaterial({
    color: 0xffe4f3,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const speedLines = new THREE.LineSegments(lineGeo, lineMat);
  group.add(speedLines);

  // ===== 3. 奇点中心密集喷涌的 640 颗璀璨景深星斑（1:1 填满 audit_2.1.png 左图冲击波圈内星群！） =====
  const rushCount = 640;
  const rushPos = new Float32Array(rushCount * 3);
  const rushSize = new Float32Array(rushCount);
  const rushSeed = [];
  for (let i = 0; i < rushCount; i++) {
    // 70% 集中在中心半径 0.15~2.4 内，营造中心奇点喷涌星团感
    const isCoreCluster = i < 450;
    rushSeed.push({
      angle: rand() * Math.PI * 2,
      rad: isCoreCluster ? 0.12 + Math.pow(rand(), 1.6) * 2.3 : 1.5 + rand() * 3.8,
      zOff: rand() * 14,
      speed: 5.8 + rand() * 8.5,
    });
    rushSize[i] = 0.11 + Math.pow(rand(), 2.0) * 0.34;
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
        gl_PointSize = clamp(aSize * 255.0 * uPixelRatio / dist, 2.2, 34.0);
        vAlpha = smoothstep(18.0, 2.5, dist) * smoothstep(0.5, 2.0, dist);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        vec3 col = mix(vec3(1.0, 0.75, 0.90), vec3(1.0), tex.r);
        gl_FragColor = vec4(col * 1.25, tex.a * vAlpha * uOpacity);
      }
    `,
  });
  const rushPoints = new THREE.Points(rushGeo, rushMat);
  group.add(rushPoints);

  // ===== 4. 中心白色奇点光球 =====
  const centerCoreMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const centerCore = new THREE.Sprite(centerCoreMat);
  centerCore.position.set(0, 0.12, -1.5);
  group.add(centerCore);

  // ===== 5. 宽椭圆柔晕波浪冲击波光环（1.80s ~ 2.68s） =====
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
        float d = (vUv.y - 0.5) * 2.0;
        // 纤细柔白丝芯 + 宽幅玫瑰柔雾晕染（1:1 还原 audit_2.1.png 左图柔和发光光圈！）
        float core = exp(-d * d * 28.0);
        float halo = exp(-d * d * 3.2);
        vec3 col = mix(vec3(0.94, 0.48, 0.76), vec3(1.0, 0.96, 0.99), core);
        float alpha = (core * 0.78 + halo * 0.36) * uOpacity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const waveTube = new THREE.Mesh(waveRibbonGeo, waveTubeMat);
  group.add(waveTube);

  // ===== 6. 镂空开口式 3D 冰晶礼盒（开盖后盒内深暗空腔 + 水平悬浮分离的盒盖，还原 audit_4.2.png！） =====
  const giftGroup = new THREE.Group();

  const wallMat = createCrystalMaterial({
    deepColor: 0x4d0d2e,
    midColor: 0xd968a2,
    rimColor: 0xffe4f3,
    opacity: 0.94,
    fresnelPower: 1.9,
    fresnelStrength: 1.35,
    specularStrength: 1.4,
  });
  const darkInsideMat = new THREE.MeshBasicMaterial({
    color: 0x14030c,
    transparent: true,
    opacity: 0.95,
  });
  const ribMat = new THREE.MeshStandardMaterial({
    color: 0xfff4fa,
    emissive: 0xc882a8,
    emissiveIntensity: 0.58,
    roughness: 0.14,
    metalness: 0.55,
    transparent: true,
    opacity: 0.98,
  });

  // 镂空盒身（4 面薄水晶侧壁 + 1 块底板 + 内部深暗衬底，打开盒盖后能清晰看到深色开口盒腔！）
  const W = 0.68, H = 0.52, T = 0.045;
  const frontW = new THREE.Mesh(new THREE.BoxGeometry(W, H, T), wallMat);
  frontW.position.z = W * 0.5 - T * 0.5;
  const backW = new THREE.Mesh(new THREE.BoxGeometry(W, H, T), wallMat);
  backW.position.z = -W * 0.5 + T * 0.5;
  const leftW = new THREE.Mesh(new THREE.BoxGeometry(T, H, W - T * 2), wallMat);
  leftW.position.x = -W * 0.5 + T * 0.5;
  const rightW = new THREE.Mesh(new THREE.BoxGeometry(T, H, W - T * 2), wallMat);
  rightW.position.x = W * 0.5 - T * 0.5;
  const innerFloor = new THREE.Mesh(new THREE.BoxGeometry(W - T * 1.8, H * 0.86, W - T * 1.8), darkInsideMat);
  innerFloor.position.y = -0.03;
  giftGroup.add(frontW, backW, leftW, rightW, innerFloor);

  // 盒身四面竖向银白丝带 + 盒口银白镶边
  const vRib1 = new THREE.Mesh(new THREE.BoxGeometry(0.095, H + 0.01, T + 0.015), ribMat);
  vRib1.position.z = W * 0.5 - T * 0.5;
  const vRib2 = vRib1.clone();
  vRib2.position.z = -W * 0.5 + T * 0.5;
  const vRib3 = new THREE.Mesh(new THREE.BoxGeometry(T + 0.015, H + 0.01, 0.095), ribMat);
  vRib3.position.x = -W * 0.5 + T * 0.5;
  const vRib4 = vRib3.clone();
  vRib4.position.x = W * 0.5 - T * 0.5;

  // 盒口亮白边线（audit_4.2.png 左下角礼盒开口极其醒目的亮边结构）
  const rimTopF = new THREE.Mesh(new THREE.BoxGeometry(W + 0.02, 0.028, 0.03), ribMat);
  rimTopF.position.set(0, H * 0.5, W * 0.5 - 0.01);
  const rimTopB = rimTopF.clone();
  rimTopB.position.set(0, H * 0.5, -W * 0.5 + 0.01);
  const rimTopL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.028, W + 0.02), ribMat);
  rimTopL.position.set(-W * 0.5 + 0.01, H * 0.5, 0);
  const rimTopR = rimTopL.clone();
  rimTopR.position.set(W * 0.5 - 0.01, H * 0.5, 0);
  giftGroup.add(vRib1, vRib2, vRib3, vRib4, rimTopF, rimTopB, rimTopL, rimTopR);

  // 独立悬浮盒盖组（openGift 时水平上浮并微偏右后方，与 audit_4.2.png 完全一致！）
  const lidGroup = new THREE.Group();
  lidGroup.position.set(0, H * 0.5 + 0.06, 0);
  const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.12, 0.74), wallMat);
  const lidRibA = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.13, 0.105), ribMat);
  const lidRibB = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.13, 0.76), ribMat);

  const bowGeo = new THREE.TorusGeometry(0.135, 0.028, 10, 28);
  const bow1 = new THREE.Mesh(bowGeo, ribMat);
  bow1.position.set(-0.11, 0.13, 0);
  bow1.rotation.set(0.25, 0.3, 0.45);
  const bow2 = new THREE.Mesh(bowGeo, ribMat);
  bow2.position.set(0.11, 0.13, 0);
  bow2.rotation.set(0.25, -0.3, -0.45);

  lidGroup.add(lidMesh, lidRibA, lidRibB, bow1, bow2);
  giftGroup.add(lidGroup);
  group.add(giftGroup);

  // ===== 6.5 礼盒开盖飞出的“织树灵光彗星”与弧形流光拖尾（1:1 复刻 orig_3.2.png 从盒口飞旋而出的发光彗星弧线！） =====
  const cometTrailSegs = 48;
  const cometTrailPos = new Float32Array((cometTrailSegs + 1) * 2 * 3);
  const cometTrailUv = new Float32Array((cometTrailSegs + 1) * 2 * 2);
  const cometTrailIdx = [];
  for (let i = 0; i <= cometTrailSegs; i++) {
    const u = i / cometTrailSegs;
    cometTrailUv[i * 4] = u;
    cometTrailUv[i * 4 + 1] = 0;
    cometTrailUv[i * 4 + 2] = u;
    cometTrailUv[i * 4 + 3] = 1;
    if (i < cometTrailSegs) {
      const a = i * 2;
      cometTrailIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const cometTrailGeo = new THREE.BufferGeometry();
  cometTrailGeo.setAttribute('position', new THREE.BufferAttribute(cometTrailPos, 3));
  cometTrailGeo.setAttribute('uv', new THREE.BufferAttribute(cometTrailUv, 2));
  cometTrailGeo.setIndex(cometTrailIdx);

  const cometTrailMat = new THREE.ShaderMaterial({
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
        float d = (vUv.y - 0.5) * 2.0;
        float core = exp(-d * d * 24.0);
        float halo = exp(-d * d * 4.0);
        float along = pow(vUv.x, 1.5);
        vec3 col = mix(vec3(0.96, 0.52, 0.78), vec3(1.0, 0.96, 0.99), core * vUv.x);
        gl_FragColor = vec4(col * 1.25, (core * 0.88 + halo * 0.35) * along * uOpacity);
      }
    `,
  });
  const cometTrailMesh = new THREE.Mesh(cometTrailGeo, cometTrailMat);
  group.add(cometTrailMesh);

  const cometHeadMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffeef8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const cometHead = new THREE.Sprite(cometHeadMat);
  cometHead.scale.set(0.95, 0.95, 1);
  group.add(cometHead);

  function sampleCometPath(s) {
    const startX = -1.78, startY = -2.32, startZ = 1.65;
    const theta = -1.35 + s * 4.8;
    const rad = lerp(0.25, 2.25, Math.sin(s * Math.PI * 0.72)) * (1.0 - Math.pow(s, 2.6) * 0.65);
    const x = lerp(startX, Math.cos(theta) * rad + 0.45, smoothstep(0.0, 0.36, s));
    // 前半程贴着树底低空水平画弧（3.2s 恰好在右下方划出优美低弧），后半程盘旋升入树冠
    const y = lerp(startY, -2.15 + Math.pow(s, 1.65) * 4.8, smoothstep(0.0, 0.25, s));
    const z = lerp(startZ, Math.sin(theta) * rad + 0.4, smoothstep(0.0, 0.36, s));
    return new THREE.Vector3(x, y, z);
  }

  // ===== 7. 礼盒化作星尘（unwrapGift 5.2s~7.2s：盒体表面沙化崩解为 920 颗微晶斜吹入树，1:1 复刻 orig_5.6.png！） =====
  const gDustCount = 920;
  const gDustPos = new Float32Array(gDustCount * 3);
  const gDustSeed = [];
  for (let i = 0; i < gDustCount; i++) {
    const face = i % 6;
    let bx = (rand() - 0.5) * 0.52;
    let by = (rand() - 0.5) * 0.42;
    let bz = (rand() - 0.5) * 0.52;
    if (face === 0) bx = 0.26;
    else if (face === 1) bx = -0.26;
    else if (face === 2) by = 0.22;
    else if (face === 3) by = -0.22;
    else if (face === 4) bz = 0.26;
    else bz = -0.26;

    gDustSeed.push({
      bx, by, bz,
      vx: 0.85 + rand() * 1.65,
      vy: 0.75 + rand() * 2.45,
      vz: -0.6 - rand() * 1.2,
      delay: rand() * 0.52,
      phase: rand() * Math.PI * 2,
    });
  }
  const gDustGeo = new THREE.BufferGeometry();
  gDustGeo.setAttribute('position', new THREE.BufferAttribute(gDustPos, 3));
  const gDustMat = new THREE.PointsMaterial({
    map: glowTex,
    color: 0xffe0f0,
    size: 0.13,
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

    // 1. 隧道（3.05s 前干净退场，确保 3.2s 呈现纯粹暗空织树星云与灵光彗星！）
    const tunOp = smoothstep(1.3, 1.85, t) * (1.0 - smoothstep(2.45, 3.08, t));
    tunnelMesh.visible = tunOp > 0.005;
    tunnelMat.uniforms.uTime.value = t;
    tunnelMat.uniforms.uOpacity.value = tunOp;

    // 2. 光速线
    const lineOp = smoothstep(1.2, 1.65, t) * (1.0 - smoothstep(2.45, 3.05, t));
    speedLines.visible = lineOp > 0.005;
    lineMat.opacity = lineOp * 0.72;
    if (speedLines.visible) {
      const arr = lineGeo.attributes.position.array;
      for (let i = 0; i < lineCount; i++) {
        const b = lineBase[i];
        const z = ((b.zOffset + t * b.speed) % 16) - 10;
        const x = Math.cos(b.angle) * b.radius;
        const y = Math.sin(b.angle) * b.radius * 0.85;
        arr[i * 6] = x;
        arr[i * 6 + 1] = y;
        arr[i * 6 + 2] = z;
        arr[i * 6 + 3] = x * 1.08;
        arr[i * 6 + 4] = y * 1.08;
        arr[i * 6 + 5] = z + b.len;
      }
      lineGeo.attributes.position.needsUpdate = true;
    }

    // 3. 中心密集喷涌星斑群
    const rushOp = smoothstep(1.35, 1.85, t) * (1.0 - smoothstep(3.0, 3.9, t));
    rushPoints.visible = rushOp > 0.005;
    rushMat.uniforms.uOpacity.value = rushOp * 0.96;
    if (rushPoints.visible) {
      const rArr = rushGeo.attributes.position.array;
      for (let i = 0; i < rushCount; i++) {
        const s = rushSeed[i];
        const z = ((s.zOff + t * s.speed) % 14) - 8;
        const expand = 0.25 + ((z + 8) / 14) * 1.2;
        rArr[i * 3] = Math.cos(s.angle) * s.rad * expand * 1.15;
        rArr[i * 3 + 1] = Math.sin(s.angle) * s.rad * expand * 0.85;
        rArr[i * 3 + 2] = z;
      }
      rushGeo.attributes.position.needsUpdate = true;
    }

    // 4. 中心圆润白色奇点光核
    const coreOp = smoothstep(1.45, 1.85, t) * (1.0 - smoothstep(2.9, 3.8, t));
    centerCore.visible = coreOp > 0.005;
    centerCoreMat.opacity = coreOp * 0.96;
    const cScale = 1.25 + 0.25 * Math.sin(t * 4.0) * coreOp;
    centerCore.scale.set(cScale, cScale, 1);

    // 5. 宽椭圆柔晕波浪冲击波光环
    const wp = rangeProgress(t, 1.80, 2.68);
    const waveOp = smoothstep(0.0, 0.14, wp) * (1.0 - smoothstep(0.52, 1.0, wp));
    waveTube.visible = waveOp > 0.005;
    if (waveTube.visible) {
      const rBase = 0.55 + easeOutCubic(wp) * 4.35;
      const zPos = -0.8 + wp * 2.2;
      const halfWidth = 0.24 + wp * 0.12;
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
        // 1.18 : 0.78 宽椭圆比例，匹配 audit_2.1.png 左图横向舒展构图
        rArr[i * 6] = ca * (r - halfWidth) * 1.16;
        rArr[i * 6 + 1] = sa * (r - halfWidth) * 0.78;
        rArr[i * 6 + 2] = zPos;
        rArr[i * 6 + 3] = ca * (r + halfWidth) * 1.16;
        rArr[i * 6 + 4] = sa * (r + halfWidth) * 0.78;
        rArr[i * 6 + 5] = zPos;
      }
      waveRibbonGeo.attributes.position.needsUpdate = true;
      waveTubeMat.uniforms.uOpacity.value = waveOp * 0.95;
    }

    // 6. 镂空礼盒与水平悬浮分离盒盖（1.42s 即随漩涡浮现，匹配 orig_1.6.png；5.3s~6.8s 沙化为星尘，匹配 orig_5.6.png！）
    const giftIn = easeOutQuart(rangeProgress(t, 1.42, 2.25));
    const giftMoveToCorner = easeInOutCubic(rangeProgress(t, 2.4, 4.0));
    const giftDissolve = rangeProgress(t, 5.35, 6.85);
    const giftAlpha = smoothstep(1.42, 1.82, t) * (1.0 - smoothstep(0.18, 0.92, giftDissolve));
    giftGroup.visible = giftAlpha > 0.005;

    if (giftGroup.visible) {
      const gx = lerp(lerp(-0.95, -1.48, giftIn), -1.85, giftMoveToCorner);
      const gy = lerp(lerp(-3.1, -2.28, giftIn), -2.52, giftMoveToCorner) + Math.sin(t * 2.2) * 0.03;
      const gz = lerp(2.6, 1.65, giftIn);
      giftGroup.position.set(gx, gy, gz);

      const shrink = 1.0 - easeInOutCubic(giftDissolve) * 0.35;
      giftGroup.scale.setScalar(lerp(0.38, 0.68, giftIn) * shrink);
      giftGroup.rotation.set(0.30, -0.52 + giftMoveToCorner * 0.18 + giftDissolve * 0.35, 0.04);

      const openP = easeOutCubic(rangeProgress(t, 2.45, 3.65));
      const closeForUnwrap = smoothstep(4.8, 5.4, t);
      const lidLift = openP * (1.0 - closeForUnwrap * 0.85);
      lidGroup.position.set(lidLift * 0.22, H * 0.5 + 0.06 + lidLift * 0.42, -lidLift * 0.16);
      lidGroup.rotation.set(-lidLift * 0.14, lidLift * 0.25, -lidLift * 0.08);

      wallMat.uniforms.uOpacity.value = giftAlpha * 0.94;
      darkInsideMat.opacity = giftAlpha * 0.95;
      ribMat.opacity = giftAlpha * 0.98;
    }

    // 6.5 织树灵光彗星与弧形拖尾（2.68s ~ 4.35s，在 3.2s 恰好划出连接盒口与右下树腰的明亮优美光弧！）
    const cometP = rangeProgress(t, 2.86, 4.45);
    const cometOp = smoothstep(0.0, 0.12, cometP) * (1.0 - smoothstep(0.68, 1.0, cometP));
    cometTrailMesh.visible = cometOp > 0.005;
    cometHead.visible = cometOp > 0.005;
    if (cometTrailMesh.visible) {
      const headU = cometP;
      const tailSpan = 0.46;
      const arr = cometTrailGeo.attributes.position.array;
      const upOffset = 0.058;
      for (let i = 0; i <= cometTrailSegs; i++) {
        const frac = i / cometTrailSegs;
        const u = clamp(headU - (1.0 - frac) * tailSpan, 0, headU);
        const pt = sampleCometPath(u);
        const w = upOffset * (0.25 + 0.75 * frac);
        arr[i * 6] = pt.x;
        arr[i * 6 + 1] = pt.y - w;
        arr[i * 6 + 2] = pt.z;
        arr[i * 6 + 3] = pt.x;
        arr[i * 6 + 4] = pt.y + w;
        arr[i * 6 + 5] = pt.z;
      }
      cometTrailGeo.attributes.position.needsUpdate = true;
      cometTrailMat.uniforms.uOpacity.value = cometOp * 0.96;

      const hPt = sampleCometPath(headU);
      cometHead.position.copy(hPt);
      cometHeadMat.opacity = cometOp * 0.98;
      const hPulse = 0.88 + 0.2 * Math.sin(t * 12.0);
      cometHead.scale.set(hPulse, hPulse, 1);
    }

    // 7. 礼盒沙化与星尘斜吹入树
    const burst1 = rangeProgress(t, 2.50, 4.35);
    const burst2 = rangeProgress(t, 5.20, 7.20);
    const dustOp1 = smoothstep(0.0, 0.15, burst1) * (1.0 - smoothstep(0.55, 1.0, burst1));
    const dustOp2 = smoothstep(0.0, 0.12, burst2) * (1.0 - smoothstep(0.62, 1.0, burst2));
    const isUnwrap = burst2 > 0.001;
    const totalDustOp = Math.max(dustOp1 * 0.75, dustOp2);
    gDustPoints.visible = totalDustOp > 0.005;
    gDustMat.opacity = totalDustOp * 0.92;

    if (gDustPoints.visible) {
      const p = isUnwrap ? burst2 : burst1;
      const arr = gDustGeo.attributes.position.array;
      const ox = -1.82;
      const oy = -2.48;
      const oz = 1.65;
      for (let i = 0; i < gDustCount; i++) {
        const s = gDustSeed[i];
        const lp = clamp((p - s.delay * 0.55) / 0.65, 0, 1);
        const ep = easeInCubic(lp);
        arr[i * 3] = ox + s.bx + s.vx * ep * 1.45 + Math.sin(lp * 5.0 + s.phase) * 0.12 * lp;
        arr[i * 3 + 1] = oy + s.by + s.vy * ep * 1.35;
        arr[i * 3 + 2] = oz + s.bz + s.vz * ep * 1.2;
      }
      gDustGeo.attributes.position.needsUpdate = true;
    }
  }

  return { group, update };
}
