import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

FRONTEND_DIR = os.path.join(BASE_DIR, "frontend")
DATABASE_PATH = os.path.join(BASE_DIR, "database", "veridex.db")

UPLOAD_DOCUMENTS_DIR = os.path.join(BASE_DIR, "uploads", "documents")
UPLOAD_TEMP_DIR = os.path.join(BASE_DIR, "uploads", "temp")

DERIVED_PREVIEWS_DIR = os.path.join(BASE_DIR, "derived", "previews")
DERIVED_HEATMAPS_DIR = os.path.join(BASE_DIR, "derived", "heatmaps")
DERIVED_ANNOTATED_DIR = os.path.join(BASE_DIR, "derived", "annotated")
DERIVED_COMPARE_DIR = os.path.join(BASE_DIR, "derived", "comparisons")
DERIVED_PORTRAITS_DIR = os.path.join(BASE_DIR, "derived", "portraits")

DEMO_GENUINE_DIR = os.path.join(BASE_DIR, "demo_data", "genuine")
DEMO_TAMPERED_DIR = os.path.join(BASE_DIR, "demo_data", "tampered")
DEMO_SAMPLE_DIR = os.path.join(BASE_DIR, "demo_data", "sample_documents")

GENERATED_REPORTS_DIR = os.path.join(BASE_DIR, "generated_reports")

ALLOWED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff"}
MAX_CONTENT_LENGTH = 20 * 1024 * 1024  # 20 MB
HOST = os.environ.get("VERIDEX_HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", 5000))
DEBUG = os.environ.get("VERIDEX_DEBUG", "false").lower() == "true"
