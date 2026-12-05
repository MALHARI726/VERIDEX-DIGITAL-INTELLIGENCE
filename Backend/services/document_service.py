import json
import os
import sqlite3
from datetime import datetime, timedelta
from typing import Dict, List, Optional

import config


def get_connection() -> sqlite3.Connection:
    os.makedirs(os.path.dirname(config.DATABASE_PATH), exist_ok=True)
    conn = sqlite3.connect(config.DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def ensure_directories_and_db() -> None:
    for path in (
        config.UPLOAD_DOCUMENTS_DIR,
        config.UPLOAD_TEMP_DIR,
        config.DERIVED_PREVIEWS_DIR,
        config.DERIVED_HEATMAPS_DIR,
        config.DERIVED_ANNOTATED_DIR,
        config.DEMO_GENUINE_DIR,
        config.DEMO_TAMPERED_DIR,
        config.DEMO_SAMPLE_DIR,
        config.GENERATED_REPORTS_DIR,
    ):
        os.makedirs(path, exist_ok=True)

    with get_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS verification_reports (
                id TEXT PRIMARY KEY,
                sequence INTEGER NOT NULL,
                document_name TEXT NOT NULL,
                subject_name TEXT NOT NULL,
                dob TEXT NOT NULL,
                gender TEXT NOT NULL,
                document_type TEXT NOT NULL,
                document_number TEXT NOT NULL,
                address TEXT NOT NULL,
                issuing_authority TEXT NOT NULL,
                channel TEXT NOT NULL,
                risk_level TEXT NOT NULL,
                risk_score INTEGER NOT NULL,
                status TEXT NOT NULL,
                days_ago INTEGER NOT NULL DEFAULT 0,
                time_of_day TEXT NOT NULL,
                duration_sec TEXT NOT NULL,
                clarity_pct TEXT NOT NULL,
                file_format TEXT NOT NULL,
                file_size_label TEXT NOT NULL,
                dimensions TEXT NOT NULL,
                exif_modified TEXT NOT NULL,
                app_device TEXT NOT NULL,
                sharpness TEXT NOT NULL,
                noise_level TEXT NOT NULL,
                flagged_areas INTEGER NOT NULL,
                template_kind TEXT NOT NULL,
                tampered INTEGER NOT NULL DEFAULT 0,
                glare_warning INTEGER NOT NULL DEFAULT 0,
                raw_text TEXT NOT NULL,
                sha256 TEXT NOT NULL,
                summary TEXT NOT NULL,
                next_step TEXT NOT NULL,
                warnings_json TEXT NOT NULL,
                recommendations_json TEXT NOT NULL,
                checks_json TEXT NOT NULL
            )
            """
        )
        count = conn.execute("SELECT COUNT(*) FROM verification_reports").fetchone()[0]
        stale = conn.execute(
            "SELECT COUNT(*) FROM verification_reports WHERE sequence <= 10 AND issuing_authority LIKE '%Demo%'"
        ).fetchone()[0]
        if count == 0 or stale > 0:
            conn.execute("DELETE FROM verification_reports WHERE sequence <= 10")
            _seed_demo_records(conn)
        conn.commit()


def _seed_demo_records(conn: sqlite3.Connection) -> None:
    """Seed exactly 10 realistic identity cases: 2 High, 4 Medium, 4 Low risk."""
    now = datetime.now()
    seed_rows = [
        (10, "demo_aadhaar_clean.png", "Rohan Sharma", "22/04/1994", "Male", "Aadhaar Card", "5914  3028  7741", "Flat 302, Shanti Residency, 100 Feet Rd, Indiranagar, Bengaluru, Karnataka 560038", "Unique Identification Authority of India (UIDAI)", "KYC", "Low", 8, "Verified", 0, "17:20:38", "4.12 sec", "96.4%", "PNG", "248.2 KB", "1024 x 640 px", "Created: 2026:11:20 09:14:22 | Original Capture", "Canon CanoScan LiDE 400 · 300 DPI", "3410.18", "1.8", 0, "aadhaar", 0, 0, "Rajesh Sharma"),
        (9, "sample_voter_details_edited.jpg", "Vikram Patel", "11/09/1988", "Male", "Voter ID", "XLP4829104", "22, Gulmohar Park, CG Road, Navrangpura, Ahmedabad, Gujarat 380009", "Election Commission of India", "Forensic", "High", 86, "Flagged", 0, "17:16:23", "6.84 sec", "74.2%", "JPEG", "164.7 KB", "960 x 600 px", "Created: Not available | Modified: 2026:11:19 19:08:44", "Editing app detected: GIMP 2.10.36 (Linux)", "1980.40", "14.6", 3, "voter", 1, 0, "Harish Patel"),
        (8, "sample_pan_tampered.jpg", "Neha Kulkarni", "03/12/1991", "Female", "PAN Card", "BTPPK9412M", "14/2, Prabhat Lane, Paud Road, Kothrud, Pune, Maharashtra 411038", "Income Tax Department, Govt. of India", "Forensic", "High", 91, "Flagged", 0, "17:16:17", "7.12 sec", "69.8%", "JPEG", "142.1 KB", "940 x 590 px", "Created: Not available | Stripped EXIF", "Editing app detected: Adobe Photoshop 24.0 (Windows)", "1842.10", "16.2", 2, "pan", 1, 0, "Suresh Kulkarni"),
        (7, "sample_pan_recompressed.jpg", "Siddharth Rao", "19/06/1995", "Male", "PAN Card", "CYGPR2841K", "Plot 18, Road No. 12, Banjara Hills, Hyderabad, Telangana 500034", "Income Tax Department, Govt. of India", "Forensic", "Medium", 34, "Manual Review", 0, "17:16:10", "5.44 sec", "72.6%", "JPEG", "88.4 KB", "880 x 550 px", "Modified: 2026:11:17 11:40:12 · Re-compressed", "WhatsApp Image Export · Q74", "2110.50", "6.8", 1, "pan", 0, 1, "Venkat Rao"),
        (6, "sample_dl_face_swapped.jpg", "Karan Malhotra", "08/01/1992", "Male", "Driving Licence", "MH02-2019004821", "701, Pali Hill View, Bandra West, Mumbai, Maharashtra 400050", "Motor Vehicles Dept, Maharashtra", "Forensic", "Medium", 49, "Manual Review", 0, "17:16:04", "6.18 sec", "78.9%", "JPEG", "154.0 KB", "980 x 610 px", "Modified: 2026:11:16 16:05:31 · Cropped frame", "Apple iPhone 14 · Cropped Capture", "2415.70", "7.4", 1, "dl", 0, 1, "Sanjay Malhotra"),
        (5, "demo_aadhaar_edited.jpg", "Aarav Mehta", "15/08/1999", "Male", "Aadhaar Card", "4829  6104  9999", "B-404, Sea Breeze Apts, MG Road, Fort, Mumbai, Maharashtra 400001", "Unique Identification Authority of India (UIDAI)", "Forensic", "Medium", 28, "Manual Review", 0, "17:15:57", "6.56 sec", "61.4%", "JPEG", "130.4 KB", "920 x 580 px", "Created: Not available | Modified: 2026:11:18 14:22:09", "Editing app detected: Adobe Photoshop 24.0 (Windows)", "2664.22", "5.9", 0, "aadhaar", 0, 1, "Deepak Mehta"),
        (4, "sample_aadhaar_glare.jpg", "Priya Nair", "29/11/1996", "Female", "Aadhaar Card", "7340  1182  6503", "House 19/412, Sahodara Rd, Vyttila, Kochi, Kerala 682019", "Unique Identification Authority of India (UIDAI)", "KYC", "Medium", 41, "Manual Review", 1, "15:42:19", "5.05 sec", "71.0%", "JPEG", "198.5 KB", "1000 x 625 px", "Captured: 2026:11:21 15:40:08", "Samsung Galaxy S24 · Flash Glare", "2190.10", "4.6", 1, "aadhaar", 0, 1, "Krishnan Nair"),
        (3, "demo_pan_verified.png", "Ananya Verma", "04/03/1993", "Female", "PAN Card", "AKWPV7291D", "3/118, Vibhuti Khand, Gomti Nagar, Lucknow, Uttar Pradesh 226010", "Income Tax Department, Govt. of India", "KYC", "Low", 11, "Verified", 1, "14:18:02", "3.92 sec", "94.8%", "PNG", "215.3 KB", "1024 x 640 px", "Created: 2026:11:20 14:12:55 | Original Scan", "HP ScanJet Pro 2600 · 300 DPI", "3288.45", "2.1", 0, "pan", 0, 0, "Alok Verma"),
        (2, "demo_dl_verified.png", "Arjun Deshmukh", "17/07/1990", "Male", "Driving Licence", "KA01-2021009384", "45, 4th Block, Koramangala, Bengaluru, Karnataka 560034", "Transport Department, Karnataka", "KYC", "Low", 14, "Verified", 2, "11:30:45", "4.40 sec", "92.1%", "PNG", "234.0 KB", "1024 x 640 px", "Created: 2026:11:19 11:28:10 | Original Capture", "Epson WorkForce DS-530 · Clean", "3105.60", "2.4", 0, "dl", 0, 0, "Prakash Deshmukh"),
        (1, "demo_voter_clean.png", "Meera Iyer", "12/10/1997", "Female", "Voter ID", "TNK3920185", "12, Gandhi Nagar 2nd Main Rd, Adyar, Chennai, Tamil Nadu 600020", "Election Commission of India", "KYC", "Low", 9, "Verified", 2, "10:05:12", "3.78 sec", "95.2%", "PNG", "209.6 KB", "1024 x 640 px", "Created: 2026:11:18 10:01:33 | Original Scan", "Canon CanoScan LiDE 400 · Clean", "3340.12", "1.9", 0, "voter", 0, 0, "Subramanian Iyer"),
    ]

    for row in seed_rows:
        seq = row[0]
        days_ago = row[13]
        dt = now - timedelta(days=days_ago)
        rep_id = f"VRX-{dt.strftime('%Y%m%d')}-{seq:03d}"
        risk_level = row[10]
        score = row[11]
        father_name = row[28]
        kind = row[25]
        if kind == "aadhaar":
            raw_text = (
                f"GOVERNMENT OF INDIA\nUNIQUE IDENTIFICATION AUTHORITY OF INDIA\n"
                f"Name: {row[2]}\nDOB: {row[3]}\nGender: {row[4]}\n"
                f"Address: {row[7]}\n{row[6]}\nMera Aadhaar, Meri Pehchaan"
            )
        elif kind == "pan":
            raw_text = (
                f"INCOME TAX DEPARTMENT · GOVT. OF INDIA\nPermanent Account Number Card\n"
                f"Permanent Account Number: {row[6]}\nName: {row[2]}\n"
                f"Father's Name: {father_name}\nDate of Birth: {row[3]}"
            )
        elif kind == "voter":
            raw_text = (
                f"ELECTION COMMISSION OF INDIA\nElector Photo Identity Card\n"
                f"EPIC No: {row[6]}\nElector's Name: {row[2]}\n"
                f"Father's Name: {father_name}\nGender: {row[4]} | DOB: {row[3]}\nAddress: {row[7]}"
            )
        else:
            raw_text = (
                f"INDIAN UNION DRIVING LICENCE\n{row[8]}\n"
                f"DL No: {row[6]}\nName: {row[2]}\nS/D/W of: {father_name}\n"
                f"DOB: {row[3]} | Class: MCWG, LMV\nAddress: {row[7]}"
            )
        summary = (
            f"Combined check scored {score}/100. "
            + ("Critical tampering signals detected across text/metadata layers." if risk_level == "High" else "Review highlighted areas and file details carefully." if risk_level == "Medium" else "Passed all automated document authenticity checks cleanly.")
        )
        next_step = (
            "Escalate for manual rejection or original physical ID verification."
            if risk_level == "High"
            else "Match the name, date of birth, and ID number against the physical card or official government portal."
            if risk_level == "Medium"
            else "Cleared for onboarding approval."
        )
        warnings = [] if risk_level == "Low" else [{"level": risk_level, "title": "Forensic inspection note", "detail": summary}]
        recs = [next_step]
        checks = [
            {"label": "Upload & Preprocessing", "passed": True, "statusLabel": "Completed", "detail": "Frame decoded"},
            {"label": "OCR Extraction", "passed": True, "statusLabel": "Completed", "detail": f"Clarity {row[16]}"},
            {"label": "Document Consistency", "passed": risk_level != "High", "statusLabel": "Flagged" if risk_level == "High" else "Completed", "detail": "Format screened"},
            {"label": "Visual Integrity", "passed": risk_level == "Low", "statusLabel": "Flagged" if risk_level == "High" else "Partial" if risk_level == "Medium" else "Completed", "detail": "Pixel noise scanned"},
            {"label": "Preliminary Portrait Forensics", "passed": risk_level == "Low", "statusLabel": "Completed" if risk_level == "Low" else "Partial", "detail": "1 face photo detected"},
            {"label": "Metadata Forensics", "passed": risk_level != "High", "statusLabel": "Flagged" if risk_level == "High" else "Completed", "detail": row[21]},
        ]
        conn.execute(
            """
            INSERT INTO verification_reports VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            """,
            (
                rep_id, row[0], row[1], row[2], row[3], row[4], row[5], row[6], row[7], row[8],
                row[9], row[10], row[11], row[12], row[13], row[14], row[15], row[16], row[17], row[18],
                row[19], row[20], row[21], row[22], row[23], row[24], row[25], row[26], row[27],
                raw_text,
                "sha256-seeded-demo-digest",
                summary,
                next_step,
                json.dumps(warnings),
                json.dumps(recs),
                json.dumps(checks),
            ),
        )


def list_reports(risk_filter: Optional[str] = None, query: Optional[str] = None) -> List[Dict[str, object]]:
    ensure_directories_and_db()
    now = datetime.now()
    with get_connection() as conn:
        rows = conn.execute("SELECT * FROM verification_reports ORDER BY days_ago ASC, sequence DESC").fetchall()

    results: List[Dict[str, object]] = []
    for r in rows:
        dt = now - timedelta(days=int(r["days_ago"]))
        dynamic_id = f"VRX-{dt.strftime('%Y%m%d')}-{int(r['sequence']):03d}" if int(r["sequence"]) <= 10 else r["id"]
        item = {
            "id": dynamic_id,
            "sequence": r["sequence"],
            "documentName": r["document_name"],
            "subjectName": r["subject_name"],
            "dob": r["dob"],
            "gender": r["gender"],
            "documentType": r["document_type"],
            "documentNumber": r["document_number"],
            "address": r["address"],
            "issuingAuthority": r["issuing_authority"],
            "channel": r["channel"],
            "riskLevel": r["risk_level"],
            "riskScore": r["risk_score"],
            "status": r["status"],
            "daysAgo": r["days_ago"],
            "dateIso": dt.strftime("%Y-%m-%d"),
            "timeOfDay": r["time_of_day"],
            "durationSec": r["duration_sec"],
            "clarityPct": r["clarity_pct"],
            "fileFormat": r["file_format"],
            "fileSizeLabel": r["file_size_label"],
            "dimensions": r["dimensions"],
            "exifModified": r["exif_modified"],
            "appDevice": r["app_device"],
            "sharpness": r["sharpness"],
            "noiseLevel": r["noise_level"],
            "flaggedAreas": r["flagged_areas"],
            "templateKind": r["template_kind"],
            "tampered": bool(r["tampered"]),
            "glareWarning": bool(r["glare_warning"]),
            "rawText": r["raw_text"],
            "sha256": r["sha256"],
            "summary": r["summary"],
            "nextStep": r["next_step"],
            "warnings": json.loads(r["warnings_json"]),
            "recommendations": json.loads(r["recommendations_json"]),
            "checks": json.loads(r["checks_json"]),
        }
        if risk_filter and risk_filter != "All" and item["riskLevel"] != risk_filter:
            continue
        if query:
            q = query.lower()
            if q not in item["documentName"].lower() and q not in item["id"].lower() and q not in item["subjectName"].lower():
                continue
        results.append(item)
    return results


def save_report(record: Dict[str, object]) -> Dict[str, object]:
    ensure_directories_and_db()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO verification_reports VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            """,
            (
                record["id"], record["sequence"], record["documentName"], record["subjectName"],
                record["dob"], record["gender"], record["documentType"], record["documentNumber"],
                record["address"], record["issuingAuthority"], record["channel"], record["riskLevel"],
                record["riskScore"], record["status"], record.get("daysAgo", 0), record["timeOfDay"],
                record["durationSec"], record["clarityPct"], record["fileFormat"], record["fileSizeLabel"],
                record["dimensions"], record["exifModified"], record["appDevice"], record["sharpness"],
                record["noiseLevel"], record["flaggedAreas"], record["templateKind"],
                1 if record.get("tampered") else 0, 1 if record.get("glareWarning") else 0,
                record["rawText"], record["sha256"], record["summary"], record["nextStep"],
                json.dumps(record.get("warnings", [])),
                json.dumps(record.get("recommendations", [])),
                json.dumps(record.get("checks", [])),
            ),
        )
        conn.commit()
    return record
