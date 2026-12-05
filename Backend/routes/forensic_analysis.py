import os
from flask import Blueprint, jsonify, request
from backend.services.upload_service import save_upload, UploadValidationError

import config
from backend.services.forensic_service import (
    analyze_demo_by_filename,
    get_forensic_demo_cases,
    run_forensic_pipeline,
)

forensic_bp = Blueprint("forensic", __name__)


@forensic_bp.route("/api/forensic/demos", methods=["GET"])
def list_forensic_demos():
    return jsonify({"demos": get_forensic_demo_cases()})


@forensic_bp.route("/api/forensic/analyze", methods=["POST"])
def analyze_forensic_document():
    demo_file = request.form.get("demo_file")
    if not demo_file and request.is_json:
        demo_file = (request.get_json(silent=True) or {}).get("demo_file")

    if demo_file:
        try:
            report = analyze_demo_by_filename(str(demo_file))
            return jsonify(report)
        except FileNotFoundError as exc:
            return jsonify({"error": str(exc)}), 404

    uploaded = request.files.get("document")
    if not uploaded or not uploaded.filename:
        return jsonify({"error": "No document uploaded"}), 400

    try:
        save_path, saved_name, _ = save_upload(uploaded, prefix="forensic")
        report = run_forensic_pipeline(save_path, saved_name, is_demo=False)
        return jsonify(report)
    except UploadValidationError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception:
        return jsonify({"error": "Forensic analysis failed. Check that the file is a supported, readable document."}), 422
