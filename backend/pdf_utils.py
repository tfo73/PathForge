"""Secure PDF validation and text extraction utilities."""

from __future__ import annotations

import io
from pypdf import PdfReader


class PDFValidationError(ValueError):
    """Raised when an uploaded PDF fails validation or contains no readable text."""


def extract_text_from_pdf(
    file_bytes: bytes,
    filename: str | None = None,
    max_size_bytes: int = 5 * 1024 * 1024,
) -> str:
    if not file_bytes:
        raise PDFValidationError("Yüklenen PDF dosyası boş görünüyor.")

    if len(file_bytes) > max_size_bytes:
        max_mb = round(max_size_bytes / (1024 * 1024), 1)
        raise PDFValidationError(
            f"PDF dosyası en fazla {max_mb:g} MB olabilir."
        )

    if filename and not filename.lower().endswith(".pdf"):
        raise PDFValidationError(
            "Yalnızca .pdf uzantılı dosyalar desteklenmektedir."
        )

    # Check standard PDF magic header (%PDF-) within the first 1024 bytes
    if b"%PDF-" not in file_bytes[:1024]:
        raise PDFValidationError(
            "Geçersiz PDF dosyası. Lütfen geçerli bir PDF yükleyin veya CV metnini yapıştırın."
        )

    try:
        reader = PdfReader(io.BytesIO(file_bytes))
        pages_text: list[str] = []
        for page in reader.pages[:15]:  # Safety cap at 15 pages for CVs
            text = page.extract_text() or ""
            cleaned = text.strip()
            if cleaned:
                pages_text.append(cleaned)
    except Exception as exc:
        raise PDFValidationError(
            "PDF dosyası okunamadı. Dosya şifreli veya bozuk olabilir; lütfen metin olarak yapıştırmayı deneyin."
        ) from exc

    full_text = "\n\n".join(pages_text).strip()
    if len(full_text) < 30:
        raise PDFValidationError(
            "PDF içinden yeterli metin çıkarılamadı (taranmış görsel PDF olabilir). Lütfen CV metnini yapıştırın."
        )

    # Cap extremely long text to keep LLM token usage healthy
    return full_text[:15000]
