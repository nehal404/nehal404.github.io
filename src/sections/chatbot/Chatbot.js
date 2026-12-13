import './chatbot.css';
import { CHATBOT } from '../../data/site.js';

const BACKEND_URL = CHATBOT.backendUrl;
const SAMPLE_QUESTIONS = CHATBOT.sampleQuestions;

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function inline(text) {
  return escapeHtml(text)
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

// Small markdown-ish renderer: real <ul><li> for "- "/"* " list lines instead of the
// old regex-only formatter, which left bullet markers as literal asterisks because it
// only handled **bold**/*italic* pairs, not list syntax.
function formatMessage(content) {
  const codeBlocks = [];
  const withoutCodeBlocks = content.replace(/```([\s\S]*?)```/g, (_, code) => {
    codeBlocks.push(code);
    return `\u0000CODEBLOCK${codeBlocks.length - 1}\u0000`;
  });

  const lines = withoutCodeBlocks.split('\n');
  const html = [];
  let listBuffer = [];

  const flushList = () => {
    if (listBuffer.length) {
      html.push(`<ul>${listBuffer.map((item) => `<li>${inline(item)}</li>`).join('')}</ul>`);
      listBuffer = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const listMatch = /^[-*]\s+(.*)$/.exec(line);
    if (listMatch) {
      listBuffer.push(listMatch[1]);
      continue;
    }
    flushList();
    if (line === '') continue;
    html.push(`<p>${inline(line)}</p>`);
  }
  flushList();

  let result = html.join('');
  codeBlocks.forEach((code, i) => {
    result = result.replace(`\u0000CODEBLOCK${i}\u0000`, `<code>${escapeHtml(code)}</code>`);
  });
  return result || inline(content);
}

export function mount(container) {
  container.innerHTML = `
    <div class="chat-container">
      <div class="chat-header"><h1>My AI Assistant</h1></div>
      <div class="chat-window">
        <div class="messages-container" data-lenis-prevent>
          <div class="welcome-message">
            <p>Hi! I'm Nehal's AI assistant. I can answer questions about her experience, projects, and skills.</p>
            <p>Try asking about her work on RoboDoc, AI projects, or anything on your mind!</p>
          </div>
          <div class="sample-questions">
            ${SAMPLE_QUESTIONS.map((q) => `<div class="sample-question">${q}</div>`).join('')}
          </div>
        </div>
        <div class="typing-indicator">
          <div class="message-avatar" style="background: linear-gradient(135deg, #059669, #0d9488);">NA</div>
          <div class="typing-dots"><div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div></div>
        </div>
        <div class="input-section">
          <div class="input-container">
            <div class="input-wrapper">
              <textarea id="messageInput" placeholder="Ask me about Nehal..." rows="1"></textarea>
            </div>
            <button class="send-button" id="sendButton" aria-label="Send message">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="send-icon">
                <path d="M2 21l21-9L2 3v7l15 2-15 2v7z"/>
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  `;

  const messagesContainer = container.querySelector('.messages-container');
  const messageInput = container.querySelector('#messageInput');
  const sendButton = container.querySelector('#sendButton');
  const typingIndicator = container.querySelector('.typing-indicator');

  let conversationHistory = [];

  function scrollToBottom() {
    setTimeout(() => { messagesContainer.scrollTop = messagesContainer.scrollHeight; }, 100);
  }

  function addMessage(content, type) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${type}`;

    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    avatar.textContent = type === 'user' ? 'YOU' : 'NA';

    const messageContent = document.createElement('div');
    messageContent.className = 'message-content';
    messageContent.innerHTML = formatMessage(content);

    messageDiv.appendChild(avatar);
    messageDiv.appendChild(messageContent);

    if (type === 'user') {
      container.querySelector('.welcome-message')?.remove();
      container.querySelector('.sample-questions')?.remove();
    }

    messagesContainer.appendChild(messageDiv);
    scrollToBottom();
    return messageDiv;
  }

  function showError(message) {
    const errorDiv = document.createElement('div');
    errorDiv.className = 'error-message';
    errorDiv.textContent = `Warning: ${message}`;
    messagesContainer.appendChild(errorDiv);
    scrollToBottom();
    setTimeout(() => errorDiv.remove(), 5000);
  }

  async function sendMessage(text) {
    const message = (text ?? messageInput.value).trim();
    if (!message) return;

    messageInput.disabled = true;
    sendButton.disabled = true;

    conversationHistory.push({ role: 'user', content: message });
    addMessage(message, 'user');
    messageInput.value = '';
    messageInput.style.height = 'auto';

    typingIndicator.classList.add('show');
    scrollToBottom();

    try {
      const response = await fetch(BACKEND_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [...conversationHistory] }),
      });

      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let aiResponse = '';
      let streamError = '';
      let buffer = '';

      typingIndicator.classList.remove('show');
      const aiMessageDiv = addMessage('', 'ai');
      const aiMessageContent = aiMessageDiv.querySelector('.message-content');

      // AI SDK data stream: one `<type>:<json>` part per line. Network chunks don't
      // respect line boundaries, so keep the unfinished tail in `buffer` (the old code
      // split each chunk on its own and silently dropped text cut across chunks).
      const handleLine = (line) => {
        const sep = line.indexOf(':');
        if (sep < 1) return;
        const type = line.slice(0, sep);
        let payload;
        try {
          payload = JSON.parse(line.slice(sep + 1));
        } catch {
          return;
        }
        if (type === '0' && typeof payload === 'string') {
          aiResponse += payload;
          aiMessageContent.innerHTML = formatMessage(aiResponse);
          scrollToBottom();
        } else if (type === '3') {
          streamError = typeof payload === 'string' ? payload : 'Something went wrong.';
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop();
        lines.forEach(handleLine);
      }
      buffer += decoder.decode();
      if (buffer) handleLine(buffer);

      if (aiResponse.trim()) {
        conversationHistory.push({ role: 'assistant', content: aiResponse });
      } else {
        // Don't keep a failed turn in the history that gets sent with the next question.
        aiMessageDiv.remove();
        conversationHistory.pop();
        showError(streamError || 'Sorry, I could not generate a response. Please try again.');
      }
    } catch (error) {
      console.error('Chatbot error:', error);
      typingIndicator.classList.remove('show');
      conversationHistory.pop();

      if (error.message.includes('Failed to fetch')) {
        showError('Unable to connect to the AI service. Please check your internet connection and try again.');
      } else if (error.message.includes('400')) {
        showError('Invalid request format. Please try again.');
      } else {
        showError('Something went wrong. Please try again later.');
      }
    } finally {
      messageInput.disabled = false;
      sendButton.disabled = false;
      messageInput.focus();
    }
  }

  const onInput = () => {
    messageInput.style.height = 'auto';
    messageInput.style.height = `${Math.min(messageInput.scrollHeight, 120)}px`;
  };
  const onKeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };
  const onSendClick = () => sendMessage();
  const onSampleClick = (e) => {
    const el = e.target.closest('.sample-question');
    if (el) sendMessage(el.textContent.trim());
  };

  messageInput.addEventListener('input', onInput);
  messageInput.addEventListener('keydown', onKeydown);
  sendButton.addEventListener('click', onSendClick);
  container.querySelector('.sample-questions').addEventListener('click', onSampleClick);

  return {
    destroy: () => {
      messageInput.removeEventListener('input', onInput);
      messageInput.removeEventListener('keydown', onKeydown);
      sendButton.removeEventListener('click', onSendClick);
    },
  };
}
