(function () {
  'use strict';

  const THEME_STORAGE_KEY = 'campus_lf_theme';

  const state = {
    typeFilter: 'all',
    categoryFilter: 'all',
    statusFilter: 'all',
    searchQuery: '',
    imageData: '',
    items: [],
    stats: { openLost: 0, openFound: 0, returned: 0, total: 0 }
  };

  // DOM references
  const rootEl = document.documentElement;
  const themeToggleBtn = document.getElementById('theme-toggle');
  const themeIconEl = document.getElementById('theme-icon');
  const themeTextEl = document.getElementById('theme-text');

  const countLostEl = document.getElementById('count-lost');
  const countFoundEl = document.getElementById('count-found');
  const countReturnedEl = document.getElementById('count-returned');
  const serverStatusEl = document.getElementById('server-status');
  const resultsSummaryEl = document.getElementById('results-summary');

  const reportForm = document.getElementById('report-form');
  const typeHiddenInput = document.getElementById('item-type');
  const typeOptionBtns = document.querySelectorAll('.type-option');
  const titleInput = document.getElementById('item-title');
  const categorySelect = document.getElementById('item-category');
  const dateInput = document.getElementById('item-date');
  const locationInput = document.getElementById('item-location');
  const contactInput = document.getElementById('item-contact');
  const descriptionInput = document.getElementById('item-description');
  const photoInput = document.getElementById('item-photo');
  const photoPreviewWrap = document.getElementById('photo-preview-wrap');
  const photoPreviewImg = document.getElementById('photo-preview');
  const removePhotoBtn = document.getElementById('remove-photo-btn');
  const submitBtn = document.getElementById('submit-btn');
  const resetBtn = document.getElementById('reset-btn');
  const formFeedbackEl = document.getElementById('form-feedback');

  const searchInput = document.getElementById('search-input');
  const filterTypeBtns = document.querySelectorAll('[data-filter-type]');
  const filterCategorySelect = document.getElementById('filter-category');
  const filterStatusSelect = document.getElementById('filter-status');
  const itemsGridEl = document.getElementById('items-grid');
  const emptyStateEl = document.getElementById('empty-state');
  const toastEl = document.getElementById('toast');

  let toastTimer = null;
  let searchTimer = null;

  function initTheme() {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = saved || (prefersDark ? 'dark' : 'light');
    applyTheme(theme);
  }

  function applyTheme(theme) {
    rootEl.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_STORAGE_KEY, theme);
    if (theme === 'dark') {
      themeIconEl.textContent = '☀️';
      themeTextEl.textContent = 'Light';
    } else {
      themeIconEl.textContent = '🌙';
      themeTextEl.textContent = 'Dark';
    }
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add('hidden');
    }, 2800);
  }

  function setFormFeedback(message, kind) {
    if (!message) {
      formFeedbackEl.textContent = '';
      formFeedbackEl.className = 'form-feedback hidden';
      return;
    }
    formFeedbackEl.textContent = message;
    formFeedbackEl.className = `form-feedback ${kind}`;
  }

  function setServerOnline(isOnline, label) {
    serverStatusEl.classList.remove('online', 'offline');
    serverStatusEl.classList.add(isOnline ? 'online' : 'offline');
    serverStatusEl.querySelector('.status-text').textContent = label;
  }

  function setTodayDate() {
    if (!dateInput.value) {
      dateInput.value = new Date().toISOString().slice(0, 10);
    }
  }

  function setPostType(type) {
    typeHiddenInput.value = type;
    typeOptionBtns.forEach((btn) => {
      const btnType = btn.getAttribute('data-type');
      const isSelected = btnType === type;
      btn.setAttribute('aria-pressed', String(isSelected));
      btn.classList.remove('active-lost', 'active-found');
      if (isSelected) {
        btn.classList.add(type === 'lost' ? 'active-lost' : 'active-found');
      }
    });

    submitBtn.classList.remove('btn-lost', 'btn-found');
    submitBtn.classList.add(type === 'lost' ? 'btn-lost' : 'btn-found');
    submitBtn.textContent = type === 'lost' ? 'Post Lost Item' : 'Post Found Item';
  }

  function updateCounters(stats) {
    state.stats = stats;
    countLostEl.textContent = String(stats.openLost ?? 0);
    countFoundEl.textContent = String(stats.openFound ?? 0);
    countReturnedEl.textContent = String(stats.returned ?? 0);
  }

  async function fetchItems() {
    const params = new URLSearchParams();
    if (state.searchQuery.trim()) params.set('q', state.searchQuery.trim());
    if (state.typeFilter !== 'all') params.set('type', state.typeFilter);
    if (state.categoryFilter !== 'all') params.set('category', state.categoryFilter);
    if (state.statusFilter !== 'all') params.set('status', state.statusFilter);

    try {
      const response = await fetch(`/api/items?${params.toString()}`);
      if (!response.ok) {
        throw new Error('Failed to load items from server.');
      }
      const data = await response.json();
      state.items = data.items || [];
      updateCounters(data.stats || state.stats);
      setServerOnline(true, 'API & SQLite Live');
      renderItems();
    } catch (_err) {
      setServerOnline(false, 'Server Unreachable');
      resultsSummaryEl.textContent = 'Could not connect to backend API.';
    }
  }

  function createMetaRow(label, value) {
    const row = document.createElement('div');
    row.className = 'meta-row';

    const labelSpan = document.createElement('span');
    labelSpan.className = 'meta-label';
    labelSpan.textContent = label;

    const valueSpan = document.createElement('span');
    valueSpan.textContent = value;

    row.appendChild(labelSpan);
    row.appendChild(valueSpan);
    return row;
  }

  function renderItems() {
    itemsGridEl.innerHTML = '';

    const count = state.items.length;
    resultsSummaryEl.textContent = `Showing ${count} ${count === 1 ? 'item' : 'items'}`;

    if (count === 0) {
      emptyStateEl.classList.remove('hidden');
      return;
    }

    emptyStateEl.classList.add('hidden');

    const fragment = document.createDocumentFragment();
    for (const item of state.items) {
      const card = document.createElement('article');
      card.className = `item-card ${item.type === 'lost' ? 'card-lost' : 'card-found'}${item.claimed ? ' is-returned' : ''}`;
      card.dataset.itemId = String(item.id);

      // Header badges (all textContent for XSS safety)
      const badgesRow = document.createElement('div');
      badgesRow.className = 'card-badges';

      const leftBadges = document.createElement('div');
      leftBadges.className = 'badge-group';

      const typeBadge = document.createElement('span');
      typeBadge.className = `badge ${item.type === 'lost' ? 'badge-lost' : 'badge-found'}`;
      typeBadge.textContent = item.type === 'lost' ? 'Lost' : 'Found';

      const catBadge = document.createElement('span');
      catBadge.className = 'badge badge-category';
      catBadge.textContent = item.category;

      leftBadges.appendChild(typeBadge);
      leftBadges.appendChild(catBadge);
      badgesRow.appendChild(leftBadges);

      if (item.claimed) {
        const returnedBadge = document.createElement('span');
        returnedBadge.className = 'badge badge-returned';
        returnedBadge.textContent = 'Returned';
        badgesRow.appendChild(returnedBadge);
      }

      card.appendChild(badgesRow);

      // Title
      const titleEl = document.createElement('h3');
      titleEl.className = 'card-title';
      titleEl.textContent = item.title;
      card.appendChild(titleEl);

      // Optional photo
      if (item.imageData) {
        const img = document.createElement('img');
        img.className = 'card-photo';
        img.src = item.imageData;
        img.alt = item.title;
        card.appendChild(img);
      }

      // Description
      if (item.description) {
        const descEl = document.createElement('p');
        descEl.className = 'card-desc';
        descEl.textContent = item.description;
        card.appendChild(descEl);
      }

      // Metadata
      const metaEl = document.createElement('div');
      metaEl.className = 'card-meta';
      metaEl.appendChild(createMetaRow('Place:', item.location));
      metaEl.appendChild(createMetaRow('Date:', item.date));
      metaEl.appendChild(createMetaRow('Contact:', item.contact));
      card.appendChild(metaEl);

      // Actions
      const actionsEl = document.createElement('div');
      actionsEl.className = 'card-actions';

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = `btn-card ${item.claimed ? 'btn-reopen' : 'btn-return'}`;
      toggleBtn.textContent = item.claimed ? 'Reopen Item' : 'Mark as Returned';
      toggleBtn.addEventListener('click', () => handleToggleClaimed(item));

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'btn-card btn-delete';
      deleteBtn.textContent = 'Delete';
      deleteBtn.addEventListener('click', () => handleDeleteItem(item.id, deleteBtn));

      actionsEl.appendChild(toggleBtn);
      actionsEl.appendChild(deleteBtn);
      card.appendChild(actionsEl);

      fragment.appendChild(card);
    }

    itemsGridEl.appendChild(fragment);
  }

  async function handleFormSubmit(event) {
    event.preventDefault();
    setFormFeedback('', '');

    const payload = {
      type: typeHiddenInput.value,
      title: titleInput.value.trim(),
      category: categorySelect.value,
      location: locationInput.value.trim(),
      date: dateInput.value,
      contact: contactInput.value.trim(),
      description: descriptionInput.value.trim(),
      imageData: state.imageData
    };

    if (!payload.title || !payload.location || !payload.contact || !payload.date) {
      setFormFeedback('Please fill in Item Name, Campus Location, Date, and Contact Details.', 'error');
      return;
    }

    submitBtn.disabled = true;
    try {
      const response = await fetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await response.json();
      if (!response.ok) {
        setFormFeedback(data.error || 'Unable to save item.', 'error');
        return;
      }

      setFormFeedback('Item posted to the campus board!', 'success');
      showToast('Item posted successfully');
      clearFormFields();
      await fetchItems();
    } catch (_err) {
      setFormFeedback('Network error while saving item to server.', 'error');
    } finally {
      submitBtn.disabled = false;
    }
  }

  function clearFormFields() {
    titleInput.value = '';
    locationInput.value = '';
    contactInput.value = '';
    descriptionInput.value = '';
    dateInput.value = new Date().toISOString().slice(0, 10);
    clearPhoto();
  }

  function clearPhoto() {
    state.imageData = '';
    photoInput.value = '';
    photoPreviewImg.removeAttribute('src');
    photoPreviewWrap.classList.add('hidden');
  }

  async function handleToggleClaimed(item) {
    try {
      const response = await fetch(`/api/items/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ claimed: !item.claimed })
      });
      if (!response.ok) {
        showToast('Could not update item status.');
        return;
      }
      showToast(item.claimed ? 'Item reopened' : 'Item marked as returned');
      await fetchItems();
    } catch (_err) {
      showToast('Server error updating status.');
    }
  }

  async function handleDeleteItem(id, buttonEl) {
    if (buttonEl.dataset.confirm !== 'yes') {
      buttonEl.dataset.confirm = 'yes';
      buttonEl.textContent = 'Confirm?';
      setTimeout(() => {
        if (buttonEl.isConnected && buttonEl.dataset.confirm === 'yes') {
          buttonEl.dataset.confirm = '';
          buttonEl.textContent = 'Delete';
        }
      }, 3000);
      return;
    }

    try {
      const response = await fetch(`/api/items/${id}`, { method: 'DELETE' });
      if (!response.ok) {
        showToast('Could not delete item.');
        return;
      }
      showToast('Item deleted');
      await fetchItems();
    } catch (_err) {
      showToast('Server error deleting item.');
    }
  }

  function bindEvents() {
    themeToggleBtn.addEventListener('click', () => {
      const current = rootEl.getAttribute('data-theme');
      applyTheme(current === 'dark' ? 'light' : 'dark');
    });

    typeOptionBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        setPostType(btn.getAttribute('data-type'));
      });
    });

    photoInput.addEventListener('change', () => {
      const file = photoInput.files && photoInput.files[0];
      if (!file) {
        clearPhoto();
        return;
      }
      if (file.size > 1_000_000) {
        setFormFeedback('Photo must be 1 MB or smaller.', 'error');
        clearPhoto();
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        state.imageData = typeof reader.result === 'string' ? reader.result : '';
        if (state.imageData) {
          photoPreviewImg.src = state.imageData;
          photoPreviewWrap.classList.remove('hidden');
        }
      };
      reader.readAsDataURL(file);
    });

    removePhotoBtn.addEventListener('click', clearPhoto);

    reportForm.addEventListener('submit', handleFormSubmit);
    resetBtn.addEventListener('click', () => {
      clearFormFields();
      setFormFeedback('', '');
    });

    searchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.searchQuery = searchInput.value;
        fetchItems();
      }, 150);
    });

    filterTypeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.typeFilter = btn.getAttribute('data-filter-type');
        filterTypeBtns.forEach((b) => b.classList.toggle('active', b === btn));
        fetchItems();
      });
    });

    filterCategorySelect.addEventListener('change', () => {
      state.categoryFilter = filterCategorySelect.value;
      fetchItems();
    });

    filterStatusSelect.addEventListener('change', () => {
      state.statusFilter = filterStatusSelect.value;
      fetchItems();
    });
  }

  // Initialize app
  initTheme();
  setTodayDate();
  setPostType('lost');
  bindEvents();
  fetchItems();
})();
