import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      // Untitled UI components import from @/components, @/utils and @/hooks
      // (all under src/); everything else under @/ is the project root.
      alias: [
        { find: /^@\/(components|utils|hooks|styles)\//, replacement: path.resolve(__dirname, 'src') + '/$1/' },
        { find: /^@\//, replacement: path.resolve(__dirname, '.') + '/' },
      ],
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
