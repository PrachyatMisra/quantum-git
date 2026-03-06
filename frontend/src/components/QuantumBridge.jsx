import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, CatmullRomCurve3, Color, DoubleSide, Object3D, TubeGeometry, Vector3 } from 'three'

/* ──────────────────────────────────────────────────────────────
   QuantumBridge — Glowing energy tendril between entangled atoms
   
   Uses a TubeGeometry along a CatmullRom curve with a simple
   emissive material for reliable rendering. Bloom post‑processing
   handles the glow. Includes animated sparkle particles.
   ────────────────────────────────────────────────────────────── */

const _sparkObj = new Object3D()

export default function QuantumBridge({ start, end, strength = 0.5, active }) {
    const coreRef = useRef(null)
    const haloRef = useRef(null)
    const filamentRefA = useRef(null)
    const filamentRefB = useRef(null)
    const beaconRefA = useRef(null)
    const beaconRefB = useRef(null)
    const sparksRef = useRef(null)

    // build curve and geometry
    const { curve, tubeGeo, sparkCount } = useMemo(() => {
        const s = new Vector3(start[0], start[1], start[2])
        const e = new Vector3(end[0], end[1], end[2])
        const mid = s.clone().add(e).multiplyScalar(0.5)
        const dist = s.distanceTo(e)
        const arcHeight = 0.3 + dist * 0.18

        const c = new CatmullRomCurve3([
            s,
            new Vector3(mid.x - dist * 0.18, mid.y + arcHeight, 0),
            new Vector3(mid.x + dist * 0.18, mid.y - arcHeight * 0.7, 0),
            e,
        ])

        const tGeo = new TubeGeometry(c, 64, 0.12, 12, false)
        return { curve: c, tubeGeo: tGeo, sparkCount: 42 }
    }, [start[0], start[1], start[2], end[0], end[1], end[2]])

    // sparkle trail along the curve
    useEffect_sparkInit(sparksRef, sparkCount)

    useFrame((state) => {
        const t = state.clock.elapsedTime

        if (coreRef.current) {
            coreRef.current.material.opacity = 0.3 + Math.sin(t * 2.4) * 0.1 + strength * 0.38
            coreRef.current.material.color.setRGB(0.35 + strength * 0.15, 1.0, 0.68 + strength * 0.25)
        }

        if (haloRef.current) {
            haloRef.current.material.opacity = 0.13 + Math.sin(t * 1.1) * 0.06 + strength * 0.2
        }

        if (filamentRefA.current && filamentRefB.current) {
            const wobble = Math.sin(t * 1.4) * 0.06 + strength * 0.08
            filamentRefA.current.rotation.z = wobble
            filamentRefB.current.rotation.z = -wobble
            filamentRefA.current.material.opacity = 0.2 + strength * 0.28
            filamentRefB.current.material.opacity = 0.2 + strength * 0.28
        }

        if (beaconRefA.current && beaconRefB.current) {
            const pulse = 0.22 + Math.sin(t * 3.4) * 0.08 + strength * 0.22
            beaconRefA.current.material.opacity = pulse
            beaconRefB.current.material.opacity = pulse
            const s = 0.26 + strength * 0.34
            beaconRefA.current.scale.setScalar(s)
            beaconRefB.current.scale.setScalar(s)
        }

        // animate sparkles along curve
        if (sparksRef.current) {
            for (let i = 0; i < sparkCount; i++) {
                const speed = 0.11 + strength * 0.17
                const param = ((i / sparkCount) + t * speed) % 1.0
                const pt = curve.getPointAt(param)
                const jitter = Math.sin(t * 3.2 + i * 6.3) * (0.06 + strength * 0.05)
                _sparkObj.position.set(pt.x + jitter, pt.y + jitter * 0.6, pt.z)
                const s = 0.018 + Math.sin(t * 6.4 + i * 2.7) * 0.012 + strength * 0.018
                _sparkObj.scale.setScalar(s)
                _sparkObj.updateMatrix()
                sparksRef.current.setMatrixAt(i, _sparkObj.matrix)
            }
            sparksRef.current.instanceMatrix.needsUpdate = true
        }
    })

    if (!active) return null

    const bridgeColor = new Color(0.5, 1.0, 0.75)

    return (
        <group>
            <mesh ref={haloRef} geometry={tubeGeo}>
                <meshBasicMaterial
                    color={bridgeColor}
                    transparent
                    opacity={0.2}
                    toneMapped={false}
                    side={DoubleSide}
                    blending={AdditiveBlending}
                    depthWrite={false}
                />
            </mesh>

            <mesh ref={coreRef} geometry={tubeGeo}>
                <meshBasicMaterial
                    color={new Color(0.58, 1.0, 0.85)}
                    transparent
                    opacity={0.6}
                    toneMapped={false}
                    side={DoubleSide}
                />
            </mesh>

            <mesh ref={filamentRefA} geometry={tubeGeo}>
                <meshBasicMaterial
                    color={new Color(0.44, 0.86, 1.0)}
                    transparent
                    opacity={0.22}
                    toneMapped={false}
                    side={DoubleSide}
                    depthWrite={false}
                />
            </mesh>

            <mesh ref={filamentRefB} geometry={tubeGeo}>
                <meshBasicMaterial
                    color={new Color(0.75, 0.66, 1.0)}
                    transparent
                    opacity={0.22}
                    toneMapped={false}
                    side={DoubleSide}
                    depthWrite={false}
                />
            </mesh>

            <mesh ref={beaconRefA} position={start}>
                <sphereGeometry args={[0.2, 14, 14]} />
                <meshBasicMaterial color={new Color(0.76, 1.0, 0.9)} transparent opacity={0.3} toneMapped={false} />
            </mesh>

            <mesh ref={beaconRefB} position={end}>
                <sphereGeometry args={[0.2, 14, 14]} />
                <meshBasicMaterial color={new Color(0.76, 1.0, 0.9)} transparent opacity={0.3} toneMapped={false} />
            </mesh>

            {/* Sparkle particles along curve */}
            <instancedMesh ref={sparksRef} args={[null, null, sparkCount]}>
                <sphereGeometry args={[1, 6, 6]} />
                <meshBasicMaterial
                    color={new Color(0.8, 1.0, 0.9)}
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
