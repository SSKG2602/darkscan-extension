// popup.js

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";

// Save API key to chrome storage
async function saveApiKey(key) {
  return new Promise(resolve => chrome.storage.local.set({ groqKey: key }, resolve));
}

// Get API key from chrome storage
async function getApiKey() {
  return new Promise(resolve => {
    chrome.storage.local.get(['groqKey'], result => resolve(result.groqKey));
  });
}

// Call Groq API (Llama 3.3 70B - completely free)
async function analyzeWithAI(pageText, apiKey, pageUrl) {
  const prompt = `You are a dark pattern expert and consumer protection analyst. Analyze this webpage content and identify ALL psychological manipulation and deceptive design techniques being used.

Website: ${pageUrl}
Page Content: ${pageText}

Identify dark patterns from these categories:
- FALSE URGENCY: Fake countdown timers, "only X left", "offer expires soon" when it doesn't
- HIDDEN COSTS: Charges added at checkout that weren't shown upfront
- TRICK QUESTIONS: Confusing opt-in/opt-out language, double negatives
- DISGUISED ADS: Ads that look like content or search results
- FORCED CONTINUITY: Free trials that auto-convert to paid without clear warning
- CONFIRM SHAMING: Guilt-tripping language to decline options
- MISDIRECTION: Highlighting one option to distract from better alternatives
- SOCIAL PROOF MANIPULATION: Fake reviews, inflated ratings, fake user counts
- ROACH MOTEL: Easy to get in, hard to get out
- PRICE ANCHORING: Fake "original prices" to make current price seem like a deal

Respond ONLY in this exact JSON format, nothing else, no markdown:
{
  "manipulation_score": <number 0-100>,
  "verdict": "<one brutal sentence about this website>",
  "patterns": [
    {
      "type": "<pattern name>",
      "severity": "<HIGH/MEDIUM/LOW>",
      "explanation": "<exactly how they are manipulating you>",
      "snippet": "<exact short text from the page that is the dark pattern, max 60 chars>"
    }
  ],
  "safe_to_use": <true/false>,
  "biggest_red_flag": "<the single worst manipulation on this page>"
}`;

  const response = await fetch(GROQ_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: "llama-3.3-70b-versatile",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.3,
      max_tokens: 1500
    })
  });

  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.error?.message || 'API call failed');
  }

  const data = await response.json();
  const text = data.choices[0].message.content;
  const clean = text.replace(/```json\n?|\n?```/g, '').trim();
  return JSON.parse(clean);
}

// Render results in popup
function renderResults(result) {
  const app = document.getElementById('app');

  const scoreColor = result.manipulation_score >= 70 ? '#FF4444' :
    result.manipulation_score >= 40 ? '#FF8C00' : '#00C851';

  const severityColor = (s) => s === 'HIGH' ? '#FF4444' : s === 'MEDIUM' ? '#FF8C00' : '#FFD700';

  const patternsHTML = result.patterns.length === 0
    ? `<div class="clean-bill">✅ No major dark patterns detected. This site seems relatively honest.</div>`
    : result.patterns.map(p => `
        <div class="pattern-card severity-${p.severity.toLowerCase()}">
          <div class="pattern-header">
            <span class="pattern-type">${p.type}</span>
            <span class="severity-badge" style="background:${severityColor(p.severity)}">${p.severity}</span>
          </div>
          <div class="pattern-explanation">${p.explanation}</div>
          ${p.snippet ? `<div class="pattern-snippet">"${p.snippet}"</div>` : ''}
        </div>
      `).join('');

  app.innerHTML = `
    <div class="results">
      <div class="score-ring">
        <div class="score-number" style="color:${scoreColor}">${result.manipulation_score}</div>
        <div class="score-label">Manipulation<br>Score</div>
      </div>

      <div class="verdict ${result.safe_to_use ? 'safe' : 'danger'}">
        ${result.safe_to_use ? '🟢' : '🔴'} ${result.verdict}
      </div>

      ${result.biggest_red_flag && result.patterns.length > 0 ? `
        <div class="red-flag">
          <span class="red-flag-label">⚠️ BIGGEST RED FLAG</span>
          <span class="red-flag-text">${result.biggest_red_flag}</span>
        </div>
      ` : ''}

      <div class="patterns-section">
        <div class="section-title">${result.patterns.length} Pattern${result.patterns.length !== 1 ? 's' : ''} Found</div>
        ${patternsHTML}
      </div>

      <div class="actions">
        <button id="highlightBtn" class="btn-highlight">🔦 Highlight on Page</button>
        <button id="clearBtn" class="btn-clear">✕ Clear</button>
        <button id="shareBtn" class="btn-share">📤 Share Score</button>
        <button id="backBtn" class="btn-back">← Scan Again</button>
      </div>
    </div>
  `;

  document.getElementById('highlightBtn').addEventListener('click', async () => {
    const snippets = result.patterns.map(p => p.snippet).filter(Boolean);
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    chrome.tabs.sendMessage(tab.id, { action: 'highlightPatterns', snippets });
  });

  document.getElementById('clearBtn').addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    chrome.tabs.sendMessage(tab.id, { action: 'clearHighlights' });
  });

  document.getElementById('shareBtn').addEventListener('click', () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const url = tabs[0].url;
      const domain = new URL(url).hostname;
      const text = `🚨 Dark Pattern Alert!\n\n${domain} scored ${result.manipulation_score}/100 on the manipulation scale.\n\n"${result.verdict}"\n\nDetected with DarkScan 🕵️\n#DarkPatterns #ConsumerProtection`;
      navigator.clipboard.writeText(text).then(() => {
        document.getElementById('shareBtn').textContent = '✅ Copied!';
        setTimeout(() => document.getElementById('shareBtn').textContent = '📤 Share Score', 2000);
      });
    });
  });

  document.getElementById('backBtn').addEventListener('click', () => {
    renderHome();
  });
}

function renderHome() {
  const app = document.getElementById('app');
  app.innerHTML = `
    <div class="home">
      <div class="logo-area">
        <div class="logo">🕵️</div>
        <div class="tagline">Are they manipulating you?</div>
      </div>
      <button id="scanBtn" class="btn-scan">
        <span class="scan-icon">🔍</span>
        Scan This Page
      </button>
      <div class="setup-link" id="setupLink">⚙️ Change API Key</div>
    </div>
  `;

  document.getElementById('scanBtn').addEventListener('click', startScan);
  document.getElementById('setupLink').addEventListener('click', renderSetup);
}

function renderSetup() {
  const app = document.getElementById('app');
  app.innerHTML = `
    <div class="setup">
      <div class="setup-title">🔑 Groq API Key</div>
      <div class="setup-desc">Free from <a href="https://console.groq.com" target="_blank">console.groq.com</a><br>Just email signup. No credit card ever.</div>
      <input type="password" id="apiKeyInput" placeholder="Paste your Groq API key here" />
      <button id="saveKeyBtn" class="btn-scan">Save & Start</button>
    </div>
  `;

  document.getElementById('saveKeyBtn').addEventListener('click', async () => {
    const key = document.getElementById('apiKeyInput').value.trim();
    if (!key) return alert('Please enter your API key');
    await saveApiKey(key);
    renderHome();
  });
}

async function startScan() {
  const app = document.getElementById('app');
  const apiKey = await getApiKey();

  if (!apiKey) {
    renderSetup();
    return;
  }

  app.innerHTML = `
    <div class="loading">
      <div class="spinner"></div>
      <div class="loading-text">Exposing manipulation tactics...</div>
      <div class="loading-sub">Analyzing page content with AI</div>
    </div>
  `;

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const response = await chrome.tabs.sendMessage(tab.id, { action: 'getPageText' });

    if (!response?.text) throw new Error('Could not read page content');

    const result = await analyzeWithAI(response.text, apiKey, response.url);
    renderResults(result);

  } catch (err) {
    app.innerHTML = `
      <div class="error">
        <div class="error-icon">⚠️</div>
        <div class="error-msg">${err.message}</div>
        <button id="retryBtn" class="btn-scan">Try Again</button>
        <button id="keyBtn" class="btn-back">Fix API Key</button>
      </div>
    `;
    document.getElementById('retryBtn').addEventListener('click', renderHome);
    document.getElementById('keyBtn').addEventListener('click', renderSetup);
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  const apiKey = await getApiKey();
  if (!apiKey) {
    renderSetup();
  } else {
    renderHome();
  }
});
