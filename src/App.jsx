import React, { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import Header from './components/Header';
import Footer from './components/Footer';
import ScrollToTop from './components/ScrollToTop';
import SiteNotice from './components/SiteNotice';
import { Suspense, lazy } from 'react';
import Home from './pages/Home';
import InnerPageSkeleton from './components/InnerPageSkeleton';

const About = lazy(() => import('./pages/About'));
const Services = lazy(() => import('./pages/Services'));
const Testimonials = lazy(() => import('./pages/Testimonials'));
const NotFound = lazy(() => import('./pages/NotFound'));
const Contact = lazy(() => import('./pages/Contact'));
const Blog = lazy(() => import('./pages/Blog'));
const BlogPost = lazy(() => import('./pages/BlogPost'));
const Admin = lazy(() => import('./pages/Admin'));
const BneiBrak = lazy(() => import('./pages/BneiBrak'));
const OnlineTherapy = lazy(() => import('./pages/OnlineTherapy'));
const LandingPage = lazy(() => import('./pages/LandingPage'));
const AIAssessmentPage = lazy(() => import('./pages/AIAssessment'));
import AccessibilityWidget from './components/AccessibilityWidget';
import FloatingWhatsApp from './components/FloatingWhatsApp';
import './styles/global.css';
import AOS from 'aos';
import 'aos/dist/aos.css';
import { useWalletStack } from './hooks/useWalletStack';

const AppContent = () => {
  useWalletStack();
  const location = useLocation();
  const isLandingPage = location.pathname.startsWith('/landing');

  return (
    <div className="app-container">
      {!isLandingPage && <Header />}
      <main style={isLandingPage ? { paddingTop: 0 } : {}}>
        <Suspense fallback={<InnerPageSkeleton />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/about" element={<About />} />
            <Route path="/services" element={<Services />} />
            <Route path="/blog" element={<Blog />} />
            <Route path="/blog/:slug" element={<BlogPost />} />
            <Route path="/testimonials" element={<Testimonials />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/bnei-brak" element={<BneiBrak />} />
            <Route path="/online-therapy" element={<OnlineTherapy />} />
            <Route path="/ai-assessment" element={<AIAssessmentPage />} />
            <Route path="/dashboard" element={<Admin />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/admin/*" element={<Admin />} />
            <Route path="/landing/:problemSlug" element={<LandingPage />} />
            <Route path="/landing/:problemSlug/:variant" element={<LandingPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      {!isLandingPage && <Footer />}
    </div>
  );
};

function App() {
  useEffect(() => {
    // Initialize AOS with optimized settings
    AOS.init({
      duration: 800,
      once: true,
      mirror: false,
      offset: 100,
      delay: 0,
      easing: 'ease-out-quart',
      anchorPlacement: 'top-bottom',
      throttleDelay: 99,
      debounceDelay: 50,
      disable: window.document.body.classList.contains('stop-animations')
    });

    // Refresh AOS after a short delay to ensure proper initialization
    const refreshTimer = setTimeout(() => {
      AOS.refresh();
    }, 100);

    // Handle route changes - refresh AOS when content changes
    const handleRouteChange = () => {
      setTimeout(() => {
        AOS.refresh();
      }, 50);
    };

    // Listen for popstate events (back/forward navigation)
    window.addEventListener('popstate', handleRouteChange);

    return () => {
      clearTimeout(refreshTimer);
      window.removeEventListener('popstate', handleRouteChange);
    };
  }, []);

  return (
    <HelmetProvider>
      <Router>
        <ScrollToTop />
        <SiteNotice />
        <AccessibilityWidget />
        <FloatingWhatsApp />
        <AppContent />
      </Router>
    </HelmetProvider>
  );
}

export default App;
