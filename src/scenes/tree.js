import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createCrystalShardGeometry } from '../utils/textures.js';
import {
  clamp,
  createRNG,
  easeInCubic,
  easeInOutCubic,
  easeOutCubic,
  easeOutExpo,
  easeOutQuart,
  lerp,
  rangeProgress,
  smoothstep,
} from '../timeline.js';

export const TREE_METRICS = {
  baseY: -2.85,
  topY: 3.45,
  height: 6.3,
  baseRadius: 2.62,
};

/**
 * 核心主体：粉色水晶圣诞树
 * 覆盖阶段：
 * - formTree   (2.5s ~ 5.0s): 粒子云与碎晶旋转聚合成树
 * - idle       (5.0s ~ 7.4s): 闪烁微旋，树顶八角水晶星点亮
 * - chargeIce  (7.4s ~ 8.85s): 汇聚光束 + 树体白热化蓄力 + 横向炫光
 * - scatter    (8.85s ~ 11.4s): 双层倾斜冲击波环 + 树体炸裂 + 大块粉色菱形碎晶飞向镜头
 * - gather     (11.4s ~ 14.0s): 逆流光束牵引，碎晶与粒子旋转重组回完整圣诞树
 * - steady     (14.0s+): 树体平稳缓慢旋转，供光带缠绕与树顶爱心点亮
 */
export function createTreeScene(glowTex, flareTex) {
  const group = new THREE.Group();
  const rand = createRNG(20251225);

  const { baseY, topY, height, baseRadius } = TREE_METRICS;

  // ===== 1. 圣诞树主粒子云（自定义 GLSL Shader，GPU 计算形变） =====
  const pCount = Math.floor(26000 * CONFIG.particleScale);
  const treePos = new Float32Array(pCount * 3);
  const cloudPos = new Float32Array(pCount * 3);
  const scatterPos = new Float32Array(pCount * 3);
  const pColor = new Float32Array(pCount * 3);
  const pSize = new Float32Array(pCount);
  const pSeed = new Float32Array(pCount);

  const cDeep = new THREE.Color(0x9e326c);
  const cMid = new THREE.Color(0xe67eb5);
  const cLight = new THREE.Color(0xffc8e6);
  const cWhite = new THREE.Color(0xfff8fc);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pCount; i++) {
    // 高度分布：底部丰盈、顶部细腻
    const u = Math.pow(rand(), 0.85); // 0=底, 1=顶
    const y = baseY + u * height;

    // 树冠分层松枝轮廓
    const tierWave = 0.86 + 0.14 * Math.sin(u * Math.PI * 16.0);
    const maxR = baseRadius * Math.pow(1.0 - u, 0.96) * tierWave;

    // 外层松枝与外溢蓬松雪雾分布更丰富
    const isOuterMist = rand() < 0.18;
    const radialBias = isOuterMist ? 0.94 + rand() * 0.28 : 0.25 + Math.pow(rand(), 0.48) * 0.75;
    const r = maxR * radialBias;
    const theta = rand() * Math.PI * 2;

    // 底部轻微向下垂弧，形成松枝感
    const droop = -0.18 * (r / Math.max(maxR, 0.01)) * (1.0 - u * 0.7);
    const tx = Math.cos(theta) * r;
    const ty = y + droop;
    const tz = Math.sin(theta) * r;

    treePos[i * 3] = tx;
    treePos[i * 3 + 1] = ty;
    treePos[i * 3 + 2] = tz;

    // 初始聚合前的星尘球云位置
    const cPhi = Math.acos(2 * rand() - 1);
    const cTheta = rand() * Math.PI * 2;
    const cRad = 0.8 + Math.pow(rand(), 0.65) * 5.2;
    cloudPos[i * 3] = Math.sin(cPhi) * Math.cos(cTheta) * cRad;
    cloudPos[i * 3 + 1] = Math.cos(cPhi) * cRad * 0.85 + 0.3;
    cloudPos[i * 3 + 2] = Math.sin(cPhi) * Math.sin(cTheta) * cRad;

    // 炸裂后的扩散位置（球状高速飞散，带部分朝向镜头的近景粒子）
    const sPhi = Math.acos(2 * rand() - 1);
    const sTheta = rand() * Math.PI * 2;
    const sRad = 2.8 + Math.pow(rand(), 0.55) * 9.5;
    scatterPos[i * 3] = Math.sin(sPhi) * Math.cos(sTheta) * sRad * 1.25;
    scatterPos[i * 3 + 1] = Math.cos(sPhi) * sRad * 0.92 + 0.2;
    scatterPos[i * 3 + 2] = Math.sin(sPhi) * Math.sin(sTheta) * sRad * 1.1 + (rand() < 0.2 ? 3.5 : 0);

    // 颜色：柔和樱花粉为主体，点缀明亮白粉星光
    const sparkle = rand();
    if (sparkle > 0.90) {
      tmpCol.copy(cWhite);
    } else if (sparkle > 0.52) {
      tmpCol.copy(cMid).lerp(cLight, rand());
    } else {
      tmpCol.copy(cDeep).lerp(cMid, rand());
    }
    pColor[i * 3] = tmpCol.r;
    pColor[i * 3 + 1] = tmpCol.g;
    pColor[i * 3 + 2] = tmpCol.b;

    pSize[i] = sparkle > 0.94 ? 0.24 + rand() * 0.18 : 0.068 + rand() * 0.105;
    pSeed[i] = rand();
  }

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(treePos, 3));
  particleGeo.setAttribute('aCloudPos', new THREE.BufferAttribute(cloudPos, 3));
  particleGeo.setAttribute('aScatterPos', new THREE.BufferAttribute(scatterPos, 3));
  particleGeo.setAttribute('aColor', new THREE.BufferAttribute(pColor, 3));
  particleGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
  particleGeo.setAttribute('aSeed', new THREE.BufferAttribute(pSeed, 1));

  const particleMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uForm: { value: 0 },       // 0 = 初始星尘云, 1 = 树形
      uScatter: { value: 0 },    // 0 = 树形, 1 = 炸裂
      uSwirl: { value: 0 },      // 螺旋扭转弧度
      uCharge: { value: 0 },     // 蓄力增亮 0..1
      uOpacity: { value: 0 },
      uMap: { value: glowTex },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aCloudPos;
      attribute vec3 aScatterPos;
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aSeed;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uForm;
      uniform float uScatter;
      uniform float uSwirl;
      uniform float uCharge;

      varying vec3 vColor;
      varying float vAlpha;

      mat2 rot2(float a) {
        float c = cos(a);
        float s = sin(a);
        return mat2(c, -s, s, c);
      }

      void main() {
        // 1. 从云态聚合成树
        float f = clamp((uForm - aSeed * 0.22) / 0.78, 0.0, 1.0);
        f = f * f * (3.0 - 2.0 * f);
        vec3 pos = mix(aCloudPos, position, f);

        // 2. 树体与炸裂态插值
        float sc = clamp(uScatter * (0.85 + aSeed * 0.3), 0.0, 1.0);
        pos = mix(pos, aScatterPos, sc);

        // 3. 聚合 / 重组时的螺旋旋涡扭转
        float angle = uSwirl * (1.0 - f + sc * 0.65) + aSeed * uSwirl * 0.35;
        pos.xz = rot2(angle) * pos.xz;

        // 4. 蓄力微震与微收缩
        if (uCharge > 0.001) {
          pos *= (1.0 - uCharge * 0.055);
          pos += vec3(
            sin(uTime * 35.0 + aSeed * 60.0),
            cos(uTime * 31.0 + aSeed * 45.0),
            sin(uTime * 29.0 + aSeed * 52.0)
          ) * uCharge * 0.035;
        }

        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mv;

        float twinkle = 0.68 + 0.32 * sin(uTime * (2.6 + aSeed * 3.5) + aSeed * 25.0);
        float dist = max(-mv.z, 1.0);
        gl_PointSize = clamp(aSize * (1.0 + uCharge * 0.38) * 235.0 * uPixelRatio / dist, 1.4, 30.0);

        vColor = mix(aColor, vec3(1.0, 0.94, 0.98), uCharge * 0.78);
        vAlpha = twinkle * (0.48 + uCharge * 0.32) * smoothstep(28.0, 4.0, dist);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        if (tex.a < 0.02) discard;
        gl_FragColor = vec4(vColor * (0.85 + tex.r * 0.4), tex.a * vAlpha * uOpacity);
      }
    `,
  });

  const treeParticles = new THREE.Points(particleGeo, particleMat);
  group.add(treeParticles);

  // ===== 2. 树冠粉色水晶针叶 / 冰棱（InstancedMesh） =====
  const needleCount = Math.floor(880 * CONFIG.particleScale);
  const needleGeo = createCrystalShardGeometry(0.025, 0.32);
  const needleMat = new THREE.MeshStandardMaterial({
    color: 0xffd2ea,
    emissive: 0xd968a6,
    emissiveIntensity: 0.72,
    roughness: 0.12,
    metalness: 0.45,
    flatShading: true,
    transparent: true,
    depthWrite: false,
    opacity: 0,
  });
  const needles = new THREE.InstancedMesh(needleGeo, needleMat, needleCount);
  const needleData = [];
  const nCol = new THREE.Color();

  for (let i = 0; i < needleCount; i++) {
    const u = Math.pow(rand(), 0.72);
    const y = baseY + 0.2 + u * (height - 0.35);
    const tierWave = 0.85 + 0.15 * Math.sin(u * Math.PI * 15.0);
    const maxR = baseRadius * Math.pow(1.0 - u, 1.03) * tierWave;
    const r = maxR * (0.62 + rand() * 0.42);
    const theta = rand() * Math.PI * 2;

    const tx = Math.cos(theta) * r;
    const ty = y;
    const tz = Math.sin(theta) * r;

    // 炸裂飞散目标
    const sAng = theta + (rand() - 0.5) * 1.4;
    const sRad = 3.2 + rand() * 6.5;
    const sx = Math.cos(sAng) * sRad;
    const sy = ty + (rand() - 0.45) * 6.0;
    const sz = Math.sin(sAng) * sRad;

    needleData.push({
      tx, ty, tz,
      sx, sy, sz,
      theta,
      u,
      scale: (0.65 + rand() * 0.95) * (1.15 - u * 0.48),
      tilt: 0.75 + rand() * 0.45,
      spin: (rand() - 0.5) * 4.0,
      seed: rand(),
    });

    nCol.setHSL(0.91 + (rand() - 0.5) * 0.03, 0.75, 0.74 + rand() * 0.24);
    needles.setColorAt(i, nCol);
  }
  if (needles.instanceColor) needles.instanceColor.needsUpdate = true;
  group.add(needles);

  // ===== 3. 碎晶炸开时的近景大块粉色水晶碎片（t = 8.85s ~ 13.5s） =====
  const heroCount = Math.floor(64 * CONFIG.particleScale);
  const heroGeo = createCrystalShardGeometry(0.16, 0.85);
  const heroMat = new THREE.MeshStandardMaterial({
    color: 0xe890be,
    emissive: 0x5c143c,
    emissiveIntensity: 0.36,
    roughness: 0.12,
    metalness: 0.58,
    flatShading: true,
    transparent: true,
    opacity: 0,
  });
  const heroShards = new THREE.InstancedMesh(heroGeo, heroMat, heroCount);
  const heroData = [];
  for (let i = 0; i < heroCount; i++) {
    // 刻意让前 16 块分布在镜头前方的环带中，形成视频 f_10.png 的强烈景深冲击感
    const isHeroClose = i < 16;
    const ang = (i / (isHeroClose ? 16 : heroCount)) * Math.PI * 2 + (rand() - 0.5) * 0.5;
    const rad = isHeroClose ? 1.5 + rand() * 2.8 : 2.0 + rand() * 5.2;
    const zTarget = isHeroClose ? 3.5 + rand() * 4.0 : (rand() - 0.35) * 6.0;

    heroData.push({
      startX: (rand() - 0.5) * 1.4,
      startY: baseY + rand() * height * 0.9,
      startZ: (rand() - 0.5) * 1.4,
      endX: Math.cos(ang) * rad * 1.25,
      endY: Math.sin(ang) * rad * 0.85 + 0.3,
      endZ: zTarget,
      rx: rand() * Math.PI * 2,
      ry: rand() * Math.PI * 2,
      rz: rand() * Math.PI * 2,
      vx: (rand() - 0.5) * 1.2,
      vy: (rand() - 0.5) * 1.2,
      vz: (rand() - 0.5) * 1.2,
      scale: isHeroClose ? 0.95 + rand() * 1.05 : 0.4 + rand() * 0.75,
    });
  }
  group.add(heroShards);

  // ===== 4. 树顶八角水晶星（t = 4.5s ~ 15.9s，之后化作爱心） =====
  const starGroup = new THREE.Group();
  starGroup.position.set(0, topY + 0.25, 0);

  const starMat = new THREE.MeshStandardMaterial({
    color: 0xfff0f8,
    emissive: 0xffa6d6,
    emissiveIntensity: 1.7,
    roughness: 0.1,
    metalness: 0.5,
    flatShading: true,
    transparent: true,
    opacity: 0,
  });

  // 交叉 3 组拉长八面体，形成璀璨多角水晶星
  const starRayGeo = createCrystalShardGeometry(0.11, 0.85);
  const starRaySmallGeo = createCrystalShardGeometry(0.08, 0.58);
  const r1 = new THREE.Mesh(starRayGeo, starMat);
  const r2 = new THREE.Mesh(starRayGeo, starMat);
  r2.rotation.z = Math.PI / 2;
  const r3 = new THREE.Mesh(starRaySmallGeo, starMat);
  r3.rotation.z = Math.PI / 4;
  const r4 = new THREE.Mesh(starRaySmallGeo, starMat);
  r4.rotation.z = -Math.PI / 4;
  const r5 = new THREE.Mesh(starRaySmallGeo, starMat);
  r5.rotation.x = Math.PI / 2;
  starGroup.add(r1, r2, r3, r4, r5);

  const starFlareMat = new THREE.SpriteMaterial({
    map: flareTex,
    color: 0xffe4f3,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const starFlare = new THREE.Sprite(starFlareMat);
  starFlare.scale.set(2.1, 2.1, 1);
  starGroup.add(starFlare);
  group.add(starGroup);

  // ===== 5. 蓄力阶段汇聚光丝 + 横向炫光（7.4s ~ 8.95s） =====
  const rayCount = 90;
  const rayPos = new Float32Array(rayCount * 6);
  const raySeeds = [];
  for (let i = 0; i < rayCount; i++) {
    const phi = Math.acos(2 * rand() - 1);
    const theta = rand() * Math.PI * 2;
    raySeeds.push({
      dx: Math.sin(phi) * Math.cos(theta),
      dy: Math.cos(phi) * 0.9,
      dz: Math.sin(phi) * Math.sin(theta),
      offset: rand(),
      len: 0.7 + rand() * 1.2,
    });
  }
  const rayGeo = new THREE.BufferGeometry();
  rayGeo.setAttribute('position', new THREE.BufferAttribute(rayPos, 3));
  const rayMat = new THREE.LineBasicMaterial({
    color: 0xffe2f2,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const chargeRays = new THREE.LineSegments(rayGeo, rayMat);
  group.add(chargeRays);

  const chargeFlareMat = new THREE.SpriteMaterial({
    map: flareTex,
    color: 0xffd9ee,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const chargeFlare = new THREE.Sprite(chargeFlareMat);
  chargeFlare.position.set(0, 0.25, 0.8);
  group.add(chargeFlare);

  // ===== 6. 碎晶炸开时的双层倾斜发光冲击波环（8.85s ~ 10.6s） =====
  const shockGroup = new THREE.Group();
  shockGroup.position.set(0, 0.35, 0);
  const shockMat1 = new THREE.MeshBasicMaterial({
    color: 0xffd2ea,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const shockMat2 = new THREE.MeshBasicMaterial({
    color: 0xff9ed2,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const shockRing1 = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.028, 8, 120), shockMat1);
  const shockRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.015, 8, 120), shockMat2);
  shockRing1.rotation.set(0.32, -0.26, 0.18);
  shockRing2.rotation.set(-0.24, 0.35, -0.22);
  shockGroup.add(shockRing1, shockRing2);
  group.add(shockGroup);

  const dummy = new THREE.Object3D();

  function update(t) {
    // 2.2s 开始显现
    const visible = t >= 2.1;
    group.visible = visible;
    if (!visible) return;

    // 树整体缓慢自转（爆炸与重组期稍快）
    const baseRot = t * 0.19;
    treeParticles.rotation.y = baseRot;
    needles.rotation.y = baseRot;

    // 阶段进度计算
    const formP = easeOutQuart(rangeProgress(t, 2.55, 5.0));
    const chargeP = easeInCubic(rangeProgress(t, 7.4, 8.82)) * (1.0 - smoothstep(8.82, 9.0, t));
    const scatterOut = easeOutExpo(rangeProgress(t, 8.82, 10.35));
    const gatherBack = easeInOutCubic(rangeProgress(t, 11.4, 13.85));
    const scatterAmt = clamp(scatterOut * (1.0 - gatherBack), 0, 1);

    // 聚合与重组时的旋转角
    const swirlForm = (1.0 - formP) * 3.6;
    const swirlGather = gatherBack > 0.001 && gatherBack < 0.999 ? Math.sin(gatherBack * Math.PI) * 2.4 : 0;

    // 更新主粒子 Uniforms
    const fadeIn = smoothstep(2.2, 3.0, t);
    particleMat.uniforms.uTime.value = t;
    particleMat.uniforms.uForm.value = formP;
    particleMat.uniforms.uScatter.value = scatterAmt;
    particleMat.uniforms.uSwirl.value = swirlForm + swirlGather;
    particleMat.uniforms.uCharge.value = chargeP;
    particleMat.uniforms.uOpacity.value = fadeIn * (0.94 - scatterAmt * 0.25);

    // 更新水晶针叶 InstancedMesh（炸裂时迅速淡出，突出大块碎晶的通透暗空质感）
    const needleOp = smoothstep(3.3, 4.6, t) * (1.0 - smoothstep(0.04, 0.28, scatterAmt));
    needles.visible = needleOp > 0.01;
    needleMat.opacity = needleOp * 0.78;
    needleMat.emissiveIntensity = 0.72 + chargeP * 1.45;

    if (needles.visible) {
      for (let i = 0; i < needleCount; i++) {
        const d = needleData[i];
        const f = clamp((formP - d.seed * 0.18) / 0.82, 0, 1);
        const ef = easeOutCubic(f);
        const x = lerp(lerp(d.sx * 0.45, d.tx, ef), d.sx, scatterAmt);
        const y = lerp(lerp(d.sy * 0.45, d.ty, ef), d.sy, scatterAmt);
        const z = lerp(lerp(d.sz * 0.45, d.tz, ef), d.sz, scatterAmt);

        dummy.position.set(x, y, z);
        // 树形时沿松枝朝外斜下，炸裂时翻滚
        const tumble = scatterAmt * (t - 8.8) * d.spin;
        dummy.rotation.set(
          d.tilt + tumble,
          -d.theta + Math.PI * 0.5 + tumble * 0.7,
          0.35 + tumble * 0.5
        );
        const sc = d.scale * (0.35 + 0.65 * ef) * (1.0 + chargeP * 0.25);
        dummy.scale.set(sc, sc * 1.15, sc);
        dummy.updateMatrix();
        needles.setMatrixAt(i, dummy.matrix);
      }
      needles.instanceMatrix.needsUpdate = true;
    }

    // 更新近景大块碎晶（仅在 8.8s ~ 13.7s 可见）
    const heroActive = t >= 8.8 && t <= 13.85;
    heroShards.visible = heroActive;
    if (heroActive) {
      const hOut = easeOutQuart(rangeProgress(t, 8.82, 10.4));
      const hBack = easeInCubic(rangeProgress(t, 11.45, 13.55));
      const hProg = clamp(hOut * (1.0 - hBack), 0, 1);
      const hAlpha = smoothstep(8.82, 9.05, t) * (1.0 - smoothstep(13.0, 13.75, t));
      heroMat.opacity = hAlpha * 0.94;

      const dt = t - 8.82;
      for (let i = 0; i < heroCount; i++) {
        const d = heroData[i];
        // 悬停期微微漂浮
        const floatX = Math.sin(dt * 0.8 + i) * 0.14 * hProg;
        const floatY = Math.cos(dt * 0.7 + i * 1.3) * 0.12 * hProg;
        dummy.position.set(
          lerp(d.startX, d.endX, hProg) + floatX,
          lerp(d.startY, d.endY, hProg) + floatY,
          lerp(d.startZ, d.endZ, hProg)
        );
        dummy.rotation.set(
          d.rx + dt * d.vx,
          d.ry + dt * d.vy,
          d.rz + dt * d.vz
        );
        const sc = d.scale * (0.15 + 0.85 * hProg);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        heroShards.setMatrixAt(i, dummy.matrix);
      }
      heroShards.instanceMatrix.needsUpdate = true;
    }

    // 更新树顶八角水晶星（4.5s ~ 15.95s，炸裂时隐藏，重组后恢复，心冠点亮时淡出）
    const starIn = smoothstep(4.55, 5.2, t);
    const starDuringScatter = 1.0 - smoothstep(8.8, 9.0, t) + smoothstep(13.2, 13.9, t);
    const starOutForHeart = 1.0 - smoothstep(15.6, 16.05, t);
    const starAlpha = starIn * clamp(starDuringScatter, 0, 1) * starOutForHeart;

    starGroup.visible = starAlpha > 0.01;
    if (starGroup.visible) {
      starGroup.rotation.y = t * 0.9;
      starGroup.rotation.z = Math.sin(t * 1.6) * 0.08;
      const pulse = 1.0 + 0.1 * Math.sin(t * 4.5) + chargeP * 0.4;
      starGroup.scale.setScalar(starAlpha * pulse);
      starMat.opacity = starAlpha * 0.96;
      starFlareMat.opacity = starAlpha * 0.85;
    }

    // 更新蓄力汇聚光束 & 逆流重组光束
    const gatherRaysAmt = smoothstep(11.4, 11.9, t) * (1.0 - smoothstep(13.2, 13.85, t));
    const raysAmt = Math.max(chargeP, gatherRaysAmt * 0.78);
    chargeRays.visible = raysAmt > 0.01;
    rayMat.opacity = raysAmt * 0.62;
    if (chargeRays.visible) {
      const arr = rayGeo.attributes.position.array;
      for (let i = 0; i < rayCount; i++) {
        const s = raySeeds[i];
        const phase = (s.offset + t * 1.6) % 1.0;
        const rOuter = lerp(6.8, 0.7, phase);
        const rInner = Math.max(0.2, rOuter - s.len);
        arr[i * 6] = s.dx * rOuter;
        arr[i * 6 + 1] = s.dy * rOuter + 0.35;
        arr[i * 6 + 2] = s.dz * rOuter;
        arr[i * 6 + 3] = s.dx * rInner;
        arr[i * 6 + 4] = s.dy * rInner + 0.35;
        arr[i * 6 + 5] = s.dz * rInner;
      }
      rayGeo.attributes.position.needsUpdate = true;
    }

    // 蓄力峰值横向炫光（8.1s ~ 9.05s）
    const cfAmt = smoothstep(8.05, 8.78, t) * (1.0 - smoothstep(8.85, 9.12, t));
    chargeFlare.visible = cfAmt > 0.005;
    chargeFlareMat.opacity = cfAmt * 0.95;
    chargeFlare.scale.set(9.5 * (0.4 + cfAmt * 0.8), 2.8 * (0.4 + cfAmt * 0.7), 1);

    // 炸裂双层冲击波环（8.82s ~ 10.65s）
    const sp = rangeProgress(t, 8.82, 10.65);
    const shockOp = smoothstep(0.0, 0.08, sp) * (1.0 - smoothstep(0.45, 1.0, sp));
    shockGroup.visible = shockOp > 0.005;
    if (shockGroup.visible) {
      const r1Scale = 0.6 + easeOutCubic(sp) * 6.8;
      const r2Scale = 0.4 + easeOutCubic(clamp(sp * 1.15 - 0.06, 0, 1)) * 6.2;
      shockRing1.scale.set(r1Scale, r1Scale * 0.84, 1);
      shockRing2.scale.set(r2Scale, r2Scale * 0.88, 1);
      shockGroup.rotation.z = sp * 0.35;
      shockMat1.opacity = shockOp * 0.95;
      shockMat2.opacity = shockOp * 0.72;
    }
  }

  return { group, update };
}
