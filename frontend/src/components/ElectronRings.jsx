import React, { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, Color } from 'three'

export default function ElectronRings({ color = [0.35, 0.92, 0.62], intensity = 0.7, radius = 1.8 }) {
  const g1 = useRef(null)
  const g2 = useRef(null)
  const g3 = useRef(null)

  useFrame((state) => {
    const t = state.clock.elapsedTime
    if (g1.current) {
      g1.current.rotation.x = Math.sin(t * 0.22) * 0.72
      g1.current.rotation.y = t * 0.34
      const s = 1 + Math.sin(t * 1.2) * (0.03 + intensity * 0.02)
      g1.current.scale.setScalar(s)
    }
    if (g2.current) {
      g2.current.rotation.z = Math.cos(t * 0.27) * 0.82
      g2.current.rotation.y = -t * 0.29
    }
    if (g3.current) {
      g3.current.rotation.x = 0.2 + Math.sin(t * 0.18) * 0.18
      g3.current.rotation.z = t * 0.24
    }
  })

  const c = new Color(color[0], color[1], color[2])

  return (
    <group>
      <mesh ref={g1}>
        <torusGeometry args={[radius, 0.02, 12, 120]} />
        <meshBasicMaterial color={c} transparent opacity={0.22 + intensity * 0.16} blending={AdditiveBlending} toneMapped={false} depthWrite={false} />
      </mesh>

      <mesh ref={g2} rotation={[Math.PI / 2.6, 0, 0]}>
        <torusGeometry args={[radius * 0.92, 0.018, 12, 120]} />
        <meshBasicMaterial color={c} transparent opacity={0.19 + intensity * 0.13} blending={AdditiveBlending} toneMapped={false} depthWrite={false} />
      </mesh>

      <mesh ref={g3} rotation={[0.2, 0.9, 0]}>
        <torusGeometry args={[radius * 1.05, 0.014, 10, 100]} />
        <meshBasicMaterial color={c} transparent opacity={0.14 + intensity * 0.1} blending={AdditiveBlending} toneMapped={false} depthWrite={false} />
      </mesh>
    </group>
  )
}
