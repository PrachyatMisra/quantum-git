#!/usr/bin/env python3
"""
Quantum Git — Unified Backend Server
─────────────────────────────────────
Real-time particle synchronization via Socket.IO,
code complexity analysis, hand-gesture recognition,
and GitHub portfolio graph generation.
"""

import os
import sys
import time
import threading
import math
import random
import hashlib
import ast
import re

from flask import Flask, request, jsonify
from flask_socketio import SocketIO, emit, join_room
from flask_cors import CORS
import numpy as np

# ═══════════════════════════════════════════════════════════════
# Optional heavy imports (graceful fallback)
# ═══════════════════════════════════════════════════════════════

HAS_TRANSFORMERS = False
_sentence_model = None

try:
    from sentence_transformers import SentenceTransformer
    HAS_TRANSFORMERS = True
except ImportError:
    pass

HAS_MEDIAPIPE = False
try:
    import cv2
    import mediapipe as mp
    HAS_MEDIAPIPE = True
except ImportError:
    pass

# ═══════════════════════════════════════════════════════════════
# Code Complexity Analyzer (inline — no external file needed)
# ═══════════════════════════════════════════════════════════════


def _analyze_python(code: str) -> dict:
    metrics = {
        'cyclomatic_complexity': 0,
        'lines_of_code': 0,
        'functions': 0,
        'classes': 0,
        'imports': 0,
        'nested_depth': 0,
        'has_errors': False,
    }
    try:
        tree = ast.parse(code)
        metrics['lines_of_code'] = max(1, len(code.splitlines()))
        for node in ast.walk(tree):
            if isinstance(node, ast.FunctionDef):
                metrics['functions'] += 1
            elif isinstance(node, ast.ClassDef):
                metrics['classes'] += 1
            elif isinstance(node, (ast.Import, ast.ImportFrom)):
                metrics['imports'] += 1
            elif isinstance(node, (ast.If, ast.While, ast.For, ast.Try)):
                metrics['cyclomatic_complexity'] += 1
            elif isinstance(node, (ast.And, ast.Or)):
                metrics['cyclomatic_complexity'] += 1
        metrics['nested_depth'] = _max_depth(tree)
    except SyntaxError:
        metrics['has_errors'] = True
        metrics['cyclomatic_complexity'] = 10
    return metrics


def _max_depth(node, depth=0):
    max_child = depth
    for child in ast.iter_child_nodes(node):
        if isinstance(child, (ast.If, ast.While, ast.For, ast.With, ast.Try,
                              ast.FunctionDef, ast.ClassDef)):
            max_child = max(max_child, _max_depth(child, depth + 1))
        else:
            max_child = max(max_child, _max_depth(child, depth))
    return max_child


def _analyze_javascript(code: str) -> dict:
    return {
        'cyclomatic_complexity': len(re.findall(r'\bif\b|\bfor\b|\bwhile\b|\bcase\b|\bcatch\b', code)),
        'lines_of_code': max(1, len(code.splitlines())),
        'functions': len(re.findall(r'\bfunction\b|\b=>\b', code)),
        'classes': len(re.findall(r'\bclass\b', code)),
        'has_errors': False,
    }


def _hash_embedding(text: str, dim: int = 384) -> np.ndarray:
    """Deterministic pseudo-embedding from SHA-256 hash (no ML model needed)."""
    h = hashlib.sha256(text.encode()).digest()
    emb = np.zeros(dim)
    for i in range(min(len(h), dim)):
        emb[i] = (h[i % len(h)] - 128) / 128.0
    emb[0] = len(text) / 1000.0
    emb[1] = text.count('\n') / 100.0
    emb[2] = text.count('def ') / 10.0
    emb[3] = text.count('class ') / 10.0
    emb[4] = text.count('if ') / 20.0
    norm = np.linalg.norm(emb)
    if norm > 0:
        emb /= norm
    return emb


_embedding_cache: dict = {}


def _get_embedding(text: str) -> np.ndarray:
    global _sentence_model
    key = hashlib.md5(text.encode()).hexdigest()
    if key in _embedding_cache:
        return _embedding_cache[key]

    if HAS_TRANSFORMERS:
        if _sentence_model is None:
            _sentence_model = SentenceTransformer('all-MiniLM-L6-v2')
        emb = _sentence_model.encode(text, convert_to_numpy=True)
    else:
        emb = _hash_embedding(text)
    _embedding_cache[key] = emb
    return emb


def analyze_code(code: str, file_path: str = 'unknown') -> dict:
    if file_path.endswith('.py') or 'def ' in code:
        metrics = _analyze_python(code)
    elif file_path.endswith(('.js', '.ts', '.jsx', '.tsx')):
        metrics = _analyze_javascript(code)
    else:
        metrics = {
            'cyclomatic_complexity': len(re.findall(r'\bif\b', code)),
            'lines_of_code': max(1, len(code.splitlines())),
            'has_errors': False,
        }
    raw = (
        metrics.get('cyclomatic_complexity', 0) * 0.3
        + metrics.get('nested_depth', 0) * 0.3
        + (1 if metrics.get('has_errors') else 0) * 0.4
    )
    complexity_score = min(1.0, raw / 20)

    if complexity_score < 0.3:
        color = [0.20, 0.85, 0.45]
    elif complexity_score < 0.7:
        color = [0.95, 0.78, 0.25]
    else:
        color = [0.93, 0.30, 0.27]

    lines = metrics.get('lines_of_code', 1)
    return {
        'complexity_score': complexity_score,
        'complexity': metrics,
        'particle_properties': {
            'color': color,
            'mass': round(0.8 + lines / 180.0, 3),
            'spin': round(0.2 + complexity_score * 1.6, 3),
            'energy': round(0.3 + complexity_score * 0.7, 3),
        },
    }


# ═══════════════════════════════════════════════════════════════
# Hand Gesture Detector (lightweight inline version)
# ═══════════════════════════════════════════════════════════════


def detect_gesture(landmarks: list) -> dict | None:
    """Detect gestures from a list of 21 {x, y, z} hand landmarks."""
    if not landmarks or len(landmarks) < 21:
        return None
    pts = np.array([[l['x'], l['y'], l['z']] for l in landmarks])
    thumb_tip = pts[4]
    index_tip = pts[8]
    pinch_dist = np.linalg.norm(thumb_tip - index_tip)
    threshold = 0.05
    if pinch_dist < threshold:
        pos = ((thumb_tip + index_tip) / 2).tolist()
        return {'type': 'pinch', 'position': pos, 'confidence': 1.0 - pinch_dist / threshold}
    return None


# ═══════════════════════════════════════════════════════════════
# N-body force computation (lightweight numpy)
# ═══════════════════════════════════════════════════════════════


def _compute_particle_forces(particles: list) -> list:
    n = len(particles)
    if n == 0:
        return []
    positions = np.array([p.get('position', [0.0, 0.0, 0.0])[:3] for p in particles], dtype=float)
    masses = np.array([max(0.1, float(p.get('mass', 1.0))) for p in particles], dtype=float)
    energies = np.array([float(p.get('energy', 0.5)) for p in particles], dtype=float)
    complexities = np.array([float(p.get('complexity_score', 0.3)) for p in particles], dtype=float)
    forces = np.zeros((n, 3), dtype=float)

    for i in range(n):
        to_center = -positions[i]
        forces[i] += to_center * (0.015 + (1.0 - complexities[i]) * 0.03)
        for j in range(i + 1, n):
            delta = positions[j] - positions[i]
            dist = np.linalg.norm(delta) + 1e-5
            direction = delta / dist
            attract = (masses[i] * masses[j]) / (dist * dist) * 0.12
            repel = (0.03 + 0.35 * (complexities[i] + complexities[j]) * 0.5) / (dist * dist)
            net = attract - repel
            forces[i] += direction * net
            forces[j] -= direction * net

    jitter = np.random.normal(0.0, 0.008, size=forces.shape)
    forces += jitter + energies[:, None] * 0.004
    forces = np.clip(forces, -0.35, 0.35)
    return forces.tolist()


# ═══════════════════════════════════════════════════════════════
# Quantum State Manager
# ═══════════════════════════════════════════════════════════════


class QuantumState:
    def __init__(self):
        self.windows: dict = {}
        self.entanglements: list = []
        self._lock = threading.Lock()

    def _default_position(self):
        return {'x': 0, 'y': 0, 'width': 800, 'height': 600}

    def add_window(self, window_id: str, sid: str, position: dict):
        safe = self._sanitize(position)
        with self._lock:
            self.windows[window_id] = {
                'id': window_id, 'sid': sid, 'position': safe,
                'particles': [], 'last_seen': time.time(),
            }
            self._recalc()

    def update_position(self, window_id: str, position: dict):
        with self._lock:
            if window_id in self.windows:
                self.windows[window_id]['position'] = self._sanitize(position)
                self.windows[window_id]['last_seen'] = time.time()
                self._recalc()

    def remove_window(self, window_id: str):
        with self._lock:
            self.windows.pop(window_id, None)
            self._recalc()

    def remove_sid(self, sid: str) -> list:
        removed = []
        with self._lock:
            for wid in list(self.windows):
                if self.windows[wid].get('sid') == sid:
                    removed.append(wid)
                    del self.windows[wid]
            self._recalc()
        return removed

    def _sanitize(self, raw):
        d = self._default_position()
        if not isinstance(raw, dict):
            return d
        p = {}
        for k in ('x', 'y', 'width', 'height'):
            v = raw.get(k, d[k])
            p[k] = float(v) if isinstance(v, (int, float)) else d[k]
        p['width'] = max(1.0, p['width'])
        p['height'] = max(1.0, p['height'])
        return p

    def _recalc(self):
        self.entanglements = []
        wl = list(self.windows.values())
        for i, w1 in enumerate(wl):
            for w2 in wl[i + 1:]:
                dist = self._distance(w1['position'], w2['position'])
                if dist < 300:
                    strength = max(0.0, 1.0 - dist / 300)
                    self.entanglements.append({
                        'window1': w1['id'], 'window2': w2['id'],
                        'strength': strength, 'distance': dist,
                        'phase': (time.time() * 2.0 + i) % 6.28318,
                    })

    def _distance(self, p1, p2):
        dx = max(0, max(p1['x'] - (p2['x'] + p2['width']), p2['x'] - (p1['x'] + p1['width'])))
        dy = max(0, max(p1['y'] - (p2['y'] + p2['height']), p2['y'] - (p1['y'] + p1['height'])))
        return (dx ** 2 + dy ** 2) ** 0.5

    def payload(self):
        return {
            'windows': self.windows,
            'entanglements': self.entanglements,
            'window_count': len(self.windows),
        }


# ═══════════════════════════════════════════════════════════════
# Flask App & Socket.IO
# ═══════════════════════════════════════════════════════════════

app = Flask(__name__)
app.config['SECRET_KEY'] = 'quantum-git-secret-2026'
CORS(app, origins="*")

socketio = SocketIO(app, cors_allowed_origins="*", async_mode='threading')

state = QuantumState()
_last_broadcast: dict = {}  # window_id → last broadcast timestamp

# ── Socket.IO events ─────────────────────────────────────────

@socketio.on('connect')
def handle_connect():
    print(f"✨ Client connected: {request.sid}")
    emit('connection_ack', {'status': 'connected', 'sid': request.sid})


@socketio.on('disconnect')
def handle_disconnect():
    print(f"💫 Client disconnected: {request.sid}")
    state.remove_sid(request.sid)
    socketio.emit('state_update', state.payload())


@socketio.on('register_window')
def handle_register_window(data):
    data = data or {}
    wid = data.get('window_id', f"{request.sid}_{int(time.time() * 1000)}")
    position = data.get('position', state._default_position())
    state.add_window(wid, request.sid, position)
    join_room(wid)
    print(f"🪟  Window registered: {wid}")
    emit('window_registered', {'window_id': wid})
    socketio.emit('state_update', state.payload())


@socketio.on('window_moved')
def handle_window_moved(data):
    data = data or {}
    wid = data.get('window_id')
    pos = data.get('position')
    if not wid or not pos:
        return
    state.update_position(wid, pos)
    socketio.emit('entanglement_update', state.payload())


@socketio.on('analyze_code')
def handle_analyze_code(data):
    data = data or {}
    code = data.get('code', '')
    file_path = data.get('file_path', 'unknown')
    result = analyze_code(code, file_path)
    emit('code_analysis', result)


@socketio.on('merge_pulse')
def handle_merge_pulse(data):
    data = data or {}
    socketio.emit('merge_pulse', {
        'source_window_id': data.get('window_id', 'unknown'),
        'strength': float(data.get('strength', 1.0)),
        'ts': time.time(),
    })


@socketio.on('particle_update')
def handle_particle_update(data):
    data = data or {}
    wid = data.get('window_id')
    particles = data.get('particles', [])
    if not wid or wid not in state.windows:
        return

    # cap payload
    state.windows[wid]['particles'] = particles[:220]
    state.windows[wid]['last_seen'] = time.time()

    # FPS-aware per-window throttle (min 16 ms between broadcasts)
    now = time.time()
    last = _last_broadcast.get(wid, 0)
    if now - last < 0.016:
        return
    _last_broadcast[wid] = now

    for ent in state.entanglements:
        if ent['window1'] == wid:
            target = ent['window2']
        elif ent['window2'] == wid:
            target = ent['window1']
        else:
            continue
        emit('entangled_particles', {
            'source_window_id': wid,
            'particles': state.windows[wid]['particles'],
            'strength': ent['strength'],
        }, room=target)


@socketio.on('request_particle_forces')
def handle_request_particle_forces(data):
    data = data or {}
    particles = data.get('particles', [])
    if not isinstance(particles, list):
        particles = []
    forces = _compute_particle_forces(particles[:220])
    emit('particle_forces', {'forces': forces})


@socketio.on('hand_gesture')
def handle_hand_gesture(data):
    data = data or {}
    landmarks = data.get('landmarks', [])
    gesture = detect_gesture(landmarks)
    if gesture:
        socketio.emit('gesture_detected', {
            'gesture': gesture['type'],
            'position': gesture['position'],
            'confidence': gesture['confidence'],
        })
        if gesture['type'] == 'pinch' and gesture['confidence'] > 0.8:
            socketio.emit('merge_triggered', {'position': gesture['position']})


# ── REST endpoints ────────────────────────────────────────────

@app.route('/api/health')
def health():
    return jsonify({
        'status': 'healthy',
        'windows': len(state.windows),
        'entanglements': len(state.entanglements),
        'mode': 'threading',
        'features': [
            'multi_window_sync', 'particle_forces', 'merge_pulse',
            'code_analysis', 'hand_gesture', 'github_repos',
        ],
        'ml_backend': 'sentence-transformers' if HAS_TRANSFORMERS else 'hash-fallback',
    })


@app.route('/api/github/<username>')
def github_portfolio(username):
    """Fetch public repos for <username> and return a force-graph JSON."""
    import urllib.request, json as jlib  # noqa: E401
    url = f'https://api.github.com/users/{username}/repos?per_page=100&sort=pushed'
    headers = {'Accept': 'application/vnd.github.v3+json', 'User-Agent': 'QuantumGit/1.0'}
    token = os.environ.get('GITHUB_TOKEN')
    if token:
        headers['Authorization'] = f'token {token}'

    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            repos = jlib.loads(resp.read().decode())
    except Exception as e:
        return jsonify({'error': str(e)}), 502

    # Build nodes
    lang_colors = {
        'Python': '#3572A5', 'JavaScript': '#f1e05a', 'TypeScript': '#3178c6',
        'Rust': '#dea584', 'Go': '#00ADD8', 'Java': '#b07219', 'C++': '#f34b7d',
        'Swift': '#F05138', 'Ruby': '#701516', 'C#': '#178600',
    }
    nodes = []
    for i, r in enumerate(repos[:60]):
        lang = r.get('language') or 'Unknown'
        color = lang_colors.get(lang, '#8aa4ff')
        stars = r.get('stargazers_count', 0)
        size = max(4, min(30, r.get('size', 1) / 100 + stars * 2))
        angle = (i / max(1, len(repos[:60]))) * math.pi * 2
        radius = 3 + (i % 5) * 1.5
        nodes.append({
            'id': r['name'], 'label': r['name'], 'fullName': r.get('full_name', r['name']),
            'language': lang, 'stars': stars, 'color': color,
            'size': size,
            'x': math.cos(angle) * radius, 'y': math.sin(angle) * radius,
            'z': (random.random() - 0.5) * 3,
        })

    # Build links (same-language repos are connected)
    links = []
    node_ids = {n['id'] for n in nodes}
    for i, n1 in enumerate(nodes):
        for n2 in nodes[i + 1:]:
            if n1['language'] == n2['language'] and n1['language'] != 'Unknown':
                links.append({
                    'source': n1['id'], 'target': n2['id'],
                    'weight': 0.3, 'color': n1['color'],
                })

    return jsonify({'nodes': nodes, 'links': links})


# ═══════════════════════════════════════════════════════════════
# Main
# ═══════════════════════════════════════════════════════════════

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5050))
    print(f"""
╔═══════════════════════════════════════════════════════════╗
║          🌌 QUANTUM GIT SERVER — port {port}            ║
╠═══════════════════════════════════════════════════════════╣
║  Multi-window particle sync · Code analysis              ║
║  Hand gesture detection · GitHub portfolio graph         ║
║  ML: {'sentence-transformers' if HAS_TRANSFORMERS else 'hash-fallback (no sentence-transformers)' :.<42s}  ║
╚═══════════════════════════════════════════════════════════╝
""")
    socketio.run(app, host='0.0.0.0', port=port, debug=True)
