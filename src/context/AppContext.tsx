import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type {
  CartItemInput,
  Category,
  Coupon,
  DeliveryZone,
  Product,
  RestaurantSettings,
  UserProfile,
} from '../shared/types.ts';

interface ToastItem {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface AppContextValue {
  settings: RestaurantSettings | null;
  categories: Category[];
  deliveryZones: DeliveryZone[];
  activeCoupons: Coupon[];
  featuredProducts: Product[];
  paymentMode: 'razorpay' | 'demo';
  razorpayKeyId: string | null;
  bootstrapLoading: boolean;
  bootstrapError: string | null;
  refreshBootstrap: () => Promise<void>;

  // Auth (Bearer token held strictly in memory — never localStorage)
  user: UserProfile | null;
  authToken: string | null;
  hasAdmin: boolean;
  requiresPasscode: boolean;
  setSession: (token: string, user: UserProfile) => void;
  clearSession: () => void;
  refreshAuthStatus: () => Promise<void>;
  apiFetch: (path: string, init?: RequestInit) => Promise<Response>;

  // Persistent Cart (localStorage for guest/customer continuity; always re-quoted on server)
  cart: CartItemInput[];
  cartCount: number;
  cartSubtotalHintPaise: number;
  appliedCouponCode: string;
  setAppliedCouponCode: (code: string) => void;
  addToCart: (item: CartItemInput) => void;
  updateCartQuantity: (cartKey: string, quantity: number) => void;
  removeFromCart: (cartKey: string) => void;
  replaceCart: (items: CartItemInput[]) => void;
  clearCart: () => void;

  // UI overlays
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  activeModalProduct: Product | null;
  openProductModal: (product: Product) => void;
  closeProductModal: () => void;

  // Toasts
  toasts: ToastItem[];
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;

  // Last placed order memory for seamless guest confirmation redirect
  lastPlacedOrderRef: { orderReference: string; contact: string } | null;
  setLastPlacedOrderRef: (v: { orderReference: string; contact: string } | null) => void;
}

const CART_STORAGE_KEY = 'mow_cart_v1';
const COUPON_STORAGE_KEY = 'mow_coupon_v1';

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<RestaurantSettings | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZone[]>([]);
  const [activeCoupons, setActiveCoupons] = useState<Coupon[]>([]);
  const [featuredProducts, setFeaturedProducts] = useState<Product[]>([]);
  const [paymentMode, setPaymentMode] = useState<'razorpay' | 'demo'>('demo');
  const [razorpayKeyId, setRazorpayKeyId] = useState<string | null>(null);
  const [bootstrapLoading, setBootstrapLoading] = useState(true);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);

  const [authToken, setAuthToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [hasAdmin, setHasAdmin] = useState<boolean>(true);
  const [requiresPasscode, setRequiresPasscode] = useState<boolean>(false);
  const authTokenRef = useRef<string | null>(null);
  authTokenRef.current = authToken;

  const [cart, setCart] = useState<CartItemInput[]>(() => {
    try {
      const saved = window.localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  const [appliedCouponCode, setAppliedCouponCodeState] = useState<string>(() => {
    try {
      return window.localStorage.getItem(COUPON_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [activeModalProduct, setActiveModalProduct] = useState<Product | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [lastPlacedOrderRef, setLastPlacedOrderRef] = useState<{
    orderReference: string;
    contact: string;
  } | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  const setAppliedCouponCode = useCallback((code: string) => {
    const clean = code.trim().toUpperCase();
    setAppliedCouponCodeState(clean);
    try {
      if (clean) window.localStorage.setItem(COUPON_STORAGE_KEY, clean);
      else window.localStorage.removeItem(COUPON_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, tone: 'success' | 'error' | 'info' = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
    },
    [],
  );

  const apiFetch = useCallback(async (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    if (authTokenRef.current && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${authTokenRef.current}`);
    }
    if (typeof init.body === 'string' && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return fetch(path, { ...init, headers });
  }, []);

  const refreshBootstrap = useCallback(async () => {
    try {
      setBootstrapError(null);
      const res = await fetch('/api/store/bootstrap');
      if (!res.ok) throw new Error('Unable to load store information.');
      const data = await res.json();
      setSettings(data.settings);
      setCategories(data.categories ?? []);
      setDeliveryZones(data.deliveryZones ?? []);
      setActiveCoupons(data.activeCoupons ?? []);
      setFeaturedProducts(data.featuredProducts ?? []);
      setPaymentMode(data.paymentMode === 'razorpay' ? 'razorpay' : 'demo');
      setRazorpayKeyId(data.razorpayKeyId ?? null);
    } catch (err) {
      setBootstrapError(err instanceof Error ? err.message : 'Unable to connect to store.');
    } finally {
      setBootstrapLoading(false);
    }
  }, []);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const res = await apiFetch('/api/auth/status');
      if (!res.ok) return;
      const data = await res.json();
      setHasAdmin(Boolean(data.hasAdmin));
      setRequiresPasscode(Boolean(data.requiresPasscode));
      if (data.user) {
        setUser(data.user);
      } else if (authTokenRef.current) {
        setAuthToken(null);
        setUser(null);
      }
    } catch {
      // ignore
    }
  }, [apiFetch]);

  useEffect(() => {
    refreshBootstrap();
    refreshAuthStatus();
  }, [refreshBootstrap, refreshAuthStatus]);

  const setSession = useCallback((token: string, nextUser: UserProfile) => {
    authTokenRef.current = token;
    setAuthToken(token);
    setUser(nextUser);
    if (nextUser.role === 'admin') {
      setHasAdmin(true);
    }
  }, []);

  const clearSession = useCallback(() => {
    authTokenRef.current = null;
    setAuthToken(null);
    setUser(null);
  }, []);

  const addToCart = useCallback((item: CartItemInput) => {
    setCart((prev) => {
      const idx = prev.findIndex((existing) => existing.cartKey === item.cartKey);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          quantity: Math.min(50, next[idx].quantity + item.quantity),
        };
        return next;
      }
      return [...prev, item];
    });
  }, []);

  const updateCartQuantity = useCallback((cartKey: string, quantity: number) => {
    setCart((prev) => {
      if (quantity <= 0) {
        return prev.filter((item) => item.cartKey !== cartKey);
      }
      return prev.map((item) =>
        item.cartKey === cartKey ? { ...item, quantity: Math.min(50, quantity) } : item,
      );
    });
  }, []);

  const removeFromCart = useCallback((cartKey: string) => {
    setCart((prev) => prev.filter((item) => item.cartKey !== cartKey));
  }, []);

  const replaceCart = useCallback((items: CartItemInput[]) => {
    setCart(items);
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    setAppliedCouponCode('');
  }, [setAppliedCouponCode]);

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const cartSubtotalHintPaise = cart.reduce(
    (sum, i) => sum + i.unitPricePaiseHint * i.quantity,
    0,
  );

  return (
    <AppContext.Provider
      value={{
        settings,
        categories,
        deliveryZones,
        activeCoupons,
        featuredProducts,
        paymentMode,
        razorpayKeyId,
        bootstrapLoading,
        bootstrapError,
        refreshBootstrap,
        user,
        authToken,
        hasAdmin,
        requiresPasscode,
        setSession,
        clearSession,
        refreshAuthStatus,
        apiFetch,
        cart,
        cartCount,
        cartSubtotalHintPaise,
        appliedCouponCode,
        setAppliedCouponCode,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        replaceCart,
        clearCart,
        cartDrawerOpen,
        setCartDrawerOpen,
        activeModalProduct,
        openProductModal: (p) => setActiveModalProduct(p),
        closeProductModal: () => setActiveModalProduct(null),
        toasts,
        notify,
        dismissToast,
        lastPlacedOrderRef,
        setLastPlacedOrderRef,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
