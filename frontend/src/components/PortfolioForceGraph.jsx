import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { Html, Line, Text } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import {
  AdditiveBlending,
  Color,
  DoubleSide,
  FrontSide,
  MathUtils,
  Object3D,
  Vector3,
} from 'three'

/* ──────────────────────────────────────────────────────────────
   PortfolioForceGraph — "Git City" 3D Cityscape
   ────────────────────────────────────────────────────────────── */

// ── language colour palette ────────────────────────────────────
const LANG_COLORS = {
  JavaScript: '#f7df1e',
  TypeScript: '#3178c6',
  Python: '#3572a5',
  Rust: '#dea584',
  Go: '#00add8',
  Java: '#b07219',
  'C++': '#f34b7d',
  C: '#555555',
  'C#': '#178600',
  Ruby: '#e4405f',
  Swift: '#fa7343',
  Kotlin: '#a97bff',
  Dart: '#00b4ab',
  PHP: '#4F5D95',
  Shell: '#89e051',
  HTML: '#e34c26',
  CSS: '#563d7c',
  Jupyter: '#da5b0b',
  Vue: '#41b883',
  Svelte: '#ff3e00',
  Unknown: '#8aa4ff',
}
const langColor = (lang) => LANG_COLORS[lang] || LANG_COLORS.Unknown

// ── shared Object3D for instanced updates ──────────────────────
const _obj = new Object3D()

// ── helpers ────────────────────────────────────────────────────
function clampLog(val, base = 2) {
  return Math.max(0, Math.log(Math.max(1, val)) / Math.log(base))
}

function makeArcPoints(a, b, lift = 1.2, segments = 24) {
  const start = new Vector3(...a)
  const end = new Vector3(...b)
  const mid = start.clone().add(end).multiplyScalar(0.5)
  const dist = start.distanceTo(end)
  const ctrl = mid.clone()
  ctrl.y += lift + dist * 0.12
  ctrl.z += Math.sin((start.x + end.x) * 0.25) * 0.4

  const pts = []
  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    const it = 1 - t
    const p = new Vector3()
      .copy(start).multiplyScalar(it * it)
      .add(ctrl.clone().multiplyScalar(2 * it * t))
      .add(end.clone().multiplyScalar(t * t))
    pts.push([p.x, p.y, p.z])
  }
  return pts
}

// ── city layout calculator ─────────────────────────────────────
function computeCityLayout(nodes) {
  if (!nodes.length) return { buildings: [], gridSize: 0, spacing: 0 }

  // sort by stars desc → popular repos in center
  const sorted = [...nodes].sort((a, b) => (b.stars || 0) - (a.stars || 0))

  // group by language for district clustering
  const langGroups = {}
  sorted.forEach((n) => {
    const lang = n.language || 'Unknown'
    if (!langGroups[lang]) langGroups[lang] = []
    langGroups[lang].push(n)
  })

  // flatten: order by language-group, then by stars within group
  const langOrder = Object.keys(langGroups).sort(
    (a, b) => langGroups[b].length - langGroups[a].length
  )
  const ordered = []
  langOrder.forEach((lang) => {
    langGroups[lang].forEach((n) => ordered.push(n))
  })

  const count = ordered.length
  const cols = Math.max(2, Math.ceil(Math.sqrt(count * 1.2)))
  const spacing = 3.2
  const halfW = ((cols - 1) * spacing) / 2

  const buildings = ordered.map((node, i) => {
    const row = Math.floor(i / cols)
    const col = i % cols
    // offset odd rows for stagger
    const xOff = row % 2 === 1 ? spacing * 0.5 : 0
    const x = col * spacing - halfW + xOff
    const z = row * spacing - ((Math.ceil(count / cols) - 1) * spacing) / 2

    const stars = node.stars || 0
    const forks = node.forks || 0

    // Building dimensions
    const height = Math.max(0.6, clampLog(stars + 1, 1.8) * 1.1 + 0.4)
    const width = MathUtils.clamp(0.5 + clampLog(forks + 1, 3) * 0.35, 0.5, 1.8)
    const depth = MathUtils.clamp(0.5 + clampLog(forks + 1, 4) * 0.25, 0.5, 1.4)
    const windowCount = Math.min(24, Math.max(2, Math.floor(stars / 5) + 2))
    const color = langColor(node.language)

    return {
      ...node,
      bx: x,
      bz: z,
      by: 0,
      height,
      width,
      depth,
      windowCount,
      color,
      isPrivate: node.visibility === 'private',
    }
  })

  return { buildings, gridSize: cols, spacing }
}

// ────────────────────────────────────────────────────────────────
// Building Component
// ────────────────────────────────────────────────────────────────
function CityBuilding({
  building,
  isActive,
  inNeighborhood,
  insight,
  onHover,
  onUnhover,
  onSelect,
  onFlyTo,
}) {
  const groupRef = useRef()
  const glowRef = useRef()
  const [hoverLift, setHoverLift] = useState(0)
  const liftRef = useRef(0)

  const col = useMemo(() => new Color(building.color), [building.color])
  const darkerCol = useMemo(() => new Color(building.color).multiplyScalar(0.35), [building.color])
  const windowCol = useMemo(() => new Color(building.color).lerp(new Color('#ffffff'), 0.4), [building.color])

  const { bx, bz, height, width, depth, windowCount, isPrivate } = building
  const baseY = height / 2

  // animate hover lift
  useFrame((state, delta) => {
    const targetLift = isActive ? 0.35 : 0
    liftRef.current = MathUtils.lerp(liftRef.current, targetLift, 0.12)
    if (groupRef.current) {
      groupRef.current.position.y = liftRef.current
    }
    if (glowRef.current) {
      const t = state.clock.elapsedTime
      const pulse = 0.06 + Math.sin(t * 2 + bx * 0.3) * 0.03
      glowRef.current.material.opacity = isActive ? 0.22 : inNeighborhood ? 0.1 : pulse
    }
  })

  // window positions on building faces
  const windows = useMemo(() => {
    const wins = []
    const rows = Math.max(1, Math.floor(height / 0.45))
    const faceCols = Math.max(1, Math.floor(width / 0.35))
    const sideCols = Math.max(1, Math.floor(depth / 0.35))
    let placed = 0

    for (let r = 0; r < rows && placed < windowCount; r++) {
      const wy = 0.25 + r * 0.42
      if (wy > height - 0.2) break

      // front face
      for (let c = 0; c < faceCols && placed < windowCount; c++) {
        const wx = -width / 2 + 0.18 + c * 0.35
        wins.push({ x: wx, y: wy - baseY, z: depth / 2 + 0.01, rx: 0, ry: 0, rz: 0 })
        placed++
      }
      // back face
      for (let c = 0; c < faceCols && placed < windowCount; c++) {
        const wx = -width / 2 + 0.18 + c * 0.35
        wins.push({ x: wx, y: wy - baseY, z: -(depth / 2 + 0.01), rx: 0, ry: Math.PI, rz: 0 })
        placed++
      }
      // right face
      for (let c = 0; c < sideCols && placed < windowCount; c++) {
        const wz = -depth / 2 + 0.18 + c * 0.35
        wins.push({ x: width / 2 + 0.01, y: wy - baseY, z: wz, rx: 0, ry: Math.PI / 2, rz: 0 })
        placed++
      }
    }
    return wins
  }, [height, width, depth, windowCount, baseY])

  return (
    <group ref={groupRef} position={[bx, 0, bz]}>
      {/* ── main building body ── */}
      <mesh
        position={[0, baseY, 0]}
        onPointerOver={(e) => { e.stopPropagation(); onHover(building.id) }}
        onPointerOut={(e) => { e.stopPropagation(); onUnhover(building.id) }}
        onClick={(e) => { e.stopPropagation(); onSelect(building.id); onFlyTo(bx, bz) }}
        onDoubleClick={() => {
          if (building.url) window.open(building.url, '_blank', 'noopener,noreferrer')
        }}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial
          color={isPrivate ? darkerCol : col}
          emissive={col}
          emissiveIntensity={isActive ? 0.7 : inNeighborhood ? 0.25 : 0.08}
          roughness={0.2}
          metalness={0.8}
          transparent
          opacity={isActive ? 0.95 : inNeighborhood ? 0.8 : 0.25}
        />
      </mesh>

      {/* ── building top cap (lighter) ── */}
      <mesh position={[0, height + 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial
          color={col}
          emissive={col}
          emissiveIntensity={isActive ? 0.9 : 0.2}
          roughness={0.1}
          metalness={0.9}
          side={DoubleSide}
        />
      </mesh>

      {/* ── rooftop antenna for popular repos ── */}
      {(building.stars || 0) > 10 && (
        <group position={[0, height, 0]}>
          <mesh>
            <cylinderGeometry args={[0.015, 0.015, 0.5, 6]} />
            <meshBasicMaterial color={col} />
          </mesh>
          <mesh position={[0, 0.3, 0]}>
            <sphereGeometry args={[0.04, 8, 8]} />
            <meshBasicMaterial
              color={col}
              toneMapped={false}
              transparent
              opacity={0.9}
            />
          </mesh>
        </group>
      )}

      {/* ── windows (emissive dots on face) ── */}
      {windows.map((w, i) => (
        <mesh key={`w-${i}`} position={[w.x, w.y + baseY, w.z]} rotation={[w.rx, w.ry, w.rz]}>
          <planeGeometry args={[0.12, 0.16]} />
          <meshBasicMaterial
            color={windowCol}
            toneMapped={false}
            transparent
            opacity={isActive ? 0.9 : inNeighborhood ? 0.6 : 0.2 + Math.random() * 0.15}
            blending={AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      ))}

      {/* ── foundation ground glow ── */}
      <mesh ref={glowRef} position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[Math.max(width, depth) * 0.9, 16]} />
        <meshBasicMaterial
          color={col}
          transparent
          opacity={0.06}
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* ── private lock badge ── */}
      {isPrivate && (
        <Html position={[0, height + 0.6, 0]} center distanceFactor={14}>
          <div style={{
            background: 'rgba(242,185,93,0.15)',
            border: '1px solid rgba(242,185,93,0.3)',
            borderRadius: 4, padding: '1px 5px',
            fontSize: 8, color: '#f2b95d', fontFamily: 'monospace',
            whiteSpace: 'nowrap',
          }}>
            🔒 private
          </div>
        </Html>
      )}

      {/* ── hover tooltip ── */}
      {isActive && (
        <Html distanceFactor={12} position={[0, height + 0.8, 0]} center>
          <div className="city-tooltip">
            <div className="city-tooltip-name">{building.fullName}</div>
            <div className="city-tooltip-row">
              <span style={{ color: building.color }}>●</span> {building.language || 'Unknown'}
            </div>
            <div className="city-tooltip-row">⭐ {building.stars || 0} stars</div>
            <div className="city-tooltip-row">🍴 {building.forks || 0} forks</div>
            {insight && (
              <div className="city-tooltip-row">🔗 {insight.connectionCount} links</div>
            )}
            {Array.isArray(building.topics) && building.topics.length > 0 && (
              <div className="city-tooltip-tags">
                {building.topics.slice(0, 4).map((t) => (
                  <span key={t} className="city-tooltip-tag">{t}</span>
                ))}
              </div>
            )}
            <div className="city-tooltip-hint">dbl-click → GitHub</div>
          </div>
        </Html>
      )}
    </group>
  )
}

// ────────────────────────────────────────────────────────────────
// City Ground Plane & Grid
// ────────────────────────────────────────────────────────────────
function CityGround({ size, spacing, gridCols, gridRows }) {
  const gridRef = useRef()

  useFrame(({ clock }) => {
    if (gridRef.current) {
      gridRef.current.material.opacity = 0.06 + Math.sin(clock.elapsedTime * 0.4) * 0.015
    }
  })

  const halfX = (gridCols * spacing) / 2 + spacing
  const halfZ = (gridRows * spacing) / 2 + spacing

  // generate grid lines
  const lines = useMemo(() => {
    const arr = []
    // vertical streets (X-axis lines at each Z interval)
    for (let r = -Math.ceil(gridRows / 2) - 1; r <= Math.ceil(gridRows / 2) + 1; r++) {
      const z = r * spacing
      arr.push({
        points: [[-halfX, 0.005, z], [halfX, 0.005, z]],
        isMain: r === 0,
      })
    }
    // horizontal streets (Z-axis lines at each X interval)
    for (let c = -Math.ceil(gridCols / 2) - 1; c <= Math.ceil(gridCols / 2) + 1; c++) {
      const x = c * spacing
      arr.push({
        points: [[x, 0.005, -halfZ], [x, 0.005, halfZ]],
        isMain: c === 0,
      })
    }
    return arr
  }, [gridCols, gridRows, spacing, halfX, halfZ])

  return (
    <group>
      {/* dark ground plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
        <planeGeometry args={[halfX * 2.5, halfZ * 2.5]} />
        <meshStandardMaterial
          color="#060a10"
          roughness={0.9}
          metalness={0.1}
        />
      </mesh>

      {/* radial ground glow */}
      <mesh ref={gridRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
        <circleGeometry args={[Math.max(halfX, halfZ) * 0.7, 64]} />
        <meshBasicMaterial
          color="#2a5878"
          transparent
          opacity={0.06}
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* grid streets */}
      {lines.map((line, i) => (
        <Line
          key={`grid-${i}`}
          points={line.points}
          color={line.isMain ? '#3a8aaa' : '#1a3a55'}
          lineWidth={line.isMain ? 1.8 : 0.6}
          transparent
          opacity={line.isMain ? 0.28 : 0.09}
        />
      ))}
    </group>
  )
}

// ────────────────────────────────────────────────────────────────
// Ambient City Particles (floating dust/fireflies)
// ────────────────────────────────────────────────────────────────
function CityParticles({ count = 100, radius = 20 }) {
  const meshRef = useRef()
  const seeds = useMemo(() =>
    Array.from({ length: count }, () => ({
      x: (Math.random() - 0.5) * radius * 2,
      y: Math.random() * 6 + 0.5,
      z: (Math.random() - 0.5) * radius * 2,
      speed: 0.15 + Math.random() * 0.4,
      phase: Math.random() * Math.PI * 2,
      size: 0.015 + Math.random() * 0.03,
    })),
    [count, radius])

  useEffect(() => {
    if (!meshRef.current) return
    for (let i = 0; i < count; i++) {
      _obj.position.set(seeds[i].x, seeds[i].y, seeds[i].z)
      _obj.scale.setScalar(seeds[i].size)
      _obj.updateMatrix()
      meshRef.current.setMatrixAt(i, _obj.matrix)
    }
    meshRef.current.instanceMatrix.needsUpdate = true
  }, [count, seeds])

  useFrame(({ clock }) => {
    if (!meshRef.current) return
    const t = clock.elapsedTime
    for (let i = 0; i < count; i++) {
      const s = seeds[i]
      _obj.position.set(
        s.x + Math.sin(t * 0.08 + s.phase) * 0.6,
        s.y + Math.sin(t * s.speed + s.phase) * 0.8,
        s.z + Math.cos(t * 0.06 + s.phase * 1.5) * 0.4
      )
      _obj.scale.setScalar(s.size * (0.7 + Math.sin(t * 1.8 + s.phase) * 0.3))
      _obj.updateMatrix()
      meshRef.current.setMatrixAt(i, _obj.matrix)
    }
    meshRef.current.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={meshRef} args={[null, null, count]}>
      <sphereGeometry args={[1, 5, 5]} />
      <meshBasicMaterial
        color="#aedcff"
        toneMapped={false}
        transparent
        opacity={0.5}
        blending={AdditiveBlending}
      />
    </instancedMesh>
  )
}

// ────────────────────────────────────────────────────────────────
// Highway Traffic (data packets along connection arcs)
// ────────────────────────────────────────────────────────────────
function HighwayTraffic({ routes, lowDetail }) {
  const packetRef = useRef()
  const packetCount = lowDetail
    ? Math.min(150, Math.max(10, routes.length * 3))
    : Math.min(500, Math.max(20, routes.length * 8))

  useEffect(() => {
    if (!packetRef.current) return
    for (let i = 0; i < packetCount; i++) {
      _obj.position.set(0, -999, 0)
      _obj.scale.set(0.06, 0.03, 0.03)
      _obj.updateMatrix()
      packetRef.current.setMatrixAt(i, _obj.matrix)
    }
    packetRef.current.instanceMatrix.needsUpdate = true
  }, [packetCount])

  useFrame(({ clock }) => {
    if (!packetRef.current || routes.length === 0) return
    const t = clock.elapsedTime
    for (let i = 0; i < packetCount; i++) {
      const route = routes[i % routes.length]
      const pts = route.points
      const speed = 0.08 + route.weight * 0.15
      const ph = ((i / packetCount) + t * speed) % 1
      const at = ph * (pts.length - 1)
      const idx = Math.floor(at)
      const next = Math.min(pts.length - 1, idx + 1)
      const mix = at - idx
      const a = pts[idx]
      const b = pts[next]

      _obj.position.set(
        a[0] + (b[0] - a[0]) * mix,
        a[1] + (b[1] - a[1]) * mix,
        a[2] + (b[2] - a[2]) * mix
      )
      const s = 0.04 + route.weight * 0.06
      _obj.scale.set(s * 1.8, s, s)

      // point packet in direction of travel
      if (idx < pts.length - 1) {
        _obj.lookAt(b[0], b[1], b[2])
      }

      _obj.updateMatrix()
      packetRef.current.setMatrixAt(i, _obj.matrix)
    }
    packetRef.current.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={packetRef} args={[null, null, packetCount]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial
        color="#80e0ff"
        toneMapped={false}
        transparent
        opacity={0.75}
        blending={AdditiveBlending}
      />
    </instancedMesh>
  )
}

// ────────────────────────────────────────────────────────────────
// City District Labels
// ────────────────────────────────────────────────────────────────
function DistrictLabels({ buildings }) {
  const labels = useMemo(() => {
    const langPositions = {}
    buildings.forEach((b) => {
      const lang = b.language || 'Unknown'
      if (!langPositions[lang]) langPositions[lang] = { xs: [], zs: [], color: b.color, count: 0 }
      langPositions[lang].xs.push(b.bx)
      langPositions[lang].zs.push(b.bz)
      langPositions[lang].count++
    })

    return Object.entries(langPositions)
      .filter(([, d]) => d.count >= 2) // only label districts with 2+ repos
      .map(([lang, d]) => {
        const avgX = d.xs.reduce((s, v) => s + v, 0) / d.count
        const avgZ = d.zs.reduce((s, v) => s + v, 0) / d.count
        return { lang, x: avgX, z: avgZ, color: d.color, count: d.count }
      })
  }, [buildings])

  return (
    <>
      {labels.map((l) => (
        <Text
          key={l.lang}
          position={[l.x, 0.02, l.z + 1.6]}
          rotation={[-Math.PI / 2, 0, 0]}
          fontSize={0.28}
          color={l.color}
          anchorX="center"
          anchorY="middle"
          fillOpacity={0.25}
          font={undefined}
        >
          {l.lang} District ({l.count})
        </Text>
      ))}
    </>
  )
}

// ────────────────────────────────────────────────────────────────
// Click-to-fly camera helper
// ────────────────────────────────────────────────────────────────
function CityFlyCamera({ flyTarget, onArrived }) {
  const { camera } = useThree()
  const targetRef = useRef(null)
  const progressRef = useRef(0)

  useEffect(() => {
    if (flyTarget) {
      targetRef.current = {
        from: camera.position.clone(),
        to: new Vector3(flyTarget.x, 5, flyTarget.z + 8),
        lookAt: new Vector3(flyTarget.x, 1.5, flyTarget.z),
      }
      progressRef.current = 0
    }
  }, [flyTarget, camera])

  useFrame((_, delta) => {
    if (!targetRef.current || progressRef.current >= 1) return
    progressRef.current = Math.min(1, progressRef.current + delta * 0.8)
    const t = progressRef.current
    const ease = t * t * (3 - 2 * t) // smoothstep
    camera.position.lerpVectors(targetRef.current.from, targetRef.current.to, ease)
    camera.lookAt(targetRef.current.lookAt)
    if (t >= 0.999) {
      targetRef.current = null
      if (onArrived) onArrived()
    }
  })

  return null
}

// ────────────────────────────────────────────────────────────────
// Main Git City Component
// ────────────────────────────────────────────────────────────────
export default function PortfolioForceGraph({
  graphData,
  onNodeFocus,
  evolutionProgress = 1,
  activeNodeId = '',
  hybridMode = 'auto',
}) {
  const groupRef = useRef()
  const [hovered, setHovered] = useState(null)
  const [selected, setSelected] = useState(null)
  const [flyTarget, setFlyTarget] = useState(null)

  const allNodes = graphData?.nodes || []
  const allLinks = graphData?.links || []
  const lowDetail = hybridMode === 'max-battery'

  // filter by evolution progress
  const { nodes, links } = useMemo(() => {
    if (!allNodes.length) return { nodes: [], links: [] }

    const hasEpoch = allNodes.some((n) => Number(n.updatedEpoch || 0) > 0)
    let minEpoch = Infinity, maxEpoch = -Infinity
    if (hasEpoch) {
      allNodes.forEach((n) => {
        const v = Number(n.updatedEpoch || 0)
        if (v > 0) { minEpoch = Math.min(minEpoch, v); maxEpoch = Math.max(maxEpoch, v) }
      })
    }

    const threshold = Math.max(0.02, Math.min(1, evolutionProgress))
    const normById = new Map()
    allNodes.forEach((n, idx) => {
      let norm = 1
      if (hasEpoch && Number(n.updatedEpoch || 0) > 0 && maxEpoch > minEpoch) {
        norm = (Number(n.updatedEpoch) - minEpoch) / (maxEpoch - minEpoch)
      } else if (allNodes.length > 1) {
        norm = idx / (allNodes.length - 1)
      }
      normById.set(n.id, norm)
    })

    let filteredNodes = allNodes.filter((n) => (normById.get(n.id) || 0) <= threshold + 1e-6)
    if (filteredNodes.length === 0) filteredNodes = [allNodes[0]]
    const visibleIds = new Set(filteredNodes.map((n) => n.id))
    const filteredLinks = allLinks.filter((l) => visibleIds.has(l.source) && visibleIds.has(l.target))
    return { nodes: filteredNodes, links: filteredLinks }
  }, [allNodes, allLinks, evolutionProgress])

  // compute city layout
  const { buildings, gridSize, spacing } = useMemo(() => computeCityLayout(nodes), [nodes])

  // build position map from layout
  const positionMap = useMemo(() => {
    const map = new Map()
    buildings.forEach((b) => map.set(b.id, [b.bx, b.height, b.bz]))
    return map
  }, [buildings])

  // compute highway routes from links
  const routes = useMemo(() => {
    return links
      .map((link) => {
        const source = positionMap.get(link.source)
        const target = positionMap.get(link.target)
        if (!source || !target) return null
        const weight = Number(link.weight || 0.2)
        const pts = makeArcPoints(source, target, 0.8 + weight * 1.5, lowDetail ? 14 : 24)
        return {
          sourceId: link.source,
          targetId: link.target,
          points: pts,
          source,
          target,
          color: link.color || '#58c3ff',
          weight,
          flow: link.flow || 'similarity',
        }
      })
      .filter(Boolean)
  }, [links, positionMap, lowDetail])

  // focused node
  const focusedNode = useMemo(() => {
    const id = hovered || selected || activeNodeId
    if (!id) return null
    return buildings.find((b) => b.id === id) || null
  }, [hovered, selected, buildings, activeNodeId])

  // neighborhood set
  const focusedNeighborhood = useMemo(() => {
    const id = focusedNode?.id
    if (!id) return new Set()
    const neighbors = new Set([id])
    links.forEach((l) => {
      if (l.source === id || l.target === id) {
        neighbors.add(l.source)
        neighbors.add(l.target)
      }
    })
    return neighbors
  }, [focusedNode, links])

  // insights per node
  const nodeInsights = useMemo(() => {
    const map = new Map()
    buildings.forEach((b) => map.set(b.id, { connectionCount: 0, strongestWeight: 0, temporalCount: 0, similarityCount: 0 }))
    links.forEach((l) => {
      const w = Number(l.weight || 0)
      const flow = l.flow || 'similarity'
        ;[l.source, l.target].forEach((id) => {
          const ins = map.get(id)
          if (ins) {
            ins.connectionCount++
            ins.strongestWeight = Math.max(ins.strongestWeight, w)
            if (flow === 'temporal') ins.temporalCount++
            else ins.similarityCount++
          }
        })
    })
    return map
  }, [buildings, links])

  useEffect(() => {
    if (onNodeFocus) onNodeFocus(focusedNode)
  }, [focusedNode, onNodeFocus])

  const handleHover = useCallback((id) => setHovered(id), [])
  const handleUnhover = useCallback((id) => setHovered((v) => (v === id ? null : v)), [])
  const handleSelect = useCallback((id) => setSelected((v) => (v === id ? null : id)), [])
  const handleFlyTo = useCallback((x, z) => setFlyTarget({ x, z }), [])

  const gridRows = Math.max(1, Math.ceil(buildings.length / gridSize))
  const cityRadius = Math.max(gridSize, gridRows) * spacing / 2 + spacing

  // slow city rotation
  useFrame(({ clock }) => {
    if (groupRef.current && !flyTarget) {
      groupRef.current.rotation.y = Math.sin(clock.elapsedTime * 0.03) * 0.04
    }
  })

  return (
    <group ref={groupRef}>
      {/* ── fly-to camera ── */}
      <CityFlyCamera flyTarget={flyTarget} onArrived={() => setFlyTarget(null)} />

      {/* ── ground & grid ── */}
      <CityGround
        size={cityRadius}
        spacing={spacing}
        gridCols={gridSize}
        gridRows={gridRows}
      />

      {/* ── district labels ── */}
      <DistrictLabels buildings={buildings} />

      {/* ── ambient particles ── */}
      {!lowDetail && <CityParticles count={80} radius={cityRadius} />}

      {/* ── highway arcs (connections) ── */}
      {routes.map((route, index) => {
        const focusId = focusedNode?.id
        const linkedToFocus = !focusId || route.sourceId === focusId || route.targetId === focusId
        const isTemporal = route.flow === 'temporal'

        return (
          <Line
            key={`highway-${index}`}
            points={route.points}
            color={linkedToFocus
              ? (isTemporal ? '#ff9a5c' : route.color)
              : '#0d1e30'
            }
            lineWidth={linkedToFocus
              ? (isTemporal ? 2.0 : 1.2) + route.weight * 1.5
              : 0.4
            }
            transparent
            opacity={linkedToFocus ? 0.4 + route.weight * 0.4 : 0.04}
          />
        )
      })}

      {/* ── highway traffic ── */}
      <HighwayTraffic routes={routes} lowDetail={lowDetail} />

      {/* ── buildings ── */}
      {buildings.map((building) => {
        const isActive = hovered === building.id || selected === building.id || activeNodeId === building.id
        const hasFocus = !!focusedNode?.id
        const inNeighborhood = !hasFocus || focusedNeighborhood.has(building.id)
        const insight = nodeInsights.get(building.id)

        return (
          <CityBuilding
            key={building.id}
            building={building}
            isActive={isActive}
            inNeighborhood={inNeighborhood}
            insight={insight}
            onHover={handleHover}
            onUnhover={handleUnhover}
            onSelect={handleSelect}
            onFlyTo={handleFlyTo}
          />
        )
      })}
    </group>
  )
}
