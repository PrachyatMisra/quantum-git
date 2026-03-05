/**
 * useHandTracking: Browser-based hand tracking using MediaPipe
 */

import { useState, useEffect, useCallback, useRef } from 'react';

export function useHandTracking(socket) {
  const [isTracking, setIsTracking] = useState(false);
  const [currentGesture, setCurrentGesture] = useState(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const handsRef = useRef(null);
  const animationRef = useRef(null);
  
  // Initialize MediaPipe Hands
  const initializeHands = useCallback(async () => {
    try {
      // Dynamic import for MediaPipe
      const { Hands } = await import('@mediapipe/hands');
      const { Camera } = await import('@mediapipe/camera_utils');
      
      // Create video element
      const video = document.createElement('video');
      video.style.display = 'none';
      document.body.appendChild(video);
      videoRef.current = video;
      
      // Create canvas for debugging
      const canvas = document.createElement('canvas');
      canvas.style.position = 'fixed';
      canvas.style.bottom = '10px';
      canvas.style.right = '10px';
      canvas.style.width = '200px';
      canvas.style.height = '150px';
      canvas.style.zIndex = '1000';
      canvas.style.border = '2px solid #00ff00';
      canvas.style.borderRadius = '8px';
      document.body.appendChild(canvas);
      canvasRef.current = canvas;
      
      const hands = new Hands({
        locateFile: (file) => {
          return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
        }
      });
      
      hands.setOptions({
        maxNumHands: 2,
        modelComplexity: 1,
        minDetectionConfidence: 0.7,
        minTrackingConfidence: 0.5
      });
      
      hands.onResults(handleResults);
      handsRef.current = hands;
      
      // Start camera
      const camera = new Camera(video, {
        onFrame: async () => {
          await hands.send({ image: video });
        },
        width: 640,
        height: 480
      });
      
      await camera.start();
      setIsTracking(true);
      console.log('✋ Hand tracking started');
      
    } catch (error) {
      console.error('Failed to initialize hand tracking:', error);
    }
  }, []);
  
  // Handle MediaPipe results
  const handleResults = useCallback((results) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    canvas.width = 320;
    canvas.height = 240;
    
    // Draw video frame
    ctx.save();
    ctx.scale(-1, 1);
    ctx.drawImage(results.image, -canvas.width, 0, canvas.width, canvas.height);
    ctx.restore();
    
    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
      for (const landmarks of results.multiHandLandmarks) {
        // Draw landmarks
        drawLandmarks(ctx, landmarks, canvas.width, canvas.height);
        
        // Detect gesture
        const gesture = detectGesture(landmarks);
        
        if (gesture) {
          setCurrentGesture(gesture);
          
          // Send to server
          if (socket) {
            socket.emit('hand_gesture', {
              landmarks: landmarks,
              gesture: gesture
            });
          }
        }
      }
    } else {
      setCurrentGesture(null);
    }
  }, [socket]);
  
  // Draw landmarks on canvas
  const drawLandmarks = (ctx, landmarks, width, height) => {
    ctx.fillStyle = '#00ff00';
    ctx.strokeStyle = '#00ff00';
    ctx.lineWidth = 2;
    
    // Draw points
    for (const point of landmarks) {
      const x = (1 - point.x) * width; // Mirror
      const y = point.y * height;
      
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, 2 * Math.PI);
      ctx.fill();
    }
    
    // Draw connections
    const connections = [
      [0, 1], [1, 2], [2, 3], [3, 4],  // Thumb
      [0, 5], [5, 6], [6, 7], [7, 8],  // Index
      [0, 9], [9, 10], [10, 11], [11, 12],  // Middle
      [0, 13], [13, 14], [14, 15], [15, 16],  // Ring
      [0, 17], [17, 18], [18, 19], [19, 20],  // Pinky
      [5, 9], [9, 13], [13, 17]  // Palm
    ];
    
    for (const [i, j] of connections) {
      const p1 = landmarks[i];
      const p2 = landmarks[j];
      
      ctx.beginPath();
      ctx.moveTo((1 - p1.x) * width, p1.y * height);
      ctx.lineTo((1 - p2.x) * width, p2.y * height);
      ctx.stroke();
    }
  };
  
  // Gesture detection
  const detectGesture = (landmarks) => {
    const thumbTip = landmarks[4];
    const indexTip = landmarks[8];
    const middleTip = landmarks[12];
    
    // Calculate pinch distance
    const pinchDist = Math.sqrt(
      Math.pow(thumbTip.x - indexTip.x, 2) +
      Math.pow(thumbTip.y - indexTip.y, 2) +
      Math.pow(thumbTip.z - indexTip.z, 2)
    );
    
    // Pinch gesture
    if (pinchDist < 0.05) {
      return {
        type: 'pinch',
        position: {
          x: (thumbTip.x + indexTip.x) / 2,
          y: (thumbTip.y + indexTip.y) / 2,
          z: (thumbTip.z + indexTip.z) / 2
        },
        confidence: 1 - (pinchDist / 0.05)
      };
    }
    
    // Point gesture (index extended, others curled)
    const indexExtended = indexTip.y < landmarks[6].y;
    const middleCurled = middleTip.y > landmarks[10].y;
    
    if (indexExtended && middleCurled) {
      return {
        type: 'point',
        position: { x: indexTip.x, y: indexTip.y, z: indexTip.z },
        confidence: 0.8
      };
    }
    
    return null;
  };
  
  const startTracking = useCallback(() => {
    if (!isTracking) {
      initializeHands();
    }
  }, [isTracking, initializeHands]);
  
  const stopTracking = useCallback(() => {
    setIsTracking(false);
    
    if (videoRef.current) {
      const tracks = videoRef.current.srcObject?.getTracks();
      tracks?.forEach(track => track.stop());
      videoRef.current.remove();
    }
    
    if (canvasRef.current) {
      canvasRef.current.remove();
    }
  }, []);
  
  // Cleanup
  useEffect(() => {
    return () => {
      stopTracking();
    };
  }, [stopTracking]);
  
  return {
    isTracking,
    currentGesture,
    startTracking,
    stopTracking
  };
}