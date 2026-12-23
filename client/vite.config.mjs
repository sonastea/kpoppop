import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import mkcert from 'vite-plugin-mkcert';

export default defineConfig(() => {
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
    plugins: [mkcert(), react(), tailwindcss()],
    server: {
      https: true,
      open: true,
      port: 3000,
    },
  };
});
