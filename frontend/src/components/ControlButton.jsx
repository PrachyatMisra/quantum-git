import React, { useCallback, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

/* ─── ControlButton ─────────────────────────────────────────────
   A Framer Motion-enhanced icon button with:
   - Smooth scale/translate hover & tap
   - Ripple effect on click
   - Active state glow underline
   - Animated icon wobble when active
   Props:
     icon    - Lucide component
     label   - short text
     active  - boolean
     onClick - handler
     variant - 'default' | 'accent' | 'danger'
     title   - tooltip
 ──────────────────────────────────────────────────────────────── */

const VARIANTS = {
    default: {
        idle: { border: 'rgba(109,191,184,0.18)', bg: 'rgba(15,25,35,0.65)', color: '#8cb8b3' },
        active: { border: 'rgba(109,251,207,0.38)', bg: 'rgba(20,42,36,0.78)', color: '#6dfbcf' },
        glow: 'rgba(109,251,207,0.15)',
    },
    accent: {
        idle: { border: 'rgba(242,185,93,0.22)', bg: 'rgba(38,28,14,0.55)', color: '#f2b95d' },
        active: { border: 'rgba(242,185,93,0.45)', bg: 'rgba(55,40,18,0.72)', color: '#ffd68a' },
        glow: 'rgba(242,185,93,0.18)',
    },
    danger: {
        idle: { border: 'rgba(255,104,130,0.22)', bg: 'rgba(40,14,20,0.55)', color: '#ff6882' },
        active: { border: 'rgba(255,104,130,0.5)', bg: 'rgba(60,18,25,0.7)', color: '#ff9eb0' },
        glow: 'rgba(255,104,130,0.18)',
    },
}

export default function ControlButton({
    icon: Icon,
    label,
    active = false,
    onClick,
    variant = 'default',
    title,
    disabled = false,
    compact = false,
}) {
    const [ripples, setRipples] = useState([])
    const nextId = useRef(0)
    const v = VARIANTS[variant] || VARIANTS.default
    const theme = active ? v.active : v.idle

    const handleClick = useCallback((e) => {
        if (disabled) return
        const rect = e.currentTarget.getBoundingClientRect()
        const x = e.clientX - rect.left
        const y = e.clientY - rect.top
        const id = nextId.current++
        setRipples(r => [...r, { id, x, y }])
        setTimeout(() => setRipples(r => r.filter(rp => rp.id !== id)), 550)
        onClick?.(e)
    }, [onClick, disabled])

    return (
        <motion.button
            title={title}
            onClick={handleClick}
            disabled={disabled}
            style={{
                position: 'relative',
                display: 'inline-flex',
                alignItems: 'center',
                gap: compact ? 3 : 5,
                border: `1px solid ${theme.border}`,
                color: theme.color,
                background: theme.bg,
                borderRadius: 9,
                padding: compact ? '3px 7px' : '5px 10px',
                cursor: disabled ? 'default' : 'pointer',
                fontSize: 11,
                fontFamily: 'inherit',
                fontWeight: active ? 600 : 400,
                overflow: 'hidden',
                outline: 'none',
                userSelect: 'none',
                opacity: disabled ? 0.45 : 1,
                boxShadow: active ? `0 0 12px ${v.glow}` : 'none',
                transition: 'box-shadow 0.2s ease',
                whiteSpace: 'nowrap',
            }}
            whileHover={disabled ? {} : {
                scale: 1.07,
                y: -2,
                boxShadow: `0 4px 18px ${v.glow}`,
                transition: { duration: 0.15 }
            }}
            whileTap={disabled ? {} : {
                scale: 0.92,
                y: 0,
                transition: { duration: 0.08 }
            }}
        >
            {/* Animated Icon */}
            {Icon && (
                <motion.span
                    style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}
                    animate={active ? { rotate: [0, 12, -12, 0] } : {}}
                    transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
                >
                    <Icon
                        size={12}
                        strokeWidth={active ? 2.5 : 2}
                        color={theme.color}
                    />
                </motion.span>
            )}

            {/* Label */}
            {label && (
                <span style={{ lineHeight: 1 }}>{label}</span>
            )}

            {/* Active underline */}
            <AnimatePresence>
                {active && (
                    <motion.span
                        layoutId={`ctrl-underline-${label}`}
                        style={{
                            position: 'absolute',
                            bottom: 0, left: '15%', right: '15%',
                            height: 2,
                            borderRadius: 999,
                            background: `linear-gradient(90deg, transparent, ${theme.color}, transparent)`,
                        }}
                        initial={{ scaleX: 0, opacity: 0 }}
                        animate={{ scaleX: 1, opacity: 0.9 }}
                        exit={{ scaleX: 0, opacity: 0 }}
                        transition={{ duration: 0.22 }}
                    />
                )}
            </AnimatePresence>

            {/* Ripple effects */}
            {ripples.map(rp => (
                <motion.span
                    key={rp.id}
                    style={{
                        position: 'absolute',
                        left: rp.x, top: rp.y,
                        width: 6, height: 6,
                        borderRadius: '50%',
                        background: theme.color,
                        pointerEvents: 'none',
                        x: '-50%', y: '-50%',
                    }}
                    initial={{ scale: 0, opacity: 0.6 }}
                    animate={{ scale: 12, opacity: 0 }}
                    transition={{ duration: 0.5, ease: 'easeOut' }}
                />
            ))}
        </motion.button>
    )
}
