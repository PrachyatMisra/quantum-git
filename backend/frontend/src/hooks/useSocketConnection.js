/**
 * useSocketConnection: Socket.IO connection management
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';
import { useQuantumStore } from '../store/quantumStore';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export function useSocketConnection(windowId) {
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const reconnectAttempts = useRef(0);
  
  const { setConnected, updateParticles, updateEntanglements, addParticle } = useQuantumStore();
  
  useEffect(() => {
    const socketInstance = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000
    });
    
    socketInstance.on('connect', () => {
      console.log('🔌 Socket connected');
      setIsConnected(true);
      setConnected(true);
      reconnectAttempts.current = 0;
      
      // Register this window
      socketInstance.emit('register_window', {
        window_id: windowId,
        position: {
          x: window.screenX,
          y: window.screenY,
          width: window.innerWidth,
          height: window.innerHeight
        }
      });
    });
    
    socketInstance.on('disconnect', () => {
      console.log('🔌 Socket disconnected');
      setIsConnected(false);
      setConnected(false);
    });
    
    socketInstance.on('connect_error', (error) => {
      console.error('Socket connection error:', error);
      reconnectAttempts.current++;
    });
    
    // State updates
    socketInstance.on('state_update', (data) => {
      console.log('📊 State update received');
      if (data.entanglements) {
        updateEntanglements(data.entanglements);
      }
    });
    
    socketInstance.on('entanglement_update', (data) => {
      updateEntanglements(data.entanglements);
    });
    
    socketInstance.on('entangled_particles', (data) => {
      // Handle particles from entangled windows
      console.log(`🔗 Received particles from ${data.source_window}`);
    });
    
    socketInstance.on('gesture_detected', (data) => {
      console.log(`✋ Gesture: ${data.gesture}`, data);
    });
    
    socketInstance.on('merge_triggered', (data) => {
      console.log('🔀 Merge triggered!', data);
      // Visual effect for merge
    });
    
    setSocket(socketInstance);
    
    return () => {
      socketInstance.disconnect();
    };
  }, [windowId]);
  
  const emit = useCallback((event, data) => {
    if (socket && isConnected) {
      socket.emit(event, data);
    }
  }, [socket, isConnected]);
  
  return { socket, isConnected, emit };
}