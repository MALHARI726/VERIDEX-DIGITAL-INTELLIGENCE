from flask import Blueprint, jsonify, request, send_file

from backend.services.document_service import (
    get_comparison,
    list_comparisons,
    list_reports,
    save_report,
)
from backend.services.report_service import (
    generate_comparison_report_pdf,
    generate_report_file,
)

reports_bp = Blueprint("reports", __name__)


@reports_bp.route("/api/reports", methods=["GET"])
def get_reports():
    risk_filter = request.args.get("risk", "All")
    query = request.args.get("q", "")
    return jsonify(
        {
            "reports": list_reports(risk_filter=risk_filter, query=query),
            "comparisonHistory": list_comparisons(),
        }
    )


@reports_bp.route("/api/reports", methods=["POST"])
def create_report():
    payload = request.get_json(silent=True) or {}
    if not payload.get("id"):
        return jsonify({"error": "Missing report id"}), 400
    saved = save_report(payload)
    return jsonify(saved), 201


@reports_bp.route("/api/reports/<report_id>/download", methods=["GET"])
def download_report(report_id: str):
    if report_id.startswith("CMP-"):
        cmp_item = get_comparison(report_id)
        if cmp_item:
            pdf_path = generate_comparison_report_pdf(cmp_item)
            return send_file(
                pdf_path,
                as_attachment=True,
                download_name=f"{report_id}-comparison-report.pdf",
                mimetype="application/pdf",
            )

    file_path = generate_report_file(report_id)
    if not file_path:
        return jsonify({"error": "Report not found"}), 404
    return send_file(
        file_path,
        as_attachment=True,
        download_name=f"{report_id}-report.pdf",
        mimetype="application/pdf",
    )
