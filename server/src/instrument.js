import 'dotenv/config';
import * as Sentry from '@sentry/node';

const dsn = process.env.SENTRY_DSN?.trim();

if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development',
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0.2),
    sendDefaultPii: false,
    beforeSend(event) {
      // Never leak authorization headers or webhook signatures to Sentry.
      if (event.request?.headers) {
        delete event.request.headers.authorization;
        delete event.request.headers['svix-signature'];
        delete event.request.headers.cookie;
      }
      return event;
    },
  });
}

export { Sentry };
