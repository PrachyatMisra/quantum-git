import React from 'react'
import { Sparkles } from '@react-three/drei'

export default function LoadingFallbackScene() {
  return (
    <group>
      <mesh>
        <sphereGeometry args={[1.8, 24, 24]} />
        <meshBasicMaterial color="#67f0d4" transparent opacity={0.14} toneMapped={false} />
      </mesh>
      <Sparkles count={16} size={3} scale={[4, 4, 4]} speed={0.06} color="#6ff2d2" />
    </group>
  )
}
