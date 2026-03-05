import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Sparkles, Stars } from '@react-three/drei'
import { EffectComposer, Bloom, ChromaticAberration } from '@react-three/postprocessing'
import { BlendFunction } from 'postprocessing'
import * as THREE from 'three'
import { io } from 'socket.io-client'
import './App.css'
import { useHandMergeGesture } from './hooks/useHandMergeGesture'
import { useHeadTracking } from './hooks/useHeadTracking'
import NeuronParticleSystem from './components/NeuronParticleSystem'
import EnergyField from './components/EnergyField'
import QuantumBridge from './components/QuantumBridge'
import PortfolioForceGraph from './components/PortfolioForceGraph'

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://127.0.0.1:5050'

/* ──────────────────────────────────────────────────────────────
   Helpers
   ────────────────────────────────────────────────────────────── */

function makeSeedParticles(total) {
  return Array.from({ length: total }, (_, i) => {
    const radius = 0.3 + Math.random() * 2.0
    const theta = Math.random() * Math.PI * 2
    const phi = Math.acos(2 * Math.random() - 1) // uniform sphere distribution
    return {
      id: `p-${i}`,
      position: [
        Math.sin(phi) * Math.cos(theta) * radius,
        Math.cos(phi) * radius,
        Math.sin(phi) * Math.sin(theta) * radius,
      ],
      velocity: [(Math.random() - 0.5) * 0.01, (Math.random() - 0.5) * 0.01, (Math.random() - 0.5) * 0.01],
      mass: 0.5 + Math.random() * 1.5,
      energy: 0.5,
      complexity_score: 0.22,
      color: [0.35, 0.9, 0.62],
    }
  })
}

function edgeDistance(a, b) {
  if (!a || !b) return Infinity
  const dx = Math.max(0, Math.max(a.x - (b.x + b.width), b.x - (a.x + a.width)))
  const dy = Math.max(0, Math.max(a.y - (b.y + b.height), b.y - (a.y + a.height)))
  return Math.sqrt(dx * dx + dy * dy)
}

/* ──────────────────────────────────────────────────────────────
   Remote particle cloud (from entangled window)
   ────────────────────────────────────────────────────────────── */

const _obj = new THREE.Object3D()

function RemoteParticleCloud({ center, particles, color }) {
  const meshRef = useRef(null)
  const count = Math.min(particles.length, 200)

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
    if (!meshRef.current || count === 0) return
    for (let i = 0; i < count; i++) {
      meshRef.current.getMatrixAt(i, _obj.matrix)
      _obj.matrix.decompose(_obj.position, _obj.quaternion, _obj.scale)
      _obj.position.y += Math.sin(state.clock.elapsedTime * 1.4 + i) * 0.001
      _obj.updateMatrix()
      meshRef.current.setMatrixAt(i, _obj.matrix)
    }
    meshRef.current.instanceMatrix.needsUpdate = true
  })

  if (count === 0) return null

  return (
    <group position={center}>
      <instancedMesh ref={meshRef} args={[null, null, count]}>
        <sphereGeometry args={[1, 6, 6]} />
        <meshBasicMaterial
          color={new THREE.Color(color[0], color[1], color[2])}
          toneMapped={false}
        />
      </instancedMesh>
    </group>
  )
}

/* ──────────────────────────────────────────────────────────────
   Main App
   ────────────────────────────────────────────────────────────── */

function App() {
  const [socket, setSocket] = useState(null)
  const [isConnected, setIsConnected] = useState(false)
  const [windowId, setWindowId] = useState('')
  const [windowCount, setWindowCount] = useState(0)
  const [windowsMap, setWindowsMap] = useState({})
  const [entanglements, setEntanglements] = useState([])
  const [remoteByWindow, setRemoteByWindow] = useState({})
  const [mergeEnergy, setMergeEnergy] = useState(0)
  const [trackingEnabled, setTrackingEnabled] = useState(false)
  const [headTrackingEnabled, setHeadTrackingEnabled] = useState(false)
  const [viewMode, setViewMode] = useState('quantum')
  const [portfolioGraph, setPortfolioGraph] = useState(null)
  const [codeInput, setCodeInput] = useState('')
  const [complexityScore, setComplexityScore] = useState(0.22)
  const [codePanelOpen, setCodePanelOpen] = useState(false)

  const localParticlesRef = useRef(makeSeedParticles(120))
  const forcesRef = useRef([])

  const head = useHeadTracking(headTrackingEnabled)

  const sendMergePulse = useCallback(
    (strength = 1.0) => {
      if (!socket || !windowId) return
      socket.emit('merge_pulse', { window_id: windowId, strength })
    },
    [socket, windowId],
  )

  const hand = useHandMergeGesture(trackingEnabled, sendMergePulse)

  // ── portfolio graph loader ─────────────────────────────────
  useEffect(() => {
    fetch('/data/portfolio_graph.json', { cache: 'no-store' })
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data?.nodes) setPortfolioGraph(data) })
      .catch(() => { })
  }, [])

  // ── socket connection ──────────────────────────────────────
  useEffect(() => {
    const s = io(SOCKET_URL)

    s.on('connect', () => {
      setIsConnected(true)
      const wid = `window_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      setWindowId(wid)
      s.emit('register_window', {
        window_id: wid,
        position: { x: window.screenX, y: window.screenY, width: window.innerWidth, height: window.innerHeight },
      })
    })

    s.on('disconnect', () => setIsConnected(false))

    s.on('state_update', (p) => {
      setWindowCount(p.window_count || 0)
      setWindowsMap(p.windows || {})
      setEntanglements(p.entanglements || [])
    })

    s.on('entanglement_update', (p) => {
      setWindowCount(p.window_count || 0)
      setWindowsMap(p.windows || {})
      setEntanglements(p.entanglements || [])
    })

    s.on('entangled_particles', (p) => {
      const src = p?.source_window_id
      if (src) setRemoteByWindow(prev => ({ ...prev, [src]: p.particles || [] }))
    })

    s.on('particle_forces', (p) => { forcesRef.current = p?.forces || [] })

    s.on('merge_pulse', (p) => {
      setMergeEnergy(prev => Math.max(prev, Math.min(1.5, p?.strength || 1)))
    })

    s.on('code_analysis', (p) => {
      const score = p?.complexity_score ?? 0.3
      setComplexityScore(score)
      const c = p?.particle_properties?.color || [0.35, 0.9, 0.62]
      const energy = p?.particle_properties?.energy || 0.5
      localParticlesRef.current.forEach(pt => {
        pt.color = c; pt.energy = energy; pt.complexity_score = score
      })
    })

    setSocket(s)
    return () => s.close()
  }, [])

  // ── window position sync ───────────────────────────────────
  useEffect(() => {
    if (!socket || !windowId) return
    const interval = setInterval(() => {
      socket.emit('window_moved', {
        window_id: windowId,
        position: { x: window.screenX, y: window.screenY, width: window.innerWidth, height: window.innerHeight },
      })
    }, 250)
    return () => clearInterval(interval)
  }, [socket, windowId])

  // ── merge energy decay ─────────────────────────────────────
  useEffect(() => {
    const t = setInterval(() => setMergeEnergy(v => Math.max(0, v - 0.02)), 50)
    return () => clearInterval(t)
  }, [])

  // ── keyboard shortcut ──────────────────────────────────────
  useEffect(() => {
    const onKey = (e) => { if (e.key.toLowerCase() === 'm') sendMergePulse(1) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sendMergePulse])

  // ── computed state ─────────────────────────────────────────
  const nearestWindowId = useMemo(() => {
    if (!windowId || !windowsMap[windowId]) return null
    const me = windowsMap[windowId]?.position
    let nearId = null, nearDist = Infinity
    Object.values(windowsMap).forEach(w => {
      if (!w || w.id === windowId) return
      const d = edgeDistance(me, w.position)
      if (d < nearDist) { nearDist = d; nearId = w.id }
    })
    return nearId
  }, [windowId, windowsMap])

  const activeEntanglement = useMemo(() => {
    if (!windowId) return null
    let strongest = null
    entanglements.forEach(ent => {
      if ((ent.window1 === windowId || ent.window2 === windowId) &&
        (!strongest || ent.strength > strongest.strength)) strongest = ent
    })
    return strongest
  }, [entanglements, windowId])

  const splitMode = windowCount >= 2

  const localLeft = useMemo(() => {
    if (!splitMode || !windowId || !nearestWindowId) return true
    const me = windowsMap[windowId]?.position, other = windowsMap[nearestWindowId]?.position
    if (!me || !other) return true
    return me.x + me.width * 0.5 <= other.x + other.width * 0.5
  }, [splitMode, windowId, nearestWindowId, windowsMap])

  const localCenter = splitMode ? [localLeft ? -3.5 : 3.5, 0, 0] : [0, 0, 0]
  const remoteCenter = splitMode ? [localLeft ? 3.5 : -3.5, 0, 0] : [0, 0, 0]

  const bondActive = !!activeEntanglement
  const bondStrength = activeEntanglement?.strength || 0

  const stability = Math.max(0.02, 1 - complexityScore)

  // color palette based on complexity
  const localColor = complexityScore > 0.66
    ? [0.92, 0.18, 0.28]   // hot red/pink for complex code
    : [0.15, 0.95, 0.55]   // vivid green for clean code
  const shellColor = complexityScore > 0.66
    ? [0.55, 0.08, 0.15]   // deep red
    : [0.05, 0.35, 0.22]   // deep green
  const remoteColor = [0.95, 0.15, 0.35]
  const remoteShell = [0.52, 0.06, 0.15]

  const remoteParticles = nearestWindowId ? remoteByWindow[nearestWindowId] || [] : []

  const analyzeCode = () => {
    if (!socket || !codeInput.trim()) return
    socket.emit('analyze_code', { code: codeInput })
  }

  // ── render ─────────────────────────────────────────────────
  return (
    <div className="app">
      {/* ─── Top Status Bar ─────────────────────────────────── */}
      <header className="status-bar">
        <div className={`status-pill ${isConnected ? 'connected' : 'disconnected'}`}>
          <span className="status-dot" /> {isConnected ? 'Online' : 'Offline'}
        </div>

        <div className="stats-row">
          <div className="stat"><span className="stat-label">Window</span><span className="stat-value">{windowId ? windowId.slice(-6) : '—'}</span></div>
          <div className="stat"><span className="stat-label">Peers</span><span className="stat-value">{windowCount}</span></div>
          <div className="stat"><span className="stat-label">Mode</span><span className="stat-value">{splitMode ? 'Split Atom' : 'Nucleus'}</span></div>
          {bondActive && <div className="stat glow"><span className="stat-label">Bond</span><span className="stat-value">{(bondStrength * 100).toFixed(0)}%</span></div>}
          <div className="stat"><span className="stat-label">Complexity</span><span className="stat-value">{(complexityScore * 100).toFixed(0)}%</span></div>
        </div>

        <div className="controls-group">
          <button className={`ctrl-btn ${trackingEnabled ? 'active' : ''}`} onClick={() => setTrackingEnabled(v => !v)}>
            ✋ Hand
          </button>
          <button className={`ctrl-btn ${headTrackingEnabled ? 'active' : ''}`} onClick={() => setHeadTrackingEnabled(v => !v)}>
            👤 Head
          </button>
          <button className="ctrl-btn accent" onClick={() => setViewMode(v => v === 'quantum' ? 'portfolio' : 'quantum')}>
            {viewMode === 'quantum' ? '🌐 Graph' : '⚛️ Atom'}
          </button>
        </div>
      </header>

      {/* ─── Tracking + merge info ──────────────────────────── */}
      {(trackingEnabled || headTrackingEnabled) && (
        <div className="tracking-hud">
          {trackingEnabled && <div className="hud-row"><span className="hud-label">Hand</span><span className="hud-value">{hand.status}</span></div>}
          {trackingEnabled && <div className="hud-row"><span className="hud-label">Pinch</span><span className="hud-value">{(hand.strength * 100).toFixed(0)}%</span></div>}
          {headTrackingEnabled && <div className="hud-row"><span className="hud-label">Head</span><span className="hud-value">{head.status}</span></div>}
        </div>
      )}

      {/* ─── Code Panel Toggle ──────────────────────────────── */}
      {viewMode === 'quantum' && (
        <div className={`code-panel ${codePanelOpen ? 'open' : 'closed'}`}>
          <button className="code-toggle" onClick={() => setCodePanelOpen(v => !v)}>
            {codePanelOpen ? '▾ Code' : '▸ Code'}
          </button>
          {codePanelOpen && (
            <div className="code-body">
              <textarea
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="Paste code to map complexity → particle behavior..."
              />
              <button className="analyze-btn" onClick={analyzeCode}>Analyze</button>
            </div>
          )}
        </div>
      )}

      {/* ─── Merge Pulse Hint ───────────────────────────────── */}
      <div className="hint">Press <kbd>M</kbd> or pinch to merge</div>

      {/* ─── 3D Canvas ──────────────────────────────────────── */}
      <Canvas camera={{ position: [0, 0, 14], fov: 50 }} gl={{ antialias: true, alpha: false }} dpr={[1, 2]}>
        <color attach="background" args={['#030408']} />
        <ambientLight intensity={0.08} />
        <pointLight position={[0, 0, 6]} intensity={0.5} color="#88ffe0" />
        <pointLight position={[0, 0, -8]} intensity={0.4} color="#ff6a85" />
        <Stars radius={80} depth={40} count={4000} factor={3} fade />
        <Sparkles count={40} size={4} scale={[16, 10, 10]} speed={0.08} color="#88ffe0" />

        {viewMode === 'quantum' ? (
          <>
            {/* ── Local Atom (volumetric orb + particles) ──── */}
            <EnergyField
              center={localCenter}
              coreColor={localColor}
              shellColor={shellColor}
              strength={0.7 + mergeEnergy * 0.6}
              radius={splitMode ? 2.2 : 2.8}
              density={1.2}
              speed={0.8 + mergeEnergy * 0.5}
            >
              <NeuronParticleSystem
                particlesRef={localParticlesRef}
                forceRef={forcesRef}
                mergeEnergy={mergeEnergy}
                stability={stability}
                baseColor={localColor}
                enableSync={splitMode}
                socket={socket}
                windowId={windowId}
              />
            </EnergyField>

            {/* ── Remote Atom ─────────────────────────────── */}
            {splitMode && (
              <EnergyField
                center={remoteCenter}
                coreColor={remoteColor}
                shellColor={remoteShell}
                strength={0.5 + bondStrength * 0.8}
                radius={2.0}
                density={1.0}
                speed={0.6}
              >
                <RemoteParticleCloud center={[0, 0, 0]} particles={remoteParticles} color={remoteColor} />
              </EnergyField>
            )}

            {/* ── Bridge ──────────────────────────────────── */}
            <QuantumBridge start={localCenter} end={remoteCenter} strength={bondStrength} active={splitMode && bondActive} />
          </>
        ) : (
          portfolioGraph ? <PortfolioForceGraph graphData={portfolioGraph} /> : null
        )}

        {/* ── Post‑processing ─────────────────────────────── */}
        <EffectComposer>
          <Bloom
            intensity={2.0}
            luminanceThreshold={0.2}
            luminanceSmoothing={0.65}
            mipmapBlur
          />
          <ChromaticAberration
            blendFunction={BlendFunction.NORMAL}
            offset={new THREE.Vector2(0.001, 0.001)}
          />
        </EffectComposer>

        <OrbitControls enablePan={false} minDistance={5} maxDistance={20} autoRotate autoRotateSpeed={0.3} />
      </Canvas>

      {/* ─── Bottom indicator ───────────────────────────────── */}
      {viewMode === 'quantum' && bondActive && (
        <div className="bond-indicator">
          <span className="bond-dot" />
          Quantum Link — {(bondStrength * 100).toFixed(0)}%
        </div>
      )}

      {viewMode === 'portfolio' && !portfolioGraph && (
        <div className="bond-indicator info">
          Run <code>tools/build_portfolio_graph.py</code> first
        </div>
      )}
    </div>
  )
}

export default App
