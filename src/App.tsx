import { useEffect } from 'react';
import { CartDrawer } from './components/CartDrawer.tsx';
import { Footer } from './components/Footer.tsx';
import { Header } from './components/Header.tsx';
import { ProductModal } from './components/ProductModal.tsx';
import { ToastContainer } from './components/ToastContainer.tsx';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { RouterProvider, useRouter } from './context/RouterContext.tsx';
import { AccountPage } from './pages/AccountPage.tsx';
import { AdminPage } from './pages/AdminPage.tsx';
import { CartPage } from './pages/CartPage.tsx';
import { CheckoutPage } from './pages/CheckoutPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { MenuPage } from './pages/MenuPage.tsx';
import { OffersPage } from './pages/OffersPage.tsx';
import { OrderTrackingPage } from './pages/OrderTrackingPage.tsx';
import { ProductDetailPage } from './pages/ProductDetailPage.tsx';
import { AboutPage, ContactPage, PolicyPage } from './pages/StaticPages.tsx';

function AppRoutes() {
  const { pathname } = useRouter();
  const { settings } = useApp();
  const brand = settings?.brandName || 'Meals of Wheels';

  useEffect(() => {
    const titles: Record<string, string> = {
      '/': `${brand} — Artisanal Food Ordering & Kitchen`,
      '/menu': `Menu — ${brand}`,
      '/cart': `Your Bag — ${brand}`,
      '/checkout': `Checkout — ${brand}`,
      '/track': `Track Order — ${brand}`,
      '/account': `Account — ${brand}`,
      '/offers': `Active Offers — ${brand}`,
      '/about': `About — ${brand}`,
      '/contact': `Contact — ${brand}`,
      '/privacy': `Privacy Policy — ${brand}`,
      '/terms': `Terms of Service — ${brand}`,
      '/refund-policy': `Refund Policy — ${brand}`,
      '/admin': `Admin Console — ${brand}`,
    };
    document.title = titles[pathname] || `${brand} — Online Ordering`;
  }, [pathname, brand]);

  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');
  if (isAdminRoute) {
    return (
      <>
        <AdminPage />
        <ToastContainer />
      </>
    );
  }

  let content = <HomePage />;
  if (pathname === '/' || pathname === '') {
    content = <HomePage />;
  } else if (pathname === '/menu') {
    content = <MenuPage />;
  } else if (pathname.startsWith('/menu/')) {
    const slug = decodeURIComponent(pathname.slice('/menu/'.length));
    content = <ProductDetailPage slug={slug} />;
  } else if (pathname === '/cart') {
    content = <CartPage />;
  } else if (pathname === '/checkout') {
    content = <CheckoutPage />;
  } else if (pathname === '/track') {
    content = <OrderTrackingPage />;
  } else if (pathname.startsWith('/order/')) {
    const ref = decodeURIComponent(pathname.slice('/order/'.length));
    content = <OrderTrackingPage initialReference={ref} />;
  } else if (pathname === '/account') {
    content = <AccountPage />;
  } else if (pathname === '/offers') {
    content = <OffersPage />;
  } else if (pathname === '/about') {
    content = <AboutPage />;
  } else if (pathname === '/contact') {
    content = <ContactPage />;
  } else if (pathname === '/privacy') {
    content = <PolicyPage type="privacy" />;
  } else if (pathname === '/terms') {
    content = <PolicyPage type="terms" />;
  } else if (pathname === '/refund-policy') {
    content = <PolicyPage type="refund" />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#1A1817]">
      <Header />
      <main className="flex-1">{content}</main>
      <Footer />
      <CartDrawer />
      <ProductModal />
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <RouterProvider>
      <AppProvider>
        <AppRoutes />
      </AppProvider>
    </RouterProvider>
  );
}
