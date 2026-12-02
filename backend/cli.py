"""Flask CLI commands: create-superadmin, seed, init-db."""
import os
import click
from werkzeug.security import generate_password_hash
from extensions import db
from models import SuperAdmin
from config import IS_PRODUCTION


def register_cli(app):
    @app.cli.command("init-db")
    def init_db():
        """Create all tables."""
        db.create_all()
        click.echo("Tables created.")

    @app.cli.command("create-superadmin")
    def create_superadmin():
        """Create (or update) the platform owner from SUPERADMIN_EMAIL / SUPERADMIN_PASSWORD."""
        email = (os.getenv("SUPERADMIN_EMAIL") or "").strip().lower()
        password = os.getenv("SUPERADMIN_PASSWORD") or ""
        if not email or len(password) < 8:
            raise click.ClickException("Set SUPERADMIN_EMAIL and SUPERADMIN_PASSWORD (min 8 characters) first.")
        db.create_all()
        admin = SuperAdmin.query.filter_by(email=email).first()
        if admin:
            admin.password_hash = generate_password_hash(password)
            click.echo(f"Updated password for super admin {email}")
        else:
            db.session.add(SuperAdmin(email=email, password_hash=generate_password_hash(password)))
            click.echo(f"Created super admin {email}")
        db.session.commit()

    @app.cli.command("seed")
    def seed():
        """Load demo data (refuses to run in production)."""
        if IS_PRODUCTION:
            raise click.ClickException("Refusing to seed demo data in production.")
        from seed_data import run_seed
        db.create_all()
        run_seed()
