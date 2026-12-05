import os
from flask import Blueprint, jsonify, request
from werkzeug.utils import secure_filename

import config
from backend.services.kyc_service import get_kyc_demo_cases, validate_kyc_upload

kyc_bp = Blueprint("kyc", __name__)


@kyc_bp.route("/api/kyc/demos", methods=["GET"])
def list_kyc_demos():
    return jsonify({"demos": get_kyc_demo_cases()})


@kyc_bp.route("/api/kyc/validate", methods=["POST"])
def validate_kyc():
    uploaded = request.files.get("document")
    if not uploaded or not uploaded.filename:
        return jsonify({"error": "No document uploaded"}), 400

    safe_name = secure_filename(uploaded.filename)
    save_path = os.path.join(config.UPLOAD_DOCUMENTS_DIR, safe_name)
    uploaded.save(save_path)
    result = validate_kyc_upload(save_path, safe_name)
    return jsonify(result)
