"""Parse a small, text-based PDF and record where every chunk came from."""

from collections import Counter
from hashlib import sha256
from pathlib import Path
import re

import pymupdf
from langchain_text_splitters import RecursiveCharacterTextSplitter
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parent
MAX_UPLOAD_MB = 100
MAX_BYTES = MAX_UPLOAD_MB * 1024 * 1024
PARSER_VERSION = "sections-v2"

SPLITTER = RecursiveCharacterTextSplitter(
    chunk_size=600,
    chunk_overlap=100,
    separators=["\n\n", "\n", "。", "！", "？", ". ", " ", ""],
)


class Chunk(BaseModel):
    id: str
    page: int
    page_label: str | None = None
    section: str
    section_path: list[str] = Field(default_factory=list)
    text: str


class Source(BaseModel):
    filename: str
    sha256: str
    page_count: int
    skipped_pages: list[int]
    chunks: list[Chunk]


def compact(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def section_label(section: str) -> str:
    # Translate the synthetic fallback while keeping headings and existing index keys intact.
    numbered_page = re.fullmatch(r"第 (\d+) 页", section)
    return f"Page {numbered_page[1]}" if numbered_page else section


def page_sections(page, heading_stack: list[tuple[float, str]]) -> list[tuple[list[str], str]]:
    flags = pymupdf.TEXTFLAGS_DICT & ~pymupdf.TEXT_PRESERVE_IMAGES
    blocks = page.get_text("dict", flags=flags, sort=True)["blocks"]
    lines = []
    sizes = Counter()
    for block in blocks:
        block_lines = []
        for line in block.get("lines", []):
            spans = line["spans"]
            text = compact("".join(span["text"] for span in spans))
            if not text:
                continue
            size = max(span["size"] for span in spans)
            is_bold = all(span["flags"] & pymupdf.TEXT_FONT_BOLD for span in spans if span["text"].strip())
            block_lines.append((text, size, is_bold))
            for span in spans:
                sizes[round(span["size"], 1)] += len(span["text"].strip())
        if block_lines:
            lines.append(block_lines)

    if not sizes:
        return []
    body_size = sizes.most_common(1)[0][0]
    parts = []
    sections = []
    for block_lines in lines:
        paragraph = []
        for text, size, is_bold in block_lines:
            if re.fullmatch(r"\d+|(?:page|第)\s*\d+\s*页?", text, re.IGNORECASE):
                continue
            looks_like_title = size >= body_size * 1.2 or (is_bold and size >= body_size * 1.1)
            if looks_like_title and 4 <= len(text) <= 100:
                if paragraph:
                    parts.append(" ".join(paragraph))
                    paragraph = []
                if parts:
                    sections.append(([title for _, title in heading_stack], "\n\n".join(parts)))
                    parts = []
                size = round(size, 1)
                while heading_stack and heading_stack[-1][0] <= size:
                    heading_stack.pop()
                heading_stack.append((size, text))
            else:
                paragraph.append(text)
        if paragraph:
            parts.append(" ".join(paragraph))
    if parts:
        sections.append(([title for _, title in heading_stack], "\n\n".join(parts)))
    return sections


def parse_pdf(filename: str, data: bytes) -> Source:
    if not data or len(data) > MAX_BYTES:
        raise ValueError(f"Attach a PDF no larger than {MAX_UPLOAD_MB} MB.")
    filename = Path(filename.replace("\\", "/")).name
    digest = sha256(data).hexdigest()
    chunks = []
    skipped = []
    heading_stack: list[tuple[float, str]] = []
    try:
        document = pymupdf.open(stream=data, filetype="pdf")
    except (pymupdf.FileDataError, ValueError) as error:
        raise ValueError("This PDF could not be read. Try another file.") from error
    with document:
        if not document.is_pdf or document.needs_pass:
            raise ValueError("Attach a PDF that can be opened without a password.")
        page_count = len(document)
        has_page_labels = bool(document.get_page_labels())
        for page in document:
            number = page.number + 1
            page_label = (page.get_label() or None) if has_page_labels else None
            sections = page_sections(page, heading_stack)
            page_parts = 0
            for section_path, text in sections:
                for piece in SPLITTER.split_text(text):
                    if len(compact(piece)) < 25:
                        continue
                    page_parts += 1
                    chunks.append(Chunk(
                        id=f"p{number:03d}-{page_parts:02d}",
                        page=number,
                        page_label=page_label,
                        section=section_path[-1] if section_path else f"第 {number} 页",
                        section_path=section_path,
                        text=piece,
                    ))
            if not page_parts:
                skipped.append(number)
    if not chunks:
        raise ValueError("No text could be extracted. Attach a PDF with selectable text.")
    return Source(
        filename=filename, sha256=digest, page_count=page_count, skipped_pages=skipped, chunks=chunks
    )


def save_source(source: Source, data: bytes) -> None:
    from tempfile import NamedTemporaryFile

    folder = ROOT / "data"
    folder.mkdir(exist_ok=True)
    target = folder / (source.sha256 + ".pdf")
    if target.exists():
        return
    with NamedTemporaryFile(dir=folder, suffix=".tmp", delete=False) as file:
        temporary = Path(file.name)
        file.write(data)
    try:
        temporary.replace(target)
    finally:
        temporary.unlink(missing_ok=True)
