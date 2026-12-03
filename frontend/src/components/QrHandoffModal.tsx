import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { AlertCircle, Check, Copy, Smartphone, X } from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';

export function QrHandoffModal() {
  const { qrModalOpen, setQrModalOpen, currentSeq, stateHash } = useWorkspaceStore();
  const [baseOrigin, setBaseOrigin] = useState(window.location.origin);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (qrModalOpen) {
      setBaseOrigin(window.location.origin);
      setCopied(false);
    }
  }, [qrModalOpen]);

  if (!qrModalOpen) return null;

  const cleanOrigin = baseOrigin.replace(/\/+$/, '');
  const handoffUrl = `${cleanOrigin}/?device=judge-phone&label=Judge+Mobile`;
  const isLocalhost = /localhost|127\.0\.0\.1/i.test(cleanOrigin);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(handoffUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked on insecure context
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Cross-Device QR Hand-Off
              </h3>
              <p className="text-[11px] text-slate-500">
                Scan on any phone to resume seq #{currentSeq} · {stateHash}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setQrModalOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 flex flex-col items-center">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <QRCodeSVG value={handoffUrl} size={196} level="M" />
          </div>

          <div className="mt-4 w-full space-y-2">
            <label className="block text-[11px] font-medium text-slate-600">
              Network Origin (use your Vite Network IP for phone scanning)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={baseOrigin}
                onChange={(e) => setBaseOrigin(e.target.value)}
                placeholder="http://192.168.x.x:5173"
                className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            {isLocalhost && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Phones cannot reach <strong>localhost</strong>. Paste the{' '}
                  <code className="font-mono font-semibold">http://192.168.x.x:5173</code> URL from
                  your Vite terminal while both devices share the same hotspot or Wi-Fi.
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}