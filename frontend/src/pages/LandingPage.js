import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Zap, MousePointerClick, Accessibility, Link2, Gauge, Sparkles, FileDown,
  Globe, ScanSearch, ClipboardCheck, ArrowRight,
} from 'lucide-react';
import './LandingPage.css';

const FEATURES = [
  { Icon: MousePointerClick, title: 'UI Automation',
    desc: 'Playwright drives a real Chromium browser: page load, title, navigation, forms, inputs and console errors, with a screenshot at every step.' },
  { Icon: Accessibility, title: 'Accessibility & Keyboard',
    desc: 'axe-core checks WCAG 2.1 A/AA rules, then WebTestIQ presses Tab like a keyboard-only user to find traps, hidden focus and missing focus styles.' },
  { Icon: Link2, title: 'Broken Links',
    desc: 'Every internal and external link found while crawling is requested and classified as OK, broken, blocked or slow.' },
  { Icon: Gauge, title: 'Performance & SEO',
    desc: 'Core Web Vitals (LCP, FCP, CLS, TTFB), page weight and request count, plus on-page SEO checks for titles, meta tags and headings.' },
  { Icon: Sparkles, title: 'AI Fix Suggestions',
    desc: 'GPT or Gemini reads the failures and explains each one in plain language with a concrete fix. Works offline with rule-based advice too.' },
  { Icon: FileDown, title: 'Scored Reports',
    desc: 'A severity-weighted quality score with an A–F grade per category, run history, and one-click HTML or PDF reports to share.' },
];

const STEPS = [
  { Icon: Globe,          title: 'Enter a URL',        desc: 'Pick the checks you want — every module is on by default.' },
  { Icon: ScanSearch,     title: 'WebTestIQ tests it', desc: 'It crawls the site and runs nine stages in a real headless browser.' },
  { Icon: ClipboardCheck, title: 'Fix what matters',   desc: 'Issues are ranked by severity, with screenshots and suggested fixes.' },
];

const STACK = ['React', 'Node.js', 'Express', 'Playwright', 'axe-core', 'Newman', 'OpenAI / Gemini'];

export default function LandingPage() {
  const navigate = useNavigate();

  return (
    <div className="landing">
      <a href="#main" className="skip-link">Skip to main content</a>

      {/* ── Header ── */}
      <header className="landing-header">
        <div className="landing-logo">
          <span className="logo-mark" aria-hidden="true"><Zap size={16} strokeWidth={2.5} /></span>
          <span>WebTestIQ</span>
        </div>
        <nav className="landing-nav" aria-label="Page sections">
          <a href="#features">Features</a>
          <a href="#how">How it works</a>
        </nav>
        <button className="btn-primary" onClick={() => navigate('/login')}>
          Get Started <ArrowRight size={16} aria-hidden="true" />
        </button>
      </header>

      <main id="main">
        {/* ── Hero ── */}
        <section className="hero">
          <div className="hero-glow" aria-hidden="true" />
          <div className="hero-content fade-in">
            <div className="hero-tag"><span className="hero-tag-dot" aria-hidden="true" /> AI-Powered · Automated · Open</div>
            <h1 className="hero-title">
              Test Any Website.<br />
              <span className="gradient-text">Understand Every Failure.</span>
            </h1>
            <p className="hero-subtitle">
              Enter a URL. WebTestIQ checks UI, accessibility, keyboard navigation, broken links,
              performance and SEO in a real browser, then explains what went wrong and how to fix it.
            </p>
            <div className="hero-actions">
              <button className="btn-primary btn-lg" onClick={() => navigate('/login')}>
                Start Testing Free
              </button>
              <button
                className="btn-ghost btn-lg"
                onClick={() => document.getElementById('features').scrollIntoView({ behavior: 'smooth' })}
              >
                See Features
              </button>
            </div>
            <ul className="hero-stats" aria-label="Highlights">
              <li><strong>9</strong> test stages</li>
              <li><strong>WCAG 2.1</strong> A / AA</li>
              <li><strong>A–F</strong> graded reports</li>
            </ul>
          </div>

          {/* Decorative run preview */}
          <div className="hero-terminal fade-in" aria-hidden="true">
            <div className="terminal-bar">
              <span className="dot red" />
              <span className="dot yellow" />
              <span className="dot green" />
              <span className="terminal-title">webtestiq — run</span>
            </div>
            <div className="terminal-body">
              <p><span className="t-prompt">$</span> test https://shop.example</p>
              <p className="t-ok">✓ Crawled 8 pages · 1 behind login</p>
              <p className="t-err">✗ Links: 2 broken of 64 (HTTP 404)</p>
              <p className="t-ok">✓ UI: 8 / 8 checks passed</p>
              <p className="t-warn">⚠ WCAG: 4 violations · 1 critical</p>
              <p className="t-warn">⚠ Keyboard: no visible focus on 6 links</p>
              <p className="t-ok">✓ LCP 1.9 s · CLS 0.02 · 1.1 MB</p>
              <p className="t-info">✦ AI: 5 fixes suggested</p>
              <p className="t-score">Quality score <b>78</b> · Grade C</p>
            </div>
          </div>
        </section>

        {/* ── Stack strip ── */}
        <section className="stack-strip" aria-label="Built with">
          <span className="stack-label">Built with</span>
          {STACK.map((s) => <span key={s} className="stack-chip">{s}</span>)}
        </section>

        {/* ── Features ── */}
        <section id="features" className="features-section">
          <p className="section-eyebrow">Features</p>
          <h2 className="section-title">Everything in one platform</h2>
          <p className="section-sub">No configuration files. No separate tools. Just a URL.</p>
          <div className="features-grid">
            {FEATURES.map(({ Icon, title, desc }) => (
              <div className="feature-card card" key={title}>
                <span className="feature-icon" aria-hidden="true"><Icon size={20} /></span>
                <h3 className="feature-title">{title}</h3>
                <p className="feature-desc">{desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── How it works ── */}
        <section id="how" className="how-section">
          <p className="section-eyebrow">How it works</p>
          <h2 className="section-title">From URL to fix list in about a minute</h2>
          <ol className="steps">
            {STEPS.map(({ Icon, title, desc }, i) => (
              <li className="step" key={title}>
                <span className="step-num">{i + 1}</span>
                <span className="step-icon" aria-hidden="true"><Icon size={20} /></span>
                <h3>{title}</h3>
                <p>{desc}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* ── CTA ── */}
        <section className="cta-section">
          <h2>Ready to run your first test?</h2>
          <p>It takes 30 seconds — just enter a URL and click Start.</p>
          <button className="btn-primary btn-lg" onClick={() => navigate('/login')}>
            Launch Platform <ArrowRight size={18} aria-hidden="true" />
          </button>
        </section>
      </main>

      <footer className="landing-footer">
        <p>WebTestIQ · AI-Powered Web Quality &amp; Accessibility Testing Platform</p>
        <p className="landing-footer-sub">Designed and built by Tanushvi Madaan · B.E. Computer Science Engineering</p>
      </footer>
    </div>
  );
}
