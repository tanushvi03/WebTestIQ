import React, { useState } from 'react';
import { Download } from 'lucide-react';
import toast from 'react-hot-toast';
import { downloadReport, errorMessage } from '../services/api';

/** Downloads a report as HTML or PDF using the signed-in user's token. */
export default function ExportButton({ sessionId, format, label, id }) {
  const [busy, setBusy] = useState(false);
  const onClick = async () => {
    setBusy(true);
    try {
      await downloadReport(sessionId, format);
    } catch (e) {
      toast.error(errorMessage(e, `Could not create the ${format.toUpperCase()} report.`));
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" className="btn-ghost-sm" id={id} onClick={onClick} disabled={busy} aria-busy={busy}>
      {busy ? <span className="spinner" aria-hidden="true" /> : <Download size={14} aria-hidden="true" />}
      {busy ? 'Preparing…' : label}
    </button>
  );
}
