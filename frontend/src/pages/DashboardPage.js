import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend,
  CartesianGrid, AreaChart, Area,
} from 'recharts';
import {
  Activity, CheckCircle, XCircle, TrendingUp, Play, Globe, FlaskConical, Sparkles, ArrowRight,
} from 'lucide-react';
import { getHistory } from '../services/api';
import { gradeFor, hostOf, pathOf, formatDateTime, timeAgo } from '../utils/format';
import './DashboardPage.css';

const STAT_CARDS = (stats) => [
  { label: 'Total Runs',   value: stats.total,  color: 'info',    Icon: Activity,
    tooltip: 'Total number of test sessions run', sub: stats.lastRun ? `Last run ${timeAgo(stats.lastRun)}` : 'No runs yet' },
  { label: 'Tests Passed', value: stats.passed, color: 'success', Icon: CheckCircle,
    tooltip: 'Total individual checks that passed', sub: stats.passRate != null ? `${stats.passRate}% pass rate` : '—' },
  { label: 'Tests Failed', value: stats.failed, color: 'danger',  Icon: XCircle,
    tooltip: 'Total individual checks that failed', sub: 'Across all runs' },
  { label: 'Avg Score',    value: stats.avgScore != null ? `${stats.avgScore}%` : '—', color: 'accent', Icon: TrendingUp,
    tooltip: 'Average quality score across all runs', sub: stats.avgScore != null ? `Grade ${gradeFor(stats.avgScore)} on average` : '—' },
];

const CHART_COLORS = { passed: '#4ade80', failed: '#f87171', score: '#8b7cf6' };

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <p className="tooltip-label">{payload[0]?.payload?.full || label}</p>
      {payload.map((p) => (
        <p key={p.name} className="tooltip-row">
          <span className="tooltip-swatch" style={{ background: p.color }} />
          {p.name}: <strong>{p.value}{p.name === 'Score' ? '' : ''}</strong>
        </p>
      ))}
    </div>
  );
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getHistory()
      .then((data) => setHistory(Array.isArray(data) ? data : []))
      .catch(() => setHistory([]))
      .finally(() => setLoading(false));
  }, []);

  const stats = history.reduce(
    (acc, h) => ({
      total:    acc.total    + 1,
      passed:   acc.passed   + (h.passed  || 0),
      failed:   acc.failed   + (h.failed  || 0),
      scoreSum: acc.scoreSum + (h.score   || 0),
    }),
    { total: 0, passed: 0, failed: 0, scoreSum: 0 }
  );
  stats.avgScore = stats.total ? Math.round(stats.scoreSum / stats.total) : null;
  stats.passRate = stats.passed + stats.failed ? Math.round((stats.passed / (stats.passed + stats.failed)) * 100) : null;
  stats.lastRun  = history[0]?.createdAt;

  const recent = [...history].slice(0, 10).reverse();
  const chartData = recent.slice(-8).map((h, i) => ({
    name:   `#${history.length - (recent.slice(-8).length - 1 - i)}`,
    full:   `${hostOf(h.url)} · ${formatDateTime(h.createdAt)}`,
    Passed: h.passed ?? 0,
    Failed: h.failed ?? 0,
  }));
  const scoreData = recent.map((h, i) => ({
    name:  `#${history.length - (recent.length - 1 - i)}`,
    full:  `${hostOf(h.url)} · ${formatDateTime(h.createdAt)}`,
    Score: h.score ?? 0,
  }));

  const axisTick = { fill: '#8a8a93', fontSize: 11 };

  return (
    <div className="dashboard fade-in">
      {/* ── Header ── */}
      <div className="page-header">
        <div>
          <p className="page-eyebrow">Overview</p>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-sub">Quality trends across every automated test run</p>
        </div>
        <button className="btn-primary-sm" onClick={() => navigate('/test')} id="start-new-test-btn">
          <Play size={14} aria-hidden="true" /> New Test
        </button>
      </div>

      {/* ── Stat Cards ── */}
      <div className="stats-grid">
        {STAT_CARDS(stats).map(({ label, value, color, Icon, tooltip, sub }, idx) => (
          <div className={`stat-card stat-${color} fade-in stagger-${idx + 1}`} key={label} title={tooltip}>
            <div className="stat-top">
              <span className="stat-label">{label}</span>
              <span className="stat-icon-wrap"><Icon size={16} className="stat-icon" strokeWidth={2.2} aria-hidden="true" /></span>
            </div>
            <span className="stat-value">{loading ? '—' : value}</span>
            <span className="stat-sub">{loading ? '' : sub}</span>
          </div>
        ))}
      </div>

      {/* ── Charts ── */}
      {!loading && chartData.length > 0 && (
        <div className="charts-row">
          <div className="chart-card fade-in">
            <div className="section-header">
              <h2 className="section-title">Pass / Fail Trend</h2>
              <span className="section-meta">Last {chartData.length} runs</span>
            </div>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={chartData} barCategoryGap="30%" barGap={3}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="name" tick={axisTick} axisLine={{ stroke: 'rgba(255,255,255,0.07)' }} tickLine={false} />
                <YAxis tick={axisTick} axisLine={false} tickLine={false} allowDecimals={false} width={30} />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: '0.78rem', color: '#a1a1aa', paddingTop: '0.5rem' }} />
                <Bar dataKey="Passed" fill={CHART_COLORS.passed} fillOpacity={0.85} radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar dataKey="Failed" fill={CHART_COLORS.failed} fillOpacity={0.85} radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="chart-card fade-in">
            <div className="section-header">
              <h2 className="section-title">Quality Score Trend</h2>
              <span className="section-meta">Last {scoreData.length} runs</span>
            </div>
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={scoreData}>
                <defs>
                  <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={CHART_COLORS.score} stopOpacity={0.45} />
                    <stop offset="100%" stopColor={CHART_COLORS.score} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="name" tick={axisTick} axisLine={{ stroke: 'rgba(255,255,255,0.07)' }} tickLine={false} />
                <YAxis domain={[0, 100]} ticks={[0, 50, 80, 100]} tick={axisTick} axisLine={false} tickLine={false} width={30} />
                <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'rgba(255,255,255,0.15)' }} />
                <Area type="monotone" dataKey="Score" stroke={CHART_COLORS.score} strokeWidth={2.5}
                  fill="url(#scoreFill)" dot={{ r: 3, fill: CHART_COLORS.score, strokeWidth: 0 }} activeDot={{ r: 5 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* ── Recent Runs ── */}
      <div className="card runs-card fade-in">
        <div className="section-header runs-header">
          <h2 className="section-title">Recent Test Runs</h2>
          <button className="btn-link" onClick={() => navigate('/history')}>
            View all <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>

        {loading ? (
          <div className="empty-state"><span className="spinner" aria-label="Loading" /> Loading…</div>
        ) : history.length === 0 ? (
          <div className="empty-state">
            <span className="empty-state-icon"><Globe size={20} aria-hidden="true" /></span>
            <p>No test runs yet.</p>
            <button className="btn-primary-sm" onClick={() => navigate('/test')}>Run your first test</button>
          </div>
        ) : (
          <div className="runs-table-wrapper">
            <table className="runs-table" aria-label="Recent test runs">
              <thead>
                <tr>
                  <th>URL</th>
                  <th>Date</th>
                  <th>Passed</th>
                  <th>Failed</th>
                  <th>Score</th>
                  <th>Status</th>
                  <th><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {history.slice(0, 8).map((run) => {
                  const grade = run.grade || gradeFor(run.score);
                  return (
                    <tr key={run.sessionId} className="clickable-row" onClick={() => navigate(`/results/${run.sessionId}`)}>
                      <td className="url-cell" title={run.url}>
                        <span className="url-host">{hostOf(run.url)}</span>
                        {pathOf(run.url) && <span className="url-path">{pathOf(run.url)}</span>}
                      </td>
                      <td className="date-cell">{formatDateTime(run.createdAt)}</td>
                      <td className="text-success num-cell">{run.passed ?? '—'}</td>
                      <td className="text-danger num-cell">{run.failed ?? '—'}</td>
                      <td>
                        {run.score != null ? (
                          <span className="score-cell">
                            <span className={`grade-pill grade-${grade}`}>{grade}</span>
                            <span className="score-num">{run.score}%</span>
                          </span>
                        ) : '—'}
                      </td>
                      <td>
                        <span className={`badge badge-${run.status === 'completed' ? 'success' : run.status === 'failed' ? 'danger' : 'warning'}`}>
                          {run.status}
                        </span>
                      </td>
                      <td>
                        <button className="btn-link" onClick={(e) => { e.stopPropagation(); navigate(`/results/${run.sessionId}`); }}>
                          View <ArrowRight size={14} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Quick Tips ── */}
      <div className="tips-grid fade-in">
        <div className="tip-card">
          <span className="tip-icon" aria-hidden="true"><Globe size={18} /></span>
          <h3>Level 1 — Test any website</h3>
          <p>Enter a public URL and WebTestIQ runs UI, accessibility, keyboard, link, performance and SEO checks.</p>
        </div>
        <div className="tip-card">
          <span className="tip-icon" aria-hidden="true"><FlaskConical size={18} /></span>
          <h3>Level 2 — Platform self-tests</h3>
          <p>Run the Playwright suite in <code>tests/playwright/</code> and the Newman collection to validate this platform itself.</p>
        </div>
        <div className="tip-card">
          <span className="tip-icon" aria-hidden="true"><Sparkles size={18} /></span>
          <h3>AI Analysis</h3>
          <p>After each run, AI summarises the failures and suggests targeted fixes in plain language.</p>
        </div>
      </div>
    </div>
  );
}
