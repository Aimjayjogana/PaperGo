"""PaperGo API entry point."""
import logging
from flask import Flask, request, redirect, jsonify
from flask_cors import CORS
from werkzeug.middleware.proxy_fix import ProxyFix
from werkzeug.exceptions import HTTPException
from config import Config, IS_PRODUCTION
from extensions import db, jwt, limiter


def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)
    if IS_PRODUCTION and len(app.config["JWT_SECRET_KEY"]) < 32:
        raise RuntimeError("JWT_SECRET_KEY must be set (32+ characters) in production.")
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)  # Render sits behind a proxy

    db.init_app(app)
    jwt.init_app(app)
    limiter.init_app(app)
    # CORS: ONLY the frontend URL, never "*"
    CORS(app, origins=[app.config["FRONTEND_URL"]], allow_headers=["Authorization", "Content-Type"],
         expose_headers=["Content-Disposition"], max_age=600)

    from routes import auth, students, imports, fees, attendance, results, settings, dashboard, billing, superadmin
    for mod, prefix in ((auth, "/api/auth"), (students, "/api/students"), (imports, "/api/import"), (fees, "/api/fees"),
                        (attendance, "/api/attendance"), (results, "/api/results"), (settings, "/api/settings"),
                        (dashboard, "/api/dashboard"), (billing, "/api/billing"), (superadmin, "/api/superadmin")):
        app.register_blueprint(mod.bp, url_prefix=prefix)

    from cli import register_cli
    register_cli(app)

    @app.before_request
    def force_https():
        if IS_PRODUCTION and not request.is_secure and request.path != "/healthz":
            return redirect(request.url.replace("http://", "https://", 1), code=301)

    @app.after_request
    def security_headers(resp):
        resp.headers["X-Content-Type-Options"] = "nosniff"
        resp.headers["X-Frame-Options"] = "DENY"
        resp.headers["Referrer-Policy"] = "no-referrer"
        if IS_PRODUCTION:
            resp.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        if request.path.startswith("/api/"):
            resp.headers["Cache-Control"] = "no-store"
        return resp

    @app.get("/healthz")
    def health():
        return {"status": "ok"}

    # ---- JSON errors in simple English ----
    @jwt.unauthorized_loader
    def _no_token(_):
        return jsonify(error="Please log in to continue.", code="unauthorized"), 401

    @jwt.invalid_token_loader
    def _bad_token(_):
        return jsonify(error="Please log in again.", code="unauthorized"), 401

    @jwt.expired_token_loader
    def _expired(_h, _p):
        return jsonify(error="Your session has expired. Please log in again.", code="unauthorized"), 401

    @app.errorhandler(HTTPException)
    def http_error(e):
        msgs = {404: "We could not find that.", 405: "That action is not allowed.", 413: "The pictures are too big. Use fewer or smaller pictures.",
                429: "Too many attempts. Please wait a few minutes and try again."}
        return jsonify(error=msgs.get(e.code, e.description or "Something went wrong.")), e.code

    @app.errorhandler(Exception)
    def server_error(e):
        db.session.rollback()
        logging.exception("Unhandled error")
        return jsonify(error="Something went wrong on our side. Please try again."), 500

    if app.config["AUTO_CREATE_TABLES"]:
        with app.app_context():
            db.create_all()
    return app


app = create_app()

if __name__ == "__main__":
    app.run(debug=not IS_PRODUCTION, port=5000)
