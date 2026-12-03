from fastapi import FastAPI, HTTPException, Query, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, PlainTextResponse

from pathlib import Path
import requests
import fitz
import sqlite3
import hashlib
import uuid
import json

from app.database import get_connection, initialize_database
from app.summarizer import generate_research_summary
from app.research_assistant import router as research_assistant_router

# --------------------------------------------------
# APPLICATION CONFIGURATION
# --------------------------------------------------

app = FastAPI(
    title="ResearchMind AI",
    description="AI-Powered Autonomous Research Platform",
    version="2.1.0"
)
app.include_router(research_assistant_router)
BASE_DIR = Path(__file__).resolve().parent.parent
STORAGE_DIR = BASE_DIR / "storage" / "papers"

MAX_FILE_SIZE = 20 * 1024 * 1024
MAX_PAGES = 300
TEXT_LIMIT = 100000


# --------------------------------------------------
# CORS CONFIGURATION
# --------------------------------------------------

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:5174"
    ],
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)


# --------------------------------------------------
# DATABASE INITIALIZATION
# --------------------------------------------------

@app.on_event("startup")
def startup_event():

    initialize_database()

    STORAGE_DIR.mkdir(
        parents=True,
        exist_ok=True
    )

    # Add file_path column if an older database lacks it.
    connection = get_connection()

    try:
        columns = connection.execute(
            "PRAGMA table_info(papers)"
        ).fetchall()

        column_names = [column["name"] for column in columns]

        if "file_path" not in column_names:
            connection.execute(
                "ALTER TABLE papers ADD COLUMN file_path TEXT"
            )
            connection.commit()

        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS paper_summaries (
                paper_id INTEGER PRIMARY KEY,
                summary_json TEXT NOT NULL,
                model TEXT,
                total_chunks_processed INTEGER DEFAULT 0,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (paper_id) REFERENCES papers(id) ON DELETE CASCADE
            )
            """
        )
        connection.commit()

    finally:
        connection.close()


# --------------------------------------------------
# ABSTRACT RECONSTRUCTION
# --------------------------------------------------

def reconstruct_abstract(inverted_index):

    if not inverted_index:
        return None

    words = []

    for word, positions in inverted_index.items():
        for position in positions:
            words.append((position, word))

    words.sort(key=lambda item: item[0])

    return " ".join(word for position, word in words)


# --------------------------------------------------
# HOMEPAGE
# --------------------------------------------------

@app.get("/")
def home():

    return {
        "message": "Welcome to ResearchMind AI!",
        "status": "Backend is running successfully"
    }


# --------------------------------------------------
# HEALTH CHECK
# --------------------------------------------------

@app.get("/health")
def health_check():

    return {
        "status": "healthy",
        "application": "ResearchMind AI"
    }


# --------------------------------------------------
# DASHBOARD STATISTICS
# --------------------------------------------------

@app.get("/api/dashboard")
def dashboard():

    connection = get_connection()

    try:
        total_papers = connection.execute(
            "SELECT COUNT(*) FROM papers"
        ).fetchone()[0]

        return {
            "application": "ResearchMind AI",
            "total_papers": total_papers,
            "total_topics": 0,
            "research_gaps": 0,
            "reports_generated": 0,
            "system_status": "online"
        }

    finally:
        connection.close()


# --------------------------------------------------
# ACADEMIC PAPER DISCOVERY - OPENALEX
# --------------------------------------------------

@app.get("/api/papers/search")
def search_papers(
    q: str = Query(..., min_length=2, max_length=200),
    limit: int = Query(default=10, ge=1, le=25)
):

    url = "https://api.openalex.org/works"

    params = {
        "search": q,
        "per_page": limit
    }

    try:
        response = requests.get(
            url,
            params=params,
            timeout=30
        )

        response.raise_for_status()

        data = response.json()

        papers = []

        for item in data.get("results", []):

            authorships = item.get("authorships") or []

            authors = []

            for authorship in authorships:
                author = authorship.get("author") or {}
                author_name = author.get("display_name")

                if author_name:
                    authors.append(author_name)

            location = item.get("primary_location") or {}
            source = location.get("source") or {}
            open_access = item.get("open_access") or {}

            paper = {
                "id": item.get("id"),
                "title": item.get("title"),
                "doi": item.get("doi"),
                "publication_year": item.get("publication_year"),
                "authors": authors,
                "journal": source.get("display_name"),
                "cited_by_count": item.get("cited_by_count", 0),
                "is_open_access": open_access.get("is_oa", False),
                "abstract": reconstruct_abstract(
                    item.get("abstract_inverted_index")
                )
            }

            papers.append(paper)

        return {
            "query": q,
            "total_results": data.get("meta", {}).get("count", 0),
            "returned_results": len(papers),
            "papers": papers
        }

    except requests.exceptions.Timeout:
        raise HTTPException(
            status_code=504,
            detail="OpenAlex request timed out."
        )

    except requests.exceptions.RequestException as error:
        raise HTTPException(
            status_code=502,
            detail=f"Unable to retrieve papers: {str(error)}"
        )

    except ValueError:
        raise HTTPException(
            status_code=502,
            detail="OpenAlex returned an invalid response."
        )


# --------------------------------------------------
# PDF UPLOAD AND PERMANENT STORAGE
# --------------------------------------------------

@app.post("/api/papers/upload")
async def upload_paper(file: UploadFile = File(...)):

    saved_file_path = None

    try:
        # Validate file extension

        if not file.filename or not file.filename.lower().endswith(".pdf"):
            raise HTTPException(
                status_code=400,
                detail="Only PDF files are supported."
            )

        # Read uploaded file

        contents = await file.read()

        if len(contents) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=413,
                detail="PDF file is too large. Maximum size is 20 MB."
            )

        # Validate PDF signature

        if not contents.startswith(b"%PDF-"):
            raise HTTPException(
                status_code=400,
                detail="The uploaded file is not a valid PDF."
            )

        # Generate SHA-256 file hash

        file_hash = hashlib.sha256(contents).hexdigest()

        # Check for duplicate PDF

        connection = get_connection()

        try:
            existing_paper = connection.execute(
                "SELECT id FROM papers WHERE file_hash = ?",
                (file_hash,)
            ).fetchone()

        finally:
            connection.close()

        if existing_paper:
            raise HTTPException(
                status_code=409,
                detail={
                    "message": "This PDF has already been uploaded.",
                    "paper_id": existing_paper["id"]
                }
            )

        # Extract PDF text

        pdf_document = fitz.open(
            stream=contents,
            filetype="pdf"
        )

        try:
            page_count = len(pdf_document)

            if page_count == 0:
                raise HTTPException(
                    status_code=400,
                    detail="The uploaded PDF contains no pages."
                )

            if page_count > MAX_PAGES:
                raise HTTPException(
                    status_code=413,
                    detail="PDF contains too many pages. Maximum is 300."
                )

            extracted_pages = []

            for page_number, page in enumerate(pdf_document):
                page_text = page.get_text("text")
                extracted_pages.append(page_text.strip())

            full_extracted_text = "\n\n".join(extracted_pages)

            if not full_extracted_text.strip():
                raise HTTPException(
                    status_code=422,
                    detail=(
                        "No readable text found. "
                        "This may be a scanned PDF. OCR support "
                        "will be added separately."
                    )
                )

        finally:
            pdf_document.close()

        # Create permanent storage directory

        STORAGE_DIR.mkdir(
            parents=True,
            exist_ok=True
        )

        # Generate unique filename

        stored_filename = f"{uuid.uuid4().hex}.pdf"

        saved_file_path = STORAGE_DIR / stored_filename

        # Save original PDF permanently

        saved_file_path.write_bytes(contents)

        # Store paper details in SQLite

        connection = get_connection()

        try:
            cursor = connection.execute(
                """
                INSERT INTO papers (
                    filename,
                    title,
                    file_path,
                    total_pages,
                    character_count,
                    extracted_text,
                    file_hash
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    file.filename,
                    Path(file.filename).stem,
                    str(saved_file_path),
                    page_count,
                    len(full_extracted_text),
                    full_extracted_text,
                    file_hash
                )
            )

            paper_id = cursor.lastrowid

            connection.commit()

        finally:
            connection.close()

        # Preserve the existing 100,000-character response limit

        response_text = full_extracted_text[:TEXT_LIMIT]

        return {
            "status": "success",
            "message": "Paper uploaded and saved successfully.",
            "paper_id": paper_id,
            "filename": file.filename,
            "total_pages": page_count,
            "character_count": len(response_text),
            "is_truncated": len(full_extracted_text) > TEXT_LIMIT,
            "saved_permanently": True,
            "extracted_text": response_text
        }

    except HTTPException:
        if saved_file_path and saved_file_path.exists():
            saved_file_path.unlink()

        raise

    except sqlite3.IntegrityError:
        if saved_file_path and saved_file_path.exists():
            saved_file_path.unlink()

        raise HTTPException(
            status_code=409,
            detail="This PDF has already been uploaded."
        )

    except Exception as error:
        if saved_file_path and saved_file_path.exists():
            saved_file_path.unlink()

        raise HTTPException(
            status_code=500,
            detail=f"PDF processing failed: {str(error)}"
        )

    finally:
        await file.close()


# --------------------------------------------------
# MY LIBRARY - LIST SAVED PAPERS
# --------------------------------------------------

@app.get("/api/papers/library")
def get_library():

    connection = get_connection()

    try:
        papers = connection.execute(
            """
            SELECT
                id,
                filename,
                title,
                total_pages,
                character_count,
                uploaded_at
            FROM papers
            ORDER BY uploaded_at DESC
            """
        ).fetchall()

        return {
            "total_papers": len(papers),
            "papers": [dict(paper) for paper in papers]
        }

    finally:
        connection.close()


# --------------------------------------------------
# DOWNLOAD ORIGINAL PDF
# --------------------------------------------------

@app.get("/api/papers/library/{paper_id}/download")
def download_paper(paper_id: int):

    connection = get_connection()

    try:
        paper = connection.execute(
            """
            SELECT filename, file_path
            FROM papers
            WHERE id = ?
            """,
            (paper_id,)
        ).fetchone()

    finally:
        connection.close()

    if not paper:
        raise HTTPException(
            status_code=404,
            detail="Paper not found."
        )

    if not paper["file_path"]:
        raise HTTPException(
            status_code=404,
            detail="Original PDF file path is unavailable."
        )

    storage_root = STORAGE_DIR.resolve()
    stored_file = Path(paper["file_path"]).resolve()

    # Prevent access to files outside the paper storage folder

    try:
        stored_file.relative_to(storage_root)

    except ValueError:
        raise HTTPException(
            status_code=403,
            detail="Invalid PDF storage location."
        )

    if not stored_file.is_file():
        raise HTTPException(
            status_code=404,
            detail="Original PDF file not found on the server."
        )

    return FileResponse(
        path=stored_file,
        media_type="application/pdf",
        filename=Path(paper["filename"]).name
    )


# --------------------------------------------------
# INDIVIDUAL PAPER DETAILS
# --------------------------------------------------

@app.get("/api/papers/library/{paper_id}")
def get_paper_details(paper_id: int):

    connection = get_connection()

    try:
        paper = connection.execute(
            """
            SELECT *
            FROM papers
            WHERE id = ?
            """,
            (paper_id,)
        ).fetchone()

        if not paper:
            raise HTTPException(
                status_code=404,
                detail="Paper not found."
            )

        paper_data = dict(paper)

        extracted_text = paper_data["extracted_text"]

        paper_data["extracted_text"] = extracted_text[:TEXT_LIMIT]

        paper_data["is_truncated"] = len(extracted_text) > TEXT_LIMIT

        return paper_data

    finally:
        connection.close()


# --------------------------------------------------
# DELETE SAVED PAPER
# --------------------------------------------------

@app.delete("/api/papers/library/{paper_id}")
def delete_paper(paper_id: int):

    connection = get_connection()

    try:
        paper = connection.execute(
            """
            SELECT file_path
            FROM papers
            WHERE id = ?
            """,
            (paper_id,)
        ).fetchone()

        if not paper:
            raise HTTPException(
                status_code=404,
                detail="Paper not found."
            )

        file_path = paper["file_path"]

        connection.execute(
            "DELETE FROM paper_summaries WHERE paper_id = ?",
            (paper_id,)
        )

        connection.execute(
            "DELETE FROM papers WHERE id = ?",
            (paper_id,)
        )

        connection.commit()

        # Delete the original PDF from storage

        if file_path:
            stored_file = Path(file_path)

            if stored_file.exists():
                try:
                    stored_file.unlink()

                except OSError:
                    pass

        return {
            "status": "success",
            "message": "Paper deleted successfully.",
            "paper_id": paper_id
        }

    finally:
        connection.close()


# --------------------------------------------------
# AI RESEARCH PAPER SUMMARIZATION
# --------------------------------------------------

SUMMARY_SECTIONS = [
    "Research Overview",
    "Problem Statement",
    "Research Objectives",
    "Methodology",
    "Algorithms and Technologies Used",
    "Key Findings",
    "Limitations",
    "Future Scope"
]


def get_saved_summary(connection, paper_id):
    row = connection.execute(
        """
        SELECT summary_json, model, total_chunks_processed, created_at
        FROM paper_summaries
        WHERE paper_id = ?
        """,
        (paper_id,)
    ).fetchone()

    if not row:
        return None

    return {
        "summary": json.loads(row["summary_json"]),
        "model": row["model"],
        "total_chunks_processed": row["total_chunks_processed"],
        "created_at": row["created_at"]
    }


@app.get("/api/papers/library/{paper_id}/summary")
def get_paper_summary(paper_id: int):
    connection = get_connection()

    try:
        paper = connection.execute(
            "SELECT id, title FROM papers WHERE id = ?",
            (paper_id,)
        ).fetchone()

        if not paper:
            raise HTTPException(status_code=404, detail="Paper not found.")

        saved = get_saved_summary(connection, paper_id)

        if not saved:
            return {
                "paper_id": paper_id,
                "paper_title": paper["title"],
                "has_summary": False
            }

        return {
            "paper_id": paper_id,
            "paper_title": paper["title"],
            "has_summary": True,
            "cached": True,
            **saved
        }

    finally:
        connection.close()


@app.post("/api/papers/library/{paper_id}/summarize")
def summarize_saved_paper(paper_id: int):
    """Generate a summary once and reuse the saved result afterwards."""

    connection = get_connection()

    try:
        paper = connection.execute(
            "SELECT id, title, extracted_text FROM papers WHERE id = ?",
            (paper_id,)
        ).fetchone()

        if not paper:
            raise HTTPException(
                status_code=404,
                detail="Paper not found in My Library."
            )

        # Return the existing summary instead of calling Ollama again.
        saved = get_saved_summary(connection, paper_id)

        if saved:
            return {
                "paper_id": paper_id,
                "paper_title": paper["title"],
                "status": "success",
                "cached": True,
                **saved
            }

        paper_text = paper["extracted_text"] or ""

        if not paper_text.strip():
            raise HTTPException(
                status_code=422,
                detail="This paper does not contain readable extracted text."
            )

        try:
            result = generate_research_summary(paper_text)

            generated_summary = result.get("summary", {})

            # Keep the eight required sections in a consistent structure.
            structured_summary = {
                section: str(
                    generated_summary.get(
                        section,
                        "Not explicitly mentioned in the paper."
                    )
                )
                for section in SUMMARY_SECTIONS
            }

            model = result.get("model", "llama3.2:3b")
            chunks = result.get("total_chunks_processed", 0)

            connection.execute(
                """
                INSERT OR REPLACE INTO paper_summaries (
                    paper_id,
                    summary_json,
                    model,
                    total_chunks_processed,
                    created_at
                )
                VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
                """,
                (
                    paper_id,
                    json.dumps(structured_summary, ensure_ascii=False),
                    model,
                    chunks
                )
            )
            connection.commit()

            saved = get_saved_summary(connection, paper_id)

            return {
                "paper_id": paper_id,
                "paper_title": paper["title"],
                "status": "success",
                "cached": False,
                **saved
            }

        except RuntimeError as error:
            raise HTTPException(status_code=503, detail=str(error))

        except HTTPException:
            raise

        except Exception as error:
            raise HTTPException(
                status_code=500,
                detail=f"Paper summarization failed: {str(error)}"
            )

    finally:
        connection.close()


@app.get("/api/papers/library/{paper_id}/summary/download")
def download_paper_summary(paper_id: int):
    connection = get_connection()

    try:
        paper = connection.execute(
            "SELECT title FROM papers WHERE id = ?",
            (paper_id,)
        ).fetchone()

        if not paper:
            raise HTTPException(status_code=404, detail="Paper not found.")

        saved = get_saved_summary(connection, paper_id)

        if not saved:
            raise HTTPException(
                status_code=404,
                detail="No saved AI summary exists for this paper."
            )

        lines = [
            f"# {paper['title']}",
            "",
            "## AI Research Summary",
            "",
            f"Model: {saved['model']}",
            f"Chunks processed: {saved['total_chunks_processed']}",
            f"Generated: {saved['created_at']}",
            ""
        ]

        for section in SUMMARY_SECTIONS:
            lines.extend([
                f"## {section}",
                "",
                saved["summary"].get(section, ""),
                ""
            ])

        markdown = "\n".join(lines)

        safe_name = "".join(
            character if character.isalnum() or character in "-_ " else "_"
            for character in paper["title"]
        ).strip()

        return PlainTextResponse(
            content=markdown,
            media_type="text/markdown",
            headers={
                "Content-Disposition":
                    f'attachment; filename="{safe_name or "research_summary"}.md"'
            }
        )

    finally:
        connection.close()
