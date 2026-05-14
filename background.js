const STORAGE_KEY = 'captions';
const CONFIG_KEY = 'captureEnabled';
const LATEST_KEY = 'latestEntry';
const STATUS_KEY = 'latestStatus';

async function getCaptions() {
  const { [STORAGE_KEY]: arr = [] } = await chrome.storage.local.get(STORAGE_KEY);
  return Array.isArray(arr) ? arr : [];
}

async function appendCaption(entry) {
  const arr = await getCaptions();
  arr.push(entry);
  await chrome.storage.local.set({
    [STORAGE_KEY]: arr,
    [LATEST_KEY]: entry
  });
  broadcastToPopup({ type: 'LOG_CHANGED', count: arr.length, latest: entry });
}

async function clearCaptions() {
  await chrome.storage.local.set({ [STORAGE_KEY]: [], [LATEST_KEY]: null });
  broadcastToPopup({ type: 'LOG_CHANGED', count: 0, latest: null });
}

function broadcastToPopup(msg) {
  chrome.runtime.sendMessage(msg).catch(() => {
    // no popup open; fine
  });
}

async function broadcastToActiveTeamsTabs(msg) {
  const tabs = await chrome.tabs.query({
    url: [
      'https://teams.microsoft.com/*',
      'https://teams.live.com/*',
      'https://teams.cloud.microsoft/*',
      'https://*.cloud.microsoft/*'
    ]
  });
  const results = [];
  for (const tab of tabs) {
    try {
      const r = await chrome.tabs.sendMessage(tab.id, msg);
      results.push({ tabId: tab.id, response: r });
    } catch (_) {
      // content script might not be ready in this tab
    }
  }
  return results;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg.type !== 'string') return;

  switch (msg.type) {
    case 'CAPTION_ADDED': {
      if (msg.entry && msg.entry.author && msg.entry.text) {
        appendCaption(msg.entry);
      }
      break;
    }
    case 'STATUS_UPDATE': {
      chrome.storage.local.set({ [STATUS_KEY]: msg.status || null });
      broadcastToPopup({ type: 'STATUS_UPDATE', status: msg.status });
      break;
    }
    case 'POPUP_START': {
      chrome.storage.local.set({ [CONFIG_KEY]: true });
      broadcastToActiveTeamsTabs({ type: 'START' }).then((r) => sendResponse({ ok: true, tabs: r.length }));
      return true;
    }
    case 'POPUP_STOP': {
      chrome.storage.local.set({ [CONFIG_KEY]: false });
      broadcastToActiveTeamsTabs({ type: 'STOP' }).then((r) => sendResponse({ ok: true, tabs: r.length }));
      return true;
    }
    case 'POPUP_GET_STATE': {
      (async () => {
        const {
          [STORAGE_KEY]: arr = [],
          [CONFIG_KEY]: enabled = false,
          [LATEST_KEY]: latest = null,
          [STATUS_KEY]: status = null
        } = await chrome.storage.local.get([STORAGE_KEY, CONFIG_KEY, LATEST_KEY, STATUS_KEY]);
        const tabStatuses = await broadcastToActiveTeamsTabs({ type: 'GET_STATUS' });
        sendResponse({
          count: Array.isArray(arr) ? arr.length : 0,
          enabled,
          latest,
          status,
          tabStatuses: tabStatuses.map((t) => t.response).filter(Boolean)
        });
      })();
      return true;
    }
    case 'POPUP_EXPORT': {
      (async () => {
        const arr = await getCaptions();
        sendResponse({ captions: arr });
      })();
      return true;
    }
    case 'POPUP_CLEAR': {
      clearCaptions().then(() => sendResponse({ ok: true }));
      return true;
    }
  }
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get([STORAGE_KEY, CONFIG_KEY], (cfg) => {
    const updates = {};
    if (!Array.isArray(cfg[STORAGE_KEY])) updates[STORAGE_KEY] = [];
    if (typeof cfg[CONFIG_KEY] !== 'boolean') updates[CONFIG_KEY] = false;
    if (Object.keys(updates).length) chrome.storage.local.set(updates);
  });
});
