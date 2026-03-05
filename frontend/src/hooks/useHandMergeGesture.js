import { useCallback, useEffect, useRef, useState } from 'react'

export function useHandMergeGesture(enabled, onPinch) {
  const [isActive, setIsActive] = useState(false)
  const [status, setStatus] = useState('idle')
  const [strength, setStrength] = useState(0)
  const videoRef = useRef(null)
  const cameraRef = useRef(null)
  const handsRef = useRef(null)
  const lastPinchTsRef = useRef(0)

  const cleanup = useCallback(() => {
    if (cameraRef.current?.stop) {
      cameraRef.current.stop()
    }
    cameraRef.current = null

    if (videoRef.current) {
      const tracks = videoRef.current.srcObject?.getTracks?.() || []
      tracks.forEach((track) => track.stop())
      videoRef.current.remove()
    }
    videoRef.current = null

    if (handsRef.current?.close) {
      handsRef.current.close()
    }
    handsRef.current = null

    setIsActive(false)
    setStrength(0)
  }, [])

  const handleLandmarks = useCallback((landmarks) => {
    if (!landmarks || landmarks.length < 9) {
      setStrength(0)
      return
    }

    const thumbTip = landmarks[4]
    const indexTip = landmarks[8]
    const dx = thumbTip.x - indexTip.x
    const dy = thumbTip.y - indexTip.y
    const dz = thumbTip.z - indexTip.z
    const pinchDistance = Math.sqrt(dx * dx + dy * dy + dz * dz)

    const threshold = 0.07
    const pinchStrength = Math.max(0, Math.min(1, (threshold - pinchDistance) / threshold))
    setStrength(pinchStrength)

    const now = Date.now()
    if (pinchStrength > 0.85 && onPinch && now - lastPinchTsRef.current > 420) {
      lastPinchTsRef.current = now
      onPinch(pinchStrength)
    }
  }, [onPinch])

  useEffect(() => {
    if (!enabled) {
      setStatus('idle')
      cleanup()
      return
    }

    let cancelled = false

    async function start() {
      try {
        setStatus('starting')

        const [{ Hands }, { Camera }] = await Promise.all([
          import('@mediapipe/hands'),
          import('@mediapipe/camera_utils'),
        ])

        if (cancelled) return

        const video = document.createElement('video')
        video.style.position = 'fixed'
        video.style.right = '16px'
        video.style.bottom = '16px'
        video.style.width = '180px'
        video.style.height = '120px'
        video.style.opacity = '0.4'
        video.style.border = '1px solid rgba(255,255,255,0.2)'
        video.style.borderRadius = '10px'
        video.style.zIndex = '20'
        video.muted = true
        video.playsInline = true
        document.body.appendChild(video)
        videoRef.current = video

        const hands = new Hands({
          locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
        })

        hands.setOptions({
          maxNumHands: 1,
          modelComplexity: 1,
          minDetectionConfidence: 0.7,
          minTrackingConfidence: 0.6,
        })

        hands.onResults((results) => {
          const hand = results?.multiHandLandmarks?.[0]
          handleLandmarks(hand)
        })

        handsRef.current = hands

        const camera = new Camera(video, {
          onFrame: async () => {
            if (!handsRef.current) return
            await handsRef.current.send({ image: video })
          },
          width: 640,
          height: 480,
        })

        cameraRef.current = camera
        await camera.start()

        if (cancelled) {
          cleanup()
          return
        }

        setIsActive(true)
        setStatus('active')
      } catch (err) {
        setStatus('error')
        cleanup()
      }
    }

    start()

    return () => {
      cancelled = true
      cleanup()
    }
  }, [enabled, cleanup, handleLandmarks])

  return { isActive, status, strength }
}
