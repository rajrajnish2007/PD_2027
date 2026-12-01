import smtplib
from unittest.mock import patch

from django.contrib.messages import get_messages
from django.test import TestCase, override_settings
from django.urls import reverse

from .models import InstitutionalTeam
from .views import _send_registration_confirmation


@override_settings(
    STORAGES={
        "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
        "staticfiles": {
            "BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"
        },
    }
)
class RegistrationEmailTests(TestCase):
    def institutional_registration_data(self):
        return {
            "institution_name": "Test University",
            "team_slots": "1",
            "adjudicator_slots": "0",
            "team_rep_names": "Test Representative",
            "contact_number": "9876543210",
            "email": "registrant@example.com",
            "alt_contact_name": "",
            "alt_contact_email": "",
            "alt_contact_number": "",
        }

    @patch("pd.views._send_registration_confirmation", return_value=False)
    def test_registration_is_not_saved_when_confirmation_send_fails(self, send_email):
        response = self.client.post(
            reverse("registration:register_institutional"),
            self.institutional_registration_data(),
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(InstitutionalTeam.objects.count(), 0)
        self.assertTrue(
            any(
                "was not saved" in str(message)
                for message in get_messages(response.wsgi_request)
            )
        )
        send_email.assert_called_once()

    @patch("pd.views._send_registration_confirmation", return_value=True)
    def test_registration_is_saved_after_confirmation_send_succeeds(self, send_email):
        response = self.client.post(
            reverse("registration:register_institutional"),
            self.institutional_registration_data(),
        )

        self.assertRedirects(
            response,
            reverse("registration:register_institutional"),
            fetch_redirect_response=False,
        )
        self.assertEqual(InstitutionalTeam.objects.count(), 1)
        send_email.assert_called_once()

    @override_settings(
        DEFAULT_FROM_EMAIL="registrations@example.com",
        MAILERS={
            "default": {
                "BACKEND": "django.core.mail.backends.smtp.EmailBackend",
                "OPTIONS": {
                    "host": "smtp.example.com",
                    "username": "registrations@example.com",
                    "password": "test-password",
                    "use_ssl": True,
                },
            }
        },
    )
    @patch("pd.views.mailers")
    def test_smtp_authentication_failure_is_reported(self, mocked_mailers):
        mocked_mailers.default.send_messages.side_effect = (
            smtplib.SMTPAuthenticationError(535, b"Authentication failed")
        )

        self.assertFalse(
            _send_registration_confirmation(
                "registrant@example.com",
                "Registration confirmation",
                "Test message",
            )
        )
        mocked_mailers.default.send_messages.assert_called_once()
