import { useEffect, useState } from 'react';
import {
  Library,
  FileText,
  Trash2,
  RefreshCw,
  Eye,
  X,
  AlertCircle,
  Download,
  BrainCircuit,
  LoaderCircle,
  CheckCircle2
} from 'lucide-react';

import api from './api';
import './PaperLibrary.css';

const SUMMARY_SECTIONS = [
  'Research Overview',
  'Problem Statement',
  'Research Objectives',
  'Methodology',
  'Algorithms and Technologies Used',
  'Key Findings',
  'Limitations',
  'Future Scope'
];

function PaperLibrary() {
  const [papers, setPapers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedPaper, setSelectedPaper] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  const [summaryPaper, setSummaryPaper] = useState(null);
  const [summaryData, setSummaryData] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState('');
  const [summarizingId, setSummarizingId] = useState(null);
  const [summaryDownloading, setSummaryDownloading] = useState(false);

  const fetchPapers = async () => {
    try {
      setLoading(true);
      setError('');

      const response = await api.get('/api/papers/library');
      setPapers(response.data.papers || []);
    } catch (err) {
      console.error('Library loading error:', err);
      setError('Unable to load your research library.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPapers();
  }, []);

  const viewPaper = async (paperId) => {
    try {
      const response = await api.get(
        `/api/papers/library/${paperId}`
      );

      setSelectedPaper(response.data);
    } catch (err) {
      console.error(err);
      alert('Unable to open paper details.');
    }
  };

  const downloadPaper = async (paper) => {
    try {
      setDownloadingId(paper.id);

      const response = await api.get(
        `/api/papers/library/${paper.id}/download`,
        { responseType: 'blob' }
      );

      const blob = new Blob([response.data], {
        type: 'application/pdf'
      });

      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = downloadUrl;
      link.download = paper.filename || `research-paper-${paper.id}.pdf`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(downloadUrl);
    } catch (err) {
      console.error('PDF download error:', err);
      alert('Unable to download this PDF. Please check that the backend is running.');
    } finally {
      setDownloadingId(null);
    }
  };

  const deletePaper = async (paperId) => {
    const confirmed = window.confirm(
      'Are you sure you want to permanently delete this paper?'
    );

    if (!confirmed) return;

    try {
      setDeletingId(paperId);

      await api.delete(`/api/papers/library/${paperId}`);

      setPapers((previous) =>
        previous.filter((paper) => paper.id !== paperId)
      );

      if (selectedPaper?.id === paperId) {
        setSelectedPaper(null);
      }

      if (summaryPaper?.id === paperId) {
        closeSummary();
      }
    } catch (err) {
      console.error(err);
      alert('Unable to delete this paper.');
    } finally {
      setDeletingId(null);
    }
  };

  const openSummary = async (paper) => {
    setSummaryPaper(paper);
    setSummaryData(null);
    setSummaryError('');
    setSummaryLoading(true);
    setSummarizingId(paper.id);

    try {
      // First check SQLite for an already generated summary.
      const existingResponse = await api.get(
        `/api/papers/library/${paper.id}/summary`
      );

      if (existingResponse.data.has_summary) {
        setSummaryData(existingResponse.data);
        return;
      }

      // Generate only when no saved summary exists.
      const response = await api.post(
        `/api/papers/library/${paper.id}/summarize`,
        {},
        { timeout: 600000 }
      );

      setSummaryData(response.data);
    } catch (err) {
      console.error('AI summary error:', err);

      const message =
        err.response?.data?.detail ||
        'Unable to generate the AI summary. Check that the backend and Ollama are running.';

      setSummaryError(
        typeof message === 'string' ? message : JSON.stringify(message)
      );
    } finally {
      setSummaryLoading(false);
      setSummarizingId(null);
    }
  };

  const closeSummary = () => {
    setSummaryPaper(null);
    setSummaryData(null);
    setSummaryError('');
    setSummaryLoading(false);
  };

  const downloadSummary = async () => {
    if (!summaryPaper) return;

    try {
      setSummaryDownloading(true);

      const response = await api.get(
        `/api/papers/library/${summaryPaper.id}/summary/download`,
        { responseType: 'blob' }
      );

      const blob = new Blob([response.data], {
        type: 'text/markdown'
      });

      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = downloadUrl;
      link.download = `${summaryPaper.title || 'research-summary'}-summary.md`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(downloadUrl);
    } catch (err) {
      console.error('Summary download error:', err);
      alert('Unable to download the AI summary.');
    } finally {
      setSummaryDownloading(false);
    }
  };

  return (
    <section className="library-section" id="my-library">

      <div className="library-header">
        <div>
          <p className="library-eyebrow">YOUR RESEARCH COLLECTION</p>

          <h2>
            <Library size={25} />
            My Library
          </h2>

          <p className="library-description">
            Access and manage your saved research papers.
          </p>
        </div>

        <button
          className="library-refresh"
          onClick={fetchPapers}
          disabled={loading}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      <div className="library-count">
        <strong>{papers.length}</strong>
        <span>Saved Research Papers</span>
      </div>

      {loading && (
        <div className="library-message">
          Loading your research library...
        </div>
      )}

      {error && (
        <div className="library-error">
          <AlertCircle size={18} />
          {error}
          <button onClick={fetchPapers}>Retry</button>
        </div>
      )}

      {!loading && !error && papers.length === 0 && (
        <div className="library-empty">
          <div className="library-empty-icon">
            <FileText size={35} />
          </div>

          <h3>Your library is empty</h3>

          <p>
            Upload your first research paper to start building
            your personal research collection.
          </p>
        </div>
      )}

      {!loading && !error && papers.length > 0 && (
        <div className="library-grid">
          {papers.map((paper) => (
            <article className="library-card" key={paper.id}>

              <div className="library-card-top">
                <div className="library-file-icon">
                  <FileText size={23} />
                </div>

                <span className="library-status">
                  Saved
                </span>
              </div>

              <h3 title={paper.title}>
                {paper.title || paper.filename}
              </h3>

              <p className="library-filename">
                {paper.filename}
              </p>

              <div className="library-metadata">
                <span>{paper.total_pages} pages</span>

                <span>
                  {Number(paper.character_count || 0).toLocaleString()} characters
                </span>
              </div>

              <div className="library-card-actions">

                <button
                  className="library-view-button"
                  onClick={() => viewPaper(paper.id)}
                >
                  <Eye size={16} />
                  View Details
                </button>

                <button
                  className="library-download-button"
                  onClick={() => downloadPaper(paper)}
                  disabled={downloadingId === paper.id}
                  title="Download original PDF"
                >
                  <Download size={17} />
                  {downloadingId === paper.id ? 'Downloading...' : 'Download'}
                </button>

                <button
                  className="library-delete-button"
                  onClick={() => deletePaper(paper.id)}
                  disabled={deletingId === paper.id}
                  title="Delete paper"
                >
                  <Trash2 size={17} />
                </button>

              </div>

              <button
                className="ai-summary-button"
                onClick={() => openSummary(paper)}
                disabled={summarizingId === paper.id}
              >
                {summarizingId === paper.id ? (
                  <>
                    <LoaderCircle size={17} className="summary-spinner" />
                    Processing with AI...
                  </>
                ) : (
                  <>
                    <BrainCircuit size={18} />
                    Generate AI Summary
                  </>
                )}
              </button>

            </article>
          ))}
        </div>
      )}

      {selectedPaper && (
        <div
          className="paper-modal-overlay"
          onClick={() => setSelectedPaper(null)}
        >
          <div
            className="paper-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="paper-modal-header">
              <div>
                <p>RESEARCH PAPER DETAILS</p>
                <h2>{selectedPaper.title || selectedPaper.filename}</h2>
              </div>

              <button
                onClick={() => setSelectedPaper(null)}
                className="paper-modal-close"
              >
                <X size={21} />
              </button>
            </div>

            <div className="paper-modal-info">
              <p>
                <strong>Filename:</strong> {selectedPaper.filename}
              </p>

              <p>
                <strong>Pages:</strong> {selectedPaper.total_pages}
              </p>

              <p>
                <strong>Characters:</strong>{' '}
                {Number(selectedPaper.character_count || 0).toLocaleString()}
              </p>

              <p>
                <strong>Uploaded:</strong> {selectedPaper.uploaded_at}
              </p>
            </div>

            <h3>Extracted Text</h3>

            <div className="paper-extracted-text">
              {selectedPaper.extracted_text}
            </div>
          </div>
        </div>
      )}

      {summaryPaper && (
        <div
          className="paper-modal-overlay summary-overlay"
          onClick={closeSummary}
        >
          <div
            className="paper-modal summary-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="paper-modal-header">
              <div>
                <p>RESEARCHMIND AI ANALYSIS</p>
                <h2>{summaryPaper.title || summaryPaper.filename}</h2>
              </div>

              <button
                onClick={closeSummary}
                className="paper-modal-close"
              >
                <X size={21} />
              </button>
            </div>

            {summaryLoading && (
              <div className="summary-loading">
                <LoaderCircle size={42} className="summary-spinner" />
                <h3>Analyzing your research paper</h3>
                <p>
                  Ollama AI is processing the paper and preparing
                  its eight structured summary sections.
                </p>
                <small>
                  This may take several minutes for large PDFs.
                  Please keep this window open.
                </small>
              </div>
            )}

            {summaryError && (
              <div className="summary-error">
                <AlertCircle size={20} />
                <div>
                  <strong>Summary generation failed</strong>
                  <p>{summaryError}</p>
                </div>
              </div>
            )}

            {summaryData?.summary && (
              <>
                <div className="summary-success">
                  <CheckCircle2 size={18} />
                  <span>
                    {summaryData.cached
                      ? 'Loaded your previously saved AI summary.'
                      : 'AI summary generated and saved successfully.'}
                  </span>
                </div>

                <div className="summary-meta">
                  <span>Model: {summaryData.model || 'Ollama'}</span>
                  <span>
                    Chunks processed: {summaryData.total_chunks_processed ?? 0}
                  </span>
                  {summaryData.created_at && (
                    <span>Saved: {summaryData.created_at}</span>
                  )}
                </div>

                <div className="summary-sections">
                  {SUMMARY_SECTIONS.map((section, index) => (
                    <article className="summary-section" key={section}>
                      <h3>
                        <span>{index + 1}</span>
                        {section}
                      </h3>

                      <p>
                        {summaryData.summary[section] ||
                          'Not explicitly mentioned in the paper.'}
                      </p>
                    </article>
                  ))}
                </div>

                <button
                  className="summary-download-button"
                  onClick={downloadSummary}
                  disabled={summaryDownloading}
                >
                  <Download size={18} />
                  {summaryDownloading
                    ? 'Preparing download...'
                    : 'Download AI Summary'}
                </button>
              </>
            )}
          </div>
        </div>
      )}

    </section>
  );
}

export default PaperLibrary;
