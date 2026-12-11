import * as THREE from 'three';
import { createCrystalShardGeometry } from '../utils/textures.js';
import { createCrystalMaterial } from '../utils/crystalMaterial.js';
import { createRNG, easeInCubic, rangeProgress, smoothstep } from '../timeline.js';

/**
 * 第一幕（0.0s ~ 1.95s）：穿越星门 crossGate(t)
 * V2 升级：
 * - 半透明 Fresnel 菲涅尔粉水晶星环 + 银白冰霜装甲高光弧片
 * - 每层星环附带柔和粉色星云气旋光晕带（与原视频 f_01.png 一致）
 * - 六棱双尖锥粉水晶尖刺簇 + 中心切面粉钻晶核
 */
export function createPortalScene(flareTex, glowTex) {
  const group = new THREE.Group();
  const rand = createRNG(2002);

  // 半透明 Fresnel 冰晶环材质
  const ringMat = createCrystalMaterial({
    deepColor: 0x3b0824,
    midColor: 0xc95290,
    rimColor: 0xffcce8,
    opacity: 0.92,
    fresnelPower: 2.3,
    fresnelStrength: 1.08,
    specularStrength: 1.55,
  });

  // 银白冰霜反光弧段材质
  const silverArcMat = createCrystalMaterial({
    deepColor: 0x9c4876,
    midColor: 0xf7d2e6,
    rimColor: 0xffffff,
    opacity: 0.95,
    fresnelPower: 1.8,
    fresnelStrength: 1.45,
    specularStrength: 2.0,
  });

  // 环上附着的六棱粉水晶尖刺
  const spikeGeo = createCrystalShardGeometry(0.085, 0.52, 6);
  const spikeMat = createCrystalMaterial({
    deepColor: 0x6e1546,
    midColor: 0xeb84bc,
    rimColor: 0xffe4f3,
    opacity: 0.94,
    fresnelPower: 2.2,
    fresnelStrength: 1.25,
    specularStrength: 1.5,
    frostTip: 0.45,
    instanced: true,
  });

  // 环绕星环的柔和星云气雾光带（Shader 圆环面）
  function createRingNebulaWisp(radius, width) {
    const geo = new THREE.RingGeometry(radius - width, radius + width, 96, 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uInner: { value: radius - width },
        uOuter: { value: radius + width },
        uOpacity: { value: 0.52 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vPos;
        void main() {
          vPos = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uInner;
        uniform float uOuter;
        uniform float uOpacity;
        varying vec2 vPos;

        void main() {
          float r = length(vPos);
          float mid = 0.5 * (uInner + uOuter);
          float halfW = 0.5 * (uOuter - uInner);
          float radial = exp(-pow((r - mid) / (halfW * 0.52), 2.0));

          float ang = atan(vPos.y, vPos.x);
          float wisp = 0.55 + 0.45 * sin(ang * 3.0 - uTime * 1.4 + sin(ang * 5.0 + r * 2.0));
          vec3 col = mix(vec3(0.45, 0.08, 0.28), vec3(0.96, 0.48, 0.76), radial * wisp);
          gl_FragColor = vec4(col, radial * wisp * uOpacity);
        }
      `,
    });
    return { mesh: new THREE.Mesh(geo, mat), mat };
  }

  const thinHaloMat = new THREE.MeshBasicMaterial({
    color: 0xffa8d6,
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const ringConfigs = [
    { radius: 4.95, tube: 0.115, tiltX: 0.90, tiltY: -0.18, tiltZ: 0.12, speed: 0.36, spikes: 40, zOff: 0.6 },
    { radius: 3.78, tube: 0.095, tiltX: 0.85, tiltY: 0.14, tiltZ: -0.08, speed: -0.48, spikes: 30, zOff: -0.25 },
    { radius: 2.72, tube: 0.072, tiltX: 0.78, tiltY: -0.10, tiltZ: 0.22, speed: 0.60, spikes: 22, zOff: -1.0 },
  ];

  const ringGroups = [];
  const wispMats = [];
  const dummy = new THREE.Object3D();

  ringConfigs.forEach((cfg) => {
    const rg = new THREE.Group();
    rg.position.z = cfg.zOff;
    rg.rotation.set(cfg.tiltX, cfg.tiltY, cfg.tiltZ);

    // 星云柔光气雾环
    const wisp = createRingNebulaWisp(cfg.radius, cfg.tube * 6.5);
    rg.add(wisp.mesh);
    wispMats.push(wisp.mat);

    // 主分段冰晶弧 + 副细轨
    const segs = 6;
    for (let s = 0; s < segs; s++) {
      const gap = 0.085;
      const arc = (Math.PI * 2) / segs - gap;
      const torusGeo = new THREE.TorusGeometry(cfg.radius, cfg.tube, 10, 32, arc);
      const mesh = new THREE.Mesh(torusGeo, ringMat);
      mesh.rotation.z = (s * Math.PI * 2) / segs;
      rg.add(mesh);

      if (s % 2 === 0) {
        const hiGeo = new THREE.TorusGeometry(cfg.radius + cfg.tube * 0.42, cfg.tube * 0.52, 8, 20, arc * 0.42);
        const hiMesh = new THREE.Mesh(hiGeo, silverArcMat);
        hiMesh.rotation.z = (s * Math.PI * 2) / segs + arc * 0.16;
        rg.add(hiMesh);
      }
    }

    const halo1 = new THREE.Mesh(new THREE.TorusGeometry(cfg.radius * 1.045, 0.018, 6, 110), thinHaloMat);
    const halo2 = new THREE.Mesh(new THREE.TorusGeometry(cfg.radius * 0.955, 0.014, 6, 110), thinHaloMat);
    rg.add(halo1, halo2);

    // 顺着圆环切线斜刺而出的冰晶簇
    const spikes = new THREE.InstancedMesh(spikeGeo, spikeMat, cfg.spikes);
    for (let i = 0; i < cfg.spikes; i++) {
      const ang = (i / cfg.spikes) * Math.PI * 2 + (rand() - 0.5) * 0.16;
      const rJitter = cfg.radius + (rand() - 0.42) * 0.34;
      const zJitter = (rand() - 0.5) * 0.26;
      dummy.position.set(Math.cos(ang) * rJitter, Math.sin(ang) * rJitter, zJitter);
      dummy.rotation.set(
        (rand() - 0.5) * 0.65,
        (rand() - 0.5) * 0.65,
        ang + Math.PI * 0.36 + (rand() - 0.5) * 0.5
      );
      const sc = 0.6 + rand() * 0.95;
      dummy.scale.set(sc * 0.85, sc * 1.25, sc * 0.85);
      dummy.updateMatrix();
      spikes.setMatrixAt(i, dummy.matrix);
    }
    spikes.instanceMatrix.needsUpdate = true;
    rg.add(spikes);

    group.add(rg);
    ringGroups.push({ group: rg, cfg });
  });

  // 中心六棱双尖粉钻晶核
  const coreGeo = createCrystalShardGeometry(0.24, 1.38, 6);
  const coreMat = createCrystalMaterial({
    deepColor: 0x8a1c56,
    midColor: 0xf7a4d0,
    rimColor: 0xffffff,
    opacity: 0.96,
    fresnelPower: 1.9,
    fresnelStrength: 1.5,
    specularStrength: 2.1,
    frostTip: 0.5,
  });
  const coreCrystal = new THREE.Mesh(coreGeo, coreMat);
  group.add(coreCrystal);

  const coreFlareMat = new THREE.SpriteMaterial({
    map: flareTex,
    color: 0xffd4eb,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreFlare = new THREE.Sprite(coreFlareMat);
  coreFlare.scale.set(3.2, 1.25, 1);
  group.add(coreFlare);

  const orbiterMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const orbiter = new THREE.Sprite(orbiterMat);
  orbiter.scale.set(0.38, 0.38, 1);
  group.add(orbiter);

  // 星环周围的闪烁星尘
  const dustCount = 320;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const a = rand() * Math.PI * 2;
    const r = 2.0 + rand() * 3.4;
    dustPos[i * 3] = Math.cos(a) * r;
    dustPos[i * 3 + 1] = Math.sin(a) * r * 0.65;
    dustPos[i * 3 + 2] = (rand() - 0.5) * 2.8;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    map: glowTex,
    color: 0xffcce6,
    size: 0.13,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  group.add(new THREE.Points(dustGeo, dustMat));

  function update(t) {
    const visible = t < 2.0;
    group.visible = visible;
    if (!visible) return;

    const rush = easeInCubic(rangeProgress(t, 0.25, 1.85));
    group.position.z = rush * 14.5;
    const fadeOut = 1.0 - smoothstep(1.42, 1.9, t);

    ringGroups.forEach(({ group: rg, cfg }) => {
      rg.rotation.z = cfg.tiltZ + t * cfg.speed;
      rg.rotation.x = cfg.tiltX + Math.sin(t * 0.9) * 0.035;
    });

    wispMats.forEach((m) => {
      m.uniforms.uTime.value = t;
      m.uniforms.uOpacity.value = 0.28 * fadeOut;
    });

    coreCrystal.rotation.y = t * 1.45;
    coreCrystal.rotation.z = Math.sin(t * 1.2) * 0.06;
    const coreFade = 1.0 - smoothstep(1.35, 1.72, t);
    coreCrystal.visible = coreFade > 0.01;
    coreMat.uniforms.uOpacity.value = coreFade * 0.96;

    const pulse = 1.0 + 0.14 * Math.sin(t * 5.2);
    coreFlare.scale.set(3.2 * pulse, 1.25 * pulse, 1);
    coreFlareMat.opacity = coreFade * 0.78;

    orbiter.position.set(0.32 * Math.cos(t * 2.4), -0.04 + 0.16 * Math.sin(t * 2.4), 0.25);
    orbiterMat.opacity = coreFade * 0.92;

    ringMat.uniforms.uOpacity.value = 0.92 * fadeOut;
    silverArcMat.uniforms.uOpacity.value = 0.95 * fadeOut;
    spikeMat.uniforms.uOpacity.value = 0.94 * fadeOut;
    thinHaloMat.opacity = 0.52 * fadeOut;
    dustMat.opacity = 0.82 * fadeOut;
  }

  return { group, update };
}
