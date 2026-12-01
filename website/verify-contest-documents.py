"""Verify and render the exact final PDFs. Requires the existing PyMuPDF runtime.
This records structural checks; visual approval is recorded separately after inspection.
"""
from pathlib import Path
import hashlib
import json
import pymupdf as fitz

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "output/momo-implementation-2026-12-02/documents"
receipt = json.loads((OUT / "documents-receipt.json").read_text(encoding="utf-8"))
for artifact in receipt["documents"]:
    assert hashlib.sha256((OUT / artifact["file"]).read_bytes()).hexdigest() == artifact["sha256"], \
        f"Artifact changed or a rebuild failed after writing HTML: {artifact['file']}"
results = []
for filename, pages, aspect in [
    ("fri-momo-tech-contest-2026.pdf", 10, 16 / 9),
    ("fri-huong-dan-a4.pdf", 1, 210 / 297),
]:
    file = OUT / filename
    document = fitz.open(file)
    assert len(document) == pages, (filename, len(document))
    summaries = []
    text_pages = []
    for index, page in enumerate(document):
        assert abs(page.rect.width / page.rect.height - aspect) < 0.002
        text = page.get_text()
        assert len(text) > 120, (filename, index, "empty or image-only page")
        assert "\ufffd" not in text
        assert "FRI" in text or "Fri" in text
        fonts = [font[3] for font in page.get_fonts()]
        assert any("Vietnam" in font for font in fonts), (filename, index, fonts)
        scale = (1280 / page.rect.width) if pages > 1 else 1.5
        target = f"pdf-slide-{index + 1:02d}.png" if pages > 1 else "pdf-guide-a4.png"
        page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False).save(OUT / target)
        summaries.append({"page": index + 1, "widthPt": page.rect.width, "heightPt": page.rect.height,
                          "textCharacters": len(text), "fonts": fonts,
                          "links": [{"uri": link.get("uri")} for link in page.get_links() if link.get("uri")],
                          "render": target})
        text_pages.append(text)
    combined = "\n\f\n".join(text_pages)
    (OUT / (filename + ".txt")).write_text(combined, encoding="utf-8")
    results.append({"file": filename, "sha256": hashlib.sha256(file.read_bytes()).hexdigest(),
                    "pages": summaries, "structuralStatus": "PASS", "visualReview": "PENDING"})
receipt["pdfStructureAndRendering"] = results
(OUT / "documents-receipt.json").write_text(json.dumps(receipt, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(json.dumps({"status": "PASS", "documents": len(results), "pages": sum(len(r["pages"]) for r in results),
                  "visualReview": "PENDING", "output": str(OUT)}, ensure_ascii=False))
