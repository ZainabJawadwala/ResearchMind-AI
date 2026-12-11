import { useState } from 'react';
import { Search, BookOpen, ExternalLink, Loader2 } from 'lucide-react';
import api from './api';

function PaperSearch() {
  const [query, setQuery] = useState('');
  const [papers, setPapers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState(false);
  const [totalResults, setTotalResults] = useState(0); 
  const [expandedAbstracts, setExpandedAbstracts] = useState({});

  const handleSearch = async (event) => {
    event.preventDefault();

    if (!query.trim()) {
      setError('Please enter a research topic.');
      return;
    }

    setLoading(true);
    setError('');
    setPapers([]);
    setSearched(false);
    setExpandedAbstracts({});

    try {
      const response = await api.get('/api/papers/search', {
        params: {
          q: query.trim(),
          limit: 10
        }
      });

      setPapers(response.data.papers || []);
      setTotalResults(response.data.total_results || 0);
      setSearched(true);

    } catch (err) {
      console.error('Paper search error:', err);

      setError(
        err.response?.data?.detail ||
        err.message ||
        'Unable to retrieve papers. Check your backend connection.'
      );

    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="paper-search">

      <div className="paper-search-heading">
        <div className="search-icon">
          <BookOpen size={24} />
        </div>

        <div>
          <h3>Discover Academic Research</h3>
          <p>Search scholarly publications with OpenAlex.</p>
        </div>
      </div>

      <form onSubmit={handleSearch} className="paper-search-form">

        <Search size={21} />

        <input
          type="text"
          placeholder="Enter a research topic or keywords"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />

        <button type="submit" disabled={loading}>
          {loading ? (
            <>
              <Loader2 size={17} className="loading-icon" />
              Searching
            </>
          ) : (
            <>
              Search
              <Search size={17} />
            </>
          )}
        </button>

      </form>

      {error && (
        <div className="search-error">
          {error}
        </div>
      )}

      {loading && (
        <div className="search-loading" role="status" aria-live="polite">
          <Loader2 size={25} className="loading-icon" />
          <p>Searching OpenAlex…</p>
        </div>
      )}

      {searched && !loading && (
        <div className="paper-results">

          <div className="results-heading">
            <div>
              <h3>Research Results</h3>
              <p>
                {papers.length} shown · {totalResults.toLocaleString()} matching records
              </p>
            </div>
          </div>

          {papers.length === 0 ? (
            <div className="empty-results">
              No papers found. Try a different research topic.
            </div>
          ) : (

            papers.map(paper => {
              const abstract = paper.abstract?.trim() || '';
              const expanded = Boolean(expandedAbstracts[paper.id]);
              const truncated = abstract.length > 700 && !expanded;

              return (
                <article className="paper-card" key={paper.id}>

                <div className="paper-card-top">
                  <span className="paper-label">
                    RESEARCH PUBLICATION
                  </span>

                  <span className="paper-year">
                    {paper.publication_year || 'Year unavailable'}
                  </span>
                </div>

                <h4>{paper.title || 'Untitled publication'}</h4>

                <p className="paper-authors">
                  {paper.authors?.length
                    ? paper.authors.join(', ')
                    : 'Authors unavailable'}
                </p>

                <div className="paper-meta">

                  <span>
                    {paper.cited_by_count ?? 0} Citations
                  </span>

                  <span>
                    {paper.is_open_access
                      ? 'Open Access'
                      : 'Access not confirmed'}
                  </span>

                </div>

                <p className="paper-journal">
                  Publication: {paper.journal || 'Not available'}
                </p>

                {paper.doi && (
                  <p className="paper-doi">
                    DOI: <a href={paper.doi} target="_blank" rel="noopener noreferrer">
                      {paper.doi.replace(/^https?:\/\/doi\.org\//i, '')}
                    </a>
                  </p>
                )}

                <div className="paper-abstract">
                  <strong>Abstract</strong>
                  <p>{abstract
                    ? truncated
                      ? `${abstract.slice(0, 700).trimEnd()}…`
                      : abstract
                    : 'Abstract is not available for this publication.'}
                  </p>
                  {abstract.length > 700 && (
                    <button
                      type="button"
                      className="abstract-toggle"
                      aria-expanded={expanded}
                      onClick={() => setExpandedAbstracts(previous => ({
                        ...previous,
                        [paper.id]: !previous[paper.id]
                      }))}
                    >
                      {expanded ? 'Show less' : 'Read full abstract'}
                    </button>
                  )}
                </div>

                <div className="paper-links">

                  {paper.doi && (
                    <a
                      href={paper.doi}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      View Original Paper
                      <ExternalLink size={15} />
                    </a>
                  )}

                  <a
                    href={paper.id}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    OpenAlex Record
                    <ExternalLink size={15} />
                  </a>

                </div>

                </article>
              );
            })

          )}

        </div>
      )}

    </section>
  );
}

export default PaperSearch;