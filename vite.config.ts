import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    sourcemap: false, // não expõe o código-fonte original em produção
    target: 'es2020',
  },
});
