import React, { useMemo } from 'react'
import Marquee from 'react-fast-marquee'
import {
    Cpu, Wifi, WifiOff, Activity, Star, GitFork, Globe, Lock,
    Zap, Link, TrendingUp, BarChart2, Code2, Eye
} from 'lucide-react'

/* ─── TickerItem ────────────────────────────────────────────── */
function TickerItem({ icon: Icon, label, value, accent = '#6dfbcf', glow = false }) {
    return (
        <span
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '0 18px',
                borderRight: '1px solid rgba(109,191,184,0.14)',
                color: glow ? accent : 'rgba(200,240,230,0.82)',
                fontSize: '11px',
                fontWeight: glow ? 700 : 400,
                letterSpacing: '0.04em',
                textShadow: glow ? `0 0 8px ${accent}60` : 'none',
                whiteSpace: 'nowrap',
            }}
        >
            <Icon size={11} color={accent} style={{ flexShrink: 0, opacity: 0.85 }} />
            <span style={{ color: 'rgba(140,184,179,0.7)', fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                {label}
            </span>
            <span style={{ color: glow ? accent : '#effaf8', fontWeight: 600 }}>{value}</span>
        </span>
    )
}

/* ─── Divider ───────────────────────────────────────────────── */
function TickerDivider() {
    return (
        <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            padding: '0 12px',
            color: 'rgba(109,191,184,0.3)',
            fontSize: '14px',
        }}>◆</span>
    )
}

/* ─── Main Ticker ───────────────────────────────────────────── */
export default function StatusTicker({
    fps,
    isConnected,
    windowCount,
    viewMode,
    qualityPreset,
    complexityScore,
    mergeEnergy,
    bondStrength,
    bondActive,
    graphStats,
    runtimeProfile,
    splitBlend,
}) {
    const items = useMemo(() => {
        const list = []

        list.push({ icon: isConnected ? Wifi : WifiOff, label: 'Network', value: isConnected ? 'Online' : 'Offline', accent: isConnected ? '#6dfbcf' : '#ff6882', glow: !isConnected })
        list.push({ icon: Cpu, label: 'FPS', value: `${fps}`, accent: fps > 50 ? '#6dfbcf' : fps > 30 ? '#f2b95d' : '#ff6882', glow: fps < 30 })
        list.push({ icon: Eye, label: 'Peers', value: `${windowCount}`, accent: '#7fc7ff' })
        list.push({ icon: Activity, label: 'Mode', value: viewMode === 'quantum' ? 'Atom' : 'Graph', accent: viewMode === 'quantum' ? '#6dfbcf' : '#f2b95d' })
        list.push({ icon: Zap, label: 'Quality', value: qualityPreset, accent: qualityPreset === 'cinematic' ? '#c2f8ff' : '#6dfbcf' })
        list.push({ icon: TrendingUp, label: 'Complexity', value: `${(complexityScore * 100).toFixed(0)}%`, accent: complexityScore > 0.7 ? '#ff6882' : '#f2b95d' })
        list.push({ icon: Code2, label: 'Runtime', value: runtimeProfile?.modeLabel || 'auto', accent: '#8b9cff' })

        if (mergeEnergy > 0.05) {
            list.push({ icon: Zap, label: 'Merge', value: `${(mergeEnergy * 100).toFixed(0)}%`, accent: '#ff6882', glow: mergeEnergy > 0.6 })
        }

        if (bondActive) {
            list.push({ icon: Link, label: 'Bond', value: `${(bondStrength * 100).toFixed(0)}%`, accent: '#6dfbcf', glow: true })
            if (splitBlend > 0.5) {
                list.push({ icon: Activity, label: 'Split', value: `${(splitBlend * 100).toFixed(0)}%`, accent: '#7fc7ff' })
            }
        }

        if (graphStats) {
            list.push({ icon: Globe, label: 'Repos', value: `${graphStats.visibleRepos}/${graphStats.totalRepos}`, accent: '#8ec8ff' })
            list.push({ icon: Star, label: 'Stars', value: graphStats.totalStars.toLocaleString(), accent: '#f2b95d' })
            list.push({ icon: GitFork, label: 'Links', value: `${graphStats.visibleLinks}`, accent: '#6dfbcf' })
            list.push({ icon: BarChart2, label: 'Languages', value: `${graphStats.languageCount}`, accent: '#c2f8ff' })
            if (graphStats.privateCount > 0) {
                list.push({ icon: Lock, label: 'Private', value: `${graphStats.privateCount}`, accent: '#f2b95d' })
            }
        }

        // repeat for infinite feel
        return [...list, ...list]
    }, [fps, isConnected, windowCount, viewMode, qualityPreset, complexityScore, mergeEnergy, bondStrength, bondActive, graphStats, runtimeProfile, splitBlend])

    return (
        <div
            style={{
                position: 'fixed',
                top: '60px',
                left: 0,
                right: 0,
                height: '28px',
                zIndex: 115,
                background: 'linear-gradient(90deg, rgba(2,6,14,0.95) 0%, rgba(4,10,22,0.88) 50%, rgba(2,6,14,0.95) 100%)',
                borderTop: '1px solid rgba(109,191,184,0.1)',
                borderBottom: '1px solid rgba(109,191,184,0.12)',
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)',
                display: 'flex',
                alignItems: 'center',
                overflow: 'hidden',
            }}
        >
            {/* Left fade */}
            <div style={{
                position: 'absolute', left: 0, top: 0, bottom: 0, width: '40px',
                background: 'linear-gradient(to right, rgba(2,6,14,1), transparent)',
                zIndex: 2, pointerEvents: 'none'
            }} />
            {/* Right fade */}
            <div style={{
                position: 'absolute', right: 0, top: 0, bottom: 0, width: '40px',
                background: 'linear-gradient(to left, rgba(2,6,14,1), transparent)',
                zIndex: 2, pointerEvents: 'none'
            }} />

            <Marquee
                gradient={false}
                speed={36}
                pauseOnHover
                style={{ height: '100%', overflow: 'hidden' }}
            >
                {items.map((item, i) => (
                    <React.Fragment key={i}>
                        <TickerItem {...item} />
                        {i % 5 === 4 && <TickerDivider />}
                    </React.Fragment>
                ))}
            </Marquee>
        </div>
    )
}
