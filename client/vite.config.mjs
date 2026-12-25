import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import mkcert from 'vite-plugin-mkcert';

export default defineConfig(({ mode }) => {
  return {
    build: {
      outDir: 'build',
      sourcemap: true,
    },
    define: {
      'process.env': {},
    },
    resolve: {
      tsconfigPaths: true,
    },
    // Tests don't need a certificate, and CI can't install one
    plugins: [mode !== 'test' && mkcert(), react(), tailwindcss()],
    server: {
      // Lets the nginx container reach it too
      host: true,
      https: true,
      open: true,
      port: 3000,
    },
  };
});
