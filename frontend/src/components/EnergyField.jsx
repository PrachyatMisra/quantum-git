import React, { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { AdditiveBlending, BackSide, Color, FrontSide, Matrix4, Vector3 } from 'three'

/* ──────────────────────────────────────────────────────────────
   EnergyField — Volumetric Raymarched Nebula Sphere
   
   Renders a wispy, nebula‑like glowing orb identical to the
   _nonfigurativ_ aesthetic: translucent plasma with swirling
   interior structure, soft glow edges, and organic noise.
   
   Technique: A sphere mesh with a raymarching fragment shader
   that steps through the sphere volume, sampling 3D FBM noise
   to accumulate density → color + alpha.
   
   NOTE: Uses `uInvModel` uniform instead of `inverse()` for
   WebGL 1 (GLSL 100) compatibility.
   ────────────────────────────────────────────────────────────── */

const vertexShader = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`

const fragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec3  uColor1;      // primary color (bright)
  uniform vec3  uColor2;      // secondary color (deep)
  uniform float uDensity;     // overall density
  uniform float uSpeed;       // animation speed
  uniform float uNoiseScale;  // noise frequency
  uniform float uRadius;      // sphere radius in object space
  uniform float uOpacity;
  uniform vec3  uCameraPos;
  uniform mat4  uInvModel;    // inverse of modelMatrix (computed in JS)
  
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  
  // ── 3D noise ───────────────────────────────────────────────
  vec3 mod289_3(vec3 x) { return x - floor(x * (1.0/289.0)) * 289.0; }
  vec4 mod289_4(vec4 x) { return x - floor(x * (1.0/289.0)) * 289.0; }
  vec4 perm(vec4 x)     { return mod289_4(((x * 34.0) + 1.0) * x); }
  
  float noise3(vec3 p) {
    vec3 a  = floor(p);
    vec3 d  = p - a;
    d = d * d * (3.0 - 2.0 * d);
    vec4 b  = a.xxyy + vec4(0.0, 1.0, 0.0, 1.0);
    vec4 k1 = perm(b.xyxy);
    vec4 k2 = perm(k1.xyxy + b.zzww);
    vec4 c  = k2 + a.zzzz;
    vec4 k3 = perm(c);
    vec4 k4 = perm(c + 1.0);
    vec4 o1 = fract(k3 * (1.0/41.0));
    vec4 o2 = fract(k4 * (1.0/41.0));
    vec4 o3 = o2 * d.z + o1 * (1.0 - d.z);
    vec2 o4 = o3.yw * d.x + o3.xz * (1.0 - d.x);
    return   o4.y * d.y + o4.x * (1.0 - d.y);
  }
  
  // FBM — 4 octaves
  float fbm(vec3 p) {
    float f = 0.0;
    f += 0.5000 * noise3(p); p *= 2.02;
    f += 0.2500 * noise3(p); p *= 2.03;
    f += 0.1250 * noise3(p); p *= 2.01;
    f += 0.0625 * noise3(p);
    return f / 0.9375;
  }
  
  void main() {
    // ray from camera through this fragment
    vec3 rayDir = normalize(vWorldPos - uCameraPos);
    
    // transform to object space using the pre-computed inverse matrix
    vec3 localCam = (uInvModel * vec4(uCameraPos, 1.0)).xyz;
    vec3 localDir = normalize((uInvModel * vec4(rayDir, 0.0)).xyz);
    
    // ray‑sphere intersection in object space
    float b = dot(localCam, localDir);
    float c = dot(localCam, localCam) - uRadius * uRadius;
    float disc = b * b - c;
    if (disc < 0.0) discard;
    
    float sqrtDisc = sqrt(disc);
    float tNear = max(0.0, -b - sqrtDisc);
    float tFar  = -b + sqrtDisc;
    if (tFar < 0.0) discard;
    
    // ── raymarch through the sphere volume ───────────────────
    int   STEPS = 36;
    float stepSize = (tFar - tNear) / float(STEPS);
    
    vec3  accColor = vec3(0.0);
    float accAlpha = 0.0;
    float t = tNear;
    
    for (int i = 0; i < 36; i++) {
      vec3 samplePos = localCam + localDir * t;
      float dist = length(samplePos);
      
      // normalised distance from center (0 = center, 1 = edge)
      float normDist = dist / uRadius;
      
      if (normDist < 1.0) {
        // swirling noise coordinates
        vec3 noiseCoord = samplePos * uNoiseScale + vec3(
          uTime * uSpeed * 0.15,
          uTime * uSpeed * 0.12,
          uTime * uSpeed * -0.1
        );
        
        // rotation for swirl effect
        float angle = uTime * uSpeed * 0.25;
        float cs = cos(angle);
        float sn = sin(angle);
        noiseCoord.xz = mat2(cs, -sn, sn, cs) * noiseCoord.xz;
        
        float n = fbm(noiseCoord);
        
        // density: denser toward center, wispy at edges
        float edgeFade = 1.0 - smoothstep(0.2, 0.95, normDist);
        float density = n * edgeFade * uDensity;
        
        // swirling structure enhancement
        float swirl = fbm(noiseCoord * 1.5 + vec3(0.0, uTime * uSpeed * 0.08, 0.0));
        density *= 0.62 + swirl * 0.58;
        
        // color: inner bright → outer deep
        float colorMix = n * 0.7 + normDist * 0.3; // Favor noise for color mix
        vec3 sampleColor = mix(uColor1 * 1.2, uColor2, colorMix);
        
        // hot core glow - significantly reduced to see wisps
        float coreGlow = exp(-normDist * 4.0) * 0.4;
        sampleColor += uColor1 * coreGlow;
        
        // front‑to‑back compositing
        float sampleAlpha = clamp(density * stepSize * 2.6, 0.0, 1.0);
        accColor += sampleColor * sampleAlpha * (1.0 - accAlpha);
        accAlpha += sampleAlpha * (1.0 - accAlpha);
      }
      
      t += stepSize;
      if (accAlpha > 0.96) break;
    }
    
    // fresnel edge glow
    vec3 viewDir = normalize(uCameraPos - vWorldPos);
    float fresnel = pow(1.0 - max(0.0, dot(viewDir, vNormal)), 2.2);
    accColor += uColor1 * fresnel * 0.5 * (1.0 - accAlpha);
    accAlpha += fresnel * 0.35 * (1.0 - accAlpha);
    
    if (accAlpha < 0.001) discard;
    
    gl_FragColor = vec4(accColor, accAlpha * uOpacity);
  }
`

const _invModelMatrix = new Matrix4()
const _targetPos = new Vector3()

export default function EnergyField({
  center = [0, 0, 0],
  coreColor = [0.35, 0.92, 0.62],
  shellColor = [0.15, 0.45, 0.3],
  strength = 0.6,
  radius = 3.0,
  density = 2.8,
  speed = 1.0,
  noiseScale = 1.8,
  opacity = 1.0,
  lowCostMode = false,
  children,
}) {
  const groupRef = useRef(null)
  const meshRef = useRef(null)
  const coreRef = useRef(null)
  const auraRef = useRef(null)
  const veilRef = useRef(null)
  const coronaRef = useRef(null)
  const wispRef = useRef(null)
  const { camera } = useThree()

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uColor1: { value: new Color(coreColor[0], coreColor[1], coreColor[2]) },
      uColor2: { value: new Color(shellColor[0], shellColor[1], shellColor[2]) },
      uDensity: { value: density },
      uSpeed: { value: speed },
      uNoiseScale: { value: noiseScale },
      uRadius: { value: 1.0 },
      uOpacity: { value: opacity },
      uCameraPos: { value: new Vector3() },
      uInvModel: { value: new Matrix4() },
    }),
    [] // eslint-disable-line react-hooks/exhaustive-deps
  )

  useFrame((state) => {
    if (groupRef.current) {
      const tx = center[0] || 0
      const ty = center[1] || 0
      const tz = center[2] || 0
      _targetPos.set(tx, ty, tz)
      groupRef.current.position.lerp(_targetPos, 0.14)
    }

    if (!meshRef.current) return
    const mat = meshRef.current.material

    if (mat.uniforms) {
      const u = mat.uniforms
      u.uTime.value = state.clock.elapsedTime
      u.uColor1.value.setRGB(coreColor[0], coreColor[1], coreColor[2])
      u.uColor2.value.setRGB(shellColor[0], shellColor[1], shellColor[2])
      u.uDensity.value = density * strength
      u.uSpeed.value = speed
      u.uOpacity.value = opacity
      u.uCameraPos.value.copy(camera.position)

      // compute inverse model matrix on CPU and pass as uniform
      _invModelMatrix.copy(meshRef.current.matrixWorld).invert()
      u.uInvModel.value.copy(_invModelMatrix)
    } else {
      mat.color.setRGB(coreColor[0], coreColor[1], coreColor[2])
      mat.emissive.setRGB(coreColor[0], coreColor[1], coreColor[2])
      mat.opacity = Math.min(0.92, opacity)
      mat.emissiveIntensity = 0.42 + strength * 0.24 + Math.sin(state.clock.elapsedTime * 1.1) * 0.04
    }

    if (coreRef.current) {
      const coreMat = coreRef.current.material
      const glow = 0.35 + Math.sin(state.clock.elapsedTime * 1.25) * 0.08 + strength * 0.28
      coreMat.emissiveIntensity = glow
      coreMat.opacity = 0.28 + strength * 0.18
    }

    if (auraRef.current) {
      const auraMat = auraRef.current.material
      auraMat.opacity = 0.1 + strength * 0.09 + Math.sin(state.clock.elapsedTime * 0.8) * 0.03
    }

    if (veilRef.current) {
      veilRef.current.rotation.y = state.clock.elapsedTime * 0.22
      veilRef.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.3) * 0.3
      veilRef.current.material.opacity = 0.05 + strength * 0.08 + Math.sin(state.clock.elapsedTime * 1.6) * 0.02
    }

    if (coronaRef.current) {
      coronaRef.current.rotation.x = Math.PI / 2 + Math.sin(state.clock.elapsedTime * 0.35) * 0.15
      coronaRef.current.rotation.z = state.clock.elapsedTime * 0.18
      coronaRef.current.material.opacity = 0.12 + strength * 0.1 + Math.sin(state.clock.elapsedTime * 1.2) * 0.04
    }

    if (wispRef.current) {
      wispRef.current.rotation.y = -state.clock.elapsedTime * 0.32
      wispRef.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.5) * 0.4
      wispRef.current.material.opacity = 0.08 + strength * 0.06 + Math.cos(state.clock.elapsedTime * 1.8) * 0.03
    }
  })

  return (
    <group ref={groupRef} position={center}>
      <mesh ref={auraRef} scale={[radius * 1.15, radius * 1.15, radius * 1.15]}>
        <sphereGeometry args={[1, 36, 36]} />
        <meshBasicMaterial
          color={new Color(coreColor[0], coreColor[1], coreColor[2])}
          transparent
          opacity={0.16}
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
          side={BackSide}
        />
      </mesh>

      <mesh ref={meshRef} scale={[radius, radius, radius]}>
        <sphereGeometry args={lowCostMode ? [1, 26, 26] : [1, 48, 48]} />
        {lowCostMode ? (
          <meshStandardMaterial
            color={new Color(coreColor[0], coreColor[1], coreColor[2])}
            emissive={new Color(coreColor[0], coreColor[1], coreColor[2])}
            emissiveIntensity={0.45 + strength * 0.2}
            roughness={0.32}
            metalness={0.05}
            transparent
            opacity={Math.min(0.92, opacity)}
            depthWrite={false}
          />
        ) : (
          <shaderMaterial
            vertexShader={vertexShader}
            fragmentShader={fragmentShader}
            uniforms={uniforms}
            transparent
            depthWrite={false}
            side={FrontSide}
          />
        )}
      </mesh>

      <mesh ref={coreRef} scale={[radius * 0.24, radius * 0.24, radius * 0.24]}>
        <sphereGeometry args={[1, 24, 24]} />
        <meshPhysicalMaterial
          color={new Color(coreColor[0], coreColor[1], coreColor[2])}
          emissive={new Color(coreColor[0], coreColor[1], coreColor[2])}
          emissiveIntensity={0.42}
          transparent
          opacity={0.38}
          transmission={0.25}
          roughness={0.25}
          metalness={0.05}
          clearcoat={0.65}
          clearcoatRoughness={0.2}
          depthWrite={false}
        />
      </mesh>

      {!lowCostMode && (
        <mesh ref={veilRef} scale={[radius * 0.86, radius * 0.86, radius * 0.86]}>
          <icosahedronGeometry args={[1, 3]} />
          <meshBasicMaterial
            color={new Color(coreColor[0], coreColor[1], coreColor[2])}
            transparent
            opacity={0.1}
            wireframe
            toneMapped={false}
            blending={AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* ── outer corona ring ── */}
      {!lowCostMode && (
        <mesh ref={coronaRef}>
          <torusGeometry args={[radius * 1.25, radius * 0.035, 12, 64]} />
          <meshBasicMaterial
            color={new Color(coreColor[0], coreColor[1], coreColor[2])}
            transparent
            opacity={0.15}
            blending={AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      )}

      {/* ── secondary wisp shell ── */}
      {!lowCostMode && (
        <mesh ref={wispRef} scale={[radius * 0.62, radius * 0.62, radius * 0.62]}>
          <sphereGeometry args={[1, 20, 20]} />
          <meshBasicMaterial
            color={new Color(
              Math.min(1, coreColor[0] + 0.15),
              Math.min(1, coreColor[1] + 0.08),
              Math.min(1, coreColor[2] + 0.12),
            )}
            transparent
            opacity={0.1}
            wireframe
            toneMapped={false}
            blending={AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {children}
    </group>
  )
}
