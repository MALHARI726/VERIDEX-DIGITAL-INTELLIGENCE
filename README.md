# VERIDEX — Digital Identity Forensic Intelligence

VERIDEX is a Python Flask and SQLite application for analysis of synthetic identity-document specimens. It includes KYC checks, OCR extraction, image preprocessing, metadata inspection, Error Level Analysis and tampering signals, QR/barcode decoding, document comparison, advisory portrait similarity, investigation history, and PDF evidence reports.

All bundled identity specimens are synthetic demonstration material. They are not government-issued documents. QR decoding checks readability and consistency; it does not authenticate an issuer or prove document authenticity. Portrait similarity is an advisory visual comparison, not proof of identity.

## Project structure

```text
VERIDEX/
├── app.py
├── config.py
├── requirements.txt
├── README.md
├── .gitignore
├── frontend/
│   ├── assets/
│   ├── css/
│   ├── javascript/
│   ├── dashboard.html
│   ├── kyc.html
│   ├── forensic_analysis.html
│   ├── qr_verification.html
│   ├── document_comparison.html
│   └── reports.html
├── backend/
│   ├── __init__.py
│   ├── forensics/
│   ├── routes/
│   └── services/
├── demo_data/
│   ├── genuine/
│   ├── tampered/
│   └── sample_documents/
├── database/
├── uploads/
├── derived/
└── generated_reports/
```

`backend/services/kyc_service.py` and `backend/services/upload_service.py` are retained because they implement existing KYC and safe-upload behavior. Runtime folders are created automatically if missing.

## Windows installation and startup

Open Command Prompt or PowerShell in the extracted `VERIDEX` folder:

```bat
python -m venv venv
venv\Scripts\activate
python -m pip install --upgrade pip
pip install -r requirements.txt
python app.py
```

Open **http://127.0.0.1:5000** in your browser. The SQLite database and runtime storage folders are initialized automatically on startup.

## External system dependencies

- **Tesseract OCR**: Install the Tesseract OCR engine and ensure `tesseract.exe` is on `PATH`. If installed in a non-standard location, set `pytesseract.pytesseract.tesseract_cmd` in your local environment/configuration before running.
- **ZBar**: `pyzbar` uses the native ZBar shared library. On Windows, install a compatible ZBar runtime and ensure its DLL directory is available on `PATH`. OpenCV's QR detector may still support QR decoding when ZBar is unavailable, but 1D barcode decoding can require ZBar.
- OpenCV and Pillow are installed through `requirements.txt`.

## Upload handling and storage

The application accepts image files with `.png`, `.jpg`, `.jpeg`, `.webp`, `.bmp`, `.tif`, and `.tiff` extensions, up to 20 MB per request. Files are stored under `uploads/documents/` with collision-resistant generated names. Derived previews, heatmaps, annotations, QR crops, portrait crops, comparisons, and PDF reports are written under `derived/` and `generated_reports/`.

The application does not bundle a populated database, user uploads, or generated reports. These are created at runtime.

## Configuration

- `VERIDEX_HOST` defaults to `127.0.0.1`.
- `PORT` defaults to `5000`.
- `VERIDEX_DEBUG` defaults to `false`.

Do not enable debug mode on an exposed or production server. This project is intended as a local demonstration/forensic-assistance tool, not an automated identity adjudication system.
