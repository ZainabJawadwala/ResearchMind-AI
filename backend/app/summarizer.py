import requests
import json
import time

# ==========================================
# RESEARCHMIND AI CONFIGURATION
# ==========================================

OLLAMA_URL = "http://localhost:11434/api/generate"
MODEL_NAME = "llama3.2:3b"

MISSING = "Not explicitly mentioned in the paper."

SUMMARY_FIELDS = [
    "Research Overview",
    "Problem Statement",
    "Research Objectives",
    "Methodology",
    "Algorithms and Technologies Used",
    "Key Findings",
    "Limitations",
    "Future Scope"
]


# ==========================================
# DOCUMENT TEXT OPTIMIZATION
# ==========================================

def prepare_document_text(text):

    text = text.strip()

    if len(text) <= 6000:
        return text

    beginning = text[:3000]

    middle_position = len(text) // 2

    middle = text[
        middle_position - 600:
        middle_position + 600
    ]

    ending = text[-1800:]

    selected_text = f"""
DOCUMENT BEGINNING:

{beginning}

DOCUMENT MIDDLE:

{middle}

DOCUMENT END:

{ending}
"""

    return selected_text


# ==========================================
# OLLAMA AI REQUEST
# ==========================================

def call_ollama(prompt, max_tokens=1200):

    payload = {
        "model": MODEL_NAME,
        "prompt": prompt,
        "stream": False,
        "format": "json",
        "keep_alive": "10m",
        "options": {
            "temperature": 0,
            "num_ctx": 4096,
            "num_predict": max_tokens
        }
    }

    last_error = "Unknown AI error"

    for attempt in range(1, 3):

        try:

            print(
                f"[ResearchMind] AI request {attempt}/2",
                flush=True
            )

            response = requests.post(
                OLLAMA_URL,
                json=payload,
                timeout=600
            )

            response.raise_for_status()

            result = response.json()

            generated_text = result.get("response", "")

            if not generated_text.strip():
                raise ValueError("AI returned an empty response.")

            return json.loads(generated_text)

        except (
            requests.exceptions.RequestException,
            ValueError,
            json.JSONDecodeError
        ) as error:

            last_error = str(error)

            print(
                f"[ResearchMind] AI attempt failed: {last_error}",
                flush=True
            )

            if attempt < 2:
                time.sleep(3)

    raise RuntimeError(
        f"AI summarization failed: {last_error}"
    )


# ==========================================
# GENERATE FINAL RESEARCH SUMMARY
# ==========================================

def create_final_summary(document_text):

    prompt = f"""
You are ResearchMind AI, an academic research assistant.

Analyze the supplied document and create a detailed,
accurate and structured research summary.

Return exactly these eight JSON fields:

{{
    "Research Overview": "string",
    "Problem Statement": "string",
    "Research Objectives": "string",
    "Methodology": "string",
    "Algorithms and Technologies Used": "string",
    "Key Findings": "string",
    "Limitations": "string",
    "Future Scope": "string"
}}

RULES:

1. Use only information supported by the document.
2. Never invent facts or results.
3. Preserve important technical terminology.
4. Explain the methodology clearly.
5. Mention algorithms and technologies actually used.
6. Include important research findings.
7. Do not repeat the same information.
8. Keep each section informative but concise.
9. If information is unavailable, write:
   "{MISSING}"
10. Return valid JSON only.
11. Fill all eight fields.

DOCUMENT:

{document_text}
"""

    result = call_ollama(prompt)

    summary = {}

    for field in SUMMARY_FIELDS:

        value = result.get(field, MISSING)

        if not isinstance(value, str) or not value.strip():
            value = MISSING

        summary[field] = value.strip()

    return summary


# ==========================================
# MAIN SUMMARY GENERATION FUNCTION
# ==========================================

def generate_research_summary(paper_text):

    if not paper_text or not paper_text.strip():

        raise ValueError(
            "Document text cannot be empty."
        )

    print(
        "[ResearchMind] Starting fast summarization...",
        flush=True
    )

    print(
        f"[ResearchMind] Original document: {len(paper_text)} characters",
        flush=True
    )

    # Prepare a smaller document input

    selected_text = prepare_document_text(paper_text)

    print(
        f"[ResearchMind] Selected text: {len(selected_text)} characters",
        flush=True
    )

    # Generate all eight sections in one AI request

    print(
        "[ResearchMind] Generating eight summary sections...",
        flush=True
    )

    final_summary = create_final_summary(selected_text)

    print(
        "[ResearchMind] Summary completed successfully.",
        flush=True
    )

    return {
        "status": "success",
        "model": MODEL_NAME,
        "total_chunks_processed": 1,
        "summary": final_summary
    }