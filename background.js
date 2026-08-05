chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
  if (message.type === 'LINKID_CONNECT' && message.username) {
    // We received authorization from the Next.js website
    chrome.storage.local.set({ connectedUser: message.username }, () => {
      console.log('User connected via website auth:', message.username);
      sendResponse({ success: true });
    });
    return true; // Keep the message channel open for async response
  }
});
