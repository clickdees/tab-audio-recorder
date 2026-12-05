# Tab Audio Recorder

Chrome extension that captures audio playing in a tab and converts it to MP3 via a local Node backend.

It records raw PCM to WAV first, then ffmpeg converts WAV to MP3, so there is only one lossy encode.

## Requirements

- Node.js 18+
- ffmpeg installed and in PATH
- Chrome

## Setup

### 1. Backend

```bash
cd backend
npm install
npm run start
