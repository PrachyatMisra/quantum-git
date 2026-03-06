import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import { motion, AnimatePresence, useSpring } from 'framer-motion'
import {
  Hand, User, Atom, Film, Zap, Battery, Cpu, Globe, Search,
  Star, GitFork, Filter, Activity, Link, Lock, Unlock, Code2,
  RefreshCw, Play, Pause, Eye, ChevronRight, ChevronDown,
  Wifi, WifiOff, TrendingUp, BarChart2, Navigation, Loader2,
  X, SlidersHorizontal, Monitor
} from 'lucide-react'
import './App.css'
import { useHandMergeGesture } from './hooks/useHandMergeGesture'
import { useHeadTracking } from './hooks/useHeadTracking'
import ControlButton from './components/ControlButton'
import StatusTicker from './components/StatusTicker'
import HudPanel, { HudRow, HudBar } from './components/HudPanel'
import AtomInteractiveOverlay from './components/AtomInteractiveOverlay'

const ExperienceCanvas = lazy(() => import('./components/ExperienceCanvas'))

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://127.0.0.1:5050'
const API_BASE_URL = import.meta.env.VITE_API_URL || SOCKET_URL
const DEFAULT_GITHUB_USERNAME = import.meta.env.VITE_GITHUB_USERNAME || 'octocat'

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

function lerpNumber(a, b, t) {
  return a + (b - a) * t
}

function clampNumber(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function smoothstep(value, min, max) {
  if (max === min) return 0
  const x = clampNumber((value - min) / (max - min), 0, 1)
  return x * x * (3 - 2 * x)
}

function lerpColor(a, b, t) {
  return [
    lerpNumber(a[0], b[0], t),
    lerpNumber(a[1], b[1], t),
    lerpNumber(a[2], b[2], t),
  ]
}

function normalizeGithubGraph(raw) {
  if (!raw?.nodes?.length) return null
  const nodes = raw.nodes.map((node, index) => ({
    id: node.id || node.fullName || node.label || `repo-${index}`,
    label: node.label || node.fullName || `repo-${index}`,
    fullName: node.fullName || node.label || `repo-${index}`,
    url: node.url || '',
    language: node.language || 'Unknown',
    stars: Number(node.stars || 0),
    forks: Number(node.forks || 0),
    watchers: Number(node.watchers || 0),
    openIssues: Number(node.openIssues || 0),
    topics: Array.isArray(node.topics) ? node.topics : [],
    description: node.description || '',
    visibility: node.visibility || 'public',
    updatedAt: node.updatedAt || '',
    size: Number(node.size || 6),
    color: node.color || '#8aa4ff',
    x: Number(node.x || 0),
    y: Number(node.y || 0),
    z: Number(node.z || 0),
  }))

  const links = (raw.links || []).map((link) => ({
    source: link.source,
    target: link.target,
    weight: Number(link.weight || 0.2),
    color: link.color || '#4ea5ff',
    flow: link.flow || 'similarity',
    directed: !!link.directed,
  }))

  return {
    metadata: raw.metadata || {},
    nodes,
    links,
  }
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
  const [focusedRepo, setFocusedRepo] = useState(null)
  const [graphSearch, setGraphSearch] = useState('')
  const [graphFlowFilter, setGraphFlowFilter] = useState('all')
  const [graphMinWeight, setGraphMinWeight] = useState(0)
  const [graphIsolateFocused, setGraphIsolateFocused] = useState(false)
  const [githubUsername, setGithubUsername] = useState(DEFAULT_GITHUB_USERNAME)
  const [githubDraft, setGithubDraft] = useState(DEFAULT_GITHUB_USERNAME)
  const [githubLoading, setGithubLoading] = useState(false)
  const [githubError, setGithubError] = useState('')
  const [graphSource, setGraphSource] = useState('live')
  const [includePrivateRepos, setIncludePrivateRepos] = useState(false)
  const [githubTokenDraft, setGithubTokenDraft] = useState('')
  const [evolutionProgress, setEvolutionProgress] = useState(1)
  const [evolutionAutoPlay, setEvolutionAutoPlay] = useState(false)
  const [codeInput, setCodeInput] = useState('')
  const [complexityScore, setComplexityScore] = useState(0.22)
  const [codePanelOpen, setCodePanelOpen] = useState(false)
  const [splitBlend, setSplitBlend] = useState(0)
  const [choreographyEnabled, setChoreographyEnabled] = useState(false)
  const [choreographyPhase, setChoreographyPhase] = useState(0)
  const [choreographyLeader, setChoreographyLeader] = useState('')
  const [qualityPreset, setQualityPreset] = useState('balanced')
  const [hybridMode, setHybridMode] = useState(() => {
    if (typeof window === 'undefined') return 'auto'
    const saved = localStorage.getItem('quantumgit:hybrid-mode')
    return saved === 'max-fps' || saved === 'max-battery' ? saved : 'auto'
  })
  const [fps, setFps] = useState(60)
  const [adaptiveTier, setAdaptiveTier] = useState(0)
  const [tabVisible, setTabVisible] = useState(typeof document === 'undefined' ? true : !document.hidden)
  const [thermalScore, setThermalScore] = useState(0)
  const [uiReady, setUiReady] = useState(false)
  const [modeTransition, setModeTransition] = useState(0)
  const [modeCutOpacity, setModeCutOpacity] = useState(0)
  const [modeSwitching, setModeSwitching] = useState(false)
  const [experienceEnabled, setExperienceEnabled] = useState(false)
  const [focusRemoteId, setFocusRemoteId] = useState('')
  const [interactionBoostHud, setInteractionBoostHud] = useState(0)
  const [forceFluxHud, setForceFluxHud] = useState(0)
  const [forceDirectionHud, setForceDirectionHud] = useState({ x: 0, y: 0, z: 0 })

  const localParticlesRef = useRef(makeSeedParticles(120))
  const forcesRef = useRef([])
  const choreographyEpochRef = useRef(Date.now())
  const pendingWindowStateRef = useRef(null)
  const windowStateRafRef = useRef(0)
  const forceHudTsRef = useRef(0)
  const runtimeProfileRef = useRef(null)
  const adaptiveCounterRef = useRef(0)
  const thermalCounterRef = useRef(0)
  const triggerModeSwitch = useCallback(() => {
    if (modeSwitching) return
    setModeSwitching(true)
    setModeTransition(1)
    setModeCutOpacity(0.72)

    setTimeout(() => {
      setViewMode((v) => (v === 'quantum' ? 'portfolio' : 'quantum'))
    }, 130)

    setTimeout(() => {
      setModeCutOpacity(0)
    }, 260)

    setTimeout(() => {
      setModeSwitching(false)
    }, 420)
  }, [modeSwitching])

  useEffect(() => {
    if (modeTransition <= 0.001) return
    let rafId = 0

    const decay = () => {
      setModeTransition((prev) => {
        const next = lerpNumber(prev, 0, 0.12)
        if (next > 0.002) {
          rafId = requestAnimationFrame(decay)
          return next
        }
        return 0
      })
    }

    rafId = requestAnimationFrame(decay)
    return () => cancelAnimationFrame(rafId)
  }, [modeTransition])


  const head = useHeadTracking(headTrackingEnabled)

  const sendMergePulse = useCallback(
    (strength = 1.0) => {
      if (!socket || !windowId) return
      socket.emit('merge_pulse', { window_id: windowId, strength })
    },
    [socket, windowId],
  )

  const hand = useHandMergeGesture(trackingEnabled, sendMergePulse)

  const renderQuality = useMemo(() => {
    const scale = adaptiveTier >= 2 ? 0.32 : adaptiveTier === 1 ? 0.62 : 1

    if (qualityPreset === 'performance') {
      return {
        dpr: adaptiveTier > 0 ? [1, 1] : [1, 1.1],
        stars: Math.round(900 * scale),
        sparkles: Math.round(12 * scale),
        bloomIntensity: adaptiveTier > 0 ? 0.58 : 0.88,
        bloomThreshold: 0.32,
        bloomSmooth: 0.82,
        aberration: adaptiveTier > 0 ? 0 : 0.00035,
        particleCap: Math.round(56 * scale),
        remoteParticleCap: Math.round(72 * scale),
        atomOpacity: adaptiveTier > 0 ? 0.9 : 0.95,
      }
    }
    if (qualityPreset === 'cinematic') {
      return {
        dpr: adaptiveTier >= 2 ? [1, 1] : adaptiveTier === 1 ? [1, 1.35] : [1, 1.9],
        stars: Math.round(2400 * scale),
        sparkles: Math.round(34 * scale),
        bloomIntensity: adaptiveTier >= 2 ? 0.9 : adaptiveTier === 1 ? 1.25 : 1.9,
        bloomThreshold: adaptiveTier >= 2 ? 0.24 : 0.16,
        bloomSmooth: adaptiveTier >= 2 ? 0.8 : 0.62,
        aberration: adaptiveTier >= 2 ? 0.00025 : adaptiveTier === 1 ? 0.00075 : 0.0013,
        particleCap: Math.round(112 * scale),
        remoteParticleCap: Math.round(148 * scale),
        atomOpacity: adaptiveTier >= 2 ? 0.9 : 0.98,
      }
    }
    return {
      dpr: adaptiveTier >= 2 ? [1, 1] : adaptiveTier === 1 ? [1, 1.25] : [1, 1.55],
      stars: Math.round(1700 * scale),
      sparkles: Math.round(26 * scale),
      bloomIntensity: adaptiveTier >= 2 ? 0.84 : adaptiveTier === 1 ? 1.1 : 1.45,
      bloomThreshold: 0.22,
      bloomSmooth: adaptiveTier >= 2 ? 0.84 : 0.72,
      aberration: adaptiveTier >= 2 ? 0.0002 : adaptiveTier === 1 ? 0.0006 : 0.001,
      particleCap: Math.round(84 * scale),
      remoteParticleCap: Math.round(116 * scale),
      atomOpacity: adaptiveTier >= 2 ? 0.88 : 0.97,
    }
  }, [qualityPreset, adaptiveTier])

  const deviceClass = useMemo(() => {
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 6 : 6
    const memory = typeof navigator !== 'undefined' ? navigator.deviceMemory || 8 : 8
    return {
      cores,
      memory,
      capable: cores >= 8 && memory >= 8,
    }
  }, [])

  const thermalTier = thermalScore >= 6 ? 2 : thermalScore >= 3 ? 1 : 0

  const runtimeProfile = useMemo(() => {
    const hidden = !tabVisible
    const trackingCost = trackingEnabled || headTrackingEnabled ? 1 : 0
    const conservative = thermalTier >= 1 || adaptiveTier >= 1

    if (hybridMode === 'max-fps') {
      const gpuPreference = hidden ? 'default' : 'high-performance'
      return {
        gpuPreference,
        forceHudSampleMs: hidden ? 180 : 60,
        windowSyncMs: hidden ? 420 : 220,
        mergeTickMs: hidden ? 80 : 42,
        mergeDecayStep: hidden ? 0.026 : 0.016,
        choreographyTickMs: hidden ? 180 : 90,
        particleSyncSec: hidden ? 0.24 : 0.14,
        simulationStride: hidden ? 2 : 1,
        pointerThrottleMs: hidden ? 68 : 22,
        extraSparkles: false,
        modeLabel: 'max-fps',
      }
    }

    if (hybridMode === 'max-battery') {
      const gpuPreference = 'low-power'
      return {
        gpuPreference,
        forceHudSampleMs: hidden ? 280 : 160,
        windowSyncMs: hidden ? 900 : 520,
        mergeTickMs: hidden ? 130 : 90,
        mergeDecayStep: hidden ? 0.032 : 0.026,
        choreographyTickMs: hidden ? 320 : 210,
        particleSyncSec: hidden ? 0.42 : 0.3,
        simulationStride: hidden ? 4 : 3,
        pointerThrottleMs: hidden ? 120 : 82,
        extraSparkles: false,
        modeLabel: 'max-battery',
      }
    }

    const gpuPreference = hidden || thermalTier >= 2
      ? 'low-power'
      : qualityPreset === 'cinematic' && deviceClass.capable
        ? 'high-performance'
        : 'default'

    return {
      gpuPreference,
      forceHudSampleMs: hidden ? 240 : thermalTier >= 2 ? 140 : 80,
      windowSyncMs: hidden ? 760 : conservative ? 420 : 300,
      mergeTickMs: hidden ? 110 : conservative ? 70 : 50,
      mergeDecayStep: hidden ? 0.028 : conservative ? 0.022 : 0.018,
      choreographyTickMs: hidden ? 260 : conservative ? 170 : 120,
      particleSyncSec: hidden ? 0.34 : conservative ? 0.25 : 0.18,
      simulationStride: hidden ? 3 : thermalTier >= 2 ? 2 : trackingCost ? 2 : 1,
      pointerThrottleMs: hidden ? 100 : conservative ? 48 : 32,
      extraSparkles: !hidden && thermalTier === 0 && adaptiveTier === 0,
      modeLabel: hidden ? 'eco' : thermalTier >= 2 ? 'thermal' : thermalTier === 1 ? 'warm' : 'cool',
    }
  }, [tabVisible, thermalTier, adaptiveTier, qualityPreset, trackingEnabled, headTrackingEnabled, deviceClass, hybridMode])

  useEffect(() => {
    localStorage.setItem('quantumgit:hybrid-mode', hybridMode)
  }, [hybridMode])

  useEffect(() => {
    const timer = setTimeout(() => setUiReady(true), 120)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    let cancelled = false
    let rafId = 0
    let timeoutId = 0
    let idleId = null

    const mountExperience = () => {
      import('./components/ExperienceCanvas')
      if (!cancelled) setExperienceEnabled(true)
    }

    const queueDeferredLoad = () => {
      if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
        idleId = window.requestIdleCallback(() => mountExperience(), { timeout: 1200 })
        return
      }
      timeoutId = window.setTimeout(() => mountExperience(), 180)
    }

    rafId = requestAnimationFrame(queueDeferredLoad)

    return () => {
      cancelled = true
      cancelAnimationFrame(rafId)
      if (timeoutId) clearTimeout(timeoutId)
      if (idleId !== null && typeof window !== 'undefined' && 'cancelIdleCallback' in window) {
        window.cancelIdleCallback(idleId)
      }
    }
  }, [])

  useEffect(() => {
    setAdaptiveTier((prev) => {
      let desired = prev
      if (qualityPreset === 'cinematic') {
        if (prev === 0 && fps < 44) desired = 1
        else if (prev === 1 && fps > 53) desired = 0
        else if (prev <= 1 && fps < 35) desired = 2
        else if (prev === 2 && fps > 42) desired = 1
      } else if (qualityPreset === 'balanced') {
        if (prev === 0 && fps < 40) desired = 1
        else if (prev === 1 && fps > 47) desired = 0
        else if (prev <= 1 && fps < 31) desired = 2
        else if (prev === 2 && fps > 37) desired = 1
      } else {
        if (prev === 0 && fps < 34) desired = 1
        else if (prev === 1 && fps > 46) desired = 0
        else if (prev <= 1 && fps < 24) desired = 2
        else if (prev === 2 && fps > 30) desired = 1
      }
      // hysteresis: require 3 consecutive samples before changing tier
      if (desired !== prev) {
        adaptiveCounterRef.current += 1
        if (adaptiveCounterRef.current >= 3) {
          adaptiveCounterRef.current = 0
          return desired
        }
        return prev
      }
      adaptiveCounterRef.current = 0
      return prev
    })
  }, [fps, qualityPreset])

  useEffect(() => {
    const onVisibility = () => setTabVisible(!document.hidden)
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  useEffect(() => {
    setThermalScore((prev) => {
      const lowCut = qualityPreset === 'cinematic' ? 46 : qualityPreset === 'balanced' ? 42 : 36
      const highCut = qualityPreset === 'cinematic' ? 56 : qualityPreset === 'balanced' ? 50 : 44

      let desired = prev
      if (!tabVisible) desired = Math.max(0, prev - 2)
      else if (fps < lowCut) desired = Math.min(10, prev + 1)
      else if (fps > highCut) desired = Math.max(0, prev - 1)

      if (desired !== prev) {
        thermalCounterRef.current += 1
        if (thermalCounterRef.current >= 2) {
          thermalCounterRef.current = 0
          return desired
        }
        return prev
      }
      thermalCounterRef.current = 0
      return prev
    })
  }, [fps, qualityPreset, tabVisible])

  useEffect(() => {
    runtimeProfileRef.current = runtimeProfile
  }, [runtimeProfile])

  const loadGraphFromStatic = useCallback(async () => {
    const res = await fetch('/data/portfolio_graph.json', { cache: 'no-store' })
    if (!res.ok) return false
    const data = normalizeGithubGraph(await res.json())
    if (!data?.nodes?.length) return false
    setPortfolioGraph(data)
    setGraphSource('static')
    setGithubError('')
    return true
  }, [])

  const loadGraphLive = useCallback(async (username, opts = {}) => {
    const clean = (username || '').trim()
    if (!clean) return

    const includePrivate = opts.includePrivate ?? includePrivateRepos
    const authToken = (opts.token ?? githubTokenDraft).trim()

    setGithubLoading(true)
    setGithubError('')

    try {
      const endpoint = `${API_BASE_URL}/api/github/${encodeURIComponent(clean)}?max_repos=80&include_private=${includePrivate ? 1 : 0}`
      const headers = authToken ? { Authorization: `Bearer ${authToken}` } : undefined
      const res = await fetch(endpoint, { cache: 'no-store', headers })
      if (!res.ok) throw new Error(`GitHub API ${res.status}`)
      const data = normalizeGithubGraph(await res.json())
      if (!data?.nodes?.length) throw new Error('No repositories found')

      setPortfolioGraph(data)
      setGraphSource('live')
      setGithubError('')
      localStorage.setItem('quantumgit:github-user', clean)
      localStorage.setItem('quantumgit:include-private', includePrivate ? '1' : '0')
    } catch (err) {
      const fallbackOk = await loadGraphFromStatic()
      setGraphSource(fallbackOk ? 'static' : 'none')
      setGithubError(fallbackOk ? 'Live API unavailable, showing local graph fallback.' : `Live graph failed: ${err.message}`)
    } finally {
      setGithubLoading(false)
    }
  }, [loadGraphFromStatic, includePrivateRepos, githubTokenDraft])

  const enqueueWindowState = useCallback((payload) => {
    pendingWindowStateRef.current = payload
    if (windowStateRafRef.current) return

    windowStateRafRef.current = requestAnimationFrame(() => {
      const next = pendingWindowStateRef.current
      pendingWindowStateRef.current = null
      windowStateRafRef.current = 0
      if (!next) return
      setWindowCount(next.window_count || 0)
      setWindowsMap(next.windows || {})
      setEntanglements(next.entanglements || [])
    })
  }, [])

  useEffect(() => {
    const remembered = localStorage.getItem('quantumgit:github-user')
    const rememberedPrivate = localStorage.getItem('quantumgit:include-private')
    const user = remembered && remembered.trim() ? remembered.trim() : DEFAULT_GITHUB_USERNAME
    const includePrivate = rememberedPrivate === '1'
    setGithubUsername(user)
    setGithubDraft(user)
    setIncludePrivateRepos(includePrivate)
    loadGraphLive(user, { includePrivate })
  }, [loadGraphLive])

  useEffect(() => {
    if (viewMode !== 'portfolio' || !evolutionAutoPlay) return
    const timer = setInterval(() => {
      setEvolutionProgress((prev) => {
        const next = prev + 0.01
        return next > 1 ? 0 : next
      })
    }, 120)
    return () => clearInterval(timer)
  }, [viewMode, evolutionAutoPlay])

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

    s.on('state_update', enqueueWindowState)

    s.on('entanglement_update', enqueueWindowState)

    s.on('entangled_particles', (p) => {
      const src = p?.source_window_id
      if (!src) return
      const nextParticles = p.particles || []
      setRemoteByWindow((prev) => {
        const prevParticles = prev[src] || []
        if (prevParticles.length === nextParticles.length && nextParticles.length > 0) {
          const a = prevParticles[0]
          const b = nextParticles[0]
          if (
            a?.id === b?.id &&
            Math.abs((a?.position?.[0] || 0) - (b?.position?.[0] || 0)) < 0.001 &&
            Math.abs((a?.position?.[1] || 0) - (b?.position?.[1] || 0)) < 0.001 &&
            Math.abs((a?.position?.[2] || 0) - (b?.position?.[2] || 0)) < 0.001
          ) {
            return prev
          }
        }
        return { ...prev, [src]: nextParticles }
      })
    })

    s.on('particle_forces', (p) => {
      const forces = p?.forces || []
      forcesRef.current = forces

      const now = performance.now()
      const sampleMs = runtimeProfileRef.current?.forceHudSampleMs || 80
      if (now - forceHudTsRef.current < sampleMs) return
      forceHudTsRef.current = now

      if (!forces.length) {
        setForceFluxHud(0)
        setForceDirectionHud({ x: 0, y: 0, z: 0 })
        return
      }

      const sample = Math.min(36, forces.length)
      let sumMag = 0
      let sumX = 0
      let sumY = 0
      let sumZ = 0
      for (let i = 0; i < sample; i++) {
        const fx = forces[i]?.[0] || 0
        const fy = forces[i]?.[1] || 0
        const fz = forces[i]?.[2] || 0
        const mag = Math.sqrt(fx * fx + fy * fy + fz * fz)
        sumMag += mag
        sumX += fx
        sumY += fy
        sumZ += fz
      }

      const avgMag = sumMag / sample
      setForceFluxHud(Math.min(1, avgMag * 28))
      setForceDirectionHud({
        x: sumX / sample,
        y: sumY / sample,
        z: sumZ / sample,
      })
    })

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

    s.on('choreography_state', (p) => {
      if (!p) return
      setChoreographyLeader(p.leader_window_id || '')
      if (typeof p.phase === 'number') {
        setChoreographyPhase(Math.max(0, Math.min(1, p.phase)))
      }
      if (typeof p.enabled === 'boolean') {
        setChoreographyEnabled(p.enabled)
      }
    })

    setSocket(s)
    return () => {
      if (windowStateRafRef.current) {
        cancelAnimationFrame(windowStateRafRef.current)
        windowStateRafRef.current = 0
      }
      s.close()
    }
  }, [enqueueWindowState])

  // ── window position sync ───────────────────────────────────
  useEffect(() => {
    if (!socket || !windowId) return
    const interval = setInterval(() => {
      socket.emit('window_moved', {
        window_id: windowId,
        position: { x: window.screenX, y: window.screenY, width: window.innerWidth, height: window.innerHeight },
      })
    }, runtimeProfile.windowSyncMs)
    return () => clearInterval(interval)
  }, [socket, windowId, runtimeProfile.windowSyncMs])

  // ── merge energy decay ─────────────────────────────────────
  useEffect(() => {
    const t = setInterval(() => {
      setMergeEnergy((v) => Math.max(0, v - runtimeProfile.mergeDecayStep))
    }, runtimeProfile.mergeTickMs)
    return () => clearInterval(t)
  }, [runtimeProfile.mergeTickMs, runtimeProfile.mergeDecayStep])

  // ── keyboard shortcut ──────────────────────────────────────
  useEffect(() => {
    const onKey = (e) => { if (e.key.toLowerCase() === 'm') sendMergePulse(1) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sendMergePulse])

  // ── computed state ─────────────────────────────────────────
  const remoteTargetScoring = useMemo(() => {
    if (!windowId || !windowsMap[windowId]) return { id: '', score: 0, scores: {} }
    const me = windowsMap[windowId]?.position
    const scores = {}
    let bestId = ''
    let bestScore = -1

    Object.values(windowsMap).forEach(w => {
      if (!w || w.id === windowId) return
      const d = edgeDistance(me, w.position)

      const proximity = 1 / (1 + d / 1200)
      let entStrength = 0
      for (let i = 0; i < entanglements.length; i++) {
        const ent = entanglements[i]
        if ((ent.window1 === windowId && ent.window2 === w.id) || (ent.window2 === windowId && ent.window1 === w.id)) {
          entStrength = Math.max(entStrength, ent.strength || 0)
        }
      }

      const score = entStrength * 0.72 + proximity * 0.28
      scores[w.id] = score
      if (score > bestScore) {
        bestScore = score
        bestId = w.id
      }
    })

    return { id: bestId, score: bestScore, scores }
  }, [windowId, windowsMap, entanglements])

  useEffect(() => {
    if (!remoteTargetScoring.id) {
      setFocusRemoteId('')
      return
    }

    setFocusRemoteId((prev) => {
      if (!prev || !remoteTargetScoring.scores[prev]) return remoteTargetScoring.id
      const prevScore = remoteTargetScoring.scores[prev] || 0
      const nextScore = remoteTargetScoring.score || 0
      if (nextScore > prevScore + 0.09) return remoteTargetScoring.id
      return prev
    })
  }, [remoteTargetScoring])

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

  const choreographyOwner = useMemo(() => {
    const ids = Object.values(windowsMap || {}).map((w) => w?.id).filter(Boolean).sort()
    return ids[0] || windowId || ''
  }, [windowsMap, windowId])

  const choreographyLeaderActive = choreographyEnabled && splitBlend > 0.55 && choreographyOwner === windowId

  useEffect(() => {
    const target = splitMode ? Math.min(1, 0.74 + Math.min(0.3, (windowCount - 2) * 0.12)) : 0
    let rafId = 0

    const animate = () => {
      setSplitBlend((prev) => {
        const next = lerpNumber(prev, target, 0.13)
        const done = Math.abs(next - target) < 0.002
        if (!done) rafId = requestAnimationFrame(animate)
        return done ? target : next
      })
    }

    rafId = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(rafId)
  }, [splitMode])

  const localLeft = useMemo(() => {
    if (!splitMode || !windowId || !focusRemoteId) return true
    const me = windowsMap[windowId]?.position
    const other = windowsMap[focusRemoteId]?.position
    if (!me || !other) return true
    return me.x + me.width * 0.5 <= other.x + other.width * 0.5
  }, [splitMode, windowId, focusRemoteId, windowsMap])

  const peerFactor = clampNumber((windowCount - 1) / 4, 0, 1)
  const separation = (3.7 + peerFactor * 1.5) * splitBlend
  const localCenter = [localLeft ? -separation : separation, 0, 0]
  const remoteCenter = [localLeft ? separation : -separation, 0, 0]

  const bondStrength = useMemo(() => {
    const explicit = activeEntanglement?.strength || 0
    const inferred = splitMode ? Math.min(1, (remoteTargetScoring.score || 0) * 0.62) : 0
    return Math.max(explicit, inferred)
  }, [activeEntanglement, splitMode, remoteTargetScoring])
  const bondActive = splitMode ? !!focusRemoteId : !!activeEntanglement

  const stability = Math.max(0.02, 1 - complexityScore)

  // color palette based on complexity
  const heat = smoothstep(complexityScore, 0.18, 0.92)
  const localColor = lerpColor([0.2, 0.92, 0.9], [1.0, 0.32, 0.58], heat)
  const localColorShifted = lerpColor(localColor, [0.66, 0.82, 1.0], peerFactor * 0.24)
  const shellColor = lerpColor([0.06, 0.28, 0.35], [0.44, 0.1, 0.26], heat)
  const remoteColor = [0.88, 0.44, 1.0]
  const remoteShell = [0.36, 0.18, 0.5]

  const remoteParticles = focusRemoteId ? remoteByWindow[focusRemoteId] || [] : []
  const showRemoteAtom = splitBlend > 0.06 && !!focusRemoteId

  const graphViewData = useMemo(() => {
    if (!portfolioGraph?.nodes?.length) return null

    const rawNodes = portfolioGraph.nodes
    const rawLinks = portfolioGraph.links || []
    const search = graphSearch.trim().toLowerCase()

    const filteredLinksByType = rawLinks.filter((link) => {
      const flowPass = graphFlowFilter === 'all' || (link.flow || 'similarity') === graphFlowFilter
      const weightPass = Number(link.weight || 0) >= graphMinWeight - 1e-9
      return flowPass && weightPass
    })

    const searchIds = new Set(
      rawNodes
        .filter((node) => {
          if (!search) return true
          const haystack = [
            node.fullName,
            node.label,
            node.language,
            ...(Array.isArray(node.topics) ? node.topics : []),
            node.description,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
          return haystack.includes(search)
        })
        .map((n) => n.id),
    )

    const focusedId = focusedRepo?.id || ''
    let visibleIds = new Set(searchIds)

    if (graphIsolateFocused && focusedId && visibleIds.has(focusedId)) {
      const neighborIds = new Set([focusedId])
      filteredLinksByType.forEach((link) => {
        if (link.source === focusedId || link.target === focusedId) {
          neighborIds.add(link.source)
          neighborIds.add(link.target)
        }
      })
      visibleIds = new Set([...visibleIds].filter((id) => neighborIds.has(id)))
    }

    const nodes = rawNodes.filter((node) => visibleIds.has(node.id))
    const links = filteredLinksByType.filter((link) => visibleIds.has(link.source) && visibleIds.has(link.target))

    return {
      metadata: portfolioGraph.metadata || {},
      nodes,
      links,
      totals: {
        nodes: rawNodes.length,
        links: rawLinks.length,
      },
    }
  }, [portfolioGraph, graphSearch, graphFlowFilter, graphMinWeight, graphIsolateFocused, focusedRepo])

  useEffect(() => {
    if (!focusedRepo || !graphViewData?.nodes?.length) return
    const stillVisible = graphViewData.nodes.some((node) => node.id === focusedRepo.id)
    if (!stillVisible) setFocusedRepo(null)
  }, [graphViewData, focusedRepo])

  const graphStats = useMemo(() => {
    if (!portfolioGraph?.nodes?.length) return null
    const nodes = portfolioGraph.nodes
    const links = portfolioGraph.links || []
    const visibleNodes = graphViewData?.nodes || nodes
    const visibleLinks = graphViewData?.links || links
    const meta = portfolioGraph.metadata || {}
    const totalStars = nodes.reduce((sum, node) => sum + (node.stars || 0), 0)
    const topRepo = nodes.reduce((best, node) => ((node.stars || 0) > (best?.stars || 0) ? node : best), null)
    const privateCount = nodes.reduce((sum, node) => sum + (node.visibility === 'private' ? 1 : 0), 0)
    const temporalEdges = links.reduce((sum, l) => sum + (l.flow === 'temporal' ? 1 : 0), 0)
    const similarityEdges = links.reduce((sum, l) => sum + (l.flow === 'similarity' ? 1 : 0), 0)
    const languages = new Set(nodes.map((n) => n.language || 'Unknown'))
    const visibleLanguages = new Set(visibleNodes.map((n) => n.language || 'Unknown'))
    const avgStars = nodes.length ? totalStars / nodes.length : 0
    const focusedId = focusedRepo?.id
    const focusedLinks = focusedId
      ? links.filter((l) => l.source === focusedId || l.target === focusedId)
      : []
    const focusedStrongest = focusedLinks.reduce((best, link) => Math.max(best, Number(link.weight || 0)), 0)
    const focusedTemporal = focusedLinks.filter((l) => l.flow === 'temporal').length
    const focusedSimilarity = focusedLinks.filter((l) => l.flow === 'similarity').length

    return {
      visibleRepos: visibleNodes.length,
      visibleLinks: visibleLinks.length,
      totalRepos: nodes.length,
      totalLinks: links.length,
      totalStars,
      avgStars,
      languageCount: languages.size,
      visibleLanguageCount: visibleLanguages.size,
      topRepo,
      focused: focusedRepo,
      privateCount,
      temporalEdges,
      similarityEdges,
      avgWeight: meta.avgLinkWeight || 0,
      privateIncluded: !!meta.privateIncluded,
      focusedConnections: focusedLinks.length,
      focusedStrongest,
      focusedTemporal,
      focusedSimilarity,
    }
  }, [portfolioGraph, graphViewData, focusedRepo])

  const analyzeCode = () => {
    if (!socket || !codeInput.trim()) return
    socket.emit('analyze_code', { code: codeInput })
  }

  useEffect(() => {
    if (!socket) return
    socket.emit('set_choreography_mode', {
      enabled: choreographyEnabled,
      mode: 'entangled_orbit',
    })
  }, [socket, choreographyEnabled])

  useEffect(() => {
    if (!socket || !windowId || !choreographyLeaderActive) return

    const cycleMs = 24000
    const epoch = Date.now() - choreographyPhase * cycleMs
    choreographyEpochRef.current = epoch

    const interval = setInterval(() => {
      const phase = ((Date.now() - epoch) % cycleMs) / cycleMs
      setChoreographyPhase(phase)
      socket.emit('choreography_tick', {
        enabled: true,
        window_id: windowId,
        mode: 'entangled_orbit',
        phase,
        cycle_ms: cycleMs,
      })
    }, runtimeProfile.choreographyTickMs)

    return () => clearInterval(interval)
  }, [socket, windowId, choreographyLeaderActive, runtimeProfile.choreographyTickMs])

  // ── render ─────────────────────────────────────────────────
  return (
    <motion.div
      className={`app ${uiReady ? 'ready' : ''}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: uiReady ? 1 : 0 }}
      transition={{ duration: 0.5 }}
    >
      <div className="cinematic-vignette" />
      <AnimatePresence>
        {modeCutOpacity > 0.01 && (
          <motion.div
            className="mode-cut-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: modeCutOpacity }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
          />
        )}
      </AnimatePresence>

      {/* ─── Perf Chip ──────────────────────────────────────── */}
      <motion.div
        className="perf-chip"
        title="Adaptive renderer sample"
        initial={{ opacity: 0, x: 10 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.6, duration: 0.4 }}
        whileHover={{ scale: 1.05 }}
      >
        <Cpu size={9} color={fps < 30 ? '#ff6882' : '#6dfbcf'} style={{ marginRight: 4, verticalAlign: 'middle' }} />
        {fps} fps {adaptiveTier > 0 ? `• T${adaptiveTier}` : ''} • {runtimeProfile.modeLabel}
      </motion.div>

      {/* ─── Top Status Bar ─────────────────────────────────── */}
      <motion.header
        className="status-bar"
        initial={{ y: -60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      >
        {/* Connection pill */}
        <motion.div
          className={`status-pill ${isConnected ? 'connected' : 'disconnected'}`}
          layout
          animate={{ scale: [1, 1.04, 1] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        >
          {isConnected
            ? <Wifi size={10} color="#031510" style={{ flexShrink: 0 }} />
            : <WifiOff size={10} color="#ff7060" style={{ flexShrink: 0 }} />}
          <span className="status-dot" />
          {isConnected ? 'Online' : 'Offline'}
        </motion.div>

        {/* Stats row */}
        <div className="stats-row">
          {[
            { label: 'Window', value: windowId ? windowId.slice(-6) : '—' },
            { label: 'Peers', value: windowCount, glow: windowCount > 1 },
            { label: 'Mode', value: splitBlend > 0.5 ? 'Split' : 'Nucleus' },
            { label: 'Quality', value: qualityPreset },
            { label: 'Hybrid', value: hybridMode === 'auto' ? 'auto' : hybridMode === 'max-fps' ? 'max fps' : 'eco' },
            bondActive && { label: 'Bond', value: `${(bondStrength * 100).toFixed(0)}%`, glow: true },
            { label: 'Complexity', value: `${(complexityScore * 100).toFixed(0)}%` },
          ].filter(Boolean).map((s, i) => (
            <motion.div
              key={s.label}
              className={`stat${s.glow ? ' glow' : ''}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 + i * 0.04, duration: 0.3 }}
            >
              <span className="stat-label">{s.label}</span>
              <motion.span
                className="stat-value"
                key={String(s.value)}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
              >
                {s.value}
              </motion.span>
            </motion.div>
          ))}
        </div>

        {/* Controls */}
        <div className="controls-group">
          <ControlButton
            icon={Hand}
            label="Hand"
            active={trackingEnabled}
            onClick={() => setTrackingEnabled(v => !v)}
            title="Toggle hand gesture tracking"
          />
          <ControlButton
            icon={User}
            label="Head"
            active={headTrackingEnabled}
            onClick={() => setHeadTrackingEnabled(v => !v)}
            title="Toggle head tracking"
          />
          <ControlButton
            icon={viewMode === 'quantum' ? Globe : Atom}
            label={viewMode === 'quantum' ? 'Graph' : 'Atom'}
            onClick={triggerModeSwitch}
            variant="accent"
            title="Switch between Quantum Atom and Portfolio Graph view"
          />
          <ControlButton
            icon={Film}
            label="Choreo"
            active={choreographyEnabled}
            onClick={() => setChoreographyEnabled(v => !v)}
            title="Synchronize camera keyframes across windows"
          />
          <ControlButton
            icon={Monitor}
            label={
              qualityPreset === 'performance' ? 'Perf'
                : qualityPreset === 'cinematic' ? 'Cine'
                  : 'Balanced'
            }
            onClick={() => setQualityPreset(q => q === 'performance' ? 'balanced' : q === 'balanced' ? 'cinematic' : 'performance')}
            title="Cycle render quality preset"
          />
          {/* Hybrid mode segmented control */}
          <div className="hybrid-selector">
            <motion.button
              className={`hybrid-seg${hybridMode === 'auto' ? ' active' : ''}`}
              onClick={() => setHybridMode('auto')}
              title="Intelligent thermal/performance heuristics"
              whileHover={{ backgroundColor: 'rgba(20,35,40,0.6)' }}
              whileTap={{ scale: 0.94 }}
            >
              <Zap size={9} style={{ marginRight: 3 }} />
              Auto
            </motion.button>
            <motion.button
              className={`hybrid-seg${hybridMode === 'max-fps' ? ' active fps-active' : ''}`}
              onClick={() => setHybridMode('max-fps')}
              title="Maximize frame rate and visual fidelity"
              whileHover={{ backgroundColor: 'rgba(14,25,45,0.6)' }}
              whileTap={{ scale: 0.94 }}
            >
              <TrendingUp size={9} style={{ marginRight: 3 }} />
              FPS
            </motion.button>
            <motion.button
              className={`hybrid-seg${hybridMode === 'max-battery' ? ' active battery-active' : ''}`}
              onClick={() => setHybridMode('max-battery')}
              title="Reduce CPU/GPU load, lower refresh rates"
              whileHover={{ backgroundColor: 'rgba(30,22,10,0.6)' }}
              whileTap={{ scale: 0.94 }}
            >
              <Battery size={9} style={{ marginRight: 3 }} />
              Eco
            </motion.button>
          </div>
        </div>
      </motion.header>

      {/* ─── Live Ticker Bar ────────────────────────────────── */}
      <StatusTicker
        fps={fps}
        isConnected={isConnected}
        windowCount={windowCount}
        viewMode={viewMode}
        qualityPreset={qualityPreset}
        complexityScore={complexityScore}
        mergeEnergy={mergeEnergy}
        bondStrength={bondStrength}
        bondActive={bondActive}
        graphStats={graphStats}
        runtimeProfile={runtimeProfile}
        splitBlend={splitBlend}
      />

      {/* ─── Tracking HUD ───────────────────────────────────── */}
      <HudPanel
        title="Tracking"
        icon={Activity}
        accentColor="#f2b95d"
        style={{ top: 98, right: 10 }}
        show={trackingEnabled || headTrackingEnabled}
      >
        {trackingEnabled && (
          <HudRow
            label="Hand"
            value={hand.status}
            icon={Hand}
            accent="#f2b95d"
            valueAccent="#ffd68a"
          />
        )}
        {trackingEnabled && (
          <HudRow
            label="Pinch"
            value={`${(hand.strength * 100).toFixed(0)}%`}
            icon={Zap}
            accent="#f2b95d"
            valueAccent="#ffd68a"
          />
        )}
        {headTrackingEnabled && (
          <HudRow
            label="Head"
            value={head.status}
            icon={User}
            accent="#f2b95d"
            valueAccent="#ffd68a"
          />
        )}
      </HudPanel>

      {/* ─── Interaction Telemetry HUD ──────────────────────── */}
      <HudPanel
        title="Interaction Telemetry"
        icon={Activity}
        accentColor="#6dfbcf"
        style={{ left: 10, bottom: 60 }}
        show={viewMode === 'quantum'}
      >
        <HudRow label="Entanglement" value={`${(bondStrength * 100).toFixed(0)}%`} icon={Link} accent="#8cb8b3" valueAccent="#6dfbcf" />
        <HudRow label="Merge Energy" value={`${(mergeEnergy * 100).toFixed(0)}%`} icon={Zap} accent="#8cb8b3" valueAccent="#f2b95d" />
        <HudRow label="Force Flux" value={`${(forceFluxHud * 100).toFixed(0)}%`} icon={Activity} accent="#8cb8b3" valueAccent="#7fc7ff" />
        <HudRow label="Boost" value={`${(interactionBoostHud * 100).toFixed(0)}%`} icon={TrendingUp} accent="#8cb8b3" valueAccent="#c2f8ff" />
        <HudRow
          label="Force Dir"
          value={`x${forceDirectionHud.x.toFixed(2)} y${forceDirectionHud.y.toFixed(2)} z${forceDirectionHud.z.toFixed(2)}`}
          icon={Navigation}
          accent="#8cb8b3"
          valueAccent="#b7e5ff"
          mono
        />
        <HudBar value={forceFluxHud} color="#6dfbcf" />
      </HudPanel>

      {/* ─── Code Panel ─────────────────────────────────────── */}
      <AnimatePresence>
        {viewMode === 'quantum' && (
          <motion.div
            className="code-panel"
            style={{ bottom: 12, left: 12 }}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.3 }}
          >
            <motion.button
              className="code-toggle"
              onClick={() => setCodePanelOpen(v => !v)}
              whileHover={{ color: '#6dfbcf' }}
              style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%' }}
            >
              <Code2 size={11} />
              <span>Code Analyzer</span>
              <motion.span
                animate={{ rotate: codePanelOpen ? 90 : 0 }}
                transition={{ duration: 0.2 }}
                style={{ marginLeft: 'auto' }}
              >
                <ChevronRight size={11} />
              </motion.span>
            </motion.button>
            <AnimatePresence>
              {codePanelOpen && (
                <motion.div
                  className="code-body"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  style={{ overflow: 'hidden' }}
                >
                  <div style={{ paddingTop: 4 }}>
                    <textarea
                      value={codeInput}
                      onChange={(e) => setCodeInput(e.target.value)}
                      placeholder="Paste code to map complexity → particle behavior..."
                    />
                    <ControlButton
                      icon={BarChart2}
                      label="Analyze"
                      onClick={analyzeCode}
                      variant="default"
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── Merge Pulse Hint ───────────────────────────────── */}
      <motion.div
        className="hint"
        initial={{ opacity: 0 }}
        animate={{ opacity: 0.5 }}
        transition={{ delay: 1.2, duration: 0.6 }}
      >
        Press <kbd>M</kbd> or pinch to merge
      </motion.div>

      {/* ─── Portfolio Graph Panel ──────────────────────────── */}
      <AnimatePresence>
        {viewMode === 'portfolio' && graphStats && (
          <motion.aside
            className="graph-panel"
            initial={{ x: -40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -30, opacity: 0 }}
            transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
          >
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 2 }}>
              <motion.div animate={{ rotate: [0, 360] }} transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}>
                <Globe size={13} color="#6dfbcf" strokeWidth={2} />
              </motion.div>
              <div className="graph-panel-title">Repository Graph</div>
            </div>

            {/* GitHub fetch */}
            <div className="graph-fetch-row">
              <div style={{ position: 'relative', flex: 1 }}>
                <Search size={10} color="#8cb8b3" style={{ position: 'absolute', left: 7, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                <input
                  value={githubDraft}
                  onChange={(e) => setGithubDraft(e.target.value)}
                  placeholder="GitHub username"
                  style={{ paddingLeft: 22 }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const next = githubDraft.trim() || githubUsername
                      setGithubUsername(next)
                      loadGraphLive(next, { includePrivate: includePrivateRepos, token: githubTokenDraft })
                    }
                  }}
                />
              </div>
              <motion.button
                className="graph-fetch-row button"
                onClick={() => {
                  const next = githubDraft.trim() || githubUsername
                  setGithubUsername(next)
                  loadGraphLive(next, { includePrivate: includePrivateRepos, token: githubTokenDraft })
                }}
                disabled={githubLoading}
                whileHover={githubLoading ? {} : { scale: 1.05 }}
                whileTap={githubLoading ? {} : { scale: 0.94 }}
                style={{
                  borderRadius: 8, border: '1px solid rgba(109,251,207,0.3)',
                  background: 'rgba(16,34,30,0.78)', color: '#6dfbcf',
                  fontSize: 11, padding: '6px 10px', cursor: githubLoading ? 'default' : 'pointer',
                  fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 5,
                  opacity: githubLoading ? 0.65 : 1,
                }}
              >
                {githubLoading
                  ? <motion.div animate={{ rotate: 360 }} transition={{ duration: 0.9, repeat: Infinity, ease: 'linear' }}>
                    <Loader2 size={11} color="#6dfbcf" />
                  </motion.div>
                  : <RefreshCw size={11} color="#6dfbcf" />}
                {githubLoading ? 'Loading' : 'Load'}
              </motion.button>
            </div>

            <div className="graph-fetch-row compact">
              <label className="graph-check">
                <input
                  type="checkbox"
                  checked={includePrivateRepos}
                  onChange={(e) => setIncludePrivateRepos(e.target.checked)}
                />
                {includePrivateRepos
                  ? <Lock size={10} color="#f2b95d" />
                  : <Unlock size={10} color="#8cb8b3" />}
                Include private
              </label>
              <input
                type="password"
                value={githubTokenDraft}
                onChange={(e) => setGithubTokenDraft(e.target.value)}
                placeholder="GitHub token (optional)"
              />
            </div>

            {/* Search */}
            <div className="graph-fetch-row">
              <div style={{ position: 'relative', flex: 1 }}>
                <Search size={10} color="#8cb8b3" style={{ position: 'absolute', left: 7, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                <input
                  value={graphSearch}
                  onChange={(e) => setGraphSearch(e.target.value)}
                  placeholder="Search repo, language, topic"
                  style={{ paddingLeft: 22 }}
                />
              </div>
              <AnimatePresence>
                {graphSearch && (
                  <motion.button
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0, opacity: 0 }}
                    onClick={() => setGraphSearch('')}
                    whileHover={{ scale: 1.1 }}
                    style={{
                      borderRadius: 8, border: '1px solid rgba(255,104,130,0.3)',
                      background: 'rgba(40,12,18,0.6)', color: '#ff6882',
                      fontSize: 11, padding: '6px 8px', cursor: 'pointer',
                      fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 4,
                    }}
                  >
                    <X size={10} /> Clear
                  </motion.button>
                )}
              </AnimatePresence>
            </div>

            {/* Filters */}
            <div className="graph-control-row">
              <label className="graph-check">
                <Filter size={10} color="#8cb8b3" />
                <select
                  className="graph-select"
                  value={graphFlowFilter}
                  onChange={(e) => setGraphFlowFilter(e.target.value)}
                >
                  <option value="all">All Flows</option>
                  <option value="similarity">Similarity</option>
                  <option value="temporal">Temporal</option>
                </select>
              </label>
              <label className="graph-check">
                <input
                  type="checkbox"
                  checked={graphIsolateFocused}
                  onChange={(e) => setGraphIsolateFocused(e.target.checked)}
                />
                <Eye size={10} color="#8cb8b3" />
                Isolate
              </label>
            </div>

            {/* Weight slider */}
            <div className="graph-range-row">
              <SlidersHorizontal size={10} color="#8cb8b3" />
              <span className="graph-panel-mini">Min Weight</span>
              <input
                className="evolution-slider"
                type="range"
                min="0" max="1" step="0.01"
                value={graphMinWeight}
                onChange={(e) => setGraphMinWeight(Number(e.target.value))}
              />
              <span className="evolution-value">{graphMinWeight.toFixed(2)}</span>
            </div>

            {/* Source badge */}
            <motion.div
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 5,
                padding: '2px 8px',
                borderRadius: 999,
                background: graphSource === 'live' ? 'rgba(109,251,207,0.1)' : 'rgba(242,185,93,0.1)',
                border: `1px solid ${graphSource === 'live' ? 'rgba(109,251,207,0.2)' : 'rgba(242,185,93,0.2)'}`,
                fontSize: 9, letterSpacing: '0.07em', textTransform: 'uppercase',
                color: graphSource === 'live' ? '#6dfbcf' : '#f2b95d',
              }}
              animate={{ scale: [1, 1.02, 1] }}
              transition={{ duration: 3, repeat: Infinity }}
            >
              <span style={{ width: 5, height: 5, borderRadius: '50%', background: 'currentColor', display: 'inline-block' }} />
              {graphSource}
            </motion.div>

            {/* Help block */}
            <div className="graph-help-block">
              <div className="graph-panel-subtitle">How To Read</div>
              <div className="graph-panel-mini">Node size ↔ popularity. Brighter links = stronger weight.</div>
              <div className="graph-panel-mini">Temporal = chronology; Similarity = semantic proximity.</div>
            </div>

            {/* Evolution */}
            <div className="evolution-row">
              <motion.button
                className="evolution-toggle"
                onClick={() => setEvolutionAutoPlay(v => !v)}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.93 }}
                style={{ display: 'flex', alignItems: 'center', gap: 4 }}
              >
                {evolutionAutoPlay
                  ? <><Pause size={10} /> Pause</>
                  : <><Play size={10} /> Play</>
                }
              </motion.button>
              <input
                className="evolution-slider"
                type="range" min="0" max="100" step="1"
                value={Math.round(evolutionProgress * 100)}
                onChange={(e) => setEvolutionProgress(Number(e.target.value) / 100)}
              />
              <span className="evolution-value">{Math.round(evolutionProgress * 100)}%</span>
            </div>

            {/* Error */}
            <AnimatePresence>
              {githubError && (
                <motion.div
                  className="graph-panel-error"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                >
                  {githubError}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Stat rows */}
            {[
              { label: 'Visible Repos', value: graphStats.visibleRepos, icon: Globe },
              { label: 'Visible Links', value: graphStats.visibleLinks, icon: Activity },
              { label: 'Total Repos', value: graphStats.totalRepos, icon: BarChart2 },
              { label: 'Connections', value: graphStats.totalLinks, icon: Link },
              { label: 'Total Stars', value: graphStats.totalStars.toLocaleString(), icon: Star },
              { label: 'Avg Stars', value: graphStats.avgStars.toFixed(1), icon: TrendingUp },
              { label: 'Languages', value: `${graphStats.visibleLanguageCount}/${graphStats.languageCount}`, icon: Code2 },
              { label: 'Private', value: graphStats.privateCount, icon: Lock },
              { label: 'Similarity', value: graphStats.similarityEdges, icon: GitFork },
              { label: 'Temporal', value: graphStats.temporalEdges, icon: TrendingUp },
              { label: 'Avg Weight', value: graphStats.avgWeight.toFixed(2), icon: BarChart2 },
            ].map((row, i) => (
              <motion.div
                key={row.label}
                className="graph-panel-row"
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.04 + i * 0.025, duration: 0.25 }}
                whileHover={
                  {
                    backgroundColor: 'rgba(109,191,184,0.06)', borderRadius: 6,
                    paddingLeft: 4, paddingRight: 4
                  }
                }
                style={{ cursor: 'default' }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  {row.icon && <row.icon size={10} color="#8cb8b3" />}
                  {row.label}
                </span>
                <motion.strong
                  key={String(row.value)}
                  initial={{ scale: 0.85, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.2 }}
                >
                  {row.value}
                </motion.strong>
              </motion.div>
            ))}

            {graphStats.privateIncluded && (
              <div className="graph-panel-mini" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <Lock size={9} color="#f2b95d" /> Authenticated — private repos included
              </div>
            )}

            <div className="graph-panel-divider" />

            {/* Top repo */}
            <div className="graph-panel-subtitle" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <Star size={9} color="#f2b95d" /> Top Repo
            </div>
            <motion.div
              className="graph-panel-value"
              key={graphStats.topRepo?.fullName}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              {graphStats.topRepo?.fullName || '—'}
            </motion.div>
            <div className="graph-panel-mini" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <Star size={9} color="#f2b95d" /> {graphStats.topRepo?.stars || 0} stars
            </div>

            <div className="graph-panel-divider" />

            {/* Removed inline focused repo stats to make way for the new detailed panel */}
          </motion.aside>
        )}
      </AnimatePresence>

      {/* ─── Premium Detailed Focus Panel (Origin Panel) ──────── */}
      <AnimatePresence>
        {viewMode === 'portfolio' && graphStats?.focused && (
          <motion.div
            className="detailed-focus-panel"
            initial={{ x: '100%', opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '100%', opacity: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="focus-panel-header">
              <div className="focus-panel-eyebrow">
                <span className="lang-dot" style={{ backgroundColor: graphStats.focused.color || '#fff' }} />
                {graphStats.focused.language || 'Unknown'}
              </div>
              <h2 className="focus-panel-title">{graphStats.focused.fullName}</h2>
              {graphStats.focused.visibility === 'private' && (
                <span className="focus-badge private"><Lock size={10} /> Private</span>
              )}
            </div>

            <div className="focus-panel-stats">
              <div className="focus-stat-block">
                <Star size={14} className="focus-icon amber" />
                <div className="focus-stat-value">{graphStats.focused.stars || 0}</div>
                <div className="focus-stat-label">Stars</div>
              </div>
              <div className="focus-stat-block">
                <GitFork size={14} className="focus-icon teal" />
                <div className="focus-stat-value">{graphStats.focused.forks || 0}</div>
                <div className="focus-stat-label">Forks</div>
              </div>
              {graphStats.focused.watchers !== undefined && (
                <div className="focus-stat-block">
                  <Eye size={14} className="focus-icon blue" />
                  <div className="focus-stat-value">{graphStats.focused.watchers}</div>
                  <div className="focus-stat-label">Watchers</div>
                </div>
              )}
            </div>

            <div className="focus-panel-body">
              {graphStats.focused.description ? (
                <p className="focus-panel-desc">{graphStats.focused.description}</p>
              ) : (
                <p className="focus-panel-desc muted">No description provided for this repository.</p>
              )}

              {Array.isArray(graphStats.focused.topics) && graphStats.focused.topics.length > 0 && (
                <div className="focus-panel-topics">
                  {graphStats.focused.topics.map(topic => (
                    <span key={topic} className="focus-topic-tag">{topic}</span>
                  ))}
                </div>
              )}

              <div className="focus-panel-meta">
                <div className="meta-row">
                  <span className="meta-label">Graph Links</span>
                  <span className="meta-value">{graphStats.focusedConnections || 0}</span>
                </div>
                {graphStats.focused.size && (
                  <div className="meta-row">
                    <span className="meta-label">Size</span>
                    <span className="meta-value">{Math.round((graphStats.focused.size || 0) / 1024)} MB</span>
                  </div>
                )}
                <div className="meta-row">
                  <span className="meta-label">Max Link Weight</span>
                  <span className="meta-value">{graphStats.focusedStrongest?.toFixed(2) || '0.00'}</span>
                </div>
              </div>

            </div>

            <div className="focus-panel-footer">
              <button
                className="focus-action-btn primary"
                onClick={() => window.open(graphStats.focused.url, '_blank')}
              >
                <Globe size={14} /> Open Repository
              </button>
              <button
                className="focus-action-btn secondary"
                onClick={() => setFocusedRepo(null)}
              >
                Dismiss
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── 3D Canvas + Interactive Overlay ───────────────── */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 1 }}>
        {experienceEnabled ? (
          <Suspense fallback={<div className="experience-loader">Loading 3D runtime...</div>}>
            <ExperienceCanvas
              qualityPreset={qualityPreset}
              renderQuality={renderQuality}
              setFps={setFps}
              viewMode={viewMode}
              splitBlend={splitBlend}
              mergeEnergy={mergeEnergy}
              bondStrength={bondStrength}
              headOffset={head.offset}
              choreographyEnabled={choreographyEnabled}
              choreographyPhase={choreographyPhase}
              localParticlesRef={localParticlesRef}
              forcesRef={forcesRef}
              localCenter={localCenter}
              remoteCenter={remoteCenter}
              localColorShifted={localColorShifted}
              shellColor={shellColor}
              remoteColor={remoteColor}
              remoteShell={remoteShell}
              stability={stability}
              showRemoteAtom={showRemoteAtom}
              remoteParticles={remoteParticles}
              socket={socket}
              windowId={windowId}
              graphViewData={graphViewData}
              portfolioGraph={portfolioGraph}
              setFocusedRepo={setFocusedRepo}
              evolutionProgress={evolutionProgress}
              focusedRepo={focusedRepo}
              modeTransition={modeTransition}
              adaptiveTier={adaptiveTier}
              onInteractionBoost={setInteractionBoostHud}
              runtimeProfile={runtimeProfile}
              hybridMode={hybridMode}
            />
          </Suspense>
        ) : (
          <div className="experience-shell">
            <motion.div
              className="experience-loader"
              animate={{ opacity: [0.6, 1, 0.6] }}
              transition={{ duration: 1.8, repeat: Infinity }}
              style={{ display: 'flex', alignItems: 'center', gap: 8 }}
            >
              <motion.div animate={{ rotate: 360 }} transition={{ duration: 1.4, repeat: Infinity, ease: 'linear' }}>
                <Atom size={14} color="#6dfbcf" />
              </motion.div>
              Preparing quantum renderer...
            </motion.div>
          </div>
        )}

        {/* Atom Interactive Overlay */}
        <AtomInteractiveOverlay
          mergeEnergy={mergeEnergy}
          bondStrength={bondStrength}
          bondActive={bondActive}
          viewMode={viewMode}
          splitBlend={splitBlend}
          onMergePulse={() => sendMergePulse(1)}
        />
      </div>

      {/* ─── Bond Indicator ─────────────────────────────────── */}
      <AnimatePresence>
        {viewMode === 'quantum' && bondActive && (
          <motion.div
            className="bond-indicator"
            initial={{ y: 20, opacity: 0, scale: 0.92 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 20, opacity: 0, scale: 0.92 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          >
            <motion.div
              animate={{ scale: [1, 1.3, 1] }}
              transition={{ duration: 1.6, repeat: Infinity }}
            >
              <span className="bond-dot" />
            </motion.div>
            <Link size={11} color="#041a15" />
            Quantum Link — {(bondStrength * 100).toFixed(0)}%
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── Choreo Indicator ───────────────────────────────── */}
      <AnimatePresence>
        {viewMode === 'quantum' && choreographyEnabled && splitBlend > 0.45 && (
          <motion.div
            className="bond-indicator info choreo-indicator"
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 16, opacity: 0 }}
            transition={{ duration: 0.28 }}
          >
            <Film size={10} color="#041a14" />
            <span className="bond-dot" />
            Choreo ·{' '}
            {choreographyLeader && choreographyLeader !== windowId ? 'Follower' : choreographyOwner === windowId ? 'Leader' : 'Follower'}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── No portfolio data ───────────────────────────────── */}
      <AnimatePresence>
        {viewMode === 'portfolio' && !portfolioGraph && (
          <motion.div
            className="bond-indicator info"
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 16, opacity: 0 }}
          >
            Run <code>tools/build_portfolio_graph.py</code> first
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

export default App
