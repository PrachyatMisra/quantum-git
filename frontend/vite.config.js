import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"

export default defineConfig({
	plugins: [react()],
	server: { port: 3000 },
	build: {
		sourcemap: false,
		rollupOptions: {
			output: {
				manualChunks(id) {
					if (!id.includes('node_modules')) return undefined

					const path = id.replaceAll('\\\\', '/')

					if (path.includes('@mediapipe/')) return 'vendor-mediapipe'
					if (path.includes('socket.io-client')) return 'vendor-socket'
					if (path.includes('/react/') || path.includes('/react-dom/') || path.includes('/scheduler/')) return 'vendor-react'

					// Core 3D/runtime stacks are split to improve initial page responsiveness.
					if (path.includes('/three-stdlib/')) return 'vendor-three-stdlib'
					if (path.includes('/three/')) return 'vendor-three-core'
					if (path.includes('@react-three/fiber')) return 'vendor-r3f'
					if (path.includes('@react-three/drei')) return 'vendor-drei'
					if (path.includes('@react-three/postprocessing') || path.includes('/postprocessing/')) return 'vendor-postfx'

					return 'vendor-misc'
				},
			},
		},
	},
})
