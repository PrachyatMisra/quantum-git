import { useEffect, useRef, useState } from 'react'

export function useHeadTracking(enabled) {
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [status, setStatus] = useState('idle')
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const rafRef = useRef(0)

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
        setOffset({ x: Math.max(-1, Math.min(1, nx)), y: Math.max(-1, Math.min(1, -ny)) })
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
                setOffset((prev) => ({
                  x: prev.x * 0.8 + nx * 0.2,
                  y: prev.y * 0.8 + (-ny) * 0.2,
                }))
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
