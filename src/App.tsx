/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { Check } from 'lucide-react';
import { AccountView } from './components/AccountView';
import { AdminView, type AdminSection } from './components/AdminView';
import { CartDrawer } from './components/CartDrawer';
import { CatalogSection } from './components/CatalogSection';
import { CustomRequestView } from './components/CustomRequestView';
import { FloatingContactWidget } from './components/FloatingContactWidget';
import { Footer } from './components/Footer';
import { HeroSection } from './components/HeroSection';
import { HomeOverview } from './components/HomeOverview';
import { Navbar } from './components/Navbar';
import { OrdersView } from './components/OrdersView';
import { ProductDetailModal } from './components/ProductDetailModal';
import { ShippingSection } from './components/ShippingSection';
import { DEFAULT_CATALOG, PROTECTOR_SURCHARGE_MXN } from './data/catalog';
import { installGlobalErrorListeners, recordAppIssue } from './lib/diagnostics';
import { useDeviceProfile } from './hooks/useDeviceProfile';
import {
  auth,
  createUserWithEmailAndPassword,
  googleProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from './lib/firebase';
import {
  approveCustomRequestUser,
  cancelCustomRequestUser,
  cancelUserOrder,
  checkIsAdmin,
  createAdminNotification,
  createCustomRequest,
  createOrderAtomic,
  emitAdminNotificationNonBlocking,
  ensureUserDocuments,
  fetchPublicBankAccounts,
  fetchPublicPaymentConfig,
  fetchPublicProducts,
  fetchPublicStoreSettings,
  fetchUserCart,
  fetchUserCustomRequests,
  fetchUserOrderPayments,
  fetchUserOrders,
  fetchUserPrivateInfo,
  fetchUserWishlist,
  logSecurityEvent,
  removeCartItemRemote,
  saveUserPrivateInfo,
  submitOrderPaymentProof,
  subscribeAdminNotifications,
  syncAccountRegistry,
  toggleWishlistRemote,
  upsertCartItemRemote,
  type AccountRegistryExtra,
  type CreateCustomRequestInput,
} from './lib/firestoreService';
import type { EmailSignupPayload } from './components/AccountView';
import { DEFAULT_PAYMENT_CONFIG } from './lib/payments';
import { DEFAULT_STORE_SETTINGS } from './lib/whatsapp';
import {
  BLUEPRINT_LIMITS,
  type ActiveTab,
  type AdminNotification,
  type BankAccountEntry,
  type CartItem,
  type CustomRequest,
  type Order,
  type OrderPaymentRecord,
  type PaymentConfig,
  type PaymentMethod,
  type Product,
  type ProductVariant,
  type ShippingAddress,
  type ShippingMethod,
  type ShippingZone,
  type StoreSettings,
} from './types/store';

const LOCAL_CART_KEY = 'daniels_toys_cart_v1';
const LOCAL_WISHLIST_KEY = 'daniels_toys_wishlist_v1';
const PENDING_SIGNUP_META_KEY = 'daniels_toys_pending_signup_meta_v1';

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
  const deviceProfile = useDeviceProfile();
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

  // Orders & digital payment proofs state
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderPayments, setOrderPayments] = useState<Record<string, OrderPaymentRecord>>({});
  const [ordersLoading, setOrdersLoading] = useState(false);

  // Custom figure requests ("bajo pedido") state
  const [customRequests, setCustomRequests] = useState<CustomRequest[]>([]);
  const [customRequestsLoading, setCustomRequestsLoading] = useState(false);

  // Public owner contact / demo phase settings & digital payment config
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig>(DEFAULT_PAYMENT_CONFIG);
  const [bankAccounts, setBankAccounts] = useState<BankAccountEntry[]>([]);

  // Live developer notifications (subscribed ONLY when isAdmin === true)
  const [adminNotifications, setAdminNotifications] = useState<AdminNotification[]>([]);
  const [adminInitialSection, setAdminInitialSection] = useState<AdminSection>('products');
  const [adminSectionKey, setAdminSectionKey] = useState(0);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const notifHydratedRef = useRef(false);

  // Subtle toast notification
  const [toast, setToast] = useState<string | null>(null);
  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3200);
  }, []);

  // Load public catalog & store settings once on boot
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
    installGlobalErrorListeners();
    void loadCatalog();
    void fetchPublicStoreSettings().then(setStoreSettings);
    void fetchPublicPaymentConfig().then(setPaymentConfig);
    void fetchPublicBankAccounts().then(setBankAccounts);
  }, [loadCatalog]);

  // Attach real-time developer notification listener strictly for verified admins
  const userUid = user?.uid ?? null;
  useEffect(() => {
    if (!authResolved || !userUid || !isAdmin) {
      setAdminNotifications([]);
      seenNotifIdsRef.current.clear();
      notifHydratedRef.current = false;
      return;
    }

    const unsubscribe = subscribeAdminNotifications(
      (list) => {
        if (!notifHydratedRef.current) {
          list.forEach((it) => seenNotifIdsRef.current.add(it.id));
          notifHydratedRef.current = true;
        } else {
          const fresh = list.filter((it) => !it.read && !seenNotifIdsRef.current.has(it.id));
          list.forEach((it) => seenNotifIdsRef.current.add(it.id));
          if (fresh.length > 0) {
            const latest = fresh[0];
            showToast(`Nueva alerta: ${latest.title}`);
            if (
              typeof window !== 'undefined' &&
              'Notification' in window &&
              window.Notification.permission === 'granted'
            ) {
              try {
                new window.Notification(`Daniels Toys · ${latest.title}`, {
                  body: latest.message,
                });
              } catch {
                // ignore restricted iframe Notification constructor errors
              }
            }
          }
        }
        setAdminNotifications(list);
      },
      () => {
        // Silent fallback on transient listener error
      },
    );

    return () => unsubscribe();
  }, [authResolved, userUid, isAdmin, showToast]);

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
      const [list, payMap] = await Promise.all([
        fetchUserOrders(uid),
        fetchUserOrderPayments(uid),
      ]);
      setOrders(list);
      setOrderPayments(payMap);
    } catch {
      setOrders([]);
      setOrderPayments({});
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
        setOrderPayments({});
        setCustomRequests([]);
        if (readTabFromHash() === 'admin') {
          setActiveTab('tienda');
          window.history.replaceState(null, '', '#inicio');
        }
        return;
      }

      if (!nextUser.emailVerified) {
        setIsAdmin(false);
        setAuthResolved(true);
        setSavedAddress(null);
        setOrders([]);
        setOrderPayments({});
        setCustomRequests([]);
        if (readTabFromHash() === 'admin') {
          setActiveTab('tienda');
          window.history.replaceState(null, '', '#inicio');
        }
        return;
      }

      try {
        await ensureUserDocuments(nextUser);
        const pendingMeta = readLocalJson<AccountRegistryExtra | null>(
          PENDING_SIGNUP_META_KEY,
          null,
        );
        await syncAccountRegistry(nextUser, pendingMeta || undefined);
        if (pendingMeta) {
          try {
            window.localStorage.removeItem(PENDING_SIGNUP_META_KEY);
          } catch {
            // ignore
          }
        }
        const [
          adminFlag,
          privateInfo,
          remoteCart,
          remoteWishlist,
          remoteOrders,
          remotePayments,
          remoteRequests,
        ] = await Promise.all([
          checkIsAdmin(nextUser),
          fetchUserPrivateInfo(nextUser.uid),
          fetchUserCart(nextUser.uid),
          fetchUserWishlist(nextUser.uid),
          fetchUserOrders(nextUser.uid),
          fetchUserOrderPayments(nextUser.uid),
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
        setOrderPayments(remotePayments);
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

  const handleSignInEmail = useCallback(
    async (email: string, password: string) => {
      try {
        const cred = await signInWithEmailAndPassword(auth, email, password);
        if (cred.user.emailVerified) {
          showToast('Sesión iniciada correctamente');
        } else {
          showToast('Verifica tu correo para activar todas las funciones');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        recordAppIssue('Autenticación', `Inicio con correo falló: ${msg}`, 'error');
        throw err;
      }
    },
    [showToast],
  );

  const handleRegisterEmail = useCallback(
    async (payload: EmailSignupPayload) => {
      // Save ONLY non-secret contact metadata temporarily until the email link is clicked
      try {
        const meta: AccountRegistryExtra = {
          displayName: payload.displayName,
          phone: payload.phone,
          city: payload.city,
          state: payload.state,
        };
        window.localStorage.setItem(PENDING_SIGNUP_META_KEY, JSON.stringify(meta));
      } catch {
        // ignore storage quota errors
      }
      try {
        const cred = await createUserWithEmailAndPassword(
          auth,
          payload.email,
          payload.password,
        );
        await updateProfile(cred.user, { displayName: payload.displayName });
        await sendEmailVerification(cred.user);
        setUser(cred.user);
        showToast('Cuenta creada. Te enviamos un correo de verificación');
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        recordAppIssue('Autenticación', `Registro con correo falló: ${msg}`, 'error');
        throw err;
      }
    },
    [showToast],
  );

  const handleResetPassword = useCallback(
    async (email: string) => {
      try {
        await sendPasswordResetEmail(auth, email);
        showToast('Enlace de recuperación enviado si el correo existe');
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        recordAppIssue('Autenticación', `Recuperación de contraseña falló: ${msg}`, 'error');
        throw err;
      }
    },
    [showToast],
  );

  const handleResendVerification = useCallback(async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
    showToast('Correo de verificación reenviado');
  }, [showToast]);

  const handleRefreshVerification = useCallback(async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    await current.reload();
    await current.getIdToken(true);
    const refreshed = auth.currentUser;
    if (refreshed?.emailVerified) {
      setUser(refreshed);
      await ensureUserDocuments(refreshed);
      const pendingMeta = readLocalJson<AccountRegistryExtra | null>(
        PENDING_SIGNUP_META_KEY,
        null,
      );
      await syncAccountRegistry(refreshed, pendingMeta || undefined);
      if (pendingMeta) {
        try {
          window.localStorage.removeItem(PENDING_SIGNUP_META_KEY);
        } catch {
          // ignore
        }
      }
      const [adminFlag, privateInfo, remoteCart, remoteWishlist, remoteOrders, remoteRequests] =
        await Promise.all([
          checkIsAdmin(refreshed),
          fetchUserPrivateInfo(refreshed.uid),
          fetchUserCart(refreshed.uid),
          fetchUserWishlist(refreshed.uid),
          fetchUserOrders(refreshed.uid),
          fetchUserCustomRequests(refreshed.uid),
        ]);
      setIsAdmin(adminFlag);
      setSavedAddress(privateInfo);
      setCart(remoteCart);
      setWishlist(remoteWishlist);
      setOrders(remoteOrders);
      setCustomRequests(remoteRequests);
      showToast('Correo verificado. ¡Cuenta activa!');
      return true;
    }
    return false;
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
      const target = orders.find((o) => o.id === orderId);
      await cancelUserOrder(orderId);
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: 'cancelled' } : o)),
      );
      if (target) {
        void emitAdminNotificationNonBlocking(user, {
          type: 'order_cancelled',
          customerName: target.recipientName || user?.displayName || 'Cliente',
          customerPhone: target.phone,
          referenceCode: target.orderCode,
          title: `Pedido cancelado #${target.orderCode}`,
          message: `${target.recipientName} canceló el pedido #${target.orderCode} (${target.itemsSummary}).`,
          productName: target.itemsSummary.slice(0, 120),
          amountUsd: target.totalMxn,
        });
      }
      showToast('Pedido cancelado');
    },
    [orders, user, showToast],
  );

  const handleSubmitPaymentProof = useCallback(
    async (payload: {
      order: Order;
      method: PaymentMethod;
      referenceCode: string;
      payerName: string;
      receiptNote: string;
    }): Promise<OrderPaymentRecord> => {
      if (!user) throw new Error('Inicia sesión para registrar tu comprobante de pago.');
      const saved = await submitOrderPaymentProof(user, payload);
      setOrderPayments((prev) => ({ ...prev, [saved.orderId]: saved }));
      showToast('Comprobante de pago enviado');
      return saved;
    },
    [user, showToast],
  );

  const handleSaveAddress = useCallback(
    async (addr: ShippingAddress) => {
      if (!user) return;
      const saved = await saveUserPrivateInfo(user.uid, addr);
      setSavedAddress(saved);
      void syncAccountRegistry(user, {
        displayName: saved.recipientName,
        phone: saved.phone,
        city: saved.city,
        state: saved.state,
      });
      void logSecurityEvent(user, {
        eventType: 'address_locked',
        severity: 'info',
        targetUid: user.uid,
        detail: 'Dirección y datos personales guardados y bloqueados por el usuario.',
      });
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
      const target = customRequests.find((r) => r.id === requestId);
      await approveCustomRequestUser(requestId);
      setCustomRequests((prev) =>
        prev.map((r) => (r.id === requestId ? { ...r, status: 'approved' } : r)),
      );
      if (target) {
        void emitAdminNotificationNonBlocking(user, {
          type: 'request_approved',
          customerName: target.contactName || user?.displayName || 'Cliente',
          customerPhone: target.phone,
          referenceCode: target.requestCode,
          title: `Cotización aprobada #${target.requestCode}`,
          message: `${target.contactName} aprobó la cotización para ${target.quantity}× ${target.characterName} (${target.animeSeries}).`,
          productName: target.characterName,
          amountUsd: target.quotedPriceUsd,
        });
      }
      showToast('Cotización aprobada');
    },
    [customRequests, user, showToast],
  );

  const handleCancelCustomRequest = useCallback(
    async (requestId: string) => {
      const target = customRequests.find((r) => r.id === requestId);
      await cancelCustomRequestUser(requestId);
      setCustomRequests((prev) =>
        prev.map((r) => (r.id === requestId ? { ...r, status: 'cancelled' } : r)),
      );
      if (target) {
        void emitAdminNotificationNonBlocking(user, {
          type: 'request_cancelled',
          customerName: target.contactName || user?.displayName || 'Cliente',
          customerPhone: target.phone,
          referenceCode: target.requestCode,
          title: `Encargo cancelado #${target.requestCode}`,
          message: `${target.contactName} canceló su solicitud bajo pedido de ${target.characterName} (${target.animeSeries}).`,
          productName: target.characterName,
          amountUsd: target.quotedPriceUsd || target.maxBudgetUsd,
        });
      }
      showToast('Solicitud cancelada');
    },
    [customRequests, user, showToast],
  );

  const handleReserveProduct = useCallback(
    async (payload: {
      product: Product;
      variant: ProductVariant;
      quantity: number;
      totalUsd: number;
      customerName: string;
      customerPhone: string;
      note: string;
    }) => {
      if (!user) throw new Error('Inicia sesión con Google para registrar tu reserva.');
      const variantText =
        payload.variant === 'protector' ? 'con protector acrílico' : 'caja sellada estándar';
      await createAdminNotification(user, {
        type: 'reservation',
        customerName: payload.customerName,
        customerPhone: payload.customerPhone,
        referenceCode: payload.product.sku,
        title: `Reserva: ${payload.quantity}× ${payload.product.name}`,
        message: `${payload.customerName} quiere reservar ${payload.quantity}× ${payload.product.name} (${variantText}) · $${payload.totalUsd.toFixed(2)}.${payload.customerPhone ? ` Tel: ${payload.customerPhone}.` : ''}${payload.note ? ` Nota: ${payload.note}` : ''}`,
        productName: payload.product.name,
        amountUsd: payload.totalUsd,
      });
      showToast('Aviso de reserva enviado al dueño y equipo');
    },
    [user, showToast],
  );

  const handleOpenCustomFromCatalog = useCallback(
    (prefill = '') => {
      setCustomRequestPrefill(prefill);
      navigate('encargos');
    },
    [navigate],
  );

  const handleOpenAdminAlerts = useCallback(() => {
    setAdminInitialSection('alerts');
    setAdminSectionKey((k) => k + 1);
    navigate('admin');
  }, [navigate]);

  const handleOpenAdminConsole = useCallback(() => {
    setAdminInitialSection('console');
    setAdminSectionKey((k) => k + 1);
    navigate('admin');
  }, [navigate]);

  const handleOpenAdminContacts = useCallback(() => {
    setAdminInitialSection('contacts');
    setAdminSectionKey((k) => k + 1);
    navigate('admin');
  }, [navigate]);

  const unreadAdminAlerts = adminNotifications.filter((n) => !n.read).length;
  const cartCount = cart.reduce((sum, it) => sum + it.quantity, 0);
  const cartSubtotal = cart.reduce((sum, it) => sum + it.unitPriceMxn * it.quantity, 0);

  return (
    <div
      data-device={deviceProfile.category}
      className="min-h-dvh flex flex-col bg-[#061c45] text-[#eef7ff] pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0"
    >
      <Navbar
        activeTab={activeTab}
        onNavigate={(tab) => navigate(tab)}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
        isAdmin={isAdmin}
        unreadAdminAlerts={unreadAdminAlerts}
        onOpenAdminAlerts={handleOpenAdminAlerts}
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
              products={products}
              catalogCount={products.length}
              ordersCount={orders.length}
              wishlistCount={wishlist.length}
              isSignedIn={Boolean(user)}
              onNavigate={(tab) => navigate(tab)}
              storeSettings={storeSettings}
              user={user}
              savedAddress={savedAddress}
              onSignIn={handleSignIn}
              onReserveProduct={handleReserveProduct}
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
            storeSettings={storeSettings}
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
            orderPayments={orderPayments}
            paymentConfig={paymentConfig}
            bankAccounts={bankAccounts}
            loading={ordersLoading}
            onRefresh={() => {
              if (user) void loadOrders(user.uid);
            }}
            onSignIn={handleSignIn}
            onCancelOrder={handleCancelOrder}
            onSubmitPaymentProof={handleSubmitPaymentProof}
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
            onSignInEmail={handleSignInEmail}
            onRegisterEmail={handleRegisterEmail}
            onResetPassword={handleResetPassword}
            onResendVerification={handleResendVerification}
            onRefreshVerification={handleRefreshVerification}
            onSignOut={handleSignOut}
            onSaveAddress={handleSaveAddress}
            onOpenAdmin={() => navigate('admin')}
            onOpenConsole={handleOpenAdminConsole}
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
            notifications={adminNotifications}
            storeSettings={storeSettings}
            onStoreSettingsUpdated={setStoreSettings}
            paymentConfig={paymentConfig}
            onPaymentConfigUpdated={setPaymentConfig}
            bankAccounts={bankAccounts}
            onBankAccountsUpdated={setBankAccounts}
            initialSection={adminInitialSection}
            initialSectionKey={adminSectionKey}
          />
        )}
      </main>

      <Footer
        onNavigate={(tab) => navigate(tab)}
        onOpenCart={() => setCartOpen(true)}
        isAdmin={isAdmin}
        storeSettings={storeSettings}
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
        storeSettings={storeSettings}
        paymentConfig={paymentConfig}
        bankAccounts={bankAccounts}
        onSubmitPaymentProof={handleSubmitPaymentProof}
      />

      <FloatingContactWidget
        storeSettings={storeSettings}
        isAdmin={isAdmin}
        onOpenAdminContacts={handleOpenAdminContacts}
        hidden={cartOpen || Boolean(selectedProduct)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-lg bg-[#0c2d6e] border border-[#ff45a2] text-[#eef7ff] text-xs sm:text-sm font-medium shadow-xl flex items-center gap-2 max-w-[92vw]"
        >
          <Check className="w-4 h-4 text-[#ff5cae] shrink-0" />
          <span className="truncate">{toast}</span>
        </div>
      )}
    </div>
  );
}
