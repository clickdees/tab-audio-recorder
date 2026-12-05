const express = require('express');
const multer = require('multer');
const cors = require('cors');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(cors());
const upload = multer({ dest: 'uploads/' });

app.post('/convert', upload.single('audio'), (req, res) => {
  const input = req.file.path;
  const output = path.join('uploads', `${Date.now()}.mp3`);

  const ff = spawn('ffmpeg', [
    '-y',
    '-i', input,
    '-vn',
    '-c:a', 'libmp3lame',
    '-q:a', '2', // VBR, ~190kbps, good quality / size tradeoff
    output
  ]);

  ff.on('close', (code) => {
    if (code !== 0) {
      fs.unlinkSync(input);
      return res.status(500).send('ffmpeg failed');
    }
    res.download(output, 'audio.mp3', () => {
      fs.unlinkSync(input);
      fs.unlinkSync(output);
    });
  });
});

app.listen(3000, () => console.log('on 3000'));