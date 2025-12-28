# 📝 Text Note Highlighter - Chrome Extension v2.0

Highlight text on any webpage, add notes with tags, and sync across all your devices. Perfect for research, studying, or keeping track of important information.

## ✨ Features

### Core Features
- **Quick Highlighting**: Select text + `Alt+N` (Windows) or `Option+N` (Mac) to add notes
- **Tag System**: Organize notes with custom tags for easy filtering
- **Sidebar View**: Click extension icon to view all notes grouped by page
- **Cross-Device Sync**: Automatically sync via Chrome account
- **Export/Import**: Share notes between different Google accounts

### Interaction
| Action | How to |
|--------|--------|
| Add Note | Select text → `Alt+N` |
| View Tooltip | Hold `Alt` + hover on highlight |
| Edit Note | Hold `Alt` + click on highlight |
| Show All Highlights | Hold `Alt` (red underline appears) |
| Open Sidebar | Click extension icon or `Alt+Shift+N` |
| Right-click Add | Right-click selected text → "Add Note to Selection" |

### Visual Features
- **Color-coded tags**: Each tag gets a unique color
- **Red underline indicator**: Hold Alt to see all highlights
- **Smooth animations**: Polished UI/UX
- **Page grouping**: Notes organized by website with favicon & title

## 🚀 Installation

1. Download and extract the extension folder
2. Open Chrome → `chrome://extensions/`
3. Enable **Developer mode** (top-right toggle)
4. Click **Load unpacked**
5. Select the `text-note-extension-v2` folder
6. Pin the extension for easy access

## 📖 Usage Guide

### Adding a Note

1. **Select text** on any webpage
2. Press `Alt + N` (or right-click → "Add Note to Selection")
3. **Enter your note** in the popover
4. **Add tags** (optional):
   - Type tag name and press Enter
   - Or select from existing tags
5. Press **Enter** to save

### Viewing & Managing Notes

1. **Click the extension icon** in toolbar
2. **Sidebar opens** showing all notes
3. Features:
   - **Search**: Find notes by text or content
   - **Filter by tag**: Click tags to filter
   - **Click note**: Navigate to that page/highlight
   - **Export/Import**: Share data

### Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Alt + N` | Add note to selection |
| `Alt + Shift + N` | Toggle sidebar |
| `Alt + Hover` | Show tooltip |
| `Alt + Click` | Edit existing note |
| `Enter` | Save note (in popover) |
| `Escape` | Close popover/cancel |

### Customizing Shortcuts

1. Go to `chrome://extensions/shortcuts`
2. Find "Text Note Highlighter"
3. Set your preferred shortcuts

## 🔄 Cross-Account Sharing

Chrome Sync only works within the same Google account. To share notes between different accounts:

### Export (Account A)
1. Open sidebar → Click **Export**
2. Copy the JSON data

### Import (Account B)
1. Open sidebar → Click **Import**
2. Paste the JSON data → Click **Import**
3. Notes merge with existing (no duplicates)

## 🎨 Tag Colors

Tags automatically get colors based on their name:
- 🔵 Blue
- 🟢 Green  
- 🟣 Purple
- 🔴 Red
- 🟠 Orange
- 🟡 Yellow (default)

## 📊 Data Storage

- **Storage**: Chrome `storage.sync` API
- **Limit**: ~100KB (thousands of notes)
- **Sync**: Automatic across logged-in Chrome browsers
- **Privacy**: All data stays in your Chrome account

## ⚠️ Known Limitations

1. **Dynamic Content**: Highlights may not restore perfectly on heavily dynamic sites (SPAs)
2. **Page Changes**: If website content changes, highlight position may shift
3. **iFrames**: Cannot highlight inside cross-origin iframes
4. **Storage Limit**: Chrome sync has ~100KB limit
5. **Chrome Pages**: Cannot work on `chrome://` pages

## 🔧 Troubleshooting

### Highlights not showing after refresh
- The page content may have changed
- Try re-highlighting the text

### Extension not working
- Refresh the page
- Check if the page is a special Chrome page (not supported)
- Reinstall the extension

### Sync not working
- Ensure you're signed into Chrome
- Check Chrome sync is enabled in settings
- Wait a few moments for sync to complete

## 🛠️ Technical Details

- **Manifest Version**: 3
- **Permissions**: storage, activeTab, tabs, contextMenus
- **Content Script**: Injected on all URLs
- **Background**: Service worker for commands

## 📜 Changelog

### v2.0.0
- Complete rewrite
- Added tag system with filtering
- New sidebar design
- Alt key interactions (hover, click, underline)
- Improved highlight restoration
- Better cross-device sync
- Export/Import functionality

### v1.0.0
- Initial release

## 📄 License

MIT License - Free to use and modify!

---

Made with ❤️ for better web browsing
