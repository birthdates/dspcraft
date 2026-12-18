# Mathematical Reference

## Bilinear Transform (IIR Prototype Mapping)

Analog Butterworth and Chebyshev Type I poles are pre-warped to match the digital cutoff frequency $\omega_c = 2\pi f_c / f_s$:

$$\Omega_a = \tan\left(\frac{\pi f_c}{f_s}\right)$$

Each $s$-plane pole is mapped into the $z$-plane using:

$$s = \frac{1 - z^{-1}}{1 + z^{-1}}$$

A filter is **BIBO stable** if and only if every pole satisfies $|p_k| < 1$.

## Radix-2 Cooley-Tukey FFT

`fftInPlace` computes the discrete Fourier transform in $\mathcal{O}(N \log N)$ time using iterative bit-reversal permutation and butterfly twiddle factors $W_N^k = e^{-j 2\pi k / N}$.

## Group Delay

Group delay is evaluated numerically from the unwrapped phase response $\phi(\omega)$:

$$\tau_g(\omega) = -\frac{d\phi(\omega)}{d\omega}$$

## Windowed-Sinc FIR Design

Linear-phase Type I odd-length FIR filters are constructed from the ideal sinc impulse response multiplied by a tapered window (Hann, Hamming, Blackman, or 4-term Blackman-Harris) and normalized to unity gain at DC, Nyquist, or passband center.
