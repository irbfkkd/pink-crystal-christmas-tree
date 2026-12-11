import * as THREE from 'three';
import { createCrystalShardGeometry } from '../utils/textures.js';
import { createRNG, easeInCubic, rangeProgress, smoothstep } from '../timeline.js';

/**
 * 第一幕（0.0s ~ 1.9s）：穿越星门 crossGate(t)
 * - 3 层倾斜嵌套的粉色水晶星环（带银白高光弧段与外凸水晶尖刺）
 * - 中心垂直拉长的粉色菱形水晶核 + 横向星芒 + 伴星微光
 * - 穿过星环时的径向星际速度线
 */
export function createPortalScene(flareTex, glowTex) {
  const group = new THREE.Group();
  const rand = createRNG(2002);

  // 水晶环材质
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xd96aa5,
    emissive: 0x5c143c,
    emissiveIntensity: 0.62,
    roughness: 0.14,
    metalness: 0.72,
    transparent: true,
    opacity: 0.92,
  });

  const silverArcMat = new THREE.MeshStandardMaterial({
    color: 0xfff0f7,
    emissive: 0xd992ba,
    emissiveIntensity: 0.65,
    roughness: 0.08,
    metalness: 0.88,
    transparent: true,
    opacity: 0.94,
  });

  const thinHaloMat = new THREE.MeshBasicMaterial({
    color: 0xe87ab6,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const spikeGeo = createCrystalShardGeometry(0.09, 0.48);
  const spikeMat = new THREE.MeshStandardMaterial({
    color: 0xeb8ec0,
    emissive: 0x6e1a48,
    emissiveIntensity: 0.48,
    roughness: 0.16,
    metalness: 0.55,
    flatShading: true,
    transparent: true,
    opacity: 0.95,
  });

  const ringConfigs = [
    { radius: 4.9, tube: 0.12, tiltX: 0.92, tiltY: -0.18, tiltZ: 0.12, speed: 0.36, spikes: 32, zOff: 0.6 },
    { radius: 3.75, tube: 0.10, tiltX: 0.86, tiltY: 0.14, tiltZ: -0.08, speed: -0.48, spikes: 24, zOff: -0.25 },
    { radius: 2.75, tube: 0.075, tiltX: 0.78, tiltY: -0.10, tiltZ: 0.22, speed: 0.6, spikes: 18, zOff: -1.0 },
  ];

  const ringGroups = [];
  const dummy = new THREE.Object3D();

  ringConfigs.forEach((cfg) => {
    const rg = new THREE.Group();
    rg.position.z = cfg.zOff;
    rg.rotation.set(cfg.tiltX, cfg.tiltY, cfg.tiltZ);

    // 主分段水晶弧（5~6 段留出细缝，更有机械/水晶碎片拼合感）
    const segs = 6;
    for (let s = 0; s < segs; s++) {
      const gap = 0.09;
      const arc = (Math.PI * 2) / segs - gap;
      const torusGeo = new THREE.TorusGeometry(cfg.radius, cfg.tube, 8, 28, arc);
      const mesh = new THREE.Mesh(torusGeo, ringMat);
      mesh.rotation.z = (s * Math.PI * 2) / segs;
      rg.add(mesh);

      // 局部银白反光弧段
      if (s % 2 === 0) {
        const hiGeo = new THREE.TorusGeometry(cfg.radius + cfg.tube * 0.35, cfg.tube * 0.55, 6, 16, arc * 0.38);
        const hiMesh = new THREE.Mesh(hiGeo, silverArcMat);
        hiMesh.rotation.z = (s * Math.PI * 2) / segs + arc * 0.15;
        rg.add(hiMesh);
      }
    }

    // 细发光光环（内外双线）
    const halo1 = new THREE.Mesh(new THREE.TorusGeometry(cfg.radius * 1.04, 0.025, 6, 96), thinHaloMat);
    const halo2 = new THREE.Mesh(new THREE.TorusGeometry(cfg.radius * 0.96, 0.018, 6, 96), thinHaloMat);
    rg.add(halo1, halo2);

    // 环上附着的粉色水晶尖刺
    const spikes = new THREE.InstancedMesh(spikeGeo, spikeMat, cfg.spikes);
    for (let i = 0; i < cfg.spikes; i++) {
      const ang = (i / cfg.spikes) * Math.PI * 2 + (rand() - 0.5) * 0.18;
      const rJitter = cfg.radius + (rand() - 0.45) * 0.42;
      const zJitter = (rand() - 0.5) * 0.35;
      dummy.position.set(Math.cos(ang) * rJitter, Math.sin(ang) * rJitter, zJitter);
      dummy.rotation.set(
        (rand() - 0.5) * 0.8,
        (rand() - 0.5) * 0.8,
        ang + Math.PI * 0.5 + (rand() - 0.5) * 0.7
      );
      const sc = 0.55 + rand() * 0.95;
      dummy.scale.set(sc * 0.85, sc * 1.15, sc * 0.85);
      dummy.updateMatrix();
      spikes.setMatrixAt(i, dummy.matrix);
    }
    spikes.instanceMatrix.needsUpdate = true;
    rg.add(spikes);

    group.add(rg);
    ringGroups.push({ group: rg, cfg });
  });

  // 中心菱形水晶核
  const coreGeo = createCrystalShardGeometry(0.24, 1.35);
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xf7b2d6,
    emissive: 0x992864,
    emissiveIntensity: 0.65,
    roughness: 0.08,
    metalness: 0.55,
    flatShading: true,
    transparent: true,
    opacity: 0.96,
  });
  const coreCrystal = new THREE.Mesh(coreGeo, coreMat);
  group.add(coreCrystal);

  // 中心横向星芒光晕
  const coreFlareMat = new THREE.SpriteMaterial({
    map: flareTex,
    color: 0xffcce8,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreFlare = new THREE.Sprite(coreFlareMat);
  coreFlare.scale.set(2.8, 1.2, 1);
  group.add(coreFlare);

  // 伴随中心水晶的小亮点
  const orbiterMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const orbiter = new THREE.Sprite(orbiterMat);
  orbiter.scale.set(0.42, 0.42, 1);
  group.add(orbiter);

  // 星环周围的微尘粒子
  const dustCount = 260;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const a = rand() * Math.PI * 2;
    const r = 2.1 + rand() * 3.1;
    dustPos[i * 3] = Math.cos(a) * r;
    dustPos[i * 3 + 1] = Math.sin(a) * r * 0.85;
    dustPos[i * 3 + 2] = (rand() - 0.5) * 3.0;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    map: glowTex,
    color: 0xffc6e3,
    size: 0.14,
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  group.add(dustPoints);

  function update(t) {
    // 0.0 ~ 1.85s 可见
    const visible = t < 2.0;
    group.visible = visible;
    if (!visible) return;

    // 相机穿越星门：星门组整体迎面冲来并逐渐放大
    const rush = easeInCubic(rangeProgress(t, 0.25, 1.85));
    group.position.z = rush * 14.5;
    const fadeOut = 1.0 - smoothstep(1.45, 1.9, t);

    ringGroups.forEach(({ group: rg, cfg }) => {
      rg.rotation.z = cfg.tiltZ + t * cfg.speed;
      rg.rotation.x = cfg.tiltX + Math.sin(t * 0.9) * 0.04;
    });

    coreCrystal.rotation.y = t * 1.4;
    coreCrystal.rotation.z = Math.sin(t * 1.2) * 0.06;
    const coreFade = 1.0 - smoothstep(1.35, 1.72, t);
    coreCrystal.visible = coreFade > 0.01;
    coreMat.opacity = coreFade * 0.96;

    const pulse = 1.0 + 0.15 * Math.sin(t * 5.0);
    coreFlare.scale.set(3.4 * pulse, 2.2 * pulse, 1);
    coreFlareMat.opacity = coreFade * 0.95;

    // 小亮点围绕水晶微动
    orbiter.position.set(0.32 * Math.cos(t * 2.4), -0.05 + 0.18 * Math.sin(t * 2.4), 0.25);
    orbiterMat.opacity = coreFade * 0.9;

    ringMat.opacity = 0.92 * fadeOut;
    silverArcMat.opacity = 0.92 * fadeOut;
    spikeMat.opacity = 0.95 * fadeOut;
    thinHaloMat.opacity = 0.65 * fadeOut;
    dustMat.opacity = 0.8 * fadeOut;
  }

  return { group, update };
}
