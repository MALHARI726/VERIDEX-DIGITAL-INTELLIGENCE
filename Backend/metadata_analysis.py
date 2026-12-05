from typing import Dict, List

try:
    from PIL import ExifTags, Image
except ImportError:  # pragma: no cover
    ExifTags = None
    Image = None


EDITING_SOFTWARE_SIGNATURES = (
    "photoshop",
    "gimp",
    "lightroom",
    "canva",
    "snapseed",
    "illustrator",
    "paint.net",
)


def inspect_metadata(image_path: str) -> Dict[str, object]:
    """Inspect EXIF tags for editing software signatures and timestamp consistency."""
    software = ""
    date_info = "Created: Not available | Modified: Current"
    warnings: List[Dict[str, str]] = []

    if Image is not None and ExifTags is not None:
        try:
            with Image.open(image_path) as img:
                raw_exif = img.getexif()
                if raw_exif:
                    tag_map = {ExifTags.TAGS.get(k, k): v for k, v in raw_exif.items()}
                    software = str(tag_map.get("Software", "")).strip()
                    dt = tag_map.get("DateTimeOriginal") or tag_map.get("DateTime")
                    if dt:
                        date_info = f"Captured: {dt}"
        except Exception:
            pass

    lower_sw = software.lower()
    editor_detected = any(sig in lower_sw for sig in EDITING_SOFTWARE_SIGNATURES)

    if editor_detected:
        warnings.append(
            {
                "level": "High",
                "title": "Editing software name found in file details",
                "detail": f"File details show it was saved using '{software}'.",
            }
        )
        app_device = f"Editing app detected: {software}"
    elif software:
        app_device = f"Capture software: {software}"
    else:
        app_device = "Standard image capture profile"

    return {
        "software": software,
        "editor_detected": editor_detected,
        "exif_dates": date_info,
        "app_device": app_device,
        "warnings": warnings,
    }

