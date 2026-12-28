chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
  if (message.type === 'LINKID_CONNECT' && message.username) {
    // We received authorization from the Next.js website
    // Drop the saved profile first: it may belong to a different account.
    // connectedUser goes too, so an open popup sees a change even for the same user.
    chrome.storage.local.remove(['linkid_user', 'linkid_links', 'connectedUser'], () => {
      chrome.storage.local.set({ connectedUser: message.username }, () => {
        console.log('User connected via website auth:', message.username);
        sendResponse({ success: true });
      });
    });
    return true; // Keep the message channel open for async response
  }
});
