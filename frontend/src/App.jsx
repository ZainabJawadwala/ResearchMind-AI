import { useEffect, useState } from 'react';

import {
  LayoutDashboard,
  Search,
  Library,
  BrainCircuit,
  GitCompareArrows,
  Lightbulb,
  Network,
  FileText,
  Settings,
  FlaskConical
} from 'lucide-react';

import api from './api';
import PaperSearch from './PaperSearch';
import PaperUpload from './PaperUpload';
import PaperLibrary from './PaperLibrary';
import ResearchAssistant from './ResearchAssistant';

import './App.css';

const sectionTitles = {
  dashboard: 'Research Dashboard',
  library: 'My Research Library',
  assistant: 'AI Research Assistant'
};

function App() {
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [backendError, setBackendError] = useState(false);
  const [activeSection, setActiveSection] = useState('dashboard');

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        const response = await api.get('/api/dashboard');

        setDashboardData(response.data);
        setBackendError(false);

      } catch (error) {
        console.error(error);
        setBackendError(true);

      } finally {
        setLoading(false);
      }
    };

    fetchDashboard();
  }, []);

  const openPaperSearch = () => {
    setActiveSection('dashboard');

    setTimeout(() => {
      document.getElementById('paper-search')?.scrollIntoView({
        behavior: 'smooth'
      });
    }, 100);
  };

  return (
    <div className="app">

      <aside className="sidebar">

        <div className="logo">
          <div className="logo-icon">
            <FlaskConical size={23} />
          </div>

          <h2>
            ResearchMind <span>AI</span>
          </h2>
        </div>

        <p className="menu-title">WORKSPACE</p>

        <nav>

          <a
            href="#"
            className={activeSection === 'dashboard' ? 'active' : ''}
            onClick={event => {
              event.preventDefault();
              setActiveSection('dashboard');
            }}
          >
            <LayoutDashboard size={18} />
            Dashboard
          </a>

          <a
            href="#"
            onClick={event => {
              event.preventDefault();
              openPaperSearch();
            }}
          >
            <Search size={18} />
            Discover Papers
          </a>

          <a
            href="#"
            className={activeSection === 'library' ? 'active' : ''}
            onClick={event => {
              event.preventDefault();
              setActiveSection('library');
            }}
          >
            <Library size={18} />
            My Library
          </a>

          <a
            href="#"
            className={activeSection === 'assistant' ? 'active' : ''}
            onClick={event => {
              event.preventDefault();
              setActiveSection('assistant');
            }}
          >
            <BrainCircuit size={18} />
            AI Research Assistant
          </a>

          <a href="#">
            <GitCompareArrows size={18} />
            Paper Comparison
          </a>

          <a href="#">
            <Lightbulb size={18} />
            Research Gaps
          </a>

          <a href="#">
            <Network size={18} />
            Knowledge Graph
          </a>

          <a href="#">
            <FileText size={18} />
            Reports
          </a>

        </nav>

        <div className="sidebar-bottom">

          <a href="#">
            <Settings size={18} />
            Settings
          </a>

          <div className="profile">
            <div className="avatar">R</div>

            <div>
              <strong>Researcher</strong>
              <small>Personal Workspace</small>
            </div>
          </div>

        </div>

      </aside>

      <main className="main">

        <header className="topbar">

          <div>
            <span className="breadcrumb">
              Workspace / {sectionTitles[activeSection] || 'Dashboard'}
            </span>

            <h2>
              {sectionTitles[activeSection] || 'Research Dashboard'}
            </h2>
          </div>

          <div className={`status ${backendError ? 'offline' : ''}`}>

            <span className="green-dot"></span>

            {loading
              ? 'Connecting...'
              : backendError
                ? 'Backend Offline'
                : 'Backend Connected'}

          </div>

        </header>

        {activeSection === 'dashboard' && (

          <>

            <section className="welcome">

              <div>

                <p className="eyebrow">
                  YOUR INTELLIGENT RESEARCH WORKSPACE
                </p>

                <h1>
                  Research smarter.
                  <br />
                  <span>Discover what's next.</span>
                </h1>

                <p className="welcome-text">
                  Explore academic literature, analyse research papers,
                  compare findings and uncover potential research opportunities.
                </p>

              </div>

              <div className="welcome-symbol">✧</div>

            </section>

            <div id="paper-search">
              <PaperSearch />
            </div>

            <PaperUpload />

            <section className="stats">

              <div className="stat-card">
                <span>◤</span>
                <p>Papers Analysed</p>
                <h2>{dashboardData?.total_papers ?? 0}</h2>
                <small>Your research collection</small>
              </div>

              <div className="stat-card">
                <span>◇</span>
                <p>Research Topics</p>
                <h2>{dashboardData?.total_topics ?? 0}</h2>
                <small>Topics explored</small>
              </div>

              <div className="stat-card">
                <span>◎</span>
                <p>Research Gaps</p>
                <h2>{dashboardData?.research_gaps ?? 0}</h2>
                <small>Potential opportunities</small>
              </div>

              <div className="stat-card">
                <span>▧</span>
                <p>Reports Generated</p>
                <h2>{dashboardData?.reports_generated ?? 0}</h2>
                <small>Research reports</small>
              </div>

            </section>

            <section className="tools-section">

              <h3>Research Intelligence Tools</h3>

              <p className="tools-description">
                Everything you need to conduct intelligent research.
              </p>

              <div className="tools-grid">

                <div className="tool-card">
                  <span>⌕</span>
                  <h4>Paper Discovery</h4>
                  <p>Find academic papers from research databases.</p>
                </div>

                <div className="tool-card">
                  <span>◇</span>
                  <h4>AI Paper Analysis</h4>
                  <p>Extract important findings, methods and conclusions.</p>
                </div>

                <div className="tool-card">
                  <span>⇄</span>
                  <h4>Paper Comparison</h4>
                  <p>Compare research methodologies and results.</p>
                </div>

                <div className="tool-card">
                  <span>◎</span>
                  <h4>Research Gap Discovery</h4>
                  <p>Identify potential unexplored research directions.</p>
                </div>

              </div>

            </section>

          </>

        )}

        {activeSection === 'library' && (
          <PaperLibrary />
        )}

        {activeSection === 'assistant' && (
          <ResearchAssistant
            onOpenLibrary={() => setActiveSection('library')}
          />
        )}

        <footer>
          ResearchMind AI · Intelligent Research Platform
        </footer>

      </main>

    </div>
  );
}

export default App;