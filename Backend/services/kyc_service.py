import hashlib
import os
from datetime import datetime
from typing import Dict, List

from backend.forensics.ocr import extract_document_text
from backend.forensics.tampering_detection import evaluate_tampering_risk


def get_kyc_demo_cases() -> List[Dict[str, object]]:
    return [
        {
            "id": "kyc-demo-high",
            "caseCode": "KYC-DEMO-HIGH",
            "riskLevel": "High",
            "riskScore": 91,
            "status": "Flagged",
            "fileName": "sample_pan_tampered.jpg",
            "fileSizeLabel": "142.1 KB",
            "dimensions": "940 x 590 px",
            "subjectName": "Neha Kulkarni",
            "dob": "03/12/1991",
            "gender": "Female",
            "address": "14/2, Prabhat Lane, Paud Road, Kothrud, Pune, Maharashtra 411038",
            "documentType": "PAN Card",
            "documentNumber": "BTPPK9412M",
            "issuingAuthority": "Income Tax Department, Govt. of India",
            "templateKind": "pan",
            "tampered": True,
            "clarityPct": "69.8%",
            "summary": "High-risk KYC alert: Cloned background noise detected behind PAN identifier.",
        },
        {
            "id": "kyc-demo-medium",
            "caseCode": "KYC-DEMO-MED",
            "riskLevel": "Medium",
            "riskScore": 28,
            "status": "Manual Review",
            "fileName": "demo_aadhaar_edited.jpg",
            "fileSizeLabel": "130.4 KB",
            "dimensions": "920 x 580 px",
            "subjectName": "Aarav Mehta",
            "dob": "15/08/1999",
            "gender": "Male",
            "address": "B-404, Sea Breeze Apts, MG Road, Fort, Mumbai, Maharashtra 400001",
            "documentType": "Aadhaar Card",
            "documentNumber": "4829  6104  9999",
            "issuingAuthority": "Unique Identification Authority of India (UIDAI)",
            "templateKind": "aadhaar",
            "glareWarning": True,
            "clarityPct": "61.4%",
            "summary": "Medium-risk review required: Identity fields extracted cleanly, metadata shows editor signature.",
        },
        {
            "id": "kyc-demo-low",
            "caseCode": "KYC-DEMO-LOW",
            "riskLevel": "Low",
            "riskScore": 8,
            "status": "Verified",
            "fileName": "demo_aadhaar_clean.png",
            "fileSizeLabel": "248.2 KB",
            "dimensions": "1024 x 640 px",
            "subjectName": "Rohan Sharma",
            "dob": "22/04/1994",
            "gender": "Male",
            "address": "Flat 302, Shanti Residency, 100 Feet Rd, Indiranagar, Bengaluru, Karnataka 560038",
            "documentType": "Aadhaar Card",
            "documentNumber": "5914  3028  7741",
            "issuingAuthority": "Unique Identification Authority of India (UIDAI)",
            "templateKind": "aadhaar",
            "clarityPct": "96.4%",
            "summary": "Verified low-risk KYC submission with clean metadata and valid ID syntax.",
        },
    ]


def validate_kyc_upload(file_path: str, filename: str) -> Dict[str, object]:
    with open(file_path, "rb") as f:
        sha256 = hashlib.sha256(f.read()).hexdigest()

    ocr_data = extract_document_text(file_path, filename)
    risk = evaluate_tampering_risk(
        filename=filename,
        width=960,
        height=600,
        flagged_areas=0,
        editor_detected=False,
        metadata_warnings=[],
    )
    now = datetime.now()
    return {
        "fileName": filename,
        "sha256": sha256,
        "validatedAt": now.strftime("%Y-%m-%d %H:%M:%S"),
        "documentType": ocr_data["document_type"],
        "documentNumber": ocr_data["document_number"],
        "dob": ocr_data["dob"],
        "clarityPct": ocr_data["clarity_pct"],
        "riskLevel": risk["risk_level"],
        "riskScore": risk["risk_score"],
        "status": risk["status"],
        "sizeBytes": os.path.getsize(file_path),
    }
