(() => {
  if (window.__teamsCaptionCollectorLoaded) return;
  window.__teamsCaptionCollectorLoaded = true;

  const SELECTORS = {
    wrapper: '[data-tid="closed-caption-renderer-wrapper"]',
    item: '.fui-ChatMessageCompact__body',
    author: '[data-tid="author"]',
    text: '[data-tid="closed-caption-text"]'
  };

  const DEBOUNCE_MS = 300;
  const CONFIRM_STREAMING_MS = 3000;

  let running = false;
  let wrapper = null;
  let wrapperObserver = null;
  let rootObserver = null;
  let debounceTimer = null;
  let streamingTimer = null;
  let prev = [];
  let lastStreamingText = '';

  function getItems(w) {
    return Array.from(w.querySelectorAll(SELECTORS.item))
      .map((el) => ({
        a: el.querySelector(SELECTORS.author)?.textContent?.trim() || '',
        t: el.querySelector(SELECTORS.text)?.textContent?.trim() || ''
      }))
      .filter((x) => x.a && x.t);
  }

  function pushEntry(author, text) {
    const entry = {
      time: new Date().toISOString(),
      author,
      text
    };
    try {
      chrome.runtime.sendMessage({ type: 'CAPTION_ADDED', entry });
    } catch (_) {
      // background worker may be asleep; ignore — it wakes on next message
    }
    console.log(`[TeamsCaptionCollector] ${author}: ${text}`);
  }

  function scan() {
    if (!running || !wrapper || !wrapper.isConnected) return;
    const items = getItems(wrapper);
    if (items.length === 0) return;

    const confirmed = items.length > 1 ? items.slice(0, -1) : [];
    const streaming = items[items.length - 1];

    if (confirmed.length > 0) {
      if (prev.length === 0) {
        confirmed.forEach((c) => pushEntry(c.a, c.t));
      } else {
        const last = prev[prev.length - 1];
        let mi = -1;
        for (let i = confirmed.length - 1; i >= 0; i--) {
          if (confirmed[i].a === last.a && confirmed[i].t === last.t) {
            mi = i;
            break;
          }
        }
        for (let i = mi + 1; i < confirmed.length; i++) {
          pushEntry(confirmed[i].a, confirmed[i].t);
        }
      }
      prev = confirmed.map((c) => ({ a: c.a, t: c.t }));
    }

    if (streaming && streaming.t !== lastStreamingText) {
      lastStreamingText = streaming.t;
      clearTimeout(streamingTimer);
      streamingTimer = setTimeout(() => {
        if (!running || !wrapper || !wrapper.isConnected) return;
        const cur = getItems(wrapper);
        if (!cur.length) return;
        const l = cur[cur.length - 1];
        if (l && l.t === lastStreamingText) {
          const lp = prev[prev.length - 1];
          if (!lp || lp.t !== l.t || lp.a !== l.a) {
            pushEntry(l.a, l.t);
            prev.push({ a: l.a, t: l.t });
          }
        }
      }, CONFIRM_STREAMING_MS);
    }
  }

  function attachWrapperObserver() {
    if (wrapperObserver) wrapperObserver.disconnect();
    wrapperObserver = new MutationObserver(() => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(scan, DEBOUNCE_MS);
    });
    wrapperObserver.observe(wrapper, {
      childList: true,
      subtree: true,
      characterData: true
    });
  }

  function detachWrapperObserver() {
    if (wrapperObserver) {
      wrapperObserver.disconnect();
      wrapperObserver = null;
    }
    clearTimeout(debounceTimer);
    clearTimeout(streamingTimer);
  }

  function tryBindWrapper() {
    const found = document.querySelector(SELECTORS.wrapper);
    if (found && found !== wrapper) {
      wrapper = found;
      prev = [];
      lastStreamingText = '';
      attachWrapperObserver();
      scan();
      notifyStatus();
      return true;
    }
    return false;
  }

  function ensureRootObserver() {
    if (rootObserver) return;
    rootObserver = new MutationObserver(() => {
      if (!running) return;
      if (!wrapper || !wrapper.isConnected) {
        tryBindWrapper();
      }
    });
    rootObserver.observe(document.body, { childList: true, subtree: true });
  }

  function start() {
    if (running) return { ok: true, alreadyRunning: true };
    running = true;
    ensureRootObserver();
    tryBindWrapper();
    notifyStatus();
    return { ok: true };
  }

  function stop() {
    running = false;
    detachWrapperObserver();
    if (rootObserver) {
      rootObserver.disconnect();
      rootObserver = null;
    }
    wrapper = null;
    prev = [];
    lastStreamingText = '';
    notifyStatus();
    return { ok: true };
  }

  function status() {
    return {
      running,
      wrapperFound: !!(wrapper && wrapper.isConnected),
      url: location.href
    };
  }

  function notifyStatus() {
    try {
      chrome.runtime.sendMessage({ type: 'STATUS_UPDATE', status: status() });
    } catch (_) {
      // ignore
    }
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || typeof msg.type !== 'string') return;
    if (msg.type === 'START') {
      sendResponse(start());
    } else if (msg.type === 'STOP') {
      sendResponse(stop());
    } else if (msg.type === 'GET_STATUS') {
      sendResponse(status());
    }
  });

  chrome.storage.local.get({ captureEnabled: false }, (cfg) => {
    if (cfg.captureEnabled) start();
    else notifyStatus();
  });
})();
