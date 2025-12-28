// ============================================
// TEXT NOTE HIGHLIGHTER - CONTENT SCRIPT
// ============================================
(function() {
  'use strict';

  // ============================================
  // STATE
  // ============================================
  let isAltPressed = false;
  let notes = {};
  let allTags = [];
  let currentPopover = null;
  let currentTooltip = null;
  let currentSidebar = null;
  let pageUrl = normalizeUrl(window.location.href);
  let pageTitle = document.title || pageUrl;

  // ============================================
  // UTILITY FUNCTIONS
  // ============================================
  function normalizeUrl(url) {
    try {
      const urlObj = new URL(url);
      return urlObj.origin + urlObj.pathname.replace(/\/$/, '');
    } catch {
      return url;
    }
  }

  function generateId() {
    return 'note_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function formatDate(timestamp) {
    const date = new Date(timestamp);
    const now = new Date();
    const diffDays = Math.floor((now - date) / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) {
      return 'Today ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } else if (diffDays === 1) {
      return 'Yesterday';
    } else if (diffDays < 7) {
      return diffDays + ' days ago';
    } else {
      return date.toLocaleDateString();
    }
  }

  function getTagColor(tagName) {
    const colors = ['blue', 'green', 'purple', 'red', 'orange'];
    let hash = 0;
    for (let i = 0; i < tagName.length; i++) {
      hash = tagName.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
  }

  // ============================================
  // STORAGE FUNCTIONS
  // ============================================
  async function loadNotes() {
    return new Promise((resolve) => {
      chrome.storage.sync.get(['textNotes', 'allTags'], (result) => {
        notes = result.textNotes || {};
        allTags = result.allTags || [];
        resolve({ notes, allTags });
      });
    });
  }

  async function saveNotes() {
    return new Promise((resolve) => {
      chrome.storage.sync.set({ textNotes: notes, allTags: allTags }, resolve);
    });
  }

  function getPageNotes() {
    return notes[pageUrl]?.notes || [];
  }

  async function saveNote(noteData) {
    if (!notes[pageUrl]) {
      notes[pageUrl] = {
        title: pageTitle,
        url: pageUrl,
        favicon: `https://www.google.com/s2/favicons?domain=${new URL(pageUrl).hostname}&sz=32`,
        notes: []
      };
    }
    
    // Update title if changed
    notes[pageUrl].title = document.title || pageTitle;
    
    const existingIndex = notes[pageUrl].notes.findIndex(n => n.id === noteData.id);
    if (existingIndex !== -1) {
      notes[pageUrl].notes[existingIndex] = noteData;
    } else {
      notes[pageUrl].notes.push(noteData);
    }
    
    // Update allTags
    noteData.tags.forEach(tag => {
      if (!allTags.includes(tag)) {
        allTags.push(tag);
      }
    });
    
    await saveNotes();
  }

  async function deleteNote(noteId) {
    if (notes[pageUrl]) {
      notes[pageUrl].notes = notes[pageUrl].notes.filter(n => n.id !== noteId);
      if (notes[pageUrl].notes.length === 0) {
        delete notes[pageUrl];
      }
      await saveNotes();
    }
  }

  // ============================================
  // TEXT FINDING & HIGHLIGHTING
  // ============================================
  function findTextInPage(searchText, contextBefore = '', contextAfter = '') {
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: (node) => {
          if (node.parentElement?.closest('.tnh-sidebar, .tnh-popover, .tnh-tooltip')) {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    let node;
    let textContent = '';
    const textNodes = [];

    while (node = walker.nextNode()) {
      textNodes.push({
        node: node,
        start: textContent.length,
        end: textContent.length + node.textContent.length
      });
      textContent += node.textContent;
    }

    // Try with context first
    if (contextBefore || contextAfter) {
      const fullContext = contextBefore + searchText + contextAfter;
      const index = textContent.indexOf(fullContext);
      if (index !== -1) {
        const startIndex = index + contextBefore.length;
        const endIndex = startIndex + searchText.length;
        return findNodesForRange(textNodes, startIndex, endIndex);
      }
    }

    // Fallback
    const index = textContent.indexOf(searchText);
    if (index !== -1) {
      return findNodesForRange(textNodes, index, index + searchText.length);
    }

    return null;
  }

  function findNodesForRange(textNodes, startIndex, endIndex) {
    let startNode = null, endNode = null;
    let startOffset = 0, endOffset = 0;

    for (const { node, start, end } of textNodes) {
      if (startNode === null && start <= startIndex && end > startIndex) {
        startNode = node;
        startOffset = startIndex - start;
      }
      if (start < endIndex && end >= endIndex) {
        endNode = node;
        endOffset = endIndex - start;
        break;
      }
    }

    if (startNode && endNode) {
      const range = document.createRange();
      range.setStart(startNode, startOffset);
      range.setEnd(endNode, endOffset);
      return range;
    }

    return null;
  }

  function highlightRange(range, noteData) {
    const span = document.createElement('span');
    span.className = 'tnh-highlight';
    span.dataset.noteId = noteData.id;
    span.dataset.noteContent = noteData.content;
    span.dataset.noteTags = JSON.stringify(noteData.tags || []);
    
    if (noteData.tags && noteData.tags.length > 0) {
      span.dataset.tagColor = getTagColor(noteData.tags[0]);
    }
    
    try {
      range.surroundContents(span);
      return span;
    } catch (e) {
      const fragment = range.extractContents();
      span.appendChild(fragment);
      range.insertNode(span);
      return span;
    }
  }

  async function restoreHighlights() {
    // Remove existing highlights first
    document.querySelectorAll('.tnh-highlight').forEach(el => {
      const textNode = document.createTextNode(el.textContent);
      el.parentNode?.replaceChild(textNode, el);
    });

    await loadNotes();
    const pageNotes = getPageNotes();
    
    for (const note of pageNotes) {
      const range = findTextInPage(note.text, note.contextBefore, note.contextAfter);
      if (range) {
        highlightRange(range, note);
      }
    }
  }

  // ============================================
  // POPOVER
  // ============================================
  function createPopover(x, y, selectedText, existingNote = null) {
    removePopover();
    removeTooltip();
    
    const popover = document.createElement('div');
    popover.className = 'tnh-popover';
    
    const currentTags = existingNote?.tags || [];
    
    popover.innerHTML = `
      <div class="tnh-popover-header">
        <span class="tnh-popover-title">${existingNote ? '✏️ Edit Note' : '📝 Add Note'}</span>
        <button class="tnh-popover-close">&times;</button>
      </div>
      <div class="tnh-selected-text">"${escapeHtml(selectedText.substring(0, 150))}${selectedText.length > 150 ? '...' : ''}"</div>
      
      <div class="tnh-input-group">
        <label class="tnh-input-label">Note</label>
        <textarea class="tnh-input tnh-note-input" placeholder="Enter your note..." rows="3">${existingNote ? escapeHtml(existingNote.content) : ''}</textarea>
      </div>
      
      <div class="tnh-input-group">
        <label class="tnh-input-label">Tags</label>
        <div class="tnh-tags-container">
          ${currentTags.map(tag => `
            <span class="tnh-tag" data-tag="${escapeHtml(tag)}">
              ${escapeHtml(tag)}
              <span class="tnh-tag-remove">&times;</span>
            </span>
          `).join('')}
          <input type="text" class="tnh-tag-input" placeholder="Add tags...">
        </div>
        <div class="tnh-tag-suggestions"></div>
      </div>
      
      <div class="tnh-popover-footer">
        <div>
          ${existingNote ? '<button class="tnh-btn tnh-btn-delete">🗑️ Delete</button>' : ''}
        </div>
        <div class="tnh-btn-group">
          <button class="tnh-btn tnh-btn-cancel">Cancel</button>
          <button class="tnh-btn tnh-btn-save">Save</button>
        </div>
      </div>
      <div class="tnh-hint">Press Enter to save • Escape to cancel</div>
    `;

    // Position
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    let left = x;
    let top = y + 10;
    
    if (left + 400 > viewportWidth) {
      left = viewportWidth - 420;
    }
    if (left < 10) left = 10;
    
    popover.style.left = `${left}px`;
    popover.style.top = `${top}px`;

    document.body.appendChild(popover);
    currentPopover = popover;

    // Check if popover goes below viewport
    const popoverRect = popover.getBoundingClientRect();
    if (popoverRect.bottom > viewportHeight - 10) {
      popover.style.top = `${y - popoverRect.height - 10}px`;
    }

    // Setup event handlers
    setupPopoverEvents(popover, selectedText, existingNote);

    // Focus input
    const noteInput = popover.querySelector('.tnh-note-input');
    noteInput.focus();

    return popover;
  }

  function setupPopoverEvents(popover, selectedText, existingNote) {
    const closeBtn = popover.querySelector('.tnh-popover-close');
    const cancelBtn = popover.querySelector('.tnh-btn-cancel');
    const saveBtn = popover.querySelector('.tnh-btn-save');
    const deleteBtn = popover.querySelector('.tnh-btn-delete');
    const noteInput = popover.querySelector('.tnh-note-input');
    const tagInput = popover.querySelector('.tnh-tag-input');
    const tagsContainer = popover.querySelector('.tnh-tags-container');
    const suggestions = popover.querySelector('.tnh-tag-suggestions');

    // Close handlers
    closeBtn.addEventListener('click', removePopover);
    cancelBtn.addEventListener('click', removePopover);

    // Save handler
    saveBtn.addEventListener('click', () => {
      const tags = Array.from(tagsContainer.querySelectorAll('.tnh-tag')).map(el => el.dataset.tag);
      handleSave(noteInput.value, selectedText, tags, existingNote);
    });

    // Delete handler
    if (deleteBtn) {
      deleteBtn.addEventListener('click', () => handleDelete(existingNote));
    }

    // Note input keydown
    noteInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        const tags = Array.from(tagsContainer.querySelectorAll('.tnh-tag')).map(el => el.dataset.tag);
        handleSave(noteInput.value, selectedText, tags, existingNote);
      } else if (e.key === 'Escape') {
        removePopover();
      }
    });

    // Tag input handlers
    tagInput.addEventListener('input', () => {
      const value = tagInput.value.trim();
      if (value) {
        showTagSuggestions(value, suggestions, tagInput, tagsContainer);
      } else {
        suggestions.classList.remove('visible');
      }
    });

    tagInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && tagInput.value.trim()) {
        e.preventDefault();
        addTag(tagInput.value.trim(), tagsContainer, tagInput);
        suggestions.classList.remove('visible');
      } else if (e.key === 'Escape') {
        suggestions.classList.remove('visible');
      } else if (e.key === 'Backspace' && !tagInput.value) {
        const tags = tagsContainer.querySelectorAll('.tnh-tag');
        if (tags.length > 0) {
          tags[tags.length - 1].remove();
        }
      }
    });

    // Tag remove handlers
    tagsContainer.addEventListener('click', (e) => {
      if (e.target.classList.contains('tnh-tag-remove')) {
        e.target.parentElement.remove();
      } else if (e.target === tagsContainer) {
        tagInput.focus();
      }
    });

    // Prevent popover close on click inside
    popover.addEventListener('click', (e) => e.stopPropagation());
  }

  function showTagSuggestions(query, container, input, tagsContainer) {
    const existingTags = Array.from(tagsContainer.querySelectorAll('.tnh-tag')).map(el => el.dataset.tag);
    const filtered = allTags.filter(tag => 
      tag.toLowerCase().includes(query.toLowerCase()) && !existingTags.includes(tag)
    ).slice(0, 5);

    let html = '';
    
    if (filtered.length > 0) {
      html = filtered.map(tag => `
        <div class="tnh-tag-suggestion" data-tag="${escapeHtml(tag)}">
          <span class="tnh-tag-suggestion-color" style="background: var(--tnh-primary)"></span>
          ${escapeHtml(tag)}
        </div>
      `).join('');
    }

    // Add "create new" option if query doesn't exist
    if (query && !allTags.includes(query) && !existingTags.includes(query)) {
      html += `
        <div class="tnh-tag-suggestion tnh-tag-suggestion-new" data-tag="${escapeHtml(query)}">
          + Create "${escapeHtml(query)}"
        </div>
      `;
    }

    container.innerHTML = html;
    container.classList.toggle('visible', html !== '');

    // Click handlers
    container.querySelectorAll('.tnh-tag-suggestion').forEach(el => {
      el.addEventListener('click', () => {
        addTag(el.dataset.tag, tagsContainer, input);
        container.classList.remove('visible');
      });
    });
  }

  function addTag(tagName, container, input) {
    const existingTags = Array.from(container.querySelectorAll('.tnh-tag')).map(el => el.dataset.tag);
    if (existingTags.includes(tagName)) return;

    const tag = document.createElement('span');
    tag.className = 'tnh-tag';
    tag.dataset.tag = tagName;
    tag.innerHTML = `${escapeHtml(tagName)}<span class="tnh-tag-remove">&times;</span>`;
    
    container.insertBefore(tag, input);
    input.value = '';
    input.focus();
  }

  async function handleSave(content, selectedText, tags, existingNote) {
    if (!content.trim() && tags.length === 0) {
      removePopover();
      return;
    }

    const selection = window.getSelection();
    
    if (existingNote) {
      // Update existing
      const highlight = document.querySelector(`[data-note-id="${existingNote.id}"]`);
      if (highlight) {
        highlight.dataset.noteContent = content;
        highlight.dataset.noteTags = JSON.stringify(tags);
        if (tags.length > 0) {
          highlight.dataset.tagColor = getTagColor(tags[0]);
        }
      }
      
      existingNote.content = content;
      existingNote.tags = tags;
      existingNote.updatedAt = Date.now();
      await saveNote(existingNote);
    } else {
      // New note
      if (selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        
        const textBefore = range.startContainer.textContent?.substring(
          Math.max(0, range.startOffset - 50), range.startOffset
        ) || '';
        const textAfter = range.endContainer.textContent?.substring(
          range.endOffset, range.endOffset + 50
        ) || '';

        const noteData = {
          id: generateId(),
          text: selectedText,
          content: content,
          tags: tags,
          contextBefore: textBefore,
          contextAfter: textAfter,
          createdAt: Date.now(),
          updatedAt: Date.now()
        };

        highlightRange(range, noteData);
        await saveNote(noteData);
        
        selection.removeAllRanges();
      }
    }

    removePopover();
  }

  async function handleDelete(note) {
    if (!note) return;
    
    const highlight = document.querySelector(`[data-note-id="${note.id}"]`);
    if (highlight) {
      const textNode = document.createTextNode(highlight.textContent);
      highlight.parentNode.replaceChild(textNode, highlight);
    }
    
    await deleteNote(note.id);
    removePopover();
  }

  function removePopover() {
    if (currentPopover) {
      currentPopover.remove();
      currentPopover = null;
    }
  }

  // ============================================
  // TOOLTIP
  // ============================================
  function createTooltip(element) {
    removeTooltip();
    
    const content = element.dataset.noteContent;
    const tags = JSON.parse(element.dataset.noteTags || '[]');
    
    if (!content && tags.length === 0) return;
    
    const tooltip = document.createElement('div');
    tooltip.className = 'tnh-tooltip';
    
    let html = content ? escapeHtml(content) : '';
    if (tags.length > 0) {
      html += `<div class="tnh-tooltip-tags">${tags.map(t => `<span class="tnh-tooltip-tag">${escapeHtml(t)}</span>`).join('')}</div>`;
    }
    
    tooltip.innerHTML = html;
    
    const rect = element.getBoundingClientRect();
    tooltip.style.left = `${rect.left}px`;
    tooltip.style.top = `${rect.bottom + 8}px`;
    
    document.body.appendChild(tooltip);
    currentTooltip = tooltip;
    
    // Adjust if off screen
    const tooltipRect = tooltip.getBoundingClientRect();
    if (tooltipRect.right > window.innerWidth - 10) {
      tooltip.style.left = `${window.innerWidth - tooltipRect.width - 10}px`;
    }
    if (tooltipRect.bottom > window.innerHeight - 10) {
      tooltip.style.top = `${rect.top - tooltipRect.height - 8}px`;
    }
    
    requestAnimationFrame(() => tooltip.classList.add('visible'));
    
    return tooltip;
  }

  function removeTooltip() {
    if (currentTooltip) {
      currentTooltip.remove();
      currentTooltip = null;
    }
  }

  // ============================================
  // SIDEBAR
  // ============================================
  function createSidebar() {
    if (currentSidebar) {
      toggleSidebar();
      return;
    }

    // Overlay
    const overlay = document.createElement('div');
    overlay.className = 'tnh-sidebar-overlay';
    
    // Sidebar
    const sidebar = document.createElement('div');
    sidebar.className = 'tnh-sidebar';
    sidebar.innerHTML = `
      <div class="tnh-sidebar-header">
        <span class="tnh-sidebar-title">📝 My Notes</span>
        <button class="tnh-sidebar-close">&times;</button>
      </div>
      
      <div class="tnh-filter-bar">
        <input type="text" class="tnh-search-input" placeholder="Search notes...">
        <div class="tnh-filter-tags"></div>
      </div>
      
      <div class="tnh-sidebar-content"></div>
      
      <div class="tnh-sidebar-footer">
        <div class="tnh-sidebar-actions">
          <button class="tnh-sidebar-btn" data-action="export">📤 Export</button>
          <button class="tnh-sidebar-btn" data-action="import">📥 Import</button>
        </div>
        <div class="tnh-sidebar-stats"></div>
      </div>
    `;

    document.body.appendChild(overlay);
    document.body.appendChild(sidebar);
    currentSidebar = { sidebar, overlay };

    // Open animation
    requestAnimationFrame(() => {
      overlay.classList.add('visible');
      sidebar.classList.add('visible');
    });

    // Setup events
    setupSidebarEvents();
    renderSidebarContent();
  }

  function setupSidebarEvents() {
    const { sidebar, overlay } = currentSidebar;
    const closeBtn = sidebar.querySelector('.tnh-sidebar-close');
    const searchInput = sidebar.querySelector('.tnh-search-input');

    // Close handlers
    closeBtn.addEventListener('click', closeSidebar);
    overlay.addEventListener('click', closeSidebar);

    // Search
    searchInput.addEventListener('input', () => {
      renderSidebarContent(searchInput.value);
    });

    // Action buttons
    sidebar.querySelectorAll('[data-action]').forEach(btn => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.action;
        if (action === 'export') showExportModal();
        else if (action === 'import') showImportModal();
      });
    });
  }

  function renderSidebarContent(searchQuery = '', filterTag = null) {
    const content = currentSidebar.sidebar.querySelector('.tnh-sidebar-content');
    const filterTagsContainer = currentSidebar.sidebar.querySelector('.tnh-filter-tags');
    const statsContainer = currentSidebar.sidebar.querySelector('.tnh-sidebar-stats');

    // Render filter tags
    filterTagsContainer.innerHTML = `
      <span class="tnh-filter-tag ${!filterTag ? 'active' : ''}" data-tag="">All</span>
      ${allTags.map(tag => `
        <span class="tnh-filter-tag ${filterTag === tag ? 'active' : ''}" data-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</span>
      `).join('')}
    `;

    filterTagsContainer.querySelectorAll('.tnh-filter-tag').forEach(el => {
      el.addEventListener('click', () => {
        const tag = el.dataset.tag || null;
        renderSidebarContent(searchQuery, tag);
      });
    });

    // Filter and render notes
    const pages = Object.entries(notes);
    let totalNotes = 0;
    let html = '';

    for (const [url, pageData] of pages) {
      let pageNotes = pageData.notes || [];
      
      // Filter by search
      if (searchQuery) {
        pageNotes = pageNotes.filter(n => 
          n.text.toLowerCase().includes(searchQuery.toLowerCase()) ||
          n.content.toLowerCase().includes(searchQuery.toLowerCase())
        );
      }
      
      // Filter by tag
      if (filterTag) {
        pageNotes = pageNotes.filter(n => n.tags && n.tags.includes(filterTag));
      }

      if (pageNotes.length === 0) continue;
      totalNotes += pageNotes.length;

      const notesHtml = pageNotes.map(note => `
        <div class="tnh-note-item" data-note-id="${note.id}" data-url="${escapeHtml(url)}">
          <div class="tnh-note-text">"${escapeHtml(note.text.substring(0, 100))}${note.text.length > 100 ? '...' : ''}"</div>
          <div class="tnh-note-content">${escapeHtml(note.content)}</div>
          <div class="tnh-note-meta">
            <div class="tnh-note-tags">
              ${(note.tags || []).map(t => `<span class="tnh-note-tag">${escapeHtml(t)}</span>`).join('')}
            </div>
            <span class="tnh-note-date">${formatDate(note.createdAt)}</span>
          </div>
        </div>
      `).join('');

      html += `
        <div class="tnh-page-group">
          <div class="tnh-page-header" data-url="${escapeHtml(url)}">
            <span class="tnh-page-chevron">▶</span>
            <img class="tnh-page-favicon" src="${pageData.favicon}" alt="" onerror="this.style.display='none'">
            <div class="tnh-page-info">
              <div class="tnh-page-title">${escapeHtml(pageData.title || 'Untitled')}</div>
              <div class="tnh-page-url">${escapeHtml(url)}</div>
            </div>
            <span class="tnh-page-count">${pageNotes.length}</span>
          </div>
          <div class="tnh-page-notes">${notesHtml}</div>
        </div>
      `;
    }

    if (!html) {
      html = `
        <div class="tnh-empty-state">
          <div class="tnh-empty-icon">📝</div>
          <div class="tnh-empty-text">
            ${searchQuery || filterTag ? 'No notes match your filter.' : 'No notes yet.<br>Select text and press Alt+N to add a note.'}
          </div>
        </div>
      `;
    }

    content.innerHTML = html;
    statsContainer.textContent = `${totalNotes} notes across ${pages.length} pages`;

    // Setup page group toggle
    content.querySelectorAll('.tnh-page-header').forEach(header => {
      header.addEventListener('click', () => {
        header.classList.toggle('expanded');
        header.nextElementSibling.classList.toggle('expanded');
      });
    });

    // Setup note click to navigate
    content.querySelectorAll('.tnh-note-item').forEach(item => {
      item.addEventListener('click', () => {
        const url = item.dataset.url;
        const noteId = item.dataset.noteId;
        
        if (url === pageUrl) {
          // Same page - scroll to highlight
          const highlight = document.querySelector(`[data-note-id="${noteId}"]`);
          if (highlight) {
            closeSidebar();
            highlight.scrollIntoView({ behavior: 'smooth', block: 'center' });
            highlight.style.animation = 'tnh-flash 1s ease';
            setTimeout(() => highlight.style.animation = '', 1000);
          }
        } else {
          // Different page - open in new tab
          window.open(url, '_blank');
        }
      });
    });

    // Expand current page by default
    const currentPageHeader = content.querySelector(`[data-url="${pageUrl}"]`);
    if (currentPageHeader) {
      currentPageHeader.classList.add('expanded');
      currentPageHeader.nextElementSibling.classList.add('expanded');
    }
  }

  function closeSidebar() {
    if (!currentSidebar) return;
    
    const { sidebar, overlay } = currentSidebar;
    sidebar.classList.remove('visible');
    overlay.classList.remove('visible');
    
    setTimeout(() => {
      sidebar.remove();
      overlay.remove();
      currentSidebar = null;
    }, 300);
  }

  function toggleSidebar() {
    if (currentSidebar?.sidebar.classList.contains('visible')) {
      closeSidebar();
    } else if (currentSidebar) {
      currentSidebar.sidebar.classList.add('visible');
      currentSidebar.overlay.classList.add('visible');
    } else {
      createSidebar();
    }
  }

  // ============================================
  // EXPORT/IMPORT MODALS
  // ============================================
  function showExportModal() {
    const modal = createModal('📤 Export Notes', `
      <textarea class="tnh-modal-textarea" readonly>${JSON.stringify(notes, null, 2)}</textarea>
    `, [
      { label: 'Close', action: 'close' },
      { label: 'Copy', action: 'copy', primary: true }
    ]);

    modal.querySelector('[data-action="copy"]').addEventListener('click', () => {
      const textarea = modal.querySelector('textarea');
      textarea.select();
      navigator.clipboard.writeText(textarea.value);
      alert('Copied to clipboard!');
    });
  }

  function showImportModal() {
    const modal = createModal('📥 Import Notes', `
      <textarea class="tnh-modal-textarea" placeholder="Paste exported JSON here..."></textarea>
    `, [
      { label: 'Cancel', action: 'close' },
      { label: 'Import', action: 'import', primary: true }
    ]);

    modal.querySelector('[data-action="import"]').addEventListener('click', async () => {
      const textarea = modal.querySelector('textarea');
      try {
        const imported = JSON.parse(textarea.value);
        
        // Merge notes
        for (const [url, pageData] of Object.entries(imported)) {
          if (!notes[url]) {
            notes[url] = pageData;
          } else {
            for (const note of pageData.notes || []) {
              if (!notes[url].notes.find(n => n.id === note.id)) {
                notes[url].notes.push(note);
              }
            }
          }
          
          // Merge tags
          for (const note of pageData.notes || []) {
            (note.tags || []).forEach(tag => {
              if (!allTags.includes(tag)) allTags.push(tag);
            });
          }
        }
        
        await saveNotes();
        restoreHighlights();
        renderSidebarContent();
        closeModal(modal);
        alert('Notes imported successfully!');
      } catch (e) {
        alert('Invalid JSON format');
      }
    });
  }

  function createModal(title, content, buttons) {
    const overlay = document.createElement('div');
    overlay.className = 'tnh-modal-overlay visible';
    overlay.innerHTML = `
      <div class="tnh-modal">
        <div class="tnh-modal-title">${title}</div>
        ${content}
        <div class="tnh-modal-actions">
          ${buttons.map(b => `
            <button class="tnh-btn ${b.primary ? 'tnh-btn-save' : 'tnh-btn-cancel'}" data-action="${b.action}">${b.label}</button>
          `).join('')}
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    overlay.querySelector('[data-action="close"]')?.addEventListener('click', () => closeModal(overlay));
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal(overlay);
    });

    return overlay;
  }

  function closeModal(modal) {
    modal.remove();
  }

  // ============================================
  // EVENT HANDLERS
  // ============================================
  
  // Keyboard events
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Alt') {
      isAltPressed = true;
      document.querySelectorAll('.tnh-highlight').forEach(el => {
        el.classList.add('tnh-alt-active');
      });
    }
    
    // Alt + N for new note
    if (e.altKey && e.key.toLowerCase() === 'n' && !e.shiftKey) {
      e.preventDefault();
      handleAddNote();
    }
  });

  document.addEventListener('keyup', (e) => {
    if (e.key === 'Alt') {
      isAltPressed = false;
      document.querySelectorAll('.tnh-highlight').forEach(el => {
        el.classList.remove('tnh-alt-active');
      });
      removeTooltip();
    }
  });

  // Handle blur (Alt might be released while window not focused)
  window.addEventListener('blur', () => {
    isAltPressed = false;
    document.querySelectorAll('.tnh-highlight').forEach(el => {
      el.classList.remove('tnh-alt-active');
    });
    removeTooltip();
  });

  function handleAddNote() {
    const selection = window.getSelection();
    const selectedText = selection.toString().trim();
    
    if (selectedText) {
      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      
      createPopover(rect.left, rect.bottom, selectedText);
    }
  }

  // Click events
  document.addEventListener('click', (e) => {
    const highlight = e.target.closest('.tnh-highlight');
    
    if (highlight && isAltPressed) {
      // Alt + Click to edit
      e.preventDefault();
      e.stopPropagation();
      
      const noteId = highlight.dataset.noteId;
      const pageNotes = getPageNotes();
      const note = pageNotes.find(n => n.id === noteId);
      
      if (note) {
        const rect = highlight.getBoundingClientRect();
        createPopover(rect.left, rect.bottom, highlight.textContent, note);
      }
    } else if (!e.target.closest('.tnh-popover, .tnh-sidebar, .tnh-modal-overlay')) {
      removePopover();
    }
  });

  // Hover events
  document.addEventListener('mouseover', (e) => {
    const highlight = e.target.closest('.tnh-highlight');
    
    if (highlight && isAltPressed && !currentPopover) {
      createTooltip(highlight);
    }
  });

  document.addEventListener('mouseout', (e) => {
    const highlight = e.target.closest('.tnh-highlight');
    if (highlight) {
      removeTooltip();
    }
  });

  // Listen for messages from background
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'toggleSidebar') {
      createSidebar();
    } else if (message.action === 'addNote') {
      handleAddNote();
    } else if (message.action === 'getNotes') {
      loadNotes().then(() => sendResponse({ notes, allTags }));
      return true;
    }
  });

  // Storage sync listener
  chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'sync' && (changes.textNotes || changes.allTags)) {
      notes = changes.textNotes?.newValue || notes;
      allTags = changes.allTags?.newValue || allTags;
      restoreHighlights();
      if (currentSidebar) {
        renderSidebarContent();
      }
    }
  });

  // ============================================
  // INITIALIZATION
  // ============================================
  
  // Add flash animation
  const style = document.createElement('style');
  style.textContent = `
    @keyframes tnh-flash {
      0%, 100% { background-color: rgba(255, 193, 7, 0.35); }
      50% { background-color: rgba(255, 193, 7, 0.8); }
    }
  `;
  document.head.appendChild(style);

  // Initialize
  restoreHighlights();

  // Re-restore on page visibility change
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      restoreHighlights();
    }
  });

  // Update page title if it changes
  const titleObserver = new MutationObserver(() => {
    pageTitle = document.title || pageUrl;
  });
  titleObserver.observe(document.querySelector('title') || document.head, { 
    subtree: true, 
    characterData: true, 
    childList: true 
  });

})();
