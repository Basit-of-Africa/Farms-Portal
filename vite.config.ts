import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import { sentryVitePlugin } from '@sentry/bundler-plugins/vite';

// Tag browser errors with the deploy they came from (Render sets RENDER_GIT_COMMIT at build time)
process.env.VITE_SENTRY_RELEASE ||= process.env.SENTRY_RELEASE || process.env.RENDER_GIT_COMMIT || '';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Uploads the browser source maps to Sentry so production errors show the real code,
      // then removes them from the build. Only runs when SENTRY_AUTH_TOKEN is set (on Render);
      // without it the build is unchanged.
      sentryVitePlugin({
        org: process.env.SENTRY_ORG || 'upnawt-studio',
        project: process.env.SENTRY_PROJECT || 'farms-portal-frontend',
        authToken: process.env.SENTRY_AUTH_TOKEN,
        release: { name: process.env.VITE_SENTRY_RELEASE || undefined },
        telemetry: false,
        disable: !process.env.SENTRY_AUTH_TOKEN,
      }),
    ],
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
