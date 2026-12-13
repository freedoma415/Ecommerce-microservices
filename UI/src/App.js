import React, { useState, useEffect, useCallback } from 'react';
import './App.css';

const GATEWAY_URL = 'http://localhost:8082';
const CATEGORY_STORAGE_KEY = 'sabina_item_categories';
const SESSION_TOKEN_KEY = 'sabina_auth_token';
const SESSION_USER_KEY = 'sabina_auth_user';
const ADMIN_USERS = ['fridom', 'admin'];

/**
 * Generate one consistent productId for a given product name
 * (e.g., "USB-C Charger" -> "usb-c-charger").
 */
function toConsistentProductId(name) {
  const slug = (name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return slug || `item-${Date.now()}`;
}

/**
 * Normalize a product name for case-insensitive matching across DB tables.
 */
function normalizeName(name) {
  return (name || '').trim().toLowerCase();
}

/**
 * Check if the signed-in user is an admin (either by username or JWT role claim).
 */
function checkIsAdmin(jwt, user) {
  const normalizedUser = normalizeName(user);
  try {
    const payload = JSON.parse(
      atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))
    );
    const role = String(payload.role || payload.roles || '').toUpperCase();
    if (role.includes('EMPLOYEE')) return false;
    if (role.includes('ADMIN')) return true;
  } catch {
    // Fall back to username check if JWT has no role claim
  }
  return ADMIN_USERS.includes(normalizedUser);
}

/**
 * Helper to persist item categories locally as a fallback
 * in case Product.java does not yet have a `category` column.
 */
function loadSavedCategories() {
  try {
    return JSON.parse(localStorage.getItem(CATEGORY_STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveCategoryLocally(productId, category) {
  try {
    const current = loadSavedCategories();
    current[productId] = category;
    localStorage.setItem(CATEGORY_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function loadSessionToken() {
  try {
    return sessionStorage.getItem(SESSION_TOKEN_KEY) || null;
  } catch {
    return null;
  }
}

function loadSessionUser() {
  try {
    return sessionStorage.getItem(SESSION_USER_KEY) || '';
  } catch {
    return '';
  }
}

export default function App() {
  // Authentication state (persisted in sessionStorage so browser Refresh stays logged in & re-syncs DB)
  const initialToken = loadSessionToken();
  const initialUser = loadSessionUser();

  const [token, setToken] = useState(initialToken);
  const [username, setUsername] = useState(initialUser || 'Fridom');
  const [password, setPassword] = useState('password123');
  const [signedInUser, setSignedInUser] = useState(initialUser);
  const [authError, setAuthError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isAdmin, setIsAdmin] = useState(
    initialToken ? checkIsAdmin(initialToken, initialUser) : false
  );
  const [adminEditMode, setAdminEditMode] = useState(false);

  // Catalog, Inventory (indexed by both productId and productName), and Sales state
  const [products, setProducts] = useState([]);
  const [inventoryById, setInventoryById] = useState({});
  const [inventoryByName, setInventoryByName] = useState({});
  const [salesMap, setSalesMap] = useState({});
  const [categoryMap, setCategoryMap] = useState(loadSavedCategories);
  const [isLoading, setIsLoading] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  // Add Item form state
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('Electronics');
  const [newPrice, setNewPrice] = useState('');
  const [newQty, setNewQty] = useState('');

  // Inline Edit state (Admin only)
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState('Electronics');
  const [editPrice, setEditPrice] = useState('');

  // Inline Delete confirmation state (Admin only, no window.confirm)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  // Filtering & Notifications
  const [filterCategory, setFilterCategory] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [lastAddedItem, setLastAddedItem] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, isError = false) => {
    setToast({ message, isError });
    setTimeout(() => {
      setToast((prev) => (prev && prev.message === message ? null : prev));
    }, 3500);
  }, []);

  const authHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    }),
    [token]
  );

  const handleSignOut = useCallback(() => {
    try {
      sessionStorage.removeItem(SESSION_TOKEN_KEY);
      sessionStorage.removeItem(SESSION_USER_KEY);
    } catch {
      // Ignore storage errors
    }
    setToken(null);
    setSignedInUser('');
    setIsAdmin(false);
    setAdminEditMode(false);
    setEditingId(null);
    setConfirmDeleteId(null);
    setLastAddedItem(null);
  }, []);

  /**
   * Fetch fresh products, inventory counts, and order history directly from the DB (no browser cache).
   */
  const loadShopData = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    try {
      const headers = {
        Authorization: `Bearer ${token}`,
        'Cache-Control': 'no-cache',
      };
      const fetchOpts = { headers, cache: 'no-store' };

      const [prodRes, invRes, ordRes] = await Promise.all([
        fetch(`${GATEWAY_URL}/api/products`, fetchOpts),
        fetch(`${GATEWAY_URL}/api/inventory/all`, fetchOpts),
        fetch(`${GATEWAY_URL}/api/orders`, fetchOpts).catch(() => null),
      ]);

      // If token expired after a restart, prompt to sign in again
      if (prodRes.status === 401 || invRes.status === 401) {
        showToast('Session expired. Please sign in again.', true);
        handleSignOut();
        return;
      }

      if (prodRes.ok) {
        const prodList = await prodRes.json();
        setProducts(Array.isArray(prodList) ? prodList : []);
      } else {
        showToast(`Could not load products (HTTP ${prodRes.status})`, true);
      }

      if (invRes.ok) {
        const invList = await invRes.json();
        const byId = {};
        const byName = {};
        if (Array.isArray(invList)) {
          invList.forEach((item) => {
            const record = {
              productId: item.productId,
              productName: item.productName || '',
              stock: Number(item.stock ?? 0),
              soldCount: Number(item.soldCount ?? 0),
              restockedCount: Number(item.restockedCount ?? 0),
            };
            if (item.productId) {
              byId[String(item.productId)] = record;
              byId[String(item.productId).toLowerCase()] = record;
            }
            const nameKey = normalizeName(item.productName);
            if (nameKey) {
              byName[nameKey] = record;
            }
          });
        }
        setInventoryById(byId);
        setInventoryByName(byName);
      } else {
        showToast(`Could not load inventory (HTTP ${invRes.status})`, true);
      }

      if (ordRes && ordRes.ok) {
        const ordList = await ordRes.json();
        const sMap = {};
        if (Array.isArray(ordList)) {
          ordList.forEach((order) => {
            const pNameKey = normalizeName(order.productName);
            if (!pNameKey) return;
            const qty = Number(order.quantity || 1);
            const total = Number(order.totalPrice || order.price || 0);
            if (!sMap[pNameKey]) {
              sMap[pNameKey] = { sold: 0, cash: 0 };
            }
            sMap[pNameKey].sold += qty;
            sMap[pNameKey].cash += total;
          });
        }
        setSalesMap(sMap);
      }

      setLastSyncedAt(new Date());
    } catch {
      showToast('Unable to reach API Gateway on http://localhost:8082', true);
    } finally {
      setIsLoading(false);
    }
  }, [token, showToast, handleSignOut]);

  // Auto-sync on login/refresh and whenever the browser tab regains focus
  useEffect(() => {
    if (!token) return;
    loadShopData();

    const handleFocus = () => loadShopData();
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [token, loadShopData]);

  /**
   * Look up a product's exact DB inventory record by productId, numeric id, slug, or productName.
   */
  const getInventoryRecord = useCallback(
    (product) => {
      if (!product) {
        return { stock: 0, soldCount: 0, restockedCount: 0 };
      }
      const candidates = [
        product.productId ? String(product.productId) : null,
        product.productId ? String(product.productId).toLowerCase() : null,
        product.id != null ? String(product.id) : null,
        product.name ? toConsistentProductId(product.name) : null,
      ].filter(Boolean);

      for (const key of candidates) {
        if (inventoryById[key]) {
          return inventoryById[key];
        }
      }

      const nameKey = normalizeName(product.name);
      if (nameKey && inventoryByName[nameKey]) {
        return inventoryByName[nameKey];
      }

      return { stock: 0, soldCount: 0, restockedCount: 0 };
    },
    [inventoryById, inventoryByName]
  );

  /**
   * Sign in via API Gateway -> Auth Service.
   */
  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    setIsLoggingIn(true);
    try {
      const trimmedUser = username.trim();
      const url = `${GATEWAY_URL}/auth/login?username=${encodeURIComponent(
        trimmedUser
      )}&password=${encodeURIComponent(password)}`;
      const res = await fetch(url, { method: 'POST', cache: 'no-store' });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        setAuthError(
          `Login failed (HTTP ${res.status})${errText ? `: ${errText}` : ''}`
        );
        return;
      }

      const jwt = (await res.text()).trim();
      if (!jwt) {
        setAuthError('Auth service returned an empty token.');
        return;
      }

      try {
        sessionStorage.setItem(SESSION_TOKEN_KEY, jwt);
        sessionStorage.setItem(SESSION_USER_KEY, trimmedUser);
      } catch {
        // Ignore storage errors
      }

      setSignedInUser(trimmedUser);
      setIsAdmin(checkIsAdmin(jwt, trimmedUser));
      setAdminEditMode(false);
      setToken(jwt);
    } catch (err) {
      setAuthError(
        `Cannot connect to API Gateway (${GATEWAY_URL}). Make sure ApiGateway and AuthService are running. (${err.message})`
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  /**
   * Add a new product manually and initialize its stock in InventoryService (Admin only),
   * then re-sync directly from the DB.
   */
  const handleAddItem = async (e) => {
    e.preventDefault();
    if (!isAdmin) {
      showToast('Only Admin can add new items.', true);
      return;
    }
    const trimmedName = newName.trim();
    const parsedPrice = parseFloat(newPrice);
    const parsedQty = parseInt(newQty, 10);

    if (!trimmedName || Number.isNaN(parsedPrice) || Number.isNaN(parsedQty)) {
      showToast('Please enter a valid name, price, and quantity.', true);
      return;
    }

    // If an item with the same name already exists, update its existing stock instead of creating a duplicate row
    const existingProduct = products.find(
      (p) => normalizeName(p.name) === normalizeName(trimmedName)
    );
    if (existingProduct) {
      const invRec = getInventoryRecord(existingProduct);
      const existingId =
        invRec.productId ||
        existingProduct.productId ||
        String(existingProduct.id);
      try {
        const invRes = await fetch(`${GATEWAY_URL}/api/inventory/add`, {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({
            productId: existingId,
            productName: existingProduct.name,
            quantity: parsedQty,
          }),
        });
        if (!invRes.ok) {
          showToast(`Failed to update stock (HTTP ${invRes.status})`, true);
          return;
        }
        setNewName('');
        setNewPrice('');
        setNewQty('');
        showToast(
          `Updated existing stock for "${existingProduct.name}" (+${parsedQty})`
        );
        await loadShopData();
      } catch {
        showToast('Error updating existing stock.', true);
      }
      return;
    }

    const generatedId = toConsistentProductId(trimmedName);

    try {
      const prodRes = await fetch(`${GATEWAY_URL}/api/products`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          productId: generatedId,
          name: trimmedName,
          category: newCategory,
          price: parsedPrice,
        }),
      });

      if (!prodRes.ok) {
        showToast(`Failed to add item (HTTP ${prodRes.status})`, true);
        return;
      }

      const created = await prodRes.json();
      const finalId = created.productId || String(created.id || generatedId);

      saveCategoryLocally(finalId, newCategory);
      setCategoryMap((prev) => ({ ...prev, [finalId]: newCategory }));

      // Always register the item in InventoryService (even if starting qty is 0) so DB tables stay aligned
      await fetch(`${GATEWAY_URL}/api/inventory/add`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          productId: finalId,
          productName: trimmedName,
          quantity: Math.max(0, parsedQty),
        }),
      });

      setLastAddedItem({
        productId: finalId,
        name: trimmedName,
        category: newCategory,
      });
      setNewName('');
      setNewPrice('');
      setNewQty('');
      showToast(`Added "${trimmedName}" (${parsedQty} in stock)`);
      await loadShopData();
    } catch {
      showToast('Error adding item. Check Product & Inventory services.', true);
    }
  };

  /**
   * Begin inline editing for a product row (Admin only).
   */
  const startEditing = (product) => {
    if (!isAdmin) return;
    const pid = product.productId || String(product.id);
    setEditingId(pid);
    setEditName(product.name || '');
    setEditCategory(product.category || categoryMap[pid] || 'Electronics');
    setEditPrice(String(product.price ?? 0));
    setConfirmDeleteId(null);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditName('');
    setEditPrice('');
  };

  /**
   * Save inline edits via PUT /api/products/{productId} (Admin only) and re-sync from DB.
   */
  const handleSaveEdit = async (product) => {
    if (!isAdmin) {
      showToast('Only Admin can edit items.', true);
      return;
    }
    const pid = product.productId || String(product.id);
    const invRec = getInventoryRecord(product);
    const parsedPrice = parseFloat(editPrice);
    if (!editName.trim() || Number.isNaN(parsedPrice)) {
      showToast('Enter a valid name and price.', true);
      return;
    }

    try {
      const res = await fetch(
        `${GATEWAY_URL}/api/products/${encodeURIComponent(pid)}`,
        {
          method: 'PUT',
          headers: authHeaders(),
          body: JSON.stringify({
            productId: pid,
            name: editName.trim(),
            category: editCategory,
            price: parsedPrice,
          }),
        }
      );

      if (!res.ok) {
        showToast(`Failed to update item (HTTP ${res.status})`, true);
        return;
      }

      saveCategoryLocally(pid, editCategory);
      setCategoryMap((prev) => ({ ...prev, [pid]: editCategory }));

      // Keep productName synced in InventoryService
      await fetch(`${GATEWAY_URL}/api/inventory/add`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          productId: invRec.productId || pid,
          productName: editName.trim(),
          quantity: 0,
        }),
      }).catch(() => {});

      setEditingId(null);
      showToast(`Updated "${editName.trim()}"`);
      await loadShopData();
    } catch {
      showToast('Error updating item.', true);
    }
  };

  /**
   * Record an in-person cash sale: deduct from InventoryService, log in OrderService,
   * then re-sync directly from MySQL so UI matches the DB exactly.
   */
  const handleCashSale = async (product, qty = 1) => {
    const invRec = getInventoryRecord(product);
    const pid = invRec.productId || product.productId || String(product.id);
    const currentStock = invRec.stock;

    if (currentStock < qty) {
      showToast(`Out of stock for "${product.name}"`, true);
      return;
    }

    try {
      const deductRes = await fetch(`${GATEWAY_URL}/api/inventory/deduct`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          productId: pid,
          productName: product.name,
          quantity: qty,
        }),
      });

      if (!deductRes.ok) {
        showToast(`Inventory error (HTTP ${deductRes.status})`, true);
        return;
      }

      const deducted = await deductRes.json();
      if (!deducted) {
        showToast('Not enough stock available in DB.', true);
        await loadShopData();
        return;
      }

      const saleAmount = Number(product.price || 0) * qty;
      const updatedStock = Math.max(0, currentStock - qty);

      // Record cash order in OrderService and wait so DB is updated before re-sync
      await fetch(`${GATEWAY_URL}/api/orders`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          productName: product.name,
          quantity: qty,
          totalStock: updatedStock,
          totalPrice: saleAmount,
          paymentMethod: 'CASH',
        }),
      }).catch(() => {});

      await loadShopData();
      showToast(
        `Sold -${qty} ${product.name} ($${saleAmount.toFixed(
          2
        )}) — Synced with DB`
      );
    } catch {
      showToast('Failed to record cash sale.', true);
    }
  };

  /**
   * Add stock to an existing item via InventoryService, then re-sync directly from MySQL.
   */
  const handleRestock = async (product, qty = 1) => {
    const invRec = getInventoryRecord(product);
    const pid = invRec.productId || product.productId || String(product.id);
    try {
      const res = await fetch(`${GATEWAY_URL}/api/inventory/add`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          productId: pid,
          productName: product.name,
          quantity: qty,
        }),
      });

      if (!res.ok) {
        showToast(`Restock failed (HTTP ${res.status})`, true);
        return;
      }

      await loadShopData();
      showToast(`Restocked +${qty} ${product.name} — Synced with DB`);
    } catch {
      showToast('Failed to restock item.', true);
    }
  };

  /**
   * Delete a single product via DELETE /api/products/{productId} (Admin only),
   * then re-sync directly from MySQL.
   */
  const handleDeleteProduct = async (product) => {
    if (!isAdmin) {
      showToast('Only Admin can remove items.', true);
      return;
    }
    const pid = product.productId || String(product.id);
    try {
      const res = await fetch(
        `${GATEWAY_URL}/api/products/${encodeURIComponent(pid)}`,
        {
          method: 'DELETE',
          headers: authHeaders(),
        }
      );

      if (!res.ok) {
        showToast(`Delete failed (HTTP ${res.status})`, true);
        return;
      }

      if (lastAddedItem && lastAddedItem.productId === pid) {
        setLastAddedItem(null);
      }
      setConfirmDeleteId(null);
      await loadShopData();
      showToast(`Removed "${product.name}"`);
    } catch {
      showToast('Error deleting item.', true);
    }
  };

  // Derived category & stock totals (strictly from live DB state)
  const getCategory = (product) => {
    const pid = product.productId || String(product.id);
    return product.category || categoryMap[pid] || 'Electronics';
  };

  const getStock = (product) => getInventoryRecord(product).stock;

  const electronicsProducts = products.filter(
    (p) => getCategory(p) === 'Electronics'
  );
  const cosmeticsProducts = products.filter(
    (p) => getCategory(p) === 'Cosmetics'
  );

  const allInStock = products.reduce((sum, p) => sum + getStock(p), 0);
  const electronicsInStock = electronicsProducts.reduce(
    (sum, p) => sum + getStock(p),
    0
  );
  const cosmeticsInStock = cosmeticsProducts.reduce(
    (sum, p) => sum + getStock(p),
    0
  );

  const filteredProducts = products.filter((p) => {
    const cat = getCategory(p);
    const matchesCat = filterCategory === 'All' || cat === filterCategory;
    const matchesSearch = (p.name || '')
      .toLowerCase()
      .includes(searchTerm.toLowerCase());
    return matchesCat && matchesSearch;
  });

  // Totals scoped to the currently active filter / search
  const activeInStock = filteredProducts.reduce(
    (sum, p) => sum + getStock(p),
    0
  );

  const activeSold = filteredProducts.reduce((sum, p) => {
    const pNameKey = normalizeName(p.name);
    const invStats = getInventoryRecord(p);
    const ordSold = salesMap[pNameKey]?.sold || 0;
    return sum + Math.max(invStats.soldCount, ordSold);
  }, 0);

  const activeCash = filteredProducts.reduce((sum, p) => {
    const pNameKey = normalizeName(p.name);
    return sum + (salesMap[pNameKey]?.cash || 0);
  }, 0);

  const scopeLabel = searchTerm.trim()
    ? `Filtered: "${searchTerm.trim()}"`
    : filterCategory;

  const lastAddedStock = lastAddedItem
    ? getInventoryRecord(lastAddedItem).stock
    : null;

  // =========================================================================
  // LOGIN VIEW
  // =========================================================================
  if (!token) {
    return (
      <div className="login-page">
        <form className="login-card" onSubmit={handleLogin}>
          <h1 className="login-title">Sabina Shop Inventory</h1>
          <p className="login-subtitle">
            Offline Electronics &amp; Cosmetics — Cash Counter
          </p>

          <div className="filter-group">
            <button
              type="button"
              className={`btn-filter ${
                ADMIN_USERS.includes(normalizeName(username)) ? 'active' : ''
              }`}
              onClick={() => {
                setUsername('Fridom');
                setPassword('password123');
                setAuthError('');
              }}
            >
              Admin
            </button>
            <button
              type="button"
              className={`btn-filter ${
                !ADMIN_USERS.includes(normalizeName(username)) ? 'active' : ''
              }`}
              onClick={() => {
                setUsername('employee');
                setPassword('emp123');
                setAuthError('');
              }}
            >
              Employee
            </button>
          </div>

          {authError && <div className="error-banner">{authError}</div>}

          <label className="field-label" htmlFor="username">
            Username
          </label>
          <input
            id="username"
            className="input"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />

          <label className="field-label" htmlFor="password">
            Password
          </label>
          <input
            id="password"
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <button
            type="submit"
            className="btn btn-primary btn-full"
            disabled={isLoggingIn}
          >
            {isLoggingIn ? 'Signing In...' : 'Sign In'}
          </button>
        </form>
      </div>
    );
  }

  // =========================================================================
  // MAIN INVENTORY LIST VIEW
  // =========================================================================
  return (
    <div className="shop-page">
      <div className="shop-container">
        {/* Header */}
        <header className="shop-header">
          <div>
            <h1 className="shop-title">Sabina Shop Inventory</h1>
            <p className="shop-subtitle">
              Signed in as <strong>{signedInUser}</strong>{' '}
              <span
                className={`badge ${
                  isAdmin ? 'badge-electronics' : 'badge-cosmetics'
                }`}
              >
                {isAdmin ? 'Admin' : 'Employee (Sell / Restock Only)'}
              </span>
              {lastSyncedAt && (
                <span> · DB Synced: {lastSyncedAt.toLocaleTimeString()}</span>
              )}
            </p>
          </div>

          <div className="header-actions">
            {toast && (
              <div
                className={`toast ${
                  toast.isError ? 'toast-error' : 'toast-success'
                }`}
              >
                {toast.message}
              </div>
            )}
            {isAdmin && (
              <button
                type="button"
                className={`btn ${
                  adminEditMode ? 'btn-danger-outline' : 'btn-secondary'
                }`}
                onClick={() => {
                  setAdminEditMode((prev) => !prev);
                  setEditingId(null);
                  setConfirmDeleteId(null);
                }}
              >
                {adminEditMode ? 'Lock Admin Edit' : 'Admin: Edit / Remove'}
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              onClick={loadShopData}
              disabled={isLoading}
            >
              {isLoading ? 'Syncing...' : 'Refresh DB'}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={handleSignOut}
            >
              Sign Out
            </button>
          </div>
        </header>

        {/* Summary Cards (Scoped to Active Category / Search) */}
        <section className="summary-grid">
          <div className="summary-card">
            <span className="summary-label">Items ({scopeLabel})</span>
            <strong className="summary-value">{filteredProducts.length}</strong>
          </div>
          <div className="summary-card">
            <span className="summary-label">In Stock ({scopeLabel})</span>
            <strong className="summary-value">{activeInStock}</strong>
            <span className="shop-subtitle">
              All: {allInStock} · Elec: {electronicsInStock} · Cosm:{' '}
              {cosmeticsInStock}
            </span>
          </div>
          <div className="summary-card">
            <span className="summary-label">Units Sold ({scopeLabel})</span>
            <strong className="summary-value">{activeSold}</strong>
          </div>
          <div className="summary-card">
            <span className="summary-label">Cash Sales ({scopeLabel})</span>
            <strong className="summary-value summary-cash">
              ${activeCash.toFixed(2)}
            </strong>
          </div>
          {lastAddedItem && (
            <div className="summary-card">
              <span className="summary-label">
                Last Added ({lastAddedItem.category})
              </span>
              <strong className="summary-value">{lastAddedStock}</strong>
              <span className="shop-subtitle">{lastAddedItem.name}</span>
            </div>
          )}
        </section>

        {/* Add New Item Form (Admin Only) */}
        {isAdmin && (
          <form className="add-form" onSubmit={handleAddItem}>
            <input
              className="input input-name"
              type="text"
              placeholder="Item name (e.g., USB-C Charger, Matte Lipstick)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
            />
            <select
              className="input"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
            >
              <option value="Electronics">Electronics</option>
              <option value="Cosmetics">Cosmetics</option>
            </select>
            <input
              className="input input-small"
              type="number"
              step="0.01"
              min="0"
              placeholder="Price ($)"
              value={newPrice}
              onChange={(e) => setNewPrice(e.target.value)}
              required
            />
            <input
              className="input input-small"
              type="number"
              min="0"
              placeholder="Qty"
              value={newQty}
              onChange={(e) => setNewQty(e.target.value)}
              required
            />
            <button type="submit" className="btn btn-primary">
              + Add Item
            </button>
          </form>
        )}

        {/* Filter & Search Toolbar */}
        <div className="toolbar">
          <div className="filter-group">
            {[
              { key: 'All', stock: allInStock },
              { key: 'Electronics', stock: electronicsInStock },
              { key: 'Cosmetics', stock: cosmeticsInStock },
            ].map(({ key, stock }) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterCategory(key)}
                className={`btn-filter ${
                  filterCategory === key ? 'active' : ''
                }`}
              >
                {key} ({stock})
              </button>
            ))}
          </div>

          <div className="toolbar-right">
            <input
              className="input input-search"
              type="text"
              placeholder="Search items..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        {/* Inventory Table */}
        <div className="table-wrapper">
          <table className="inventory-table">
            <thead>
              <tr>
                <th>Item Name</th>
                <th>Category</th>
                <th>Price</th>
                <th>In Stock</th>
                <th>Sold</th>
                <th>Restocked</th>
                <th>Cash Total</th>
                <th className="actions-col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan="8" className="empty-row">
                    {isAdmin
                      ? 'No items yet. Use the form above to add electronics or cosmetics manually.'
                      : 'No items in inventory yet. Ask an Admin to add items.'}
                  </td>
                </tr>
              ) : (
                filteredProducts.map((product) => {
                  const pid = product.productId || String(product.id);
                  const pNameKey = normalizeName(product.name);
                  const invStats = getInventoryRecord(product);
                  const stock = invStats.stock;
                  const saleInfo = salesMap[pNameKey] || { sold: 0, cash: 0 };
                  const displaySold = Math.max(
                    invStats.soldCount,
                    saleInfo.sold
                  );
                  const cat = getCategory(product);
                  const canAdminEdit = isAdmin && adminEditMode;
                  const isEditing = canAdminEdit && editingId === pid;
                  const isConfirmingDelete =
                    canAdminEdit && confirmDeleteId === pid;

                  return (
                    <tr key={pid}>
                      <td>
                        {isEditing ? (
                          <input
                            className="input input-inline"
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                          />
                        ) : (
                          <span className="item-name">{product.name}</span>
                        )}
                      </td>

                      <td>
                        {isEditing ? (
                          <select
                            className="input input-inline"
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value)}
                          >
                            <option value="Electronics">Electronics</option>
                            <option value="Cosmetics">Cosmetics</option>
                          </select>
                        ) : (
                          <span
                            className={`badge ${
                              cat === 'Cosmetics'
                                ? 'badge-cosmetics'
                                : 'badge-electronics'
                            }`}
                          >
                            {cat}
                          </span>
                        )}
                      </td>

                      <td>
                        {isEditing ? (
                          <input
                            className="input input-inline input-price-inline"
                            type="number"
                            step="0.01"
                            min="0"
                            value={editPrice}
                            onChange={(e) => setEditPrice(e.target.value)}
                          />
                        ) : (
                          `$${Number(product.price || 0).toFixed(2)}`
                        )}
                      </td>

                      <td>
                        <span
                          className={`stock-count ${
                            stock === 0
                              ? 'stock-out'
                              : stock <= 3
                              ? 'stock-low'
                              : 'stock-ok'
                          }`}
                        >
                          {stock}
                        </span>
                      </td>

                      <td>{displaySold}</td>
                      <td>{invStats.restockedCount}</td>
                      <td className="cash-cell">
                        ${saleInfo.cash.toFixed(2)}
                      </td>

                      <td>
                        <div
                          className="row-actions"
                          style={{ alignItems: 'center' }}
                        >
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm btn-success"
                                onClick={() => handleSaveEdit(product)}
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-secondary"
                                onClick={cancelEditing}
                              >
                                Cancel
                              </button>
                            </>
                          ) : isConfirmingDelete ? (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm btn-danger"
                                onClick={() => handleDeleteProduct(product)}
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-secondary"
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm btn-success"
                                onClick={() => handleCashSale(product, 1)}
                                disabled={stock <= 0}
                              >
                                - Sell (Cash)
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-info"
                                onClick={() => handleRestock(product, 1)}
                              >
                                + Restock
                              </button>
                              <span
                                className={`stock-count ${
                                  stock === 0
                                    ? 'stock-out'
                                    : stock <= 3
                                    ? 'stock-low'
                                    : 'stock-ok'
                                }`}
                                style={{
                                  padding: '4px 10px',
                                  borderRadius: '999px',
                                  backgroundColor: '#f3f4f6',
                                  fontSize: '0.82rem',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                In Stock: {stock}
                              </span>
                              {canAdminEdit && (
                                <>
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-secondary"
                                    onClick={() => startEditing(product)}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-danger-outline"
                                    onClick={() => setConfirmDeleteId(pid)}
                                  >
                                    Remove
                                  </button>
                                </>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}