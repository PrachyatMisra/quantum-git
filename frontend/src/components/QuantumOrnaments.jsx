import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, CatmullRomCurve3, Color, DoubleSide, MathUtils, TubeGeometry, Vector3 } from 'three'

function buildArc(seed, radius) {
  const r = radius * (0.58 + seed * 0.36)
  const p1 = new Vector3(Math.sin(seed * 12.1) * r, Math.cos(seed * 5.7) * r, Math.sin(seed * 8.2) * r)
  const p2 = new Vector3(Math.sin(seed * 15.4 + 1.2) * r, Math.cos(seed * 9.9 + 0.4) * r, Math.sin(seed * 6.8 + 0.8) * r)
  const m = p1.clone().add(p2).multiplyScalar(0.5)
  m.y += radius * (0.12 + seed * 0.18)

  const curve = new CatmullRomCurve3([p1, m, p2])
  return new TubeGeometry(curve, 22, Math.max(0.008, radius * 0.012), 10, false)
}

export default function QuantumOrnaments({ color = [0.35, 0.92, 0.62], radius = 2.4, strength = 0.7, lowCostMode = false }) {
  const layerRef = useRef(null)
  const arcGroupRef = useRef(null)
  const arcRefs = useRef([])

  const arcGeometries = useMemo(() => {
    const count = lowCostMode ? 3 : 6
    return Array.from({ length: count }, (_, i) => buildArc((i + 1) / (count + 2), radius))
  }, [radius, lowCostMode])

  const c = useMemo(() => new Color(color[0], color[1], color[2]), [color])

  useFrame((state) => {
    const t = state.clock.elapsedTime
    if (layerRef.current) {
      const breathe = 1 + Math.sin(t * 0.92) * (0.04 + strength * 0.03)
      layerRef.current.rotation.y = t * (0.12 + strength * 0.03)
      layerRef.current.rotation.x = Math.sin(t * 0.24) * (0.15 + strength * 0.08)
      layerRef.current.scale.setScalar(breathe)
    }
    if (arcGroupRef.current) {
      arcGroupRef.current.rotation.y = -t * (0.22 + strength * 0.06)
      arcGroupRef.current.rotation.z = Math.sin(t * 0.18) * (0.22 + strength * 0.1)
    }

    for (let i = 0; i < arcRefs.current.length; i++) {
      const m = arcRefs.current[i]
      if (!m) continue
      const pulse = Math.sin(t * (1.5 + i * 0.18) + i * 0.8)
      m.material.opacity = MathUtils.clamp(0.11 + strength * 0.16 + pulse * 0.05, 0.08, 0.42)
      m.rotation.y += 0.002 + i * 0.0004
    }
  })

  return (
    <group>
      <group ref={layerRef}>
        <mesh scale={[radius * 0.95, radius * 0.95, radius * 0.95]}>
          <sphereGeometry args={[1, lowCostMode ? 16 : 26, lowCostMode ? 16 : 26]} />
          <meshBasicMaterial
            color={c}
            transparent
            opacity={MathUtils.clamp(0.06 + strength * 0.08, 0.05, 0.22)}
            blending={AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
            side={DoubleSide}
          />
        </mesh>

        <mesh scale={[radius * 1.12, radius * 1.12, radius * 1.12]} rotation={[0.7, 0.3, 0.2]}>
          <sphereGeometry args={[1, lowCostMode ? 14 : 22, lowCostMode ? 14 : 22]} />
          <meshBasicMaterial
            color={c}
            transparent
            opacity={MathUtils.clamp(0.035 + strength * 0.05, 0.03, 0.14)}
            blending={AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
            side={DoubleSide}
          />
        </mesh>
      </group>

      <group ref={arcGroupRef}>
        {arcGeometries.map((geo, idx) => (
          <mesh
            key={`arc-${idx}`}
            ref={(node) => {
              arcRefs.current[idx] = node
            }}
            geometry={geo}
            rotation={[idx * 0.37, idx * 0.52, idx * 0.21]}
          >
            <meshBasicMaterial
              color={c}
              transparent
              opacity={MathUtils.clamp(0.14 + strength * 0.12, 0.1, 0.32)}
              blending={AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>
    </group>
  )
}
