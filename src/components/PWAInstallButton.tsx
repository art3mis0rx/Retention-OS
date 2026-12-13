import { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'footer' | 'drawer';
}

export function PWAInstallButton({ variant = 'footer' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      {variant === 'drawer' ? (
        <button
          type="button"
          onClick={handleClick}
          className="w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-xl nav-item-m3 text-sm font-semibold ui-accent-text hover:bg-white/50 dark:hover:bg-white/10 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>Install App</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 hover:text-emerald-950 dark:text-emerald-300 dark:hover:text-emerald-100 transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Install App
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/45 backdrop-blur-xs p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md liquid-glass-strong ui-modal-sheet p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2.5 text-slate-900 dark:text-white">
                <Smartphone className="w-5 h-5 ui-accent-text shrink-0" />
                <h2 className="text-lg font-extrabold">Install JEE Recall OS</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center ui-icon-btn cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Install this app on your phone or computer for full-screen launch and offline access to your Vault, Trap Diary, and 1-3-7-21 reviews.
            </p>

            {isIOS ? (
              <div className="rounded-xl liquid-glass-inset p-4 space-y-2 text-sm text-slate-700 dark:text-slate-200">
                <p className="font-bold text-slate-900 dark:text-white">On iPhone or iPad (Safari)</p>
                <p>1. Open the app in Safari (not inside an embedded preview).</p>
                <p>2. Tap the Share button in the Safari toolbar.</p>
                <p>3. Scroll down and tap Add to Home Screen.</p>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-slate-700 dark:text-slate-200">
                <div className="rounded-xl liquid-glass-inset p-4 space-y-1.5">
                  <p className="font-bold text-slate-900 dark:text-white">On Android (Chrome)</p>
                  <p className="text-slate-600 dark:text-slate-300">
                    Open the shared app link in Chrome, tap the menu (three dots), and choose Install app or Add to Home screen.
                  </p>
                </div>
                <div className="rounded-xl liquid-glass-inset p-4 space-y-1.5">
                  <p className="font-bold text-slate-900 dark:text-white">On Desktop (Chrome / Edge)</p>
                  <p className="text-slate-600 dark:text-slate-300">
                    Open the app in its own browser tab and click the Install icon on the right side of the address bar.
                  </p>
                </div>
                <div className="rounded-xl liquid-glass-inset p-4 space-y-1.5">
                  <p className="font-bold text-slate-900 dark:text-white">On iPhone / iPad (Safari)</p>
                  <p className="text-slate-600 dark:text-slate-300">
                    Open in Safari, tap Share, then tap Add to Home Screen.
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[44px] ui-btn-primary px-4 py-2.5 text-sm font-bold cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
