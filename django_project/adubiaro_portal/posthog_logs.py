"""
PostHog log export (OpenTelemetry / OTLP over HTTP).

Only the dedicated logger returned by ``get_posthog_logger()`` is exported to
PostHog. The application's existing loggers and the root logger are NOT
attached to the exporter.

To also route the app's existing logs to PostHog, add this one line (for
example in ``get_posthog_logger`` after the handler is created):

    logging.getLogger().addHandler(handler)
"""

import atexit
import logging

from django.conf import settings

_NAME = 'adubiaro_portal.posthog'
_logger = None
_initialized = False


def get_posthog_logger():
    """Return the dedicated PostHog logger, or None when logs are not configured."""
    global _logger, _initialized
    if _initialized:
        return _logger
    _initialized = True

    token = (getattr(settings, 'POSTHOG_PROJECT_TOKEN', '') or '').strip()
    if not token:
        return None

    try:
        from opentelemetry.exporter.otlp.proto.http._log_exporter import OTLPLogExporter
        from opentelemetry.sdk._logs import LoggerProvider, LoggingHandler
        from opentelemetry.sdk._logs.export import BatchLogRecordProcessor
        from opentelemetry.sdk.resources import Resource

        host = (getattr(settings, 'POSTHOG_HOST', '') or '').rstrip('/')
        # Not registered globally, so any existing OpenTelemetry setup is untouched.
        provider = LoggerProvider(resource=Resource.create({'service.name': 'adubiaro-portal'}))
        provider.add_log_record_processor(
            BatchLogRecordProcessor(
                OTLPLogExporter(
                    endpoint=f'{host}/i/v1/logs',
                    headers={'Authorization': f'Bearer {token}'},
                )
            )
        )
        # Records are sent in the background; flush only at shutdown.
        atexit.register(provider.shutdown)

        logger = logging.getLogger(_NAME)
        logger.setLevel(logging.INFO)
        logger.propagate = False
        logger.addHandler(LoggingHandler(level=logging.INFO, logger_provider=provider))
        _logger = logger
    except Exception:
        # Log export must never break the app.
        logging.getLogger(__name__).warning('PostHog log export could not be initialised', exc_info=True)
        _logger = None
    return _logger


def log_info(message, **attributes):
    """Emit an INFO line to PostHog Logs. No-op when not configured; never raises."""
    try:
        logger = get_posthog_logger()
        if logger:
            logger.info(message, extra=attributes)
    except Exception:
        pass
