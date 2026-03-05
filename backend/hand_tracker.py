#!/usr/bin/env python3
# pyright: reportMissingImports=false, reportAttributeAccessIssue=false, reportCallIssue=false, reportArgumentType=false, reportPossiblyUnboundVariable=false, reportOptionalMemberAccess=false
"""
Hand Tracker: MediaPipe-based hand and face tracking for AR interaction
"""

import numpy as np
from typing import Dict, List, Optional, Tuple
from dataclasses import dataclass
from enum import Enum
import time

try:
    import cv2
    import mediapipe as mp
    HAS_MEDIAPIPE = True
except ImportError:
    HAS_MEDIAPIPE = False
    print("⚠️  MediaPipe/OpenCV not found, hand tracking disabled")


class GestureType(Enum):
    NONE = "none"
    PINCH = "pinch"
    GRAB = "grab"
    POINT = "point"
    OPEN = "open"
    SWIPE_LEFT = "swipe_left"
    SWIPE_RIGHT = "swipe_right"
    SWIPE_UP = "swipe_up"
    SWIPE_DOWN = "swipe_down"


@dataclass
class HandState:
    landmarks: List[Dict]
    gesture: GestureType
    position: Tuple[float, float, float]
    confidence: float
    timestamp: float


class HandTracker:
    """
    Real-time hand tracking and gesture recognition using MediaPipe
    """
    
    def __init__(self):
        self.mp_hands = None
        self.mp_face_mesh = None
        self.hands = None
        self.face_mesh = None
        
        # Gesture history for swipe detection
        self.position_history: List[Tuple[float, float, float]] = []
        self.history_max_length = 10
        
        # Pinch detection threshold
        self.pinch_threshold = 0.05
        
        if HAS_MEDIAPIPE:
            self._initialize_mediapipe()
    
    def _initialize_mediapipe(self):
        """Initialize MediaPipe solutions"""
        self.mp_hands = mp.solutions.hands
        self.mp_face_mesh = mp.solutions.face_mesh
        self.mp_drawing = mp.solutions.drawing_utils
        
        self.hands = self.mp_hands.Hands(
            static_image_mode=False,
            max_num_hands=2,
            min_detection_confidence=0.7,
            min_tracking_confidence=0.5
        )
        
        self.face_mesh = self.mp_face_mesh.FaceMesh(
            static_image_mode=False,
            max_num_faces=1,
            min_detection_confidence=0.5,
            min_tracking_confidence=0.5
        )
        
        print("✋ MediaPipe hand tracking initialized")
    
    def detect_gesture(self, landmarks: List[Dict]) -> Optional[Dict]:
        """
        Detect gesture from hand landmarks
        
        Args:
            landmarks: List of 21 hand landmark points with x, y, z coordinates
        
        Returns:
            Gesture info dict or None
        """
        if not landmarks or len(landmarks) < 21:
            return None
        
        # Convert to numpy for easier manipulation
        points = np.array([[l['x'], l['y'], l['z']] for l in landmarks])
        
        # Key landmarks
        thumb_tip = points[4]    # Thumb tip
        index_tip = points[8]    # Index finger tip
        middle_tip = points[12]  # Middle finger tip
        ring_tip = points[16]    # Ring finger tip
        pinky_tip = points[20]   # Pinky tip
        
        thumb_ip = points[3]     # Thumb IP joint
        index_pip = points[6]    # Index PIP joint
        
        palm_base = points[0]    # Wrist
        palm_center = points[9]  # Middle finger MCP
        
        # Calculate hand center
        hand_center = points.mean(axis=0)
        
        # Update position history
        self._update_history(tuple(hand_center))
        
        # ═══════════════════════════════════════════════════════════
        # Gesture Detection
        # ═══════════════════════════════════════════════════════════
        
        # 1. Pinch detection (thumb to index)
        pinch_distance = np.linalg.norm(thumb_tip - index_tip)
        if pinch_distance < self.pinch_threshold:
            pinch_position = (thumb_tip + index_tip) / 2
            return {
                'type': 'pinch',
                'position': pinch_position.tolist(),
                'confidence': 1.0 - (pinch_distance / self.pinch_threshold),
                'hand_center': hand_center.tolist()
            }
        
        # 2. Grab detection (all fingers curled)
        fingers_curled = self._count_curled_fingers(points)
        if fingers_curled >= 4:
            return {
                'type': 'grab',
                'position': hand_center.tolist(),
                'confidence': fingers_curled / 5,
                'hand_center': hand_center.tolist()
            }
        
        # 3. Point detection (only index extended)
        index_extended = self._is_finger_extended(points, 'index')
        other_fingers_curled = (
            not self._is_finger_extended(points, 'middle') and
            not self._is_finger_extended(points, 'ring') and
            not self._is_finger_extended(points, 'pinky')
        )
        
        if index_extended and other_fingers_curled:
            return {
                'type': 'point',
                'position': index_tip.tolist(),
                'direction': (index_tip - index_pip).tolist(),
                'confidence': 0.9,
                'hand_center': hand_center.tolist()
            }
        
        # 4. Open hand detection
        if fingers_curled == 0:
            return {
                'type': 'open',
                'position': hand_center.tolist(),
                'confidence': 0.8,
                'hand_center': hand_center.tolist()
            }
        
        # 5. Swipe detection
        swipe = self._detect_swipe()
        if swipe:
            return swipe
        
        return None
    
    def _count_curled_fingers(self, points: np.ndarray) -> int:
        """Count number of curled fingers"""
        curled = 0
        
        # Finger tip and pip indices
        fingers = {
            'index': (8, 6),
            'middle': (12, 10),
            'ring': (16, 14),
            'pinky': (20, 18)
        }
        
        palm_base = points[0]
        
        for finger, (tip_idx, pip_idx) in fingers.items():
            tip = points[tip_idx]
            pip = points[pip_idx]
            
            # Finger is curled if tip is closer to palm than pip
            if np.linalg.norm(tip - palm_base) < np.linalg.norm(pip - palm_base):
                curled += 1
        
        # Thumb (different check - horizontal movement)
        thumb_tip = points[4]
        thumb_ip = points[3]
        if thumb_tip[0] > thumb_ip[0]:  # Assuming right hand
            curled += 1
        
        return curled
    
    def _is_finger_extended(self, points: np.ndarray, finger: str) -> bool:
        """Check if a specific finger is extended"""
        indices = {
            'index': (8, 6, 5),
            'middle': (12, 10, 9),
            'ring': (16, 14, 13),
            'pinky': (20, 18, 17)
        }
        
        if finger not in indices:
            return False
        
        tip_idx, pip_idx, mcp_idx = indices[finger]
        tip = points[tip_idx]
        pip = points[pip_idx]
        mcp = points[mcp_idx]
        
        # Extended if tip is further from MCP than PIP
        tip_dist = np.linalg.norm(tip - mcp)
        pip_dist = np.linalg.norm(pip - mcp)
        
        return bool(tip_dist > pip_dist * 1.2)
    
    def _update_history(self, position: Tuple[float, float, float]):
        """Update position history for swipe detection"""
        self.position_history.append(position)
        if len(self.position_history) > self.history_max_length:
            self.position_history.pop(0)
    
    def _detect_swipe(self) -> Optional[Dict]:
        """Detect swipe gestures from position history"""
        if len(self.position_history) < 5:
            return None
        
        # Calculate movement vector
        start = np.array(self.position_history[0])
        end = np.array(self.position_history[-1])
        movement = end - start
        
        distance = np.linalg.norm(movement)
        
        # Minimum distance for swipe
        if distance < 0.15:
            return None
        
        # Determine direction
        if abs(movement[0]) > abs(movement[1]):
            # Horizontal swipe
            if movement[0] > 0:
                gesture_type = 'swipe_right'
            else:
                gesture_type = 'swipe_left'
        else:
            # Vertical swipe
            if movement[1] > 0:
                gesture_type = 'swipe_down'
            else:
                gesture_type = 'swipe_up'
        
        # Clear history after detecting swipe
        self.position_history.clear()
        
        return {
            'type': gesture_type,
            'position': end.tolist(),
            'velocity': (movement / len(self.position_history) * 60).tolist(),
            'confidence': min(1.0, distance / 0.3)
        }
    
    def process_frame(self, frame: np.ndarray) -> Dict:
        """
        Process a video frame and extract hand/face data
        
        Args:
            frame: BGR image from webcam
        
        Returns:
            Dict with hands and face data
        """
        if not HAS_MEDIAPIPE:
            return {'hands': [], 'face': None}
        
        # Convert to RGB
        rgb_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        
        result = {
            'hands': [],
            'face': None,
            'frame_size': (frame.shape[1], frame.shape[0])
        }
        
        # Process hands
        hand_results = self.hands.process(rgb_frame)
        if hand_results.multi_hand_landmarks:
            for hand_landmarks in hand_results.multi_hand_landmarks:
                landmarks = []
                for lm in hand_landmarks.landmark:
                    landmarks.append({
                        'x': lm.x,
                        'y': lm.y,
                        'z': lm.z
                    })
                
                gesture = self.detect_gesture(landmarks)
                
                result['hands'].append({
                    'landmarks': landmarks,
                    'gesture': gesture
                })
        
        # Process face
        face_results = self.face_mesh.process(rgb_frame)
        if face_results.multi_face_landmarks:
            face_landmarks = face_results.multi_face_landmarks[0]
            
            # Extract key points for head pose estimation
            nose_tip = face_landmarks.landmark[1]
            left_eye = face_landmarks.landmark[33]
            right_eye = face_landmarks.landmark[263]
            
            # Simple head pose estimation
            head_pose = self._estimate_head_pose(nose_tip, left_eye, right_eye)
            
            result['face'] = {
                'nose_position': [nose_tip.x, nose_tip.y, nose_tip.z],
                'head_pose': head_pose
            }
        
        return result
    
    def _estimate_head_pose(self, nose, left_eye, right_eye) -> Dict:
        """Estimate head rotation from face landmarks"""
        # Calculate yaw (left-right rotation)
        eye_center_x = (left_eye.x + right_eye.x) / 2
        yaw = (nose.x - eye_center_x) * 90  # Approximate degrees
        
        # Calculate pitch (up-down rotation)
        eye_center_y = (left_eye.y + right_eye.y) / 2
        pitch = (nose.y - eye_center_y) * 90  # Approximate degrees
        
        # Calculate roll (tilt)
        roll = np.arctan2(right_eye.y - left_eye.y, right_eye.x - left_eye.x)
        roll = np.degrees(roll)
        
        return {
            'yaw': float(yaw),
            'pitch': float(pitch),
            'roll': float(roll)
        }


class WebcamStream:
    """Continuous webcam streaming with hand tracking"""
    
    def __init__(self, camera_id: int = 0):
        self.camera_id = camera_id
        self.tracker = HandTracker()
        self.running = False
        self.cap = None
        
    def start(self, callback):
        """Start streaming with callback for each frame"""
        if not HAS_MEDIAPIPE:
            print("❌ Cannot start webcam stream: MediaPipe not installed")
            return
        
        self.cap = cv2.VideoCapture(self.camera_id)
        self.running = True
        
        print("📷 Webcam stream started")
        
        while self.running:
            ret, frame = self.cap.read()
            if not ret:
                continue
            
            # Process frame
            data = self.tracker.process_frame(frame)
            
            # Call callback with data
            callback(data)
            
            # Small delay to prevent CPU overload
            cv2.waitKey(1)
        
        self.cap.release()
    
    def stop(self):
        """Stop the webcam stream"""
        self.running = False
        if self.cap:
            self.cap.release()