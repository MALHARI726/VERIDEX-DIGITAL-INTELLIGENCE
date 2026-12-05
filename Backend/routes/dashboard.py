from datetime import datetime
from flask import Blueprint, jsonify

from backend.services.document_service import get_dashboard_counts, list_reports

dashboard_bp = Blueprint("dashboard", __name__)


@dashboard_bp.route("/api/dashboard", methods=["GET"])
def get_dashboard_summary():
    records = list_reports()
    counts = get_dashboard_counts()
    return jsonify(
        {
            "today": datetime.now().strftime("%Y-%m-%d"),
            "total": len(records),
            "low": sum(1 for r in records if r["riskLevel"] == "Low"),
            "medium": sum(1 for r in records if r["riskLevel"] == "Medium"),
            "high": sum(1 for r in records if r["riskLevel"] == "High"),
            "qrChecks": counts["qrChecks"],
            "comparisons": counts["comparisons"],
            "records": records,
        }
    )
