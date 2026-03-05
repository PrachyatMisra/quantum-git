import React, { useRef, useMemo, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

/* ──────────────────────────────────────────────────────────────
   NeuronParticleSystem
   
   A cloud of small instanced spheres with emissive glow, 
   orbiting inside the parent EnergyField. Bloom post‑processing
   turns them into bright luminous dots (like fireflies inside
   the volumetric orb).

   Uses InstancedMesh (most reliable R3F approach — no buffer
   attribute quirks) + per‑frame matrix updates for physics.
   ────────────────────────────────────────────────────────────── */

const _obj = new THREE.Object3D()
const _color = new THREE.Color()

export default function NeuronParticleSystem({
  center = [0, 0, 0],
  particlesRef,
  forceRef,
  mergeEnergy = 0,
  stability = 0.8,
  baseColor = [0.35, 0.92, 0.62],
  enableSync = false,
  socket = null,
  windowId = '',
}) {
  const meshRef = useRef(null)
  const lastSyncRef = useRef(0)

  const particles = particlesRef.current
  const count = particles.length

  // ── initialise instance matrices + colors ──────────────────
  useEffect(() => {
    if (!meshRef.current) return
    const mesh = meshRef.current
    for (let i = 0; i < count; i++) {
      const p = particles[i]
      _obj.position.set(p.position[0], p.position[1], p.position[2])
      const s = 0.03 + (p.mass || 1) * 0.025
      _obj.scale.setScalar(s)
      _obj.updateMatrix()
      mesh.setMatrixAt(i, _obj.matrix)

      // warm → hot color variation
      const hue = Math.random() * 0.12
      _color.setHSL(hue + 0.38, 0.9, 0.65 + Math.random() * 0.25)
      mesh.setColorAt(i, _color)
    }
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [count]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── per‑frame physics + visual update ──────────────────────
  useFrame((state) => {
    if (!meshRef.current) return
    const mesh = meshRef.current
    const parts = particlesRef.current
    const forces = forceRef.current || []
    const t = state.clock.elapsedTime

    for (let i = 0; i < parts.length; i++) {
      const p = parts[i]
      const f = forces[i] || [0, 0, 0]

      // center pull
      const pullStr = 0.015 + stability * 0.025
      const pull = [
        -p.position[0] * pullStr,
        -p.position[1] * pullStr,
        -p.position[2] * pullStr,
      ]

      // organic jitter
      const erratic = 1.0 - stability
      const jitter = [
        (Math.random() - 0.5) * 0.015 * erratic,
        (Math.random() - 0.5) * 0.015 * erratic,
        (Math.random() - 0.5) * 0.015 * erratic,
      ]

      // orbital motion for character
      const phase = i * 0.618 + t * 0.3
      const orbital = [
        Math.sin(phase) * 0.003 * erratic,
        Math.cos(phase * 0.7) * 0.003 * erratic,
        Math.sin(phase * 1.3) * 0.002 * erratic,
      ]

      p.velocity[0] = (p.velocity[0] + f[0] * 0.14 + pull[0] + jitter[0] + orbital[0]) * 0.94
      p.velocity[1] = (p.velocity[1] + f[1] * 0.14 + pull[1] + jitter[1] + orbital[1]) * 0.94
      p.velocity[2] = (p.velocity[2] + f[2] * 0.14 + pull[2] + jitter[2] + orbital[2]) * 0.94

      p.position[0] += p.velocity[0]
      p.position[1] += p.velocity[1]
      p.position[2] += p.velocity[2]

      // clamp to bounding sphere
      const r = Math.sqrt(p.position[0] ** 2 + p.position[1] ** 2 + p.position[2] ** 2)
      const maxR = 2.5 - mergeEnergy * 0.4
      if (r > maxR) {
        const s = maxR / r
        p.position[0] *= s
        p.position[1] *= s
        p.position[2] *= s
      }

      // size pulse
      const baseS = 0.03 + (p.mass || 1) * 0.025
      const pulse = 1 + Math.sin(t * 2.5 + i * 0.7) * 0.3
      const sz = baseS * pulse * (1 + mergeEnergy * 0.4)

      _obj.position.set(p.position[0], p.position[1], p.position[2])
      _obj.scale.setScalar(sz)
      _obj.updateMatrix()
      mesh.setMatrixAt(i, _obj.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true

    // socket sync throttled to ~6 Hz
    const now = t
    if (enableSync && socket && windowId && now - lastSyncRef.current > 0.16) {
      const payload = parts.slice(0, 180).map((p) => ({
        id: p.id,
        position: [...p.position],
        mass: p.mass,
        energy: p.energy,
        complexity_score: p.complexity_score,
      }))
      socket.emit('particle_update', { window_id: windowId, particles: payload })
      socket.emit('request_particle_forces', { particles: payload })
      lastSyncRef.current = now
    }
  })

  return (
    <group position={center}>
      <instancedMesh ref={meshRef} args={[null, null, count]}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshBasicMaterial
          color={new THREE.Color(baseColor[0], baseColor[1], baseColor[2])}
          toneMapped={false}
        />
      </instancedMesh>
    </group>
  )
}
