const API_BASE = 'https://linkid.qzz.io/api/extension/user';

// State Elements
const connectState = document.getElementById('connectState');
const readyState = document.getElementById('readyState');

// Buttons
const connectLinkIDBtn = document.getElementById('connectLinkIDBtn');
const autoFillBtn = document.getElementById('autoFillBtn');
const disconnectBtn = document.getElementById('disconnectBtn');
const errorMsg = document.getElementById('errorMsg');

// Profile Elements
const readyImg = document.getElementById('readyImg');
const readyName = document.getElementById('readyName');
const readyHandle = document.getElementById('readyHandle');

// Initialization
document.addEventListener('DOMContentLoaded', () => {
  checkAuth();
});

// Listen for storage changes in case the background script updates it while popup is open
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.connectedUser) {
    checkAuth();
  }
});

function checkAuth() {
  chrome.storage.local.get(['linkid_user', 'connectedUser'], async (result) => {
    // If we just got connectedUser from the web auth, we need to fetch the profile
    if (result.connectedUser && !result.linkid_user) {
      await fetchAndStoreUser(result.connectedUser);
      return;
    }

    if (result.linkid_user) {
      showReadyState(result.linkid_user);
    } else {
      showConnectState();
    }
  });
}

async function fetchAndStoreUser(username) {
  try {
    const res = await fetch(`${API_BASE}/${username}`);
    if (!res.ok) throw new Error('User not found');
    const data = await res.json();
    chrome.storage.local.set({ linkid_user: data.user, linkid_links: data.links }, () => {
      showReadyState(data.user);
    });
  } catch (err) {
    console.error(err);
    errorMsg.textContent = 'Error connecting profile.';
    errorMsg.classList.remove('hidden');
    showConnectState();
  }
}

function showConnectState() {
  connectState.classList.remove('hidden');
  readyState.classList.add('hidden');
  errorMsg.classList.add('hidden');
}

function showReadyState(userData) {
  connectState.classList.add('hidden');
  readyState.classList.remove('hidden');

  if (userData.image) {
    readyImg.src = userData.image;
    readyImg.classList.remove('hidden');
  } else {
    readyImg.classList.add('hidden');
  }

  readyName.textContent = userData.name || userData.username;
  readyHandle.textContent = '@' + userData.username;
}

// Connect Button (OAuth flow)
connectLinkIDBtn.addEventListener('click', () => {
  const authUrl = `https://linkid.qzz.io/extension-auth?extId=${chrome.runtime.id}`;
  // For production, change to:
  // const authUrl = `https://linkid.qzz.io/extension-auth?extId=${chrome.runtime.id}`;
  chrome.tabs.create({ url: authUrl });
});

// Disconnect
disconnectBtn.addEventListener('click', () => {
  chrome.storage.local.remove(['linkid_user', 'linkid_links', 'connectedUser'], () => {
    showConnectState();
  });
});

// Auto Fill
autoFillBtn.addEventListener('click', async () => {
  // Send message to content script
  autoFillBtn.disabled = true;
  autoFillBtn.textContent = 'Filling...';

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) throw new Error('No active tab');

    const result = await chrome.storage.local.get(['linkid_links']);
    const links = result.linkid_links || [];

    chrome.tabs.sendMessage(tab.id, { action: 'AUTO_FILL', links }, (response) => {
      autoFillBtn.disabled = false;
      autoFillBtn.textContent = 'Auto-Fill Page ✨';

      if (chrome.runtime.lastError) {
        // Content script might not be injected on this page (e.g. chrome:// extensions)
        alert('Cannot auto-fill on this page. Make sure you are on a web form.');
        return;
      }

      if (response && response.success) {
        autoFillBtn.textContent = `Filled ${response.filledCount} fields! ✓`;
        setTimeout(() => {
          autoFillBtn.textContent = 'Auto-Fill Page ✨';
        }, 2000);
      }
    });
  } catch (e) {
    autoFillBtn.disabled = false;
    autoFillBtn.textContent = 'Auto-Fill Page ✨';
  }
});
