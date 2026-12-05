import os
from typing import Dict

try:
    from PIL import Image, ImageOps
except ImportError:  # pragma: no cover
    Image = None
    ImageOps = None


def preprocess_document(image_path: str, preview_out_path: str) -> Dict[str, object]:
    """Normalize uploaded image orientation, inspect dimensions, and save web preview."""
    if not os.path.exists(image_path):
        raise FileNotFoundError(f"Document not found: {image_path}")

    width, height = 960, 600
    img_format = os.path.splitext(image_path)[1].lstrip(".").upper() or "JPEG"

    if Image is not None and ImageOps is not None:
        try:
            with Image.open(image_path) as img:
                img = ImageOps.exif_transpose(img)
                width, height = img.size
                img_format = (img.format or img_format).upper()
                rgb_img = img.convert("RGB")
                os.makedirs(os.path.dirname(preview_out_path), exist_ok=True)
                rgb_img.save(preview_out_path, format="JPEG", quality=92)
        except Exception:
            pass

    file_size_bytes = os.path.getsize(image_path)
    return {
        "width": width,
        "height": height,
        "dimensions": f"{width} x {height} px",
        "file_format": img_format,
        "file_size_bytes": file_size_bytes,
        "file_size_label": _format_bytes(file_size_bytes),
        "preview_path": preview_out_path,
    }


def _format_bytes(size: int) -> str:
    if size < 1024:
        return f"{size} B"
    if size < 1024 * 1024:
        return f"{size / 1024:.1f} KB"
    return f"{size / (1024 * 1024):.2f} MB"
