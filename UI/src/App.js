import React, { useState, useEffect, useCallback } from 'react';

const imageMap = {
  'lap-mac-m4': 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=300&q=80',
  'lap-dell-xps': 'https://images.unsplash.com/photo-1593642632823-8f785ba67e45?w=300&q=80',
  'lap-hp-spec': 'https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?w=300&q=80',
  'test-mac-01': 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=300&q=80',
  'book-atomic': 'https://images.unsplash.com/photo-1589829085413-56de8ae18c73?w=300&q=80',
  'book-dune': 'https://images.unsplash.com/photo-1541963463532-d68292c34b19?w=300&q=80',
  'book-project': 'https://images.unsplash.com/photo-1614113489855-66422ad300a4?w=300&q=80',
  'phone-ip16': 'https://images.unsplash.com/photo-1605236453806-6ff36851218e?w=300&q=80',
  'phone-s24': 'https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?w=300&q=80',
  'phone-pix9': 'https://images.unsplash.com/photo-1598327105666-5b89351cb315?w=300&q=80'
};

export default function App() {
  // Auth State
  const [token, setToken] = useState(null);
  const [loginUser, setLoginUser] = useState('Fridom');
  const [loginPass, setLoginPass] = useState('password123');

  // App State
  const [products, setProducts] = useState([]);
  const [inventory, setInventory] = useState([]); 
  const [cartItems, setCartItems] = useState([]);
  const [currentView, setCurrentView] = useState('login'); 
  
  // Checkout State
  const [buyerName, setBuyerName] = useState('Fridom'); 
  const [cardNumber, setCardNumber] = useState('');
  
  // UI State
  const [isProcessing, setIsProcessing] = useState(false);
  const [notification, setNotification] = useState(null);

  // Admin Restock State
  const [restockId, setRestockId] = useState('');
  const [restockQty, setRestockQty] = useState(5);

  // 🚨 ALL traffic routes through API Gateway!
  const INVENTORY_SERVICE_URL = 'http://localhost:8082';
  const ORDER_SERVICE_URL = 'http://localhost:8082';
  const AUTH_SERVICE_URL = 'http://localhost:8082';

  const showMessage = (msg, type = 'info') => {
    setNotification({ text: msg, type });
    setTimeout(() => setNotification(null), 6000); 
  };

  const getStockForProduct = (productId) => {
    const item = inventory.find(i => i.productId === productId);
    return item ? item.stock : 0;
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setIsProcessing(true);
    setNotification(null);

    try {
      const response = await fetch(`${AUTH_SERVICE_URL}/auth/login?username=${loginUser}&password=${loginPass}`, { method: 'POST' });
      if (!response.ok) throw new Error("Invalid username or password");
      
      const jwtToken = await response.text();
      setToken(jwtToken); 
      setCurrentView('shop'); 
    } catch (error) {
      showMessage(error.message, 'error');
    }
    setIsProcessing(false);
  };

  // 🚨 Wrapped in useCallback to prevent infinite rendering loops
  const fetchInventory = useCallback(async () => {
    if (!token) return; 
    try {
      const response = await fetch(`${INVENTORY_SERVICE_URL}/api/inventory/all`, {
        headers: {
          'Authorization': `Bearer ${token}` // ✅ Added Auth Header
        }
      });
      if (response.ok) {
        const data = await response.json();
        setInventory(data);
      } else {
        showMessage(`Server Error: ${response.status}`, 'error');
      }
    } catch (error) {
      console.error("Error fetching inventory:", error);
      showMessage(`Network Error: ${error.message}`, 'error'); 
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;

    // Fetch Products
    fetch(`${ORDER_SERVICE_URL}/api/products`, {
      headers: { 'Authorization': `Bearer ${token}` }
    })
      .then(res => res.ok ? res.json() : Promise.reject(`Gateway status: ${res.status}`))
      .then(data => setProducts(data))
      .catch(err => showMessage(err.toString(), 'error'));

    // Fetch Inventory
    fetchInventory();
  }, [token, fetchInventory]); // ✅ Added fetchInventory to the array safely!

  const handleAddToCart = (product) => {
    const currentStock = getStockForProduct(product.productId);
    
    setCartItems(prevCart => {
      const existingItem = prevCart.find(item => item.productId === product.productId);
      const quantityInCart = existingItem ? existingItem.quantity : 0;

      if (quantityInCart >= currentStock) {
        showMessage(`Cannot add more ${product.name}. Only ${currentStock} in stock!`, 'error');
        return prevCart;
      }

      if (existingItem) {
        return prevCart.map(item => item.productId === product.productId ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [...prevCart, { ...product, quantity: 1 }];
    });
  };

  const handleRemoveFromCart = (productId) => setCartItems(prevCart => prevCart.filter(item => item.productId !== productId));

  const handleRestock = async () => {
    if (!restockId) return showMessage("Please enter a Product ID to restock.", "error");

    try {
      const res = await fetch(`${INVENTORY_SERVICE_URL}/api/inventory/add`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}` // ✅ Added Auth Header
        },
        body: JSON.stringify({ productId: restockId, quantity: parseInt(restockQty) })
      });

      if (res.ok) {
        showMessage(`✅ Successfully added ${restockQty} to ${restockId}!`, 'success');
        fetchInventory(); 
      } else {
        showMessage(`Failed to add stock. Server returned: ${res.status}`, 'error');
      }
    } catch (e) {
      showMessage(`Fetch failed: ${e.message}`, 'error'); 
    }
  };

  const submitOrder = async (e) => {
    e.preventDefault(); 
    if (cartItems.length === 0) return showMessage("Cart is empty!", "error");
    if (!buyerName || !cardNumber) return showMessage("Please fill out all payment details!", "error");

    setIsProcessing(true);
    let allSuccessful = true;

    for (const item of cartItems) {
      const orderId = "ORD-" + Date.now() + "-" + item.productId;

      try {
        // --- STEP 1 - Deduct from Inventory Service ---
        const invResponse = await fetch(`${INVENTORY_SERVICE_URL}/api/inventory/deduct`, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}` // ✅ Added Auth Header
          },
          body: JSON.stringify({ productId: item.productId, quantity: item.quantity })
        });
        
        const isDeducted = await invResponse.json();
        if (!isDeducted) {
          showMessage(`🚫 OUT OF STOCK: Not enough inventory for ${item.name}!`, 'error');
          allSuccessful = false;
          continue; 
        }

        // --- STEP 2 - Send Order to Order Service ---
        const orderResponse = await fetch(`${ORDER_SERVICE_URL}/api/orders`, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}` 
          },
          body: JSON.stringify({
            orderId: orderId,
            productId: item.productId,
            quantity: item.quantity,
            buyerName: buyerName,
            cardNumber: cardNumber
          })
        });

        const initialStatus = await orderResponse.text();

        if (initialStatus === 'INVENTORY_ERROR') {
          showMessage(`⚠️ ERROR: Order service rejected ${item.name}.`, 'error');
          allSuccessful = false;
          continue; 
        }

        // --- STEP 3 - Poll for Payment Status ---
        const finalStatus = await new Promise((resolve, reject) => {
          const pollStatus = setInterval(async () => {
            try {
              const response = await fetch(`${ORDER_SERVICE_URL}/api/orders/status/${orderId}`, {
                headers: { 'Authorization': `Bearer ${token}` } 
              });
              const status = await response.text();

              if (status === 'SUCCESS' || status === 'FAILED') {
                clearInterval(pollStatus); 
                resolve(status);
              }
            } catch (err) {
              clearInterval(pollStatus);
              reject(err);
            }
          }, 1000); 
        });

        if (finalStatus === 'FAILED') {
          showMessage(`❌ FAILED: Card declined for ${item.name}. Order canceled.`, 'error');
          allSuccessful = false;
          
          // --- ROLLBACK - Add the stock back if payment failed! ---
          await fetch(`${INVENTORY_SERVICE_URL}/api/inventory/add`, {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}` // ✅ Added Auth Header
            },
            body: JSON.stringify({ productId: item.productId, quantity: item.quantity })
          });
        } else {
          showMessage(`✅ SUCCESS: Payment cleared for ${item.name}!`, 'success');
        }

      } catch (error) {
        console.error("Checkout failed:", error);
        showMessage(`Network error processing ${item.name}.`, 'error');
        allSuccessful = false;
      }
    }

    fetchInventory();
    setIsProcessing(false);
    
    if (allSuccessful) {
      setCartItems([]);
      setCardNumber('');
      setCurrentView('shop');
    }
  };

  const cartTotal = cartItems.reduce((total, item) => total + (item.price * item.quantity), 0);

  if (currentView === 'login') {
    return (
      <div style={{ padding: '40px', fontFamily: 'system-ui, sans-serif', maxWidth: '400px', margin: '100px auto', border: '1px solid #e5e7eb', borderRadius: '12px', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}>
        <h1 style={{ textAlign: 'center', marginBottom: '20px', color: '#111827' }}>Secure Login</h1>
        
        {notification && (
          <div style={{ padding: '10px', marginBottom: '15px', borderRadius: '6px', backgroundColor: notification.type === 'error' ? '#fee2e2' : '#d1fae5', color: notification.type === 'error' ? '#991b1b' : '#065f46', textAlign: 'center' }}>
            {notification.text}
          </div>
        )}

        <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          <div>
            <label style={{ fontWeight: 'bold', color: '#374151' }}>Username</label>
            <input type="text" value={loginUser} onChange={(e) => setLoginUser(e.target.value)} required style={{ width: '100%', padding: '10px', marginTop: '5px', borderRadius: '6px', border: '1px solid #d1d5db' }} />
          </div>
          <div>
            <label style={{ fontWeight: 'bold', color: '#374151' }}>Password</label>
            <input type="password" value={loginPass} onChange={(e) => setLoginPass(e.target.value)} required style={{ width: '100%', padding: '10px', marginTop: '5px', borderRadius: '6px', border: '1px solid #d1d5db' }} />
          </div>
          <button type="submit" disabled={isProcessing} style={{ padding: '12px', backgroundColor: '#2563eb', color: 'white', fontWeight: 'bold', border: 'none', borderRadius: '6px', cursor: 'pointer', transition: 'background 0.2s' }}>
            {isProcessing ? 'Authenticating...' : 'Log In'}
          </button>
        </form>
      </div>
    );
  }

  if (currentView === 'shop') {
    return (
      <div style={{ padding: '20px', fontFamily: 'system-ui, sans-serif', maxWidth: '1200px', margin: '0 auto' }}>
        
        {notification && (
          <div style={{ position: 'fixed', top: '20px', left: '50%', transform: 'translateX(-50%)', zIndex: 1000, padding: '15px 25px', borderRadius: '8px', boxShadow: '0 4px 6px rgba(0,0,0,0.1)', backgroundColor: notification.type === 'error' ? '#ef4444' : '#10b981', color: 'white', fontWeight: 'bold' }}>
            {notification.text}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h1 style={{ color: '#111827' }}>Tech & Books Store</h1>
          <button onClick={() => { setToken(null); setCurrentView('login'); }} style={{ padding: '8px 16px', backgroundColor: '#f3f4f6', color: '#374151', border: '1px solid #d1d5db', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}>Logout</button>
        </div>

        <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', padding: '15px', borderRadius: '8px', marginBottom: '30px', display: 'flex', gap: '15px', alignItems: 'center' }}>
          <strong style={{ color: '#475569' }}>🛠️ Admin Restock:</strong>
          <input type="text" placeholder="Product ID" value={restockId} onChange={(e) => setRestockId(e.target.value)} style={{ padding: '8px', borderRadius: '4px', border: '1px solid #cbd5e1' }} />
          <input type="number" min="1" value={restockQty} onChange={(e) => setRestockQty(e.target.value)} style={{ padding: '8px', width: '80px', borderRadius: '4px', border: '1px solid #cbd5e1' }} />
          <button onClick={handleRestock} style={{ padding: '8px 16px', backgroundColor: '#3b82f6', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}>Add Stock</button>
        </div>
        
        <div style={{ display: 'flex', gap: '30px' }}>
          <div style={{ flex: 2 }}>
            {products.length === 0 ? (
              <p style={{ color: '#6b7280' }}>Loading products...</p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '24px' }}>
                {products.map(product => {
                  const currentStock = getStockForProduct(product.productId);
                  const isOutOfStock = currentStock === 0;

                  return (
                    <div key={product.productId} style={{ border: '1px solid #e5e7eb', borderRadius: '12px', overflow: 'hidden', backgroundColor: 'white', display: 'flex', flexDirection: 'column' }}>
                      <img src={imageMap[product.productId] || 'https://placehold.co/300x200?text=No+Image'} alt={product.name} style={{ width: '100%', height: '200px', objectFit: 'cover' }} />
                      <div style={{ padding: '20px', flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
                        <h3 style={{ margin: '0 0 10px 0', color: '#1f2937' }}>{product.name}</h3>
                        <p style={{ margin: '0 0 5px 0', color: '#4b5563', fontSize: '1.1rem' }}>${product.price.toFixed(2)}</p>
                        
                        <p style={{ margin: '0 0 15px 0', fontWeight: 'bold', color: isOutOfStock ? '#ef4444' : '#10b981' }}>
                          {isOutOfStock ? 'Sold Out' : `${currentStock} in stock`}
                        </p>

                        <button 
                          onClick={() => handleAddToCart(product)} 
                          disabled={isOutOfStock}
                          style={{ 
                            marginTop: 'auto', 
                            width: '100%', 
                            padding: '12px', 
                            backgroundColor: isOutOfStock ? '#d1d5db' : '#22c55e',
                            color: 'white',
                            border: 'none',
                            borderRadius: '8px',
                            cursor: isOutOfStock ? 'not-allowed' : 'pointer',
                            fontWeight: 'bold',
                            transition: 'background 0.2s'
                          }}>
                          {isOutOfStock ? 'Out of Stock' : 'Add to Cart'}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div style={{ flex: 1, minWidth: '300px' }}>
            <div style={{ backgroundColor: '#f9fafb', padding: '24px', borderRadius: '12px', border: '1px solid #e5e7eb', position: 'sticky', top: '20px' }}>
              <h2 style={{ marginTop: 0, color: '#111827' }}>Your Cart</h2>
              {cartItems.length === 0 ? <p style={{ color: '#6b7280' }}>Cart is empty</p> : (
                <div>
                  {cartItems.map(item => (
                    <div key={item.productId} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '15px', borderBottom: '1px solid #e5e7eb', paddingBottom: '10px' }}>
                      <div>
                        <strong style={{ color: '#374151' }}>{item.name}</strong> <br/>
                        <small style={{ color: '#6b7280' }}>Qty: {item.quantity}</small>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <span style={{ fontWeight: 'bold', color: '#111827' }}>${(item.price * item.quantity).toFixed(2)}</span><br/>
                        <button onClick={() => handleRemoveFromCart(item.productId)} style={{ background: 'none', border: 'none', color: '#ef4444', fontSize: '0.875rem', cursor: 'pointer', padding: 0, marginTop: '4px' }}>Remove</button>
                      </div>
                    </div>
                  ))}
                  <h3 style={{ borderTop: '2px solid #e5e7eb', paddingTop: '15px', color: '#111827', display: 'flex', justifyContent: 'space-between' }}>
                    <span>Total:</span> <span>${cartTotal.toFixed(2)}</span>
                  </h3>
                  <button onClick={() => setCurrentView('checkout')} style={{ width: '100%', padding: '16px', backgroundColor: '#2563eb', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '1.1rem', fontWeight: 'bold', marginTop: '10px' }}>Proceed to Checkout</button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: '40px', fontFamily: 'system-ui, sans-serif', maxWidth: '600px', margin: '0 auto' }}>
      
      {notification && (
        <div style={{ position: 'fixed', top: '20px', left: '50%', transform: 'translateX(-50%)', zIndex: 1000, padding: '15px 25px', borderRadius: '8px', boxShadow: '0 4px 6px rgba(0,0,0,0.1)', backgroundColor: notification.type === 'error' ? '#ef4444' : '#10b981', color: 'white', fontWeight: 'bold' }}>
          {notification.text}
        </div>
      )}

      <h1 style={{ color: '#111827' }}>Secure Checkout</h1>
      <button onClick={() => setCurrentView('shop')} disabled={isProcessing} style={{ marginBottom: '24px', padding: '10px 16px', backgroundColor: 'transparent', border: '1px solid #d1d5db', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}>← Back to Shop</button>

      <div style={{ backgroundColor: '#f9fafb', border: '1px solid #e5e7eb', padding: '24px', borderRadius: '12px', marginBottom: '24px' }}>
        <h3 style={{ marginTop: 0, color: '#374151' }}>Order Summary ({cartItems.length} items)</h3>
        <h2 style={{ color: '#059669', marginBottom: 0 }}>Total to Pay: ${cartTotal.toFixed(2)}</h2>
      </div>

      <form onSubmit={submitOrder} style={{ display: 'flex', flexDirection: 'column', gap: '20px', backgroundColor: 'white', padding: '30px', borderRadius: '12px', border: '1px solid #e5e7eb', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)' }}>
        <div>
          <label style={{ fontWeight: 'bold', color: '#374151', display: 'block', marginBottom: '8px' }}>Full Name</label>
          <input type="text" value={buyerName} onChange={(e) => setBuyerName(e.target.value)} disabled={isProcessing} required style={{ width: '100%', padding: '12px', borderRadius: '6px', border: '1px solid #d1d5db', boxSizing: 'border-box' }} />
        </div>
        <div>
          <label style={{ fontWeight: 'bold', color: '#374151', display: 'block', marginBottom: '8px' }}>Credit Card <span style={{ fontWeight: 'normal', color: '#6b7280' }}>(Try 1111222233334444)</span></label>
          <input type="text" value={cardNumber} onChange={(e) => setCardNumber(e.target.value.replace(/\D/g, ''))} maxLength="16" disabled={isProcessing} required style={{ width: '100%', padding: '12px', borderRadius: '6px', border: '1px solid #d1d5db', boxSizing: 'border-box' }} />
        </div>
        <button type="submit" disabled={isProcessing} style={{ padding: '16px', backgroundColor: isProcessing ? '#9ca3af' : '#111827', color: 'white', fontSize: '1.1rem', fontWeight: 'bold', border: 'none', borderRadius: '8px', cursor: isProcessing ? 'not-allowed' : 'pointer', marginTop: '10px' }}>
          {isProcessing ? 'Processing Order securely...' : 'Pay Now'}
        </button>
      </form>
    </div>
  );
}