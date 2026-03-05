import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

/* ──────────────────────────────────────────────────────────────
   QuantumBridge — Glowing energy tendril between entangled atoms
   
   Uses a TubeGeometry along a CatmullRom curve with a simple
   emissive material for reliable rendering. Bloom post‑processing
   handles the glow. Includes animated sparkle particles.
   ────────────────────────────────────────────────────────────── */

const _sparkObj = new THREE.Object3D()

export default function QuantumBridge({ start, end, strength = 0.5, active }) {
    const tubeRef = useRef(null)
    const sparksRef = useRef(null)
    const trailRef = useRef(null)

    // build curve and geometry
    const { curve, tubeGeo, sparkCount } = useMemo(() => {
        const s = new THREE.Vector3(start[0], start[1], start[2])
        const e = new THREE.Vector3(end[0], end[1], end[2])
        const mid = s.clone().add(e).multiplyScalar(0.5)
        const dist = s.distanceTo(e)

        const c = new THREE.CatmullRomCurve3([
            s,
            new THREE.Vector3(mid.x - dist * 0.15, mid.y + 0.5 * strength, 0),
            new THREE.Vector3(mid.x + dist * 0.15, mid.y - 0.5 * strength, 0),
            e,
        ])

        const tGeo = new THREE.TubeGeometry(c, 64, 0.06 + strength * 0.12, 12, false)
        return { curve: c, tubeGeo: tGeo, sparkCount: 30 }
    }, [start[0], start[1], start[2], end[0], end[1], end[2], strength])

    // sparkle trail along the curve
    useEffect_sparkInit(sparksRef, sparkCount)

    useFrame((state) => {
        const t = state.clock.elapsedTime

        // animate tube opacity via material
        if (tubeRef.current) {
            tubeRef.current.material.opacity = 0.3 + Math.sin(t * 2) * 0.15 + strength * 0.4
        }

        // animate trail (second tube with shifting dash)
        if (trailRef.current) {
            trailRef.current.material.dashOffset = -t * 0.5
        }

        // animate sparkles along curve
        if (sparksRef.current) {
            for (let i = 0; i < sparkCount; i++) {
                const param = ((i / sparkCount) + t * 0.1) % 1.0
                const pt = curve.getPointAt(param)
                const jitter = Math.sin(t * 3 + i * 7) * 0.08
                _sparkObj.position.set(pt.x + jitter, pt.y + jitter * 0.5, pt.z)
                const s = 0.025 + Math.sin(t * 5 + i * 3) * 0.015
                _sparkObj.scale.setScalar(s)
                _sparkObj.updateMatrix()
                sparksRef.current.setMatrixAt(i, _sparkObj.matrix)
            }
            sparksRef.current.instanceMatrix.needsUpdate = true
        }
    })

    if (!active) return null

    const bridgeColor = new THREE.Color(0.5, 1.0, 0.75)

    return (
        <group>
            {/* Main tube */}
            <mesh ref={tubeRef} geometry={tubeGeo}>
                <meshBasicMaterial
                    color={bridgeColor}
                    transparent
                    opacity={0.5}
                    toneMapped={false}
                    side={THREE.DoubleSide}
                />
            </mesh>

            {/* Sparkle particles along curve */}
            <instancedMesh ref={sparksRef} args={[null, null, sparkCount]}>
                <sphereGeometry args={[1, 6, 6]} />
                <meshBasicMaterial
                    color={new THREE.Color(0.8, 1.0, 0.9)}
                    toneMapped={false}
                    transparent
                    opacity={0.9}
                />
            </instancedMesh>
        </group>
    )
}

// helper: init sparkle positions
function useEffect_sparkInit(sparksRef, count) {
    React.useEffect(() => {
        if (!sparksRef.current) return
        for (let i = 0; i < count; i++) {
            _sparkObj.position.set(0, 0, 0)
            _sparkObj.scale.setScalar(0.02)
            _sparkObj.updateMatrix()
            sparksRef.current.setMatrixAt(i, _sparkObj.matrix)
        }
        sparksRef.current.instanceMatrix.needsUpdate = true
    }, [count]) // eslint-disable-line react-hooks/exhaustive-deps
}
