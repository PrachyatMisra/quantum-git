/**
 * QuantumBonds: Render entanglement connections between particles
 */

import React, { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

function QuantumBonds({ entanglements, particles }) {
  const lineRefs = useRef([]);
  
  // Create particle position map
  const particleMap = useMemo(() => {
    const map = {};
    particles.forEach(p => {
      map[p.id] = p.position;
    });
    return map;
  }, [particles]);
  
  // Bond shader
  const bondMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        color1: { value: new THREE.Color(0.2, 0.8, 0.4) },
        color2: { value: new THREE.Color(0.8, 0.2, 0.2) }
      },
      vertexShader: `
        varying float vProgress;
        attribute float progress;
        
        void main() {
          vProgress = progress;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float time;
        uniform vec3 color1;
        uniform vec3 color2;
        varying float vProgress;
        
        void main() {
          // Animated pulse along the bond
          float pulse = sin(vProgress * 10.0 - time * 5.0) * 0.5 + 0.5;
          vec3 color = mix(color1, color2, vProgress);
          float alpha = 0.5 + 0.5 * pulse;
          
          gl_FragColor = vec4(color, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
  }, []);
  
  // Create bond geometries
  const bonds = useMemo(() => {
    return entanglements.map((ent, idx) => {
      const segments = 50;
      const points = [];
      const progresses = [];
      
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        // Will be updated in animation
        points.push(new THREE.Vector3(0, 0, 0));
        progresses.push(t);
      }
      
      const geometry = new THREE.BufferGeometry().setFromPoints(points);
      geometry.setAttribute(
        'progress',
        new THREE.Float32BufferAttribute(progresses, 1)
      );
      
      return {
        entanglement: ent,
        geometry,
        key: `bond_${idx}`
      };
    });
  }, [entanglements]);
  
  // Animation
  useFrame((state) => {
    bondMaterial.uniforms.time.value = state.clock.elapsedTime;
    
    bonds.forEach((bond, idx) => {
      const { entanglement, geometry } = bond;
      const posAttr = geometry.getAttribute('position');
      
      // Find connected particles
      const p1 = particles.find(p => p.window === entanglement.window1);
      const p2 = particles.find(p => p.window === entanglement.window2);
      
      if (!p1 || !p2) return;
      
      const start = new THREE.Vector3(...p1.position);
      const end = new THREE.Vector3(...p2.position);
      
      // Create curved bond with oscillation
      const segments = posAttr.count;
      const time = state.clock.elapsedTime;
      
      for (let i = 0; i < segments; i++) {
        const t = i / (segments - 1);
        
        // Interpolate along bond
        const point = new THREE.Vector3().lerpVectors(start, end, t);
        
        // Add perpendicular oscillation
        const perpX = Math.sin(t * Math.PI * 4 + time * 3) * 0.5 * entanglement.strength;
        const perpY = Math.cos(t * Math.PI * 4 + time * 3) * 0.5 * entanglement.strength;
        
        point.x += perpX;
        point.y += perpY;
        
        posAttr.setXYZ(i, point.x, point.y, point.z);
      }
      
      posAttr.needsUpdate = true;
    });
  });
  
  if (bonds.length === 0) return null;
  
  return (
    <group>
      {bonds.map((bond) => (
        <line key={bond.key} geometry={bond.geometry} material={bondMaterial} />
      ))}
    </group>
  );
}

export default QuantumBonds;