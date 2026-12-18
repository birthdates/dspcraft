# Architecture

`dspcraft` is structured as a cleanly layered TypeScript monorepo with **zero runtime dependencies** in its core DSP engine and CLI.

```
src/
├── dsp/                 # Pure, deterministic DSP math library (Node + Browser)
│   ├── complex.ts       # Complex arithmetic, polar/rect, conjugate helpers
│   ├── fft.ts           # Radix-2 Cooley-Tukey FFT/IFFT, windows, PSD, STFT
│   ├── filter.ts        # Butterworth, Chebyshev-I, RBJ biquad, windowed-sinc FIR, SOS, pole-zero
│   ├── signal.ts        # Multi-tone, chirp, waveforms, PRNG noise, RMS/SNR stats
│   ├── wav.ts           # 16-bit PCM mono WAV encoder & decoder
│   └── codegen.ts       # C, Rust, Python (SciPy/NumPy), and TypeScript exporters
├── cli/
│   └── index.ts         # Terminal interface: design, codegen, analyze, demo
└── components/          # React 19 interactive visualization layer
    ├── BodePlot.tsx     # Magnitude (dB), unwrapped phase, group delay
    ├── PoleZeroPlot.tsx # Draggable z-plane unit circle (conjugate-symmetric)
    ├── SpectrumView.tsx # FFT spectrum, time-domain waveform, STFT spectrogram canvas
    ├── ResponseView.tsx # Unit impulse h[n] and unit step s[n] plots
    └── CodeExportModal.tsx
```

## Key Design Decisions

1. **Second-Order Sections (SOS) by default** — High-order IIR filters are numerically fragile in direct form. `dspcraft` cascades normalized biquad sections and filters via Direct Form II Transposed to keep poles accurate and minimize quantization error.
2. **Exact separation of math and UI** — Every algorithm in `src/dsp/` runs identically in Vite/browser (for interactive real-time plotting + Web Audio auditioning) and in Node.js (for CLI automation and Vitest verification).
3. **Conjugate-locked pole/zero editing** — Dragging any complex pole or zero automatically mirrors its conjugate partner across the real axis, guaranteeing real-valued transfer function coefficients.
4. **Deterministic PRNG** — Noise generators use Mulberry32 so tests, previews, and benchmarks are 100% reproducible.
