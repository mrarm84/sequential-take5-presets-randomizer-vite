import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build` makes dist/index.html: one self-contained file you can open by double-clicking.
// Web MIDI with SysEx needs a secure context: localhost or a local file both work in Chrome/Edge.
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  server: { port: 5173 },
});
