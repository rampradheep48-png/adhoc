from django.core.management.base import BaseCommand, CommandError
from django.db import connection

from adhoc.procurement_demo_data import clear_procurement_demo_data


class Command(BaseCommand):
    help = "Remove ONLY procurement demo records created by seed_procurement_demo without deleting existing users or business data."

    def add_arguments(self, parser):
        parser.add_argument(
            "--confirm-neon-write",
            action="store_true",
            help="Explicit safety override required if cleaning against a Neon PostgreSQL host.",
        )

    def handle(self, *args, **options):
        host = str(connection.settings_dict.get("HOST", "")).lower()
        is_neon = connection.vendor == "postgresql" and host.endswith(".neon.tech")
        if is_neon and not options["confirm_neon_write"]:
            raise CommandError(
                "Refusing to modify Neon DB without --confirm-neon-write and explicit approval."
            )

        connection.ensure_connection()
        deleted = clear_procurement_demo_data()
        self.stdout.write(self.style.SUCCESS("Cleared procurement demo records cleanly:"))
        for model_name, count in deleted.items():
            self.stdout.write(f"  Deleted {model_name}: {count}")
