import os
import sys

# Ensure VERIDEX root is on sys.path for modular backend imports
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

from flask import Flask, abort, jsonify, send_from_directory

import config
from backend.routes.comparison import comparison_bp
from backend.routes.dashboard import dashboard_bp
from backend.routes.forensic_analysis import forensic_bp
from backend.routes.kyc import kyc_bp
from backend.routes.reports import reports_bp
from backend.services.document_service import ensure_directories_and_db
from backend.services.upload_service import UploadValidationError


def create_app() -> Flask:
    app = Flask(__name__, static_folder=None)
    app.config["MAX_CONTENT_LENGTH"] = config.MAX_CONTENT_LENGTH
    app.config["MAX_FORM_MEMORY_SIZE"] = 2 * 1024 * 1024

    ensure_directories_and_db()

    @app.errorhandler(UploadValidationError)
    def handle_upload_validation_error(error):
        return jsonify({"error": str(error)}), 400

    @app.errorhandler(413)
    def handle_request_too_large(_error):
        return jsonify({"error": "Upload exceeds the 20 MB file size limit."}), 413

    app.register_blueprint(dashboard_bp)
    app.register_blueprint(kyc_bp)
    app.register_blueprint(forensic_bp)
    app.register_blueprint(comparison_bp)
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
        abort(404)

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
