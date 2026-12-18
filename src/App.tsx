import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Cast, Check, Copy, Monitor, Smartphone, SplitSquareVertical } from 'lucide-react';
import { CastScreenModal } from './components/CastScreenModal';
import { FullScreenButton } from './components/FullScreenButton';
import { JoinModal } from './components/JoinModal';
import { PhoneController } from './components/PhoneController';
import { TVBroadcastView } from './components/TVBroadcastView';
import { useFullscreen } from './hooks/useFullscreen';
import { useRoomSocket } from './hooks/useRoomSocket';
import { useScreenCast } from './hooks/useScreenCast';
import type { TeamSide, UserRole } from './shared/types';

type PreviewLayoutMode = 'split' | 'tv' | 'controller';

function detectTouchMobileOrTablet(): boolean {
  if (typeof window === 'undefined') return false;
  const isCoarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const shortSide = Math.min(window.innerWidth, window.innerHeight);
  return (isCoarse && shortSide <= 1024) || window.innerWidth < 860 || window.innerHeight < 520;
}

function readUrlParams(): {
  urlPin: string;
  urlView: PreviewLayoutMode | null;
  joinedViaQr: boolean;
} {
  const params = new URLSearchParams(window.location.search);
  const pin = (params.get('pin') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const view = params.get('view');
  const source = params.get('source');
  const urlView: PreviewLayoutMode | null =
    view === 'controller' || view === 'tv' || view === 'split' ? view : null;
  return {
    urlPin: pin,
    urlView,
    joinedViaQr: source === 'qr',
  };
}

export default function App() {
  const [{ urlPin, urlView, joinedViaQr }] = useState(() => readUrlParams());
  const [isMobileViewport, setIsMobileViewport] = useState(() => detectTouchMobileOrTablet());
  const { enterFullscreen } = useFullscreen();

  const [layoutMode, setLayoutMode] = useState<PreviewLayoutMode>(() => {
    if (urlView) return urlView;
    if (detectTouchMobileOrTablet()) return 'controller';
    return 'split';
  });

  const [copiedLink, setCopiedLink] = useState(false);
  const [mobileHostMode, setMobileHostMode] = useState(false);
  const [desktopCastModalOpen, setDesktopCastModalOpen] = useState(false);

  const rtcHandlerRef = useRef<((fromClientId: string, signal: unknown) => void) | null>(null);
  const registerRtcHandler = useCallback(
    (handler: (fromClientId: string, signal: unknown) => void) => {
      rtcHandlerRef.current = handler;
    },
    [],
  );

  const voiceChunkHandlerRef = useRef<
    ((fromClientId: string, sampleRate: number, pcmBase64: string) => void) | null
  >(null);
  const registerVoiceChunkHandler = useCallback(
    (handler: (fromClientId: string, sampleRate: number, pcmBase64: string) => void) => {
      voiceChunkHandlerRef.current = handler;
    },
    [],
  );

  const hostRtcHandlerRef = useRef<((fromClientId: string, signal: unknown) => void) | null>(null);
  const registerHostRtcHandler = useCallback(
    (handler: (fromClientId: string, signal: unknown) => void) => {
      hostRtcHandlerRef.current = handler;
    },
    [],
  );

  const hostVoiceChunkHandlerRef = useRef<
    ((fromClientId: string, sampleRate: number, pcmBase64: string) => void) | null
  >(null);
  const registerHostVoiceChunkHandler = useCallback(
    (handler: (fromClientId: string, sampleRate: number, pcmBase64: string) => void) => {
      hostVoiceChunkHandlerRef.current = handler;
    },
    [],
  );

  // 1. TV Broadcast Host WebSocket
  const hostSocket = useRoomSocket({
    onRtcSignal: (fromId, signal) => hostRtcHandlerRef.current?.(fromId, signal),
    onVoiceChunk: (fromId, sampleRate, pcmBase64) =>
      hostVoiceChunkHandlerRef.current?.(fromId, sampleRate, pcmBase64),
  });
  const hostEnabled = layoutMode === 'split' || layoutMode === 'tv' || mobileHostMode;

  useEffect(() => {
    if (!hostEnabled) return;
    if (hostSocket.connected && !hostSocket.attachment) {
      hostSocket.send({
        type: 'host:create_or_attach',
        pin: urlPin.length === 6 ? urlPin : undefined,
      });
    }
  }, [hostEnabled, hostSocket.connected, hostSocket.attachment, hostSocket.send, urlPin]);

  // 2. Phone Controller WebSocket
  const controllerSocket = useRoomSocket({
    onRtcSignal: (fromId, signal) => rtcHandlerRef.current?.(fromId, signal),
    onVoiceChunk: (fromId, sampleRate, pcmBase64) =>
      voiceChunkHandlerRef.current?.(fromId, sampleRate, pcmBase64),
  });

  useEffect(() => {
    const targetPin = controllerSocket.roomState?.pin;
    if (
      layoutMode === 'split' &&
      targetPin &&
      hostSocket.connected &&
      hostSocket.attachment?.pin &&
      hostSocket.attachment.pin !== targetPin
    ) {
      hostSocket.send({ type: 'host:create_or_attach', pin: targetPin });
    }
  }, [
    layoutMode,
    controllerSocket.roomState?.pin,
    hostSocket.connected,
    hostSocket.attachment?.pin,
    hostSocket.send,
  ]);

  useEffect(() => {
    const onResize = () => {
      const mobile = detectTouchMobileOrTablet();
      setIsMobileViewport(mobile);
      if (mobile && !urlView) {
        setLayoutMode('controller');
      }
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, [urlView]);

  const activePin = useMemo(() => {
    if (controllerSocket.roomState?.pin) return controllerSocket.roomState.pin;
    if (urlPin.length === 6) return urlPin;
    return hostSocket.attachment?.pin ?? hostSocket.roomState?.pin ?? '';
  }, [
    controllerSocket.roomState?.pin,
    urlPin,
    hostSocket.attachment?.pin,
    hostSocket.roomState?.pin,
  ]);

  const desktopCast = useScreenCast(activePin);

  const handleJoinController = useCallback(
    (params: {
      pin: string;
      createRoom?: boolean;
      name: string;
      role: UserRole;
      passcode?: string;
      team: TeamSide | null;
      jersey: number | null;
    }) => {
      controllerSocket.send({
        type: 'member:join',
        pin: params.pin,
        createRoom: params.createRoom,
        name: params.name,
        role: params.role,
        passcode: params.passcode,
        team: params.team,
        jersey: params.jersey,
      });
    },
    [controllerSocket.send],
  );

  const handleCopyInviteLink = () => {
    if (!activePin) return;
    const shareUrl = `${window.location.origin}/?pin=${encodeURIComponent(activePin)}&view=controller`;
    navigator.clipboard?.writeText(shareUrl).then(() => {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    });
  };

  // Dedicated TV Cast / Second-Screen Broadcast Receiver (?pin=XXXXXX&view=tv)
  if (urlView === 'tv') {
    return (
      <main className="fixed inset-0 w-screen h-[100dvh] bg-[#0D0D0D] safe-area-shell flex items-center justify-center p-2 sm:p-4 overflow-hidden">
        <div className="w-full max-w-[1440px] max-h-full flex items-center justify-center">
          <TVBroadcastView
            roomState={hostSocket.roomState}
            hostClientId={hostSocket.attachment?.clientId}
            sendHost={hostSocket.send}
            registerHostRtcHandler={registerHostRtcHandler}
            registerHostVoiceChunkHandler={registerHostVoiceChunkHandler}
          />
        </div>
        <div className="fixed bottom-3 left-3 z-20 opacity-75 hover:opacity-100 transition-opacity">
          <FullScreenButton compact />
        </div>
      </main>
    );
  }

  // Pure Mobile / Tablet / QR-Scan Full-Screen Controller Mode
  if (isMobileViewport || urlView === 'controller') {
    if (mobileHostMode && !joinedViaQr && urlView !== 'controller') {
      return (
        <main className="fixed inset-0 w-screen h-[100dvh] bg-[#0D0D0D] safe-area-shell flex flex-col items-center justify-between p-2 sm:p-3 gap-2 overflow-hidden">
          <div className="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#181818] border border-[#2E2E2E] shrink-0">
            <img
              src="/assets/aistudio/CN_Coach_Neps_Logo__1__733d1d79.png"
              alt="Pitch Tactics"
              className="h-7 w-auto object-contain"
            />
            <div className="flex items-center gap-1.5">
              <FullScreenButton compact />
              <button
                type="button"
                onClick={() => setMobileHostMode(false)}
                className="h-9 px-3 rounded-lg bg-[#222222] border border-[#3A3A3A] hover:border-[#62A9F1] text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <Smartphone className="w-3.5 h-3.5 text-[#62A9F1]" />
                Back to Join Pad
              </button>
            </div>
          </div>
          <div className="w-full flex-1 min-h-0 flex items-center justify-center">
            <TVBroadcastView
              roomState={hostSocket.roomState}
              hostClientId={hostSocket.attachment?.clientId}
              sendHost={hostSocket.send}
              registerHostRtcHandler={registerHostRtcHandler}
              registerHostVoiceChunkHandler={registerHostVoiceChunkHandler}
            />
          </div>
        </main>
      );
    }

    const isJoined =
      controllerSocket.attachment &&
      !controllerSocket.attachment.isHost &&
      controllerSocket.roomState;

    return (
      <main className="fixed inset-0 w-screen h-[100dvh] bg-[#0D0D0D] overflow-hidden safe-area-shell">
        {isJoined && controllerSocket.roomState && controllerSocket.attachment ? (
          <PhoneController
            roomState={controllerSocket.roomState}
            selfClientId={controllerSocket.attachment.clientId}
            role={controllerSocket.attachment.role === 'coach' ? 'coach' : 'player'}
            connected={controllerSocket.connected}
            send={controllerSocket.send}
            onLeave={() => controllerSocket.resetSession()}
            registerRtcHandler={registerRtcHandler}
            registerVoiceChunkHandler={registerVoiceChunkHandler}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
            <JoinModal
              initialPin={activePin}
              errorMessage={controllerSocket.errorMessage}
              onClearError={controllerSocket.clearError}
              onJoin={handleJoinController}
              onEnterFullscreen={() => {
                enterFullscreen().catch(() => {});
              }}
              onHostTv={
                !joinedViaQr && urlView !== 'controller'
                  ? () => setMobileHostMode(true)
                  : undefined
              }
            />
          </div>
        )}
      </main>
    );
  }

  const controllerJoined =
    controllerSocket.attachment &&
    !controllerSocket.attachment.isHost &&
    controllerSocket.roomState;

  return (
    <div className="min-h-screen bg-[#0D0D0D] text-white flex flex-col">
      {/* Clean 3-Zone Desktop Top Bar (#181818 matches CN logo background seamlessly) */}
      <header className="flex items-center justify-between gap-8 px-6 py-2.5 bg-[#181818] border-b border-[#2E2E2E] shrink-0">
        {/* Zone 1: Brand Wordmark & Attached Logo */}
        <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
          <img
            src="/assets/aistudio/CN_Coach_Neps_Logo__1__733d1d79.png"
            alt="Pitch Tactics"
            className="h-8 w-auto object-contain"
          />
        </div>

        {/* Zone 2: View Mode Segmented Control */}
        <nav
          aria-label="Preview Layout"
          className="flex items-center gap-1 p-1 rounded-xl bg-[#0D0D0D] border border-[#2E2E2E] shrink-0"
        >
          <button
            type="button"
            onClick={() => setLayoutMode('split')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              layoutMode === 'split'
                ? 'bg-[#62A9F1] text-[#0D0D0D]'
                : 'text-[#D4D4D8] hover:text-white'
            }`}
          >
            <SplitSquareVertical className="w-3.5 h-3.5" />
            Split Preview
          </button>
          <button
            type="button"
            onClick={() => setLayoutMode('tv')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              layoutMode === 'tv'
                ? 'bg-[#62A9F1] text-[#0D0D0D]'
                : 'text-[#D4D4D8] hover:text-white'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            TV Only
          </button>
          <button
            type="button"
            onClick={() => setLayoutMode('controller')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              layoutMode === 'controller'
                ? 'bg-[#62A9F1] text-[#0D0D0D]'
                : 'text-[#D4D4D8] hover:text-white'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            Phone Controller Only
          </button>
        </nav>

        {/* Zone 3: Primary Actions (Cast to Screen & Copy Team Join Link) */}
        <div className="flex items-center gap-2 shrink-0">
          <FullScreenButton compact />
          {activePin && (
            <button
              type="button"
              onClick={() => setDesktopCastModalOpen(true)}
              title="Cast pitch to TV, Chromecast, or second monitor"
              className={`h-9 px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                desktopCast.castingState === 'connected'
                  ? 'bg-[#62A9F1] text-[#0D0D0D] border-[#62A9F1]'
                  : 'bg-[#222222] hover:bg-[#2E2E2E] border-[#3A3A3A] hover:border-[#62A9F1] text-white'
              }`}
            >
              <Cast className="w-3.5 h-3.5 text-current" />
              <span>{desktopCast.castingState === 'connected' ? 'Casting TV' : 'Cast TV'}</span>
            </button>
          )}
          {activePin && (
            <button
              type="button"
              onClick={handleCopyInviteLink}
              className="h-9 px-3.5 rounded-lg bg-[#222222] hover:bg-[#2E2E2E] border border-[#3A3A3A] hover:border-[#62A9F1] text-xs font-semibold text-white flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#62A9F1]" />
                  <span>Copied Link ({activePin})</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#62A9F1]" />
                  <span>
                    Copy Join Link ·{' '}
                    <span className="font-mono-tabular font-bold">{activePin}</span>
                  </span>
                </>
              )}
            </button>
          )}
        </div>
      </header>

      {/* Main Content Stage */}
      <main className="flex-1 flex flex-col items-center justify-start p-4 lg:p-6 gap-5 max-w-[1280px] w-full mx-auto">
        {/* TOP: 16:9 Horizontal TV Broadcast Pitch (Zero Coach Tools!) */}
        {(layoutMode === 'split' || layoutMode === 'tv') && (
          <section
            aria-label="TV Broadcast Pitch"
            className={
              layoutMode === 'tv' ? 'w-full max-w-6xl mx-auto my-auto' : 'w-full max-w-5xl mx-auto'
            }
          >
            <TVBroadcastView
              roomState={hostSocket.roomState}
              selfClientId={controllerJoined ? controllerSocket.attachment?.clientId : null}
              hostClientId={hostSocket.attachment?.clientId}
              suppressAudio={Boolean(controllerJoined && layoutMode === 'split')}
              sendHost={hostSocket.send}
              registerHostRtcHandler={registerHostRtcHandler}
              registerHostVoiceChunkHandler={registerHostVoiceChunkHandler}
            />
          </section>
        )}

        {/* BOTTOM: Realistic Landscape Phone Frame Remote Controller */}
        {(layoutMode === 'split' || layoutMode === 'controller') && (
          <section
            aria-label="Landscape Phone Remote Controller"
            className={`w-full flex flex-col items-center ${
              layoutMode === 'controller' ? 'my-auto py-4' : ''
            }`}
          >
            {/* Realistic Landscape Phone Bezel */}
            <div className="w-full max-w-[760px] rounded-[28px] p-3 bg-[#181818] border-2 border-[#3A3A3A] shadow-2xl flex items-center gap-2.5">
              {/* Left Phone Speaker/Camera Notch */}
              <div className="hidden sm:flex flex-col items-center justify-center gap-2 w-4 shrink-0">
                <div className="w-2 h-2 rounded-full bg-[#2E2E2E]" />
                <div className="w-1.5 h-10 rounded-full bg-[#2E2E2E]" />
              </div>

              {/* Phone Screen Viewport (Landscape aspect) */}
              <div className="flex-1 h-[340px] sm:h-[360px] rounded-[18px] overflow-hidden border border-[#2E2E2E] bg-[#0D0D0D]">
                {controllerJoined && controllerSocket.roomState && controllerSocket.attachment ? (
                  <PhoneController
                    roomState={controllerSocket.roomState}
                    selfClientId={controllerSocket.attachment.clientId}
                    role={controllerSocket.attachment.role === 'coach' ? 'coach' : 'player'}
                    connected={controllerSocket.connected}
                    compactFrame
                    send={controllerSocket.send}
                    onLeave={() => controllerSocket.resetSession()}
                    registerRtcHandler={registerRtcHandler}
                    registerVoiceChunkHandler={registerVoiceChunkHandler}
                  />
                ) : (
                  <JoinModal
                    initialPin={activePin}
                    compact
                    errorMessage={controllerSocket.errorMessage}
                    onClearError={controllerSocket.clearError}
                    onJoin={handleJoinController}
                  />
                )}
              </div>

              {/* Right Phone Home Bar */}
              <div className="hidden sm:flex items-center justify-center w-2 shrink-0">
                <div className="w-1 h-14 rounded-full bg-[#3A3A3A]" />
              </div>
            </div>
          </section>
        )}
      </main>

      {desktopCastModalOpen && activePin && (
        <CastScreenModal
          pin={activePin}
          tvUrl={desktopCast.tvUrl}
          supportsPresentationApi={desktopCast.supportsPresentationApi}
          castingState={desktopCast.castingState}
          castError={desktopCast.castError}
          onStartWirelessCast={desktopCast.startWirelessCast}
          onStopWirelessCast={desktopCast.stopWirelessCast}
          onClearError={desktopCast.clearCastError}
          onPreviewTvHere={() => setLayoutMode('tv')}
          onClose={() => setDesktopCastModalOpen(false)}
        />
      )}
    </div>
  );
}
