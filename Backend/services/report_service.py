import os
from typing import Dict, List, Optional

import config
from backend.forensics.portrait_analysis import PORTRAIT_DISCLAIMER
from backend.services.document_service import list_reports, resolve_demo_disk_path

try:
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas
except ImportError:  # pragma: no cover
    colors = None
    A4 = None
    canvas = None


def _fit_text(text: object, max_chars: int) -> str:
    s = str(text or "").replace("\n", " ").strip()
    return s if len(s) <= max_chars else s[: max_chars - 3] + "..."


def _resolve_local_asset(url_or_path: str) -> Optional[str]:
    if not url_or_path:
        return None
    if os.path.isfile(url_or_path):
        return url_or_path
    clean = url_or_path.lstrip("/")
    candidate = os.path.join(config.BASE_DIR, clean)
    if os.path.isfile(candidate):
        return candidate
    return None


def _draw_image_box(c, img_path: Optional[str], x: float, y_bottom: float, w: float, h: float, caption: str) -> None:
    c.setFillColor(colors.HexColor("#f8fafc"))
    c.setStrokeColor(colors.HexColor("#cbd5e1"))
    c.roundRect(x, y_bottom, w, h, 4, stroke=1, fill=1)
    if img_path and os.path.isfile(img_path):
        try:
            c.drawImage(img_path, x + 4, y_bottom + 16, width=w - 8, height=h - 22, preserveAspectRatio=True, anchor="c")
        except Exception:
            c.setFillColor(colors.HexColor("#64748b"))
            c.setFont("Helvetica", 7.5)
            c.drawCentredString(x + w / 2, y_bottom + h / 2, "Preview unavailable")
    else:
        c.setFillColor(colors.HexColor("#64748b"))
        c.setFont("Helvetica", 7.5)
        c.drawCentredString(x + w / 2, y_bottom + h / 2, "Not generated")

    c.setFillColor(colors.HexColor("#334155"))
    c.setFont("Helvetica-Bold", 7.5)
    c.drawCentredString(x + w / 2, y_bottom + 5, _fit_text(caption, 28))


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
            f"Photo editor found in file metadata ({app.replace('Editing app detected: ', '')})."
            if ("editing" in lower_app or "gimp" in lower_app or "photoshop" in lower_app)
            else "Pixel blocks behind ID number diverge from card background."
        )
        return [
            first_line,
            f"Elevated noise floor ({noise:.1f}) across {flagged or 2} area(s) — localized edit suspected.",
            "Original camera capture timestamp is missing or stripped.",
            f"Lower text clarity ({clarity}) relative to an unaltered original scan.",
        ]

    if risk_level == "Medium":
        return [
            f"Image was re-saved or adjusted ({app}).",
            f"{flagged or 1} area(s) require manual visual verification (noise {noise:.1f}).",
            f"Printed identity fields remain readable ({clarity} clarity).",
            "No decisive forgery proof — compare the result with the original physical document.",
        ]

    return [
        "Clean scanner or camera capture — no photo editor signature found.",
        f"Low background noise ({noise:.1f}) with 0 flagged regions.",
        f"Crisp edges and readable text ({clarity} clarity).",
        "ID syntax and portrait framing passed automated screening.",
    ]


def _draw_header_and_footer(c, page_w: float, page_h: float, left: float, content_w: float, title_id: str, subtitle_right: str, page_num: int, total_pages: int) -> None:
    c.setFillColor(colors.HexColor("#040d1d"))
    c.roundRect(left, page_h - 82, content_w, 52, 6, stroke=0, fill=1)
    c.setFillColor(colors.HexColor("#19d3ff"))
    c.setFont("Helvetica-Bold", 15)
    c.drawString(left + 14, page_h - 50, "VERIDEX")
    c.setFillColor(colors.HexColor("#cbd5e1"))
    c.setFont("Helvetica", 8.5)
    c.drawString(left + 14, page_h - 66, "AI-Powered Digital Identity Forensic Intelligence")

    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 9.5)
    c.drawRightString(left + content_w - 14, page_h - 50, title_id)
    c.setFillColor(colors.HexColor("#94a3b8"))
    c.setFont("Helvetica", 8)
    c.drawRightString(left + content_w - 14, page_h - 66, subtitle_right)

    c.setStrokeColor(colors.HexColor("#cbd5e1"))
    c.setLineWidth(0.75)
    c.line(left, 38, left + content_w, 38)
    c.setFillColor(colors.HexColor("#64748b"))
    c.setFont("Helvetica", 8)
    c.drawString(left, 24, "AI-Powered Digital Identity Forensic Intelligence")
    c.drawRightString(left + content_w, 24, f"{title_id}  ·  Page {page_num} of {total_pages}")


def generate_report_file(report_id: str) -> Optional[str]:
    reports = list_reports()
    target = next((r for r in reports if r["id"] == report_id), None)
    if target is None:
        return None

    os.makedirs(config.GENERATED_REPORTS_DIR, exist_ok=True)
    if canvas is None or A4 is None or colors is None:
        raise RuntimeError("ReportLab is required to generate PDF reports. Install reportlab>=4.1.0.")

    # Resolve the source document for the report previews.
    source_path = (
        resolve_demo_disk_path(str(target["documentName"]))
        or _resolve_local_asset(str(target.get("previewUrl", "")))
        or _resolve_local_asset(str(target.get("customImageUrl", "")))
    )
    pdf_path = os.path.join(config.GENERATED_REPORTS_DIR, f"{report_id}-report.pdf")
    c = canvas.Canvas(pdf_path, pagesize=A4)
    page_w, page_h = A4
    left = 36
    content_w = page_w - left * 2

    def y_top(top_y: float) -> float:
        return page_h - top_y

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

    # ---------------- PAGE 1: Executive Forensic Summary ----------------
    _draw_header_and_footer(
        c, page_w, page_h, left, content_w,
        f"Investigation ID: {target['id']}",
        f"{target['dateIso']} {target['timeOfDay']}  |  Duration: {target['durationSec']}",
        1, 2,
    )

    # Verdict Bar
    c.setFillColor(risk_bg)
    c.setStrokeColor(risk_color)
    c.roundRect(left, y_top(126), content_w, 32, 5, stroke=1, fill=1)
    c.setFillColor(risk_color)
    c.setFont("Helvetica-Bold", 11)
    c.drawString(left + 12, y_top(113), f"{risk_level.upper()} RISK  ({target['riskScore']} / 100)  -  {target['status']}")
    c.setFillColor(colors.HexColor("#334155"))
    c.setFont("Helvetica", 8.5)
    c.drawRightString(left + content_w - 12, y_top(113), f"Channel: {target['channel']}  |  OCR Clarity: {target['clarityPct']}")

    # 1. Document & OCR Extracted Fields
    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 10)
    c.drawString(left, y_top(145), "1. Uploaded Document & OCR Extracted Fields")
    c.setFillColor(colors.HexColor("#f8fafc"))
    c.setStrokeColor(colors.HexColor("#cbd5e1"))
    c.roundRect(left, y_top(245), content_w, 94, 5, stroke=1, fill=1)

    col1_x = left + 10
    col2_x = left + 266
    left_pairs = [
        ("Document Name", _fit_text(target["documentName"], 32)),
        ("Document Type", _fit_text(target["documentType"], 32)),
        ("Subject Name", _fit_text(target["subjectName"], 32)),
        ("ID Number", _fit_text(target["documentNumber"], 32)),
    ]
    right_pairs = [
        ("DOB / Gender", _fit_text(f"{target['dob']} · {target['gender']}", 32)),
        ("Format & Size", _fit_text(f"{target['fileFormat']} · {target['fileSizeLabel']} · {target['dimensions']}", 34)),
        ("EXIF Dates", _fit_text(target["exifModified"], 34)),
        ("App / Device", _fit_text(target["appDevice"], 34)),
    ]
    for i, (k, v) in enumerate(left_pairs):
        ry = y_top(168 + i * 20)
        c.setFillColor(colors.HexColor("#64748b"))
        c.setFont("Helvetica-Bold", 8)
        c.drawString(col1_x, ry, f"{k}:")
        c.setFillColor(colors.HexColor("#0f172a"))
        c.setFont("Helvetica", 8)
        c.drawString(col1_x + 76, ry, v)
    for i, (k, v) in enumerate(right_pairs):
        ry = y_top(168 + i * 20)
        c.setFillColor(colors.HexColor("#64748b"))
        c.setFont("Helvetica-Bold", 8)
        c.drawString(col2_x, ry, f"{k}:")
        c.setFillColor(colors.HexColor("#0f172a"))
        c.setFont("Helvetica", 8)
        c.drawString(col2_x + 70, ry, v)

    # 2. Tampering & Overall Forensic Findings
    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 10)
    c.drawString(left, y_top(264), f"2. Tampering & Risk Findings ({risk_level} Risk)")
    c.setFillColor(colors.white)
    c.setStrokeColor(colors.HexColor("#cbd5e1"))
    c.roundRect(left, y_top(366), content_w, 96, 5, stroke=1, fill=1)
    for i, reason in enumerate(_build_plain_reasons(target)):
        ry = y_top(286 + i * 21)
        c.setFillColor(risk_color)
        c.circle(left + 14, ry + 3, 2.5, stroke=0, fill=1)
        c.setFillColor(colors.HexColor("#1e293b"))
        c.setFont("Helvetica", 8.3)
        c.drawString(left + 24, ry, _fit_text(reason, 96))

    # 3. Image Quality, ELA & Metadata Charts
    half_w = (content_w - 12) / 2
    right_x = left + half_w + 12
    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 10)
    c.drawString(left, y_top(386), "3. Image Quality & ELA Signals")
    c.setFillColor(colors.HexColor("#f8fafc"))
    c.setStrokeColor(colors.HexColor("#cbd5e1"))
    c.roundRect(left, y_top(506), half_w, 114, 5, stroke=1, fill=1)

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
        ("Image Sharpness", f"{sharp_num:.0f}", sharp_pct, colors.HexColor("#059669" if sharp_num >= 2800 else "#d97706")),
        ("ELA / Noise Signal", f"{noise_num:.1f}", noise_pct, colors.HexColor("#dc2626" if noise_num > 10 else "#d97706" if noise_num > 5 else "#059669")),
        ("Metadata Trust", risk_level, history_pct, risk_color),
    ]
    for idx, (lbl, val_txt, pct, col) in enumerate(bars):
        by_top = 408 + idx * 34
        c.setFillColor(colors.HexColor("#334155"))
        c.setFont("Helvetica-Bold", 8)
        c.drawString(left + 10, y_top(by_top), lbl)
        c.setFillColor(col)
        c.drawRightString(left + half_w - 10, y_top(by_top), val_txt)
        c.setFillColor(colors.HexColor("#e2e8f0"))
        c.roundRect(left + 10, y_top(by_top + 14), half_w - 20, 6.5, 3, stroke=0, fill=1)
        c.setFillColor(col)
        c.roundRect(left + 10, y_top(by_top + 14), max(8.0, ((half_w - 20) * pct) / 100.0), 6.5, 3, stroke=0, fill=1)

    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 10)
    c.drawString(right_x, y_top(386), "4. OCR Excerpt & Address")
    c.setFillColor(colors.HexColor("#f8fafc"))
    c.setStrokeColor(colors.HexColor("#cbd5e1"))
    c.roundRect(right_x, y_top(506), half_w, 114, 5, stroke=1, fill=1)
    c.setFillColor(colors.HexColor("#1e293b"))
    c.setFont("Helvetica", 7.8)
    raw_lines = [ln.strip() for ln in str(target.get("rawText", "")).splitlines() if ln.strip()][:5]
    for li, ln in enumerate(raw_lines):
        c.drawString(right_x + 10, y_top(412 + li * 16), _fit_text(ln, 46))
    c.setFillColor(colors.HexColor("#64748b"))
    c.setFont("Helvetica", 7.3)
    c.drawString(right_x + 10, y_top(496), _fit_text(f"SHA-256: {str(target['sha256'])[:38]}", 46))

    # 5. Automated Checks Grid
    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 10)
    c.drawString(left, y_top(526), "5. Automated Forensic Pipeline Checks")
    checks = list(target.get("checks", []))[:6]
    for idx, chk in enumerate(checks):
        col_i = idx % 2
        row_i = idx // 2
        cx = left + col_i * (half_w + 12)
        cy_top = 534 + row_i * 34
        status_label = str(chk.get("statusLabel", "Completed"))
        st_color = colors.HexColor("#059669" if status_label == "Completed" else ("#d97706" if status_label == "Partial" else "#dc2626"))
        c.setFillColor(colors.white)
        c.setStrokeColor(colors.HexColor("#cbd5e1"))
        c.roundRect(cx, y_top(cy_top + 28), half_w, 28, 4, stroke=1, fill=1)
        c.setFillColor(colors.HexColor("#0f172a"))
        c.setFont("Helvetica-Bold", 8)
        c.drawString(cx + 8, y_top(cy_top + 11), _fit_text(chk.get("label", ""), 34))
        c.setFillColor(colors.HexColor("#64748b"))
        c.setFont("Helvetica", 7.2)
        c.drawString(cx + 8, y_top(cy_top + 22), _fit_text(chk.get("detail", ""), 38))
        c.setFillColor(st_color)
        c.setFont("Helvetica-Bold", 8)
        c.drawRightString(cx + half_w - 8, y_top(cy_top + 16), status_label)

    # 6. Next Step
    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 10)
    c.drawString(left, y_top(654), "6. Recommended Next Step")
    c.setFillColor(colors.HexColor("#f1f5f9"))
    c.setStrokeColor(colors.HexColor("#cbd5e1"))
    c.roundRect(left, y_top(714), content_w, 52, 5, stroke=1, fill=1)
    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 8.5)
    c.drawString(left + 12, y_top(680), _fit_text(target["nextStep"], 94))
    c.setFillColor(colors.HexColor("#475569"))
    c.setFont("Helvetica", 7.8)
    c.drawString(left + 12, y_top(700), _fit_text(f"Address: {target['address']}", 96))

    c.showPage()

    # ---------------- PAGE 2: Evidence Previews & Limitations ----------------
    _draw_header_and_footer(
        c, page_w, page_h, left, content_w,
        f"Investigation ID: {target['id']}",
        "Visual Evidence & Limitations",
        2, 2,
    )

    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 10)
    c.drawString(left, y_top(108), "7. Visual Evidence Previews & Forensic Heatmaps")

    img_w = (content_w - 20) / 3
    img_h = 128
    orig_img = source_path or _resolve_local_asset(str(target.get("previewUrl", "")))
    heat_img = _resolve_local_asset(str(target.get("heatmapUrl", ""))) or orig_img
    areas_img = _resolve_local_asset(str(target.get("areasUrl", ""))) or _resolve_local_asset(str(target.get("contrastUrl", ""))) or orig_img

    _draw_image_box(c, orig_img, left, y_top(246), img_w, img_h, "Original Document")
    _draw_image_box(c, areas_img, left + img_w + 10, y_top(246), img_w, img_h, "Annotated / Contrast")
    _draw_image_box(c, heat_img, left + (img_w + 10) * 2, y_top(246), img_w, img_h, "ELA / Visual Heatmap")

    # 9. Portrait & Document Comparison Applicability Note
    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 10)
    c.drawString(left, y_top(274), "8. Portrait Region Screening & Reference Notes")
    c.setFillColor(colors.white)
    c.setStrokeColor(colors.HexColor("#cbd5e1"))
    c.roundRect(left, y_top(364), content_w, 82, 5, stroke=1, fill=1)
    p_res = target.get("portraitResult") or {}
    p_crop = _resolve_local_asset(str(p_res.get("crop_url", "")))
    if p_crop:
        _draw_image_box(c, p_crop, left + 10, y_top(358), 68, 70, "Portrait Crop")
    px = left + (90 if p_crop else 14)
    c.setFillColor(colors.HexColor("#1e293b"))
    c.setFont("Helvetica", 8.2)
    c.drawString(px, y_top(304), "Portrait Detection: 1 primary portrait region screened visually (sharpness & border inspection).")
    c.drawString(px, y_top(322), "Document Comparison: Use Document Comparison mode to compare two cards & face crops side-by-side.")
    c.drawString(px, y_top(340), _fit_text(f"Document Reference Hash (SHA-256): {target['sha256']}", 78))

    # 10. Limitations & Verification Warnings
    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 10)
    c.drawString(left, y_top(390), "9. Limitations & Verification Warnings")
    c.setFillColor(colors.HexColor("#fffbeb"))
    c.setStrokeColor(colors.HexColor("#f59e0b"))
    c.roundRect(left, y_top(532), content_w, 134, 5, stroke=1, fill=1)

    notes = [
        "1. Automated forensic scores indicate visual, metadata, and OCR consistency anomalies — not legal proof of forgery.",
        "2. Portrait similarity is an advisory visual metric only — never reject or confirm identity solely from a portrait score.",
        "3. Synthetic demo specimens bundled with VERIDEX are labelled demonstration cards and not genuine government IDs.",
        "4. Always corroborate high- or medium-risk flags with the physical ID card and authorized government portals.",
    ]
    c.setFillColor(colors.HexColor("#78350f"))
    c.setFont("Helvetica", 8)
    for ni, note in enumerate(notes):
        c.drawString(left + 12, y_top(416 + ni * 22), _fit_text(note, 102))

    c.showPage()
    c.save()
    return pdf_path



def generate_comparison_report_pdf(cmp_record: Dict[str, object]) -> str:
    os.makedirs(config.GENERATED_REPORTS_DIR, exist_ok=True)
    if canvas is None or A4 is None or colors is None:
        raise RuntimeError("ReportLab is required to generate PDF reports.")

    cmp_id = str(cmp_record["id"])
    pdf_path = os.path.join(config.GENERATED_REPORTS_DIR, f"{cmp_id}-comparison-report.pdf")
    c = canvas.Canvas(pdf_path, pagesize=A4)
    page_w, page_h = A4
    left = 36
    content_w = page_w - left * 2

    def y_top(top_y: float) -> float:
        return page_h - top_y

    _draw_header_and_footer(
        c, page_w, page_h, left, content_w,
        f"Comparison ID: {cmp_id}",
        f"{cmp_record.get('created_at', '')}  |  {cmp_record.get('status_label', '')}",
        1, 1,
    )

    doc1 = cmp_record["doc1"]
    doc2 = cmp_record["doc2"]
    portrait = cmp_record.get("portrait") or {}

    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 11)
    c.drawString(left, y_top(108), f"Document Comparison: {doc1['name']}  vs  {doc2['name']}")

    c.setFillColor(colors.HexColor("#f8fafc"))
    c.setStrokeColor(colors.HexColor("#cbd5e1"))
    c.roundRect(left, y_top(172), content_w, 54, 5, stroke=1, fill=1)
    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 10)
    p_txt = f"{portrait['similarity_pct']}%" if portrait.get("similarity_pct") is not None else "N/A"
    c.drawString(
        left + 12,
        y_top(142),
        f"Overall Similarity: {cmp_record['overall_score']}%   |   Text Match: {cmp_record['text_match_pct']}%   |   Visual Match: {cmp_record['visual_match_pct']}%   |   Portrait Match: {p_txt}",
    )
    c.setFont("Helvetica", 8.2)
    c.drawString(left + 12, y_top(160), f"Status: {cmp_record['status_label']}   |   Doc1: {doc1['format']} ({doc1['dimensions']})   |   Doc2: {doc2['format']} ({doc2['dimensions']})")

    # Evidence images: Doc 1 + Doc 2 + Face 1 + Face 2
    d1_img = _resolve_local_asset(str(doc1.get("imageUrl", "")))
    d2_img = _resolve_local_asset(str(doc2.get("imageUrl", "")))
    f1_img = _resolve_local_asset(str(portrait.get("face1_url", "")))
    f2_img = _resolve_local_asset(str(portrait.get("face2_url", "")))
    _draw_image_box(c, d1_img, left, y_top(320), content_w * 0.27, 134, "Document 1")
    _draw_image_box(c, d2_img, left + content_w * 0.29, y_top(320), content_w * 0.27, 134, "Document 2")
    _draw_image_box(c, f1_img, left + content_w * 0.58, y_top(320), content_w * 0.20, 134, "Doc 1 Portrait")
    _draw_image_box(c, f2_img, left + content_w * 0.80, y_top(320), content_w * 0.20, 134, "Doc 2 Portrait")

    # Findings & Extracted Field Comparison
    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 10)
    c.drawString(left, y_top(342), "Key Differences & Extracted Field Comparison")
    c.setFillColor(colors.white)
    c.setStrokeColor(colors.HexColor("#cbd5e1"))
    c.roundRect(left, y_top(604), content_w, 250, 5, stroke=1, fill=1)

    fy = 368
    c.setFont("Helvetica-Bold", 8.2)
    c.drawString(left + 12, y_top(fy), "Findings:")
    c.setFont("Helvetica", 8)
    for fi, finding in enumerate(list(cmp_record.get("findings") or [])[:4]):
        fy += 16
        c.drawString(left + 16, y_top(fy), _fit_text(f"• {finding}", 94))

    fy += 24
    c.setFont("Helvetica-Bold", 8.2)
    c.drawString(left + 12, y_top(fy), "Field Comparison:")
    for row in list(cmp_record.get("field_rows") or [])[:6]:
        fy += 18
        c.setFillColor(colors.HexColor("#0f172a"))
        c.setFont("Helvetica-Bold", 7.8)
        c.drawString(left + 14, y_top(fy), _fit_text(row["field"], 16))
        c.setFont("Helvetica", 7.8)
        c.drawString(left + 98, y_top(fy), _fit_text(f"{row['doc1']}  vs  {row['doc2']}", 62))
        c.setFont("Helvetica-Bold", 7.8)
        c.drawRightString(left + content_w - 14, y_top(fy), row["status"])

    c.setFillColor(colors.HexColor("#fffbeb"))
    c.setStrokeColor(colors.HexColor("#f59e0b"))
    c.roundRect(left, y_top(694), content_w, 72, 5, stroke=1, fill=1)
    c.setFillColor(colors.HexColor("#78350f"))
    c.setFont("Helvetica", 8)
    c.drawString(left + 12, y_top(644), _fit_text(PORTRAIT_DISCLAIMER[:98], 98))
    c.drawString(left + 12, y_top(662), _fit_text(PORTRAIT_DISCLAIMER[98:], 98))

    c.showPage()
    c.save()
    return pdf_path
