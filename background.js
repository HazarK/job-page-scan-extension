// Clicking the toolbar icon opens the side panel and asks it to scan the current tab.
// Nothing runs on any page until this click.

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});
});

chrome.action.onClicked.addListener((tab) => {
  // must be called straight away, inside the click
  chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
  chrome.runtime.sendMessage({ type: 'scan', tabId: tab.id, windowId: tab.windowId }).catch(() => {
    // panel not open yet; it scans the active tab itself when it loads
  });
});
