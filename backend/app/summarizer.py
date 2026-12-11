
import json
import re
import requests

# ==========================================================
# RESEARCHMIND AI - CONFIGURATION
# ==========================================================

OLLAMA_URL = "http://localhost:11434/api/generate"

MODEL_NAME = "llama3.2:3b"

REQUEST_TIMEOUT = 300

MISSING = (
    "The document does not provide enough information "
    "to establish this."
)

# ==========================================================
# SUMMARY FIELDS
# ==========================================================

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

# ==========================================================
# COMPARISON FIELDS
# ==========================================================

COMPARISON_FIELDS = [
    "Research Objectives",
    "Problem Statements",
    "Methodologies",
    "Algorithms and Technologies",
    "Datasets",
    "Key Findings",
    "Limitations",
    "Future Scope",
    "Similarities",
    "Differences",
    "Strengths and Weaknesses",
    "Overall Conclusion"
]

# ==========================================================
# JSON RESPONSE HANDLER
# ==========================================================

def parse_json_response(raw_response):

    if not isinstance(raw_response, str):
        raise ValueError("AI returned an invalid response.")

    raw_response = raw_response.strip()

    if not raw_response:
        raise ValueError("AI returned an empty response.")

    # Remove Markdown code fences if present.
    raw_response = re.sub(
        r"^```(?:json)?\s*",
        "",
        raw_response,
        flags=re.IGNORECASE
    )

    raw_response = re.sub(
        r"\s*```$",
        "",
        raw_response
    )

    try:
        data = json.loads(raw_response)

    except json.JSONDecodeError:

        # Try extracting the JSON object.
        start = raw_response.find("{")
        end = raw_response.rfind("}")

        if start == -1 or end <= start:
            raise ValueError(
                "AI did not return valid JSON."
            )

        data = json.loads(
            raw_response[start:end + 1]
        )

    if not isinstance(data, dict):
        raise ValueError(
            "AI response must be a JSON object."
        )

    return data

# ==========================================================
# OLLAMA AI CONNECTION
# ==========================================================

def call_ollama(prompt, max_tokens=1200):

    payload = {
        "model": MODEL_NAME,
        "prompt": prompt,
        "stream": False,
        "format": "json",
        "keep_alive": "10m",
        "options": {
            "temperature": 0.1,
            "num_ctx": 4096,
            "num_predict": max_tokens
        }
    }

    print(
        "[ResearchMind] Sending request to Ollama...",
        flush=True
    )

    try:

        response = requests.post(
            OLLAMA_URL,
            json=payload,
            timeout=REQUEST_TIMEOUT
        )

        response.raise_for_status()

        result = response.json()

        generated_text = result.get("response", "")

        return parse_json_response(generated_text)

    except requests.exceptions.Timeout as error:

        raise RuntimeError(
            "Ollama request timed out. "
            "Try using a shorter document."
        ) from error

    except requests.exceptions.ConnectionError as error:

        raise RuntimeError(
            "Unable to connect to Ollama. "
            "Make sure Ollama is running."
        ) from error

    except requests.exceptions.RequestException as error:

        raise RuntimeError(
            f"Ollama request failed: {error}"
        ) from error

    except (ValueError, json.JSONDecodeError) as error:

        raise RuntimeError(
            f"Unable to process AI response: {error}"
        ) from error

# ==========================================================
# TEXT CONVERSION HELPER
# ==========================================================

def convert_to_text(value):

    if value is None:
        return ""

    if isinstance(value, list):

        return "\n".join(
            f"- {item}" for item in value
        )

    if isinstance(value, dict):

        return json.dumps(
            value,
            ensure_ascii=False
        )

    return str(value).strip()

# ==========================================================
# DOCUMENT TEXT PREPARATION
# ==========================================================

def prepare_document_text(text, max_chars=6000):

    if not isinstance(text, str):
        return ""

    text = text.strip()

    if len(text) <= max_chars:
        return text

    # Preserve beginning, middle and ending sections.
    first_part = text[:3000]

    middle = len(text) // 2

    middle_part = text[
        middle - 600:middle + 600
    ]

    last_part = text[-1800:]

    return (
        first_part
        + "\n\n[Middle section]\n\n"
        + middle_part
        + "\n\n[Final section]\n\n"
        + last_part
    )

# ==========================================================
# RESEARCH PAPER SUMMARY
# ==========================================================

def generate_research_summary(paper_text):

    if not isinstance(paper_text, str):
        raise ValueError(
            "Document text must be a string."
        )

    if not paper_text.strip():
        raise ValueError(
            "Document text cannot be empty."
        )

    print(
        "[ResearchMind] Starting research summary...",
        flush=True
    )

    document_text = prepare_document_text(
        paper_text
    )

    prompt = f"""
You are ResearchMind AI, an academic research
analysis assistant.

Analyse the supplied document and return valid JSON
containing exactly these eight fields:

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

IMPORTANT INSTRUCTIONS:

1. Explain the actual purpose of the document.
2. Identify the main problem being addressed.
3. Explain the research objectives.
4. Describe the methodology actually discussed.
5. Identify algorithms, technologies and tools.
6. Explain the important findings.
7. Mention only supported limitations.
8. Explain future scope when supported.
9. Do not invent experiments, datasets or results.
10. If the document is a textbook, explain its
    educational purpose and topics.
11. Use simple but professional academic language.
12. Return valid JSON only.

DOCUMENT:

{document_text}
"""

    result = call_ollama(
        prompt,
        max_tokens=1200
    )

    summary = {}

    for field in SUMMARY_FIELDS:

        value = convert_to_text(
            result.get(field)
        )

        summary[field] = value or MISSING

    print(
        "[ResearchMind] Summary completed.",
        flush=True
    )

    return {
        "status": "success",
        "model": MODEL_NAME,
        "total_chunks_processed": 1,
        "summary": summary
    }

# ==========================================================
# PAPER COMPARISON TEXT PREPARATION
# ==========================================================

def prepare_comparison_text(paper, index):

    if not isinstance(paper, dict):

        raise ValueError(
            f"Invalid document at position {index}."
        )

    title = (
        paper.get("title")
        or paper.get("filename")
        or f"Document {index}"
    )

    text = paper.get("extracted_text") or ""

    if not isinstance(text, str) or not text.strip():

        raise ValueError(
            f"No readable text found in {title}."
        )

    selected_text = prepare_document_text(
        text,
        max_chars=3000
    )

    return {
        "title": str(title),
        "text": selected_text
    }

# ==========================================================
# AI PAPER COMPARISON
# ==========================================================

def generate_paper_comparison(papers):

    if not isinstance(papers, list):

        raise ValueError(
            "Documents must be provided as a list."
        )

    if len(papers) < 2 or len(papers) > 4:

        raise ValueError(
            "Select between 2 and 4 documents."
        )

    print(
        "[ResearchMind] Preparing document comparison...",
        flush=True
    )

    documents = []

    for index, paper in enumerate(papers, 1):

        documents.append(
            prepare_comparison_text(
                paper,
                index
            )
        )

    documents_text = json.dumps(
        documents,
        ensure_ascii=False,
        indent=2
    )

    prompt = f"""
You are ResearchMind AI, an academic document
comparison assistant.

Compare all the supplied documents carefully.

Return valid JSON containing exactly these
12 fields:

{{
    "Research Objectives": "string",
    "Problem Statements": "string",
    "Methodologies": "string",
    "Algorithms and Technologies": "string",
    "Datasets": "string",
    "Key Findings": "string",
    "Limitations": "string",
    "Future Scope": "string",
    "Similarities": "string",
    "Differences": "string",
    "Strengths and Weaknesses": "string",
    "Overall Conclusion": "string"
}}

COMPARISON REQUIREMENTS:

1. Research Objectives:
Explain the objectives of each document.

2. Problem Statements:
Identify the problems addressed by each document.

3. Methodologies:
Compare their methods and approaches.

4. Algorithms and Technologies:
Compare algorithms, programming languages,
frameworks and technologies.

5. Datasets:
Identify datasets only when actually provided.

6. Key Findings:
Explain the important findings of each document.

7. Limitations:
Mention supported limitations only.

8. Future Scope:
Explain future research directions where supported.

9. Similarities:
Identify common topics, concepts and approaches.

10. Differences:
Explain differences in coverage, depth and purpose.

11. Strengths and Weaknesses:
Discuss supported strengths and weaknesses.

12. Overall Conclusion:
Give a balanced comparison of all documents.

IMPORTANT RULES:

- Read and compare every supplied document.
- Mention document titles.
- Do not invent experiments or results.
- Do not assume discussed algorithms were implemented.
- Do not treat textbooks as research papers.
- Do not treat missing information as a weakness.
- Use meaningful and specific comparisons.
- Use clear academic language.
- Return valid JSON only.
- Fill all twelve fields.

DOCUMENTS:

{documents_text}
"""

    print(
        "[ResearchMind] Starting AI comparison...",
        flush=True
    )

    result = call_ollama(
        prompt,
        max_tokens=1500
    )

    comparison = {}

    for field in COMPARISON_FIELDS:

        value = convert_to_text(
            result.get(field)
        )

        comparison[field] = value or MISSING

    print(
        "[ResearchMind] Document comparison completed.",
        flush=True
    )

    return {
        "status": "success",
        "model": MODEL_NAME,
        "total_documents": len(papers),
        "comparison": comparison
    }

# ==========================================================
# END OF RESEARCHMIND AI SUMMARIZER
# ==========================================================