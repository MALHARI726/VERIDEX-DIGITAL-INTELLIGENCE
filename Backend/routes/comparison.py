import os
from flask import Blueprint, jsonify, request, send_file
from backend.services.upload_service import save_upload, UploadValidationError

import config
from backend.services.comparison_service import (
    get_comparison_demo_pairs,
    run_comparison_job,
    run_demo_comparison,
)
from backend.services.document_service import (
    DEMO_IMAGE_PATH_MAP,
    get_comparison,
    list_comparisons,
    resolve_demo_disk_path,
)
from backend.services.report_service import generate_comparison_report_pdf

comparison_bp = Blueprint("comparison", __name__)


@comparison_bp.route("/api/comparison/demos", methods=["GET"])
def list_comparison_demos():
    all_demos = [
        {"fileName": fname, "imageUrl": url}
        for fname, url in DEMO_IMAGE_PATH_MAP.items()
        if fname != "demo_aadhaar_qr.png"
    ]
    return jsonify(
        {
            "pairs": get_comparison_demo_pairs(),
            "documents": all_demos,
            "history": list_comparisons(),
        }
    )


@comparison_bp.route("/api/comparison/compare", methods=["POST"])
def compare_docs():
    doc1_demo = request.form.get("doc1_demo")
    doc2_demo = request.form.get("doc2_demo")
    if request.is_json:
        body = request.get_json(silent=True) or {}
        doc1_demo = doc1_demo or body.get("doc1_demo")
        doc2_demo = doc2_demo or body.get("doc2_demo")

    f1 = request.files.get("doc1")
    f2 = request.files.get("doc2")

    if doc1_demo and doc2_demo and not f1 and not f2:
        try:
            return jsonify(run_demo_comparison(str(doc1_demo), str(doc2_demo)))
        except FileNotFoundError as exc:
            return jsonify({"error": str(exc)}), 404

    # Allow mixing demo + upload or two uploads
    if f1 and f1.filename:
        p1, n1, _ = save_upload(f1, prefix="compare_a")
        u1 = f"/uploads/documents/{n1}"
    elif doc1_demo:
        p1 = resolve_demo_disk_path(str(doc1_demo))
        if not p1:
            return jsonify({"error": "Demo Document 1 not found"}), 404
        n1 = os.path.basename(p1)
        u1 = DEMO_IMAGE_PATH_MAP.get(n1, "")
    else:
        return jsonify({"error": "Document 1 is required"}), 400

    if f2 and f2.filename:
        p2, n2, _ = save_upload(f2, prefix="compare_b")
        u2 = f"/uploads/documents/{n2}"
    elif doc2_demo:
        p2 = resolve_demo_disk_path(str(doc2_demo))
        if not p2:
            return jsonify({"error": "Demo Document 2 not found"}), 404
        n2 = os.path.basename(p2)
        u2 = DEMO_IMAGE_PATH_MAP.get(n2, "")
    else:
        return jsonify({"error": "Document 2 is required"}), 400

    res = run_comparison_job(p1, n1, u1, p2, n2, u2)
    return jsonify(res)


@comparison_bp.route("/api/comparison/<cmp_id>/download", methods=["GET"])
def download_comparison_pdf(cmp_id: str):
    item = get_comparison(cmp_id)
    if not item:
        return jsonify({"error": "Comparison record not found"}), 404
    pdf_path = generate_comparison_report_pdf(item)
    return send_file(
        pdf_path,
        as_attachment=True,
        download_name=f"{cmp_id}-comparison-report.pdf",
        mimetype="application/pdf",
    )
