import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig(() => ({
  // Load VITE_* variables from the repository root .env during local dev
  envDir: path.resolve(__dirname, '..'),
  build: {
    target: ['es2020', 'edge88', 'firefox78', 'chrome87', 'safari14'],
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          motion: ['framer-motion'],
          socket: ['socket.io-client'],
          icons: ['lucide-react'],
        },
      },
    },
  },
  server: {
    host: "::",
    port: 8080,
    // Same-origin dev proxy so HttpOnly SameSite=Lax auth cookies behave identically to Vercel prod
    proxy: {
      '/api': {
        target: 'http://localhost:5001',
        changeOrigin: true,
      },
    },
  },
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
