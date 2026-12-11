import { useEffect, useState } from 'react';

import {
  LayoutDashboard,
  Search,
  Library,
  BrainCircuit,
  GitCompareArrows,
  Settings,
  FlaskConical
} from 'lucide-react';

import api from './api';

import PaperSearch from './PaperSearch';
import PaperUpload from './PaperUpload';
import PaperLibrary from './PaperLibrary';
import PaperComparison from './PaperComparison';
import ResearchAssistant from './ResearchAssistant';

import './App.css';

const sectionTitles = {
  dashboard: 'Research Dashboard',
  library: 'My Research Library',
  assistant: 'AI Research Assistant',
  comparison: 'Paper Comparison'
};

function App() {
  const [loading, setLoading] = useState(true);
  const [backendError, setBackendError] = useState(false);
  const [activeSection, setActiveSection] = useState('dashboard');

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        await api.get('/api/dashboard');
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

          <a
            href="#"
            className={activeSection === 'comparison' ? 'active' : ''}
            onClick={event => {
              event.preventDefault();
              setActiveSection('comparison');
            }}
          >
            <GitCompareArrows size={18} />
            Paper Comparison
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
                  compare findings and manage your research in one place.
                </p>
              </div>

              <div className="welcome-symbol">✧</div>

            </section>

            <div id="paper-search">
              <PaperSearch />
            </div>

            <PaperUpload />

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

        {activeSection === 'comparison' && (
          <PaperComparison />
        )}

        <footer>
          ResearchMind AI · Intelligent Research Platform
        </footer>

      </main>

    </div>
  );
}

export default App;