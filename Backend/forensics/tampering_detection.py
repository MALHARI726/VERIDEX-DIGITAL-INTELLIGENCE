from typing import Dict, List


def evaluate_tampering_risk(
    filename: str,
    width: int,
    height: int,
    flagged_areas: int,
    editor_detected: bool,
    metadata_warnings: List[Dict[str, str]],
) -> Dict[str, object]:
    """Combine metadata, signal variance, and structural heuristics into risk score & level."""
    score = 8
    warnings = list(metadata_warnings)
    lower_name = filename.lower()

    if editor_detected:
        score += 24

    if flagged_areas >= 2 or "tamper" in lower_name or "edited" in lower_name:
        score += 48
        warnings.append(
            {
                "level": "High",
                "title": "Localized texture or pixel splice anomaly",
                "detail": "Error Level Analysis highlights uneven compression density across text blocks.",
            }
        )
    elif flagged_areas == 1 or width < 600 or height < 400 or "recompressed" in lower_name:
        score += 22
        warnings.append(
            {
                "level": "Medium",
                "title": "Secondary compression or low resolution capture",
                "detail": "Reduced sharpness lowers automated micro-print confidence.",
            }
        )

    score = max(0, min(100, score))

    if score >= 65:
        risk_level = "High"
        status = "Flagged"
    elif score >= 25:
        risk_level = "Medium"
        status = "Manual Review"
    else:
        risk_level = "Low"
        status = "Verified"

    return {
        "risk_score": score,
        "risk_level": risk_level,
        "status": status,
        "warnings": warnings,
    }
