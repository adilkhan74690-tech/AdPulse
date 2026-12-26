import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { UserButton } from '@clerk/react';
import { LogOut, ChevronDown, ArrowUpRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import LogoMark from './LogoMark';

export default function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const menuRef = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const {
    clerkEnabled,
    isClerkSignedIn,
    isDemoSession,
    isAuthenticated,
    userProfile,
    creditsBalance,
    profileLoading,
    exitDemoMode,
    enableDemoMode,
  } = useApp();

  // Close account dropdown on outside click or route change.
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, [menuOpen]);

  const handleStart = () => {
    if (isAuthenticated) {
      navigate('/dashboard');
      return;
    }
    enableDemoMode();
    navigate('/dashboard');
  };

  const handleSignOut = () => {
    setMenuOpen(false);
    exitDemoMode();
    navigate('/');
  };

  const navLinkClass = ({ isActive }) =>
    `rounded-full px-3.5 py-1.5 text-[13px] font-medium transition ${
      isActive
        ? 'bg-white/[0.10] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
        : 'text-zinc-400 hover:text-white'
    }`;

  const anchorClass =
    'rounded-full px-3.5 py-1.5 text-[13px] font-medium text-zinc-400 transition hover:text-white';

  const hasNumericCredits = typeof creditsBalance === 'number' && Number.isFinite(creditsBalance);
  const showCreditsSkeleton = isAuthenticated && !hasNumericCredits && profileLoading;

  return (
    <header className="sticky top-0 z-40 px-4 pt-4 sm:px-6">
      <div className="glass-strong mx-auto flex h-14 max-w-6xl items-center justify-between rounded-full px-3 sm:px-4">
        {/* Logo */}
        <Link to="/" className="flex items-center gap-2.5 pl-1 transition hover:opacity-90">
          <LogoMark className="h-7 w-7" />
          <span className="font-display text-[15px] font-semibold tracking-tight text-white">
            AdPulse
          </span>
        </Link>

        {/* Center Navigation: Studio | Gallery | Pricing */}
        <nav className="hidden md:flex items-center gap-1" aria-label="Primary">
          <NavLink
            to="/dashboard"
            onClick={(e) => {
              if (!isAuthenticated && !clerkEnabled) {
                e.preventDefault();
                enableDemoMode();
                navigate('/dashboard');
              }
            }}
            className={navLinkClass}
          >
            Studio
          </NavLink>
          <NavLink
            to="/gallery"
            onClick={(e) => {
              if (!isAuthenticated && !clerkEnabled) {
                e.preventDefault();
                enableDemoMode();
                navigate('/gallery');
              }
            }}
            className={navLinkClass}
          >
            Gallery
          </NavLink>
          <a href="/#pricing" className={anchorClass}>
            Pricing
          </a>
        </nav>

        {/* Right: Account / Credits Pill */}
        <div className="flex items-center gap-2">
          {isAuthenticated ? (
            <div className="flex items-center gap-1.5">
              {/* Credits Pill — never displays "— credits" */}
              <Link
                to="/dashboard"
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.05] px-3 text-[12px] font-medium text-zinc-200 transition hover:bg-white/[0.10]"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {hasNumericCredits ? (
                  <span className="tabular-nums">
                    {creditsBalance} {creditsBalance === 1 ? 'credit' : 'credits'}
                  </span>
                ) : showCreditsSkeleton ? (
                  <span className="h-3 w-14 rounded-full bg-white/10 animate-pulse" />
                ) : (
                  <span className="tabular-nums">Studio</span>
                )}
              </Link>

              {/* Account Avatar */}
              {isClerkSignedIn && clerkEnabled ? (
                <UserButton
                  afterSignOutUrl="/"
                  appearance={{
                    elements: {
                      avatarBox: 'h-8 w-8 ring-1 ring-white/15',
                    },
                  }}
                />
              ) : (
                isDemoSession && (
                  <div className="relative" ref={menuRef}>
                    <button
                      type="button"
                      onClick={() => setMenuOpen((prev) => !prev)}
                      aria-label="Account menu"
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-white/[0.09] bg-white/[0.05] pl-1 pr-2 text-xs text-zinc-300 transition hover:bg-white/[0.10]"
                    >
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-800 text-[11px] font-semibold text-zinc-100">
                        {(userProfile?.email?.[0] || 'A').toUpperCase()}
                      </span>
                      <ChevronDown className="h-3 w-3 text-zinc-400" />
                    </button>

                    {menuOpen && (
                      <div className="glass-strong absolute right-0 mt-2 w-52 overflow-hidden rounded-2xl p-1.5">
                        <div className="px-3 py-2 border-b border-white/[0.07]">
                          <p className="text-[12px] font-medium text-white truncate">
                            {userProfile?.email || 'Guest workspace'}
                          </p>
                          <p className="text-[11px] text-zinc-500 mt-0.5 capitalize">
                            {userProfile?.plan_tier || 'Starter'} plan
                          </p>
                        </div>
                        <div className="pt-1">
                          <Link
                            to="/dashboard"
                            className="flex items-center justify-between rounded-xl px-3 py-2 text-[12px] text-zinc-300 hover:bg-white/[0.07] hover:text-white transition"
                          >
                            <span>Open Studio</span>
                            <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500" />
                          </Link>
                          <button
                            type="button"
                            onClick={handleSignOut}
                            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[12px] text-zinc-300 hover:bg-white/[0.07] hover:text-white transition"
                          >
                            <LogOut className="h-3.5 w-3.5 text-zinc-500" />
                            <span>Sign out</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              )}
            </div>
          ) : (
            <>
              {clerkEnabled && (
                <Link
                  to="/sign-in"
                  className="hidden sm:inline-flex rounded-full px-3 py-1.5 text-[13px] font-medium text-zinc-400 transition hover:text-white"
                >
                  Log in
                </Link>
              )}
              <button
                type="button"
                onClick={handleStart}
                className="btn-primary inline-flex h-8 items-center rounded-full px-4 text-[13px] font-semibold"
              >
                Start creating
              </button>
            </>
          )}
        </div>
      </div>

      {/* Compact Mobile Nav */}
      {isAuthenticated && (
        <nav
          className="glass mx-auto mt-2 flex w-fit items-center gap-1 rounded-full p-1 md:hidden"
          aria-label="Mobile"
        >
          <NavLink to="/dashboard" className={navLinkClass}>
            Studio
          </NavLink>
          <NavLink to="/gallery" className={navLinkClass}>
            Gallery
          </NavLink>
          <a href="/#pricing" className={anchorClass}>
            Pricing
          </a>
        </nav>
      )}
    </header>
  );
}
