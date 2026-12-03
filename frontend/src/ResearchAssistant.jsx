import { useEffect, useRef, useState } from 'react';

import {
  BrainCircuit,
  Send,
  FileText,
  Sparkles,
  User,
  LoaderCircle,
  BookOpen
} from 'lucide-react';

import api from './api';
import './ResearchAssistant.css';


// --------------------------------------------------
// MARKDOWN FORMATTING
// --------------------------------------------------

function formatInline(text) {

  const parts = text.split(
    /(\*\*.*?\*\*|`[^`]+`|\*[^*]+\*)/g
  );

  return parts.map((part, index) => {

    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }

    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={index} className="answer-inline-code">
          {part.slice(1, -1)}
        </code>
      );
    }

    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={index}>{part.slice(1, -1)}</em>;
    }

    return part;
  });
}


// --------------------------------------------------
// RENDER AI ANSWER
// --------------------------------------------------

function FormattedAnswer({ content }) {

  if (!content) return null;

  const normalized = content
    .replace(/\\\*\*/g, '**')
    .replace(/\\\*/g, '*')
    .replace(/\\`/g, '`')
    .trim();

  const blocks = normalized.split(/```([\s\S]*?)```/g);

  return (
    <div className="formatted-answer">

      {blocks.map((block, blockIndex) => {

        if (blockIndex % 2 === 1) {

          const lines = block.split('\n');

          const language = lines[0].trim();

          const code = language
            ? lines.slice(1).join('\n')
            : block;

          return (
            <pre className="answer-code-block" key={blockIndex}>
              <code>{code.trim()}</code>
            </pre>
          );
        }

        const lines = block.split('\n');
        const elements = [];

        let listItems = [];
        let listType = null;

        const flushList = () => {

          if (listItems.length === 0) return;

          const ListTag = listType === 'ordered' ? 'ol' : 'ul';

          elements.push(
            <ListTag key={`list-${blockIndex}-${elements.length}`}>
              {listItems.map((item, index) => (
                <li key={index}>{formatInline(item)}</li>
              ))}
            </ListTag>
          );

          listItems = [];
          listType = null;
        };

        lines.forEach((line, index) => {

          const trimmed = line.trim();

          if (!trimmed) {
            flushList();
            return;
          }

          const heading = trimmed.match(/^(#{1,3})\s+(.+)/);

          if (heading) {

            flushList();

            const level = heading[1].length;
            const title = heading[2];

            const HeadingTag = `h${level + 1}`;

            elements.push(
              <HeadingTag key={`${blockIndex}-heading-${index}`}>
                {formatInline(title)}
              </HeadingTag>
            );

            return;
          }

          const ordered = trimmed.match(/^\d+[\.)]\s+(.+)/);

          const unordered = trimmed.match(/^[-*•]\s+(.+)/);

          if (ordered) {

            if (listType !== 'ordered') {
              flushList();
              listType = 'ordered';
            }

            listItems.push(ordered[1]);
            return;
          }

          if (unordered) {

            if (listType !== 'unordered') {
              flushList();
              listType = 'unordered';
            }

            listItems.push(unordered[1]);
            return;
          }

          flushList();

          elements.push(
            <p key={`${blockIndex}-paragraph-${index}`}>
              {formatInline(trimmed)}
            </p>
          );

        });

        flushList();

        return (
          <div key={blockIndex}>
            {elements}
          </div>
        );

      })}

    </div>
  );
}


// --------------------------------------------------
// MAIN COMPONENT
// --------------------------------------------------

function ResearchAssistant({ onOpenLibrary }) {

  const [papers, setPapers] = useState([]);
  const [selectedPaper, setSelectedPaper] = useState('');
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);

  const [loadingPapers, setLoadingPapers] = useState(true);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');

  const messagesEndRef = useRef(null);

  useEffect(() => {
    fetchPapers();
  }, []);

  useEffect(() => {

    messagesEndRef.current?.scrollIntoView({
      behavior: 'smooth'
    });

  }, [messages, asking]);


  // --------------------------------------------------
  // LOAD PAPERS
  // --------------------------------------------------

  const fetchPapers = async () => {

    try {

      const response = await api.get('/api/papers/library');

      const savedPapers = response.data.papers || [];

      setPapers(savedPapers);

      if (savedPapers.length > 0) {
        setSelectedPaper(String(savedPapers[0].id));
      }

    } catch (err) {

      console.error('Unable to load papers:', err);

      setError('Unable to load your research library.');

    } finally {

      setLoadingPapers(false);

    }
  };


  // --------------------------------------------------
  // CHANGE PAPER
  // --------------------------------------------------

  const handlePaperChange = (event) => {

    setSelectedPaper(event.target.value);

    setMessages([]);
    setError('');

  };


  // --------------------------------------------------
  // ASK AI
  // --------------------------------------------------

  const handleAsk = async (event) => {

    event.preventDefault();

    const trimmedQuestion = question.trim();

    if (!trimmedQuestion || !selectedPaper || asking) {
      return;
    }

    setMessages(previous => [
      ...previous,
      {
        role: 'user',
        content: trimmedQuestion
      }
    ]);

    setQuestion('');
    setAsking(true);
    setError('');

    try {

      const response = await api.post(
        '/api/research-assistant/ask',
        {
          paper_id: Number(selectedPaper),
          question: trimmedQuestion,
          scope: 'auto'
        }
      );

      const data = response.data;

      setMessages(previous => [
        ...previous,
        {
          role: 'assistant',
          content: data.answer || 'No answer was generated.',

          // Backend returns section and content.
          sources: (data.sources || []).map((source, index) => ({
            number:
              source.section ??
              source.passage_number ??
              index + 1,

            content:
              source.content ??
              source.passage ??
              source.text ??
              ''
          })).filter(source => source.content.trim()),

          model: data.model
        }
      ]);

    } catch (err) {

      console.error('Research assistant error:', err);

      setError(
        err.response?.data?.detail ||
        'Unable to generate an answer. Please try again.'
      );

    } finally {

      setAsking(false);

    }
  };


  // --------------------------------------------------
  // SELECTED PAPER
  // --------------------------------------------------

  const selectedPaperDetails = papers.find(
    paper => String(paper.id) === selectedPaper
  );


  // --------------------------------------------------
  // UI
  // --------------------------------------------------

  return (

    <section className="research-assistant">

      <div className="assistant-heading">

        <div className="assistant-heading-icon">
          <BrainCircuit size={26} />
        </div>

        <div>

          <p className="assistant-eyebrow">
            YOUR PERSONAL RESEARCH COMPANION
          </p>

          <h1>AI Research Assistant</h1>

          <p>
            Ask questions, understand difficult concepts and explore
            your research papers with AI.
          </p>

        </div>

      </div>


      <div className="assistant-workspace">

        {/* PAPER SELECTOR */}

        <div className="assistant-paper-bar">

          <div className="paper-selector-label">

            <BookOpen size={19} />

            <span>Select Research Paper</span>

          </div>

          {loadingPapers ? (

            <p>Loading your papers...</p>

          ) : papers.length > 0 ? (

            <select
              value={selectedPaper}
              onChange={handlePaperChange}
              disabled={asking}
            >

              {papers.map(paper => (

                <option key={paper.id} value={paper.id}>
                  {paper.title}
                </option>

              ))}

            </select>

          ) : (

            <div className="assistant-empty-library">

              <p>No research papers found in My Library.</p>

              <button
                type="button"
                onClick={onOpenLibrary}
              >
                Open My Library
              </button>

            </div>

          )}

        </div>


        {/* SELECTED PAPER */}

        {selectedPaperDetails && (

          <div className="selected-paper-info">

            <FileText size={17} />

            <span>
              Currently analysing:
              <strong> {selectedPaperDetails.title}</strong>
            </span>

          </div>

        )}


        {/* CHAT AREA */}

        <div className="assistant-chat">

          {messages.length === 0 && (

            <div className="assistant-welcome">

              <div className="assistant-welcome-icon">
                <Sparkles size={30} />
              </div>

              <h2>What would you like to understand?</h2>

              <p>
                Select a research paper and ask the AI assistant
                anything about its content.
              </p>

              <div className="suggestion-grid">

                {[
                  'What code is mentioned in this document? Explain each example in order.',
                  'What is the main objective of this paper?',
                  'Explain the methodology used.',
                  'What are the key findings?'
                ].map((suggestion, index) => (

                  <button
                    key={index}
                    type="button"
                    disabled={!selectedPaper || asking}
                    onClick={() => setQuestion(suggestion)}
                  >
                    {suggestion}
                  </button>

                ))}

              </div>

            </div>

          )}


          {/* CHAT MESSAGES */}

          {messages.map((message, index) => (

            <div
              key={index}
              className={`chat-message ${message.role}`}
            >

              <div className="message-avatar">

                {message.role === 'user' ? (
                  <User size={19} />
                ) : (
                  <BrainCircuit size={19} />
                )}

              </div>


              <div className="message-content">

                <strong>
                  {message.role === 'user'
                    ? 'You'
                    : 'ResearchMind AI'}
                </strong>


                {/* FORMATTED ANSWER */}

                {message.role === 'assistant' ? (

                  <FormattedAnswer content={message.content} />

                ) : (

                  <p>{message.content}</p>

                )}


                {/* SOURCE PASSAGES */}

                {message.sources?.length > 0 && (

                  <details className="answer-sources">

                    <summary>
                      <BookOpen size={16} />

                      Retrieved Paper Passages
                      ({message.sources.length})
                    </summary>

                    <div className="source-list">

                      {message.sources.map((source, sourceIndex) => (

                        <div
                          className="source-card"
                          key={sourceIndex}
                        >

                          <strong>
                            Section {source.number}
                          </strong>

                          <p>{source.content}</p>

                        </div>

                      ))}

                    </div>

                  </details>

                )}


                {message.model && (

                  <small className="assistant-model">
                    Generated using {message.model}
                  </small>

                )}

              </div>

            </div>

          ))}


          {/* LOADING */}

          {asking && (

            <div className="assistant-thinking">

              <LoaderCircle
                size={19}
                className="thinking-spinner"
              />

              ResearchMind AI is analysing your paper...

            </div>

          )}

          <div ref={messagesEndRef} />

        </div>


        {/* ERROR */}

        {error && (

          <div className="assistant-error">
            {error}
          </div>

        )}


        {/* INPUT */}

        <form
          className="assistant-input-area"
          onSubmit={handleAsk}
        >

          <textarea
            value={question}
            onChange={event => setQuestion(event.target.value)}
            onKeyDown={event => {

              if (
                event.key === 'Enter' &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
              ) {

                event.preventDefault();

                event.currentTarget.form.requestSubmit();

              }

            }}
            placeholder="Ask anything about your selected research paper..."
            disabled={!selectedPaper || asking || loadingPapers}
            rows={2}
          />


          <button
            type="submit"
            disabled={
              !question.trim() ||
              !selectedPaper ||
              asking ||
              loadingPapers
            }
          >

            {asking ? (

              <LoaderCircle
                size={19}
                className="thinking-spinner"
              />

            ) : (

              <Send size={19} />

            )}

            Ask AI

          </button>

        </form>


        <p className="assistant-disclaimer">

          AI answers are based on retrieved passages from your selected paper.
          Always verify important research findings against the original document.

        </p>

      </div>

    </section>

  );

}

export default ResearchAssistant;