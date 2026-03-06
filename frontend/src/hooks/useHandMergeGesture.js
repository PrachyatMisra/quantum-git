import { useCallback, useEffect, useRef, useState } from 'react'

export function useHandMergeGesture(enabled, onPinch) {
  const [isActive, setIsActive] = useState(false)
  const [status, setStatus] = useState('idle')
  const [strength, setStrength] = useState(0)
  const videoRef = useRef(null)
  const cameraRef = useRef(null)
  const handsRef = useRef(null)
  const lastPinchTsRef = useRef(0)
  const lastStrengthUiTsRef = useRef(0)
  const strengthRef = useRef(0)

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
      const now = Date.now()
      if (strengthRef.current !== 0 && now - lastStrengthUiTsRef.current > 60) {
        strengthRef.current = 0
        lastStrengthUiTsRef.current = now
        setStrength(0)
      }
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
    const now = Date.now()
    if (Math.abs(pinchStrength - strengthRef.current) > 0.04 || now - lastStrengthUiTsRef.current > 75) {
      strengthRef.current = pinchStrength
      lastStrengthUiTsRef.current = now
      setStrength(pinchStrength)
    }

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
        video.style.width = '1px'
        video.style.height = '1px'
        video.style.opacity = '0'
        video.style.pointerEvents = 'none'
        video.style.left = '-10000px'
        video.style.bottom = '-10000px'
        video.muted = true
        video.playsInline = true
        document.body.appendChild(video)
        videoRef.current = video

        const hands = new Hands({
          locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
        })

        hands.setOptions({
          maxNumHands: 1,
          modelComplexity: 0,
          minDetectionConfidence: 0.6,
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
          width: 320,
          height: 240,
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
