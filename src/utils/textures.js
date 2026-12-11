import * as THREE from 'three';

/**
 * 纯代码 Canvas 生成的粒子与光斑贴图（零外部图片素材）
 */

export function createGlowTexture(size = 128, innerStop = 0.08, midStop = 0.35) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(innerStop, 'rgba(255, 240, 248, 0.95)');
  grad.addColorStop(midStop, 'rgba(255, 160, 210, 0.38)');
  grad.addColorStop(0.7, 'rgba(180, 50, 120, 0.08)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createStarFlareTexture(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;

  // 中心柔和光晕
  const core = ctx.createRadialGradient(half, half, 0, half, half, half * 0.45);
  core.addColorStop(0, 'rgba(255, 255, 255, 1)');
  core.addColorStop(0.18, 'rgba(255, 220, 240, 0.85)');
  core.addColorStop(0.5, 'rgba(255, 120, 190, 0.22)');
  core.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  // 水平拉丝光斑（Anamorphic flare）
  const hGrad = ctx.createLinearGradient(0, half, size, half);
  hGrad.addColorStop(0, 'rgba(255, 160, 210, 0)');
  hGrad.addColorStop(0.35, 'rgba(255, 210, 235, 0.35)');
  hGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.95)');
  hGrad.addColorStop(0.65, 'rgba(255, 210, 235, 0.35)');
  hGrad.addColorStop(1, 'rgba(255, 160, 210, 0)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, half - size * 0.012, size, size * 0.024);

  // 垂直细光斑
  const vGrad = ctx.createLinearGradient(half, size * 0.18, half, size * 0.82);
  vGrad.addColorStop(0, 'rgba(255, 160, 210, 0)');
  vGrad.addColorStop(0.5, 'rgba(255, 245, 252, 0.65)');
  vGrad.addColorStop(1, 'rgba(255, 160, 210, 0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(half - size * 0.008, size * 0.18, size * 0.016, size * 0.64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * 构建细长菱形水晶几何体（双锥体，与视频中的粉色碎晶一致）
 */
export function createCrystalShardGeometry(radius = 0.18, length = 1.0) {
  const geo = new THREE.OctahedronGeometry(1, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // 略微扁平化并拉长，形成切面分明的冰晶棱片
    pos.setXYZ(i, x * radius * 1.15, y * length * 0.5, z * radius * 0.65);
  }
  geo.computeVertexNormals();
  return geo;
}
