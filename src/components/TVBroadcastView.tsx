import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Maximize2, Minimize2, Pause, Play, Users } from 'lucide-react';
import type { RoomStatePayload } from '../shared/types';
import { PitchCanvas } from './PitchCanvas';

interface TVBroadcastViewProps {
  roomState: RoomStatePayload | null;
  selfClientId?: string | null;
}

const FORMATION_LABEL: Record<string, string> = {
  kickoff: 'Kick-off',
  scrum_center: 'Center Scrum',
  scrum_left: 'Left Scrum 15m',
  scrum_right: 'Right Scrum 15m',
  lineout_left: 'Left Lineout',
  lineout_right: 'Right Lineout',
  dropout_22: '22m Dropout',
  dropout_goalline: 'Goal Line Dropout',
};

const ZONE_LABEL: Record<string, string> = {
  own5: 'Own 5m',
  own22: 'Own 22m',
  own10: 'Own 10m',
  halfway: '50m',
  opp10: 'Opp 10m',
  opp22: 'Opp 22m',
  opp5: 'Opp 5m',
};

export const TVBroadcastView: React.FC<TVBroadcastViewProps> = ({ roomState, selfClientId = null }) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrExpanded, setQrExpanded] = useState(false);

  const pin = roomState?.pin ?? '';
  const joinUrl = pin
    ? `${window.location.origin}/?pin=${encodeURIComponent(pin)}&view=controller&source=qr`
    : '';

  useEffect(() => {
    if (!joinUrl) return;
    let active = true;
    QRCode.toDataURL(joinUrl, {
      width: 240,
      margin: 1,
      color: {
        dark: '#061229',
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
  }, [joinUrl]);

  if (!roomState) {
    return (
      <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-[#0A1D3D] border border-[#1B3B73] flex flex-col items-center justify-center gap-3">
        <img
          src="/assets/aistudio/CN_Coach_Neps_Logo__1__733d1d79.png"
          alt="Pitch Tactics"
          className="h-10 w-auto object-contain opacity-90"
        />
        <p className="text-sm text-[#BAE6FD]">Starting team room broadcast…</p>
      </div>
    );
  }

  const memberCount = roomState.members.length;
  const replaySeconds = (roomState.replayIndex / 30).toFixed(1);
  const totalReplaySeconds = (roomState.recordFrameCount / 30).toFixed(1);

  return (
    <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-[#0B3D20] border border-[#1B3B73] shadow-2xl select-none">
      {/* Pure 16:9 Broadcast Pitch — Zero Coach Controls */}
      <PitchCanvas roomState={roomState} selfClientId={selfClientId} interactionMode="none" />

      {/* Top-Left Broadcast Scorebug (Brand Mark + Match Context) */}
      <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-3 px-3 py-1.5 rounded-lg bg-[#061229]/88 border border-[#1B3B73] backdrop-blur-sm">
        <img
          src="/assets/aistudio/coach_neps_logo_51f620c7.png"
          alt="Pitch Tactics"
          className="h-6 w-6 rounded object-cover"
        />
        <div className="flex items-center gap-2 text-xs text-[#F0F9FF]">
          <span className="font-display font-bold tracking-tight text-white">Pitch Tactics</span>
          <span className="text-[#2B5294]" aria-hidden="true">
            ·
          </span>
          <span className="text-[#BAE6FD]">
            {FORMATION_LABEL[roomState.config.formation] ?? roomState.config.formation}
          </span>
          <span className="text-[#2B5294]" aria-hidden="true">
            ·
          </span>
          <span className="text-[#7DD3FC]">
            {ZONE_LABEL[roomState.config.zone] ?? roomState.config.zone}
          </span>
          <span className="text-[#2B5294]" aria-hidden="true">
            ·
          </span>
          <span className="inline-flex items-center gap-1 font-mono-tabular text-[#FFFFFF]">
            <Users className="w-3.5 h-3.5 text-[#38BDF8]" />
            {memberCount}
          </span>
        </div>
      </div>

      {/* Top-Center Mode Banner: PAUSED / REPLAY / REC */}
      {roomState.mode === 'PAUSED' && (
        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 px-4 py-1.5 rounded-lg bg-[#061229]/95 border-2 border-[#FACC15] shadow-lg">
          <Pause className="w-4 h-4 text-[#FACC15] animate-paused-blink" />
          <span className="font-mono-tabular text-sm font-bold tracking-widest text-[#FACC15] animate-paused-blink">
            PAUSED — COACH BRIEFING
          </span>
        </div>
      )}

      {roomState.mode === 'REPLAY' && (
        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-3 px-4 py-1.5 rounded-lg bg-[#061229]/92 border border-[#38BDF8] shadow-lg">
          <Play className="w-3.5 h-3.5 text-[#38BDF8] fill-[#38BDF8]" />
          <span className="font-mono-tabular text-xs font-bold tracking-wider text-white">
            REPLAY {replaySeconds}s / {totalReplaySeconds}s
          </span>
        </div>
      )}

      {roomState.recording && roomState.mode === 'LIVE' && (
        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-1 rounded-lg bg-[#061229]/90 border border-[#F87171]">
          <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444]" />
          <span className="font-mono-tabular text-xs font-bold tracking-wider text-[#FFFFFF]">
            REC {(roomState.recordFrameCount / 30).toFixed(0)}s
          </span>
        </div>
      )}

      {/* Scannable QR Code & Room PIN Corner Widget */}
      <button
        type="button"
        onClick={() => setQrExpanded((prev) => !prev)}
        title={qrExpanded ? 'Minimize QR code' : 'Enlarge QR code for room'}
        className={`group absolute transition-all duration-200 flex items-center gap-2.5 rounded-xl bg-[#061229]/92 border border-[#2B5294] hover:border-[#38BDF8] text-left shadow-xl backdrop-blur-sm ${
          qrExpanded
            ? 'bottom-4 right-4 p-4 flex-col items-center'
            : 'bottom-3 right-3 p-2'
        }`}
      >
        {qrDataUrl ? (
          <img
            src={qrDataUrl}
            alt={`Scan to join room ${roomState.pin}`}
            className={`rounded-md bg-white p-1 ${qrExpanded ? 'w-40 h-40' : 'w-14 h-14'}`}
          />
        ) : (
          <div className={`rounded bg-[#102A56] ${qrExpanded ? 'w-40 h-40' : 'w-14 h-14'}`} />
        )}
        <div className={qrExpanded ? 'text-center' : 'pr-1'}>
          <div className="flex items-center justify-between gap-2 text-[10px] font-medium text-[#BAE6FD]">
            <span>Scan to Join</span>
            {qrExpanded ? (
              <Minimize2 className="w-3 h-3 text-[#7DD3FC]" />
            ) : (
              <Maximize2 className="w-3 h-3 text-[#7DD3FC] opacity-70 group-hover:opacity-100" />
            )}
          </div>
          <div className="font-mono-tabular text-base font-bold tracking-widest text-white">
            {roomState.pin}
          </div>
          {qrExpanded && (
            <div className="mt-1 text-[11px] text-[#7DD3FC]">
              Point phone camera · No login needed
            </div>
          )}
        </div>
      </button>
    </div>
  );
};
