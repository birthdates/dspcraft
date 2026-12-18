/**
 * Minimal, dependency-free 16-bit PCM mono WAV encoder and decoder.
 */

export interface WavData {
  readonly sampleRate: number;
  readonly channels: number;
  readonly samples: Float64Array;
}

export function encodeWav(samples: ArrayLike<number>, sampleRate: number): Uint8Array {
  const numSamples = samples.length;
  const dataBytes = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, Math.round(sampleRate), true);
  view.setUint32(28, Math.round(sampleRate) * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const pcm = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(44 + i * 2, pcm, true);
  }

  return new Uint8Array(buffer);
}

export function decodeWav(bytes: Uint8Array): WavData {
  if (bytes.byteLength < 44) {
    throw new Error('Invalid WAV file: header too short');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (offset: number) =>
    String.fromCharCode(
      view.getUint8(offset),
      view.getUint8(offset + 1),
      view.getUint8(offset + 2),
      view.getUint8(offset + 3),
    );

  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') {
    throw new Error('Invalid WAV file: missing RIFF/WAVE header');
  }

  let offset = 12;
  let sampleRate = 44100;
  let channels = 1;
  let bitsPerSample = 16;
  let dataOffset = -1;
  let dataLength = 0;

  while (offset + 8 <= bytes.byteLength) {
    const chunkId = tag(offset);
    const chunkSize = view.getUint32(offset + 4, true);
    if (chunkId === 'fmt ') {
      const audioFormat = view.getUint16(offset + 8, true);
      if (audioFormat !== 1) {
        throw new Error(`Unsupported WAV format code ${audioFormat}; expected PCM (1)`);
      }
      channels = view.getUint16(offset + 10, true);
      sampleRate = view.getUint32(offset + 12, true);
      bitsPerSample = view.getUint16(offset + 22, true);
    } else if (chunkId === 'data') {
      dataOffset = offset + 8;
      dataLength = Math.min(chunkSize, bytes.byteLength - dataOffset);
      break;
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }

  if (dataOffset < 0) {
    throw new Error('Invalid WAV file: missing data chunk');
  }
  if (bitsPerSample !== 16) {
    throw new Error(`Unsupported bit depth ${bitsPerSample}; expected 16-bit PCM`);
  }

  const bytesPerFrame = channels * 2;
  const numFrames = Math.floor(dataLength / bytesPerFrame);
  const samples = new Float64Array(numFrames);

  for (let i = 0; i < numFrames; i++) {
    let mix = 0;
    for (let ch = 0; ch < channels; ch++) {
      mix += view.getInt16(dataOffset + i * bytesPerFrame + ch * 2, true) / 32768;
    }
    samples[i] = mix / channels;
  }

  return { sampleRate, channels, samples };
}
