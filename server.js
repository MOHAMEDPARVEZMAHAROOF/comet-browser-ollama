const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Chat endpoint - streams from Ollama
app.post('/api/chat', async (req, res) => {
  const { model = 'llama3.2', messages, system } = req.body;
  try {
    const msgs = system
      ? [{ role: 'system', content: system }, ...messages]
      : messages;

    const response = await fetch(OLLAMA_URL + '/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages: msgs, stream: true }),
    });

    if (!response.ok) {
      return res.status(502).json({ error: 'Ollama unreachable. Is Ollama running?' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split('\n').filter(l => l.trim());
      for (const line of lines) {
        try {
          const data = JSON.parse(line);
          res.write('data: ' + JSON.stringify(data) + '\n\n');
          if (data.done) { res.end(); return; }
        } catch (e) {}
      }
    }
    res.end();
  } catch (err) {
    if (!res.headersSent) res.status(500).json({ error: err.message });
    else res.end();
  }
});

// Get available models
app.get('/api/models', async (req, res) => {
  try {
    const r = await fetch(OLLAMA_URL + '/api/tags');
    const data = await r.json();
    res.json(data);
  } catch (e) {
    res.json({ models: [], error: 'Ollama not running' });
  }
});

// Generate endpoint (for quick completions)
app.post('/api/generate', async (req, res) => {
  try {
    const r = await fetch(OLLAMA_URL + '/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...req.body, stream: false }),
    });
    const data = await r.json();
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log('Comet Browser (Ollama Edition) running at http://localhost:' + PORT);
  console.log('Ollama URL:', OLLAMA_URL);
});