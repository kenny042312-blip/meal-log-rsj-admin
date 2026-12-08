import { MealDataClient } from './data-client.js';

// SHA-256 hash of default admin passcode ("rsj2026")
const ADMIN_PASSCODE_HASH = '1f51fe39f63ce6566d334f8a92783de3088c3868536439416a90e85bde7fbeb6';
const ADMIN_SESSION_KEY = 'rsj_admin_unlocked_v1';

const client = new MealDataClient();

const state = {
  meals: [],
  stats: {
    totalMeals: 0,
    totalReviews: 0,
    overallAvgRating: 0,
  },
  view: 'feed', // 'feed' | 'grouped'
  q: '',
  type: 'all',
  mealId: 'all',
};

const syncDot = document.getElementById('syncDot');
const syncStatusText = document.getElementById('syncStatusText');
const lockAdminBtn = document.getElementById('lockAdminBtn');
const adminGate = document.getElementById('adminGate');
const adminLoginForm = document.getElementById('adminLoginForm');
const adminPasscodeInput = document.getElementById('adminPasscodeInput');
const adminLoginAlert = document.getElementById('adminLoginAlert');
const adminDashboard = document.getElementById('adminDashboard');

const adminStatMeals = document.getElementById('adminStatMeals');
const adminStatComments = document.getElementById('adminStatComments');
const adminStatAvg = document.getElementById('adminStatAvg');

const viewTabs = document.querySelectorAll('[data-view]');
const adminSearchInput = document.getElementById('adminSearchInput');
const adminTypeFilter = document.getElementById('adminTypeFilter');
const adminMealFilter = document.getElementById('adminMealFilter');
const adminContent = document.getElementById('adminContent');
const adminEmptyState = document.getElementById('adminEmptyState');

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function mealTypeName(type) {
  if (type === 'breakfast') return 'Breakfast';
  if (type === 'dinner') return 'Dinner';
  return 'Lunch';
}

function formatDisplayDate(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatTimestamp(isoString) {
  if (!isoString) return '';
  const dt = new Date(isoString);
  return dt.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function setUnlocked(unlocked) {
  adminGate.classList.toggle('hidden', unlocked);
  adminDashboard.classList.toggle('hidden', !unlocked);
  lockAdminBtn.classList.toggle('hidden', !unlocked);
  if (unlocked) {
    sessionStorage.setItem(ADMIN_SESSION_KEY, '1');
    loadAdminData();
  } else {
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    adminPasscodeInput.value = '';
  }
}

function updateSyncBadge() {
  syncDot.className = 'status-dot';
  if (client.mode === 'firebase') {
    syncStatusText.textContent = 'Live cloud sync';
  } else if (client.mode === 'server') {
    syncDot.classList.add('local');
    syncStatusText.textContent = 'Local server';
  } else {
    syncDot.classList.add('warn');
    syncStatusText.textContent = 'Browser only';
  }
}

function populateMealFilter(meals) {
  const prev = state.mealId;
  adminMealFilter.innerHTML = '<option value="all">All meals</option>' + meals.map((m) => `
    <option value="${escapeHtml(m.id)}">${escapeHtml(m.title)} (${escapeHtml(formatDisplayDate(m.date))})</option>
  `).join('');
  if (meals.some((m) => m.id === prev)) {
    adminMealFilter.value = prev;
  } else {
    state.mealId = 'all';
    adminMealFilter.value = 'all';
  }
}

function getFilteredMeals() {
  return state.meals.filter((meal) => {
    if (state.type !== 'all' && meal.mealType !== state.type) return false;
    if (state.mealId !== 'all' && meal.id !== state.mealId) return false;
    return true;
  });
}

function matchesQuery(comment, meal) {
  const q = state.q.trim().toLowerCase();
  if (!q) return true;
  return (
    (comment.text || '').toLowerCase().includes(q) ||
    (comment.author || '').toLowerCase().includes(q) ||
    (meal.title || '').toLowerCase().includes(q) ||
    (meal.cafeteria || '').toLowerCase().includes(q)
  );
}

function renderAdminStats() {
  adminStatMeals.textContent = String(state.stats.totalMeals ?? 0);
  adminStatComments.textContent = String(state.stats.totalReviews ?? 0);
  adminStatAvg.textContent = state.stats.overallAvgRating > 0
    ? state.stats.overallAvgRating.toFixed(1)
    : '—';
}

function renderAdminContent() {
  const meals = getFilteredMeals();

  if (state.view === 'feed') {
    const entries = [];
    for (const meal of meals) {
      for (const comment of (meal.comments || [])) {
        if (matchesQuery(comment, meal)) {
          entries.push({ meal, comment });
        }
      }
    }

    entries.sort((a, b) => new Date(b.comment.createdAt) - new Date(a.comment.createdAt));

    if (entries.length === 0) {
      adminContent.innerHTML = '';
      adminEmptyState.classList.remove('hidden');
      return;
    }

    adminEmptyState.classList.add('hidden');
    adminContent.innerHTML = entries.map(({ meal, comment }) => `
      <article class="admin-comment-card">
        <img class="admin-comment-thumb" src="${escapeHtml(meal.imageUrl)}" alt="${escapeHtml(meal.title)}" loading="lazy" />
        <div>
          <div class="admin-comment-head">
            <span class="admin-comment-meal">${escapeHtml(meal.title)}</span>
            <span class="comment-time">${escapeHtml(formatTimestamp(comment.createdAt))}</span>
          </div>
          <div class="admin-comment-meta">
            <span>${escapeHtml(mealTypeName(meal.mealType))}</span>
            <span>${escapeHtml(formatDisplayDate(meal.date))}</span>
            <span>${escapeHtml(comment.author)}</span>
            ${comment.rating ? `<span class="rating-stars-display" aria-label="${comment.rating} stars">${'★'.repeat(comment.rating)}${'☆'.repeat(5 - comment.rating)}</span>` : ''}
          </div>
          <p class="admin-comment-body">${escapeHtml(comment.text)}</p>
        </div>
      </article>
    `).join('');
    return;
  }

  // Grouped by meal view
  const groups = meals
    .map((meal) => ({
      meal,
      comments: (meal.comments || []).filter((c) => matchesQuery(c, meal)),
    }))
    .filter((g) => g.comments.length > 0);

  if (groups.length === 0) {
    adminContent.innerHTML = '';
    adminEmptyState.classList.remove('hidden');
    return;
  }

  adminEmptyState.classList.add('hidden');
  adminContent.innerHTML = groups.map(({ meal, comments }) => `
    <section class="admin-meal-group">
      <div class="admin-meal-group-head">
        <img class="admin-comment-thumb" src="${escapeHtml(meal.imageUrl)}" alt="${escapeHtml(meal.title)}" loading="lazy" />
        <div>
          <h3>${escapeHtml(meal.title)}</h3>
          <div class="admin-comment-meta">
            <span>${escapeHtml(mealTypeName(meal.mealType))}</span>
            <span>${escapeHtml(formatDisplayDate(meal.date))}</span>
            <span>${escapeHtml(meal.cafeteria || 'RSJ Dining Hall')}</span>
            <span>${comments.length} ${comments.length === 1 ? 'comment' : 'comments'}</span>
          </div>
        </div>
      </div>
      <div class="admin-meal-group-comments">
        ${comments.map((c) => `
          <div class="comment-item">
            <div class="comment-item-head">
              <div>
                <span class="comment-author">${escapeHtml(c.author)}</span>
                ${c.rating ? `<span class="comment-stars-badge" aria-label="${c.rating} stars">${'★'.repeat(c.rating)}${'☆'.repeat(5 - c.rating)}</span>` : ''}
              </div>
              <span class="comment-time">${escapeHtml(formatTimestamp(c.createdAt))}</span>
            </div>
            <p class="comment-text">${escapeHtml(c.text)}</p>
          </div>
        `).join('')}
      </div>
    </section>
  `).join('');
}

async function loadAdminData() {
  const data = await client.listMeals({ sort: 'newest' });
  state.meals = data.meals || [];
  state.stats = data.stats || state.stats;
  populateMealFilter(state.meals);
  renderAdminStats();
  renderAdminContent();
}

adminLoginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  adminLoginAlert.classList.add('hidden');
  const entered = adminPasscodeInput.value.trim();
  if (!entered) {
    adminLoginAlert.textContent = 'Enter the admin passcode.';
    adminLoginAlert.classList.remove('hidden');
    return;
  }
  const hash = await sha256Hex(entered);
  if (hash !== ADMIN_PASSCODE_HASH) {
    adminLoginAlert.textContent = 'Incorrect passcode.';
    adminLoginAlert.classList.remove('hidden');
    return;
  }
  setUnlocked(true);
});

lockAdminBtn.addEventListener('click', () => setUnlocked(false));

viewTabs.forEach((btn) => {
  btn.addEventListener('click', () => {
    viewTabs.forEach((b) => {
      b.classList.remove('active');
      b.setAttribute('aria-selected', 'false');
    });
    btn.classList.add('active');
    btn.setAttribute('aria-selected', 'true');
    state.view = btn.dataset.view;
    renderAdminContent();
  });
});

let searchDebounce = null;
adminSearchInput.addEventListener('input', () => {
  state.q = adminSearchInput.value;
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(renderAdminContent, 150);
});

adminTypeFilter.addEventListener('change', () => {
  state.type = adminTypeFilter.value;
  renderAdminContent();
});

adminMealFilter.addEventListener('change', () => {
  state.mealId = adminMealFilter.value;
  renderAdminContent();
});

async function start() {
  await client.init();
  updateSyncBadge();
  client.onUpdate(() => {
    if (sessionStorage.getItem(ADMIN_SESSION_KEY) === '1') {
      loadAdminData();
    }
  });
  if (sessionStorage.getItem(ADMIN_SESSION_KEY) === '1') {
    setUnlocked(true);
  }
}

start();
