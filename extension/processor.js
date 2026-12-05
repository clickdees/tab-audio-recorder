// Runs on the audio thread, just forwards samples
class PcmCaptureProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (input && input.length > 0) {
      const left = input[0] ? input[0].slice() : new Float32Array(128);
      const right = input[1] ? input[1].slice() : left.slice();
      this.port.postMessage([left, right]);
    }
    return true;
  }
}
registerProcessor('pcm-capture', PcmCaptureProcessor);