import os
from datetime import datetime
from typing import Dict, List

import config
from backend.forensics.comparison import compare_documents
from backend.services.document_service import (
    DEMO_IMAGE_PATH_MAP,
    list_comparisons,
    resolve_demo_disk_path,
    save_comparison,
)


def get_comparison_demo_pairs() -> List[Dict[str, object]]:
    return [
        {
            "id": "cmp-aadhaar-mismatch",
            "title": "Aadhaar Clean vs Edited Aadhaar",
            "subtitle": "Different holder name, DOB, UID & address (Major Mismatch)",
            "badge": "High Risk",
            "riskLevel": "High",
            "doc1File": "demo_aadhaar_clean.png",
            "doc2File": "demo_aadhaar_edited.jpg",
            "doc1Url": DEMO_IMAGE_PATH_MAP["demo_aadhaar_clean.png"],
            "doc2Url": DEMO_IMAGE_PATH_MAP["demo_aadhaar_edited.jpg"],
        },
        {
            "id": "cmp-dl-face-swap",
            "title": "Driving Licence vs Face-Swapped DL",
            "subtitle": "Same DL text details, swapped portrait photo",
            "badge": "Medium Risk",
            "riskLevel": "Medium",
            "doc1File": "demo_driving_licence.png",
            "doc2File": "sample_dl_face_swapped.jpg",
            "doc1Url": DEMO_IMAGE_PATH_MAP["demo_driving_licence.png"],
            "doc2Url": DEMO_IMAGE_PATH_MAP["sample_dl_face_swapped.jpg"],
        },
        {
            "id": "cmp-aadhaar-clean",
            "title": "Aadhaar Genuine Consistency Check",
            "subtitle": "Identical clean Aadhaar card reference comparison",
            "badge": "Low Risk",
            "riskLevel": "Low",
            "doc1File": "demo_aadhaar_clean.png",
            "doc2File": "demo_aadhaar_clean.png",
            "doc1Url": DEMO_IMAGE_PATH_MAP["demo_aadhaar_clean.png"],
            "doc2Url": DEMO_IMAGE_PATH_MAP["demo_aadhaar_clean.png"],
        },
    ]


def run_comparison_job(
    doc1_path: str,
    doc1_name: str,
    doc1_url: str,
    doc2_path: str,
    doc2_name: str,
    doc2_url: str,
) -> Dict[str, object]:
    now = datetime.now()
    existing = list_comparisons()
    cmp_id = f"CMP-{now.strftime('%Y%m%d')}-{len(existing) + 1:03d}"

    res = compare_documents(
        doc1_path=doc1_path,
        doc1_name=doc1_name,
        doc2_path=doc2_path,
        doc2_name=doc2_name,
        cmp_id=cmp_id,
        diff_out_dir=config.DERIVED_COMPARE_DIR,
        portrait_out_dir=config.DERIVED_PORTRAITS_DIR,
    )
    res["doc1"]["imageUrl"] = doc1_url
    res["doc2"]["imageUrl"] = doc2_url
    return save_comparison(res)


def run_demo_comparison(doc1_file: str, doc2_file: str) -> Dict[str, object]:
    p1 = resolve_demo_disk_path(doc1_file)
    p2 = resolve_demo_disk_path(doc2_file)
    if not p1 or not p2:
        raise FileNotFoundError("One or both demo documents could not be located.")
    u1 = DEMO_IMAGE_PATH_MAP.get(os.path.basename(doc1_file), "")
    u2 = DEMO_IMAGE_PATH_MAP.get(os.path.basename(doc2_file), "")
    return run_comparison_job(p1, os.path.basename(doc1_file), u1, p2, os.path.basename(doc2_file), u2)
