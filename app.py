import os
import sys

# Ensure VERIDEX root is on sys.path for modular backend imports
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

from flask import Flask, send_from_directory

import config
from backend.routes.dashboard import dashboard_bp
from backend.routes.forensic_analysis import forensic_bp
from backend.routes.kyc import kyc_bp
from backend.routes.reports import reports_bp
from backend.services.document_service import ensure_directories_and_db


def create_app() -> Flask:
    app = Flask(__name__, static_folder=None)
    app.config["MAX_CONTENT_LENGTH"] = config.MAX_CONTENT_LENGTH

    ensure_directories_and_db()

    app.register_blueprint(dashboard_bp)
    app.register_blueprint(kyc_bp)
    app.register_blueprint(forensic_bp)
    app.register_blueprint(reports_bp)

    @app.route("/")
    def home():
        # The dashboard is the application entry point; index.html is not used.
        return send_from_directory(config.FRONTEND_DIR, "dashboard.html")

    @app.route("/<path:filename>")
    def serve_frontend(filename: str):
        target = os.path.join(config.FRONTEND_DIR, filename)
        if os.path.isfile(target):
            return send_from_directory(config.FRONTEND_DIR, filename)
        return send_from_directory(config.FRONTEND_DIR, "dashboard.html")

    @app.route("/demo_data/<path:filename>")
    def serve_demo_data(filename: str):
        return send_from_directory(os.path.join(BASE_DIR, "demo_data"), filename)

    @app.route("/derived/<path:filename>")
    def serve_derived(filename: str):
        return send_from_directory(os.path.join(BASE_DIR, "derived"), filename)

    @app.route("/uploads/<path:filename>")
    def serve_uploads(filename: str):
        return send_from_directory(os.path.join(BASE_DIR, "uploads"), filename)

    return app


app = create_app()

if __name__ == "__main__":
    app.run(host=config.HOST, port=config.PORT, debug=config.DEBUG)
