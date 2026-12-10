import os
from django.core.management.base import BaseCommand, CommandError
from django.db import connection

from adhoc.procurement_demo_data import get_planned_counts, seed_procurement_demo_data


class Command(BaseCommand):
    help = "Seed interconnected Indian enterprise procurement demo data for Adhoc Technologies Pvt Ltd without touching existing records."

    def add_arguments(self, parser):
        parser.add_argument(
            "--demo-password",
            type=str,
            default=None,
            help="Optional password for newly created demo user accounts (falls back to ADHOC_DEMO_PASSWORD env var or unusable password).",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Print planned model counts without connecting to or writing the database.",
        )
        parser.add_argument(
            "--confirm-neon-write",
            action="store_true",
            help="Explicit safety override required to run against a Neon PostgreSQL host (*.neon.tech).",
        )

    def handle(self, *args, **options):
        if options["dry_run"]:
            self.stdout.write("Dry run only; no database writes performed.")
            for model_name, planned in get_planned_counts().items():
                self.stdout.write(f"  {model_name}: {planned} record(s) planned")
            return

        host = str(connection.settings_dict.get("HOST", "")).lower()
        is_neon = connection.vendor == "postgresql" and host.endswith(".neon.tech")
        if is_neon and not options["confirm_neon_write"]:
            raise CommandError(
                "Refusing to write to Neon production DB without --confirm-neon-write and explicit approval."
            )

        demo_password = options["demo_password"] or os.environ.get("ADHOC_DEMO_PASSWORD")
        connection.ensure_connection()
        created_counts = seed_procurement_demo_data(demo_password=demo_password)

        self.stdout.write(self.style.SUCCESS("Procurement demo seed completed cleanly."))
        if not created_counts:
            self.stdout.write("All demo records already exist (0 new records created).")
        else:
            for model_name, count in created_counts.items():
                self.stdout.write(f"  Created {model_name}: {count}")
