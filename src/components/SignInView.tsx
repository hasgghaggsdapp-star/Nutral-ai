import React, { useState } from 'react';
import { AlertCircle, ArrowRight, Cloud, ShieldCheck, Smartphone } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { NutralLogo } from './NutralLogo';

interface SignInViewProps {
  onSignIn: () => Promise<void>;
  isSigningIn: boolean;
  authError: string | null;
}

const HERO_IMAGE_PATH = '/src/assets/images/cloud_ai_workspace_hero_1796965697324.jpg';

export const SignInView: React.FC<SignInViewProps> = ({
  onSignIn,
  isSigningIn,
  authError,
}) => {
  const [imageError, setImageError] = useState(false);

  return (
    <div className="min-h-screen bg-black text-zinc-50 flex flex-col justify-between">
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-8">
        <div className="flex items-center gap-2.5 shrink-0">
          <NutralLogo size={24} className="text-zinc-50" />
          <span className="font-display text-lg font-bold tracking-tight text-zinc-50 whitespace-nowrap">
            Nutral.ai
          </span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <PWAInstallButton />
        </div>
      </header>

      <main className="w-full max-w-6xl mx-auto px-6 py-8 md:py-12 flex-1 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-0 items-stretch bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden">
          <div className="lg:col-span-6 p-8 md:p-12 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-400 mb-3">
                Nutral.ai Agent · MCP Connectors · Gmail Identity
              </p>
              <h1
                className="font-display text-3xl md:text-4xl font-bold tracking-tight text-zinc-50 leading-[1.15]"
                style={{ textWrap: 'balance' }}
              >
                Unified cloud AI agent synced to your Gmail.
              </h1>
              <p className="mt-4 text-base text-zinc-400 leading-relaxed max-w-lg">
                Sign in with Google to chat with an all-in-one cloud agent that writes multi-file code artifacts, understands attached files, and connects external models via MCP.
              </p>

              <div className="mt-8 space-y-4 border-t border-zinc-800 pt-6">
                <div className="flex items-start gap-3">
                  <span className="font-mono text-xs font-medium text-blue-400 pt-0.5 tabular-nums">01.</span>
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-100">Unified Agent &amp; MCP Connectors</h2>
                    <p className="text-sm text-zinc-400 mt-0.5">
                      One smart agent handles coding, research, and media—or connect external models and your own apps through the Connectors menu.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <span className="font-mono text-xs font-medium text-blue-400 pt-0.5 tabular-nums">02.</span>
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-100">Direct File Understanding</h2>
                    <p className="text-sm text-zinc-400 mt-0.5">
                      Attach images, videos, PDFs, or source files with the + button for deep contextual replies.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <span className="font-mono text-xs font-medium text-blue-400 pt-0.5 tabular-nums">03.</span>
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-100">Single First-User Developer Access</h2>
                    <p className="text-sm text-zinc-400 mt-0.5">
                      Only the very first Gmail account to sign in receives the Developer tag and user-history console.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-zinc-800">
              {authError && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2.5 rounded-lg border border-red-900 bg-red-950/60 px-3.5 py-2.5 text-sm text-red-300"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={isSigningIn}
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:bg-blue-700/60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="currentColor"
                      d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81"
                    />
                  </svg>
                  <span>{isSigningIn ? 'Signing in...' : 'Continue with Google (Gmail)'}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
                <PWAInstallButton variant="card" />
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-zinc-500" />
                  Verified Gmail login
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Cloud className="w-3.5 h-3.5 text-zinc-500" />
                  Cloud history sync
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-zinc-500" />
                  Installable mobile app
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 bg-zinc-900 relative min-h-[280px] lg:min-h-full">
            {!imageError ? (
              <img
                src={HERO_IMAGE_PATH}
                alt="Architectural frosted glass and brushed slate layers representing Nutral.ai cloud architecture"
                referrerPolicy="no-referrer"
                onError={() => setImageError(true)}
                className="w-full h-full lg:h-full object-cover block opacity-90"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-zinc-900 via-black to-zinc-950 flex items-center justify-center p-8">
                <div className="text-center">
                  <Cloud className="w-10 h-10 text-zinc-500 mx-auto mb-3" />
                  <p className="text-sm font-medium text-zinc-300">Nutral.ai Cloud Workspace</p>
                </div>
              </div>
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
          </div>
        </div>
      </main>

      <footer className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between text-xs text-zinc-500">
        <span>Nutral.ai</span>
        <span>Gmail-authenticated cloud workspace</span>
      </footer>
    </div>
  );
};
