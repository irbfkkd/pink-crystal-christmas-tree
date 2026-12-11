import * as THREE from 'three';

/**
 * 纯代码 Canvas 生成的高品质粒子、星芒、花瓣与柔雾贴图（零外部素材）
 */

export function createGlowTexture(size = 128, innerStop = 0.07, midStop = 0.32) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(innerStop, 'rgba(255, 244, 250, 0.94)');
  grad.addColorStop(midStop, 'rgba(255, 168, 214, 0.36)');
  grad.addColorStop(0.68, 'rgba(185, 48, 122, 0.08)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * 柔和的体积雾贴图（用于树心暖粉体积光与散射星云核心）
 */
export function createMistTexture(size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 210, 234, 0.55)');
  grad.addColorStop(0.35, 'rgba(235, 110, 175, 0.28)');
  grad.addColorStop(0.7, 'rgba(150, 32, 98, 0.07)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * 前景景深虚化的微倾椭圆雪花/花瓣贴图（营造电影级镜头纵深）
 */
export function createBokehPetalTexture(size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;

  ctx.save();
  ctx.translate(half, half);
  ctx.rotate(-0.38);
  ctx.scale(1.0, 0.64);

  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, half * 0.92);
  grad.addColorStop(0.0, 'rgba(255, 245, 250, 0.72)');
  grad.addColorStop(0.45, 'rgba(255, 200, 228, 0.48)');
  grad.addColorStop(0.78, 'rgba(245, 145, 198, 0.16)');
  grad.addColorStop(1.0, 'rgba(245, 145, 198, 0.0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, half * 0.92, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * 四角十字晶芒贴图（用于树枝尖端的璀璨星光灯珠）
 */
export function createSparkleTexture(size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;

  const core = ctx.createRadialGradient(half, half, 0, half, half, half * 0.65);
  core.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  core.addColorStop(0.16, 'rgba(255, 232, 245, 0.88)');
  core.addColorStop(0.48, 'rgba(255, 145, 202, 0.22)');
  core.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  // 十字星芒
  for (let r = 0; r < 2; r++) {
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(r * Math.PI * 0.5);
    const ray = ctx.createLinearGradient(-half, 0, half, 0);
    ray.addColorStop(0.0, 'rgba(255, 180, 220, 0)');
    ray.addColorStop(0.38, 'rgba(255, 225, 242, 0.38)');
    ray.addColorStop(0.5, 'rgba(255, 255, 255, 0.95)');
    ray.addColorStop(0.62, 'rgba(255, 225, 242, 0.38)');
    ray.addColorStop(1.0, 'rgba(255, 180, 220, 0)');
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.ellipse(0, 0, half * 0.95, size * 0.022, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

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
 * 构建带六棱柱中段与双尖锥的真实冰晶几何体（切面层次远比单八面体丰富）
 */
export function createCrystalShardGeometry(radius = 0.18, length = 1.0, sides = 6) {
  const positions = [];
  const uvs = [];
  const halfL = length * 0.5;
  const waistL = length * 0.18;

  const topTip = [0, halfL, 0];
  const botTip = [0, -halfL, 0];
  const upperRing = [];
  const lowerRing = [];

  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    // 略扁的横截面，更像天然粉水晶棱柱
    const rx = Math.cos(a) * radius * 1.15;
    const rz = Math.sin(a) * radius * 0.72;
    upperRing.push([rx * 0.92, waistL, rz * 0.92]);
    lowerRing.push([rx, -waistL, rz]);
  }

  function pushTri(a, b, c, ua, ub, uc) {
    positions.push(...a, ...b, ...c);
    uvs.push(...ua, ...ub, ...uc);
  }

  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    const u0 = upperRing[i];
    const u1 = upperRing[next];
    const l0 = lowerRing[i];
    const l1 = lowerRing[next];

    // 上尖锥切面
    pushTri(u0, u1, topTip, [0, 0.65], [1, 0.65], [0.5, 1.0]);
    // 中段六棱柱两三角
    pushTri(l0, l1, u1, [0, 0.35], [1, 0.35], [1, 0.65]);
    pushTri(l0, u1, u0, [0, 0.35], [1, 0.65], [0, 0.65]);
    // 下尖锥切面
    pushTri(botTip, l1, l0, [0.5, 0.0], [1, 0.35], [0, 0.35]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * 构建真实 3D 羽状松枝簇几何体（1 根微弯主枝 + 两侧 5 对斜展立体针叶）
 * 写入深度缓冲后不仅让树边缘呈现原视频真实的松针分叉剪影，还能自然遮挡树背后的光带！
 */
export function createPineSprigGeometry() {
  const positions = [];
  const normals = [];
  const uvs = [];

  function addBlade(ox, oy, oz, dx, dy, dz, width, thickness) {
    const len = Math.hypot(dx, dy, dz) || 1;
    const ux = dx / len, uy = dy / len, uz = dz / len;
    // 构造两个正交侧向向量，形成有立体棱面的四棱针叶
    let sx = -uz, sy = 0, sz = ux;
    const sLen = Math.hypot(sx, sy, sz) || 1;
    sx = (sx / sLen) * width;
    sz = (sz / sLen) * width;

    const tx = uy * (sz / width) * thickness;
    const ty = (uz * (sx / width) - ux * (sz / width)) * thickness;
    const tz = -uy * (sx / width) * thickness;

    const base = [ox, oy, oz];
    const tip = [ox + dx, oy + dy, oz + dz];
    const mid = [ox + dx * 0.32, oy + dy * 0.32, oz + dz * 0.32];

    const pL = [mid[0] - sx, mid[1] - sy, mid[2] - sz];
    const pR = [mid[0] + sx, mid[1] + sy, mid[2] + sz];
    const pU = [mid[0] + tx, mid[1] + ty, mid[2] + tz];
    const pD = [mid[0] - tx, mid[1] - ty, mid[2] - tz];

    function tri(a, b, c, ua, ub, uc) {
      positions.push(...a, ...b, ...c);
      uvs.push(...ua, ...ub, ...uc);
      const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
      const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
      let nx = aby * acz - abz * acy;
      let ny = abz * acx - abx * acz;
      let nz = abx * acy - aby * acx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    }

    // 上半四棱面 + 下半四棱面
    tri(base, pR, pU, [0.5, 0], [1, 0.35], [0.5, 0.35]);
    tri(base, pU, pL, [0.5, 0], [0.5, 0.35], [0, 0.35]);
    tri(pR, tip, pU, [1, 0.35], [0.5, 1], [0.5, 0.35]);
    tri(pU, tip, pL, [0.5, 0.35], [0.5, 1], [0, 0.35]);

    tri(base, pD, pR, [0.5, 0], [0.5, 0.35], [1, 0.35]);
    tri(base, pL, pD, [0.5, 0], [0, 0.35], [0.5, 0.35]);
    tri(pD, tip, pR, [0.5, 0.35], [0.5, 1], [1, 0.35]);
    tri(pL, tip, pD, [0, 0.35], [0.5, 1], [0.5, 0.35]);
  }

  // 主中轴松针（沿 +Z 向外伸展并微垂）
  addBlade(0, 0, 0, 0, -0.05, 0.52, 0.022, 0.016);

  // 两侧 5 对羽状分叉细松针 + 仰角副针
  const pairs = 5;
  for (let i = 0; i < pairs; i++) {
    const t = 0.16 + (i / (pairs - 1)) * 0.66;
    const oz = t * 0.44;
    const oy = -0.04 * t;
    const nLen = (0.24 - t * 0.09);
    const spread = 0.13 - t * 0.04;
    addBlade(0, oy, oz, spread, 0.03, nLen, 0.014, 0.011);
    addBlade(0, oy, oz, -spread, 0.03, nLen, 0.014, 0.011);
    if (i % 2 === 0) {
      addBlade(0, oy, oz, spread * 0.45, 0.085, nLen * 0.9, 0.013, 0.010);
      addBlade(0, oy, oz, -spread * 0.45, -0.06, nLen * 0.85, 0.013, 0.010);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

