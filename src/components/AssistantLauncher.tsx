import React, { Suspense, lazy, useState } from 'react';
import { Drawer, Loading } from './ui';
import { Icons } from './Icons';

const AiCustomizer = lazy(() => import('./AiCustomizer').then((m) => ({ default: m.AiCustomizer })));

/** Floating "Customize with AI" button for admins: opens the setup assistant next to whatever screen is open. */
export const AssistantLauncher: React.FC = () => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} title="Customize this CRM with AI" aria-label="Customize this CRM with AI"
        className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-brand-600 px-4 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-brand-700 focus:outline-none focus:ring-4 focus:ring-brand-500/30">
        <Icons.Sparkles className="h-4 w-4" /><span className="hidden sm:inline">Customize with AI</span>
      </button>
      {open && (
        <Drawer onClose={() => setOpen(false)} width="max-w-xl">
          <div className="flex h-full flex-col p-3">
            <div className="mb-2 flex items-center justify-between px-1">
              <p className="text-xs text-slate-500">Ask for menus, modules, fields, stages or wording. Nothing changes until you press <b>Apply</b>.</p>
              <button onClick={() => setOpen(false)} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-200" aria-label="Close"><Icons.X className="h-5 w-5" /></button>
            </div>
            <Suspense fallback={<Loading />}><AiCustomizer compact /></Suspense>
          </div>
        </Drawer>
      )}
    </>
  );
};

export default AssistantLauncher;
