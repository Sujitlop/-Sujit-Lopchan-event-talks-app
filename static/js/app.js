// Application state
const state = {
    updates: [],
    selectedIds: new Set(),
    theme: 'dark',
    activeTypeFilter: 'all',
    searchQuery: '',
    sortBy: 'newest'
};

// Circle progress settings
const PROGRESS_CIRCUMFERENCE = 2 * Math.PI * 14; // r = 14

// DOM Elements
const DOM = {
    notesGrid: document.getElementById('notes-grid'),
    loader: document.getElementById('loader'),
    emptyState: document.getElementById('empty-state'),
    errorState: document.getElementById('error-state'),
    errorMessage: document.getElementById('error-message'),
    
    // Stats
    statTotal: document.getElementById('stat-total'),
    statFeatures: document.getElementById('stat-features'),
    statBreaking: document.getElementById('stat-breaking'),
    statLatestDate: document.getElementById('stat-latest-date'),
    
    // Controls
    searchInput: document.getElementById('search-input'),
    clearSearchBtn: document.getElementById('clear-search-btn'),
    typeFilters: document.getElementById('type-filters'),
    sortSelect: document.getElementById('sort-select'),
    refreshBtn: document.getElementById('refresh-btn'),
    refreshIcon: document.getElementById('refresh-icon'),
    retryBtn: document.getElementById('retry-btn'),
    errorRetryBtn: document.getElementById('error-retry-btn'),
    themeToggle: document.getElementById('theme-toggle'),
    
    // Selection Actions
    selectAllBtn: document.getElementById('select-all-btn'),
    clearSelectionBtn: document.getElementById('clear-selection-btn'),
    floatingBar: document.getElementById('floating-bar'),
    selectedCountBadge: document.getElementById('selected-count-badge'),
    selectedTextLabel: document.getElementById('selected-text-label'),
    floatingClearBtn: document.getElementById('floating-clear-btn'),
    floatingTweetBtn: document.getElementById('floating-tweet-btn'),
    
    // Modal
    tweetModal: document.getElementById('tweet-modal'),
    closeModalBtn: document.getElementById('close-modal-btn'),
    btnCancelTweet: document.getElementById('btn-cancel-tweet'),
    btnSendTweet: document.getElementById('btn-send-tweet'),
    tweetTextarea: document.getElementById('tweet-textarea'),
    charCounter: document.getElementById('char-counter'),
    progressCircle: document.getElementById('progress-ring-circle'),
    xPostText: document.getElementById('x-post-text'),
    xCardPreview: document.getElementById('x-card-preview'),
    
    // Toast
    toastContainer: document.getElementById('toast-container')
};

// Initial setup
document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    setupEventListeners();
    fetchReleaseNotes();
});

// Theme functionality
function initTheme() {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'light') {
        document.body.classList.remove('dark-theme');
        document.body.classList.add('light-theme');
        state.theme = 'light';
        updateThemeToggleIcon();
    } else {
        document.body.classList.add('dark-theme');
        document.body.classList.remove('light-theme');
        state.theme = 'dark';
        updateThemeToggleIcon();
    }
}

function toggleTheme() {
    if (state.theme === 'dark') {
        document.body.classList.remove('dark-theme');
        document.body.classList.add('light-theme');
        state.theme = 'light';
    } else {
        document.body.classList.remove('light-theme');
        document.body.classList.add('dark-theme');
        state.theme = 'dark';
    }
    localStorage.setItem('theme', state.theme);
    updateThemeToggleIcon();
}

function updateThemeToggleIcon() {
    const icon = DOM.themeToggle.querySelector('i');
    if (state.theme === 'light') {
        icon.className = 'fa-solid fa-moon';
    } else {
        icon.className = 'fa-solid fa-sun';
    }
}

// Event Listeners setup
function setupEventListeners() {
    // Theme toggle
    DOM.themeToggle.addEventListener('click', toggleTheme);

    // Refresh and Retry
    DOM.refreshBtn.addEventListener('click', () => fetchReleaseNotes(true));
    DOM.retryBtn.addEventListener('click', () => fetchReleaseNotes(true));
    DOM.errorRetryBtn.addEventListener('click', () => fetchReleaseNotes(true));

    // Search input
    DOM.searchInput.addEventListener('input', debounce((e) => {
        state.searchQuery = e.target.value.trim();
        DOM.clearSearchBtn.style.display = state.searchQuery ? 'block' : 'none';
        renderFeed();
    }, 200));

    DOM.clearSearchBtn.addEventListener('click', () => {
        DOM.searchInput.value = '';
        state.searchQuery = '';
        DOM.clearSearchBtn.style.display = 'none';
        renderFeed();
    });

    // Filters
    DOM.typeFilters.addEventListener('click', (e) => {
        const pill = e.target.closest('.pill');
        if (!pill) return;
        
        // Remove active class from all pills
        DOM.typeFilters.querySelectorAll('.pill').forEach(btn => btn.classList.remove('active'));
        pill.classList.add('active');
        
        state.activeTypeFilter = pill.dataset.type;
        renderFeed();
    });

    // Sort order
    DOM.sortSelect.addEventListener('change', (e) => {
        state.sortBy = e.target.value;
        renderFeed();
    });

    // Selection buttons
    DOM.selectAllBtn.addEventListener('click', selectAllFiltered);
    DOM.clearSelectionBtn.addEventListener('click', clearSelection);
    DOM.floatingClearBtn.addEventListener('click', clearSelection);
    
    // Floating bar action
    DOM.floatingTweetBtn.addEventListener('click', openComposerForSelection);

    // Modal
    DOM.closeModalBtn.addEventListener('click', closeTweetModal);
    DOM.btnCancelTweet.addEventListener('click', closeTweetModal);
    DOM.tweetModal.addEventListener('click', (e) => {
        if (e.target === DOM.tweetModal) closeTweetModal();
    });
    DOM.tweetTextarea.addEventListener('input', updateCharCounter);
    DOM.btnSendTweet.addEventListener('click', executeTweet);
}

// Fetch release notes from API
async function fetchReleaseNotes(force = false) {
    showLoader(true);
    DOM.refreshIcon.classList.add('animate-spin-once');
    
    try {
        const url = `/api/release-notes${force ? '?force=true' : ''}`;
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.success) {
            state.updates = data.updates;
            
            // Clear selection on refresh
            state.selectedIds.clear();
            updateFloatingBar();
            
            // Render everything
            renderStats();
            renderFeed();
            
            if (force) {
                showToast('Release notes successfully refreshed!', 'success');
            }
            if (data.warning) {
                showToast(data.warning, 'info');
            }
        } else {
            throw new Error(data.error || 'Unknown error occurred while fetching release notes.');
        }
    } catch (error) {
        console.error('Fetch error:', error);
        showError(error.message);
        showToast('Failed to load release notes.', 'error');
    } finally {
        showLoader(false);
        setTimeout(() => {
            DOM.refreshIcon.classList.remove('animate-spin-once');
        }, 800);
    }
}

// UI State Toggles
function showLoader(show) {
    DOM.loader.style.display = show ? 'flex' : 'none';
    DOM.notesGrid.style.display = show ? 'none' : 'flex';
    DOM.emptyState.style.display = 'none';
    DOM.errorState.style.display = 'none';
}

function showError(msg) {
    DOM.loader.style.display = 'none';
    DOM.notesGrid.style.display = 'none';
    DOM.emptyState.style.display = 'none';
    DOM.errorState.style.display = 'flex';
    DOM.errorMessage.textContent = msg;
}

// Render Stats Banner
function renderStats() {
    const total = state.updates.length;
    const features = state.updates.filter(u => u.type.toLowerCase() === 'feature').length;
    const breaking = state.updates.filter(u => ['breaking', 'issue'].includes(u.type.toLowerCase())).length;
    
    DOM.statTotal.textContent = total;
    DOM.statFeatures.textContent = features;
    DOM.statBreaking.textContent = breaking;
    
    if (total > 0) {
        // Find the latest update date
        // Since feed is sorted, it's usually the first item, but we can do a safe check
        DOM.statLatestDate.textContent = state.updates[0].date;
    } else {
        DOM.statLatestDate.textContent = '-';
    }
}

// Helper to filter and sort updates
function getFilteredAndSortedUpdates() {
    let filtered = [...state.updates];
    
    // Filter by type
    if (state.activeTypeFilter !== 'all') {
        filtered = filtered.filter(u => u.type.toLowerCase() === state.activeTypeFilter);
    }
    
    // Filter by search query
    if (state.searchQuery) {
        const query = state.searchQuery.toLowerCase();
        filtered = filtered.filter(u => {
            return u.date.toLowerCase().includes(query) ||
                   u.type.toLowerCase().includes(query) ||
                   u.content_text.toLowerCase().includes(query);
        });
    }
    
    // Sort
    if (state.sortBy === 'newest') {
        // Feed is already newest first. We can sort by date if needed, 
        // but assuming order from feed is correct. For oldest, we reverse.
        // If sorting strictly by a timestamp:
        filtered.sort((a, b) => new Date(b.updated || b.date) - new Date(a.updated || a.date));
    } else {
        filtered.sort((a, b) => new Date(a.updated || a.date) - new Date(b.updated || b.date));
    }
    
    return filtered;
}

// Render Release Notes Grid
function renderFeed() {
    const filteredUpdates = getFilteredAndSortedUpdates();
    DOM.notesGrid.innerHTML = '';
    
    if (filteredUpdates.length === 0) {
        DOM.emptyState.style.display = 'flex';
        DOM.notesGrid.style.display = 'none';
        return;
    }
    
    DOM.emptyState.style.display = 'none';
    DOM.notesGrid.style.display = 'flex';
    
    filteredUpdates.forEach(update => {
        const card = createUpdateCard(update);
        DOM.notesGrid.appendChild(card);
    });

    // Update the check buttons states
    updateSelectionButtons(filteredUpdates);
}

// Create Card DOM element
function createUpdateCard(update) {
    const card = document.createElement('article');
    card.className = 'note-card card';
    card.dataset.id = update.id;
    
    const isChecked = state.selectedIds.has(update.id);
    const typeClass = update.type.toLowerCase();
    
    card.innerHTML = `
        <div class="note-checkbox-wrapper">
            <label class="custom-checkbox">
                <input type="checkbox" class="card-checkbox" data-id="${update.id}" ${isChecked ? 'checked' : ''}>
                <span class="checkbox-visual"></span>
            </label>
        </div>
        
        <div class="note-main-content">
            <div class="note-header">
                <div class="note-header-left">
                    <span class="note-date">${update.date}</span>
                    <span class="badge ${typeClass}">${update.type}</span>
                </div>
                <div class="note-actions">
                    <button class="btn btn-secondary btn-sm single-tweet-btn" data-id="${update.id}">
                        <i class="fa-brands fa-x-twitter"></i> Tweet
                    </button>
                    <a href="${update.link}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm" title="View official release notes">
                        <i class="fa-solid fa-arrow-up-right-from-square"></i>
                    </a>
                </div>
            </div>
            
            <div class="note-body">
                ${update.content_html}
            </div>
        </div>
    `;
    
    // Add Event Listeners to individual card elements
    const checkbox = card.querySelector('.card-checkbox');
    checkbox.addEventListener('change', (e) => {
        toggleItemSelection(update.id, e.target.checked);
    });
    
    const tweetBtn = card.querySelector('.single-tweet-btn');
    tweetBtn.addEventListener('click', () => {
        openComposerForSingle(update);
    });
    
    // Clicking the card body doesn't trigger the checkbox unless clicking exactly on the checkbox
    // This allows selecting text on the card body easily.
    
    return card;
}

// Item Selection logic
function toggleItemSelection(id, isSelected) {
    if (isSelected) {
        state.selectedIds.add(id);
    } else {
        state.selectedIds.delete(id);
    }
    
    updateFloatingBar();
    
    // Check if we need to update check all buttons
    const filtered = getFilteredAndSortedUpdates();
    updateSelectionButtons(filtered);
}

function selectAllFiltered() {
    const filtered = getFilteredAndSortedUpdates();
    filtered.forEach(u => state.selectedIds.add(u.id));
    
    // Update DOM checkboxes in grid
    document.querySelectorAll('.card-checkbox').forEach(cb => {
        cb.checked = true;
    });
    
    updateFloatingBar();
    updateSelectionButtons(filtered);
    showToast(`Selected all ${filtered.length} visible updates.`, 'info');
}

function clearSelection() {
    state.selectedIds.clear();
    
    // Update DOM checkboxes in grid
    document.querySelectorAll('.card-checkbox').forEach(cb => {
        cb.checked = false;
    });
    
    updateFloatingBar();
    
    const filtered = getFilteredAndSortedUpdates();
    updateSelectionButtons(filtered);
}

function updateSelectionButtons(filteredUpdates) {
    const allFilteredSelected = filteredUpdates.every(u => state.selectedIds.has(u.id));
    
    if (state.selectedIds.size > 0) {
        DOM.clearSelectionBtn.style.display = 'inline-flex';
    } else {
        DOM.clearSelectionBtn.style.display = 'none';
    }
    
    if (allFilteredSelected && filteredUpdates.length > 0) {
        DOM.selectAllBtn.style.display = 'none';
    } else {
        DOM.selectAllBtn.style.display = 'inline-flex';
    }
}

function updateFloatingBar() {
    const count = state.selectedIds.size;
    if (count > 0) {
        DOM.selectedCountBadge.textContent = count;
        DOM.selectedTextLabel.textContent = count === 1 ? 'update selected' : 'updates selected';
        DOM.floatingBar.classList.add('active');
    } else {
        DOM.floatingBar.classList.remove('active');
    }
}

// Tweet Composer Mechanics
function openComposerForSingle(update) {
    // Boilerplate lengths:
    // Link structure is about 23 characters on X.
    // Hashtags: #BigQuery #GoogleCloud (24 characters)
    // Let's create a beautiful post
    const typeLabel = update.type.toUpperCase();
    const cleanText = stripHtml(update.content_text);
    
    const header = `BigQuery ${typeLabel} (${update.date}): `;
    const hashtags = `\n\n#BigQuery #GoogleCloud`;
    
    // Character budget calculation
    // Max 280. URL = 23. Hashtags + Header.
    const urlLength = 23;
    const reservedLength = header.length + urlLength + hashtags.length;
    const availableTextLength = 280 - reservedLength - 5; // offset for ellipses and spacing
    
    let tweetContent = cleanText;
    if (tweetContent.length > availableTextLength) {
        tweetContent = tweetContent.substring(0, availableTextLength) + '...';
    }
    
    const fullTweetText = `${header}${tweetContent}${hashtags}`;
    
    // Open modal
    openModal(fullTweetText, update.link);
}

function openComposerForSelection() {
    const selectedUpdates = state.updates.filter(u => state.selectedIds.has(u.id));
    if (selectedUpdates.length === 0) return;
    
    if (selectedUpdates.length === 1) {
        openComposerForSingle(selectedUpdates[0]);
        return;
    }
    
    // Multi-select Tweet template
    // "Latest Google BigQuery updates:\n1. [Feature] Vector Search...\n2. [Feature] Pipelines...\nRead details: [link] #BigQuery"
    let tweetText = `Latest Google BigQuery Updates:\n`;
    
    const hashtags = `\n#BigQuery #GoogleCloud`;
    const urlLength = 23;
    const footer = `\nRead details: `;
    
    const reservedLength = tweetText.length + footer.length + urlLength + hashtags.length;
    const textBudget = 280 - reservedLength - 10;
    
    // We will build item summaries
    let itemsText = '';
    const budgetPerItem = Math.floor(textBudget / selectedUpdates.length) - 5;
    
    selectedUpdates.forEach((update, idx) => {
        const num = idx + 1;
        const type = update.type;
        const cleanContent = stripHtml(update.content_text);
        
        let line = `${num}. [${type}] ${cleanContent}`;
        if (line.length > budgetPerItem) {
            line = line.substring(0, budgetPerItem) + '...';
        }
        itemsText += line + '\n';
    });
    
    // Combine
    const fullTweetText = `${tweetText}${itemsText}${footer}${hashtags}`;
    
    // We use the generic feed link for multi-select
    const mainFeedLink = 'https://cloud.google.com/bigquery/docs/release-notes';
    openModal(fullTweetText, mainFeedLink);
}

function openModal(text, link) {
    // Store link in a custom dataset attribute on the Post button
    DOM.btnSendTweet.dataset.link = link;
    DOM.tweetTextarea.value = text;
    DOM.tweetModal.classList.add('active');
    updateCharCounter();
    
    // Focus the textarea
    setTimeout(() => DOM.tweetTextarea.focus(), 100);
}

function closeTweetModal() {
    DOM.tweetModal.classList.remove('active');
}

function updateCharCounter() {
    const text = DOM.tweetTextarea.value;
    const link = DOM.btnSendTweet.dataset.link || '';
    
    // In Twitter, URLs count as 23 characters regardless of actual length
    // We parse the text to find links, but a simpler way since our links are appended:
    // We replace the link segment or just compute the length.
    // Let's assume the link has length = 23.
    // If the textarea already includes the full link (or we append it later).
    // Our openModal passes a string that DOES NOT contain the link directly, or contains a placeholder?
    // Oh, our openModal sets the full textarea value *without* the raw long link, but with a text line that mentions it?
    // Wait, let's look at `openComposerForSingle`. It constructed:
    // `${header}${tweetContent}${hashtags}` (It did NOT append the link yet! Oh, wait! It reserved character counts for it, but didn't put it in the textarea).
    // Let's verify: `reservedLength = header.length + urlLength + hashtags.length`.
    // Yes! The actual link is not in the textarea, we append it when posting!
    // Wait, it is better if the link IS in the textarea so the user can see it and edit around it, or we can keep it separate and append it.
    // If the link is in the textarea, how do we count characters?
    // We can count URLs as 23 characters.
    // Let's do that! That's how Twitter does it, and it's much better because the user sees the actual link in their composer!
    // Let's modify the text compilation to include the link!
}

// Let's refine the Tweet text generation to put the link directly into the textarea:
function openModal(text, link) {
    // Add the link directly to the end of the text.
    // To make it easy to edit, we include the URL in the text itself.
    // If the URL is in the text, we parse the text to count characters correctly.
    const fullText = text.replace('Full release notes: ', `Full release notes: ${link}`)
                         .replace('Read details: ', `Read details: ${link}`);
                         
    DOM.tweetTextarea.value = fullText;
    DOM.tweetModal.classList.add('active');
    updateCharCounter();
    setTimeout(() => DOM.tweetTextarea.focus(), 100);
}

function getTwitterCharCount(text) {
    // Twitter counts any URL (http:// or https://) as 23 characters.
    // Regular expression to find URLs
    const urlRegex = /https?:\/\/[^\s]+/g;
    let urlCount = 0;
    let textWithoutUrls = text.replace(urlRegex, () => {
        urlCount++;
        return '';
    });
    
    return textWithoutUrls.length + (urlCount * 23);
}

function formatTweetTextForPreview(text) {
    let escaped = text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
        
    escaped = escaped.replace(/(https?:\/\/[^\s]+)/g, '<span class="x-highlight-link">$1</span>');
    escaped = escaped.replace(/(#[a-zA-Z0-9_]+)/g, '<span class="x-highlight-link">$1</span>');
    escaped = escaped.replace(/(@[a-zA-Z0-9_]+)/g, '<span class="x-highlight-link">$1</span>');
    
    return escaped;
}

function updateCharCounter() {
    const text = DOM.tweetTextarea.value;
    const count = getTwitterCharCount(text);
    const remaining = 280 - count;
    
    DOM.charCounter.textContent = remaining;
    
    // Render text to mockup
    DOM.xPostText.innerHTML = formatTweetTextForPreview(text);
    
    // Toggle Link Card
    const hasUrl = /https?:\/\/[^\s]+/.test(text);
    DOM.xCardPreview.style.display = hasUrl ? 'flex' : 'none';
    
    // Update SVG progress ring
    const percent = Math.min(100, (count / 280) * 100);
    const offset = PROGRESS_CIRCUMFERENCE - (percent / 100) * PROGRESS_CIRCUMFERENCE;
    DOM.progressCircle.style.strokeDashoffset = offset;
    
    // Style adjustments based on count
    if (remaining < 0) {
        DOM.charCounter.classList.add('danger');
        DOM.progressCircle.style.stroke = 'var(--color-breaking)';
        DOM.btnSendTweet.disabled = true;
    } else if (remaining <= 20) {
        DOM.charCounter.classList.remove('danger');
        DOM.charCounter.classList.add('warning'); // we can style yellow
        DOM.progressCircle.style.stroke = 'var(--color-issue)';
        DOM.btnSendTweet.disabled = false;
    } else {
        DOM.charCounter.classList.remove('danger', 'warning');
        DOM.progressCircle.style.stroke = '#1d9bf0';
        DOM.btnSendTweet.disabled = false;
    }
}

function executeTweet() {
    const text = DOM.tweetTextarea.value;
    const count = getTwitterCharCount(text);
    
    if (count > 280) {
        showToast('Tweet exceeds the 280 character limit!', 'error');
        return;
    }
    
    // Construct intent url
    const tweetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(tweetUrl, '_blank', 'noopener,noreferrer,width=550,height=420');
    
    closeTweetModal();
    showToast('Redirected to X to publish tweet!', 'success');
}

// Helper utilities
function stripHtml(html) {
    const tmp = document.createElement('DIV');
    tmp.innerHTML = html;
    return tmp.textContent || tmp.innerText || "";
}

function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// Toast notification function
function showToast(message, type = 'success', duration = 4000) {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    let iconClass = 'fa-solid fa-circle-check';
    if (type === 'error') iconClass = 'fa-solid fa-circle-exclamation';
    if (type === 'info') iconClass = 'fa-solid fa-circle-info';
    
    toast.innerHTML = `
        <i class="${iconClass} toast-icon"></i>
        <div class="toast-message">${message}</div>
        <button class="toast-close"><i class="fa-solid fa-xmark"></i></button>
    `;
    
    DOM.toastContainer.appendChild(toast);
    
    // Close button event
    const closeBtn = toast.querySelector('.toast-close');
    closeBtn.addEventListener('click', () => {
        toast.remove();
    });
    
    // Auto remove
    setTimeout(() => {
        if (toast.parentNode) {
            toast.style.animation = 'toastIn 0.3s ease reverse forwards';
            setTimeout(() => toast.remove(), 300);
        }
    }, duration);
}
