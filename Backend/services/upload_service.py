"""Safe, collision-resistant handling for user-uploaded evidence files."""
import os
import uuid

from werkzeug.utils import secure_filename

import config


class UploadValidationError(ValueError):
    """Raised when an upload is missing or has an unsupported file extension."""


def save_upload(file_storage, *, prefix="document"):
    if file_storage is None or not getattr(file_storage, "filename", ""):
        raise UploadValidationError("Please choose a file to upload.")

    original = secure_filename(file_storage.filename or "")
    if not original:
        raise UploadValidationError("The uploaded filename is invalid.")

    _, extension = os.path.splitext(original)
    extension = extension.lower()
    if extension not in config.ALLOWED_EXTENSIONS:
        allowed = ", ".join(sorted(config.ALLOWED_EXTENSIONS))
        raise UploadValidationError(f"Unsupported file type. Allowed extensions: {allowed}.")

    os.makedirs(config.UPLOAD_DOCUMENTS_DIR, exist_ok=True)
    stored_name = f"{prefix}_{uuid.uuid4().hex}{extension}"
    destination = os.path.join(config.UPLOAD_DOCUMENTS_DIR, stored_name)
    file_storage.save(destination)
    return destination, stored_name, original
