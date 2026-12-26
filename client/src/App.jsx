import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ClerkProvider, useAuth } from '@clerk/react';
import { Sentry } from './instrument';
import { AppProvider } from './context/AppContext';
import AmbientBackdrop from './components/AmbientBackdrop';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import ErrorFallback from './components/ErrorFallback';
import LandingPage from './pages/LandingPage';
import SignInPage from './pages/SignInPage';
import SignUpPage from './pages/SignUpPage';
import DashboardPage from './pages/DashboardPage';
import GalleryPage from './pages/GalleryPage';

const RAW_CLERK_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY?.trim() || '';
const CLERK_PUBLISHABLE_KEY =
  RAW_CLERK_KEY.startsWith('pk_') &&
  !/x{6,}/i.test(RAW_CLERK_KEY) &&
  !RAW_CLERK_KEY.includes('your_') &&
  RAW_CLERK_KEY.length >= 16
    ? RAW_CLERK_KEY
    : '';

// Match Clerk's prebuilt SignIn, SignUp, and UserButton to AdPulse's dark glass system
// without altering any custom layout or components.
const CLERK_GLASS_APPEARANCE = {
  variables: {
    colorPrimary: '#ffffff',
    colorPrimaryForeground: '#09090b',
    colorBackground: '#111114',
    colorInputBackground: 'rgba(255, 255, 255, 0.04)',
    colorInputText: '#f4f4f5',
    colorText: '#f4f4f5',
    colorTextSecondary: '#a1a1aa',
    colorNeutral: '#f4f4f5',
    colorDanger: '#fb7185',
    borderRadius: '0.9rem',
    fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
  },
  elements: {
    card: 'bg-zinc-950/75 backdrop-blur-2xl border border-white/10 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_24px_60px_-20px_rgba(0,0,0,0.65)]',
    headerTitle: 'text-white font-semibold tracking-tight',
    headerSubtitle: 'text-zinc-400',
    socialButtonsBlockButton:
      'bg-white/[0.05] border border-white/10 text-zinc-100 hover:bg-white/[0.10] transition',
    socialButtonsBlockButtonText: 'text-zinc-100 font-medium',
    dividerLine: 'bg-white/10',
    dividerText: 'text-zinc-500',
    formFieldLabel: 'text-zinc-300 text-xs font-medium',
    formFieldInput:
      'bg-white/[0.04] border border-white/10 text-white placeholder:text-zinc-500 focus:border-white/30',
    formButtonPrimary:
      'bg-white text-zinc-950 hover:bg-zinc-200 font-semibold shadow-none transition',
    footerActionLink: 'text-white hover:text-zinc-300',
    footerActionText: 'text-zinc-400',
    userButtonPopoverCard:
      'bg-zinc-950/90 backdrop-blur-2xl border border-white/10 shadow-2xl',
    userButtonPopoverActionButton: 'text-zinc-200 hover:bg-white/[0.07]',
    userButtonPopoverActionButtonText: 'text-zinc-200',
    userButtonPopoverActionButtonIcon: 'text-zinc-400',
    userButtonPopoverFooter: 'hidden',
  },
};

function AppRoutes() {
  return (
    <div className="relative min-h-screen text-[#F4F4F5] flex flex-col">
      <AmbientBackdrop />
      <Navbar />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/sign-in/*" element={<SignInPage />} />
          <Route path="/sign-up/*" element={<SignUpPage />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/gallery"
            element={
              <ProtectedRoute>
                <GalleryPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

function ClerkAuthBridge({ children }) {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  return (
    <AppProvider
      clerkEnabled
      authLoaded={isLoaded}
      isClerkSignedIn={Boolean(isSignedIn)}
      clerkUserId={userId || null}
      getToken={getToken}
    >
      {children}
    </AppProvider>
  );
}

export default function App() {
  return (
    <Sentry.ErrorBoundary fallback={(props) => <ErrorFallback {...props} />}>
      <BrowserRouter>
        {CLERK_PUBLISHABLE_KEY ? (
          <ClerkProvider
            publishableKey={CLERK_PUBLISHABLE_KEY}
            afterSignOutUrl="/"
            appearance={CLERK_GLASS_APPEARANCE}
          >
            <ClerkAuthBridge>
              <AppRoutes />
            </ClerkAuthBridge>
          </ClerkProvider>
        ) : (
          <AppProvider
            clerkEnabled={false}
            authLoaded
            isClerkSignedIn={false}
            clerkUserId={null}
            getToken={null}
          >
            <AppRoutes />
          </AppProvider>
        )}
      </BrowserRouter>
    </Sentry.ErrorBoundary>
  );
}
