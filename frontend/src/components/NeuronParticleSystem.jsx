import React, { useRef, useMemo, useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Color, Object3D, Vector3 } from 'three'

/* ──────────────────────────────────────────────────────────────
   NeuronParticleSystem
   
   A cloud of small instanced spheres with emissive glow, 
   orbiting inside the parent EnergyField. Bloom post‑processing
   turns them into bright luminous dots (like fireflies inside
   the volumetric orb).

   Uses InstancedMesh (most reliable R3F approach — no buffer
   attribute quirks) + per‑frame matrix updates for physics.
   ────────────────────────────────────────────────────────────── */

const _obj = new Object3D()
const _color = new Color()
const _pointerWorld = new Vector3()
const _pointerDir = new Vector3()
const _attractorLocal = new Vector3()
const _tmpVec = new Vector3()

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
  maxParticles = 120,
  interactionBoost = 0,
  lowCostMode = false,
  simulationStride = 1,
  syncInterval = 0.2,
}) {
  const meshRef = useRef(null)
  const groupRef = useRef(null)
  const lastSyncRef = useRef(0)
  const { camera, pointer } = useThree()

  const particles = particlesRef.current
  const count = Math.max(1, Math.min(maxParticles, particles.length))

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
    if (!meshRef.current || !groupRef.current) return
    const mesh = meshRef.current
    const parts = particlesRef.current
    const forces = forceRef.current || []
    const t = state.clock.elapsedTime

    // Project pointer to z=0 plane, then convert to local particle space.
    _pointerWorld.set(pointer.x, pointer.y, 0.25).unproject(camera)
    _pointerDir.copy(_pointerWorld).sub(camera.position).normalize()
    const zPlane = groupRef.current.getWorldPosition(_tmpVec).z
    const denom = Math.abs(_pointerDir.z) < 1e-4 ? 1e-4 : _pointerDir.z
    const dist = (zPlane - camera.position.z) / denom
    _pointerWorld.copy(camera.position).addScaledVector(_pointerDir, dist)
    _attractorLocal.copy(_pointerWorld)
    groupRef.current.worldToLocal(_attractorLocal)

    const stride = Math.max(1, Math.round(lowCostMode ? Math.max(2, simulationStride) : simulationStride))
    for (let i = 0; i < count; i += stride) {
      const p = parts[i]
      const f = forces[i] || [0, 0, 0]
      const px = p.position[0]
      const py = p.position[1]
      const pz = p.position[2]

      // center pull
      const pullStr = 0.015 + stability * 0.025
      const pullX = -px * pullStr
      const pullY = -py * pullStr
      const pullZ = -pz * pullStr

      // Deterministic turbulence avoids per-frame Math.random noise + GC churn.
      const erratic = 1.0 - stability
      const jitterX = Math.sin(t * 3.4 + i * 1.37) * 0.0075 * erratic
      const jitterY = Math.cos(t * 2.9 + i * 1.11) * 0.0075 * erratic
      const jitterZ = Math.sin(t * 2.2 + i * 0.79) * 0.006 * erratic

      // orbital motion for character
      const phase = i * 0.618 + t * 0.3
      const orbitalX = Math.sin(phase) * 0.003 * erratic
      const orbitalY = Math.cos(phase * 0.7) * 0.003 * erratic
      const orbitalZ = Math.sin(phase * 1.3) * 0.002 * erratic

      // Interactive pointer attraction for direct user feedback.
      const toPx = _attractorLocal.x - px
      const toPy = _attractorLocal.y - py
      const toPz = _attractorLocal.z - pz
      const d2 = toPx * toPx + toPy * toPy + toPz * toPz
      const d = Math.sqrt(d2) + 1e-4
      const pointerGain = Math.max(0, 1 - d / 3.2)
      const pointerForce = (0.004 + mergeEnergy * 0.006 + interactionBoost * 0.008) * pointerGain
      const pointerPullX = (toPx / d) * pointerForce
      const pointerPullY = (toPy / d) * pointerForce
      const pointerPullZ = (toPz / d) * pointerForce

      const forceMix = lowCostMode ? 0.11 : 0.14
      const drag = lowCostMode ? 0.945 : 0.94

      p.velocity[0] = (p.velocity[0] + f[0] * forceMix + pullX + jitterX + orbitalX + pointerPullX) * drag
      p.velocity[1] = (p.velocity[1] + f[1] * forceMix + pullY + jitterY + orbitalY + pointerPullY) * drag
      p.velocity[2] = (p.velocity[2] + f[2] * forceMix + pullZ + jitterZ + orbitalZ + pointerPullZ) * drag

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

      if (stride > 1 && i + 1 < count) {
        const p2 = parts[i + 1]
        _obj.position.set(p2.position[0], p2.position[1], p2.position[2])
        _obj.scale.setScalar(0.03 + (p2.mass || 1) * 0.025)
        _obj.updateMatrix()
        mesh.setMatrixAt(i + 1, _obj.matrix)
      }
    }
    mesh.instanceMatrix.needsUpdate = true

    // socket sync throttled to ~6 Hz
    const now = t
    if (enableSync && socket && windowId && now - lastSyncRef.current > syncInterval) {
      const payload = parts.slice(0, count).map((p) => ({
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
    <group ref={groupRef} position={center}>
      <instancedMesh ref={meshRef} args={[null, null, count]}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshBasicMaterial
          color={new Color(baseColor[0], baseColor[1], baseColor[2])}
          toneMapped={false}
        />
      </instancedMesh>
    </group>
  )
}
