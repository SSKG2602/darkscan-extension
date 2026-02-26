// content.js - runs on every page, listens for messages from popup

// Extract visible text from the page (smart extraction)
function getPageText() {
  // Remove script and style tags
  const clone = document.body.cloneNode(true);
  const scripts = clone.querySelectorAll('script, style, noscript');
  scripts.forEach(el => el.remove());

  // Get text content, limit to 4000 chars to stay within free tier limits
  const text = clone.innerText || clone.textContent;
  return text.replace(/\s+/g, ' ').trim().slice(0, 4000);
}

// Highlight a specific text snippet on the page
function highlightText(snippet, color) {
  if (!snippet || snippet.length < 5) return;

  const walker = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_TEXT,
    null,
    false
  );

  let node;
  while ((node = walker.nextNode())) {
    const index = node.textContent.indexOf(snippet);
    if (index !== -1) {
      try {
        const range = document.createRange();
        range.setStart(node, index);
        range.setEnd(node, index + snippet.length);

        const mark = document.createElement('mark');
        mark.style.cssText = `
          background: ${color} !important;
          color: #000 !important;
          padding: 2px 4px !important;
          border-radius: 3px !important;
          font-weight: bold !important;
          cursor: pointer !important;
          position: relative !important;
        `;
        mark.title = "Dark Pattern Detected!";

        range.surroundContents(mark);
        break; // only highlight first occurrence
      } catch (e) {
        // skip if node splitting fails
      }
    }
  }
}

// Remove all previous highlights
function clearHighlights() {
  const marks = document.querySelectorAll('mark[title="Dark Pattern Detected!"]');
  marks.forEach(mark => {
    const parent = mark.parentNode;
    parent.replaceChild(document.createTextNode(mark.textContent), mark);
    parent.normalize();
  });
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getPageText') {
    sendResponse({ text: getPageText(), url: window.location.href });
  }

  if (request.action === 'highlightPatterns') {
    clearHighlights();
    const colors = ['#FF6B6B', '#FFD93D', '#FF8E53', '#FF6B9D', '#C44DFF'];
    request.snippets.forEach((snippet, i) => {
      highlightText(snippet, colors[i % colors.length]);
    });
    sendResponse({ done: true });
  }

  if (request.action === 'clearHighlights') {
    clearHighlights();
    sendResponse({ done: true });
  }

  return true;
});
