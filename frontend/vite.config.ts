import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true, // Exposes your dev server on LAN so a phone/tablet can connect for the 2-device demo
    port: 5173,
  },
});