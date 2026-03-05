// @ts-nocheck
/**
 * Quantum Git: Main Application
 * Multi-window particle visualization with real-time sync
 */

import React, { useEffect, useState, useCallback } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Environment, Stars } from '@react-three/drei';
import { EffectComposer, Bloom, ChromaticAberration } from '@react-three/postprocessing';
import { Leva, useControls } from 'leva';

import ParticleSystem from './components/ParticleSystem';
import QuantumBonds from './components/QuantumBonds.jsx';
import AROverlay from './components/AROverlay';
import { useQuantumStore } from './store/quantumStore';
import { useSocketConnection } from './hooks/useSocketConnection';
import { useWindowSync } from './hooks/useWindowSync';
import { useHandTracking } from './hooks/useHanTracking.js';

import './App.css';

function App() {
  const [windowId] = useState(() => `window_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`);
  
  // Connect to store
  const {
    particles,
    entanglements,
    codeModules,
    isConnected,
    addParticle,
    updateParticles
  } = useQuantumStore();
  
  // Socket connection
  const { socket, emit } = useSocketConnection(windowId);
  
  // Window position sync
  const { windowPosition, nearbyWindows } = useWindowSync(windowId, socket);
  
  // Hand tracking
  const { isTracking, currentGesture, startTracking, stopTracking } = useHandTracking(socket);
  
  // Leva controls
  const { bloomIntensity, particleCount, physicsEnabled, arEnabled } = useControls({
    bloomIntensity: { value: 1.5, min: 0, max: 3 },
    particleCount: { value: 50, min: 10, max: 200, step: 10 },
    physicsEnabled: true,
    arEnabled: false
  });
  
  // Initialize particles
  useEffect(() => {
    if (particles.length === 0) {
      const initialParticles = Array.from({ length: particleCount }, (_, i) => ({
        id: `particle_${i}`,
        position: [
          (Math.random() - 0.5) * 10,
          (Math.random() - 0.5) * 10,
          (Math.random() - 0.5) * 10
        ],
        velocity: [0, 0, 0],
        color: [0.2, 0.8, 0.4],
        mass: 1,
        complexity_score: Math.random()
      }));
      
      updateParticles(initialParticles);
    }
  }, []);
  
  // Toggle AR
  useEffect(() => {
    if (arEnabled) {
      startTracking();
    } else {
      stopTracking();
    }
  }, [arEnabled]);

  return (
    <div className="app-container">
      <Leva collapsed />
      
      {/* Status Bar */}
      <div className="status-bar">
        <div className={`connection-status ${isConnected ? 'connected' : 'disconnected'}`}>
          {isConnected ? '🟢 Connected' : '🔴 Disconnected'}
        </div>
        <div className="window-id">Window: {windowId.slice(-8)}</div>
        <div className="particle-count">Particles: {particles.length}</div>
        <div className="entanglement-count">
          Entanglements: {entanglements.length}
        </div>
        {currentGesture && (
          <div className="gesture-indicator">
            ✋ {currentGesture.type}
          </div>
        )}
      </div>
      
      {/* 3D Canvas */}
      <Canvas
        camera={{ position: [0, 0, 20], fov: 60 }}
        gl={{ antialias: true, alpha: true }}
        style={{ background: '#000011' }}
      >
        {/* Lighting */}
        <ambientLight intensity={0.2} />
        <pointLight position={[10, 10, 10]} intensity={0.5} />
        
        {/* Stars background */}
        <Stars
          radius={100}
          depth={50}
          count={5000}
          factor={4}
          saturation={0}
          fade
        />
        
        {/* Particle System */}
        <ParticleSystem
          particles={particles}
          physicsEnabled={physicsEnabled}
          windowId={windowId}
          socket={socket}
        />
        
        {/* Quantum Bonds */}
        <QuantumBonds
          entanglements={entanglements}
          particles={particles}
        />
        
        {/* AR Overlay */}
        {arEnabled && (
          <AROverlay
            currentGesture={currentGesture}
            windowPosition={windowPosition}
          />
        )}
        
        {/* Post-processing */}
        <EffectComposer>
          <Bloom
            intensity={bloomIntensity}
            luminanceThreshold={0.2}
            luminanceSmoothing={0.9}
          />
          <ChromaticAberration offset={[0.002, 0.002]} />
        </EffectComposer>
        
        {/* Controls */}
        <OrbitControls
          enablePan={true}
          enableZoom={true}
          enableRotate={true}
        />
      </Canvas>
      
      {/* Code Input Panel */}
      <CodeInputPanel socket={socket} windowId={windowId} />
    </div>
  );
}

// Code Input Panel Component
function CodeInputPanel({ socket, windowId }) {
  const [code, setCode] = useState('');
  const [isExpanded, setIsExpanded] = useState(false);
  const addParticle = useQuantumStore(state => state.addParticle);
  
  const handleAnalyze = useCallback(() => {
    if (socket && code.trim()) {
      socket.emit('analyze_code', {
        code: code,
        file_path: 'input.py',
        window_id: windowId
      });
    }
  }, [socket, code, windowId]);
  
  useEffect(() => {
    if (socket) {
      socket.on('code_analysis', (data) => {
        // Create particle from analysis
        const props = data.particle_properties;
        
        addParticle({
          id: `code_${Date.now()}`,
          position: [
            (Math.random() - 0.5) * 10,
            (Math.random() - 0.5) * 10,
            0
          ],
          velocity: [0, 0, 0],
          color: props.color,
          mass: props.mass,
          complexity_score: data.complexity_score,
          glow_intensity: props.glow_intensity,
          vibration: props.vibration,
          embedding: data.embedding.slice(0, 10)
        });
      });
    }
  }, [socket, addParticle]);
  
  return (
    <div className={`code-panel ${isExpanded ? 'expanded' : 'collapsed'}`}>
      <button 
        className="toggle-btn"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        {isExpanded ? '▼' : '▲'} Code Input
      </button>
      
      {isExpanded && (
        <div className="code-content">
          <textarea
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Paste Python code here to analyze..."
            rows={10}
          />
          <button onClick={handleAnalyze} className="analyze-btn">
            🔬 Analyze & Create Particle
          </button>
        </div>
      )}
    </div>
  );
}

export default App;