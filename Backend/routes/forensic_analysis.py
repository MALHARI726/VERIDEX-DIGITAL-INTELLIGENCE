import os
from flask import Blueprint, jsonify, request
from werkzeug.utils import secure_filename

import config
from backend.services.forensic_service import get_forensic_demo_cases, run_forensic_pipeline

forensic_bp = Blueprint("forensic", __name__)


@forensic_bp.route("/api/forensic/demos", methods=["GET"])
def list_forensic_demos():
    return jsonify({"demos": get_forensic_demo_cases()})


@forensic_bp.route("/api/forensic/analyze", methods=["POST"])
def analyze_forensic_document():
    uploaded = request.files.get("document")
    if not uploaded or not uploaded.filename:
        return jsonify({"error": "No document uploaded"}), 400

    safe_name = secure_filename(uploaded.filename)
    save_path = os.path.join(config.UPLOAD_DOCUMENTS_DIR, safe_name)
    uploaded.save(save_path)
    report = run_forensic_pipeline(save_path, safe_name)
    return jsonify(report)
