/* Popup: detect whether the active tab is a supported Meesho page. */
const btn = document.getElementById("toggle");
const state = document.getElementById("page-state");

document.getElementById("open-dash").addEventListener("click", async () => {
  await chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") });
  window.close();
});
let activeTab = null;

chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
  activeTab = tabs && tabs[0];
  const url = (activeTab && activeTab.url) || "";
  const supported =
    url.includes("://supplier.meesho.com/") ||
    url.includes("://www.meesho.com/") ||
    url.includes("://meesho.com/");
  if (supported) {
    state.textContent = url.includes("supplier")
      ? "✓ Supplier panel — capture & autofill available in the side panel."
      : "✓ Meesho product site — Lens card appears below the product price.";
    btn.disabled = false;
  } else {
    state.textContent = "✗ This page is not Meesho. Open supplier.meesho.com or a meesho.com product page, then use the panel.";
    btn.disabled = true;
  }
});

btn.addEventListener("click", async () => {
  if (!activeTab || !activeTab.id) return;
  try {
    await chrome.tabs.sendMessage(activeTab.id, { type: "messo-toggle" });
    window.close();
  } catch (e) {
    state.textContent = "Panel not loaded on this tab. Reload the Meesho page and try again.";
  }
});
