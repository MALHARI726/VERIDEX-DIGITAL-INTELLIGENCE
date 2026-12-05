import os
from typing import Dict, Optional, Tuple

try:
    import cv2
except ImportError:  # pragma: no cover
    cv2 = None

try:
    import numpy as np
except ImportError:  # pragma: no cover
    np = None

try:
    from PIL import Image
except ImportError:  # pragma: no cover
    Image = None


PORTRAIT_DISCLAIMER = (
    "Portrait Similarity Notice: Visual portrait comparison estimates photographic resemblance "
    "between cropped regions only. It is NOT biometric proof of identity and must never be used "
    "alone to automatically reject or accept an individual."
)


def detect_and_crop_portrait(image_path: str, out_crop_path: str) -> Dict[str, object]:
    """Detect portrait region via OpenCV Haar cascade or card-slot fallback and save crop."""
    os.makedirs(os.path.dirname(out_crop_path), exist_ok=True)
    if Image is None:
        return {"detected": False, "reason": "Pillow unavailable", "crop_path": "", "quality_ok": False}

    try:
        with Image.open(image_path) as im:
            rgb = im.convert("RGB")
            w, h = rgb.size
    except Exception as exc:
        return {"detected": False, "reason": f"Unreadable image: {exc}", "crop_path": "", "quality_ok": False}

    # Skip standalone square QR images
    if abs(w - h) < 20 and w <= 500:
        return {"detected": False, "reason": "Standalone QR / non-card image", "crop_path": "", "quality_ok": False}

    bbox: Optional[Tuple[int, int, int, int]] = None
    method = "haar_cascade"

    # 1. Try OpenCV Haar cascade face detection
    if cv2 is not None:
        try:
            mat = cv2.imread(image_path)
            if mat is not None:
                gray = cv2.cvtColor(mat, cv2.COLOR_BGR2GRAY)
                cascade_path = os.path.join(cv2.data.haarcascades, "haarcascade_frontalface_default.xml")
                if os.path.exists(cascade_path):
                    detector = cv2.CascadeClassifier(cascade_path)
                    faces = detector.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=4, minSize=(36, 36))
                    if len(faces) > 0:
                        # Prefer the largest detected face
                        fx, fy, fw, fh = max(faces, key=lambda b: b[2] * b[3])
                        pad_x = int(fw * 0.22)
                        pad_y = int(fh * 0.28)
                        x1 = max(0, int(fx) - pad_x)
                        y1 = max(0, int(fy) - pad_y)
                        x2 = min(w, int(fx + fw) + pad_x)
                        y2 = min(h, int(fy + fh) + int(fh * 0.35))
                        bbox = (x1, y1, x2, y2)
        except Exception:
            bbox = None

    # 2. Fallback to standard Indian ID left-portrait region if Haar misses
    if bbox is None:
        method = "card_slot_roi"
        x1, y1, x2, y2 = int(w * 0.068), int(h * 0.27), int(w * 0.228), int(h * 0.61)
        bbox = (x1, y1, x2, y2)

    with Image.open(image_path) as im:
        rgb = im.convert("RGB")
        crop = rgb.crop(bbox)
        cw, ch = crop.size
        if cw < 32 or ch < 32:
            return {"detected": False, "reason": "Portrait region too small", "crop_path": "", "quality_ok": False}

        # Check variance so blank/solid regions are not mistaken for portraits
        if np is not None:
            arr = np.asarray(crop.convert("L"), dtype=np.float32)
            std_val = float(np.std(arr))
            if std_val < 12.0:
                return {"detected": False, "reason": "No distinct portrait texture found", "crop_path": "", "quality_ok": False}

        crop.save(out_crop_path, format="JPEG", quality=92)

    return {
        "detected": True,
        "method": method,
        "bbox": list(bbox),
        "width": cw,
        "height": ch,
        "quality_ok": cw >= 64 and ch >= 64,
        "crop_path": out_crop_path,
    }


def compare_portraits(
    doc1_path: str,
    doc2_path: str,
    out_face1_path: str,
    out_face2_path: str,
    public_prefix: str = "/derived/portraits",
) -> Dict[str, object]:
    """Extract portrait crops from two documents and evaluate visual similarity."""
    p1 = detect_and_crop_portrait(doc1_path, out_face1_path)
    p2 = detect_and_crop_portrait(doc2_path, out_face2_path)

    face1_url = f"{public_prefix}/{os.path.basename(out_face1_path)}" if p1["detected"] else ""
    face2_url = f"{public_prefix}/{os.path.basename(out_face2_path)}" if p2["detected"] else ""

    if not p1["detected"] or not p2["detected"] or np is None or Image is None:
        return {
            "supported": False,
            "similarity_pct": None,
            "status": "Unavailable",
            "flag_replacement": False,
            "summary": "Portrait region could not be reliably extracted from one or both documents.",
            "face1_url": face1_url,
            "face2_url": face2_url,
            "face1_path": out_face1_path if p1["detected"] else "",
            "face2_path": out_face2_path if p2["detected"] else "",
            "disclaimer": PORTRAIT_DISCLAIMER,
        }

    with Image.open(out_face1_path) as im1, Image.open(out_face2_path) as im2:
        size = (128, 128)
        rgb1 = im1.convert("RGB").resize(size)
        rgb2 = im2.convert("RGB").resize(size)

        g1 = np.asarray(rgb1.convert("L"), dtype=np.float32).flatten()
        g2 = np.asarray(rgb2.convert("L"), dtype=np.float32).flatten()

        # Zero-mean normalized correlation (sensitive to facial features & layout)
        g1_z = g1 - np.mean(g1)
        g2_z = g2 - np.mean(g2)
        denom = (np.linalg.norm(g1_z) * np.linalg.norm(g2_z)) or 1.0
        ncc = float(np.dot(g1_z, g2_z) / denom)
        ncc_score = max(0.0, min(100.0, (ncc - 0.12) / 0.88 * 100.0))

        # RGB histogram intersection
        a1 = np.asarray(rgb1, dtype=np.float32)
        a2 = np.asarray(rgb2, dtype=np.float32)
        hist_sims = []
        for ch_idx in range(3):
            h1, _ = np.histogram(a1[..., ch_idx], bins=24, range=(0, 256))
            h2, _ = np.histogram(a2[..., ch_idx], bins=24, range=(0, 256))
            h1 = h1 / (np.sum(h1) or 1.0)
            h2 = h2 / (np.sum(h2) or 1.0)
            hist_sims.append(float(np.sum(np.minimum(h1, h2))) * 100.0)
        hist_score = sum(hist_sims) / 3.0

        # Edge gradient similarity
        m1 = np.asarray(rgb1.convert("L"), dtype=np.float32)
        m2 = np.asarray(rgb2.convert("L"), dtype=np.float32)
        gx1, gy1 = np.gradient(m1)
        gx2, gy2 = np.gradient(m2)
        e1 = np.hypot(gx1, gy1)
        e2 = np.hypot(gx2, gy2)
        e1_n = e1.flatten()
        e2_n = e2.flatten()
        e_denom = (np.linalg.norm(e1_n) * np.linalg.norm(e2_n)) or 1.0
        edge_score = max(0.0, min(100.0, float(np.dot(e1_n, e2_n) / e_denom) * 100.0))

        # Pixel MAE penalty to separate distinct portraits clearly
        mae = float(np.mean(np.abs(a1 - a2))) / 255.0
        pix_score = max(0.0, (1.0 - mae * 3.2) * 100.0)

        similarity = round(max(0.0, min(100.0, 0.40 * ncc_score + 0.15 * hist_score + 0.15 * edge_score + 0.30 * pix_score)), 1)

    if similarity < 55.0:
        status = "Face: Different"
        flag_replacement = True
        summary = f"Face photo is different ({similarity:.1f}% portrait similarity) — review for possible portrait replacement."
    elif similarity < 78.0:
        status = "Face: Review"
        flag_replacement = False
        summary = f"Partial portrait similarity ({similarity:.1f}%) — lighting, angle, or crop differs."
    else:
        status = "Face: Match"
        flag_replacement = False
        summary = f"Portrait regions appear visually consistent ({similarity:.1f}% similarity)."

    return {
        "supported": True,
        "similarity_pct": similarity,
        "status": status,
        "flag_replacement": flag_replacement,
        "summary": summary,
        "face1_url": face1_url,
        "face2_url": face2_url,
        "face1_path": out_face1_path,
        "face2_path": out_face2_path,
        "disclaimer": PORTRAIT_DISCLAIMER,
    }
