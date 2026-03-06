import React, { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Sparkles, Stars } from '@react-three/drei'
import { MathUtils, Vector3 } from 'three'
import LoadingFallbackScene from './LoadingFallbackScene'

const QuantumModeScene = lazy(() => import('./QuantumModeScene'))
const PortfolioModeScene = lazy(() => import('./PortfolioModeScene'))
const PostFxStack = lazy(() => import('./PostFxStack'))

function sampleChoreoPose(phase, splitBlend) {
  const pts = [
    { p: [-3.8, 0.8, 12.1], l: [-0.8, 0.0, 0.0] },
    { p: [0.0, 2.2, 9.9], l: [0.0, 0.1, 0.0] },
    { p: [3.8, 0.8, 12.1], l: [0.8, 0.0, 0.0] },
    { p: [0.0, -1.5, 11.4], l: [0.0, -0.2, 0.0] },
  ]
  const max = pts.length
  const wrapped = ((phase % 1) + 1) % 1
  const at = wrapped * max
  const i = Math.floor(at)
  const j = (i + 1) % max
  const t = at - i
  const ease = t * t * (3 - 2 * t)
  const pa = pts[i]
  const pb = pts[j]

  const blend = 0.2 + splitBlend * 0.8
  return {
    position: [
      MathUtils.lerp(pa.p[0], pb.p[0], ease) * blend,
      MathUtils.lerp(pa.p[1], pb.p[1], ease),
      MathUtils.lerp(pa.p[2], pb.p[2], ease),
    ],
    lookAt: [
      MathUtils.lerp(pa.l[0], pb.l[0], ease) * blend,
      MathUtils.lerp(pa.l[1], pb.l[1], ease),
      MathUtils.lerp(pa.l[2], pb.l[2], ease),
    ],
  }
}

function SceneCameraRig({ viewMode, splitBlend, mergeEnergy, bondStrength, headOffset, choreographyEnabled, choreographyPhase, qualityPreset }) {
  const { camera } = useThree()
  const targetPos = useRef(new Vector3(0, 0, 14))
  const lookAtRef = useRef(new Vector3(0, 0, 0))
  const modeRef = useRef(viewMode)
  const transitionRef = useRef({
    active: false,
    start: 0,
    duration: 0.95,
    fromPos: new Vector3(0, 0, 14),
    toPos: new Vector3(0, 0, 14),
    fromLook: new Vector3(0, 0, 0),
    toLook: new Vector3(0, 0, 0),
  })

  const computeBaseTarget = (mode, elapsed) => {
    const lookX = (headOffset?.x || 0) * 0.55
    const lookY = (headOffset?.y || 0) * 0.45

    if (mode === 'portfolio') {
      return {
        pos: new Vector3(0, 8, 28),
        look: new Vector3(0, 0, 0),
      }
    }

    if (choreographyEnabled && splitBlend > 0.55) {
      const pose = sampleChoreoPose(choreographyPhase, splitBlend)
      return {
        pos: new Vector3(pose.position[0], pose.position[1], pose.position[2] - mergeEnergy * 0.4 + bondStrength * 0.5),
        look: new Vector3(pose.lookAt[0], pose.lookAt[1], pose.lookAt[2]),
      }
    }

    return {
      pos: new Vector3(
        MathUtils.clamp(lookX * (0.8 - splitBlend * 0.15), -0.9, 0.9),
        lookY * 0.6 + Math.sin(elapsed * 0.4) * 0.12,
        12.9 - splitBlend * 1.05 - mergeEnergy * 0.55 + bondStrength * 0.25,
      ),
      look: new Vector3(lookX * 0.2, lookY * 0.2, 0),
    }
  }

  useFrame((state) => {
    const camLerp = qualityPreset === 'cinematic' ? 0.03 : qualityPreset === 'performance' ? 0.08 : 0.05

    if (modeRef.current !== viewMode) {
      const nextTarget = computeBaseTarget(viewMode, state.clock.elapsedTime)
      transitionRef.current.active = true
      transitionRef.current.start = state.clock.elapsedTime
      transitionRef.current.fromPos.copy(camera.position)
      transitionRef.current.fromLook.copy(lookAtRef.current)
      transitionRef.current.toPos.copy(nextTarget.pos)
      transitionRef.current.toLook.copy(nextTarget.look)
      modeRef.current = viewMode
    }

    const transition = transitionRef.current
    if (transition.active) {
      const t = Math.min(1, (state.clock.elapsedTime - transition.start) / transition.duration)
      const eased = t * t * (3 - 2 * t)
      const rail = (1 - eased) * 0.85
      const swirlX = Math.sin(state.clock.elapsedTime * 3.1) * rail
      const swirlY = Math.cos(state.clock.elapsedTime * 2.4) * rail * 0.45

      targetPos.current.copy(transition.fromPos).lerp(transition.toPos, eased)
      targetPos.current.x += swirlX
      targetPos.current.y += swirlY
      lookAtRef.current.copy(transition.fromLook).lerp(transition.toLook, eased)

      if (t >= 0.999) {
        transition.active = false
      }
    } else {
      const base = computeBaseTarget(viewMode, state.clock.elapsedTime)
      targetPos.current.copy(base.pos)
      lookAtRef.current.copy(base.look)
    }

    camera.position.lerp(targetPos.current, camLerp)
    camera.lookAt(lookAtRef.current)
  })

  return null
}

function PerformanceRegulator({ onSample }) {
  const elapsedRef = useRef(0)
  const framesRef = useRef(0)

  useFrame((_, delta) => {
    elapsedRef.current += delta
    framesRef.current += 1

    if (elapsedRef.current >= 2.0) {
      const fps = framesRef.current / elapsedRef.current
      onSample(Math.round(fps))
      elapsedRef.current = 0
      framesRef.current = 0
    }
  })

  return null
}

const ExperienceCanvas = React.memo(function ExperienceCanvas({
  qualityPreset,
  renderQuality,
  setFps,
  viewMode,
  splitBlend,
  mergeEnergy,
  bondStrength,
  headOffset,
  choreographyEnabled,
  choreographyPhase,
  localParticlesRef,
  forcesRef,
  localCenter,
  remoteCenter,
  localColorShifted,
  shellColor,
  remoteColor,
  remoteShell,
  stability,
  showRemoteAtom,
  remoteParticles,
  socket,
  windowId,
  graphViewData,
  portfolioGraph,
  setFocusedRepo,
  evolutionProgress,
  focusedRepo,
  modeTransition,
  adaptiveTier,
  onInteractionBoost,
  runtimeProfile,
  hybridMode = 'auto',
}) {
  const [postFxReady, setPostFxReady] = useState(false)
  const [interactionBoost, setInteractionBoost] = useState(0)
  const boostTsRef = useRef(0)

  useEffect(() => {
    const timer = setTimeout(() => setPostFxReady(true), 260)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (interactionBoost <= 0.001) return
    let rafId = 0
    const decay = () => {
      setInteractionBoost((prev) => {
        const next = MathUtils.lerp(prev, 0, 0.08)
        if (next > 0.002) {
          rafId = requestAnimationFrame(decay)
          return next
        }
        return 0
      })
    }
    rafId = requestAnimationFrame(decay)
    return () => cancelAnimationFrame(rafId)
  }, [interactionBoost])

  useEffect(() => {
    if (typeof onInteractionBoost === 'function') onInteractionBoost(interactionBoost)
  }, [interactionBoost, onInteractionBoost])

  const lowCostMode = adaptiveTier >= 2
  const inPortfolio = viewMode === 'portfolio'
  const gpuPreference = runtimeProfile?.gpuPreference || (qualityPreset === 'performance' ? 'low-power' : 'high-performance')
  const pointerThrottleMs = runtimeProfile?.pointerThrottleMs || 34
  const sparkleSpeed = lowCostMode ? 0.07 : 0.1 + interactionBoost * 0.35 + mergeEnergy * 0.08
  const sparkleCount = Math.round(renderQuality.sparkles * (lowCostMode ? 0.75 : 1 + interactionBoost * 0.32))
  const starsSpeed = lowCostMode ? 0.14 : 0.24 + interactionBoost * 0.45
  const allowExtraSparkles = !!runtimeProfile?.extraSparkles && !lowCostMode
  const batteryMode = hybridMode === 'max-battery'
  const fpsMode = hybridMode === 'max-fps'

  return (
    <Canvas
      camera={{ position: [0, 0, 14], fov: 50 }}
      gl={{ antialias: qualityPreset !== 'performance', alpha: false, powerPreference: 'high-performance' }}
      dpr={batteryMode ? Math.min(1.0, renderQuality.dpr) : renderQuality.dpr}
      onPointerDown={() => setInteractionBoost((prev) => Math.min(1.25, prev + 0.55))}
      onPointerMove={(e) => {
        if (!e.buttons) return
        const now = performance.now()
        if (now - boostTsRef.current < pointerThrottleMs) return
        boostTsRef.current = now
        setInteractionBoost((prev) => Math.min(1.35, prev + 0.07))
      }}
      onWheel={() => setInteractionBoost((prev) => Math.min(1.1, prev + 0.12))}
    >
      <PerformanceRegulator onSample={setFps} />

      <SceneCameraRig
        viewMode={viewMode}
        splitBlend={splitBlend}
        mergeEnergy={mergeEnergy}
        bondStrength={bondStrength}
        headOffset={headOffset}
        choreographyEnabled={choreographyEnabled}
        choreographyPhase={choreographyPhase}
        qualityPreset={qualityPreset}
      />

      <color attach="background" args={['#030408']} />
      <ambientLight intensity={inPortfolio ? 0.16 : 0.08} />
      {inPortfolio && <hemisphereLight args={['#8fd5ff', '#0a1220', 0.28]} />}
      {inPortfolio && <fog attach="fog" args={['#030408', 22, 80]} />}
      <pointLight position={[0, 0, 6]} intensity={0.56} color="#88ffe0" />
      <pointLight position={[0, 0, -8]} intensity={0.4} color="#ff6a85" />
      <pointLight position={[0, 3, 10]} intensity={0.25} color="#7fc7ff" />
      {inPortfolio && <pointLight position={[8, 5, 6]} intensity={0.36} color="#7bd8ff" />}
      {inPortfolio && <pointLight position={[-7, 3, -5]} intensity={0.24} color="#ffc07d" />}
      <Stars radius={86} depth={48} count={batteryMode ? Math.round(renderQuality.stars * 0.5) : renderQuality.stars} factor={3.4} fade speed={starsSpeed} saturation={0.9} />
      <Sparkles count={batteryMode ? Math.round(sparkleCount * 0.5) : sparkleCount} size={4.4} scale={[16, 10, 10]} speed={sparkleSpeed} color="#88ffe0" />
      {inPortfolio && !lowCostMode && (
        <Sparkles
          count={Math.max(14, Math.round(renderQuality.sparkles * 0.75))}
          size={3.2}
          scale={[18, 8, 18]}
          speed={0.16}
          color="#8ec8ff"
        />
      )}
      {allowExtraSparkles && (
        <Sparkles
          count={Math.max(8, Math.round(renderQuality.sparkles * 0.5))}
          size={2.8}
          scale={[10, 7, 7]}
          speed={0.14 + interactionBoost * 0.22}
          color="#c2f8ff"
        />
      )}

      <Suspense fallback={<LoadingFallbackScene />}>
        {viewMode === 'quantum' ? (
          <QuantumModeScene
            localParticlesRef={localParticlesRef}
            forceRef={forcesRef}
            localCenter={localCenter}
            remoteCenter={remoteCenter}
            localColor={localColorShifted}
            shellColor={shellColor}
            remoteColor={remoteColor}
            remoteShell={remoteShell}
            splitBlend={splitBlend}
            mergeEnergy={mergeEnergy}
            bondStrength={bondStrength}
            stability={stability}
            showRemoteAtom={showRemoteAtom}
            remoteParticles={remoteParticles}
            renderQuality={renderQuality}
            socket={socket}
            windowId={windowId}
            interactionBoost={interactionBoost}
            lowCostMode={lowCostMode}
            simulationStride={runtimeProfile?.simulationStride || 1}
            particleSyncSec={runtimeProfile?.particleSyncSec || 0.2}
          />
        ) : (
          <PortfolioModeScene
            portfolioGraph={graphViewData || portfolioGraph}
            onNodeFocus={setFocusedRepo}
            evolutionProgress={evolutionProgress}
            activeNodeId={focusedRepo?.id || ''}
            hybridMode={hybridMode}
          />
        )}

        {postFxReady && adaptiveTier < 2 && (
          <Suspense fallback={null}>
            <PostFxStack
              renderQuality={renderQuality}
              modeTransition={modeTransition}
              qualityPreset={qualityPreset}
              adaptiveTier={adaptiveTier}
            />
          </Suspense>
        )}
      </Suspense>

      <OrbitControls
        enablePan={true}
        enableDamping
        dampingFactor={0.06}
        minDistance={1.5}
        maxDistance={inPortfolio ? 100 : 60}
        autoRotate={!choreographyEnabled && !inPortfolio}
        autoRotateSpeed={viewMode === 'portfolio' ? 0.15 : 0.12}
        zoomSpeed={0.8}
        panSpeed={0.5}
        rotateSpeed={0.65}
        enableZoom
      />
    </Canvas>
  )
})

export default ExperienceCanvas
