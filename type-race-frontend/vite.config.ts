import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
  },
  plugins: [
    {
      name: 'protobuf-generated-commonjs-to-esm',
      enforce: 'pre',
      transform(code, id) {
        if (!id.endsWith('/src/generated/game_pb.js')) return null

        return code
          .replace("var jspb = require('google-protobuf');", "import jspb from 'google-protobuf';")
          .replace(
            'goog.object.extend(exports, proto.typerace);',
            'export const { GameUpdate, JoinGameRequest, JoinGameResponse, MessageRequest, MessageResponse, SendProgressRequest, SendProgressResponse, WatchGameRequest } = proto.typerace;',
          )
      },
    },
    react(),
    tailwindcss(),
  ],
})
