import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Maximize2, Mic, Minimize2, Pause, Play, Users, Volume2, VolumeX } from 'lucide-react';
import { playTacticalSound, SquadVoiceManager, unlockAudio } from '../lib/audio';
import type { ClientMessage, RoomStatePayload } from '../shared/types';
import { PitchCanvas } from './PitchCanvas';

interface TVBroadcastViewProps {
  roomState: RoomStatePayload | null;
  selfClientId?: string | null;
  hostClientId?: string | null;
  suppressAudio?: boolean;
  sendHost?: (msg: ClientMessage) => void;
  registerHostRtcHandler?: (handler: (fromClientId: string, signal: unknown) => void) => void;
  registerHostVoiceChunkHandler?: (
    handler: (fromClientId: string, sampleRate: number, pcmBase64: string) => void,
  ) => void;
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

export const TVBroadcastView: React.FC<TVBroadcastViewProps> = ({
  roomState,
  selfClientId = null,
  hostClientId = null,
  suppressAudio = false,
  sendHost,
  registerHostRtcHandler,
  registerHostVoiceChunkHandler,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrExpanded, setQrExpanded] = useState(false);
  const [tvSoundOn, setTvSoundOn] = useState(false);
  const [tvAudioBlocked, setTvAudioBlocked] = useState(false);

  const hostVoiceRef = useRef<SquadVoiceManager | null>(null);
  const lastSoundIdRef = useRef<number>(0);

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
  }, [joinUrl]);

  useEffect(() => {
    if (!sendHost) return;
    const manager = new SquadVoiceManager({
      sendSignal: (targetClientId, signal) => {
        sendHost({ type: 'rtc:signal', targetClientId, signal });
      },
      onPlaybackBlocked: (blocked) => {
        setTvAudioBlocked(blocked);
      },
    });
    hostVoiceRef.current = manager;
    registerHostRtcHandler?.((fromId, signal) => {
      manager.handleSignal(fromId, signal).catch(() => {});
    });
    registerHostVoiceChunkHandler?.((fromId, sampleRate, pcmBase64) => {
      manager.handleVoiceChunk(fromId, sampleRate, pcmBase64);
    });
    return () => {
      manager.destroy();
      hostVoiceRef.current = null;
    };
  }, [sendHost, registerHostRtcHandler, registerHostVoiceChunkHandler]);

  const effectiveSoundOn = tvSoundOn && !suppressAudio;

  useEffect(() => {
    hostVoiceRef.current?.setSoundEnabled(effectiveSoundOn);
    if (sendHost) {
      sendHost({ type: 'host:sound_state', soundOn: effectiveSoundOn });
    }
  }, [effectiveSoundOn, sendHost]);

  useEffect(() => {
    if (!roomState || !hostClientId) return;
    if (!effectiveSoundOn) {
      hostVoiceRef.current?.syncPeers([], hostClientId);
      return;
    }
    hostVoiceRef.current?.syncPeers(roomState.members, hostClientId, {
      forceInitiateAll: true,
    });
  }, [roomState, hostClientId, effectiveSoundOn]);

  useEffect(() => {
    const evt = roomState?.lastSoundEvent;
    if (!evt || evt.id === lastSoundIdRef.current) return;
    lastSoundIdRef.current = evt.id;
    if (effectiveSoundOn) {
      playTacticalSound(evt.type).catch(() => {});
    }
  }, [roomState?.lastSoundEvent, effectiveSoundOn]);

  if (!roomState) {
    return (
      <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-[#181818] border border-[#2E2E2E] flex flex-col items-center justify-center gap-3">
        <img
          src="/assets/aistudio/CN_Coach_Neps_Logo__1__733d1d79.png"
          alt="Pitch Tactics"
          className="h-10 w-auto object-contain"
        />
        <p className="text-sm text-[#D4D4D8]">Starting team room broadcast…</p>
      </div>
    );
  }

  const memberCount = roomState.members.length;
  const activeMicCount = roomState.members.filter((m) => m.micOn).length;
  const replaySeconds = (roomState.replayIndex / 30).toFixed(1);
  const totalReplaySeconds = (roomState.recordFrameCount / 30).toFixed(1);

  return (
    <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-[#0B3D20] border border-[#2E2E2E] shadow-2xl select-none">
      {/* Pure 16:9 Broadcast Pitch — Zero Coach Controls */}
      <PitchCanvas roomState={roomState} selfClientId={selfClientId} interactionMode="none" />

      {/* Top-Left Broadcast Scorebug (Brand Mark + Match Context) */}
      <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-3 px-3 py-1.5 rounded-lg bg-[#181818]/92 border border-[#3A3A3A] backdrop-blur-sm">
        <img
          src="/assets/aistudio/coach_neps_logo_51f620c7.png"
          alt="Pitch Tactics"
          className="h-6 w-6 rounded object-cover"
        />
        <div className="flex items-center gap-2 text-xs text-white">
          <span className="font-display font-bold tracking-tight text-white">Pitch Tactics</span>
          <span className="text-[#52525B]" aria-hidden="true">
            ·
          </span>
          <span className="text-[#E4E4E7]">
            {FORMATION_LABEL[roomState.config.formation] ?? roomState.config.formation}
          </span>
          <span className="text-[#52525B]" aria-hidden="true">
            ·
          </span>
          <span className="text-[#62A9F1] font-semibold">
            {ZONE_LABEL[roomState.config.zone] ?? roomState.config.zone}
          </span>
          <span className="text-[#52525B]" aria-hidden="true">
            ·
          </span>
          <span className="inline-flex items-center gap-1 font-mono-tabular text-white">
            <Users className="w-3.5 h-3.5 text-[#62A9F1]" />
            {memberCount}
          </span>
          {activeMicCount > 0 && (
            <span className="inline-flex items-center gap-1 font-mono-tabular text-[#62A9F1]">
              <Mic className="w-3.5 h-3.5" />
              {activeMicCount}
            </span>
          )}
        </div>
      </div>

      {/* Top-Right TV Speaker Toggle (when audio isn't already handled by co-located controller) */}
      {sendHost && !suppressAudio && (
        <button
          type="button"
          onClick={() => {
            unlockAudio();
            setTvAudioBlocked(false);
            setTvSoundOn((prev) => !prev);
          }}
          title={tvSoundOn ? 'Mute TV Sound' : 'Enable TV Sound'}
          className={`absolute top-3 right-3 h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 backdrop-blur-sm transition-colors cursor-pointer ${
            tvSoundOn && tvAudioBlocked
              ? 'bg-[#FACC15] text-[#0D0D0D] border-white animate-pulse'
              : tvSoundOn
                ? 'bg-[#62A9F1] text-[#0D0D0D] border-[#62A9F1]'
                : 'bg-[#181818]/92 text-[#E4E4E7] border-[#3A3A3A] hover:border-[#62A9F1]'
          }`}
        >
          {tvSoundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">
            {tvSoundOn && tvAudioBlocked
              ? 'Tap to Unlock Audio'
              : tvSoundOn
                ? 'TV Sound On'
                : 'TV Sound'}
          </span>
        </button>
      )}

      {/* Top-Center Mode Banner: PAUSED / REPLAY / REC */}
      {roomState.mode === 'PAUSED' && (
        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 px-4 py-1.5 rounded-lg bg-[#0D0D0D]/95 border-2 border-[#FACC15] shadow-lg">
          <Pause className="w-4 h-4 text-[#FACC15] animate-paused-blink" />
          <span className="font-mono-tabular text-sm font-bold tracking-widest text-[#FACC15] animate-paused-blink">
            PAUSED — COACH BRIEFING
          </span>
        </div>
      )}

      {roomState.mode === 'REPLAY' && (
        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-3 px-4 py-1.5 rounded-lg bg-[#181818]/95 border border-[#62A9F1] shadow-lg">
          <Play className="w-3.5 h-3.5 text-[#62A9F1] fill-[#62A9F1]" />
          <span className="font-mono-tabular text-xs font-bold tracking-wider text-white">
            REPLAY {replaySeconds}s / {totalReplaySeconds}s
          </span>
        </div>
      )}

      {roomState.recording && roomState.mode === 'LIVE' && (
        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-1 rounded-lg bg-[#0D0D0D]/92 border border-[#EF4444]">
          <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444]" />
          <span className="font-mono-tabular text-xs font-bold tracking-wider text-white">
            REC {(roomState.recordFrameCount / 30).toFixed(0)}s
          </span>
        </div>
      )}

      {/* Scannable QR Code & Room PIN Corner Widget */}
      <button
        type="button"
        onClick={() => setQrExpanded((prev) => !prev)}
        title={qrExpanded ? 'Minimize QR code' : 'Enlarge QR code for room'}
        className={`group absolute transition-all duration-200 flex items-center gap-2.5 rounded-xl bg-[#181818]/94 border border-[#3A3A3A] hover:border-[#62A9F1] text-left shadow-xl backdrop-blur-sm ${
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
          <div className={`rounded bg-[#222222] ${qrExpanded ? 'w-40 h-40' : 'w-14 h-14'}`} />
        )}
        <div className={qrExpanded ? 'text-center' : 'pr-1'}>
          <div className="flex items-center justify-between gap-2 text-[10px] font-medium text-[#D4D4D8]">
            <span>Scan to Join</span>
            {qrExpanded ? (
              <Minimize2 className="w-3 h-3 text-[#62A9F1]" />
            ) : (
              <Maximize2 className="w-3 h-3 text-[#62A9F1] opacity-80 group-hover:opacity-100" />
            )}
          </div>
          <div className="font-mono-tabular text-base font-bold tracking-widest text-white">
            {roomState.pin}
          </div>
          {qrExpanded && (
            <div className="mt-1 text-[11px] text-[#62A9F1]">
              Point phone camera · No login needed
            </div>
          )}
        </div>
      </button>
    </div>
  );
};
