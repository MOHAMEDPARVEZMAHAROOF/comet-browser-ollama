// Comet Browser - Ollama Edition - Frontend JavaScript
const $ = id => document.getElementById(id);
const $$ = sel => document.querySelectorAll(sel);

let currentChat = [];
let chatHistory = [];
let currentModel = 'llama3.2';
let systemPrompt = '';

// DOM Elements
const messageInput = $('messageInput');
const sendBtn = $('sendBtn');
const messages = $('messages');
const welcomeScreen = $('welcomeScreen');
const modelSelect = $('modelSelect');
const settingsModal = $('settingsModal');

// Event Listeners
messageInput.addEventListener('input', () => {
  sendBtn.disabled = !messageInput.value.trim();
  messageInput.style.height = 'auto';
  messageInput.style.height = messageInput.scrollHeight + 'px';
});

messageInput.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

sendBtn.addEventListener('click', sendMessage);
$('newChatBtn').addEventListener('click', newChat);
$('settingsBtn').addEventListener('click', () => settingsModal.classList.add('active'));
$('closeSettings').addEventListener('click', () => settingsModal.classList.remove('active'));
$('themeBtn').addEventListener('click', toggleTheme);
$('sidebarToggle').addEventListener('click', toggleSidebar);
$('mobileSidebarToggle').addEventListener('click', toggleSidebar);

modelSelect.addEventListener('change', e => currentModel = e.target.value);

// Send Message
async function sendMessage() {
  const text = messageInput.value.trim();
  if (!text) return;

  if (welcomeScreen.style.display !== 'none') {
    welcomeScreen.style.display = 'none';
  }

  currentChat.push({ role: 'user', content: text });
  addMessage('user', text);
  messageInput.value = '';
  sendBtn.disabled = true;
  messageInput.style.height = 'auto';

  const assistantMsg = addMessage('assistant', '');
  await streamResponse(currentChat, assistantMsg);
}

// Stream Response from Ollama
async function streamResponse(messages, msgElement) {
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: currentModel, messages, system: systemPrompt || undefined }),
    });

    if (!response.ok) {
      msgElement.innerHTML = '<p style="color: #ef4444;">Error: Unable to connect to Ollama. Is it running?</p>';
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullResponse = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split('\n').filter(l => l.trim().startsWith('data:'));

      for (const line of lines) {
        try {
          const json = JSON.parse(line.slice(5));
          if (json.message?.content) {
            fullResponse += json.message.content;
            msgElement.innerHTML = formatMessage(fullResponse);
            messages.parentElement.scrollTop = messages.parentElement.scrollHeight;
          }
          if (json.done) {
            currentChat.push({ role: 'assistant', content: fullResponse });
            saveChatHistory();
          }
        } catch (e) {}
      }
    }
  } catch (err) {
    msgElement.innerHTML = '<p style="color: #ef4444;">Network error: ' + err.message + '</p>';
  }
}

// Add Message to UI
function addMessage(role, content) {
  const msgDiv = document.createElement('div');
  msgDiv.className = 'message ' + role;
  msgDiv.innerHTML = `
    <div class="message-avatar">${role === 'user' ? 'U' : 'C'}</div>
    <div class="message-content">${formatMessage(content)}</div>
  `;
  messages.appendChild(msgDiv);
  messages.parentElement.scrollTop = messages.parentElement.scrollHeight;
  return msgDiv.querySelector('.message-content');
}

// Format Message (basic markdown-like formatting)
function formatMessage(text) {
  if (!text) return '<span style="opacity:0.5">...</span>';
  
  // Code blocks
  text = text.replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>');
  // Inline code
  text = text.replace(/`([^`]+)`/g, '<code>$1</code>');
  // Bold
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  // Links
  text = text.replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" target="_blank">$1</a>');
  // Line breaks
  text = text.replace(/\n/g, '<br>');
  
  return text;
}

// New Chat
function newChat() {
  currentChat = [];
  messages.innerHTML = '';
  welcomeScreen.style.display = 'flex';
  $('topbarTitle').textContent = 'New Chat';
}

// Suggestion Click
function useSuggestion(text) {
  messageInput.value = text;
  sendBtn.disabled = false;
  sendMessage();
}
window.useSuggestion = useSuggestion;

// Save Chat History
function saveChatHistory() {
  if (currentChat.length > 0) {
    const title = currentChat[0]?.content?.slice(0, 40) || 'Untitled';
    chatHistory.unshift({ title, messages: [...currentChat], timestamp: Date.now() });
    chatHistory = chatHistory.slice(0, 20);
    localStorage.setItem('chatHistory', JSON.stringify(chatHistory));
    renderChatHistory();
  }
}

// Load Chat History
function loadChatHistory() {
  const stored = localStorage.getItem('chatHistory');
  if (stored) {
    chatHistory = JSON.parse(stored);
    renderChatHistory();
  }
}

// Render Chat History
function renderChatHistory() {
  const container = $('chatHistory');
  container.innerHTML = chatHistory.map((chat, i) => 
    `<button class="chat-item" onclick="loadChat(${i})">${chat.title}</button>`
  ).join('');
}
window.loadChat = i => {
  currentChat = [...chatHistory[i].messages];
  messages.innerHTML = '';
  welcomeScreen.style.display = 'none';
  currentChat.forEach(msg => addMessage(msg.role, msg.content));
  $('topbarTitle').textContent = chatHistory[i].title;
};

// Theme Toggle
function toggleTheme() {
  document.body.classList.toggle('light');
  localStorage.setItem('theme', document.body.classList.contains('light') ? 'light' : 'dark');
}

// Sidebar Toggle
function toggleSidebar() {
  $('sidebar').classList.toggle('open');
}

// Load Models
async function loadModels() {
  try {
    const res = await fetch('/api/models');
    const data = await res.json();
    if (data.models && data.models.length > 0) {
      modelSelect.innerHTML = data.models.map(m => 
        `<option value="${m.name}">${m.name}</option>`
      ).join('');
      currentModel = data.models[0].name;
    }
  } catch(e) {
    console.log('Could not load models:', e);
  }
}

// Settings
$('saveSettings').addEventListener('click', () => {
  systemPrompt = $('systemPromptInput').value;
  localStorage.setItem('systemPrompt', systemPrompt);
  settingsModal.classList.remove('active');
});

$('testOllamaBtn').addEventListener('click', async () => {
  const status = $('connectionStatus');
  status.textContent = 'Testing...';
  try {
    const res = await fetch('/api/models');
    if (res.ok) {
      status.textContent = '✓ Connected';
      status.style.color = '#10b981';
    } else {
      status.textContent = '✗ Failed';
      status.style.color = '#ef4444';
    }
  } catch(e) {
    status.textContent = '✗ Error';
    status.style.color = '#ef4444';
  }
});

$('tempSlider').addEventListener('input', e => {
  $('tempValue').textContent = e.target.value;
});

$$('.theme-opt').forEach(btn => {
  btn.addEventListener('click', () => {
    $$('.theme-opt').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const theme = btn.dataset.theme;
    if (theme === 'light') document.body.classList.add('light');
    else if (theme === 'dark') document.body.classList.remove('light');
    localStorage.setItem('theme', theme);
  });
});

// Init
function init() {
  const theme = localStorage.getItem('theme');
  if (theme === 'light') document.body.classList.add('light');
  
  systemPrompt = localStorage.getItem('systemPrompt') || '';
  $('systemPromptInput').value = systemPrompt;
  
  loadChatHistory();
  loadModels();
  messageInput.focus();
}

init();