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

// The latest profile request; Auto-Fill waits for it.
let refresh = Promise.resolve();

function checkAuth() {
  chrome.storage.local.get(['linkid_user', 'linkid_links', 'connectedUser'], (result) => {
    // v1.0 kept the previous account's profile after a switch. Never show or fill that one.
    if (result.linkid_user && result.linkid_user.username !== result.connectedUser) {
      chrome.storage.local.remove(['linkid_user', 'linkid_links'], checkAuth);
      return;
    }

    if (result.linkid_user) {
      showReadyState(result.linkid_user, result.linkid_links);
    } else if (!result.connectedUser) {
      showConnectState();
    }

    // Links change on LinkID, so the saved copy is refetched every time.
    if (result.connectedUser) {
      refresh = fetchAndStoreUser(result.connectedUser);
    }
  });
}

async function fetchAndStoreUser(username) {
  try {
    const res = await fetch(`${API_BASE}/${username}`, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error('User not found');
    const data = await res.json();
    // The user may have disconnected or switched accounts while this was in flight.
    const { connectedUser } = await chrome.storage.local.get(['connectedUser']);
    if (connectedUser !== username) return;
    await chrome.storage.local.set({
      connectedUser: data.user.username || username, // differs after a rename on LinkID
      linkid_user: data.user,
      linkid_links: data.links
    });
    showReadyState(data.user, data.links);
  } catch (err) {
    console.error(err);
    const saved = await chrome.storage.local.get(['linkid_user', 'connectedUser']);
    if (saved.linkid_user || saved.connectedUser !== username) return;
    showConnectState(); // hides errorMsg, so it must run before the error is shown
    errorMsg.textContent = 'Error connecting profile.';
    errorMsg.classList.remove('hidden');
  }
}

function showConnectState() {
  connectState.classList.remove('hidden');
  readyState.classList.add('hidden');
  errorMsg.classList.add('hidden');
}

function showReadyState(userData, linksData) {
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
  // Render Links Fallback
  const linksContainer = document.getElementById('linksContainer');
  linksContainer.innerHTML = '';
  
  const COPY_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>';
  const CHECK_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';
  const PLATFORM_ICONS = {
    github: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"></path></svg>',
    linkedin: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"></path><rect x="2" y="9" width="4" height="12"></rect><circle cx="4" cy="4" r="2"></circle></svg>',
    twitter: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 3a10.9 10.9 0 0 1-3.14 1.53 4.48 4.48 0 0 0-7.86 3v1A10.66 10.66 0 0 1 3 4s-4 9 5 13a11.64 11.64 0 0 1-7 2c9 5 20 0 20-11.5a4.5 4.5 0 0 0-.08-.83A7.72 7.72 0 0 0 23 3z"></path></svg>',
    website: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>',
    default: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>'
  };

  if (linksData && linksData.length > 0) {
    linksData.forEach(link => {
      const linkEl = document.createElement('div');
      linkEl.className = 'link-item';
      
      const labelEl = document.createElement('span');
      labelEl.className = 'link-label';
      const iconKey = (link.platform || '').toLowerCase();
      const svgIcon = PLATFORM_ICONS[iconKey] || PLATFORM_ICONS.default;
      labelEl.innerHTML = `${svgIcon} <span>${link.title || link.platform}</span>`;
      
      const copyBtn = document.createElement('button');
      copyBtn.className = 'copy-btn';
      copyBtn.innerHTML = COPY_ICON;
      copyBtn.title = 'Copy';
      copyBtn.onclick = async () => {
        try {
          await navigator.clipboard.writeText(link.url);
          copyBtn.innerHTML = CHECK_ICON;
          copyBtn.style.color = '#34d399'; // Emerald green
          copyBtn.style.background = 'rgba(52, 211, 153, 0.2)';
          setTimeout(() => {
            copyBtn.innerHTML = COPY_ICON;
            copyBtn.style.color = '';
            copyBtn.style.background = '';
          }, 2000);
        } catch (err) {
          console.error('Failed to copy', err);
        }
      };
      
      linkEl.appendChild(labelEl);
      linkEl.appendChild(copyBtn);
      linksContainer.appendChild(linkEl);
    });
  } else {
    linksContainer.innerHTML = '<p class="no-links">No links found on your profile.</p>';
  }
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

    await refresh;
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
