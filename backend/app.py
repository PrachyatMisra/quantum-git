#!/usr/bin/env python3
# pyright: reportMissingImports=false, reportMissingModuleSource=false, reportAttributeAccessIssue=false, reportCallIssue=false, reportArgumentType=false, reportPossiblyUnboundVariable=false, reportOptionalMemberAccess=false
"""
Quantum Git: Flask-SocketIO Backend Server
Real-time particle synchronization and ML processing
"""

import os
import json
import time
import threading
from dataclasses import dataclass, asdict
from typing import Dict, List, Optional
from collections import defaultdict

from flask import Flask, request, jsonify
from flask_socketio import SocketIO, emit, join_room, leave_room
from flask_cors import CORS
import numpy as np

from particle_engine import ParticleEngine, Particle
from gnn_model import ParticleGNN
from code_analyzer import CodeAnalyzer
from hand_tracker import HandTracker

# ═══════════════════════════════════════════════════════════════
# Application Setup
# ═══════════════════════════════════════════════════════════════

app = Flask(__name__)
app.config['SECRET_KEY'] = os.urandom(24)
CORS(app, origins="*")

socketio = SocketIO(
    app,
    cors_allowed_origins="*",
    async_mode='eventlet',
    ping_timeout=60,
    ping_interval=25
)

# ═══════════════════════════════════════════════════════════════
# Global State Management
# ═══════════════════════════════════════════════════════════════

@dataclass
class WindowState:
    window_id: str
    position: Dict[str, float]  # {x, y, width, height}
    particles: List[Dict]
    last_update: float
    is_active: bool = True

class QuantumGitState:
    """Central state manager for all connected windows"""
    
    def __init__(self):
        self.windows: Dict[str, WindowState] = {}
        self.entanglements: List[Dict] = []
        self.particle_engine = ParticleEngine()
        self.gnn_model = ParticleGNN()
        self.code_analyzer = CodeAnalyzer()
        self.hand_tracker = HandTracker()
        self.lock = threading.Lock()
        
    def register_window(self, window_id: str, position: Dict) -> WindowState:
        with self.lock:
            window = WindowState(
                window_id=window_id,
                position=position,
                particles=[],
                last_update=time.time()
            )
            self.windows[window_id] = window
            return window
    
    def update_window_position(self, window_id: str, position: Dict):
        with self.lock:
            if window_id in self.windows:
                self.windows[window_id].position = position
                self.windows[window_id].last_update = time.time()
                self._recalculate_entanglements()
    
    def _recalculate_entanglements(self):
        """Calculate quantum entanglements between nearby windows"""
        self.entanglements = []
        window_list = list(self.windows.values())
        
        for i, w1 in enumerate(window_list):
            for w2 in window_list[i+1:]:
                distance = self._calculate_window_distance(w1, w2)
                
                # Entanglement threshold: 200 pixels
                if distance < 200:
                    strength = 1.0 - (distance / 200)
                    self.entanglements.append({
                        'window1': w1.window_id,
                        'window2': w2.window_id,
                        'strength': strength,
                        'distance': distance
                    })
    
    def _calculate_window_distance(self, w1: WindowState, w2: WindowState) -> float:
        """Calculate edge-to-edge distance between windows"""
        p1, p2 = w1.position, w2.position
        
        # Calculate closest edges
        dx = max(0, max(p1['x'] - (p2['x'] + p2['width']),
                       p2['x'] - (p1['x'] + p1['width'])))
        dy = max(0, max(p1['y'] - (p2['y'] + p2['height']),
                       p2['y'] - (p1['y'] + p1['height'])))
        
        return np.sqrt(dx**2 + dy**2)
    
    def get_full_state(self) -> Dict:
        with self.lock:
            return {
                'windows': {wid: asdict(w) for wid, w in self.windows.items()},
                'entanglements': self.entanglements,
                'particle_count': sum(len(w.particles) for w in self.windows.values())
            }

state = QuantumGitState()

# ═══════════════════════════════════════════════════════════════
# Socket.IO Event Handlers
# ═══════════════════════════════════════════════════════════════

@socketio.on('connect')
def handle_connect():
    print(f"✨ Client connected: {request.sid}")
    emit('connection_ack', {'status': 'connected', 'sid': request.sid})

@socketio.on('disconnect')
def handle_disconnect():
    print(f"💫 Client disconnected: {request.sid}")
    # Clean up window state
    windows_to_remove = [
        wid for wid, w in state.windows.items() 
        if wid.startswith(request.sid)
    ]
    for wid in windows_to_remove:
        del state.windows[wid]
    
    socketio.emit('state_update', state.get_full_state())

@socketio.on('register_window')
def handle_register_window(data):
    """Register a new browser window"""
    window_id = data.get('window_id', f"{request.sid}_{time.time()}")
    position = data.get('position', {'x': 0, 'y': 0, 'width': 800, 'height': 600})
    
    window = state.register_window(window_id, position)
    join_room(window_id)
    
    print(f"🪟 Window registered: {window_id}")
    emit('window_registered', {'window_id': window_id})
    socketio.emit('state_update', state.get_full_state())

@socketio.on('window_moved')
def handle_window_moved(data):
    """Handle window position updates"""
    window_id = data['window_id']
    position = data['position']
    
    state.update_window_position(window_id, position)
    socketio.emit('entanglement_update', {
        'entanglements': state.entanglements
    })

@socketio.on('particle_update')
def handle_particle_update(data):
    """Sync particle positions between windows"""
    window_id = data['window_id']
    particles = data['particles']
    
    if window_id in state.windows:
        state.windows[window_id].particles = particles
        
        # Broadcast to entangled windows
        for ent in state.entanglements:
            if ent['window1'] == window_id:
                target = ent['window2']
            elif ent['window2'] == window_id:
                target = ent['window1']
            else:
                continue
            
            socketio.emit('entangled_particles', {
                'source_window': window_id,
                'particles': particles,
                'entanglement_strength': ent['strength']
            }, room=target)

@socketio.on('analyze_code')
def handle_analyze_code(data):
    """Analyze code and return particle properties"""
    code = data.get('code', '')
    file_path = data.get('file_path', 'unknown')
    
    analysis = state.code_analyzer.analyze(code, file_path)
    
    emit('code_analysis', {
        'file_path': file_path,
        'complexity': analysis['complexity'],
        'embedding': analysis['embedding'].tolist(),
        'particle_properties': analysis['particle_properties']
    })

@socketio.on('hand_gesture')
def handle_hand_gesture(data):
    """Process hand tracking data"""
    landmarks = data.get('landmarks', [])
    gesture = state.hand_tracker.detect_gesture(landmarks)
    
    if gesture:
        socketio.emit('gesture_detected', {
            'gesture': gesture['type'],
            'position': gesture['position'],
            'confidence': gesture['confidence']
        })
        
        # Handle merge gesture
        if gesture['type'] == 'pinch' and gesture['confidence'] > 0.8:
            socketio.emit('merge_triggered', {
                'position': gesture['position']
            })

@socketio.on('request_gnn_update')
def handle_gnn_update(data):
    """Get GNN-computed particle forces"""
    particles = data.get('particles', [])
    
    if len(particles) > 1:
        forces = state.gnn_model.compute_forces(particles)
        emit('gnn_forces', {'forces': forces.tolist()})

# ═══════════════════════════════════════════════════════════════
# REST API Endpoints
# ═══════════════════════════════════════════════════════════════

@app.route('/api/health')
def health_check():
    return jsonify({
        'status': 'healthy',
        'windows_connected': len(state.windows),
        'entanglements_active': len(state.entanglements)
    })

@app.route('/api/state')
def get_state():
    return jsonify(state.get_full_state())

@app.route('/api/analyze', methods=['POST'])
def analyze_code_rest():
    data = request.json
    code = data.get('code', '')
    analysis = state.code_analyzer.analyze(code)
    return jsonify(analysis)

# ═══════════════════════════════════════════════════════════════
# Background Tasks
# ═══════════════════════════════════════════════════════════════

def physics_loop():
    """Continuous physics simulation"""
    while True:
        socketio.sleep(1/60)  # 60 FPS
        
        # Update particle physics using GNN
        for window_id, window in list(state.windows.items()):
            if window.particles:
                forces = state.gnn_model.compute_forces(window.particles)
                socketio.emit('physics_update', {
                    'window_id': window_id,
                    'forces': forces.tolist() if hasattr(forces, 'tolist') else forces
                }, room=window_id)

# ═══════════════════════════════════════════════════════════════
# Main Entry Point
# ═══════════════════════════════════════════════════════════════

if __name__ == '__main__':
    print("""
    ╔═══════════════════════════════════════════════════════════╗
    ║          🌌 QUANTUM GIT SERVER STARTING 🌌               ║
    ╠═══════════════════════════════════════════════════════════╣
    ║  Multi-Window Particle Visualization Backend              ║
    ║  Real-time sync via Socket.IO                            ║
    ║  ML-powered particle physics (GNN)                       ║
    ║  Code analysis with LLM embeddings                       ║
    ╚═══════════════════════════════════════════════════════════╝
    """)
    
    # Start background physics loop
    socketio.start_background_task(physics_loop)
    
    socketio.run(
        app,
        host='0.0.0.0',
        port=5000,
        debug=True
    )