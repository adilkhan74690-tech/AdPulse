import { Link, useNavigate } from 'react-router-dom';
import { SignIn } from '@clerk/react';
import { ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function SignInPage() {
  const navigate = useNavigate();
  const { clerkEnabled, enableDemoMode } = useApp();

  const handleEnterStudio = () => {
    enableDemoMode();
    navigate('/dashboard');
  };

  return (
    <div className="min-h-[calc(100vh-5rem)] flex flex-col items-center justify-center px-4 py-12">
      {clerkEnabled ? (
        <div className="flex flex-col items-center gap-5">
          <SignIn
            routing="path"
            path="/sign-in"
            signUpUrl="/sign-up"
            fallbackRedirectUrl="/dashboard"
          />
          <button
            type="button"
            onClick={handleEnterStudio}
            className="glass-button inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[13px] font-medium"
          >
            Continue to Studio
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <div className="glass-strong max-w-sm w-full rounded-3xl p-8 text-center">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-white mb-2">
            Open AdPulse Studio
          </h1>
          <p className="text-[14px] text-[#A1A1AA] mb-6 leading-relaxed">
            Jump straight into the workspace and start generating your first ad.
          </p>
          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={handleEnterStudio}
              className="btn-primary inline-flex items-center justify-center gap-2 rounded-full py-3 text-[14px] font-semibold"
            >
              Start creating
              <ArrowRight className="h-4 w-4" />
            </button>
            <Link to="/" className="text-[12px] text-zinc-500 hover:text-zinc-200 transition">
              Back to home
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
