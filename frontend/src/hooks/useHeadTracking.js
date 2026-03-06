import { useEffect, useRef, useState } from 'react'

export function useHeadTracking(enabled) {
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [status, setStatus] = useState('idle')
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const rafRef = useRef(0)
  const lastUiTsRef = useRef(0)
  const offsetRef = useRef({ x: 0, y: 0 })

  useEffect(() => {
    if (!enabled) {
      setStatus('off')
      setOffset({ x: 0, y: 0 })
      return
    }

    let cancelled = false
    let detector = null

    const cleanup = () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = 0
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
        streamRef.current = null
      }
      if (videoRef.current) {
        videoRef.current.remove()
        videoRef.current = null
      }
    }

    const startPointerFallback = () => {
      setStatus('pointer-fallback')
      const onMove = (event) => {
        const nx = (event.clientX / window.innerWidth - 0.5) * 2
        const ny = (event.clientY / window.innerHeight - 0.5) * 2
        const next = { x: Math.max(-1, Math.min(1, nx)), y: Math.max(-1, Math.min(1, -ny)) }
        const now = Date.now()
        const dx = Math.abs(next.x - offsetRef.current.x)
        const dy = Math.abs(next.y - offsetRef.current.y)
        if (dx > 0.03 || dy > 0.03 || now - lastUiTsRef.current > 70) {
          offsetRef.current = next
          lastUiTsRef.current = now
          setOffset(next)
        }
      }
      window.addEventListener('mousemove', onMove)
      return () => window.removeEventListener('mousemove', onMove)
    }

    let stopPointerFallback = null

    async function start() {
      try {
        if (!navigator?.mediaDevices?.getUserMedia) {
          stopPointerFallback = startPointerFallback()
          return
        }

        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
        if (cancelled) return

        streamRef.current = stream
        const video = document.createElement('video')
        video.playsInline = true
        video.muted = true
        video.srcObject = stream
        await video.play()
        videoRef.current = video

        if ('FaceDetector' in window) {
          detector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 1 })
          setStatus('webcam-face')

          const tick = async () => {
            if (cancelled || !videoRef.current || !detector) return
            try {
              const faces = await detector.detect(videoRef.current)
              if (faces.length > 0) {
                const face = faces[0].boundingBox
                const cx = face.x + face.width / 2
                const cy = face.y + face.height / 2
                const nx = (cx / videoRef.current.videoWidth - 0.5) * 2
                const ny = (cy / videoRef.current.videoHeight - 0.5) * 2
                const smooth = {
                  x: offsetRef.current.x * 0.8 + nx * 0.2,
                  y: offsetRef.current.y * 0.8 + (-ny) * 0.2,
                }
                const now = Date.now()
                const dx = Math.abs(smooth.x - offsetRef.current.x)
                const dy = Math.abs(smooth.y - offsetRef.current.y)
                if (dx > 0.015 || dy > 0.015 || now - lastUiTsRef.current > 65) {
                  offsetRef.current = smooth
                  lastUiTsRef.current = now
                  setOffset(smooth)
                }
              }
            } catch (_) {
              // Keep previous offset if a frame fails.
            }
            rafRef.current = requestAnimationFrame(tick)
          }

          rafRef.current = requestAnimationFrame(tick)
        } else {
          stopPointerFallback = startPointerFallback()
        }
      } catch (_) {
        stopPointerFallback = startPointerFallback()
      }
    }

    start()

    return () => {
      cancelled = true
      cleanup()
      if (stopPointerFallback) stopPointerFallback()
    }
  }, [enabled])

  return { offset, status }
}
