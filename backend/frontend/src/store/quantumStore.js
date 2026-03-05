/**
 * Zustand store for quantum state management
 */

import { create } from 'zustand';

export const useQuantumStore = create((set, get) => ({
  // Connection state
  isConnected: false,
  setConnected: (connected) => set({ isConnected: connected }),
  
  // Particles
  particles: [],
  
  addParticle: (particle) => set((state) => ({
    particles: [...state.particles, particle]
  })),
  
  removeParticle: (id) => set((state) => ({
    particles: state.particles.filter(p => p.id !== id)
  })),
  
  updateParticles: (particles) => set({ particles }),
  
  updateParticle: (id, updates) => set((state) => ({
    particles: state.particles.map(p => 
      p.id === id ? { ...p, ...updates } : p
    )
  })),
  
  // Entanglements
  entanglements: [],
  updateEntanglements: (entanglements) => set({ entanglements }),
  
  // Code modules
  codeModules: [],
  addCodeModule: (module) => set((state) => ({
    codeModules: [...state.codeModules, module]
  })),
  
  // AR state
  arEnabled: false,
  setAREnabled: (enabled) => set({ arEnabled: enabled }),
  currentGesture: null,
  setCurrentGesture: (gesture) => set({ currentGesture: gesture }),
  
  // Head tracking
  headPose: { yaw: 0, pitch: 0, roll: 0 },
  setHeadPose: (pose) => set({ headPose: pose })
}));