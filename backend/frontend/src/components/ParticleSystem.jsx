/**
 * ParticleSystem: 3D particle rendering with physics
 */

import React, { useRef, useMemo, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useQuantumStore } from '../store/quantumStore';

// Vertex shader for particles
const vertexShader = `
  attribute float size;
  attribute vec3 customColor;
  attribute float glow;
  
  varying vec3 vColor;
  varying float vGlow;
  
  void main() {
    vColor = customColor;
    vGlow = glow;
    
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * (300.0 / -mvPosition.z);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

// Fragment shader for glowing particles
const fragmentShader = `
  varying vec3 vColor;
  varying float vGlow;
  
  void main() {
    // Create circular particle with soft edges
    float dist = length(gl_PointCoord - vec2(0.5));
    if (dist > 0.5) discard;
    
    // Soft glow falloff
    float alpha = 1.0 - smoothstep(0.0, 0.5, dist);
    alpha *= vGlow;
    
    // Add inner glow
    float innerGlow = 1.0 - smoothstep(0.0, 0.2, dist);
    vec3 finalColor = mix(vColor, vec3(1.0), innerGlow * 0.5);
    
    gl_FragColor = vec4(finalColor, alpha);
  }
`;

function ParticleSystem({ particles, physicsEnabled, windowId, socket }) {
  const meshRef = useRef();
  const updateParticles = useQuantumStore(state => state.updateParticles);
  
  // GNN forces from server
  const gnnForcesRef = useRef({});
  
  // Create geometry and attributes
  const { geometry, positions, colors, sizes, glows } = useMemo(() => {
    const count = particles.length || 1;
    const geo = new THREE.BufferGeometry();
    
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const siz = new Float32Array(count);
    const glo = new Float32Array(count);
    
    particles.forEach((p, i) => {
      pos[i * 3] = p.position[0];
      pos[i * 3 + 1] = p.position[1];
      pos[i * 3 + 2] = p.position[2] || 0;
      
      col[i * 3] = p.color?.[0] || 0.2;
      col[i * 3 + 1] = p.color?.[1] || 0.8;
      col[i * 3 + 2] = p.color?.[2] || 0.4;
      
      siz[i] = 20 + (p.mass || 1) * 10;
      glo[i] = p.glow_intensity || 1.0;
    });
    
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('customColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(siz, 1));
    geo.setAttribute('glow', new THREE.BufferAttribute(glo, 1));
    
    return { geometry: geo, positions: pos, colors: col, sizes: siz, glows: glo };
  }, [particles.length]);
  
  // Shader material
  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
  }, []);
  
  // Listen for GNN forces
  useEffect(() => {
    if (socket) {
      socket.on('gnn_forces', (data) => {
        gnnForcesRef.current = data.forces;
      });
      
      socket.on('physics_update', (data) => {
        if (data.window_id === windowId) {
          gnnForcesRef.current = data.forces;
        }
      });
    }
  }, [socket, windowId]);
  
  // Animation loop
  useFrame((state, delta) => {
    if (!meshRef.current || !physicsEnabled) return;
    
    const posAttr = meshRef.current.geometry.getAttribute('position');
    const colAttr = meshRef.current.geometry.getAttribute('customColor');
    const glowAttr = meshRef.current.geometry.getAttribute('glow');
    const time = state.clock.elapsedTime;
    
    const updatedParticles = particles.map((particle, i) => {
      let x = posAttr.array[i * 3];
      let y = posAttr.array[i * 3 + 1];
      let z = posAttr.array[i * 3 + 2];
      
      // Apply GNN forces
      const forces = gnnForcesRef.current[i] || [0, 0, 0];
      const vel = particle.velocity || [0, 0, 0];
      
      vel[0] += forces[0] * delta;
      vel[1] += forces[1] * delta;
      vel[2] += forces[2] * delta;
      
      // Damping
      vel[0] *= 0.98;
      vel[1] *= 0.98;
      vel[2] *= 0.98;
      
      // Update position
      x += vel[0] * delta * 10;
      y += vel[1] * delta * 10;
      z += vel[2] * delta * 10;
      
      // Add vibration based on complexity
      const vibration = particle.vibration || 0;
      if (vibration > 0) {
        x += Math.sin(time * 20 + i) * vibration * 0.1;
        y += Math.cos(time * 20 + i) * vibration * 0.1;
      }
      
      // Update buffer
      posAttr.array[i * 3] = x;
      posAttr.array[i * 3 + 1] = y;
      posAttr.array[i * 3 + 2] = z;
      
      // Pulse glow
      const baseglow = particle.glow_intensity || 1.0;
      glowAttr.array[i] = baseglow * (0.8 + 0.2 * Math.sin(time * 3 + i));
      
      // Update color based on complexity
      const complexity = particle.complexity_score || 0.5;
      if (complexity > 0.7) {
        colAttr.array[i * 3] = 0.8;     // Red
        colAttr.array[i * 3 + 1] = 0.2 + 0.1 * Math.sin(time * 5);
        colAttr.array[i * 3 + 2] = 0.2;
      } else if (complexity < 0.3) {
        colAttr.array[i * 3] = 0.2;     // Green
        colAttr.array[i * 3 + 1] = 0.8;
        colAttr.array[i * 3 + 2] = 0.4;
      }
      
      return {
        ...particle,
        position: [x, y, z],
        velocity: vel
      };
    });
    
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    glowAttr.needsUpdate = true;
    
    // Sync with server periodically
    if (socket && Math.random() < 0.05) {
      socket.emit('particle_update', {
        window_id: windowId,
        particles: updatedParticles
      });
      
      // Request GNN forces
      socket.emit('request_gnn_update', {
        particles: updatedParticles
      });
    }
  });
  
  return (
    <points ref={meshRef} geometry={geometry} material={material} />
  );
}

export default ParticleSystem;