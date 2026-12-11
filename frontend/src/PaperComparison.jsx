import { useEffect, useState } from 'react';

import {
  GitCompareArrows,
  FileText,
  LoaderCircle,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  X,
  BookOpen,
  Layers3
} from 'lucide-react';

import api from './api';
import './PaperComparison.css';


const COMPARISON_SECTIONS = [
  'Research Objectives',
  'Problem Statements',
  'Methodologies',
  'Algorithms and Technologies',
  'Datasets',
  'Key Findings',
  'Limitations',
  'Future Scope',
  'Similarities',
  'Differences',
  'Strengths and Weaknesses',
  'Overall Conclusion'
];


function Content({ value }) {

  if (value == null || value === '') {
    return <p>No information was returned for this section.</p>;
  }

  if (Array.isArray(value)) {
    return (
      <ul>
        {value.map((item, index) => (
          <li key={index}><Content value={item} /></li>
        ))}
      </ul>
    );
  }

  if (typeof value === 'object') {
    return (
      <dl className="comparison-content-fields">
        {Object.entries(value).map(([label, content]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd><Content value={content} /></dd>
          </div>
        ))}
      </dl>
    );
  }

  const text = String(value).trim();

  const lines = text
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);

  if (lines.some(line => /^[-•*]\s/.test(line))) {
    return (
      <ul>
        {lines.map((line, i) => (
          <li key={i}>
            {line.replace(/^[-•*]\s*/, '')}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <p>
    {text}
    </p>
  );
}


function PaperComparison() {

  const [papers, setPapers] = useState([]);

  const [selectedIds, setSelectedIds] = useState([]);

  const [loading, setLoading] = useState(true);

  const [comparing, setComparing] = useState(false);

  const [error, setError] = useState('');

  const [comparison, setComparison] = useState(null);

  const [model, setModel] = useState('');


  const fetchPapers = async () => {

    try {

      setLoading(true);

      setError('');

      const response = await api.get('/api/papers/library');

      setPapers(response.data.papers || []);

    } catch (err) {

      console.error(err);

      setError(
        'Unable to load your research library. Check the backend.'
      );

    } finally {

      setLoading(false);

    }
  };


  useEffect(() => {
    fetchPapers();
  }, []);


  const togglePaper = id => {

    setComparison(null);

    setSelectedIds(previous => {

      if (previous.includes(id)) {
        return previous.filter(item => item !== id);
      }

      if (previous.length >= 4) {
        return previous;
      }

      return [...previous, id];

    });
  };


  const clearSelection = () => {

    setSelectedIds([]);

    setComparison(null);

    setError('');
  };


  const comparePapers = async () => {

    if (selectedIds.length < 2) {

      setError('Please select at least 2 documents.');

      return;
    }

    try {

      setComparing(true);

      setError('');

      setComparison(null);

      const response = await api.post(
        '/api/papers/compare',
        {
          paper_ids: selectedIds
        },
        {
          timeout: 0
        }
      );

      const result = response.data.comparison || response.data;

      setComparison({
        ...response.data,
        comparison: result,
        document_analyses:
          response.data.document_analyses || result.document_analyses || [],
        cross_comparison:
          response.data.cross_comparison || result.cross_comparison || null
      });

      setModel(
        response.data.model || result.model || 'Ollama'
      );

    } catch (err) {

      console.error('Document analysis error:', err);

      const message = err.response?.data?.detail ||
        'Unable to analyse the documents. Check that Ollama and the backend are running.';

      setError(
        typeof message === 'string'
          ? message
          : JSON.stringify(message)
      );

    } finally {

      setComparing(false);

    }
  };


  const resultData = comparison?.comparison || {};

  const documentAnalyses =
    comparison?.document_analyses || resultData.document_analyses || [];

  const crossComparison =
    comparison?.cross_comparison ||
    resultData.cross_comparison ||
    (COMPARISON_SECTIONS.some(section => resultData[section] != null)
      ? resultData
      : {});

  const comparisonEntries = [
    ...COMPARISON_SECTIONS
      .filter(section => crossComparison?.[section] != null)
      .map(section => [section, crossComparison[section]]),
    ...Object.entries(crossComparison || {})
      .filter(([section, value]) =>
        !COMPARISON_SECTIONS.includes(section) && value != null
      )
  ];

  const sourceDocuments =
    comparison?.papers ||
    comparison?.documents ||
    documentAnalyses;


  return (

    <section className="comparison-section">

      {/* HEADER */}

      <div className="comparison-header">

        <div>

          <p className="comparison-eyebrow">
            RESEARCH INTELLIGENCE
          </p>

          <h2>
            <GitCompareArrows size={27} />
            Document Analysis & Comparison
          </h2>

          <p className="comparison-description">
            Compare 2–4 saved documents. Textbooks and research papers are supported.
          </p>

        </div>


        <button
          className="comparison-refresh"
          onClick={fetchPapers}
          disabled={loading || comparing}
        >
          <RefreshCw size={16} />
          Refresh
        </button>

      </div>


      {/* SELECTION HEADER */}

      <div className="comparison-selection-header">

        <div>

          <h3>Your saved documents</h3>

          <p>
            Select 2–4 documents
          </p>

        </div>


        <button
          className="comparison-clear"
          onClick={clearSelection}
          disabled={selectedIds.length === 0 || comparing}
        >
          <X size={15} />
          Clear Selection
        </button>

      </div>


      {/* LOADING LIBRARY */}

      {loading && (

        <div className="comparison-message">

          <LoaderCircle
            className="comparison-spinner"
            size={25}
          />

          Loading your saved documents...

        </div>

      )}


      {/* ERROR */}

      {error && (

        <div className="comparison-error">

          <AlertCircle size={19} />

          <span>{error}</span>

        </div>

      )}


      {/* EMPTY LIBRARY */}

      {!loading && !error && papers.length === 0 && (

        <div className="comparison-empty">

          <FileText size={38} />

          <h3>No saved documents found</h3>

          <p>
            Upload PDF documents and save them in My Library first.
          </p>

        </div>

      )}


      {/* DOCUMENT SELECTION */}

      {!loading && papers.length > 0 && (

        <div className="comparison-paper-grid">

          {papers.map(paper => {

            const selected = selectedIds.includes(paper.id);

            const disabled =
              !selected && selectedIds.length >= 4;

            return (

              <button
                type="button"
                key={paper.id}
                className={`comparison-paper-card ${
                  selected ? 'selected' : ''
                }`}
                onClick={() => togglePaper(paper.id)}
                disabled={disabled || comparing}
              >

                <div className="comparison-card-top">

                  <div className="comparison-file-icon">
                    <FileText size={22} />
                  </div>

                  <span
                    className={`comparison-checkbox ${
                      selected ? 'checked' : ''
                    }`}
                  >
                    {selected ? '✓' : ''}
                  </span>

                </div>


                <h4>
                  {paper.title || paper.filename}
                </h4>

                <p>{paper.filename}</p>


                <div className="comparison-card-meta">

                  <span>
                    {paper.total_pages} pages
                  </span>

                  <span>
                    {selected ? 'Selected' : 'Select document'}
                  </span>

                </div>

              </button>

            );

          })}

        </div>

      )}


      {/* ACTION BUTTON */}

      <div className="comparison-action-area">

        <div>

          <strong>
            {selectedIds.length} documents selected
          </strong>

          <p>{selectedIds.length < 2 ? 'Select at least 2 documents.' : 'Ready to compare.'}</p>

        </div>


        <button
          className="comparison-run-button"
          onClick={comparePapers}
          disabled={
            selectedIds.length < 2 ||
            selectedIds.length > 4 ||
            comparing
          }
        >

          {comparing ? (

            <>
              <LoaderCircle
                size={19}
                className="comparison-spinner"
              />

              Comparing...
            </>

          ) : (

            <>
              <GitCompareArrows size={19} />

              Analyse & Compare
            </>

          )}

        </button>

      </div>


      {/* ANALYSIS LOADING */}

      {comparing && (

        <div className="comparison-loading-panel">

          <LoaderCircle
            size={42}
            className="comparison-spinner"
          />

          <h3>Comparing selected documents</h3>
          <p>Analysis is running. Larger files may take longer.</p>

        </div>

      )}


      {/* RESULTS */}

      {comparison && (

        <div className="comparison-results">


          {/* RESULTS HEADER */}

          <div className="comparison-results-header">

            <p className="comparison-eyebrow">
              ANALYSIS COMPLETED
            </p>

            <h2>
              <CheckCircle2 size={24} />
              Document comparison
            </h2>

            <p>
              {model} ·               {comparison.total_documents ?? (sourceDocuments.length || selectedIds.length)} documents
              {comparison.total_chunks_processed != null &&
                ` · ${comparison.total_chunks_processed} sections processed`}
            </p>

          </div>


          {sourceDocuments.length > 0 && (
            <div className="comparison-source-list" aria-label="Compared documents">
              {sourceDocuments.map((document, index) => (
                <span className="comparison-source-chip" key={document.id || index}>
                  <FileText size={14} />
                  {document.title || document.filename || `Document ${index + 1}`}
                </span>
              ))}
            </div>
          )}


          {documentAnalyses.length > 0 && (
            <div className="comparison-document-grid">
              {documentAnalyses.map((document, documentIndex) => {
                const analysis = document.analysis || document;
                const fields = Object.entries(analysis).filter(([key, value]) =>
                  !['id', 'title', 'filename', 'total_pages', 'chunks_processed'].includes(key) &&
                  value != null
                );

                return (
                  <section
                    className="comparison-document-panel"
                    key={document.id || documentIndex}
                  >
                    <div className="comparison-document-heading">
                      <span className="comparison-document-number">
                        DOCUMENT {documentIndex + 1}
                      </span>
                      <h3>{document.title || document.filename || `Document ${documentIndex + 1}`}</h3>
                      <div className="comparison-document-meta">
                        {document.total_pages != null && (
                          <span><BookOpen size={14} />{document.total_pages} pages</span>
                        )}
                        {document.chunks_processed != null && (
                          <span><Layers3 size={14} />{document.chunks_processed} sections</span>
                        )}
                      </div>
                    </div>
                    {fields.map(([section, value], sectionIndex) => (
                      <article className="comparison-analysis-card" key={section}>
                        <div className="comparison-analysis-title">
                          <span>{String(sectionIndex + 1).padStart(2, '0')}</span>
                          <h4>{section}</h4>
                        </div>
                        <div className="comparison-analysis-content">
                          <Content value={value} />
                        </div>
                      </article>
                    ))}
                  </section>
                );
              })}
            </div>
          )}


          {/* CROSS DOCUMENT COMPARISON */}

          <section className="comparison-cross-panel">

            <div className="comparison-cross-heading">

              <p className="comparison-eyebrow">
                CROSS-DOCUMENT SYNTHESIS
              </p>

              <h2>
                <GitCompareArrows size={23} />
                How the documents compare
              </h2>

            </div>


            <div className="comparison-cross-grid">
              {comparisonEntries.map(([section, value], index) => (

                <article
                  className="comparison-cross-card"
                  key={section}
                >

                  <div className="comparison-analysis-title">

                    <span>
                      {String(index + 1).padStart(2, '0')}
                    </span>

                    <h4>{section}</h4>

                  </div>


                  <div className="comparison-analysis-content">

                  <Content value={value} />

                  </div>

                </article>

              ))}

            </div>

          </section>

        </div>

      )}

    </section>

  );

}


export default PaperComparison;