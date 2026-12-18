import React, { useState } from 'react';
import { exportFilterCode, type DigitalFilter, type ExportLanguage } from '../dsp/index.js';

interface CodeExportModalProps {
  filter: DigitalFilter;
  onClose: () => void;
}

const LANGS: { id: ExportLanguage; label: string; ext: string }[] = [
  { id: 'c', label: 'C Header', ext: 'h' },
  { id: 'rust', label: 'Rust', ext: 'rs' },
  { id: 'python', label: 'Python (SciPy)', ext: 'py' },
  { id: 'typescript', label: 'TypeScript', ext: 'ts' },
];

export const CodeExportModal: React.FC<CodeExportModalProps> = ({ filter, onClose }) => {
  const [lang, setLang] = useState<ExportLanguage>('c');
  const [copied, setCopied] = useState(false);

  const code = exportFilterCode(filter, lang);
  const current = LANGS.find((l) => l.id === lang)!;

  const copy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const download = () => {
    const blob = new Blob([code], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dspcraft_filter.${current.ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>Export Filter Coefficients</h2>
            <p className="panel-sub">{filter.label} @ {filter.sampleRate} Hz</p>
          </div>
          <button type="button" className="btn-ghost" onClick={onClose}>✕</button>
        </div>

        <div className="modal-toolbar">
          <div className="segmented">
            {LANGS.map((l) => (
              <button
                key={l.id}
                type="button"
                className={lang === l.id ? 'active' : ''}
                onClick={() => setLang(l.id)}
              >
                {l.label}
              </button>
            ))}
          </div>
          <div className="btn-row">
            <button type="button" className="btn-secondary" onClick={copy}>
              {copied ? 'Copied!' : 'Copy'}
            </button>
            <button type="button" className="btn-primary" onClick={download}>
              Download .{current.ext}
            </button>
          </div>
        </div>

        <pre className="code-block">
          <code>{code}</code>
        </pre>
      </div>
    </div>
  );
};
