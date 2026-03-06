import React from 'react'
import { motion, AnimatePresence } from 'framer-motion'

/* ─── HudPanel ──────────────────────────────────────────────────
   A reusable animated glassmorphism panel.
   Props:
     title       - string header
     icon        - Lucide component
     accentColor - CSS color string (default teal)
     children    - content
     className   - extra class for position overrides
 ──────────────────────────────────────────────────────────────── */
export default function HudPanel({
    title,
    icon: Icon,
    children,
    accentColor = '#6dfbcf',
    className = '',
    style = {},
    show = true,
}) {
    return (
        <AnimatePresence>
            {show && (
                <motion.div
                    className={`hud-panel-base ${className}`}
                    style={{
                        position: 'fixed',
                        zIndex: 130,
                        minWidth: 200,
                        padding: '10px 13px',
                        borderRadius: 14,
                        background: 'linear-gradient(135deg, rgba(6,12,24,0.92) 0%, rgba(8,18,32,0.88) 100%)',
                        border: `1px solid rgba(${hexToRgb(accentColor)},0.18)`,
                        backdropFilter: 'blur(16px) saturate(1.4)',
                        WebkitBackdropFilter: 'blur(16px) saturate(1.4)',
                        boxShadow: `0 16px 40px rgba(0,0,0,0.38), inset 0 1px 0 rgba(${hexToRgb(accentColor)},0.08)`,
                        display: 'grid',
                        gap: 6,
                        ...style,
                    }}
                    initial={{ opacity: 0, y: 14, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.96 }}
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    whileHover={{
                        boxShadow: `0 20px 50px rgba(0,0,0,0.44), 0 0 0 1px rgba(${hexToRgb(accentColor)},0.28), inset 0 1px 0 rgba(${hexToRgb(accentColor)},0.12)`,
                        transition: { duration: 0.2 }
                    }}
                >
                    {/* Header */}
                    {title && (
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 7,
                            marginBottom: 2,
                        }}>
                            {Icon && (
                                <motion.div
                                    animate={{ rotate: [0, 8, -8, 0] }}
                                    transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
                                >
                                    <Icon size={13} color={accentColor} strokeWidth={2.2} />
                                </motion.div>
                            )}
                            <span style={{
                                fontSize: 10,
                                fontWeight: 700,
                                letterSpacing: '0.1em',
                                textTransform: 'uppercase',
                                color: accentColor,
                                textShadow: `0 0 8px ${accentColor}40`,
                            }}>
                                {title}
                            </span>
                        </div>
                    )}
                    {children}
                </motion.div>
            )}
        </AnimatePresence>
    )
}

/* ─── HudRow ──────────────────────────────────────────────────── */
export function HudRow({ label, value, icon: Icon, accent = '#8cb8b3', valueAccent, mono = false }) {
    return (
        <motion.div
            style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                padding: '2px 0',
                borderRadius: 6,
            }}
            whileHover={{ backgroundColor: 'rgba(109,191,184,0.06)', paddingLeft: 4, paddingRight: 4 }}
            transition={{ duration: 0.15 }}
        >
            <span style={{
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                color: accent,
                fontSize: 9,
                textTransform: 'uppercase',
                letterSpacing: '0.07em',
            }}>
                {Icon && <Icon size={10} color={accent} strokeWidth={2} />}
                {label}
            </span>
            <span style={{
                color: valueAccent || '#f2b95d',
                fontWeight: 600,
                fontSize: 11,
                fontFamily: mono ? "'Space Grotesk', monospace" : 'inherit',
            }}>
                {value}
            </span>
        </motion.div>
    )
}

/* ─── HudBar ──────────────────────────────────────────────────── */
export function HudBar({ value, color = '#6dfbcf' }) {
    return (
        <div style={{
            width: '100%',
            height: 5,
            borderRadius: 999,
            background: 'rgba(109,191,184,0.1)',
            overflow: 'hidden',
        }}>
            <motion.div
                style={{
                    height: '100%',
                    borderRadius: 'inherit',
                    background: `linear-gradient(90deg, ${color}88, ${color})`,
                }}
                animate={{ width: `${Math.max(2, value * 100)}%` }}
                transition={{ duration: 0.14, ease: 'linear' }}
            />
        </div>
    )
}

/* ─── util ────────────────────────────────────────────────────── */
function hexToRgb(hex) {
    const clean = hex.replace('#', '')
    const bigint = parseInt(clean.length === 3
        ? clean.split('').map(c => c + c).join('')
        : clean, 16)
    return `${(bigint >> 16) & 255},${(bigint >> 8) & 255},${bigint & 255}`
}
