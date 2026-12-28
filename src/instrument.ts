// Loads Sentry in the browser before the app renders. It does nothing unless
// VITE_SENTRY_DSN was set when the portal was built.
import * as Sentry from '@sentry/react';
import { scrubDeep, scrubText, EXTRA_DENY } from './lib/sentryScrub';

const dsn = import.meta.env.VITE_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    environment: import.meta.env.VITE_SENTRY_ENVIRONMENT || (import.meta.env.PROD ? 'production' : 'development'),
    release: import.meta.env.VITE_SENTRY_RELEASE || undefined,
    integrations: [
      Sentry.browserTracingIntegration(),
      // Replays only around an error, with every word, number, input and image hidden,
      // so no farm owner's details are recorded
      Sentry.replayIntegration({ maskAllText: true, maskAllInputs: true, blockAllMedia: true }),
      Sentry.consoleLoggingIntegration({ levels: ['warn', 'error'] }),
    ],
    // Every trace locally; 10% in production
    tracesSampleRate: import.meta.env.PROD ? 0.1 : 1.0,
    // Link browser traces to the portal's own API only
    tracePropagationTargets: [/^\/api\//],
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 1.0,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: { deny: EXTRA_DENY },
    },
    beforeSend(event) {
      return scrubDeep(event);
    },
    beforeBreadcrumb(crumb) {
      return scrubDeep(crumb);
    },
    beforeSendLog(log) {
      log.message = scrubText(String(log.message ?? ''));
      if (log.attributes) log.attributes = scrubDeep(log.attributes);
      return log;
    },
  });
}
