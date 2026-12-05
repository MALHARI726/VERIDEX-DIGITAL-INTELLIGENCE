import os
from flask import Blueprint, jsonify, request

import config
from backend.services.kyc_service import get_kyc_demo_cases, validate_kyc_demo, validate_kyc_upload
from backend.services.upload_service import save_upload, UploadValidationError

kyc_bp = Blueprint("kyc", __name__)


@kyc_bp.route("/api/kyc/demos", methods=["GET"])
def list_kyc_demos():
    return jsonify({"demos": get_kyc_demo_cases()})


@kyc_bp.route("/api/kyc/validate", methods=["POST"])
def validate_kyc():
    demo_file = request.form.get("demo_file")
    if not demo_file and request.is_json:
        demo_file = (request.get_json(silent=True) or {}).get("demo_file")
    if demo_file:
        try:
            return jsonify(validate_kyc_demo(str(demo_file)))
        except FileNotFoundError as exc:
            return jsonify({"error": str(exc)}), 404

    uploaded = request.files.get("document")
    if not uploaded or not uploaded.filename:
        return jsonify({"error": "No document uploaded"}), 400

    try:
        save_path, saved_name, display_name = save_upload(uploaded, prefix="kyc")
        result = validate_kyc_upload(save_path, saved_name, display_filename=display_name)
        return jsonify(result)
    except UploadValidationError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception:
        return jsonify({"error": "KYC processing failed. Check that the file is a supported, readable document."}), 422
