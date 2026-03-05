/**
 * useWindowSync: Track window position for multi-window entanglement
 */

import { useState, useEffect, useCallback, useRef } from 'react';

export function useWindowSync(windowId, socket) {
  const [windowPosition, setWindowPosition] = useState({
    x: window.screenX,
    y: window.screenY,
    width: window.innerWidth,
    height: window.innerHeight
  });
  
  const [nearbyWindows, setNearbyWindows] = useState([]);
  const lastReportedPosition = useRef(null);
  
  // Update position
  const updatePosition = useCallback(() => {
    const newPosition = {
      x: window.screenX,
      y: window.screenY,
      width: window.innerWidth,
      height: window.innerHeight
    };
    
    setWindowPosition(newPosition);
    
    // Only emit if position changed significantly
    const last = lastReportedPosition.current;
    if (!last || 
        Math.abs(last.x - newPosition.x) > 10 ||
        Math.abs(last.y - newPosition.y) > 10) {
      
      if (socket) {
        socket.emit('window_moved', {
          window_id: windowId,
          position: newPosition
        });
      }
      
      lastReportedPosition.current = newPosition;
    }
  }, [windowId, socket]);
  
  // Track window movement
  useEffect(() => {
    // Poll for position changes (no native event for window.screenX/Y changes)
    const interval = setInterval(updatePosition, 100);
    
    // Track resize
    const handleResize = () => {
      updatePosition();
    };
    
    window.addEventListener('resize', handleResize);
    
    return () => {
      clearInterval(interval);
      window.removeEventListener('resize', handleResize);
    };
  }, [updatePosition]);
  
  // Listen for nearby windows
  useEffect(() => {
    if (socket) {
      socket.on('entanglement_update', (data) => {
        const nearby = data.entanglements
          .filter(e => e.window1 === windowId || e.window2 === windowId)
          .map(e => ({
            id: e.window1 === windowId ? e.window2 : e.window1,
            strength: e.strength,
            distance: e.distance
          }));
        
        setNearbyWindows(nearby);
      });
    }
  }, [socket, windowId]);
  
  return { windowPosition, nearbyWindows };
}