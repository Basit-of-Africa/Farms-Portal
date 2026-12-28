from django.conf import settings
from django.shortcuts import render, redirect
from django.contrib.auth import login as auth_login, logout as auth_logout
from django.contrib.auth.views import LoginView
from django.urls import reverse_lazy
from django.views import View
from adubiaro_portal.posthog_logs import log_info
from .forms import PortalLoginForm

class PortalLoginView(LoginView):
    authentication_form = PortalLoginForm
    template_name = 'accounts/login.html'

    def get_success_url(self):
        return reverse_lazy('farms:dashboard_redirect')

    def form_valid(self, form):
        response = super().form_valid(form)
        log_info('Portal login succeeded', posthogDistinctId=str(form.get_user().pk), role=form.get_user().role)
        client = settings.POSTHOG_MW_CLIENT
        if client:
            # user_logged_in signal has identified the request context by now
            client.capture('user_logged_in', properties={'role': form.get_user().role})
        return response

class PortalLogoutView(View):
    def _capture_logout(self, request):
        client = settings.POSTHOG_MW_CLIENT
        if client and request.user.is_authenticated:
            client.capture('user_logged_out')

    def get(self, request):
        self._capture_logout(request)
        auth_logout(request)
        return redirect('accounts:login')

    def post(self, request):
        self._capture_logout(request)
        auth_logout(request)
        return redirect('accounts:login')
