import json
import requests

from typing import Optional
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.database import get_connection


router = APIRouter(prefix="/lab", tags=["AI Research Lab"])

OLLAMA_URL = "http://localhost:11434/api/generate"
MODEL_NAME = "llama3.2:3b"


class LabRequest(BaseModel):
    question: str = Field(min_length=5, max_length=1500)
    paper_id: Optional[int] = None


def send_event(event, data):
    return (
        f"event: {event}\n"
        f"data: {json.dumps(data, ensure_ascii=False)}\n\n"
    )


def get_paper_context(paper_id):

    if paper_id is None:
        return None, None

    connection = get_connection()

    try:
        paper = connection.execute(
            """
            SELECT id, title, extracted_text
            FROM papers
            WHERE id = ?
            """,
            (paper_id,)
        ).fetchone()

    finally:
        connection.close()

    if paper is None:
        raise HTTPException(
            status_code=404,
            detail="Selected research paper was not found."
        )

    text = paper["extracted_text"] or ""

    if not text.strip():
        raise HTTPException(
            status_code=422,
            detail="The selected paper has no readable text."
        )

    # Use the beginning and end of the document.
    context = text[:6500]

    if len(text) > 8500:
        context += "\n\nDOCUMENT END:\n" + text[-2000:]

    return paper["title"], context


def ask_ollama(prompt, max_tokens=220):

    response = requests.post(
        OLLAMA_URL,
        json={
            "model": MODEL_NAME,
            "prompt": prompt,
            "stream": False,
            "keep_alive": "30m",
            "options": {
                "temperature": 0.2,
                "num_ctx": 4096,
                "num_predict": max_tokens
            }
        },
        timeout=180
    )

    response.raise_for_status()

    answer = response.json().get("response", "").strip()

    if not answer:
        raise ValueError("The AI agent returned an empty response.")

    return answer


def run_agent(role, question, context):

    if context:

        source = f"""
RESEARCH PAPER:
{context}
"""

    else:

        source = """
No specific paper was selected.
Use your general knowledge and clearly distinguish
established information from suggestions.
"""

    prompt = f"""
You are a specialist AI research agent.

YOUR ROLE:
{role}

RESEARCH QUESTION:
{question}

SOURCE:
{source}

TASK:
Analyse the question from your specialist perspective.

RULES:
- Give useful and specific findings.
- Be concise.
- Do not invent research findings.
- Identify uncertainty when necessary.
- Use simple academic language.
"""

    return ask_ollama(prompt, 220)


def event_stream(question, context, paper_title):

    try:

        # ------------------------------------------
        # AGENT 1: RESEARCH ANALYST
        # ------------------------------------------

        yield send_event("progress", {
            "stage": "analyst",
            "status": "running",
            "message": "Research Analyst is analysing the question."
        })

        analyst_result = run_agent(
            "Research Analyst. Identify the main ideas, evidence, "
            "methods and possible solutions.",
            question,
            context
        )

        yield send_event("progress", {
            "stage": "analyst",
            "status": "done",
            "message": "Research analysis completed."
        })

        yield send_event("agent_result", {
            "agent": "analyst",
            "title": "Research Analyst",
            "result": analyst_result
        })

        # ------------------------------------------
        # AGENT 2: CRITICAL REVIEWER
        # ------------------------------------------

        yield send_event("progress", {
            "stage": "critic",
            "status": "running",
            "message": "Critical Reviewer is evaluating the findings."
        })

        critic_prompt = f"""
You are the Critical Reviewer in a multi-agent research system.

RESEARCH QUESTION:
{question}

RESEARCH ANALYST FINDINGS:
{analyst_result}

SOURCE MATERIAL:
{context or "General research question."}

Evaluate the analyst's findings.

Identify:
1. Weaknesses or missing information.
2. Possible alternative explanations.
3. Risks or limitations.
4. What should be verified.

Do not agree automatically.
Be constructive and concise.
"""

        critic_result = ask_ollama(
            critic_prompt,
            220
        )

        yield send_event("progress", {
            "stage": "critic",
            "status": "done",
            "message": "Critical review completed."
        })

        yield send_event("agent_result", {
            "agent": "critic",
            "title": "Critical Reviewer",
            "result": critic_result
        })

        # ------------------------------------------
        # AGENT 3: SYNTHESIS
        # ------------------------------------------

        yield send_event("progress", {
            "stage": "synthesis",
            "status": "running",
            "message": "Synthesis Agent is combining both perspectives."
        })

        synthesis_prompt = f"""
You are the final Synthesis Agent of ResearchMind AI.

RESEARCH QUESTION:
{question}

RESEARCH ANALYST:
{analyst_result}

CRITICAL REVIEWER:
{critic_result}

Create one final research conclusion.

Include:

1. Combined findings.
2. Points where the agents agree.
3. Important disagreements or uncertainties.
4. Final recommendation.

Use clear headings and simple academic language.
Do not invent facts.
Clearly mention limitations.

Provide a useful, structured final answer.
"""

        final_result = ask_ollama(
            synthesis_prompt,
            450
        )

        yield send_event("progress", {
            "stage": "synthesis",
            "status": "done",
            "message": "Final research synthesis completed."
        })

        # ------------------------------------------
        # FINAL RESULT
        # ------------------------------------------

        yield send_event("result", {
            "status": "success",
            "question": question,
            "paper_title": paper_title,
            "model": MODEL_NAME,
            "agents": [
                {
                    "name": "Research Analyst",
                    "result": analyst_result
                },
                {
                    "name": "Critical Reviewer",
                    "result": critic_result
                }
            ],
            "final_result": final_result
        })

    except requests.exceptions.ConnectionError:

        yield send_event("error", {
            "message": "Cannot connect to Ollama. Make sure Ollama is running."
        })

    except requests.exceptions.Timeout:

        yield send_event("error", {
            "message": "AI processing timed out. Please try again."
        })

    except Exception as error:

        yield send_event("error", {
            "message": str(error)
        })


@router.post("/run")
def run_research_lab(request: LabRequest):

    question = request.question.strip()

    if not question:
        raise HTTPException(
            status_code=400,
            detail="Please enter a research question."
        )

    paper_title, context = get_paper_context(
        request.paper_id
    )

    return StreamingResponse(
        event_stream(question, context, paper_title),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no"
        }
    )
