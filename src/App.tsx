/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { Check } from 'lucide-react';
import { AccountView } from './components/AccountView';
import { AdminView } from './components/AdminView';
import { CartDrawer } from './components/CartDrawer';
import { CatalogSection } from './components/CatalogSection';
import { CustomRequestView } from './components/CustomRequestView';
import { Footer } from './components/Footer';
import { HeroSection } from './components/HeroSection';
import { HomeOverview } from './components/HomeOverview';
import { Navbar } from './components/Navbar';
import { OrdersView } from './components/OrdersView';
import { ProductDetailModal } from './components/ProductDetailModal';
import { ShippingSection } from './components/ShippingSection';
import { DEFAULT_CATALOG, PROTECTOR_SURCHARGE_MXN } from './data/catalog';
import { auth, googleProvider } from './lib/firebase';
import {
  approveCustomRequestUser,
  cancelCustomRequestUser,
  cancelUserOrder,
  checkIsAdmin,
  createCustomRequest,
  createOrderAtomic,
  ensureUserDocuments,
  fetchPublicProducts,
  fetchUserCart,
  fetchUserCustomRequests,
  fetchUserOrders,
  fetchUserPrivateInfo,
  fetchUserWishlist,
  removeCartItemRemote,
  saveUserPrivateInfo,
  toggleWishlistRemote,
  upsertCartItemRemote,
  type CreateCustomRequestInput,
} from './lib/firestoreService';
import {
  BLUEPRINT_LIMITS,
  type ActiveTab,
  type CartItem,
  type CustomRequest,
  type Order,
  type PaymentMethod,
  type Product,
  type ProductVariant,
  type ShippingAddress,
  type ShippingMethod,
  type ShippingZone,
} from './types/store';

const LOCAL_CART_KEY = 'daniels_toys_cart_v1';
const LOCAL_WISHLIST_KEY = 'daniels_toys_wishlist_v1';

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const TAB_TO_HASH: Record<ActiveTab, string> = {
  tienda: '#inicio',
  catalogo: '#catalogo',
  encargos: '#encargos',
  envios: '#envios',
  pedidos: '#pedidos',
  cuenta: '#cuenta',
  admin: '#admin',
};

function readTabFromHash(): ActiveTab {
  const raw = window.location.hash.replace(/^#/, '').toLowerCase();
  if (
    raw === 'catalogo' ||
    raw === 'encargos' ||
    raw === 'envios' ||
    raw === 'pedidos' ||
    raw === 'cuenta' ||
    raw === 'admin'
  ) {
    return raw;
  }
  return 'tienda';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => readTabFromHash());
  const [catalogFavOnly, setCatalogFavOnly] = useState(false);
  const [customRequestPrefill, setCustomRequestPrefill] = useState('');

  // Catalog state
  const [products, setProducts] = useState<Product[]>(DEFAULT_CATALOG);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  // Auth & profile state
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authResolved, setAuthResolved] = useState(false);
  const [savedAddress, setSavedAddress] = useState<ShippingAddress | null>(null);

  // Cart & wishlist state (persisted locally for guests, synced to Firestore when signed in)
  const [cart, setCart] = useState<CartItem[]>(() => readLocalJson<CartItem[]>(LOCAL_CART_KEY, []));
  const [wishlist, setWishlist] = useState<string[]>(() =>
    readLocalJson<string[]>(LOCAL_WISHLIST_KEY, []),
  );
  const [cartOpen, setCartOpen] = useState(false);

  // Shipping selection shared across calculator and checkout drawer
  const [shippingZone, setShippingZone] = useState<ShippingZone>('cdmx');
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>('estandar');

  // Orders state
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  // Custom figure requests ("bajo pedido") state
  const [customRequests, setCustomRequests] = useState<CustomRequest[]>([]);
  const [customRequestsLoading, setCustomRequestsLoading] = useState(false);

  // Subtle toast notification
  const [toast, setToast] = useState<string | null>(null);
  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2400);
  }, []);

  // Load public catalog once on boot
  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const res = await fetchPublicProducts();
      setProducts(res.products);
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  // Keep guest cart/wishlist in localStorage
  useEffect(() => {
    if (!user) {
      try {
        window.localStorage.setItem(LOCAL_CART_KEY, JSON.stringify(cart));
      } catch {
        // ignore storage quota errors
      }
    }
  }, [cart, user]);

  useEffect(() => {
    if (!user) {
      try {
        window.localStorage.setItem(LOCAL_WISHLIST_KEY, JSON.stringify(wishlist));
      } catch {
        // ignore storage quota errors
      }
    }
  }, [wishlist, user]);

  const loadOrders = useCallback(async (uid: string) => {
    setOrdersLoading(true);
    try {
      const list = await fetchUserOrders(uid);
      setOrders(list);
    } catch {
      setOrders([]);
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  const loadCustomRequests = useCallback(async (uid: string) => {
    setCustomRequestsLoading(true);
    try {
      const list = await fetchUserCustomRequests(uid);
      setCustomRequests(list);
    } catch {
      setCustomRequests([]);
    } finally {
      setCustomRequestsLoading(false);
    }
  }, []);

  // Firebase Auth listener + one-time user data hydration (quota efficient)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setIsAdmin(false);
        setAuthResolved(true);
        setSavedAddress(null);
        setOrders([]);
        setCustomRequests([]);
        if (readTabFromHash() === 'admin') {
          setActiveTab('tienda');
          window.history.replaceState(null, '', '#inicio');
        }
        return;
      }

      try {
        await ensureUserDocuments(nextUser);
        const [
          adminFlag,
          privateInfo,
          remoteCart,
          remoteWishlist,
          remoteOrders,
          remoteRequests,
        ] = await Promise.all([
          checkIsAdmin(nextUser),
          fetchUserPrivateInfo(nextUser.uid),
          fetchUserCart(nextUser.uid),
          fetchUserWishlist(nextUser.uid),
          fetchUserOrders(nextUser.uid),
          fetchUserCustomRequests(nextUser.uid),
        ]);

        setIsAdmin(adminFlag);
        setAuthResolved(true);
        if (!adminFlag && readTabFromHash() === 'admin') {
          setActiveTab('tienda');
          window.history.replaceState(null, '', '#inicio');
        }
        setSavedAddress(privateInfo);
        setOrders(remoteOrders);
        setCustomRequests(remoteRequests);

        // Merge any guest cart items into remote cart once on login
        const guestCart = readLocalJson<CartItem[]>(LOCAL_CART_KEY, []);
        if (guestCart.length > 0) {
          const mergedMap = new Map<string, CartItem>();
          remoteCart.forEach((it) => mergedMap.set(it.id, it));
          for (const g of guestCart) {
            const existing = mergedMap.get(g.id);
            const mergedItem: CartItem = existing
              ? {
                  ...existing,
                  quantity: Math.min(BLUEPRINT_LIMITS.maxCartQty, existing.quantity + g.quantity),
                }
              : g;
            mergedMap.set(g.id, mergedItem);
            await upsertCartItemRemote(nextUser.uid, mergedItem);
          }
          window.localStorage.removeItem(LOCAL_CART_KEY);
          setCart(Array.from(mergedMap.values()));
        } else {
          setCart(remoteCart);
        }

        // Merge guest wishlist
        const guestWish = readLocalJson<string[]>(LOCAL_WISHLIST_KEY, []);
        if (guestWish.length > 0) {
          const mergedSet = new Set<string>([...remoteWishlist, ...guestWish]);
          for (const pid of guestWish) {
            if (!remoteWishlist.includes(pid)) {
              await toggleWishlistRemote(nextUser.uid, pid, true);
            }
          }
          window.localStorage.removeItem(LOCAL_WISHLIST_KEY);
          setWishlist(Array.from(mergedSet));
        } else {
          setWishlist(remoteWishlist);
        }
      } catch (err) {
        console.error('Error sincronizando cuenta:', err);
      }
    });

    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSignIn = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
    showToast('Sesión iniciada con Google');
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    await signOut(auth);
    setCart([]);
    setWishlist([]);
    setActiveTab('tienda');
    showToast('Sesión cerrada');
  }, [showToast]);

  const navigate = useCallback(
    (tab: ActiveTab, favOnly = false) => {
      const target: ActiveTab = tab === 'admin' && !isAdmin ? 'tienda' : tab;
      setCatalogFavOnly(favOnly);
      setActiveTab(target);
      const nextHash = TAB_TO_HASH[target];
      if (window.location.hash !== nextHash) {
        window.history.pushState(null, '', nextHash);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [isAdmin],
  );

  useEffect(() => {
    const onHashChange = () => {
      const next = readTabFromHash();
      setCatalogFavOnly(false);
      if (next === 'admin' && !isAdmin) {
        setActiveTab('tienda');
        window.history.replaceState(null, '', '#inicio');
      } else {
        setActiveTab(next);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [isAdmin]);

  useEffect(() => {
    if (activeTab === 'admin' && authResolved && !isAdmin) {
      setActiveTab('tienda');
      window.history.replaceState(null, '', '#inicio');
    }
  }, [activeTab, authResolved, isAdmin]);

  const handleAddToCart = useCallback(
    (product: Product, variant: ProductVariant = 'estandar', quantity = 1) => {
      if (product.stock <= 0) return;
      const itemId = `${product.id}__${variant}`;
      const unitPrice =
        product.priceMxn + (variant === 'protector' ? PROTECTOR_SURCHARGE_MXN : 0);

      const existing = cart.find((it) => it.id === itemId);
      const nextQty = Math.min(
        Math.min(product.stock, BLUEPRINT_LIMITS.maxCartQty),
        (existing?.quantity ?? 0) + quantity,
      );
      const updatedItem: CartItem = {
        id: itemId,
        productId: product.id,
        name: product.name,
        variant,
        quantity: Math.max(1, nextQty),
        unitPriceMxn: unitPrice,
        imageUrl: product.imageUrl,
      };

      setCart((prev) =>
        prev.some((it) => it.id === itemId)
          ? prev.map((it) => (it.id === itemId ? updatedItem : it))
          : [...prev, updatedItem],
      );

      if (user) {
        void upsertCartItemRemote(user.uid, updatedItem);
      }
      showToast(`Agregada al carrito: ${product.name}`);
    },
    [cart, user, showToast],
  );

  const handleUpdateCartQty = useCallback(
    (itemId: string, nextQty: number) => {
      if (nextQty <= 0) {
        setCart((prev) => prev.filter((it) => it.id !== itemId));
        if (user) void removeCartItemRemote(user.uid, itemId);
        return;
      }
      const clamped = Math.min(BLUEPRINT_LIMITS.maxCartQty, nextQty);
      const target = cart.find((it) => it.id === itemId);
      if (!target) return;
      const updated: CartItem = { ...target, quantity: clamped };

      setCart((prev) => prev.map((it) => (it.id === itemId ? updated : it)));
      if (user) {
        void upsertCartItemRemote(user.uid, updated);
      }
    },
    [cart, user],
  );

  const handleRemoveCartItem = useCallback(
    (itemId: string) => {
      setCart((prev) => prev.filter((it) => it.id !== itemId));
      if (user) void removeCartItemRemote(user.uid, itemId);
    },
    [user],
  );

  const handleToggleWishlist = useCallback(
    (productId: string) => {
      const exists = wishlist.includes(productId);
      setWishlist((prev) =>
        exists ? prev.filter((id) => id !== productId) : [...prev, productId],
      );
      if (user) {
        void toggleWishlistRemote(user.uid, productId, !exists);
      }
      showToast(exists ? 'Quitada de favoritos' : 'Guardada en favoritos');
    },
    [wishlist, user, showToast],
  );

  const handleSubmitOrder = useCallback(
    async (payload: {
      subtotalMxn: number;
      shippingCostMxn: number;
      discountMxn: number;
      totalMxn: number;
      couponCode: string;
      shippingMethod: ShippingMethod;
      shippingZone: ShippingZone;
      paymentMethod: PaymentMethod;
      recipientName: string;
      phone: string;
      address: string;
      city: string;
      state: string;
      postalCode: string;
      notes: string;
      saveAddress: boolean;
    }): Promise<Order> => {
      if (!user) throw new Error('Inicia sesión para completar tu pedido.');
      const created = await createOrderAtomic(user, {
        ...payload,
        items: cart,
      });
      setCart([]);
      setOrders((prev) => [created, ...prev]);
      if (payload.saveAddress && !savedAddress?.locked) {
        setSavedAddress({
          email: user.email || '',
          recipientName: payload.recipientName,
          phone: payload.phone,
          address: payload.address,
          city: payload.city,
          state: payload.state,
          postalCode: payload.postalCode,
          locked: true,
        });
      }
      return created;
    },
    [user, cart, savedAddress?.locked],
  );

  const handleCancelOrder = useCallback(
    async (orderId: string) => {
      await cancelUserOrder(orderId);
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: 'cancelled' } : o)),
      );
      showToast('Pedido cancelado');
    },
    [showToast],
  );

  const handleSaveAddress = useCallback(
    async (addr: ShippingAddress) => {
      if (!user) return;
      const saved = await saveUserPrivateInfo(user.uid, addr);
      setSavedAddress(saved);
    },
    [user],
  );

  const handleCreateCustomRequest = useCallback(
    async (input: CreateCustomRequestInput): Promise<CustomRequest> => {
      if (!user) throw new Error('Inicia sesión con Google para enviar tu solicitud.');
      const created = await createCustomRequest(user, input);
      setCustomRequests((prev) => [created, ...prev]);
      setCustomRequestPrefill('');
      showToast(`Solicitud enviada (${created.requestCode})`);
      return created;
    },
    [user, showToast],
  );

  const handleApproveCustomRequest = useCallback(
    async (requestId: string) => {
      await approveCustomRequestUser(requestId);
      setCustomRequests((prev) =>
        prev.map((r) => (r.id === requestId ? { ...r, status: 'approved' } : r)),
      );
      showToast('Cotización aprobada');
    },
    [showToast],
  );

  const handleCancelCustomRequest = useCallback(
    async (requestId: string) => {
      await cancelCustomRequestUser(requestId);
      setCustomRequests((prev) =>
        prev.map((r) => (r.id === requestId ? { ...r, status: 'cancelled' } : r)),
      );
      showToast('Solicitud cancelada');
    },
    [showToast],
  );

  const handleOpenCustomFromCatalog = useCallback(
    (prefill = '') => {
      setCustomRequestPrefill(prefill);
      navigate('encargos');
    },
    [navigate],
  );

  const cartCount = cart.reduce((sum, it) => sum + it.quantity, 0);
  const cartSubtotal = cart.reduce((sum, it) => sum + it.unitPriceMxn * it.quantity, 0);

  return (
    <div className="min-h-dvh flex flex-col bg-[#071c47] text-[#e8f4ff]">
      <Navbar
        activeTab={activeTab}
        onNavigate={(tab) => navigate(tab)}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
        isAdmin={isAdmin}
      />

      <main className="flex-1">
        {activeTab === 'tienda' && (
          <>
            <HeroSection
              onExploreCatalog={() => navigate('catalogo')}
              onGoShipping={() => navigate('envios')}
              catalogCount={products.length}
              featuredProduct={products.find((p) => p.featured) ?? products[0]}
              onSelectFeatured={setSelectedProduct}
            />

            <HomeOverview
              catalogCount={products.length}
              ordersCount={orders.length}
              requestsCount={customRequests.length}
              wishlistCount={wishlist.length}
              isSignedIn={Boolean(user)}
              onNavigate={(tab) => navigate(tab)}
            />
          </>
        )}

        {activeTab === 'catalogo' && (
          <CatalogSection
            key={catalogFavOnly ? 'fav' : 'all'}
            initialOnlyFavorites={catalogFavOnly}
            products={products}
            loading={catalogLoading}
            wishlist={wishlist}
            onToggleWishlist={handleToggleWishlist}
            onSelectProduct={setSelectedProduct}
            onQuickAdd={(p) => handleAddToCart(p, 'estandar', 1)}
            isAdmin={isAdmin}
            onOpenAdmin={() => navigate('admin')}
            onRequestCustom={handleOpenCustomFromCatalog}
          />
        )}

        {activeTab === 'encargos' && (
          <CustomRequestView
            user={user}
            savedAddress={savedAddress}
            requests={customRequests}
            loading={customRequestsLoading}
            initialQuery={customRequestPrefill}
            onRefresh={() => {
              if (user) void loadCustomRequests(user.uid);
            }}
            onSignIn={handleSignIn}
            onCreateRequest={handleCreateCustomRequest}
            onApproveRequest={handleApproveCustomRequest}
            onCancelRequest={handleCancelCustomRequest}
          />
        )}

        {activeTab === 'envios' && (
          <ShippingSection
            cartSubtotal={cartSubtotal}
            selectedZone={shippingZone}
            selectedMethod={shippingMethod}
            onChangeZone={setShippingZone}
            onChangeMethod={setShippingMethod}
            onOpenCart={() => setCartOpen(true)}
          />
        )}

        {activeTab === 'pedidos' && (
          <OrdersView
            user={user}
            orders={orders}
            loading={ordersLoading}
            onRefresh={() => {
              if (user) void loadOrders(user.uid);
            }}
            onSignIn={handleSignIn}
            onCancelOrder={handleCancelOrder}
            onExploreCatalog={() => navigate('catalogo')}
          />
        )}

        {activeTab === 'cuenta' && (
          <AccountView
            user={user}
            isAdmin={isAdmin}
            savedAddress={savedAddress}
            ordersCount={orders.length}
            wishlistCount={wishlist.length}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onSaveAddress={handleSaveAddress}
            onOpenAdmin={() => navigate('admin')}
            onOpenOrders={() => navigate('pedidos')}
            onOpenCatalog={() => navigate('catalogo', true)}
          />
        )}

        {activeTab === 'admin' && isAdmin && (
          <AdminView
            onCatalogUpdated={loadCatalog}
            currentUser={user}
            onOwnAddressMaybeUpdated={() => {
              if (user) {
                void fetchUserPrivateInfo(user.uid).then(setSavedAddress);
              }
            }}
          />
        )}
      </main>

      <Footer
        onNavigate={(tab) => navigate(tab)}
        onOpenCart={() => setCartOpen(true)}
        isAdmin={isAdmin}
      />

      <ProductDetailModal
        product={selectedProduct}
        isWishlisted={selectedProduct ? wishlist.includes(selectedProduct.id) : false}
        onToggleWishlist={handleToggleWishlist}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
      />

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cart}
        onUpdateQuantity={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        shippingZone={shippingZone}
        shippingMethod={shippingMethod}
        onChangeZone={setShippingZone}
        onChangeMethod={setShippingMethod}
        user={user}
        savedAddress={savedAddress}
        onSignIn={handleSignIn}
        onSubmitOrder={handleSubmitOrder}
        onViewOrders={() => navigate('pedidos')}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-lg bg-[#103682] border border-[#4b8be8] text-[#e8f4ff] text-xs sm:text-sm font-medium shadow-xl flex items-center gap-2 max-w-[92vw]"
        >
          <Check className="w-4 h-4 text-[#6cc4ff] shrink-0" />
          <span className="truncate">{toast}</span>
        </div>
      )}
    </div>
  );
}
