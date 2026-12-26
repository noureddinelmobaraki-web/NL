/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Same-origin AudioWorkletProcessor for off-main-thread mono PCM capture.
 * Loaded from /pcm-capture-worklet.js (CSP 'self' compliant, no blob: URL).
 */

class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._bufferSize = 2048;
    this._buffer = new Float32Array(this._bufferSize);
    this._writeIndex = 0;
  }

  process(inputs) {
    const input = inputs && inputs[0];
    if (!input || input.length === 0) {
      return true;
    }
    const channelData = input[0];
    if (!channelData || channelData.length === 0) {
      return true;
    }

    let offset = 0;
    while (offset < channelData.length) {
      const remaining = this._bufferSize - this._writeIndex;
      const toCopy = Math.min(remaining, channelData.length - offset);
      this._buffer.set(channelData.subarray(offset, offset + toCopy), this._writeIndex);
      this._writeIndex += toCopy;
      offset += toCopy;

      if (this._writeIndex >= this._bufferSize) {
        const chunk = this._buffer;
        this.port.postMessage(chunk, [chunk.buffer]);
        this._buffer = new Float32Array(this._bufferSize);
        this._writeIndex = 0;
      }
    }

    return true;
  }
}

registerProcessor('nl-pcm-capture-processor', PcmCaptureProcessor);
