// Loads Sentry before anything else in the server, so it can instrument Express.
// It does nothing unless SENTRY_DSN is set.
import 'dotenv/config'; // read .env first, so a local SENTRY_DSN is seen
import * as Sentry from '@sentry/node';
import type { ExhaustiveDataCollection } from '@sentry/node';
import { scrubDeep, scrubText, EXTRA_DENY } from '../src/lib/sentryScrub';

const isProduction = process.env.NODE_ENV === 'production';

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.SENTRY_ENVIRONMENT || (isProduction ? 'production' : 'development'),
    // Render sets RENDER_GIT_COMMIT, so each error is tied to the deploy that caused it
    release: process.env.SENTRY_RELEASE || process.env.RENDER_GIT_COMMIT || undefined,
    // Every trace locally; 10% in production
    tracesSampleRate: isProduction ? 0.1 : 1.0,
    integrations: [
      // Express errors are captured automatically. Skip the ones that are the user's to fix:
      // uploads that are too large or malformed, and anything below 500.
      Sentry.expressIntegration({
        shouldHandleError(err: any) {
          if (err?.name === 'MulterError' || err?.type === 'entity.too.large') return false;
          const status = Number(err?.status ?? err?.statusCode ?? 500);
          return status >= 500;
        },
      }),
      // Server warnings and errors become Sentry logs (scrubbed below)
      Sentry.consoleLoggingIntegration({ levels: ['warn', 'error'] }),
    ],
    // The portal holds farm owners' personal data: send only what is needed to debug.
    dataCollection: {
      userInfo: false,                       // no IP addresses
      cookies: false,
      httpHeaders: { request: { deny: EXTRA_DENY }, response: false },
      httpBodies: [],                        // request bodies hold names, emails, amounts, passwords
      urlQueryParams: { deny: EXTRA_DENY },
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,            // local variables can hold investor records
      frameContextLines: 5,
    } satisfies ExhaustiveDataCollection,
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

export { Sentry };
