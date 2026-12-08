/**
 * Unified Data Client for Rugby School Japan Meal Log
 *
 * Automatically selects the best storage backend:
 * 1. Shared Cloud Sync (Firebase Firestore) — real-time multi-user uploads on GitHub Pages
 * 2. Local Express Server (/api/meals) — when running locally via `npm start`
 * 3. Browser Local Fallback — offline/static preview if opened without server or cloud config
 */

import { FIREBASE_CONFIG, isFirebaseConfigured } from './firebase-config.js';
import { moderateText } from './moderation.js';

const LOCAL_STORAGE_KEY = 'rsj_meal_log_v1';

function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeMealSummary(meal) {
  const ratings = Array.isArray(meal.ratings) ? meal.ratings : [];
  const ratingCount = ratings.length;
  const averageRating = ratingCount > 0
    ? Number((ratings.reduce((sum, r) => sum + r, 0) / ratingCount).toFixed(2))
    : 0;
  const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  for (const r of ratings) {
    if (distribution[r] !== undefined) distribution[r] += 1;
  }
  const comments = Array.isArray(meal.comments) ? meal.comments : [];
  return {
    ...meal,
    ratings,
    comments,
    ratingCount,
    averageRating,
    distribution,
    commentCount: comments.length,
  };
}

/**
 * Compresses an uploaded image file via Canvas into a crisp JPEG data URL (~80-150 KB)
 * so any student on mobile or laptop can upload photos directly into free Firestore
 * without exceeding the 1 MiB document limit or needing paid storage buckets.
 */
export function compressImageToDataUrl(file, maxDimension = 1000, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height / width) * maxDimension);
            width = maxDimension;
          } else {
            width = Math.round((width / height) * maxDimension);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        // Step down quality if still large so Firestore doc stays well under 700 KB
        if (dataUrl.length > 650000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.6);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function applyClientFilters(allMeals, { type = 'all', date = '', q = '', sort = 'newest' } = {}) {
  let meals = allMeals.map(computeMealSummary);

  const totalMeals = meals.length;
  const totalReviews = meals.reduce((acc, m) => acc + m.commentCount, 0);
  const allRatings = meals.flatMap((m) => m.ratings || []);
  const overallAvgRating = allRatings.length > 0
    ? Number((allRatings.reduce((a, b) => a + b, 0) / allRatings.length).toFixed(2))
    : 0;

  if (type && type !== 'all') {
    meals = meals.filter((m) => m.mealType === type);
  }
  if (date) {
    meals = meals.filter((m) => m.date === date);
  }
  if (q && q.trim()) {
    const query = q.trim().toLowerCase();
    meals = meals.filter((m) =>
      (m.title || '').toLowerCase().includes(query) ||
      (m.notes || '').toLowerCase().includes(query) ||
      (m.cafeteria || '').toLowerCase().includes(query) ||
      (m.author || '').toLowerCase().includes(query)
    );
  }

  if (sort === 'highest') {
    meals.sort((a, b) => b.averageRating - a.averageRating || b.ratingCount - a.ratingCount);
  } else if (sort === 'most_reviewed') {
    meals.sort((a, b) => b.commentCount - a.commentCount || b.ratingCount - a.ratingCount);
  } else {
    meals.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  return {
    meals,
    stats: {
      totalMeals,
      totalReviews,
      totalRatings: allRatings.length,
      overallAvgRating,
    },
  };
}

export class MealDataClient {
  constructor() {
    this.mode = 'detecting'; // 'firebase' | 'server' | 'browser'
    this.fb = null;
    this.cachedMeals = [];
    this.cachedBlockedCount = 0;
    this.listeners = new Set();
  }

  onUpdate(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  emitUpdate() {
    for (const cb of this.listeners) cb();
  }

  async init() {
    // 1. Prefer Shared Cloud Firestore when configured (works on GitHub Pages for all users!)
    if (isFirebaseConfigured()) {
      try {
        const [{ initializeApp }, firestoreMod] = await Promise.all([
          import('https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js'),
          import('https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js'),
        ]);
        const app = initializeApp(FIREBASE_CONFIG);
        const db = firestoreMod.getFirestore(app);
        this.fb = { db, ...firestoreMod };
        this.mode = 'firebase';

        // Real-time live listener for meals
        const mealsQuery = firestoreMod.query(
          firestoreMod.collection(db, 'meals'),
          firestoreMod.orderBy('createdAt', 'desc')
        );
        firestoreMod.onSnapshot(mealsQuery, (snapshot) => {
          this.cachedMeals = snapshot.docs.map((docSnap) => ({
            id: docSnap.id,
            ...docSnap.data(),
          }));
          this.emitUpdate();
        });

        // Real-time listener for blocked comment count
        const statsRef = firestoreMod.doc(db, 'meta', 'stats');
        firestoreMod.onSnapshot(statsRef, (snap) => {
          this.cachedBlockedCount = snap.exists() ? (snap.data().blockedCommentsCount || 0) : 0;
          this.emitUpdate();
        });

        return this.mode;
      } catch (err) {
        console.warn('Firebase init failed, checking local server:', err);
      }
    }

    // 2. Check if local Express server is running
    try {
      const res = await fetch('./api/health', { cache: 'no-store' });
      if (res.ok) {
        const info = await res.json();
        if (info?.ok) {
          this.mode = 'server';
          return this.mode;
        }
      }
    } catch {
      // Static host without Express server
    }

    // 3. Fallback: browser-local storage (static preview before Firebase is connected)
    this.mode = 'browser';
    return this.mode;
  }

  readLocalStore() {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch { /* ignore */ }
    return { meals: [], stats: { blockedCommentsCount: 0 } };
  }

  writeLocalStore(data) {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  }

  async listMeals(filters = {}) {
    if (this.mode === 'server') {
      const params = new URLSearchParams();
      if (filters.type && filters.type !== 'all') params.set('type', filters.type);
      if (filters.date) params.set('date', filters.date);
      if (filters.q?.trim()) params.set('q', filters.q.trim());
      if (filters.sort) params.set('sort', filters.sort);

      const res = await fetch(`./api/meals?${params.toString()}`);
      return await res.json();
    }

    if (this.mode === 'firebase') {
      const filtered = applyClientFilters(this.cachedMeals, filters);
      return {
        meals: filtered.meals,
        stats: {
          ...filtered.stats,
          blockedCommentsCount: this.cachedBlockedCount,
        },
      };
    }

    const store = this.readLocalStore();
    const filtered = applyClientFilters(store.meals || [], filters);
    return {
      meals: filtered.meals,
      stats: {
        ...filtered.stats,
        blockedCommentsCount: store.stats?.blockedCommentsCount || 0,
      },
    };
  }

  async incrementBlocked() {
    if (this.mode === 'firebase') {
      const { db, doc, setDoc, increment } = this.fb;
      const statsRef = doc(db, 'meta', 'stats');
      await setDoc(statsRef, { blockedCommentsCount: increment(1) }, { merge: true });
      return this.cachedBlockedCount + 1;
    }
    const store = this.readLocalStore();
    store.stats = store.stats || { blockedCommentsCount: 0 };
    store.stats.blockedCommentsCount += 1;
    this.writeLocalStore(store);
    return store.stats.blockedCommentsCount;
  }

  async createMeal({ mealType, title, date, cafeteria, notes, author, photoFile, initialRating }) {
    if (this.mode === 'server') {
      const formData = new FormData();
      formData.set('mealType', mealType);
      formData.set('title', title);
      formData.set('date', date || getTodayISO());
      formData.set('cafeteria', cafeteria || 'RSJ Dining Hall');
      formData.set('notes', notes || '');
      formData.set('author', author || 'RSJ Student');
      formData.set('photo', photoFile);
      if (initialRating >= 1 && initialRating <= 5) {
        formData.set('initialRating', String(initialRating));
      }
      const res = await fetch('./api/meals', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) return { ok: false, ...data };
      return { ok: true, meal: data.meal };
    }

    // Validate & moderate for Firebase / Browser modes
    const cleanTitle = String(title || '').trim();
    const cleanCafeteria = String(cafeteria || '').trim() || 'RSJ Dining Hall';
    const cleanNotes = String(notes || '').trim();
    const cleanAuthor = String(author || '').trim() || 'RSJ Student';

    if (!cleanTitle || cleanTitle.length < 2 || cleanTitle.length > 120) {
      return { ok: false, error: 'Meal title must be between 2 and 120 characters.' };
    }

    const mod = moderateText(`${cleanTitle} ${cleanNotes} ${cleanCafeteria} ${cleanAuthor}`);
    if (!mod.allowed) {
      const blockedCommentsCount = await this.incrementBlocked();
      return { ok: false, blocked: true, error: mod.reason, blockedCommentsCount };
    }

    const imageUrl = await compressImageToDataUrl(photoFile);
    const ratings = (Number.isInteger(initialRating) && initialRating >= 1 && initialRating <= 5)
      ? [initialRating]
      : [];

    const payload = {
      mealType,
      title: cleanTitle,
      date: date || getTodayISO(),
      cafeteria: cleanCafeteria.slice(0, 80),
      notes: cleanNotes.slice(0, 500),
      author: cleanAuthor.slice(0, 50),
      imageUrl,
      createdAt: new Date().toISOString(),
      ratings,
      comments: [],
    };

    if (this.mode === 'firebase') {
      const { db, collection, addDoc } = this.fb;
      const docRef = await addDoc(collection(db, 'meals'), payload);
      return { ok: true, meal: computeMealSummary({ id: docRef.id, ...payload }) };
    }

    const store = this.readLocalStore();
    const newMeal = { id: `meal-${Date.now().toString(36)}`, ...payload };
    store.meals.unshift(newMeal);
    this.writeLocalStore(store);
    return { ok: true, meal: computeMealSummary(newMeal) };
  }

  async rateMeal(mealId, stars) {
    if (this.mode === 'server') {
      const res = await fetch(`./api/meals/${encodeURIComponent(mealId)}/rate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stars }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, ...data };
      return { ok: true, meal: data.meal };
    }

    if (this.mode === 'firebase') {
      const { db, doc, runTransaction } = this.fb;
      const ref = doc(db, 'meals', mealId);
      const updated = await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('Meal not found.');
        const data = snap.data();
        const nextRatings = [...(data.ratings || []), stars];
        tx.update(ref, { ratings: nextRatings });
        return computeMealSummary({ id: mealId, ...data, ratings: nextRatings });
      });
      return { ok: true, meal: updated };
    }

    const store = this.readLocalStore();
    const meal = store.meals.find((m) => m.id === mealId);
    if (!meal) return { ok: false, error: 'Meal not found.' };
    meal.ratings.push(stars);
    this.writeLocalStore(store);
    return { ok: true, meal: computeMealSummary(meal) };
  }

  async addComment(mealId, { author, text, rating }) {
    if (this.mode === 'server') {
      const res = await fetch(`./api/meals/${encodeURIComponent(mealId)}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ author, text, rating }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, ...data };
      return { ok: true, ...data };
    }

    const cleanAuthor = String(author || '').trim().slice(0, 50) || 'RSJ Student';
    const cleanText = String(text || '').trim();
    const cleanRating = (Number.isInteger(rating) && rating >= 1 && rating <= 5) ? rating : null;

    if (!cleanText) return { ok: false, error: 'Please write a comment before posting.' };
    if (cleanText.length > 600) return { ok: false, error: 'Comment must be 600 characters or fewer.' };

    const textCheck = moderateText(cleanText);
    const authorCheck = moderateText(cleanAuthor);
    if (!textCheck.allowed || !authorCheck.allowed) {
      const blockedCommentsCount = await this.incrementBlocked();
      return {
        ok: false,
        blocked: true,
        error: textCheck.reason || authorCheck.reason,
        blockedCommentsCount,
      };
    }

    const comment = {
      id: `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      author: cleanAuthor,
      rating: cleanRating,
      text: cleanText,
      createdAt: new Date().toISOString(),
    };

    if (this.mode === 'firebase') {
      const { db, doc, runTransaction } = this.fb;
      const ref = doc(db, 'meals', mealId);
      const updated = await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('Meal not found.');
        const data = snap.data();
        const nextComments = [comment, ...(data.comments || [])];
        const nextRatings = cleanRating !== null
          ? [...(data.ratings || []), cleanRating]
          : (data.ratings || []);
        tx.update(ref, { comments: nextComments, ratings: nextRatings });
        return computeMealSummary({ id: mealId, ...data, comments: nextComments, ratings: nextRatings });
      });
      return { ok: true, comment, meal: updated };
    }

    const store = this.readLocalStore();
    const meal = store.meals.find((m) => m.id === mealId);
    if (!meal) return { ok: false, error: 'Meal not found.' };
    meal.comments.unshift(comment);
    if (cleanRating !== null) meal.ratings.push(cleanRating);
    this.writeLocalStore(store);
    return { ok: true, comment, meal: computeMealSummary(meal) };
  }

  async deleteMeal(mealId) {
    if (this.mode === 'server') {
      const res = await fetch(`./api/meals/${encodeURIComponent(mealId)}`, { method: 'DELETE' });
      return { ok: res.ok };
    }
    if (this.mode === 'firebase') {
      return { ok: false, error: 'Public meal deletion is disabled in shared school mode to protect student posts.' };
    }
    const store = this.readLocalStore();
    store.meals = store.meals.filter((m) => m.id !== mealId);
    this.writeLocalStore(store);
    return { ok: true };
  }

  async testModeration(text) {
    if (this.mode === 'server') {
      const res = await fetch('./api/moderate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      return await res.json();
    }
    return moderateText(text);
  }
}
