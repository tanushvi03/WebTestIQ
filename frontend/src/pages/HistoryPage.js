import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, ArrowRight, Clock } from 'lucide-react';
import { getHistory } from '../services/api';
import { gradeFor, hostOf, pathOf, formatDateTime } from '../utils/format';
import './HistoryPage.css';

const PAGE_SIZE = 25;

export default function HistoryPage() {
  const navigate = useNavigate();
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter]   = useState('all');
  const [query, setQuery]     = useState('');
  const [shown, setShown]     = useState(PAGE_SIZE);

  useEffect(() => {
    getHistory()
      .then((d) => setHistory(Array.isArray(d) ? d : []))
      .catch(() => setHistory([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { setShown(PAGE_SIZE); }, [filter, query]);

  const counts = useMemo(() => ({
    all:    history.length,
    passed: history.filter((h) => h.failed === 0).length,
    failed: history.filter((h) => h.failed > 0).length,
  }), [history]);

  const filtered = history.filter((h) => {
    const byStatus = filter === 'all' ? true : filter === 'passed' ? h.failed === 0 : h.failed > 0;
    const byQuery  = !query || (h.url || '').toLowerCase().includes(query.trim().toLowerCase());
    return byStatus && byQuery;
  });

  return (
    <div className="history-page fade-in">
      <div className="page-header">
        <div>
          <p className="page-eyebrow">Runs</p>
          <h1 className="page-title">Test History</h1>
          <p className="page-sub">All past test sessions ({history.length} total)</p>
        </div>
        <button className="btn-primary-sm" onClick={() => navigate('/test')}>+ New Test</button>
      </div>

      <div className="toolbar">
        <div className="filter-bar" role="group" aria-label="Filter by result">
          {['all', 'passed', 'failed'].map((f) => (
            <button
              key={f}
              className={`filter-btn ${filter === f ? 'active' : ''}`}
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
              <span className="filter-count">{counts[f]}</span>
            </button>
          ))}
        </div>
        <label className="search-input">
          <Search size={15} aria-hidden="true" />
          <span className="sr-only">Search by URL</span>
          <input type="search" placeholder="Search by URL…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>

      {loading ? (
        <div className="empty-state card"><span className="spinner" /> Loading…</div>
      ) : filtered.length === 0 ? (
        <div className="empty-state card">
          <span className="empty-state-icon"><Clock size={20} aria-hidden="true" /></span>
          No test runs match this filter.
        </div>
      ) : (
        <div className="card table-card">
          <div className="table-scroll">
            <table className="history-table" aria-label="Test history">
              <thead>
                <tr>
                  <th>URL</th>
                  <th>Date &amp; Time</th>
                  <th>Passed</th>
                  <th>Failed</th>
                  <th>A11y Violations</th>
                  <th>Score</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, shown).map((run) => {
                  const score = run.score != null
                    ? run.score
                    : (run.passed != null && run.failed != null)
                      ? Math.round((run.passed / Math.max(run.passed + run.failed, 1)) * 100)
                      : null;
                  const grade = run.grade || gradeFor(score);
                  return (
                    <tr key={run.sessionId}>
                      <td className="url-cell" title={run.url}>
                        <span className="url-host">{hostOf(run.url)}</span>
                        {pathOf(run.url) && <span className="url-path">{pathOf(run.url)}</span>}
                      </td>
                      <td className="date-cell">{formatDateTime(run.createdAt)}</td>
                      <td className="text-success num-cell">{run.passed ?? '—'}</td>
                      <td className="text-danger num-cell">{run.failed ?? '—'}</td>
                      <td className="text-warning num-cell">{run.a11yViolations ?? '—'}</td>
                      <td>
                        {score != null ? (
                          <span className="score-cell">
                            <span className={`grade-pill grade-${grade}`}>{grade}</span>
                            <span className="score-num">{score}%</span>
                          </span>
                        ) : '—'}
                      </td>
                      <td>
                        <span className={`badge badge-${run.status === 'completed' ? 'success' : run.status === 'failed' ? 'danger' : 'warning'}`}>
                          {run.status}
                        </span>
                      </td>
                      <td>
                        <button className="btn-link" onClick={() => navigate(`/results/${run.sessionId}`)}>
                          View <ArrowRight size={14} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="table-foot">
            <span>Showing {Math.min(shown, filtered.length)} of {filtered.length}</span>
            {shown < filtered.length && (
              <button className="btn-ghost-sm" onClick={() => setShown((n) => n + PAGE_SIZE)}>Show more</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
