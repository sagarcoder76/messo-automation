/* Messo Automation — background service worker (MV3).
 * Only job: toolbar icon click toggles the in-page sidebar. */
chrome.action.onClicked.addListener(async (tab) => {
  if (!tab || !tab.id) return;
  try {
    await chrome.tabs.sendMessage(tab.id, { type: "messo-toggle" });
  } catch (e) {
    // Content script not injected on this page (not a Meesho page). No-op.
  }
});
