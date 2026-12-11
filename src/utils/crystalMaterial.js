import * as THREE from 'three';

/**
 * 自定义半透明粉水晶 GLSL 材质（支持普通 Mesh 与 InstancedMesh）
 * 特性：
 * - 内部深玫瑰色 -> 表层樱花粉半透明体积过渡
 * - 强烈 Fresnel 菲涅尔边缘冰霜白粉高光（营造玻璃/冰晶通透边缘）
 * - 双光源切面镜面反射闪光（旋转时每个切面都有真实水晶火彩）
 * - 可选“枝尖凝霜”渐变与“光带局部照亮”动态高光
 */
export function createCrystalMaterial({
  deepColor = 0x6b1442,
  midColor = 0xe87ab5,
  rimColor = 0xfff0f8,
  opacity = 0.88,
  fresnelPower = 2.4,
  fresnelStrength = 1.15,
  specularStrength = 1.35,
  frostTip = 0.0,
  instanced = false,
  depthWrite = true,
  blending = THREE.NormalBlending,
} = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite,
    blending,
    uniforms: {
      uDeepColor: { value: new THREE.Color(deepColor) },
      uMidColor: { value: new THREE.Color(midColor) },
      uRimColor: { value: new THREE.Color(rimColor) },
      uOpacity: { value: opacity },
      uFresnelPower: { value: fresnelPower },
      uFresnelStrength: { value: fresnelStrength },
      uSpecStrength: { value: specularStrength },
      uFrostTip: { value: frostTip },
      uCharge: { value: 0.0 },
      uRibbonY: { value: -99.0 },
      uRibbonBoost: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      varying vec3 vInstColor;

      void main() {
        vUv = uv;
        vec4 localPos = vec4(position, 1.0);
        vec3 localNormal = normal;

        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
          localNormal = mat3(instanceMatrix) * localNormal;
        #endif

        #ifdef USE_INSTANCING_COLOR
          vInstColor = instanceColor;
        #else
          vInstColor = vec3(1.0);
        #endif

        vec4 worldPos = modelMatrix * localPos;
        vWorldPos = worldPos.xyz;
        vNormalW = normalize(mat3(modelMatrix) * localNormal);

        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uDeepColor;
      uniform vec3 uMidColor;
      uniform vec3 uRimColor;
      uniform float uOpacity;
      uniform float uFresnelPower;
      uniform float uFresnelStrength;
      uniform float uSpecStrength;
      uniform float uFrostTip;
      uniform float uCharge;
      uniform float uRibbonY;
      uniform float uRibbonBoost;

      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      varying vec3 vInstColor;

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // 双面法线兼容
        if (dot(N, V) < 0.0) N = -N;

        // 1. 菲涅尔边缘冰晶透光
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, uFresnelPower);

        // 2. 双方向光漫反射与高锐度水晶切面高光
        vec3 L1 = normalize(vec3(0.55, 0.78, 0.65));
        vec3 L2 = normalize(vec3(-0.65, 0.32, -0.45));
        vec3 H1 = normalize(L1 + V);
        vec3 H2 = normalize(L2 + V);

        float diff1 = max(dot(N, L1), 0.0);
        float diff2 = max(dot(N, L2), 0.0);
        float spec1 = pow(max(dot(N, H1), 0.0), 42.0);
        float spec2 = pow(max(dot(N, H2), 0.0), 24.0) * 0.55;

        // 内部折射伪次表面色彩过渡
        vec3 baseCol = mix(uDeepColor, uMidColor, clamp(diff1 * 0.72 + diff2 * 0.38 + 0.22, 0.0, 1.0));
        baseCol *= (0.82 + 0.26 * vInstColor);

        // 3. 枝梢凝霜：越靠近尖端（vUv.y -> 1）越泛白霜粉光
        float tipMask = smoothstep(0.45, 0.98, vUv.y) * uFrostTip;
        baseCol = mix(baseCol, uRimColor, tipMask * 0.68);

        // 4. 菲涅尔与镜面火彩叠加
        vec3 col = baseCol + uRimColor * fresnel * uFresnelStrength;
        col += vec3(1.0, 0.95, 0.98) * (spec1 + spec2) * uSpecStrength;

        // 5. 光带经过该高度时的局部动态辉映
        if (uRibbonBoost > 0.001) {
          float distY = abs(vWorldPos.y - uRibbonY);
          float bandGlow = exp(-distY * distY * 1.8) * uRibbonBoost;
          col += vec3(1.0, 0.82, 0.94) * bandGlow * 0.65;
        }

        // 6. 蓄力白热化增亮
        col = mix(col, vec3(1.0, 0.95, 0.99) * 1.45, uCharge * 0.75);

        // 边缘比中心更实、中心略通透，呈现半透明冰晶感
        float alpha = uOpacity * clamp(0.58 + fresnel * 0.55 + (spec1 + tipMask) * 0.35, 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    defines: instanced ? { USE_INSTANCING: '' } : {},
  });
}
