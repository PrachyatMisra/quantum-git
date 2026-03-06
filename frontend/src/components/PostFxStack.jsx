import React from 'react'
import { Vector2 } from 'three'
import { BlendFunction } from 'postprocessing'
import { EffectComposer, Bloom, ChromaticAberration, DepthOfField } from '@react-three/postprocessing'

export default function PostFxStack({ renderQuality, modeTransition, qualityPreset, adaptiveTier }) {
  return (
    <EffectComposer>
      <Bloom
        intensity={renderQuality.bloomIntensity + modeTransition * 0.42}
        luminanceThreshold={renderQuality.bloomThreshold}
        luminanceSmoothing={renderQuality.bloomSmooth}
        mipmapBlur
      />
      {qualityPreset !== 'performance' && adaptiveTier < 2 && (
        <DepthOfField
          focusDistance={0.014}
          focalLength={0.024}
          bokehScale={0.55 + modeTransition * 2.0}
          height={adaptiveTier > 0 ? 260 : 420}
        />
      )}
      <ChromaticAberration
        blendFunction={BlendFunction.NORMAL}
        offset={new Vector2(
          renderQuality.aberration + modeTransition * 0.00025,
          renderQuality.aberration + modeTransition * 0.00025,
        )}
      />
    </EffectComposer>
  )
}
