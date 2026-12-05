let stream, audioCtx, source, workletNode, zeroGain, pcmChunks = [], sampleRate = 48000;
let recording = false;

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type !== 'offscreen-start' && msg.type !== 'offscreen-stop') return;

  (async () => {
    if (msg.type === 'offscreen-start') {
      if (recording) return { alreadyRecording: true };
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: msg.streamId } },
        video: false
      });

      try {
        audioCtx = new AudioContext({ sampleRate: 48000 });
        sampleRate = audioCtx.sampleRate;
        source = audioCtx.createMediaStreamSource(stream);
        await audioCtx.audioWorklet.addModule(chrome.runtime.getURL('processor.js'));
        workletNode = new AudioWorkletNode(audioCtx, 'pcm-capture');
        pcmChunks = [];
        workletNode.port.onmessage = (event) => pcmChunks.push(event.data);
        source.connect(workletNode);
        // Tab capture mutes the tab's normal playback unless the stream is routed back.
        source.connect(audioCtx.destination);
        zeroGain = audioCtx.createGain();
        zeroGain.gain.value = 0;
        workletNode.connect(zeroGain);
        zeroGain.connect(audioCtx.destination);
        await audioCtx.resume();
        recording = true;
        return { recording: true };
      } catch (error) {
        await cleanupRecording();
        throw error;
      }
    }

    if (!recording) throw new Error('There is no active recording to stop.');
    recording = false;
    const chunks = pcmChunks;
    const rate = sampleRate;
    await cleanupRecording();
    pcmChunks = [];
    try {
      if (!chunks.length) throw new Error('No audio was captured. Check that the tab is playing audio.');
      const wavBlob = encodeWav(chunks, rate);
      await uploadAndDownload(wavBlob);
      return { recordingStopped: true, downloaded: true };
    } catch (error) {
      return { ok: false, recordingStopped: true, error: error.message || String(error) };
    }
  })().then(
    (result) => sendResponse({ ok: true, ...result }),
    (error) => sendResponse({ ok: false, error: error.message || String(error) })
  );

  return true;
});

async function cleanupRecording() {
  source?.disconnect();
  workletNode?.disconnect();
  zeroGain?.disconnect();
  stream?.getTracks().forEach((track) => track.stop());
  if (audioCtx && audioCtx.state !== 'closed') await audioCtx.close();
  stream = audioCtx = source = workletNode = zeroGain = null;
}

function encodeWav(chunks, sampleRate) {
  let totalSamples = 0;
  chunks.forEach(([left]) => totalSamples += left.length);

  const numChannels = 2;
  const blockAlign = numChannels * 2;
  const buffer = new ArrayBuffer(44 + totalSamples * blockAlign);
  const view = new DataView(buffer);

  const writeString = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + totalSamples * blockAlign, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, totalSamples * blockAlign, true);

  let offset = 44;
  for (const [left, right] of chunks) {
    for (let i = 0; i < left.length; i++) {
      const l = Math.max(-1, Math.min(1, left[i]));
      const r = Math.max(-1, Math.min(1, right[i]));
      view.setInt16(offset, l * 0x7FFF, true); offset += 2;
      view.setInt16(offset, r * 0x7FFF, true); offset += 2;
    }
  }
  return new Blob([view], { type: 'audio/wav' });
}

async function uploadAndDownload(blob) {
  const form = new FormData();
  form.append('audio', blob, 'capture.wav');

  const res = await fetch('http://localhost:3000/convert', {
    method: 'POST',
    body: form
  });
  if (!res.ok) throw new Error(`MP3 conversion failed (${res.status}). Is the backend running?`);

  const mp3Blob = await res.blob();
  if (!mp3Blob.size) throw new Error('The converter returned an empty MP3 file.');
  const url = URL.createObjectURL(mp3Blob);
  const a = document.createElement('a');
  a.href = url;
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  const timestamp = `${pad(now.getDate())}-${pad(now.getMonth() + 1)}-${now.getFullYear()}-${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  a.download = `Edit-this-audio-${timestamp}.mp3`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
