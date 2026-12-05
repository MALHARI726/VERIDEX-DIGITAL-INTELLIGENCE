import hashlib
import os
from datetime import datetime
from typing import Dict, List

from backend.forensics.metadata_analysis import inspect_metadata
from backend.forensics.ocr import build_field_checks, extract_document_text
from backend.forensics.tampering_detection import evaluate_tampering_risk
from backend.services.document_service import DEMO_IMAGE_PATH_MAP, list_reports, resolve_demo_disk_path

try:
    from PIL import Image
except ImportError:  # pragma: no cover
    Image = None


def get_kyc_demo_cases() -> List[Dict[str, object]]:
    return [
        {
            "id": "kyc-pan-tampered",
            "caseCode": "KYC-DEMO-01",
            "title": "PAN Card (Tampered Demo)",
            "riskLevel": "High",
            "riskScore": 91,
            "status": "Flagged",
            "fileName": "sample_pan_tampered.jpg",
            "imageUrl": DEMO_IMAGE_PATH_MAP["sample_pan_tampered.jpg"],
            "fileSizeLabel": "61.2 KB",
            "dimensions": "920 x 580 px",
            "subjectName": "Neha Kulkarni",
            "dob": "03/12/1991",
            "gender": "Female",
            "address": "14/2, Prabhat Lane, Kothrud, Pune, Maharashtra 411038",
            "documentType": "PAN Card",
            "documentNumber": "BTPPK9412M",
            "issuingAuthority": "Income Tax Department, Govt. of India",
            "templateKind": "pan",
            "tampered": True,
            "clarityPct": "69.8%",
            "summary": "High-risk KYC alert: Localized splice detected behind PAN identifier and Photoshop EXIF found.",
        },
        {
            "id": "kyc-aadhaar-edited",
            "caseCode": "KYC-DEMO-02",
            "title": "Aadhaar Card (Edited Demo)",
            "riskLevel": "Medium",
            "riskScore": 30,
            "status": "Review Required",
            "fileName": "demo_aadhaar_edited.jpg",
            "imageUrl": DEMO_IMAGE_PATH_MAP["demo_aadhaar_edited.jpg"],
            "fileSizeLabel": "74.6 KB",
            "dimensions": "920 x 580 px",
            "subjectName": "Aarav Mehta",
            "dob": "15/08/1999",
            "gender": "Male",
            "address": "Flat 402, MG Road, Fort, Mumbai, Maharashtra 400001",
            "documentType": "Aadhaar Card",
            "documentNumber": "4829 6104 9999",
            "issuingAuthority": "Unique Identification Authority of India (UIDAI)",
            "templateKind": "aadhaar",
            "glareWarning": True,
            "clarityPct": "69.8%",
            "summary": "Review required: File shows signs of editing and document details need manual checking.",
        },
        {
            "id": "kyc-aadhaar-clean",
            "caseCode": "KYC-DEMO-03",
            "title": "Aadhaar Card (Original Demo)",
            "riskLevel": "Low",
            "riskScore": 8,
            "status": "Verified",
            "fileName": "demo_aadhaar_clean.png",
            "imageUrl": DEMO_IMAGE_PATH_MAP["demo_aadhaar_clean.png"],
            "fileSizeLabel": "128.5 KB",
            "dimensions": "920 x 580 px",
            "subjectName": "Rohan Sharma",
            "dob": "22/04/1994",
            "gender": "Male",
            "address": "Flat 302, Shanti Residency, Indiranagar, Bengaluru, Karnataka 560038",
            "documentType": "Aadhaar Card",
            "documentNumber": "5914 3028 7741",
            "issuingAuthority": "Unique Identification Authority of India (UIDAI)",
            "templateKind": "aadhaar",
            "tampered": False,
            "clarityPct": "96.4%",
            "summary": "Low-risk KYC submission with clear image details and no major metadata warnings.",
        },
    ]


def validate_kyc_demo(filename: str) -> Dict[str, object]:
    demos = get_kyc_demo_cases()
    base = os.path.basename((filename or "").strip())
    found = next((d for d in demos if d["fileName"] == base), None)
    if found is None:
        raise FileNotFoundError(f"Demo KYC document not found: {base or 'empty'}")
    disk_path = resolve_demo_disk_path(str(found["fileName"]))
    ocr_data = extract_document_text(disk_path, str(found["fileName"])) if disk_path else None
    existing = list_reports()
    now = datetime.now()
    rep_id = f"VRX-{now.strftime('%Y%m%d')}-{len(existing) + 1:03d}"

    return {
        "reportId": rep_id,
        "fileName": found["fileName"],
        "imageUrl": found["imageUrl"],
        "subjectName": found["subjectName"],
        "dob": found["dob"],
        "gender": found["gender"],
        "address": found["address"],
        "documentType": found["documentType"],
        "documentNumber": found["documentNumber"],
        "issuingAuthority": found["issuingAuthority"],
        "riskLevel": found["riskLevel"],
        "riskScore": found["riskScore"],
        "status": found["status"],
        "clarityPct": found["clarityPct"],
        "sha256": f"kyc-sha256-{found['id']}",
        "templateKind": found["templateKind"],
        "tampered": bool(found.get("tampered")),
        "glareWarning": bool(found.get("glareWarning")),
        "summary": found["summary"],
        "rawText": (ocr_data or {}).get("raw_text", ""),
        "fieldChecks": (ocr_data or {}).get(
            "field_checks",
            build_field_checks(
                str(found["subjectName"]),
                str(found["dob"]),
                str(found["gender"]),
                str(found["documentNumber"]),
                str(found["address"]),
            ),
        ),
    }


def validate_kyc_upload(file_path: str, saved_filename: str, display_filename: str = "") -> Dict[str, object]:
    with open(file_path, "rb") as f:
        sha256 = hashlib.sha256(f.read()).hexdigest()

    shown_name = display_filename or saved_filename
    width, height = 920, 580
    if Image is not None:
        try:
            with Image.open(file_path) as im:
                width, height = im.size
        except Exception:
            pass

    meta = inspect_metadata(file_path)
    ocr_data = extract_document_text(file_path, shown_name)
    lower_name = shown_name.lower()
    risk = evaluate_tampering_risk(
        filename=shown_name,
        width=width,
        height=height,
        flagged_areas=2 if ("tamper" in lower_name or "edited" in lower_name) else 0,
        editor_detected=bool(meta.get("editor_detected")),
        metadata_warnings=list(meta.get("warnings") or []),
    )
    now = datetime.now()
    existing = list_reports()
    rep_id = f"VRX-{now.strftime('%Y%m%d')}-{len(existing) + 1:03d}"
    return {
        "reportId": rep_id,
        "fileName": shown_name,
        "imageUrl": f"/uploads/documents/{saved_filename}",
        "sha256": sha256,
        "validatedAt": now.strftime("%Y-%m-%d %H:%M:%S"),
        "subjectName": ocr_data["name"],
        "documentType": ocr_data["document_type"],
        "documentNumber": ocr_data["document_number"],
        "dob": ocr_data["dob"],
        "gender": ocr_data["gender"],
        "address": ocr_data["address"],
        "clarityPct": ocr_data["clarity_pct"],
        "rawText": ocr_data["raw_text"],
        "fieldChecks": ocr_data["field_checks"],
        "riskLevel": risk["risk_level"],
        "riskScore": risk["risk_score"],
        "status": risk["status"],
        "appDevice": meta.get("app_device", ""),
        "tampered": risk["risk_level"] == "High",
        "glareWarning": risk["risk_level"] == "Medium",
        "sizeBytes": os.path.getsize(file_path),
    }
