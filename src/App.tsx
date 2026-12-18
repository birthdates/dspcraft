import React, { useMemo, useRef, useState } from 'react';
import {
  applyFilter,
  computeFrequencyResponse,
  computeSignalStats,
  designFilter,
  encodeWav,
  filterFromPoleZero,
  generateMultiTone,
  generateWaveform,
  makeConjugatePair,
  type Complex,
  type FilterKind,
  type FilterTopology,
  type WaveformType,
  type WindowType,
} from './dsp/index.js';
import { BodePlot } from './components/BodePlot.js';
import { CodeExportModal } from './components/CodeExportModal.js';
import { PoleZeroPlot } from './components/PoleZeroPlot.js';
import { ResponseView } from './components/ResponseView.js';
import { SpectrumView } from './components/SpectrumView.js';

const PRESETS = [
  {
    name: 'Anti-Alias LP',
    topology: 'butterworth' as FilterTopology,
    kind: 'lowpass' as FilterKind,
    cutoffHz: 2200,
    order: 4,
    rippleDb: 1,
    q: 0.707,
    window: 'blackman' as WindowType,
  },
  {
    name: 'Sharp Cheby LP',
    topology: 'chebyshev1' as FilterTopology,
    kind: 'lowpass' as FilterKind,
    cutoffHz: 1800,
    order: 4,
    rippleDb: 1.5,
    q: 0.707,
    window: 'blackman' as WindowType,
  },
  {
    name: '60 Hz Hum Notch',
    topology: 'biquad-rbj' as FilterTopology,
    kind: 'notch' as FilterKind,
    cutoffHz: 1200,
    order: 2,
    rippleDb: 1,
    q: 6.0,
    window: 'hann' as WindowType,
  },
  {
    name: 'Linear-Phase FIR',
    topology: 'fir-window' as FilterTopology,
    kind: 'lowpass' as FilterKind,
    cutoffHz: 2400,
    order: 31,
    rippleDb: 1,
    q: 0.707,
    window: 'blackman-harris' as WindowType,
  },
];

export const App: React.FC = () => {
  const [sampleRate, setSampleRate] = useState(16000);
  const [topology, setTopology] = useState<FilterTopology>('butterworth');
  const [kind, setKind] = useState<FilterKind>('lowpass');
  const [cutoffHz, setCutoffHz] = useState(2200);
  const [order, setOrder] = useState(4);
  const [rippleDb, setRippleDb] = useState(1.2);
  const [q, setQ] = useState(1.0);
  const [gainDb, setGainDb] = useState(6);
  const [windowType, setWindowType] = useState<WindowType>('hann');

  const [customPzMode, setCustomPzMode] = useState(false);
  const [customPoles, setCustomPoles] = useState<Complex[]>(() => [
    ...makeConjugatePair(0.84, 0.48),
    ...makeConjugatePair(0.72, 1.05),
  ]);
  const [customZeros, setCustomZeros] = useState<Complex[]>(() => [
    { re: -1, im: 0 },
    ...makeConjugatePair(1.0, 2.1),
  ]);

  const [signalSource, setSignalSource] = useState<'multitone' | WaveformType>('multitone');
  const [sigFreq, setSigFreq] = useState(550);
  const [showExport, setShowExport] = useState(false);
  const [playingMode, setPlayingMode] = useState<'off' | 'raw' | 'filtered'>('off');

  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);

  const filter = useMemo(() => {
    if (customPzMode) {
      return filterFromPoleZero(
        {
          poles: customPoles,
          zeros: customZeros,
          gain: 0.25,
          sampleRate,
        },
        'Custom Z-Plane Filter',
      );
    }
    return designFilter({
      topology,
      kind,
      sampleRate,
      cutoffHz,
      order,
      rippleDb,
      q,
      gainDb,
      window: windowType,
    });
  }, [customPzMode, customPoles, customZeros, topology, kind, sampleRate, cutoffHz, order, rippleDb, q, gainDb, windowType]);

  const freqResponse = useMemo(() => computeFrequencyResponse(filter, 360), [filter]);

  const rawSignal = useMemo(() => {
    const n = 1024;
    if (signalSource === 'multitone') {
      return generateMultiTone(
        sampleRate,
        n,
        [
          { frequencyHz: sigFreq, amplitude: 0.65 },
          { frequencyHz: Math.min(sampleRate * 0.36, sigFreq * 4.5), amplitude: 0.45 },
          { frequencyHz: Math.min(sampleRate * 0.42, sigFreq * 7.2), amplitude: 0.3 },
        ],
        0.04,
      );
    }
    return generateWaveform(signalSource, sampleRate, n, sigFreq, 0.85, {
      endFrequencyHz: sampleRate * 0.44,
    });
  }, [signalSource, sampleRate, sigFreq]);

  const filteredSignal = useMemo(() => applyFilter(filter, rawSignal), [filter, rawSignal]);
  const rawStats = useMemo(() => computeSignalStats(rawSignal), [rawSignal]);
  const filtStats = useMemo(() => computeSignalStats(filteredSignal), [filteredSignal]);

  const stopAudio = () => {
    try {
      sourceNodeRef.current?.stop();
    } catch {
      // ignore if already stopped
    }
    sourceNodeRef.current = null;
    setPlayingMode('off');
  };

  const playAudio = (mode: 'raw' | 'filtered') => {
    stopAudio();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
    const ctx = audioCtxRef.current;

    const previewLen = sampleRate; // 1 second playback buffer
    const longRaw =
      signalSource === 'multitone'
        ? generateMultiTone(
            sampleRate,
            previewLen,
            [
              { frequencyHz: sigFreq, amplitude: 0.5 },
              { frequencyHz: Math.min(sampleRate * 0.36, sigFreq * 4.5), amplitude: 0.35 },
              { frequencyHz: Math.min(sampleRate * 0.42, sigFreq * 7.2), amplitude: 0.25 },
            ],
            0.03,
          )
        : generateWaveform(signalSource, sampleRate, previewLen, sigFreq, 0.55, {
            endFrequencyHz: sampleRate * 0.44,
          });
    const data = mode === 'raw' ? longRaw : applyFilter(filter, longRaw);

    const buf = ctx.createBuffer(1, data.length, sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      ch[i] = Math.max(-0.95, Math.min(0.95, Number.isFinite(data[i]) ? data[i] : 0));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(ctx.destination);
    src.start();
    sourceNodeRef.current = src;
    setPlayingMode(mode);
  };

  const downloadWav = () => {
    const bytes = encodeWav(filteredSignal, sampleRate);
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dspcraft_filtered.wav';
    a.click();
    URL.revokeObjectURL(url);
  };

  const applyPreset = (p: (typeof PRESETS)[number]) => {
    setCustomPzMode(false);
    setTopology(p.topology);
    setKind(p.kind);
    setCutoffHz(p.cutoffHz);
    setOrder(p.order);
    setRippleDb(p.rippleDb);
    setQ(p.q);
    setWindowType(p.window);
  };

  const toggleCustomPz = () => {
    if (!customPzMode) {
      if (filter.poles.length > 0) setCustomPoles(filter.poles.map((p) => ({ ...p })));
      if (filter.zeros.length > 0) setCustomZeros(filter.zeros.map((z) => ({ ...z })));
    }
    setCustomPzMode(!customPzMode);
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">◈</div>
          <div>
            <h1>dspcraft</h1>
            <span className="brand-sub">Interactive DSP &amp; Digital Filter Workbench</span>
          </div>
        </div>

        <div className="topbar-actions">
          <span className={`status-pill ${filter.stable ? 'ok' : 'warn'}`}>
            {filter.stable ? 'STABLE' : 'UNSTABLE'} · max |p| = {filter.maxPoleRadius.toFixed(3)}
          </span>
          <button
            type="button"
            className={`btn-secondary ${playingMode === 'raw' ? 'is-playing' : ''}`}
            onClick={() => (playingMode === 'raw' ? stopAudio() : playAudio('raw'))}
          >
            {playingMode === 'raw' ? '■ Stop Raw' : '▶ Audition Raw'}
          </button>
          <button
            type="button"
            className={`btn-secondary ${playingMode === 'filtered' ? 'is-playing' : ''}`}
            onClick={() => (playingMode === 'filtered' ? stopAudio() : playAudio('filtered'))}
          >
            {playingMode === 'filtered' ? '■ Stop Filt' : '▶ Audition Filtered'}
          </button>
          <button type="button" className="btn-secondary" onClick={downloadWav}>
            ↓ WAV
          </button>
          <button type="button" className="btn-primary" onClick={() => setShowExport(true)}>
            Export Code
          </button>
        </div>
      </header>

      <div className="workspace">
        <aside className="sidebar">
          <section className="control-card">
            <h4>Quick Presets</h4>
            <div className="preset-grid">
              {PRESETS.map((p) => (
                <button key={p.name} type="button" className="preset-btn" onClick={() => applyPreset(p)}>
                  {p.name}
                </button>
              ))}
            </div>
          </section>

          <section className="control-card">
            <div className="card-row">
              <h4>Filter Design</h4>
              <button
                type="button"
                className={`toggle-chip ${customPzMode ? 'active' : ''}`}
                onClick={toggleCustomPz}
              >
                Custom P/Z
              </button>
            </div>

            <label>
              <span>Sample Rate</span>
              <select value={sampleRate} onChange={(e) => setSampleRate(Number(e.target.value))}>
                <option value={8000}>8,000 Hz</option>
                <option value={16000}>16,000 Hz</option>
                <option value={44100}>44,100 Hz</option>
                <option value={48000}>48,000 Hz</option>
              </select>
            </label>

            {!customPzMode && (
              <>
                <label>
                  <span>Topology</span>
                  <select value={topology} onChange={(e) => setTopology(e.target.value as FilterTopology)}>
                    <option value="butterworth">Butterworth (IIR)</option>
                    <option value="chebyshev1">Chebyshev Type I (IIR)</option>
                    <option value="biquad-rbj">RBJ Audio Biquad</option>
                    <option value="fir-window">Windowed-Sinc (FIR)</option>
                  </select>
                </label>

                <label>
                  <span>Response Type</span>
                  <select value={kind} onChange={(e) => setKind(e.target.value as FilterKind)}>
                    <option value="lowpass">Lowpass</option>
                    <option value="highpass">Highpass</option>
                    <option value="bandpass">Bandpass</option>
                    <option value="bandstop">Bandstop</option>
                    <option value="notch">Notch</option>
                    <option value="peaking">Peaking EQ</option>
                  </select>
                </label>

                <label>
                  <span>Cutoff / Center: <strong>{cutoffHz} Hz</strong></span>
                  <input
                    type="range"
                    min={80}
                    max={Math.round(sampleRate * 0.45)}
                    step={20}
                    value={Math.min(cutoffHz, Math.round(sampleRate * 0.45))}
                    onChange={(e) => setCutoffHz(Number(e.target.value))}
                  />
                </label>

                {topology === 'fir-window' ? (
                  <label>
                    <span>FIR Taps: <strong>{order < 5 ? order * 8 + 1 : order}</strong></span>
                    <input
                      type="range"
                      min={11}
                      max={101}
                      step={2}
                      value={order < 5 ? 31 : order}
                      onChange={(e) => setOrder(Number(e.target.value))}
                    />
                  </label>
                ) : (
                  <label>
                    <span>Filter Order: <strong>{order}</strong></span>
                    <input
                      type="range"
                      min={1}
                      max={8}
                      step={1}
                      value={Math.min(8, order)}
                      onChange={(e) => setOrder(Number(e.target.value))}
                    />
                  </label>
                )}

                {topology === 'chebyshev1' && (
                  <label>
                    <span>Passband Ripple: <strong>{rippleDb.toFixed(1)} dB</strong></span>
                    <input
                      type="range"
                      min={0.2}
                      max={5}
                      step={0.1}
                      value={rippleDb}
                      onChange={(e) => setRippleDb(Number(e.target.value))}
                    />
                  </label>
                )}

                {(topology === 'biquad-rbj' || kind === 'notch' || kind === 'bandpass' || kind === 'peaking') && (
                  <label>
                    <span>Q Factor: <strong>{q.toFixed(2)}</strong></span>
                    <input
                      type="range"
                      min={0.2}
                      max={12}
                      step={0.1}
                      value={q}
                      onChange={(e) => setQ(Number(e.target.value))}
                    />
                  </label>
                )}

                {kind === 'peaking' && (
                  <label>
                    <span>EQ Gain: <strong>{gainDb > 0 ? `+${gainDb}` : gainDb} dB</strong></span>
                    <input
                      type="range"
                      min={-15}
                      max={15}
                      step={0.5}
                      value={gainDb}
                      onChange={(e) => setGainDb(Number(e.target.value))}
                    />
                  </label>
                )}
              </>
            )}
          </section>

          <section className="control-card">
            <h4>Input Signal &amp; Window</h4>
            <label>
              <span>Signal Source</span>
              <select
                value={signalSource}
                onChange={(e) => setSignalSource(e.target.value as 'multitone' | WaveformType)}
              >
                <option value="multitone">Multi-Tone + Noise</option>
                <option value="chirp">Linear Sweep (Chirp)</option>
                <option value="square">Square Wave</option>
                <option value="sawtooth">Sawtooth Wave</option>
                <option value="sine">Pure Sine</option>
                <option value="white-noise">White Noise</option>
                <option value="pink-noise">Pink Noise</option>
              </select>
            </label>

            <label>
              <span>Base Frequency: <strong>{sigFreq} Hz</strong></span>
              <input
                type="range"
                min={100}
                max={3000}
                step={25}
                value={sigFreq}
                onChange={(e) => setSigFreq(Number(e.target.value))}
              />
            </label>

            <label>
              <span>Analysis Window</span>
              <select value={windowType} onChange={(e) => setWindowType(e.target.value as WindowType)}>
                <option value="hann">Hann</option>
                <option value="hamming">Hamming</option>
                <option value="blackman">Blackman</option>
                <option value="blackman-harris">Blackman-Harris</option>
                <option value="rectangular">Rectangular</option>
              </select>
            </label>
          </section>

          <section className="control-card metrics-card">
            <h4>Telemetry</h4>
            <div className="metric-grid">
              <div>
                <span className="m-label">RAW RMS</span>
                <span className="m-val">{rawStats.rms.toFixed(3)}</span>
              </div>
              <div>
                <span className="m-label">FILT RMS</span>
                <span className="m-val accent">{filtStats.rms.toFixed(3)}</span>
              </div>
              <div>
                <span className="m-label">ATTENUATION</span>
                <span className="m-val">
                  {filtStats.rms > 1e-6 && rawStats.rms > 1e-6
                    ? `${(20 * Math.log10(filtStats.rms / rawStats.rms)).toFixed(1)} dB`
                    : '—'}
                </span>
              </div>
              <div>
                <span className="m-label">COEFFS</span>
                <span className="m-val">{filter.b.length} / {filter.a.length}</span>
              </div>
            </div>
          </section>
        </aside>

        <main className="main-grid">
          <div className="left-col">
            <BodePlot
              response={freqResponse}
              sampleRate={sampleRate}
              cutoffHz={customPzMode ? undefined : cutoffHz}
            />
            <SpectrumView
              rawSignal={rawSignal}
              filteredSignal={filteredSignal}
              sampleRate={sampleRate}
              windowType={windowType}
            />
          </div>

          <div className="right-col">
            <PoleZeroPlot
              poles={filter.poles}
              zeros={filter.zeros}
              editable={customPzMode}
              onUpdate={(p, z) => {
                setCustomPoles(p);
                setCustomZeros(z);
              }}
            />
            <ResponseView filter={filter} />
          </div>
        </main>
      </div>

      {showExport && <CodeExportModal filter={filter} onClose={() => setShowExport(false)} />}
    </div>
  );
};
export default App;
