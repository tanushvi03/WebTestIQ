import React, { useEffect, useState } from 'react';
import { Search, FileText, Download, ArrowRight, Eye, EyeOff, X, Sparkles } from 'lucide-react';
import { gradeFor, hostOf, pathOf, formatDateTime } from '../utils/format';
import { useNavigate } from 'react-router-dom';
import { listReports, getReport, getExportUrl } from '../services/api';
import './ReportsPage.css';

export default function ReportsPage() {
  const navigate = useNavigate();
  const [reports, setReports]         = useState([]);
  const [loading, setLoading]         = useState(true);
  const [preview, setPreview]         = useState(null);   // expanded report
  const [previewLoading, setPreviewLoading] = useState(false);
  const [query, setQuery]             = useState('');
  const [shown, setShown]             = useState(24);

  useEffect(() => {
    listReports()
      .then((data) => setReports(Array.isArray(data) ? data : []))
      .catch(() => setReports([]))
      .finally(() => setLoading(false));
  }, []);

  const openPreview = async (sessionId) => {
    setPreviewLoading(true);
    setPreview(null);
    try {
      const full = await getReport(sessionId);
      setPreview(full);
    } catch {
      // fall back — navigate to full results page
      navigate(`/results/${sessionId}`);
    } finally {
      setPreviewLoading(false);
    }
  };

  const visible = reports.filter((r) => !query || (r.url || '').toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div className="reports-page fade-in">
      <div className="page-header">
        <div>
          <p className="page-eyebrow">Library</p>
          <h1 className="page-title">Reports</h1>
          <p className="page-sub">All generated test reports · preview, open or download as HTML / PDF</p>
        </div>
        <button className="btn-primary-sm" onClick={() => navigate('/test')}>
          + New Test
        </button>
      </div>

      <div className="reports-layout">
        {/* ── Report List ── */}
        <div className="reports-list-col">
          {loading ? (
            <div className="empty-state card"><span className="spinner" /> Loading…</div>
          ) : reports.length === 0 ? (
            <div className="empty-state card">
              <p style={{ marginBottom: '1rem' }}>No reports yet.</p>
              <button className="btn-primary-sm" onClick={() => navigate('/test')}>
                Run your first test
              </button>
            </div>
          ) : (
            <>
            <div className="toolbar">
              <label className="search-input">
                <Search size={15} aria-hidden="true" />
                <span className="sr-only">Search reports by URL</span>
                <input type="search" placeholder="Search by URL…" value={query}
                  onChange={(e) => { setQuery(e.target.value); setShown(24); }} />
              </label>
              <span className="toolbar-count">{visible.length} report{visible.length !== 1 ? 's' : ''}</span>
            </div>
            <div className="reports-grid">
              {visible.slice(0, shown).map((r) => {
                // Use pre-computed score from API
                const score = r.summary?.score
                  ?? (r.summary?.total
                    ? Math.round(((r.summary.passed || 0) / r.summary.total) * 100)
                    : null);
                const isActive = preview?.sessionId === r.sessionId;
                const grade = r.summary?.grade || gradeFor(score);
                return (
                  <div
                    className={`report-card card ${isActive ? 'report-card-active' : ''}`}
                    key={r.sessionId}
                  >
                    <div className="report-top">
                      <span className="report-favicon" aria-hidden="true"><FileText size={15} /></span>
                      <span className="report-url-block">
                        <span className="report-url" title={r.url}>{hostOf(r.url)}</span>
                        <span className="report-path">{pathOf(r.url) || 'Home page'}</span>
                      </span>
                      {grade && <span className={`grade-pill grade-${grade}`} title={`Grade ${grade}`}>{grade}</span>}
                    </div>
                    <div className="report-meta">
                      <span className="text-muted">{formatDateTime(r.createdAt)}</span>
                      {score != null && (
                        <span className={`badge ${score >= 80 ? 'badge-success' : score >= 50 ? 'badge-warning' : 'badge-danger'}`}>
                          {score}%
                        </span>
                      )}
                    </div>
                    <div className="report-stats">
                      <span className="stat-chip ok">{r.summary?.passed ?? 0} passed</span>
                      <span className="stat-chip bad">{r.summary?.failed ?? 0} failed</span>
                      {r.accessibility?.violations?.length != null && (
                        <span className="stat-chip warn">{r.accessibility.violations.length} a11y</span>
                      )}
                    </div>
                    <div className="report-actions">
                      <button
                        className="btn-link"
                        onClick={() => openPreview(r.sessionId)}
                        aria-expanded={isActive}
                      >
                        {isActive ? <><EyeOff size={14} aria-hidden="true" /> Hide preview</> : <><Eye size={14} aria-hidden="true" /> Quick preview</>}
                      </button>
                      <button
                        className="btn-link"
                        onClick={() => navigate(`/results/${r.sessionId}`)}
                      >
                        Full report →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            {shown < visible.length && (
              <div className="load-more">
                <button className="btn-ghost-sm" onClick={() => setShown((n) => n + 24)}>
                  Show more ({visible.length - shown} left)
                </button>
              </div>
            )}
            </>
          )}
        </div>

        {/* ── Quick Preview Panel ── */}
        {(previewLoading || preview) && (
          <div className="preview-panel card fade-in">
            {previewLoading ? (
              <div className="preview-loading">
                <span className="spinner" /> Loading preview…
              </div>
            ) : (
              <>
                <div className="preview-header">
                  <div>
                    <h2 className="preview-title">Quick Preview</h2>
                    <p className="text-muted preview-url">{preview.url}</p>
                  </div>
                  <button className="btn-ghost-sm icon-btn" onClick={() => setPreview(null)} aria-label="Close preview"><X size={14} aria-hidden="true" /></button>
                </div>

                {/* Score */}
                <div className={`preview-score score-chip-${(preview.summary?.score ?? 0) >= 80 ? 'good' : (preview.summary?.score ?? 0) >= 50 ? 'ok' : 'bad'}`}>
                  <span className="preview-score-val">{preview.summary?.score ?? 0}%</span>
                  <span className="preview-score-lbl">Quality Score{preview.summary?.grade ? ` · Grade ${preview.summary.grade}` : ''}</span>
                </div>

                {/* Export */}
                <div className="preview-export">
                  <a className="btn-ghost-sm" href={getExportUrl(preview.sessionId, 'html')} download><Download size={14} aria-hidden="true" /> HTML</a>
                  <a className="btn-ghost-sm" href={getExportUrl(preview.sessionId, 'pdf')} download><Download size={14} aria-hidden="true" /> PDF</a>
                </div>

                {/* Stats row */}
                <div className="preview-stats">
                  <div className="pstat"><span className="pstat-v text-success">{preview.summary?.passed ?? 0}</span><span className="pstat-l">Passed</span></div>
                  <div className="pstat"><span className="pstat-v text-danger">{preview.summary?.failed ?? 0}</span><span className="pstat-l">Failed</span></div>
                  <div className="pstat"><span className="pstat-v text-warning">{preview.accessibility?.violations?.length ?? 0}</span><span className="pstat-l">A11y</span></div>
                </div>

                {/* AI summary */}
                {preview.aiAnalysis?.summary && (
                  <div className="preview-ai">
                    <p className="preview-ai-label"><Sparkles size={13} aria-hidden="true" /> AI Summary</p>
                    <p className="preview-ai-text">{preview.aiAnalysis.summary}</p>
                  </div>
                )}

                {/* Top violations */}
                {preview.accessibility?.violations?.length > 0 && (
                  <div className="preview-violations">
                    <p className="preview-section-label">Top Accessibility Issues</p>
                    {preview.accessibility.violations.slice(0, 3).map((v, i) => (
                      <div key={i} className="preview-violation">
                        <span className={`badge badge-${v.impact === 'critical' || v.impact === 'serious' ? 'danger' : 'warning'}`}>
                          {v.impact}
                        </span>
                        <span className="pv-desc">{v.description}</span>
                      </div>
                    ))}
                    {preview.accessibility.violations.length > 3 && (
                      <p className="text-muted" style={{ fontSize: '0.8rem', marginTop: '0.5rem' }}>
                        +{preview.accessibility.violations.length - 3} more — view full report
                      </p>
                    )}
                  </div>
                )}

                <button
                  className="btn-primary-sm"
                  style={{ marginTop: '1rem', width: '100%', justifyContent: 'center' }}
                  onClick={() => navigate(`/results/${preview.sessionId}`)}
                >
                  Open Full Report <ArrowRight size={15} aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
