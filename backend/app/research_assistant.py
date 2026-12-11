import re
import requests

from typing import Optional, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.database import get_connection


# ==================================================
# CONFIGURATION
# ==================================================

router = APIRouter(
    prefix="/api/research-assistant",
    tags=["AI Research Assistant"]
)

OLLAMA_URL = "http://localhost:11434/api/generate"
MODEL_NAME = "llama3.2:3b"

SESSION = requests.Session()

MAX_CONTEXT_CHARS = 8500
MAX_CODE_SEGMENTS = 30


# ==================================================
# REQUEST MODEL
# ==================================================

class ResearchQuestion(BaseModel):

    paper_id: Optional[int] = None

    question: str = Field(
        min_length=2,
        max_length=2000
    )

    scope: Literal["auto", "general", "paper"] = "auto"


# ==================================================
# QUESTION DETECTION
# ==================================================

def is_paper_question(question: str) -> bool:

    patterns = [
        r"\bpaper\b",
        r"\bdocument\b",
        r"\bpdf\b",
        r"\bfile\b",
        r"\bin it\b",
        r"\bin this\b",
        r"\bmentioned\b",
        r"\baccording to\b",
        r"\bfrom the document\b",
        r"\bthis research\b",
        r"\bthis paper\b",
        r"\bwhat code\b",
        r"\bwhich code\b",
        r"\bexplain the code\b",
        r"\bexamples in\b",
        r"\bmethodology\b",
        r"\bfindings\b",
        r"\blimitations\b",
        r"\bobjective\b"
    ]

    question = question.lower()

    return any(
        re.search(pattern, question)
        for pattern in patterns
    )


def is_code_question(question: str) -> bool:

    keywords = [
        "code",
        "program",
        "programming",
        "syntax",
        "function",
        "example",
        "implementation",
        "script"
    ]

    question = question.lower()

    return any(
        keyword in question
        for keyword in keywords
    )


# ==================================================
# DOCUMENT CHUNKING
# ==================================================

def split_into_chunks(
    text: str,
    chunk_size: int = 1800
):

    if not text:
        return []

    paragraphs = text.splitlines()

    chunks = []
    current_chunk = ""

    for paragraph in paragraphs:

        paragraph = paragraph.strip()

        if not paragraph:
            continue

        if len(current_chunk) + len(paragraph) <= chunk_size:

            current_chunk += paragraph + "\n"

        else:

            if current_chunk.strip():
                chunks.append(current_chunk.strip())

            current_chunk = paragraph + "\n"

    if current_chunk.strip():
        chunks.append(current_chunk.strip())

    return chunks


# ==================================================
# CODE DETECTION
# ==================================================

CODE_PATTERNS = [

    r"^\s*(?:\d+\s+)?(?:>>>|\.\.\.)",

    r"^\s*(?:\d+\s+)?print\s*\(",

    r"^\s*def\s+\w+\s*\(",

    r"^\s*class\s+\w+",

    r"^\s*import\s+\w+",

    r"^\s*from\s+\S+\s+import\b",

    r"^\s*if\s+.+:",

    r"^\s*elif\s+.+:",

    r"^\s*else\s*:",

    r"^\s*for\s+.+:",

    r"^\s*while\s+.+:",

    r"^\s*return\b",

    r"^\s*#include\s*<",

    r"^\s*public\s+static\b",

    r"^\s*int\s+main\s*\(",

    r"^\s*console\.log\s*\(",

    r"^\s*(?:var|let|const)\s+\w+",

    r"^\s*SELECT\s+.+\bFROM\b"
]


def contains_code(text: str) -> bool:

    for line in text.splitlines():

        for pattern in CODE_PATTERNS:

            if re.search(
                pattern,
                line,
                re.IGNORECASE
            ):
                return True

    return False


# ==================================================
# RETRIEVE CODE EXAMPLES IN DOCUMENT ORDER
# ==================================================

def retrieve_code_passages(text: str):

    lines = text.splitlines()

    segments = []

    for index, line in enumerate(lines):

        is_code = False

        for pattern in CODE_PATTERNS:

            if re.search(
                pattern,
                line,
                re.IGNORECASE
            ):
                is_code = True
                break

        if not is_code:
            continue

        # Include nearby explanation and example headings.
        start = max(0, index - 5)
        end = min(len(lines), index + 3)

        segments.append((start, end))

    if not segments:
        return []

    # Merge overlapping segments.
    merged = []

    for start, end in segments:

        if merged and start <= merged[-1][1]:

            merged[-1] = (
                merged[-1][0],
                max(merged[-1][1], end)
            )

        else:

            merged.append((start, end))

    passages = []
    total_chars = 0

    for start, end in merged[:MAX_CODE_SEGMENTS]:

        content = "\n".join(
            lines[start:end]
        ).strip()

        if not content:
            continue

        if total_chars + len(content) > MAX_CONTEXT_CHARS:
            break

        passages.append({
            "chunk_number": start + 1,
            "content": content
        })

        total_chars += len(content)

    return passages


# ==================================================
# RETRIEVE RELEVANT GENERAL PASSAGES
# ==================================================

def retrieve_relevant_passages(
    text: str,
    question: str,
    limit: int = 6
):

    if is_code_question(question):

        return retrieve_code_passages(text)

    chunks = split_into_chunks(text)

    if not chunks:
        return []

    question_words = set(
        re.findall(
            r"\b[a-zA-Z0-9_]+\b",
            question.lower()
        )
    )

    stop_words = {
        "what", "which", "where", "when",
        "who", "why", "how", "does", "do",
        "is", "are", "the", "a", "an",
        "in", "on", "of", "to", "for",
        "and", "or", "it", "this", "that",
        "with", "from", "explain", "tell",
        "me", "about", "mentioned", "document",
        "paper", "please", "used"
    }

    keywords = question_words - stop_words

    # Basic related-word expansion.
    expansions = {
        "methodology": ["method", "approach", "technique"],
        "objective": ["aim", "purpose", "goal"],
        "findings": ["results", "outcomes", "observations"],
        "limitations": ["limitations", "challenges", "drawbacks"],
        "conclusion": ["conclusion", "summary", "future work"]
    }

    expanded_keywords = set(keywords)

    for keyword in keywords:

        if keyword in expansions:

            expanded_keywords.update(
                expansions[keyword]
            )

    scored_chunks = []

    for index, chunk in enumerate(chunks):

        chunk_lower = chunk.lower()

        score = 0

        for keyword in expanded_keywords:

            if len(keyword) > 2 and keyword in chunk_lower:

                score += chunk_lower.count(keyword)

        if score > 0:

            scored_chunks.append(
                (index, score)
            )

    if not scored_chunks:
        return []

    scored_chunks.sort(
        key=lambda item: item[1],
        reverse=True
    )

    selected_indices = set()

    for index, score in scored_chunks[:limit]:

        selected_indices.add(index)

        if index > 0:
            selected_indices.add(index - 1)

        if index + 1 < len(chunks):
            selected_indices.add(index + 1)

    # Restore the original document order.
    ordered_indices = sorted(selected_indices)

    passages = []
    total_chars = 0

    for index in ordered_indices:

        content = chunks[index]

        if total_chars + len(content) > MAX_CONTEXT_CHARS:
            break

        passages.append({
            "chunk_number": index + 1,
            "content": content
        })

        total_chars += len(content)

    return passages


# ==================================================
# GENERATE ANSWER USING OLLAMA
# ==================================================

def generate_answer(
    question: str,
    passages: Optional[list] = None
):

    if passages:

        document_context = "\n\n".join(

            [
                (
                    f"DOCUMENT SECTION {passage['chunk_number']}:\n"
                    f"{passage['content']}"
                )

                for passage in passages
            ]

        )

        code_question = is_code_question(question)

        if code_question:

            instructions = """
Answer in the exact order of the code examples in the document.

For every example:
1. Give its original heading or section number if available.
2. Show the original code in a fenced code block.
3. Explain what the code does.
4. Explain its output if the document provides one.

Do not skip examples that appear in the supplied context.
Do not invent missing code.
Keep the explanation clear and easy to understand.
"""

        else:

            instructions = """
Answer using the supplied document content.

Use:
- Clear headings.
- Numbered points.
- Short paragraphs.
- Simple explanations.

Follow the document's original order.
Do not invent information.
"""

        prompt = f"""
You are ResearchMind AI.

QUESTION:
{question}

DOCUMENT CONTENT:
{document_context}

INSTRUCTIONS:
{instructions}

If the supplied content does not contain the answer,
say so clearly.

Write a well-structured answer in Markdown.
"""

    else:

        prompt = f"""
You are ResearchMind AI, an academic research assistant.

QUESTION:
{question}

Give a correct, direct and clearly structured answer.

Use simple language, headings and examples where useful.
Write in Markdown.
"""


    # ==================================================
    # OLLAMA REQUEST
    # ==================================================

    try:

        response = SESSION.post(

            OLLAMA_URL,

            json={

                "model": MODEL_NAME,

                "prompt": prompt,

                "stream": False,

                "keep_alive": "30m",

                "options": {

                    "temperature": 0.1,

                    "num_ctx": 4096,

                    "num_predict": 650

                }

            },

            timeout=180

        )

        response.raise_for_status()

        result = response.json()

        answer = result.get(
            "response",
            ""
        ).strip()

        if not answer:

            raise HTTPException(
                status_code=502,
                detail="The AI model returned an empty answer."
            )

        return answer

    except requests.exceptions.Timeout:

        raise HTTPException(
            status_code=504,
            detail="AI response timed out. Please try again."
        )

    except requests.exceptions.ConnectionError:

        raise HTTPException(
            status_code=503,
            detail="Cannot connect to Ollama. Make sure Ollama is running."
        )

    except requests.exceptions.RequestException as error:

        raise HTTPException(
            status_code=503,
            detail=f"AI service error: {str(error)}"
        )


# ==================================================
# HEALTH CHECK
# ==================================================

@router.get("/health")
def research_assistant_health():

    return {

        "status": "healthy",

        "assistant": "ResearchMind AI",

        "model": MODEL_NAME,

        "general_questions": True,

        "paper_questions": True,

        "sequential_answers": True,

        "optimized_retrieval": True

    }


# ==================================================
# ASK RESEARCH ASSISTANT
# ==================================================

@router.post("/ask")
def ask_research_assistant(request: ResearchQuestion):

    question = request.question.strip()

    if not question:

        raise HTTPException(
            status_code=400,
            detail="Please enter a question."
        )

    # Determine question scope.
    if request.scope == "paper":

        use_paper = True

    elif request.scope == "general":

        use_paper = False

    else:

        use_paper = (
            request.paper_id is not None
            and is_paper_question(question)
        )

    paper_title = None
    passages = []

    # ==================================================
    # PAPER QUESTIONS
    # ==================================================

    if use_paper:

        if request.paper_id is None:

            raise HTTPException(
                status_code=400,
                detail="Please select a research paper first."
            )

        connection = get_connection()

        try:

            paper = connection.execute(

                """
                SELECT id, title, extracted_text
                FROM papers
                WHERE id = ?
                """,

                (request.paper_id,)

            ).fetchone()

        finally:

            connection.close()

        if paper is None:

            raise HTTPException(
                status_code=404,
                detail="Research paper not found."
            )

        extracted_text = paper["extracted_text"]

        if not extracted_text:

            raise HTTPException(
                status_code=422,
                detail="No readable text was found in this paper."
            )

        paper_title = paper["title"]

        passages = retrieve_relevant_passages(
            extracted_text,
            question
        )

        if not passages:

            raise HTTPException(
                status_code=404,
                detail="No relevant information was found in this paper."
            )

        answer = generate_answer(
            question,
            passages
        )

        sources = [

            {
                "section": passage["chunk_number"],
                "content": passage["content"]
            }

            for passage in passages

        ]

        mode = "paper"

    # ==================================================
    # GENERAL QUESTIONS
    # ==================================================

    else:

        answer = generate_answer(question)

        sources = []

        mode = "general"

    # ==================================================
    # API RESPONSE
    # ==================================================

    return {

        "status": "success",

        "question": question,

        "answer": answer,

        "mode": mode,

        "paper_title": paper_title,

        "model": MODEL_NAME,

        "sources": sources

    }
from app.Multi_agent import router as research_lab_router
router.include_router(research_lab_router)