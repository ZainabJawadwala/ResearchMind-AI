# ResearchMind AI
### AI-Powered Academic Research Platform

ResearchMind AI is an AI-powered academic research platform designed to make discovering, exploring, managing and understanding research papers easier. It brings academic research resources and AI-powered assistance together in one platform.

## Key Features

- **Research Paper Search:** Search academic publications using keywords and research topics.
- **Academic Paper Discovery:** Retrieve research publications and related information through the OpenAlex API.
- **Research Assistant:** Provides an interface for AI-assisted academic research.
- **Paper Library:** Organize and access research papers.
- **Paper Upload:** Upload research documents to the platform.
- **Paper Comparison:** Compare research papers to explore their similarities and differences.
- **Dashboard:** Access research-related information through a centralized interface.

## Project Architecture

The project follows a full-stack architecture:

- **Frontend:** React.js provides the user interface and interactive components.
- **Backend:** FastAPI handles API requests and application logic.
- **External API:** OpenAlex provides access to academic publication data.
- **Database:** SQLite supports data storage.

## Project Structure

```text
ResearchMind-AI/
│
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── database.py
│   │   ├── Multi_agent.py
│   │   ├── research_assistant.py
│   │   └── summarizer.py
│   ├── tests/
│   └── requirements.txt
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── papers/
│   │   ├── App.jsx
│   │   ├── App.css
│   │   ├── api.js
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
│
└── README.md
```

## Installation and Setup

### Prerequisites

Make sure you have installed:

- Python
- Node.js and npm
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/ZainabJawadwala/ResearchMind-AI.git
```

```bash
cd ResearchMind-AI
```

### 2. Set Up the Backend

Open a terminal:

```bash
cd backend
```

Create a virtual environment:

```bash
python -m venv venv
```

Activate it on Windows:

```powershell
venv\Scripts\activate
```

Install the dependencies:

```bash
pip install -r requirements.txt
```

Start the FastAPI server:

```bash
uvicorn app.main:app --reload
```

Backend URL:

`http://127.0.0.1:8000`

API documentation:

`http://127.0.0.1:8000/docs`

### 3. Set Up the Frontend

Open another terminal:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Open the local URL displayed in your terminal to access the application.

## External API

ResearchMind AI integrates with the **OpenAlex API** to retrieve academic research publications and related metadata.

Official API documentation: https://docs.openalex.org/

## Project Objective

The objective of ResearchMind AI is to simplify academic research by bringing paper discovery, research management and AI-assisted research capabilities into a single platform.

## Future Enhancements

- Advanced AI-powered paper summarization.
- Improved research recommendations.
- More detailed paper comparison capabilities.
- Enhanced multi-agent research workflows.
- Better research analytics and visualization.

## Author

**Zainab Jawadwala**  
BCA – Artificial Intelligence and Machine Learning

GitHub: https://github.com/ZainabJawadwala

---

*ResearchMind AI – Making Academic Research Smarter and Simpler.*
