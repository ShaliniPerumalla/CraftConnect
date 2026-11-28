from django.core.management.base import BaseCommand, CommandError

from accounts.services import EmailDeliveryError, send_otp_email, verify_email_service_connection


class Command(BaseCommand):
    help = "Verify CraftConnect SMTP / email configuration without sending test emails unless --send-test is provided."

    def add_arguments(self, parser):
        parser.add_argument(
            "--send-test",
            dest="recipient",
            default="",
            help="Send ONE controlled test email to the specified address.",
        )

    def handle(self, *args, **options):
        info = verify_email_service_connection()
        self.stdout.write(f"EMAIL_BACKEND: {info['backend']}")
        self.stdout.write(f"EMAIL_HOST: {info['host'] or '<NOT SET>'}")
        self.stdout.write(f"EMAIL_PORT: {info['port']} (TLS={info['use_tls']}, SSL={info['use_ssl']})")
        self.stdout.write(f"DEFAULT_FROM_EMAIL: {info['from_email']}")
        self.stdout.write(f"CONFIGURED: {info['configured']}")
        self.stdout.write(f"CONNECTION_OK: {info['connection_ok']}")
        if info["error"]:
            self.stderr.write(self.style.ERROR(f"ERROR: {info['error']}"))

        recipient = (options.get("recipient") or "").strip()
        if not recipient:
            return

        if not info["connection_ok"]:
            raise CommandError(f"Email connection check failed: {info['error']}")

        try:
            send_otp_email(recipient, "000000", purpose="register")
            self.stdout.write(self.style.SUCCESS(f"Controlled test email accepted by provider for {recipient}."))
        except EmailDeliveryError as exc:
            raise CommandError(str(exc))
