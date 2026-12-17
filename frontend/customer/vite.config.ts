import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const resolvePkg = (pkg: string) => path.resolve(__dirname, 'node_modules', pkg);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    dedupe: ['react', 'react-dom', 'framer-motion', 'lucide-react', 'axios', 'socket.io-client', 'leaflet'],
    alias: {
      react: resolvePkg('react'),
      'react-dom': resolvePkg('react-dom'),
      'framer-motion': resolvePkg('framer-motion'),
      'lucide-react': resolvePkg('lucide-react'),
      axios: resolvePkg('axios'),
      'socket.io-client': resolvePkg('socket.io-client'),
      leaflet: resolvePkg('leaflet'),
    },
  },
  server: {
    port: 5173,
    fs: {
      allow: [path.resolve(__dirname, '..')],
    },
    proxy: {
      '/api': 'http://localhost:5000',
      '/uploads': 'http://localhost:5000',
      '/socket.io': { target: 'http://localhost:5000', ws: true },
    },
  },
});
