import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { startTest, getTestStatus, getConfig } from '../services/api';
import toast from 'react-hot-toast';
import {
  MousePointerClick, Accessibility, Link2, Gauge, Plug, Globe, Play, Check, X, Loader2, ArrowRight, Info, RotateCcw,
} from 'lucide-react';
import './TestingPage.css';

const MODULES = [
  { key: 'runUi',            Icon: MousePointerClick, label: 'UI / Browser',      desc: 'Playwright · 8 checks' },
  { key: 'runAccessibility', Icon: Accessibility,     label: 'Accessibility',     desc: 'axe-core + keyboard' },
  { key: 'runLinks',         Icon: Link2,             label: 'Broken Links',      desc: 'Internal + external' },
  { key: 'runPerformance',   Icon: Gauge,             label: 'Performance & SEO', desc: 'Web Vitals + meta' },
  { key: 'runApi',           Icon: Plug,              label: 'API Testing',       desc: 'Newman smoke tests' },
];

const EXAMPLES = [
  { label: 'example.com',            url: 'https://example.com' },
  { label: 'W3C inaccessible demo',  url: 'https://www.w3.org/WAI/demos/bad/before/home.html' },
  { label: 'Local demo site',        url: 'http://localhost:8085/index.html' },
];

const STAGES = [
  { key: 'url_validation',    label: 'URL Validation'       },
  { key: 'crawling',          label: 'Crawling'             },
  { key: 'link_check',        label: 'Broken-Link Check'    },
  { key: 'ui_testing',        label: 'UI Testing'           },
  { key: 'accessibility',     label: 'Accessibility Scan + Keyboard' },
  { key: 'performance',       label: 'Performance & SEO'    },
  { key: 'api_testing',       label: 'API Testing'          },
  { key: 'ai_analysis',       label: 'AI Analysis'          },
  { key: 'report_generation', label: 'Report Generation'    },
];

function validateUrl(val) {
  if (!val.trim()) return 'URL is required.';
  try {
    const u = new URL(val.trim());
    if (!['http:', 'https:'].includes(u.protocol)) return 'URL must start with http:// or https://';
    return null;
  } catch {
    return 'Enter a valid URL (e.g. https://example.com)';
  }
}

export default function TestingPage() {
  const navigate = useNavigate();

  const [url, setUrl]           = useState('');
  const [urlError, setUrlError] = useState('');
  const [options, setOptions]   = useState({
    runUi:            true,
    runAccessibility: true,
    runLinks:         true,
    runPerformance:   true,
    runApi:           false,
  });

  const [phase, setPhase]         = useState('idle');   // idle | running | done | error
  const [sessionId, setSessionId] = useState(null);
  const [status, setStatus]       = useState(null);

  const pollRef = useRef(null);
  const [startedAt, setStartedAt] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [config, setConfig] = useState({ publicDemo: false });

  useEffect(() => { getConfig().then(setConfig); }, []);

  useEffect(() => {
    if (phase !== 'running') return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [phase]);

  // Cleanup on unmount
  useEffect(() => () => clearInterval(pollRef.current), []);

  const handleStart = async () => {
    const err = validateUrl(url);
    if (err) { setUrlError(err); return; }
    setUrlError('');
    setPhase('running');
    setStatus(null);
    setStartedAt(Date.now());
    setNow(Date.now());

    try {
      const data = await startTest(url.trim(), options);
      setSessionId(data.sessionId);

      // Poll every 2 s
      pollRef.current = setInterval(async () => {
        try {
          const s = await getTestStatus(data.sessionId);
          setStatus(s);
          if (s.phase === 'completed' || s.phase === 'error') {
            clearInterval(pollRef.current);
            setPhase(s.phase === 'completed' ? 'done' : 'error');
          }
        } catch {
          /* keep polling */
        }
      }, 2000);
    } catch (e) {
      const serverMsg = e?.response?.data?.error;
      toast.error(serverMsg || 'Failed to start test. Is the backend running?', { duration: 6000 });
      setPhase('idle');
    }
  };

  const getStageStatus = (key) => {
    if (!status?.stages) return 'pending';
    return status.stages[key] || 'pending';
  };

  const stageIcon = (s) => {
    if (s === 'completed') return <span className="stage-icon ok" aria-label="Completed"><Check size={14} strokeWidth={3} /></span>;
    if (s === 'running')   return <span className="stage-icon spin" aria-label="Running"><Loader2 size={14} className="spin-icon" /></span>;
    if (s === 'failed')    return <span className="stage-icon fail" aria-label="Failed"><X size={14} strokeWidth={3} /></span>;
    return <span className="stage-icon pending" aria-label="Pending" />;
  };

  const doneCount = STAGES.filter(({ key }) => getStageStatus(key) === 'completed').length;
  const pct = phase === 'done' ? 100 : Math.round((doneCount / STAGES.length) * 100);
  const elapsed = startedAt ? Math.max(0, Math.round(((phase === 'running' ? now : now) - startedAt) / 1000)) : 0;
  const selectedCount = MODULES.filter((m) => options[m.key]).length;

  return (
    <div className="testing-page fade-in">
      <div className="page-header">
        <div>
          <p className="page-eyebrow">Run</p>
          <h1 className="page-title">New Test</h1>
          <p className="page-sub">
            Enter a target website URL to start automated testing
          </p>
        </div>
      </div>

      {/* ── Input Form ── */}
      {phase === 'idle' && (
        <div className="test-form card fade-in">
          <div className="field">
            <label htmlFor="target-url">Target Website URL</label>
            <div className="url-input-row">
              <div className="url-input-wrap">
                <Globe size={18} className="url-input-icon" aria-hidden="true" />
                <input
                  id="target-url"
                  type="url"
                  placeholder="https://example.com"
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    if (urlError) setUrlError('');
                  }}
                  onKeyDown={(e) => { if (e.key === 'Enter' && url) handleStart(); }}
                  aria-describedby={urlError ? 'url-err' : 'url-hint'}
                  aria-invalid={!!urlError}
                  autoFocus
                />
              </div>
              <button
                className="btn-start"
                onClick={handleStart}
                disabled={!url}
                id="start-testing-btn"
              >
                <Play size={15} aria-hidden="true" /> Start Testing
              </button>
            </div>
            {urlError ? (
              <span id="url-err" className="field-error" role="alert">{urlError}</span>
            ) : (
              <div id="url-hint" className="examples">
                <span className="examples-label">Try:</span>
                {EXAMPLES.filter((ex) => !(config.publicDemo && ex.url.includes('localhost'))).map((ex) => (
                  <button key={ex.url} type="button" className="example-chip" onClick={() => setUrl(ex.url)}>
                    {ex.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <fieldset className="options-section">
            <legend className="options-label">
              Test modules <span className="options-count">{selectedCount} of {MODULES.length} selected</span>
            </legend>
            <div className="options-grid">
              {MODULES.map(({ key, Icon, label, desc }) => (
                <label
                  key={key}
                  className={`option-card ${options[key] ? 'selected' : ''}`}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={options[key]}
                    onChange={(e) => setOptions((prev) => ({ ...prev, [key]: e.target.checked }))}
                  />
                  <span className="option-check" aria-hidden="true">{options[key] && <Check size={11} strokeWidth={3.5} />}</span>
                  <span className="option-icon" aria-hidden="true"><Icon size={18} /></span>
                  <span className="option-label">{label}</span>
                  <span className="option-desc">{desc}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="disclaimer">
            <Info size={15} aria-hidden="true" />
            <span>
              {config.publicDemo && (
                <><strong>Public demo:</strong> public websites only, one test at a time,
                  up to {config.rateLimitPerHour} tests per hour. Results are cleared when the server restarts.{' '}</>
              )}
              <strong>Note:</strong> The platform performs predefined automated tests. Results depend on
              the target site's structure. Custom selectors and business-logic tests can be added as
              needed.
            </span>
          </div>
        </div>
      )}

      {/* ── Progress ── */}
      {(phase === 'running' || phase === 'done' || phase === 'error') && (
        <div className="progress-card card fade-in">
          <div className="progress-header">
            <div className="progress-head-text">
              <h2 className="progress-title">
                {phase === 'running' && <><span className="pulse-dot" aria-hidden="true" /> Testing in progress…</>}
                {phase === 'done'    && '✓ Testing complete'}
                {phase === 'error'   && '✗ Testing encountered errors'}
              </h2>
              <p className="progress-url">{url}</p>
            </div>
            {phase === 'done' && (
              <button
                className="btn-start"
                onClick={() => navigate(`/results/${sessionId}`)}
                id="view-results-btn"
              >
                View Results <ArrowRight size={16} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="progress-meter">
            <div className="progress-meter-top">
              <span>{doneCount} of {STAGES.length} stages</span>
              <span>{elapsed}s elapsed</span>
            </div>
            <div className="progress-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Test progress">
              <span className={phase === 'error' ? 'error' : ''} style={{ width: `${pct}%` }} />
            </div>
          </div>

          <div className="stages-list" role="list" aria-label="Test stages">
            {STAGES.map(({ key, label }) => {
              const s = getStageStatus(key);
              return (
                <div className={`stage-item stage-${s}`} key={key} role="listitem">
                  {stageIcon(s)}
                  <span className="stage-label">{label}</span>
                  <span className={`stage-badge badge badge-${s === 'completed' ? 'success' : s === 'running' ? 'info' : s === 'failed' ? 'danger' : 'accent'}`}>
                    {s}
                  </span>
                </div>
              );
            })}
          </div>

          {status?.message && (
            <p className="status-message" aria-live="polite">{status.message}</p>
          )}

          {phase === 'error' && (
            <button
              className="btn-ghost-sm"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => { setPhase('idle'); setStatus(null); }}
            >
              <RotateCcw size={14} aria-hidden="true" /> Try again
            </button>
          )}
        </div>
      )}
    </div>
  );
}
