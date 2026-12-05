document.addEventListener('DOMContentLoaded', async () => {
  const startBtn = document.getElementById('startBtn');
  const stopBtn = document.getElementById('stopBtn');
  const statusEl = document.getElementById('status');
  const timerEl = document.getElementById('timer');

  let timerInterval = null;
  let startedAt = 0;

  function formatTime(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const mins = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
    const secs = String(totalSeconds % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  }

  function startTimer(from) {
    startedAt = from;
    clearInterval(timerInterval);
    timerEl.textContent = formatTime(Date.now() - startedAt);
    timerInterval = setInterval(() => {
      timerEl.textContent = formatTime(Date.now() - startedAt);
    }, 500);
  }

  function stopTimer() {
    clearInterval(timerInterval);
    timerInterval = null;
  }

  function setRecordingUI() {
    statusEl.textContent = 'Recording...';
    startBtn.disabled = true;
    stopBtn.disabled = false;
  }

  function setReadyUI() {
    statusEl.textContent = 'Ready';
    timerEl.textContent = '00:00';
    startBtn.disabled = false;
    stopBtn.disabled = true;
  }

  // Restore state if the popup was closed while capture continued.
  const saved = await chrome.storage.local.get(['isRecording', 'recordingStartedAt']);
  if (saved.isRecording && saved.recordingStartedAt) {
    setRecordingUI();
    startTimer(saved.recordingStartedAt);
  }

  startBtn.addEventListener('click', async () => {
    startBtn.disabled = true;
    statusEl.textContent = 'Starting recording...';
    try {
      const result = await chrome.runtime.sendMessage({ type: 'start' });
      if (!result?.ok) throw new Error(result?.error || 'The recorder did not respond.');
      const now = Date.now();
      await chrome.storage.local.set({ isRecording: true, recordingStartedAt: now });
      setRecordingUI();
      startTimer(now);
    } catch (err) {
      setReadyUI();
      statusEl.textContent = `Failed to start: ${err.message || err}`;
    }
  });

  stopBtn.addEventListener('click', async () => {
    try {
      statusEl.textContent = 'Stopping and converting...';
      stopBtn.disabled = true;
      const result = await chrome.runtime.sendMessage({ type: 'stop' });
      if (!result || result.recordingStopped !== true) {
        throw new Error(result?.error || 'The recorder did not respond.');
      }
      await chrome.storage.local.set({ isRecording: false, recordingStartedAt: 0 });
      stopTimer();
      setReadyUI();
      statusEl.textContent = result.ok
        ? 'Recording saved as tab-audio.mp3'
        : `Recording stopped, but conversion failed: ${result.error}`;
    } catch (err) {
      statusEl.textContent = `Failed to stop: ${err.message || err}`;
      stopBtn.disabled = false;
    }
  });
});
