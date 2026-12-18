import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Cast, Check, Copy, ExternalLink, Monitor, Radio, Tv, X } from 'lucide-react';
import type { CastConnectionState } from '../hooks/useScreenCast';

interface CastScreenModalProps {
  pin: string;
  tvUrl: string;
  supportsPresentationApi: boolean;
  castingState: CastConnectionState;
  castError: string | null;
  onStartWirelessCast: () => void;
  onStopWirelessCast: () => void;
  onClearError: () => void;
  onPreviewTvHere?: () => void;
  onClose: () => void;
}

export const CastScreenModal: React.FC<CastScreenModalProps> = ({
  pin,
  tvUrl,
  supportsPresentationApi,
  castingState,
  castError,
  onStartWirelessCast,
  onStopWirelessCast,
  onClearError,
  onPreviewTvHere,
  onClose,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!tvUrl) return;
    let active = true;
    QRCode.toDataURL(tvUrl, {
      width: 220,
      margin: 1,
      color: {
        dark: '#0D0D0D',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [tvUrl]);

  const handleCopyTvLink = () => {
    if (!tvUrl) return;
    navigator.clipboard?.writeText(tvUrl).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0D0D0D]/88 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 text-white"
      role="dialog"
      aria-modal="true"
      aria-label="Cast Coach Room to TV Screen"
    >
      <div className="w-full max-w-xl rounded-2xl bg-[#181818] border border-[#3A3A3A] shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 bg-[#181818] border-b border-[#2E2E2E] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#62A9F1]/15 border border-[#62A9F1]/40 flex items-center justify-center">
              <Cast className="w-4 h-4 text-[#62A9F1]" />
            </div>
            <div>
              <h2 className="font-display font-bold text-sm text-white leading-tight">
                Cast Pitch to Screen
              </h2>
              <p className="text-[11px] text-[#A1A1AA]">
                Keep Coach controls on this device · Room{' '}
                <span className="font-mono-tabular font-bold text-[#62A9F1]">{pin}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cast menu"
            className="h-9 w-9 rounded-lg bg-[#222222] border border-[#3A3A3A] hover:border-[#62A9F1] flex items-center justify-center text-[#E4E4E7] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex flex-col gap-3.5">
          {/* Option 1: Wireless Cast (Chromecast / Wireless Display via Presentation API) */}
          <div className="rounded-xl bg-[#0D0D0D] border border-[#2E2E2E] p-3.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Tv className="w-3.5 h-3.5 text-[#62A9F1]" />
                  <span>Wireless Cast (Chromecast / Google TV / Display)</span>
                </div>
                <p className="text-[11px] text-[#A1A1AA] mt-0.5">
                  Sends the clean 16:9 pitch straight to a TV while you stay in Coach mode.
                </p>
              </div>
              {castingState === 'connected' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#62A9F1]/20 border border-[#62A9F1] text-[10px] font-bold text-[#62A9F1] shrink-0">
                  <Radio className="w-3 h-3 animate-pulse" />
                  LIVE
                </span>
              )}
            </div>

            {castingState === 'connected' ? (
              <button
                type="button"
                onClick={onStopWirelessCast}
                className="h-10 px-4 rounded-lg bg-[#EF4444] hover:bg-[#DC2626] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <X className="w-4 h-4" />
                Stop Casting to TV
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClearError();
                  onStartWirelessCast();
                }}
                disabled={castingState === 'connecting'}
                className="h-10 px-4 rounded-lg bg-[#62A9F1] hover:bg-[#85BEFA] disabled:opacity-60 text-[#0D0D0D] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Cast className="w-4 h-4" />
                {castingState === 'connecting'
                  ? 'Connecting to Display…'
                  : supportsPresentationApi
                    ? 'Cast to Wireless Screen'
                    : 'Try Wireless Cast / Show TV Guide'}
              </button>
            )}

            {castError && (
              <p className="text-[11px] text-[#FACC15] leading-relaxed">{castError}</p>
            )}
          </div>

          {/* Option 2: Open TV Tab / Pair Any Smart TV, HDMI Screen or AirPlay Browser */}
          <div className="rounded-xl bg-[#0D0D0D] border border-[#2E2E2E] p-3.5 flex flex-col sm:flex-row items-center gap-3.5">
            <div className="shrink-0 flex flex-col items-center gap-1">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`Open TV Screen for room ${pin}`}
                  className="w-24 h-24 rounded-lg bg-white p-1"
                />
              ) : (
                <div className="w-24 h-24 rounded-lg bg-[#222222]" />
              )}
              <span className="text-[10px] text-[#A1A1AA]">Scan on TV / iPad</span>
            </div>

            <div className="flex-1 min-w-0 flex flex-col gap-2 w-full">
              <div>
                <div className="text-xs font-bold text-white">
                  Second Screen, HDMI Monitor or Smart TV Browser
                </div>
                <p className="text-[11px] text-[#A1A1AA] mt-0.5">
                  Open this TV-only link on a second screen, HDMI monitor, or Smart TV browser—no
                  Coach tools shown on the TV.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={tvUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3 rounded-lg bg-[#222222] hover:bg-[#2E2E2E] border border-[#3A3A3A] hover:border-[#62A9F1] text-xs font-semibold text-white flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#62A9F1]" />
                  Open TV Display Tab
                </a>

                <button
                  type="button"
                  onClick={handleCopyTvLink}
                  className="h-9 px-3 rounded-lg bg-[#222222] hover:bg-[#2E2E2E] border border-[#3A3A3A] hover:border-[#62A9F1] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#62A9F1]" />
                      Copied TV Link
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#62A9F1]" />
                      Copy TV Link
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Option 3: Local Screen Mirroring (Phone AirPlay / Smart View / HDMI Mirror) */}
          {onPreviewTvHere && (
            <div className="rounded-xl bg-[#0D0D0D] border border-[#2E2E2E] p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">
                  Mirroring this device via AirPlay / Smart View?
                </div>
                <div className="text-[11px] text-[#A1A1AA]">
                  Temporarily display the pure TV pitch here without leaving Coach mode.
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPreviewTvHere();
                }}
                className="h-9 px-3 rounded-lg bg-[#222222] hover:bg-[#2E2E2E] border border-[#3A3A3A] hover:border-[#62A9F1] text-xs font-semibold text-white flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Monitor className="w-3.5 h-3.5 text-[#62A9F1]" />
                TV Preview
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
