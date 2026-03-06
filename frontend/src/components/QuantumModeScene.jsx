import React, { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Color, MathUtils, Object3D } from 'three'
import EnergyField from './EnergyField'
import ElectronRings from './ElectronRings'
import NeuronParticleSystem from './NeuronParticleSystem'
import QuantumBridge from './QuantumBridge'
import QuantumOrnaments from './QuantumOrnaments'

const _obj = new Object3D()

function RemoteParticleCloud({ center, particles, color, cap = 180 }) {
  const meshRef = useRef(null)
  const groupRef = useRef(null)
  const count = Math.min(particles.length, cap)

  useEffect(() => {
    if (!meshRef.current || count === 0) return
    for (let i = 0; i < count; i++) {
      const p = particles[i]
      const pp = p.position || [0, 0, 0]
      _obj.position.set(pp[0], pp[1], pp[2])
      _obj.scale.setScalar(0.04 + (p.mass || 1) * 0.02)
      _obj.updateMatrix()
      meshRef.current.setMatrixAt(i, _obj.matrix)
    }
    meshRef.current.instanceMatrix.needsUpdate = true
  }, [particles, count])

  useFrame((state) => {
    if (!groupRef.current || count === 0) return
    groupRef.current.rotation.y = state.clock.elapsedTime * 0.09
    groupRef.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.31) * 0.06
  })

  if (count === 0) return null

  return (
    <group ref={groupRef} position={center}>
      <instancedMesh ref={meshRef} args={[null, null, count]}>
        <sphereGeometry args={[1, 6, 6]} />
        <meshBasicMaterial color={new Color(color[0], color[1], color[2])} toneMapped={false} />
      </instancedMesh>
    </group>
  )
}

export default function QuantumModeScene({
  localParticlesRef,
  forceRef,
  localCenter,
  remoteCenter,
  localColor,
  shellColor,
  remoteColor,
  remoteShell,
  splitBlend,
  mergeEnergy,
  bondStrength,
  stability,
  showRemoteAtom,
  remoteParticles,
  renderQuality,
  socket,
  windowId,
  interactionBoost = 0,
  lowCostMode = false,
  simulationStride = 1,
  particleSyncSec = 0.2,
}) {
  return (
    <>
      <EnergyField
        center={localCenter}
        coreColor={localColor}
        shellColor={shellColor}
        strength={0.7 + mergeEnergy * 0.6 + splitBlend * 0.2 + interactionBoost * 0.35}
        radius={MathUtils.lerp(2.85, 2.2, splitBlend)}
        density={1.2}
        speed={0.74 + mergeEnergy * 0.42}
        opacity={renderQuality.atomOpacity}
        lowCostMode={lowCostMode}
      >
        <QuantumOrnaments
          color={localColor}
          radius={MathUtils.lerp(2.3, 1.95, splitBlend)}
          strength={0.7 + mergeEnergy * 0.45 + interactionBoost * 0.35}
          lowCostMode={lowCostMode}
        />
        <ElectronRings
          color={localColor}
          intensity={0.62 + mergeEnergy * 0.38}
          radius={MathUtils.lerp(2.0, 1.6, splitBlend)}
        />
        <NeuronParticleSystem
          particlesRef={localParticlesRef}
          forceRef={forceRef}
          mergeEnergy={mergeEnergy}
          stability={stability}
          baseColor={localColor}
          enableSync={splitBlend > 0.75}
          socket={socket}
          windowId={windowId}
          maxParticles={renderQuality.particleCap}
          interactionBoost={interactionBoost}
          lowCostMode={lowCostMode}
          simulationStride={simulationStride}
          syncInterval={particleSyncSec}
        />
      </EnergyField>

      {showRemoteAtom && (
        <EnergyField
          center={remoteCenter}
          coreColor={remoteColor}
          shellColor={remoteShell}
          strength={(0.45 + bondStrength * 0.85) * splitBlend}
          radius={MathUtils.lerp(0.5, 2.0, splitBlend)}
          density={1.0}
          speed={0.52}
          opacity={0.9 * splitBlend + 0.08}
          lowCostMode={lowCostMode}
        >
          <QuantumOrnaments
            color={remoteColor}
            radius={MathUtils.lerp(1.75, 1.95, splitBlend)}
            strength={0.48 + bondStrength * 0.48}
            lowCostMode={lowCostMode}
          />
          <ElectronRings
            color={remoteColor}
            intensity={0.52 + bondStrength * 0.45}
            radius={MathUtils.lerp(1.4, 1.85, splitBlend)}
          />
          <RemoteParticleCloud
            center={[0, 0, 0]}
            particles={remoteParticles}
            color={remoteColor}
            cap={renderQuality.remoteParticleCap}
          />
        </EnergyField>
      )}

      <QuantumBridge
        start={localCenter}
        end={remoteCenter}
        strength={Math.min(1.2, bondStrength * splitBlend + interactionBoost * 0.18)}
        active={splitBlend > 0.18 && bondStrength > 0.0001}
      />
    </>
  )
}
