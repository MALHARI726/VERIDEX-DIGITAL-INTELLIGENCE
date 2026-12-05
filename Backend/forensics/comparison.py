import os
from difflib import SequenceMatcher
from typing import Dict, List

try:
    import numpy as np
    from PIL import Image
except ImportError:  # pragma: no cover
    np = None
    Image = None

from backend.forensics.ocr import extract_document_text
from backend.forensics.portrait_analysis import compare_portraits


def compare_documents(
    doc1_path: str,
    doc1_name: str,
    doc2_path: str,
    doc2_name: str,
    cmp_id: str,
    diff_out_dir: str,
    portrait_out_dir: str,
) -> Dict[str, object]:
    """Compare two identity documents across OCR fields, visual structure, and portraits."""
    os.makedirs(diff_out_dir, exist_ok=True)
    os.makedirs(portrait_out_dir, exist_ok=True)

    ocr1 = extract_document_text(doc1_path, doc1_name)
    ocr2 = extract_document_text(doc2_path, doc2_name)

    meta1 = _inspect_basic_image(doc1_path)
    meta2 = _inspect_basic_image(doc2_path)

    # 1. Field-by-field OCR comparison
    field_specs = [
        ("Document Type", str(ocr1["document_type"]), str(ocr2["document_type"])),
        ("Name", str(ocr1["name"]), str(ocr2["name"])),
        ("Date of Birth", str(ocr1["dob"]), str(ocr2["dob"])),
        ("Gender", str(ocr1["gender"]), str(ocr2["gender"])),
        ("ID Number", str(ocr1["document_number"]), str(ocr2["document_number"])),
        ("Address", str(ocr1["address"]), str(ocr2["address"])),
    ]
    field_rows: List[Dict[str, str]] = []
    matched_fields = 0
    compared_fields = 0
    findings: List[str] = []

    for label, v1, v2 in field_specs:
        n1 = _norm(v1)
        n2 = _norm(v2)
        is_identity_field = label != "Document Type"
        if (not n1 or n1 == "notdetected") and (not n2 or n2 == "notdetected"):
            st = "Missing"
        elif not n1 or n1 == "notdetected" or not n2 or n2 == "notdetected":
            st = "Missing"
            if is_identity_field:
                compared_fields += 1
            findings.append(f"{label} is missing in one of the two documents.")
        elif n1 == n2:
            st = "Match"
            if is_identity_field:
                compared_fields += 1
                matched_fields += 1
        else:
            st = "Mismatch"
            if is_identity_field:
                compared_fields += 1
            findings.append(f"{label} differs: '{v1}' vs '{v2}'.")
        field_rows.append({"field": label, "doc1": v1, "doc2": v2, "status": st})

    raw_ratio = SequenceMatcher(None, str(ocr1["raw_text"]).lower(), str(ocr2["raw_text"]).lower()).ratio() * 100.0
    field_ratio = (matched_fields / max(compared_fields, 1)) * 100.0
    text_match_pct = round(0.65 * field_ratio + 0.35 * raw_ratio, 1)

    # 2. Pixel-level visual comparison
    visual_match_pct, altered_zones = _compute_visual_diff(doc1_path, doc2_path)

    if meta1["format"] != meta2["format"]:
        findings.append(f"File format differs: {meta1['format']} vs {meta2['format']}.")
    if meta1["dimensions"] != meta2["dimensions"]:
        findings.append(f"Image dimensions differ: {meta1['dimensions']} vs {meta2['dimensions']}.")

    # 3. Portrait comparison
    face1_path = os.path.join(portrait_out_dir, f"{cmp_id}_face1.jpg")
    face2_path = os.path.join(portrait_out_dir, f"{cmp_id}_face2.jpg")
    portrait_res = compare_portraits(doc1_path, doc2_path, face1_path, face2_path)
    if portrait_res["supported"] and portrait_res["flag_replacement"]:
        findings.insert(0, str(portrait_res["summary"]))
    elif not portrait_res["supported"]:
        findings.append(str(portrait_res["summary"]))

    if altered_zones:
        findings.append(f"Pixel comparison flagged {altered_zones} high-divergence region(s) between the cards.")

    if not findings:
        findings.append("Both documents match closely across extracted text, dimensions, and portrait structure.")

    # 4. Overall composite score
    if portrait_res["supported"] and portrait_res["similarity_pct"] is not None:
        overall_score = round(0.40 * text_match_pct + 0.30 * visual_match_pct + 0.30 * float(portrait_res["similarity_pct"]))
    else:
        overall_score = round(0.55 * text_match_pct + 0.45 * visual_match_pct)

    name_row = next((r for r in field_rows if r["field"] == "Name"), None)
    id_row = next((r for r in field_rows if r["field"] == "ID Number"), None)
    if name_row and id_row and name_row["status"] == "Mismatch" and id_row["status"] == "Mismatch":
        overall_score = min(overall_score, 42)
    elif portrait_res.get("flag_replacement") and overall_score >= 85:
        overall_score = 76

    if overall_score >= 85 and not portrait_res.get("flag_replacement"):
        status_label = "Consistent Pair"
    elif overall_score >= 55:
        status_label = "Moderate Differences"
    else:
        status_label = "Major Mismatch"

    return {
        "id": cmp_id,
        "doc1": {
            "name": doc1_name,
            "format": meta1["format"],
            "dimensions": meta1["dimensions"],
            "sizeLabel": meta1["size_label"],
            "ocr": ocr1,
        },
        "doc2": {
            "name": doc2_name,
            "format": meta2["format"],
            "dimensions": meta2["dimensions"],
            "sizeLabel": meta2["size_label"],
            "ocr": ocr2,
        },
        "overall_score": overall_score,
        "text_match_pct": text_match_pct,
        "visual_match_pct": visual_match_pct,
        "portrait": portrait_res,
        "status_label": status_label,
        "findings": findings,
        "field_rows": field_rows,
        "altered_zones": altered_zones,
    }


def _norm(val: str) -> str:
    return "".join(ch for ch in val.lower() if ch.isalnum())


def _inspect_basic_image(path: str) -> Dict[str, str]:
    size_bytes = os.path.getsize(path)
    size_label = f"{size_bytes / 1024:.1f} KB" if size_bytes < 1024 * 1024 else f"{size_bytes / (1024 * 1024):.2f} MB"
    fmt = os.path.splitext(path)[1].lstrip(".").upper() or "JPEG"
    dims = "920 x 580"
    if Image is not None:
        try:
            with Image.open(path) as im:
                fmt = (im.format or fmt).upper()
                dims = f"{im.width} x {im.height}"
        except Exception:
            pass
    return {"format": fmt, "dimensions": dims, "size_label": size_label}


def _compute_visual_diff(doc1_path: str, doc2_path: str) -> tuple[float, int]:
    if np is None or Image is None:
        return 85.0, 0
    try:
        with Image.open(doc1_path) as im1, Image.open(doc2_path) as im2:
            target_size = (920, 580)
            a1 = np.asarray(im1.convert("RGB").resize(target_size), dtype=np.float32)
            a2 = np.asarray(im2.convert("RGB").resize(target_size), dtype=np.float32)

            diff = np.mean(np.abs(a1 - a2), axis=2)  # 0..255
            mae = float(np.mean(diff))
            visual_match = round(max(0.0, min(100.0, 100.0 - (mae / 128.0) * 100.0)), 1)

            # Count coarse 4x6 grid cells with strong pixel divergence
            grid_h, grid_w = 4, 6
            cell_h, cell_w = target_size[1] // grid_h, target_size[0] // grid_w
            altered_zones = 0
            for gy in range(grid_h):
                for gx in range(grid_w):
                    patch = diff[gy * cell_h:(gy + 1) * cell_h, gx * cell_w:(gx + 1) * cell_w]
                    if float(np.mean(patch)) > 22.0:
                        altered_zones += 1
            return visual_match, altered_zones
    except Exception:
        return 85.0, 0
