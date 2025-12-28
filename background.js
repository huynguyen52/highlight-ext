// ============================================
// TEXT NOTE HIGHLIGHTER - BACKGROUND SERVICE WORKER
// ============================================

// Handle extension icon click - toggle sidebar
chrome.action.onClicked.addListener((tab) => {
  if (tab.url?.startsWith('chrome://')) return;
  
  chrome.tabs.sendMessage(tab.id, { action: 'toggleSidebar' }).catch(() => {
    // Content script might not be loaded yet
    console.log('Could not send message to tab');
  });
});

// Handle keyboard shortcuts
chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'toggle-sidebar') {
    chrome.tabs.sendMessage(tab.id, { action: 'toggleSidebar' }).catch(() => {});
  }
});

// Handle installation
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('Text Note Highlighter installed');
  } else if (details.reason === 'update') {
    console.log('Text Note Highlighter updated to version', chrome.runtime.getManifest().version);
  }
});

// Context menu (optional - for right-click highlight)
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'add-note',
    title: 'Add Note to Selection',
    contexts: ['selection']
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'add-note' && info.selectionText) {
    chrome.tabs.sendMessage(tab.id, { 
      action: 'addNoteFromContextMenu',
      selectedText: info.selectionText 
    }).catch((err) => {
      console.log('Error sending message:', err);
    });
  }
});
