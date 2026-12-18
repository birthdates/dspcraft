# dspcraft

[![CI](https://github.com/birthdates/dspcraft/actions/workflows/ci.yml/badge.svg)](https://github.com/birthdates/dspcraft/actions/workflows/ci.yml)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)

**Interactive Digital Signal Processing, Filter Design, Pole-Zero Analysis & Spectral Workbench** — featuring a zero-dependency TypeScript DSP engine, a React/SVG/Canvas studio UI with Web Audio auditioning, and a companion Node CLI.

![Magnitude Response and Z-Plane Pole-Zero Map](examples/preview-bode-pz.svg)

![FFT Spectrum Before and After Filtering](examples/preview-spectrum.svg)

## Features

- **Digital Filter Design Engine (`src/dsp/filter.ts`)**
  - **IIR Butterworth** (orders 1–12) via bilinear transform & cascaded Second-Order Sections (SOS)
  - **IIR Chebyshev Type I** with configurable passband ripple (dB)
  - **RBJ Audio EQ Biquads** (`lowpass`, `highpass`, `bandpass`, `bandstop`, `notch`, `peaking`)
  - **Linear-Phase Windowed-Sinc FIR** (Hann, Hamming, Blackman, Blackman-Harris)
  - **Interactive Z-Plane Pole-Zero Editor** — drag poles (`×`) and zeros (`○`) directly on the unit circle with conjugate symmetry locking and live stability monitoring (`max |p| < 1`)
- **Spectral & Time-Domain Analysis (`src/dsp/fft.ts`, `src/dsp/signal.ts`)**
  - In-place iterative **Radix-2 Cooley-Tukey FFT & IFFT**
  - Single-sided **Magnitude Spectrum (dB)**, **STFT Spectrogram** (Canvas 2D plasma colormap), **Unwrapped Phase**, **Group Delay**, **Impulse `h[n]`**, and **Step `s[n]`** responses
  - Synthetic signal generator: multi-tone + noise, linear chirp, square, sawtooth, triangle, sine, white noise, Paul Kellet pink noise
- **Real-Time Audio & WAV I/O (`src/dsp/wav.ts`)**
  - Web Audio API **A/B Audition** (toggle raw vs filtered playback instantly)
  - Dependency-free 16-bit PCM mono **WAV encoder & decoder**
- **Multi-Language Coefficient Codegen (`src/dsp/codegen.ts`)**
  - Export exact `b[]`, `a[]`, and SOS matrices directly to **C (`.h`)**, **Rust (`.rs`)**, **Python / SciPy (`.py`)**, and **TypeScript (`.ts`)**
- **Terminal CLI (`src/cli/index.ts`)**
  - Design filters with ASCII Bode plots, generate code, analyze `.wav` files, or run the built-in benchmark demo

## Quick Start

```bash
git clone https://github.com/birthdates/dspcraft.git
cd dspcraft
npm install

# Launch the interactive web workbench
npm run dev

# Build web app + CLI, and run all unit tests
npm run build
npm test
```

## CLI Usage

```bash
# Design a 4th-order Butterworth lowpass and print an ASCII Bode plot
node dist-cli/cli/index.js design --topology butterworth --kind lowpass --fs 48000 --fc 4000 --order 4

# Export filter coefficients as a Rust module or C header
node dist-cli/cli/index.js codegen --topology chebyshev1 --fc 2200 --fs 16000 --ripple 1.2 --lang rust

# Analyze a 16-bit PCM WAV file
node dist-cli/cli/index.js analyze sample.wav

# Run synthetic multi-tone filtering demo
node dist-cli/cli/index.js demo
```

### Example Terminal Output

```text
Filter:          Butterworth lowpass (order 4)
Sample rate:     48000 Hz
Stable:          YES (max |p| = 0.823881)
Poles / Zeros:   4 poles, 4 zeros
SOS sections:    2

   6 dB │                                                    
  -1 dB │██████████                                          
  -9 dB │··········██                                        
 -16 dB │············███                                     
 -23 dB │···············███                                  
 -31 dB │··················███                               
 -38 dB │·····················███                            
 -45 dB │························████                        
 -53 dB │····························███                     
 -60 dB │·······························█████████████████████
        └────────────────────────────────────────────────────
         0 Hz                                    24000 Hz
```

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — module boundaries and design decisions
- [docs/MATH.md](docs/MATH.md) — bilinear transform, FFT, group delay, and windowed-sinc reference

## Development & Verification

```bash
npm run typecheck    # Strict TypeScript check
npm test             # Run Vitest suite (complex, FFT, filters, signals, WAV, codegen)
npm run build        # Build Vite bundle + compiled Node CLI
node scripts/generate-previews.mjs  # Regenerate README SVG previews
```

GitHub Actions automatically verifies type-checking, unit tests, builds, and the CLI smoke test across Node 20 and Node 22 on every push and pull request.

## License

This project is licensed under the **GNU General Public License v3.0 (GPL-3.0)** — see the [LICENSE](LICENSE) file for the full text.
