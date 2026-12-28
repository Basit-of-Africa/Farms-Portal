from django.apps import AppConfig

class AccountsConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'accounts'

    def ready(self):
        from django.contrib.auth.signals import user_logged_in

        user_logged_in.connect(
            identify_posthog_user,
            dispatch_uid='accounts_identify_posthog_user',
        )


def identify_posthog_user(sender, request, user, **kwargs):
    """Attribute the login request to the user in PostHog.

    PosthogContextMiddleware reads the user before the view runs, so a login
    request would otherwise be personless. This signal runs inside that request.
    """
    from django.conf import settings

    client = getattr(settings, 'POSTHOG_MW_CLIENT', None)
    if not client:
        return
    try:
        from posthog import identify_context

        distinct_id = str(user.pk)
        identify_context(distinct_id)
        client.set(
            distinct_id=distinct_id,
            properties={
                'email': user.email,
                'name': user.get_full_name(),
                'username': user.get_username(),
                'role': user.role,
                'is_staff': user.is_staff,
            },
        )
    except Exception:
        # Analytics must never break login.
        pass
