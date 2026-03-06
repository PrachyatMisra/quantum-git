import React from 'react'
import PortfolioForceGraph from './PortfolioForceGraph'

export default function PortfolioModeScene({ portfolioGraph, onNodeFocus, evolutionProgress, activeNodeId = '', hybridMode = 'auto' }) {
  if (!portfolioGraph) return null
  return (
    <group>
      {/* City-specific lighting */}
      <directionalLight
        position={[10, 15, 8]}
        intensity={0.3}
        color="#8fd5ff"
        castShadow
        shadow-mapSize={[512, 512]}
      />
      <directionalLight
        position={[-8, 12, -6]}
        intensity={0.15}
        color="#ffc07d"
      />
      <pointLight position={[0, 10, 0]} intensity={0.4} color="#4ea5ff" distance={40} />
      <pointLight position={[6, 3, 6]} intensity={0.2} color="#88ffe0" distance={20} />
      <pointLight position={[-6, 3, -6]} intensity={0.15} color="#ff9a5c" distance={20} />

      <PortfolioForceGraph
        graphData={portfolioGraph}
        onNodeFocus={onNodeFocus}
        evolutionProgress={evolutionProgress}
        activeNodeId={activeNodeId}
        hybridMode={hybridMode}
      />
    </group>
  )
}
