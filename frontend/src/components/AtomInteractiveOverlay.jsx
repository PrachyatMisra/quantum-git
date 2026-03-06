import React, { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence, useSpring, useMotionValue } from 'framer-motion'
import { Zap, Link, Atom, Target } from 'lucide-react'

/* ─── AtomInteractiveOverlay ────────────────────────────────────
   An HTML layer over the 3D canvas adding:
   - Pulsing concentric rings reacting to mergeEnergy
   - Orbiting particles (CSS animation)
   - Click-to-pulse feedback ring
   - "QUANTUM ENTANGLEMENT" badge when bond is active
   - Targeting reticle in portfolio mode
 ──────────────────────────────────────────────────────────────── */
export default function AtomInteractiveOverlay({
    mergeEnergy = 0,
    bondStrength = 0,
    bondActive = false,
    viewMode = 'quantum',
    onMergePulse,
    splitBlend = 0,
}) {
    const [clickRipples, setClickRipples] = useState([])
    const [showMergeFlash, setShowMergeFlash] = useState(false)
    const rippleId = useRef(0)
    const prevEnergy = useRef(mergeEnergy)

    // Watch for merge energy spike to flash label
    useEffect(() => {
        if (mergeEnergy > 0.65 && prevEnergy.current <= 0.65) {
            setShowMergeFlash(true)
            const t = setTimeout(() => setShowMergeFlash(false), 1400)
            return () => clearTimeout(t)
        }
        prevEnergy.current = mergeEnergy
    }, [mergeEnergy])

    const handleClick = (e) => {
        const rect = e.currentTarget.getBoundingClientRect()
        const x = e.clientX - rect.left
        const y = e.clientY - rect.top
        const id = rippleId.current++
        setClickRipples(r => [...r, { id, x, y }])
        setTimeout(() => setClickRipples(r => r.filter(cr => cr.id !== id)), 900)
        onMergePulse?.()
    }

    const ringScale = 1 + mergeEnergy * 0.42 + bondStrength * 0.18
    const ringOpacity = 0.12 + mergeEnergy * 0.28 + bondStrength * 0.12

    return (
        <div
            onClick={handleClick}
            style={{
                position: 'absolute',
                inset: 0,
                zIndex: 10,
                pointerEvents: 'all',
                cursor: 'crosshair',
            }}
        >
            {/* ── Pulsing rings ── */}
            {viewMode === 'quantum' && (
                <div style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    pointerEvents: 'none',
                }}>
                    {[1, 1.55, 2.2].map((scale, i) => (
                        <motion.div
                            key={i}
                            style={{
                                position: 'absolute',
                                width: 220,
                                height: 220,
                                borderRadius: '50%',
                            }}
                            animate={{
                                scale: [scale * ringScale, scale * ringScale * 1.04, scale * ringScale],
                                opacity: [ringOpacity, ringOpacity * 0.6, ringOpacity],
                                borderColor: [
                                    `rgba(109,251,207,${ringOpacity * (1 - i * 0.25)})`,
                                    `rgba(109,251,207,${ringOpacity * 0.5 * (1 - i * 0.25)})`,
                                    `rgba(109,251,207,${ringOpacity * (1 - i * 0.25)})`,
                                ],
                            }}
                            transition={{
                                duration: 2.2 + i * 0.8,
                                repeat: Infinity,
                                ease: 'easeInOut',
                                delay: i * 0.35,
                            }}
                            className="atom-ring"
                        />
                    ))}

                    {/* High energy extra ring */}
                    <AnimatePresence>
                        {mergeEnergy > 0.4 && (
                            <motion.div
                                initial={{ scale: 1.5, opacity: 0 }}
                                animate={{ scale: 3.5, opacity: 0 }}
                                exit={{ opacity: 0 }}
                                transition={{ duration: 1.2, ease: 'easeOut', repeat: Infinity }}
                                style={{
                                    position: 'absolute',
                                    width: 180,
                                    height: 180,
                                    borderRadius: '50%',
                                    border: '1.5px solid rgba(109,251,207,0.6)',
                                    pointerEvents: 'none',
                                }}
                            />
                        )}
                    </AnimatePresence>
                </div>
            )}

            {/* ── Orbiting particles ── */}
            {viewMode === 'quantum' && (
                <div style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    pointerEvents: 'none',
                }}>
                    {[0, 60, 120, 180, 240, 300].map((deg, i) => (
                        <motion.div
                            key={i}
                            style={{ position: 'absolute' }}
                            animate={{ rotate: [deg, deg + 360] }}
                            transition={{ duration: 12 + i * 2, repeat: Infinity, ease: 'linear' }}
                        >
                            <div style={{
                                position: 'absolute',
                                left: 140 + Math.sin(i * 0.5) * 20,
                                top: -1,
                                width: 2 + (mergeEnergy * 1.5),
                                height: 2 + (mergeEnergy * 1.5),
                                borderRadius: '50%',
                                background: i % 2 === 0 ? 'var(--accent-teal)' : 'var(--accent-blue)',
                                boxShadow: `0 0 ${4 + mergeEnergy * 6}px ${i % 2 === 0 ? 'var(--accent-teal)' : 'var(--accent-blue)'}`,
                                opacity: 0.4 + mergeEnergy * 0.3,
                            }} />
                        </motion.div>
                    ))}
                </div>
            )}

            {/* ── Targeting reticle (portfolio) ── */}
            {viewMode === 'portfolio' && (
                <div style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    pointerEvents: 'none',
                }}>
                    <motion.div
                        animate={{ rotate: [0, 90, 180, 270, 360] }}
                        transition={{ duration: 12, repeat: Infinity, ease: 'linear' }}
                        style={{
                            position: 'relative',
                            width: 80,
                            height: 80,
                            opacity: 0.25,
                        }}
                    >
                        <Target size={80} color="#f2b95d" strokeWidth={0.8} />
                    </motion.div>
                </div>
            )}

            {/* ── Click ripple effect ── */}
            {clickRipples.map(({ id, x, y }) => (
                <motion.div
                    key={id}
                    style={{
                        position: 'absolute',
                        left: x,
                        top: y,
                        width: 16,
                        height: 16,
                        marginLeft: -8,
                        marginTop: -8,
                        borderRadius: '50%',
                        border: '1.5px solid rgba(109,251,207,0.8)',
                        pointerEvents: 'none',
                    }}
                    initial={{ scale: 0, opacity: 0.9 }}
                    animate={{ scale: 8, opacity: 0 }}
                    transition={{ duration: 0.7, ease: 'easeOut' }}
                />
            ))}

            {/* ── Merge flash label ── */}
            <AnimatePresence>
                {showMergeFlash && (
                    <motion.div
                        style={{
                            position: 'absolute',
                            top: '55%',
                            left: '50%',
                            x: '-50%',
                            y: '-50%',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '7px 16px',
                            borderRadius: 999,
                            background: 'rgba(109,251,207,0.12)',
                            border: '1px solid rgba(109,251,207,0.35)',
                            backdropFilter: 'blur(8px)',
                            pointerEvents: 'none',
                            zIndex: 20,
                        }}
                        initial={{ opacity: 0, scale: 0.85, y: '-40%' }}
                        animate={{ opacity: 1, scale: 1, y: '-50%' }}
                        exit={{ opacity: 0, scale: 0.92 }}
                        transition={{ duration: 0.22 }}
                    >
                        <Zap size={12} color="#6dfbcf" strokeWidth={2.5} />
                        <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', color: '#6dfbcf', textTransform: 'uppercase' }}>
                            Merge Pulse
                        </span>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ── Bond active badge ── */}
            <AnimatePresence>
                {bondActive && viewMode === 'quantum' && (
                    <motion.div
                        style={{
                            position: 'absolute',
                            top: 28,
                            left: '50%',
                            x: '-50%',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '5px 14px',
                            borderRadius: 999,
                            background: 'rgba(127,199,255,0.1)',
                            border: '1px solid rgba(127,199,255,0.28)',
                            backdropFilter: 'blur(8px)',
                            pointerEvents: 'none',
                            zIndex: 20,
                        }}
                        initial={{ opacity: 0, y: -8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{ duration: 0.3 }}
                    >
                        <motion.div
                            animate={{ scale: [1, 1.3, 1] }}
                            transition={{ duration: 1.8, repeat: Infinity }}
                        >
                            <Link size={11} color="#7fc7ff" strokeWidth={2.5} />
                        </motion.div>
                        <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', color: '#7fc7ff', textTransform: 'uppercase' }}>
                            Quantum Entanglement
                        </span>
                        <span style={{ fontSize: 10, color: '#aedcff', fontWeight: 400 }}>
                            {(bondStrength * 100).toFixed(0)}%
                        </span>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ── Central atom indicator ── */}
            {viewMode === 'quantum' && mergeEnergy < 0.1 && (
                <div style={{
                    position: 'absolute',
                    bottom: 80,
                    left: '50%',
                    x: '-50%',
                    transform: 'translateX(-50%)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 5,
                    opacity: 0.28,
                    pointerEvents: 'none',
                }}>
                    <Atom size={12} color="#6dfbcf" strokeWidth={1.5} />
                    <span style={{ fontSize: 9, letterSpacing: '0.12em', color: '#6dfbcf', textTransform: 'uppercase' }}>
                        Click to pulse
                    </span>
                </div>
            )}
        </div>
    )
}
