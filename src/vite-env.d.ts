/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Sentry DSN for the farms-portal-frontend project; Sentry is off without it */
  readonly VITE_SENTRY_DSN?: string;
  readonly VITE_SENTRY_ENVIRONMENT?: string;
  /** Set at build time from Render's RENDER_GIT_COMMIT */
  readonly VITE_SENTRY_RELEASE?: string;
}
