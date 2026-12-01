import logging
import smtplib

from django.core.exceptions import ImproperlyConfigured
from django.core.mail import EmailMessage, mailers
from django.core.mail.exceptions import InvalidMailer
from django.shortcuts import render, redirect
from django.contrib import messages
from django.conf import settings
from .forms import InstitutionalTeamForm
from .forms import IndependentAdjudicatorForm
from .forms import CrossTeamForm


logger = logging.getLogger(__name__)


def _send_registration_confirmation(recipient, subject, message):
    mailer_options = settings.MAILERS.get("default", {}).get("OPTIONS", {})
    if (
        not settings.DEFAULT_FROM_EMAIL
        or not mailer_options.get("username")
        or not mailer_options.get("password")
    ):
        logger.error("Registration confirmation email is not configured.")
        return False

    try:
        sent_count = mailers.default.send_messages(
            [
                EmailMessage(
                    subject,
                    message,
                    settings.DEFAULT_FROM_EMAIL,
                    [recipient],
                )
            ]
        )
    except (
        smtplib.SMTPException,
        OSError,
        ImproperlyConfigured,
        InvalidMailer,
        ValueError,
    ):
        logger.exception("Could not send registration confirmation email.")
        return False

    if sent_count != 1:
        logger.error(
            "Registration confirmation email was not accepted by the SMTP backend."
        )
        return False
    return True


def _save_registration_after_email(request, form, subject, message):
    instance = form.save(commit=False)
    if not _send_registration_confirmation(instance.email, subject, message):
        messages.error(
            request,
            "Your registration was not saved because we couldn't send the "
            "confirmation email. Please try again later or contact the organizers.",
        )
        return False

    instance.save()
    messages.success(request, "Registration submitted successfully!")
    return True


def home(request):
    return render(request, "home.html")


def register_institutional(request):
    if request.method == "POST":
        form = InstitutionalTeamForm(request.POST)
        if form.is_valid():
            if _save_registration_after_email(
                request,
                form,
                "Institutional Team Registration Confirmation - Alcheringa",
                (
                    f"Hi {form.cleaned_data['institution_name']} Team,\n\n"
                    "Your institutional team registration has been received successfully.\n"
                    "We'll contact you soon with further details.\n\n"
                    "Regards,\nAlcheringa"
                ),
            ):
                return redirect("registration:register_institutional")
        else:
            messages.error(request, "Please correct the errors below.")
    else:
        form = InstitutionalTeamForm()

    return render(request, "registration/register_institutional.html", {"form": form})


def register_adjudicator(request):
    if request.method == "POST":
        form = IndependentAdjudicatorForm(request.POST)

        if form.is_valid():
            if _save_registration_after_email(
                request,
                form,
                "Adjudicator Registration Confirmation - Alcheringa",
                (
                    f"Hi {form.cleaned_data['name']},\n\n"
                    "Your adjudicator registration has been received successfully.\n"
                    "We’ll contact you soon with the next steps.\n\n"
                    "Regards,\nAlcheringa"
                ),
            ):
                return redirect("registration:register_adjudicator")
        else:
            messages.error(request, "Please correct the errors below.")
    else:
        form = IndependentAdjudicatorForm()

    return render(
        request,
        "registration/register_adjudicator.html",
        {"form": form}
    )

def register_cross(request):
    if request.method == "POST":
        form = CrossTeamForm(request.POST)
        if form.is_valid():
            if _save_registration_after_email(
                request,
                form,
                "Cross/Open Team Registration Confirmation - Alcheringa",
                (
                    f"Hi {form.cleaned_data['team_name']} Team,\n\n"
                    "Your cross/open team registration has been received successfully.\n"
                    "We'll contact you soon with further details.\n\n"
                    "Regards,\nAlcheringa"
                ),
            ):
                return redirect("registration:register_cross")
        else:
            messages.error(request, "Please correct the errors below.")
    else:
        form = CrossTeamForm()

    return render(request, "registration/register_cross.html", {"form": form})
