import React, { useMemo, useRef, useState } from 'react'
import { Html, Line } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

function linkPoints(links, positions) {
  return links
    .map((link) => {
      const a = positions.get(link.source)
      const b = positions.get(link.target)
      if (!a || !b) return null
      return {
        source: a,
        target: b,
        color: link.color || '#58c3ff',
        weight: link.weight || 0.2,
      }
    })
    .filter(Boolean)
}

export default function PortfolioForceGraph({ graphData }) {
  const groupRef = useRef(null)
  const [hovered, setHovered] = useState(null)

  const nodes = graphData?.nodes || []
  const links = graphData?.links || []

  const positionMap = useMemo(() => {
    const map = new Map()
    nodes.forEach((node) => {
      map.set(node.id, [node.x || 0, node.y || 0, node.z || 0])
    })
    return map
  }, [nodes])

  const lines = useMemo(() => linkPoints(links, positionMap), [links, positionMap])

  useFrame((state) => {
    if (!groupRef.current) return
    groupRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.12) * 0.22
  })

  return (
    <group ref={groupRef}>
      {lines.map((line, index) => (
        <Line
          key={`line-${index}`}
          points={[line.source, line.target]}
          color={line.color}
          lineWidth={1.2 + line.weight * 1.2}
          transparent
          opacity={0.16 + line.weight * 0.65}
        />
      ))}

      {nodes.map((node) => {
        const color = new THREE.Color(node.color || '#8aa4ff')
        const scale = Math.max(0.12, (node.size || 6) * 0.06)
        const pos = [node.x || 0, node.y || 0, node.z || 0]

        return (
          <group key={node.id} position={pos}>
            <mesh
              onPointerOver={() => setHovered(node.id)}
              onPointerOut={() => setHovered((v) => (v === node.id ? null : v))}
            >
              <sphereGeometry args={[scale, 18, 18]} />
              <meshStandardMaterial
                color={color}
                emissive={color}
                emissiveIntensity={hovered === node.id ? 1.0 : 0.55}
                transparent
                opacity={0.95}
                roughness={0.35}
              />
            </mesh>
            {hovered === node.id && (
              <Html distanceFactor={10} position={[0, scale + 0.32, 0]} center>
                <div className="portfolio-tooltip">
                  <div className="portfolio-tooltip-title">{node.fullName}</div>
                  <div>Language: {node.language}</div>
                  <div>Stars: {node.stars}</div>
                </div>
              </Html>
            )}
          </group>
        )
      })}
    </group>
  )
}
