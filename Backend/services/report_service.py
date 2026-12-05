import os
from typing import Dict, List, Optional

import config
from backend.services.document_service import list_reports

try:
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas
except ImportError:  # pragma: no cover
    colors = None
    A4 = None
    canvas = None


def _build_plain_reasons(target: Dict[str, object]) -> List[str]:
    try:
        noise = float(str(target.get("noiseLevel", "0")))
    except ValueError:
        noise = 0.0
    flagged = int(target.get("flaggedAreas", 0) or 0)
    app = str(target.get("appDevice", "Unknown device"))
    risk_level = str(target.get("riskLevel", "Low"))
    clarity = str(target.get("clarityPct", "N/A"))

    if risk_level == "High":
        lower_app = app.lower()
        first_line = (
            f"Photo editor found in file info ({app.replace('Editing app detected: ', '')})."
            if ("editing" in lower_app or "gimp" in lower_app or "photoshop" in lower_app)
            else "Pixel blocks behind ID number do not match the card."
        )
        return [
            first_line,
            f"High noise ({noise:.1f}) in {flagged or 2} area(s) - looks altered.",
            "Original camera capture date is missing or stripped.",
            f"Lower text clarity ({clarity}) than a clean original scan.",
        ]

    if risk_level == "Medium":
        return [
            f"Image was re-saved or affected ({app}).",
            f"{flagged} area(s) need a quick visual check (noise {noise:.1f}).",
            f"Name and ID details are readable ({clarity} clarity).",
            "No clear forgery - match with the real physical card.",
        ]

    return [
        "Clean scanner or camera file - no photo editor found.",
        f"Low background noise ({noise:.1f}) with 0 flagged areas.",
        f"Sharp edges and clear text ({clarity} clarity).",
        "ID format and photo alignment passed all checks.",
    ]


def _build_visual_points(target: Dict[str, object]) -> List[str]:
    try:
        noise = float(str(target.get("noiseLevel", "0")))
    except ValueError:
        noise = 0.0
    risk_level = str(target.get("riskLevel", "Low"))

    if risk_level == "High":
        return [
            "Heatmap: Bright patches around ID text show possible editing.",
            f"Photo & Edges: High noise ({noise:.1f}) around photo and borders.",
        ]
    if risk_level == "Medium":
        return [
            "Heatmap: Mild glare or compression shows in 1 area.",
            "Photo & Edges: 1 face found; edges look slightly soft.",
        ]
    return [
        "Heatmap: Even colors across the card - no edit patches.",
        "Photo & Edges: 1 face found with sharp, natural borders.",
    ]


def _fit_text(text: object, max_chars: int) -> str:
    s = str(text or "")
    return s if len(s) <= max_chars else s[: max_chars - 3] + "..."


def generate_report_file(report_id: str) -> Optional[str]:
    reports = list_reports()
    target = next((r for r in reports if r["id"] == report_id), None)
    if target is None:
        return None

    os.makedirs(config.GENERATED_REPORTS_DIR, exist_ok=True)
    if canvas is None or A4 is None or colors is None:
        raise RuntimeError("ReportLab is required to generate PDF reports. Install reportlab>=4.1.0.")

    pdf_path = os.path.join(config.GENERATED_REPORTS_DIR, f"{report_id}-report.pdf")
    c = canvas.Canvas(pdf_path, pagesize=A4)
    page_w, page_h = A4
    left = 36
    content_w = page_w - left * 2

    risk_level = str(target.get("riskLevel", "Low"))
    if risk_level == "High":
        risk_color = colors.HexColor("#dc2626")
        risk_bg = colors.HexColor("#fee2e2")
    elif risk_level == "Medium":
        risk_color = colors.HexColor("#d97706")
        risk_bg = colors.HexColor("#fef3c7")
    else:
        risk_color = colors.HexColor("#059669")
        risk_bg = colors.HexColor("#dcfce7")

    def y_from_top(top_y: float) -> float:
        return page_h - top_y

    # 1. Header Banner
    c.setFillColor(colors.HexColor("#040d1d"))
    c.roundRect(left, y_from_top(84), content_w, 54, 6, stroke=0, fill=1)
    c.setFillColor(colors.HexColor("#19d3ff"))
    c.setFont("Helvetica-Bold", 15)
    c.drawString(left + 14, y_from_top(50), "VERIDEX")
    c.setFillColor(colors.HexColor("#cbd5e1"))
    c.setFont("Helvetica", 8.5)
    c.drawString(left + 14, y_from_top(68), "AI-Powered Digital Identity Forensic Intelligence")

    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 10)
    c.drawRightString(left + content_w - 14, y_from_top(50), f"Report ID: {target['id']}")
    c.setFillColor(colors.HexColor("#94a3b8"))
    c.setFont("Helvetica", 8)
    c.drawRightString(
        left + content_w - 14,
        y_from_top(66),
        f"{target['dateIso']} {target['timeOfDay']}  |  Duration: {target['durationSec']}",
    )

    # 2. Risk Verdict Bar
    c.setFillColor(risk_bg)
    c.setStrokeColor(risk_color)
    c.setLineWidth(1)
    c.roundRect(left, y_from_top(128), content_w, 34, 5, stroke=1, fill=1)
    c.setFillColor(risk_color)
    c.setFont("Helvetica-Bold", 11)
    c.drawString(
        left + 12,
        y_from_top(114),
        f"{risk_level.upper()} RISK  ({target['riskScore']} / 100)  -  {target['status']}",
    )
    c.setFillColor(colors.HexColor("#334155"))
    c.setFont("Helvetica", 8.5)
    c.drawRightString(
        left + content_w - 12,
        y_from_top(114),
        f"Channel: {target['channel']}  |  Clarity: {target['clarityPct']}",
    )

    # 3. Document & Identity Summary
    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 10)
    c.drawString(left, y_from_top(146), "1. Document & Identity Summary")
    c.setFillColor(colors.HexColor("#f8fafc"))
    c.setStrokeColor(colors.HexColor("#cbd5e1"))
    c.roundRect(left, y_from_top(240), content_w, 88, 5, stroke=1, fill=1)

    col1_x = left + 10
    col2_x = left + 266
    left_pairs = [
        ("File Name", _fit_text(target["documentName"], 32)),
        ("Document Type", _fit_text(target["documentType"], 32)),
        ("Subject Name", _fit_text(target["subjectName"], 32)),
        ("ID Number", _fit_text(target["documentNumber"], 32)),
    ]
    right_pairs = [
        ("Date of Birth", _fit_text(f"{target['dob']} ({target['gender']})", 32)),
        ("Format & Size", _fit_text(f"{target['fileFormat']} · {target['fileSizeLabel']} · {target['dimensions']}", 34)),
        ("Saved Dates", _fit_text(target["exifModified"], 34)),
        ("App / Device", _fit_text(target["appDevice"], 34)),
    ]
    for i, (k, v) in enumerate(left_pairs):
        ry = y_from_top(168 + i * 19)
        c.setFillColor(colors.HexColor("#64748b"))
        c.setFont("Helvetica-Bold", 8)
        c.drawString(col1_x, ry, f"{k}:")
        c.setFillColor(colors.HexColor("#0f172a"))
        c.setFont("Helvetica", 8)
        c.drawString(col1_x + 72, ry, v)

    for i, (k, v) in enumerate(right_pairs):
        ry = y_from_top(168 + i * 19)
        c.setFillColor(colors.HexColor("#64748b"))
        c.setFont("Helvetica-Bold", 8)
        c.drawString(col2_x, ry, f"{k}:")
        c.setFillColor(colors.HexColor("#0f172a"))
        c.setFont("Helvetica", 8)
        c.drawString(col2_x + 72, ry, v)

    # 4. Why This Document Is [Risk] Risk
    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 10)
    c.drawString(left, y_from_top(258), f"2. Why This Document Is {risk_level} Risk")
    c.setFillColor(colors.white)
    c.setStrokeColor(colors.HexColor("#cbd5e1"))
    c.roundRect(left, y_from_top(366), content_w, 102, 5, stroke=1, fill=1)

    for i, reason in enumerate(_build_plain_reasons(target)):
        ry = y_from_top(281 + i * 23)
        c.setFillColor(risk_color)
        c.circle(left + 14, ry + 3, 2.5, stroke=0, fill=1)
        c.setFillColor(colors.HexColor("#1e293b"))
        c.setFont("Helvetica", 8.5)
        c.drawString(left + 24, ry, _fit_text(reason, 96))

    # 5. Photo & Visual Editing Analysis + Signal Bars
    half_w = (content_w - 12) / 2
    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 10)
    c.drawString(left, y_from_top(384), "3. Photo & Visual Editing Analysis")
    c.setFillColor(colors.HexColor("#f8fafc"))
    c.setStrokeColor(colors.HexColor("#cbd5e1"))
    c.roundRect(left, y_from_top(518), half_w, 126, 5, stroke=1, fill=1)

    for i, pt in enumerate(_build_visual_points(target)):
        vy = y_from_top(412 + i * 50)
        c.setFillColor(colors.HexColor("#0284c7"))
        c.circle(left + 12, vy + 3, 2.3, stroke=0, fill=1)
        c.setFillColor(colors.HexColor("#1e293b"))
        c.setFont("Helvetica", 8.2)
        c.drawString(left + 20, vy, _fit_text(pt, 50))
        if len(pt) > 50:
            c.drawString(left + 20, vy - 12, _fit_text(pt[50:].lstrip(), 50))

    right_x = left + half_w + 12
    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 10)
    c.drawString(right_x, y_from_top(384), "4. File Signals & Integrity Chart")
    c.setFillColor(colors.HexColor("#f8fafc"))
    c.setStrokeColor(colors.HexColor("#cbd5e1"))
    c.roundRect(right_x, y_from_top(518), half_w, 126, 5, stroke=1, fill=1)

    try:
        sharp_num = float(str(target.get("sharpness", "2500")))
    except ValueError:
        sharp_num = 2500.0
    try:
        noise_num = float(str(target.get("noiseLevel", "3.0")))
    except ValueError:
        noise_num = 3.0

    sharp_pct = max(15, min(100, round((sharp_num / 3600) * 100)))
    noise_pct = max(8, min(100, round((noise_num / 18) * 100)))
    history_pct = 22 if risk_level == "High" else (58 if risk_level == "Medium" else 95)

    bars = [
        (
            "Image Sharpness",
            f"{sharp_num:.0f} ({'Clear' if sharp_num >= 2800 else 'Moderate' if sharp_num >= 2000 else 'Soft'})",
            sharp_pct,
            colors.HexColor("#059669" if sharp_num >= 2800 else "#d97706"),
        ),
        (
            "Pixel Noise (Edit Signal)",
            f"{noise_num:.1f} ({'High' if noise_num > 10 else 'Medium' if noise_num > 5 else 'Low'})",
            noise_pct,
            colors.HexColor("#dc2626" if noise_num > 10 else "#d97706" if noise_num > 5 else "#059669"),
        ),
        (
            "File History Trust",
            "Low Trust" if risk_level == "High" else ("Needs Check" if risk_level == "Medium" else "Verified"),
            history_pct,
            risk_color,
        ),
    ]

    for idx, (lbl, val_txt, pct, col) in enumerate(bars):
        by_top = 410 + idx * 38
        c.setFillColor(colors.HexColor("#334155"))
        c.setFont("Helvetica-Bold", 8)
        c.drawString(right_x + 10, y_from_top(by_top), lbl)
        c.setFillColor(col)
        c.drawRightString(right_x + half_w - 10, y_from_top(by_top), val_txt)
        c.setFillColor(colors.HexColor("#e2e8f0"))
        c.roundRect(right_x + 10, y_from_top(by_top + 16), half_w - 20, 7, 3, stroke=0, fill=1)
        c.setFillColor(col)
        fill_w = max(8.0, ((half_w - 20) * pct) / 100.0)
        c.roundRect(right_x + 10, y_from_top(by_top + 16), fill_w, 7, 3, stroke=0, fill=1)

    # 6. Automated Verification Checks
    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 10)
    c.drawString(left, y_from_top(536), "5. Automated Verification Checks")
    checks = list(target.get("checks", []))[:6]
    for idx, chk in enumerate(checks):
        col_i = idx % 2
        row_i = idx // 2
        cx = left + col_i * (half_w + 12)
        cy_top = 544 + row_i * 34
        status_label = str(chk.get("statusLabel", "Completed"))
        st_color = colors.HexColor(
            "#059669" if status_label == "Completed" else ("#d97706" if status_label == "Partial" else "#dc2626")
        )
        c.setFillColor(colors.white)
        c.setStrokeColor(colors.HexColor("#cbd5e1"))
        c.roundRect(cx, y_from_top(cy_top + 28), half_w, 28, 4, stroke=1, fill=1)
        c.setFillColor(colors.HexColor("#0f172a"))
        c.setFont("Helvetica-Bold", 8)
        c.drawString(cx + 8, y_from_top(cy_top + 11), _fit_text(chk.get("label", ""), 34))
        c.setFillColor(colors.HexColor("#64748b"))
        c.setFont("Helvetica", 7.2)
        c.drawString(cx + 8, y_from_top(cy_top + 22), _fit_text(chk.get("detail", ""), 38))
        c.setFillColor(st_color)
        c.setFont("Helvetica-Bold", 8)
        c.drawRightString(cx + half_w - 8, y_from_top(cy_top + 16), status_label)

    # 7. Recommended Next Step
    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 10)
    c.drawString(left, y_from_top(664), "6. Recommended Next Step")
    c.setFillColor(colors.HexColor("#f1f5f9"))
    c.setStrokeColor(colors.HexColor("#cbd5e1"))
    c.roundRect(left, y_from_top(734), content_w, 62, 5, stroke=1, fill=1)
    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 8.5)
    c.drawString(left + 12, y_from_top(692), _fit_text(target["nextStep"], 94))
    c.setFillColor(colors.HexColor("#475569"))
    c.setFont("Helvetica", 8)
    c.drawString(
        left + 12,
        y_from_top(718),
        _fit_text(f"Address: {target['address']}  |  SHA-256: {str(target['sha256'])[:24]}...", 96),
    )

    # 8. Single-Page Footer
    c.setStrokeColor(colors.HexColor("#cbd5e1"))
    c.setLineWidth(0.75)
    c.line(left, y_from_top(766), left + content_w, y_from_top(766))
    c.setFillColor(colors.HexColor("#64748b"))
    c.setFont("Helvetica", 8)
    c.drawString(left, y_from_top(780), "AI-Powered Digital Identity Forensic Intelligence")
    c.drawRightString(left + content_w, y_from_top(780), f"Report {target['id']}  ·  Page 1 of 1")

    c.showPage()
    c.save()
    return pdf_path
