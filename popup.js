const el = (id) => document.getElementById(id);
const statusBadge = el('statusBadge');
const countEl = el('count');
const latestEl = el('latest');
const startBtn = el('startBtn');
const stopBtn = el('stopBtn');
const exportJsonBtn = el('exportJsonBtn');
const exportTxtBtn = el('exportTxtBtn');
const clearBtn = el('clearBtn');
const hint = el('hint');

function setBadge(text, cls) {
  statusBadge.textContent = text;
  statusBadge.className = 'badge ' + cls;
}

function renderState(state) {
  if (!state) return;
  countEl.textContent = String(state.count ?? 0);
  if (state.latest) {
    latestEl.textContent = `${state.latest.author}: ${state.latest.text}`;
    latestEl.title = `${state.latest.author}: ${state.latest.text}`;
  } else {
    latestEl.textContent = '—';
    latestEl.title = '';
  }

  const tabStatuses = state.tabStatuses || [];
  const anyWrapper = tabStatuses.some((s) => s && s.wrapperFound);
  const anyRunning = tabStatuses.some((s) => s && s.running);
  const wantRunning = !!state.enabled;

  if (wantRunning && anyRunning && anyWrapper) {
    setBadge('収集中', 'badge-running');
    hint.textContent = 'Teams のキャプションを監視中';
  } else if (wantRunning && anyRunning && !anyWrapper) {
    setBadge('待機中', 'badge-waiting');
    hint.textContent = 'キャプションをONにすると自動で収集を開始';
  } else if (wantRunning && tabStatuses.length === 0) {
    setBadge('Teams なし', 'badge-waiting');
    hint.textContent = 'Teams タブが見つかりません';
  } else {
    setBadge('停止中', 'badge-idle');
    hint.textContent = 'Teams タブを開いて「開始」を押してください';
  }

  startBtn.disabled = wantRunning;
  stopBtn.disabled = !wantRunning;
  exportJsonBtn.disabled = (state.count ?? 0) === 0;
  exportTxtBtn.disabled = (state.count ?? 0) === 0;
  clearBtn.disabled = (state.count ?? 0) === 0;
}

async function refresh() {
  const state = await chrome.runtime.sendMessage({ type: 'POPUP_GET_STATE' });
  renderState(state);
}

function tsName(ext) {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `teams-captions-${d.getFullYear()}${p(d.getMonth() + 1)}${p(
    d.getDate()
  )}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${ext}`;
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  chrome.downloads.download(
    { url, filename, saveAs: true },
    () => {
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }
  );
}

async function exportJson() {
  const { captions } = await chrome.runtime.sendMessage({ type: 'POPUP_EXPORT' });
  const blob = new Blob([JSON.stringify(captions, null, 2)], {
    type: 'application/json'
  });
  download(blob, tsName('json'));
}

async function exportTxt() {
  const { captions } = await chrome.runtime.sendMessage({ type: 'POPUP_EXPORT' });
  const lines = (captions || []).map((c) => {
    const d = new Date(c.time);
    const p = (n) => String(n).padStart(2, '0');
    const hhmmss = `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
    return `${hhmmss} ${c.author}: ${c.text}`;
  });
  const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/plain' });
  download(blob, tsName('txt'));
}

startBtn.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'POPUP_START' });
  refresh();
});

stopBtn.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'POPUP_STOP' });
  refresh();
});

exportJsonBtn.addEventListener('click', exportJson);
exportTxtBtn.addEventListener('click', exportTxt);

clearBtn.addEventListener('click', async () => {
  if (!confirm('収集したキャプションログをすべて削除します。よろしいですか?')) return;
  await chrome.runtime.sendMessage({ type: 'POPUP_CLEAR' });
  refresh();
});

chrome.runtime.onMessage.addListener((msg) => {
  if (!msg || typeof msg.type !== 'string') return;
  if (msg.type === 'LOG_CHANGED' || msg.type === 'STATUS_UPDATE') {
    refresh();
  }
});

refresh();
