import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    sourcemap: false, // não expõe o código-fonte original em produção
    target: 'es2020',
    // orcamento.html: mesmo app, mas com a prévia certa quando o link vai para o cliente no WhatsApp.
    rollupOptions: { input: ['index.html', 'orcamento.html'] },
  },
});
