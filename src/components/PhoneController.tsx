import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Crosshair,
  LogOut,
  Mic,
  MicOff,
  Monitor,
  Pause,
  RotateCw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { playTacticalSound, SquadVoiceManager, unlockAudio } from '../lib/audio';
import type { ClientMessage, RoomStatePayload, TeamSide, UserRole } from '../shared/types';
import { CoachDrawer } from './CoachDrawer';
import { PitchCanvas } from './PitchCanvas';

interface PhoneControllerProps {
  roomState: RoomStatePayload;
  selfClientId: string;
  role: UserRole;
  joinedViaQr: boolean;
  compactFrame?: boolean;
  send: (msg: ClientMessage) => void;
  onLeave: () => void;
  registerRtcHandler?: (handler: (fromClientId: string, signal: unknown) => void) => void;
}

export const PhoneController: React.FC<PhoneControllerProps> = ({
  roomState,
  selfClientId,
  role,
  joinedViaQr,
  compactFrame = false,
  send,
  onLeave,
  registerRtcHandler,
}) => {
  const [micOn, setMicOn] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [ballTapMode, setBallTapMode] = useState(false);
  const [showPitchWithController, setShowPitchWithController] = useState(false);
  const [coachDrawerOpen, setCoachDrawerOpen] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);

  // Virtual Analog Thumbstick State
  const stickZoneRef = useRef<HTMLDivElement | null>(null);
  const stickPointerIdRef = useRef<number | null>(null);
  const [stickOffset, setStickOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const aimVecRef = useRef<{ vx: number; vy: number }>({ vx: 0, vy: 0 });
  const lastRunDirRef = useRef<{ vx: number; vy: number; at: number }>({ vx: 0, vy: 0, at: 0 });
  const [aimAngleDeg, setAimAngleDeg] = useState<number | null>(null);
  const lastMoveSentRef = useRef<number>(0);

  // WebRTC Voice Manager
  const voiceRef = useRef<SquadVoiceManager | null>(null);
  const lastSoundIdRef = useRef<number>(0);

  const selfMember = useMemo(
    () => roomState.members.find((m) => m.clientId === selfClientId) ?? null,
    [roomState.members, selfClientId],
  );

  const selfPlayer = useMemo(
    () => roomState.players.find((p) => p.controlledByClientId === selfClientId) ?? null,
    [roomState.players, selfClientId],
  );

  const hasBall = Boolean(selfPlayer && roomState.ball.carrierId === selfPlayer.id);
  const isPaused = roomState.mode === 'PAUSED';
  const isReplay = roomState.mode === 'REPLAY';
  const isMicLocked = role === 'player' && (roomState.muteAll || isPaused);

  // Detect portrait orientation on actual mobile screens
  useEffect(() => {
    if (compactFrame) return;
    const checkOrientation = () => {
      setIsPortraitMobile(window.innerWidth < 680 && window.innerHeight > window.innerWidth);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    return () => window.removeEventListener('resize', checkOrientation);
  }, [compactFrame]);

  // Setup WebRTC voice manager
  useEffect(() => {
    const manager = new SquadVoiceManager((targetClientId, signal) => {
      send({ type: 'rtc:signal', targetClientId, signal });
    });
    voiceRef.current = manager;
    registerRtcHandler?.((fromId, signal) => {
      manager.handleSignal(fromId, signal).catch(() => {});
    });
    return () => {
      manager.destroy();
      voiceRef.current = null;
    };
  }, [send, registerRtcHandler]);

  // Sync audio mute state
  useEffect(() => {
    voiceRef.current?.setSoundEnabled(soundOn);
  }, [soundOn]);

  // Enforce server Mute All on player mic
  useEffect(() => {
    if (isMicLocked && micOn) {
      setMicOn(false);
      voiceRef.current?.setMicEnabled(false, [], selfClientId).catch(() => {});
    }
  }, [isMicLocked, micOn, selfClientId]);

  // Play tactical audio cues when Sound is ON
  useEffect(() => {
    const evt = roomState.lastSoundEvent;
    if (!evt || evt.id === lastSoundIdRef.current) return;
    lastSoundIdRef.current = evt.id;
    if (soundOn) {
      playTacticalSound(evt.type);
    }
  }, [roomState.lastSoundEvent, soundOn]);

  const emitMove = useCallback(
    (vx: number, vy: number, force = false) => {
      aimVecRef.current = { vx, vy };
      const mag = Math.hypot(vx, vy);
      if (mag >= 0.12) {
        lastRunDirRef.current = { vx: vx / mag, vy: vy / mag, at: performance.now() };
        setAimAngleDeg((Math.atan2(vy, vx) * 180) / Math.PI);
      } else {
        setAimAngleDeg(null);
      }
      const now = performance.now();
      if (force || now - lastMoveSentRef.current >= 33) {
        lastMoveSentRef.current = now;
        send({ type: 'player:move', vx, vy });
      }
    },
    [send],
  );

  // Keyboard WASD / Arrow support for desktop Split Preview testing
  useEffect(() => {
    const keys = new Set<string>();
    const updateFromKeys = () => {
      let vx = 0;
      let vy = 0;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) vx -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) vx += 1;
      if (keys.has('ArrowUp') || keys.has('KeyW')) vy -= 1;
      if (keys.has('ArrowDown') || keys.has('KeyS')) vy += 1;
      if (vx !== 0 || vy !== 0) {
        const mag = Math.hypot(vx, vy);
        emitMove(vx / mag, vy / mag, true);
        setStickOffset({ x: (vx / mag) * 32, y: (vy / mag) * 32 });
      } else if (stickPointerIdRef.current === null) {
        emitMove(0, 0, true);
        setStickOffset({ x: 0, y: 0 });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'SELECT'
      ) {
        return;
      }
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) {
        keys.add(e.code);
        updateFromKeys();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (keys.delete(e.code)) {
        updateFromKeys();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [emitMove]);

  const handleStickPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const zone = stickZoneRef.current;
    if (!zone) return;
    const rect = zone.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxRadius = rect.width * 0.36;

    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, maxRadius);
    const angle = Math.atan2(dy, dx);

    const ox = dist > 0 ? Math.cos(angle) * clampedDist : 0;
    const oy = dist > 0 ? Math.sin(angle) * clampedDist : 0;
    setStickOffset({ x: ox, y: oy });

    const normMag = maxRadius > 0 ? clampedDist / maxRadius : 0;
    if (normMag < 0.08) {
      emitMove(0, 0);
    } else {
      emitMove(Math.cos(angle) * normMag, Math.sin(angle) * normMag);
    }
  };

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    unlockAudio();
    if (stickPointerIdRef.current !== null) return;
    stickPointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    handleStickPointer(e);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerIdRef.current !== e.pointerId) return;
    handleStickPointer(e);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerIdRef.current !== e.pointerId) return;
    stickPointerIdRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    setStickOffset({ x: 0, y: 0 });
    emitMove(0, 0, true);
  };

  const toggleMic = async () => {
    unlockAudio();
    if (isMicLocked) return;
    const next = !micOn;
    setMicError(null);
    if (next) {
      const peerIds = roomState.members.map((m) => m.clientId);
      const granted = await voiceRef.current?.setMicEnabled(true, peerIds, selfClientId);
      if (!granted) {
        setMicError('Mic blocked by browser');
        setMicOn(false);
        send({ type: 'member:audio_state', micOn: false, soundOn });
        return;
      }
    } else {
      await voiceRef.current?.setMicEnabled(false, [], selfClientId);
    }
    setMicOn(next);
    send({ type: 'member:audio_state', micOn: next, soundOn });
  };

  const toggleSound = () => {
    unlockAudio();
    const next = !soundOn;
    setSoundOn(next);
    send({ type: 'member:audio_state', micOn, soundOn: next });
  };

  // Build Jersey dropdown options
  const jerseyOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string; disabled: boolean }> = [
      { value: 'observer', label: 'Observer', disabled: false },
    ];
    const teams: TeamSide[] = roomState.config.twoTeams ? ['home', 'away'] : ['home'];
    for (const t of teams) {
      for (let j = 1; j <= roomState.config.playersPerTeam; j++) {
        const p = roomState.players.find((pl) => pl.id === `${t}-${j}`);
        const takenByOther = Boolean(
          p?.controlledByClientId && p.controlledByClientId !== selfClientId,
        );
        opts.push({
          value: `${t}-${j}`,
          label: `${t === 'home' ? 'Blue' : 'Red'} #${j}${
            takenByOther ? ` (${p?.controllerName ?? 'Taken'})` : ''
          }`,
          disabled: takenByOther,
        });
      }
    }
    return opts;
  }, [roomState.config, roomState.players, selfClientId]);

  const currentJerseyValue =
    selfMember?.team && selfMember?.jersey ? `${selfMember.team}-${selfMember.jersey}` : 'observer';

  const handleJerseyChange = (val: string) => {
    if (val === 'observer') {
      send({ type: 'member:select_jersey', team: null, jersey: null });
      return;
    }
    const [team, numStr] = val.split('-');
    send({
      type: 'member:select_jersey',
      team: team as TeamSide,
      jersey: Number(numStr),
    });
  };

  // CRITICAL: Players who scanned QR code ONLY get the controller (no field preview toggle).
  // Players who joined via team code/link get the option to toggle Pitch + Controller.
  const canTogglePitchView = !joinedViaQr || role === 'coach';

  return (
    <div className="relative w-full h-full bg-[#061229] text-white flex flex-col justify-between overflow-hidden select-none">
      {/* Rotate-sideways hint when held vertically on mobile */}
      {isPortraitMobile && (
        <div className="bg-[#102A56] border-b border-[#38BDF8]/50 px-3 py-1.5 flex items-center justify-center gap-2 text-xs text-[#BAE6FD] shrink-0">
          <RotateCw className="w-3.5 h-3.5 text-[#38BDF8]" />
          <span>Rotate phone sideways for landscape gamepad layout</span>
        </div>
      )}

      {/* Top Compact Status Strip */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#0A1D3D] border-b border-[#1B3B73] shrink-0 overflow-x-auto">
        {/* Left: Brand, PIN, Mode, Role */}
        <div className="flex items-center gap-2 shrink-0">
          <img
            src="/assets/aistudio/coach_neps_logo_51f620c7.png"
            alt="Pitch Tactics"
            className="w-6 h-6 rounded shrink-0"
          />
          <span className="font-mono-tabular text-xs font-bold tracking-wider text-white">
            {roomState.pin}
          </span>
          <span className="text-[#2B5294]" aria-hidden="true">
            ·
          </span>
          <span
            className={`font-mono-tabular text-[11px] font-bold px-2 py-0.5 rounded ${
              isPaused
                ? 'bg-[#FACC15] text-[#061229] animate-paused-blink'
                : isReplay
                  ? 'bg-[#38BDF8] text-[#061229]'
                  : 'bg-[#102A56] text-[#7DD3FC] border border-[#2B5294]'
            }`}
          >
            {roomState.mode}
          </span>
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#BAE6FD]">
            {role}
          </span>
        </div>

        {/* Center/Right: Jersey Dropdown, Audio Toggles, Optional View Toggle, Coach Tools (Coach only), Leave */}
        <div className="flex items-center gap-1.5 shrink-0">
          <select
            aria-label="Select jersey"
            value={currentJerseyValue}
            onChange={(e) => handleJerseyChange(e.target.value)}
            className="h-9 px-2 rounded-lg bg-[#102A56] border border-[#2B5294] text-xs font-semibold text-white focus:border-[#38BDF8] focus:outline-none"
          >
            {jerseyOptions.map((opt) => (
              <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={isMicLocked}
            onClick={toggleMic}
            title={isMicLocked ? 'Muted by Coach' : micOn ? 'Mute mic' : 'Turn mic on'}
            className={`h-9 min-w-[40px] px-2.5 rounded-lg border flex items-center justify-center gap-1 text-xs font-semibold transition-colors ${
              isMicLocked
                ? 'bg-[#061229] text-[#F87171]/60 border-[#1B3B73] cursor-not-allowed'
                : micOn
                  ? 'bg-[#38BDF8] text-[#061229] border-[#38BDF8]'
                  : 'bg-[#102A56] text-[#BAE6FD] border-[#2B5294] hover:border-[#38BDF8]'
            }`}
          >
            {micOn && !isMicLocked ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={toggleSound}
            title={soundOn ? 'Mute audio' : 'Enable audio'}
            className={`h-9 min-w-[40px] px-2.5 rounded-lg border flex items-center justify-center text-xs font-semibold transition-colors ${
              soundOn
                ? 'bg-[#102A56] text-[#38BDF8] border-[#2B5294] hover:border-[#38BDF8]'
                : 'bg-[#061229] text-[#BAE6FD]/50 border-[#1B3B73]'
            }`}
          >
            {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          {/* Optional Field+Controller toggle ONLY for link/code joiners (never QR players) */}
          {canTogglePitchView && (
            <button
              type="button"
              onClick={() => setShowPitchWithController((prev) => !prev)}
              title="Toggle mini field view"
              className={`h-9 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1 whitespace-nowrap transition-colors ${
                showPitchWithController
                  ? 'bg-[#38BDF8] text-[#061229] border-[#38BDF8]'
                  : 'bg-[#102A56] text-[#BAE6FD] border-[#2B5294] hover:border-[#38BDF8]'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {showPitchWithController ? 'Pad Only' : 'Pitch + Pad'}
              </span>
            </button>
          )}

          {/* Coach Tools Button — STRICTLY hidden for Players */}
          {role === 'coach' && (
            <button
              type="button"
              onClick={() => setCoachDrawerOpen(true)}
              className="h-9 px-3 rounded-lg bg-[#FACC15] hover:bg-[#FDE047] text-[#061229] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Coach Tools
            </button>
          )}

          <button
            type="button"
            onClick={onLeave}
            title="Leave room"
            className="h-9 px-2.5 rounded-lg bg-[#102A56] border border-[#2B5294] hover:border-[#F87171] text-xs font-semibold text-[#F0F9FF] hover:text-[#F87171] flex items-center gap-1 whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Leave</span>
          </button>
        </div>
      </div>

      {/* Flashing PAUSED Lockout Notice */}
      {isPaused && (
        <div className="bg-[#FACC15]/15 border-b border-[#FACC15]/40 px-3 py-1 flex items-center justify-center gap-2 text-xs font-bold text-[#FACC15] shrink-0">
          <Pause className="w-3.5 h-3.5 animate-paused-blink" />
          <span className="animate-paused-blink">
            PLAY PAUSED BY COACH — MOVEMENT & MICS LOCKED
          </span>
        </div>
      )}

      {micError && (
        <div className="bg-[#EF4444]/15 border-b border-[#F87171]/40 px-3 py-1 text-center text-[11px] text-[#F87171] shrink-0">
          {micError}
        </div>
      )}

      {/* Optional Mini Pitch View (Only when toggled by non-QR player or coach, OR when Ball Tap Mode is active for tap targeting) */}
      {(showPitchWithController && canTogglePitchView) && (
        <div className="px-3 pt-2 flex items-center justify-center shrink-0">
          <div className="w-full max-w-md aspect-video rounded-lg overflow-hidden border border-[#2B5294] bg-[#0B3D20]">
            <PitchCanvas
              roomState={roomState}
              selfClientId={selfClientId}
              compactLabels
              interactionMode={ballTapMode ? 'tap_ball' : 'none'}
              onTapPitch={(x, y) => send({ type: 'player:tap_pitch', x, y })}
            />
          </div>
        </div>
      )}

      {/* Main PlayStation-Style Landscape Gamepad Deck */}
      <div className="flex-1 min-h-0 flex items-center justify-between gap-4 px-4 sm:px-8 py-3">
        {/* Left Thumb Zone: Virtual Analog Thumbstick */}
        <div className="flex flex-col items-center justify-center gap-1.5">
          <div
            ref={stickZoneRef}
            onPointerDown={handleStickDown}
            onPointerMove={handleStickMove}
            onPointerUp={handleStickUp}
            onPointerCancel={handleStickUp}
            aria-label="Movement thumbstick"
            className={`relative rounded-full bg-[#0A1D3D] border-2 border-[#2B5294] shadow-inner flex items-center justify-center touch-gamepad cursor-pointer ${
              compactFrame ? 'w-32 h-32' : 'w-36 h-36 sm:w-44 sm:h-44'
            } ${isPaused || isReplay || !selfPlayer ? 'opacity-50' : ''}`}
          >
            {/* Crosshair guide rings */}
            <div className="pointer-events-none absolute inset-3 rounded-full border border-[#1B3B73]" />
            <div className="pointer-events-none absolute w-px h-full bg-[#1B3B73]/50" />
            <div className="pointer-events-none absolute h-px w-full bg-[#1B3B73]/50" />

            {/* Thumbstick Cap */}
            <div
              className="pointer-events-none w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#102A56] border-2 border-[#38BDF8] shadow-lg flex items-center justify-center transition-transform duration-75"
              style={{
                transform: `translate3d(${stickOffset.x}px, ${stickOffset.y}px, 0)`,
              }}
            >
              <div className="w-5 h-5 rounded-full bg-[#38BDF8]/30 border border-[#7DD3FC]" />
            </div>
          </div>
          <span className="text-[11px] font-medium text-[#BAE6FD]">
            {selfPlayer
              ? `${selfPlayer.team === 'home' ? 'Blue' : 'Red'} #${selfPlayer.jersey} · Run`
              : 'Observer Mode'}
          </span>
        </div>

        {/* Center Status / Ball Indicator */}
        <div className="hidden sm:flex flex-col items-center justify-center gap-2 text-center px-2">
          <div
            className={`w-12 h-8 rounded-full border-2 flex items-center justify-center transition-colors ${
              hasBall
                ? 'bg-[#FACC15] border-[#FFFFFF] text-[#061229] shadow-lg'
                : 'bg-[#0A1D3D] border-[#1B3B73] text-[#7DD3FC]'
            }`}
          >
            <span className="font-mono-tabular text-[11px] font-bold">
              {hasBall ? 'BALL' : 'OPEN'}
            </span>
          </div>
          <span className="text-[11px] text-[#BAE6FD] max-w-[140px]">
            {hasBall
              ? 'Carrying ball — Pass L/R or Kick'
              : selfPlayer
                ? 'Run within 3m of ball to pick up'
                : 'Select a jersey above to play'}
          </span>
        </div>

        {/* Right Thumb Zone: PlayStation-Style Action Cluster */}
        <div className="flex items-center justify-center">
          <div className="grid grid-cols-3 grid-rows-3 gap-2 items-center justify-items-center">
            {/* Top: KICK (kicks in direction player is running) */}
            <div className="col-start-2 row-start-1">
              <button
                type="button"
                disabled={isPaused || isReplay || !selfPlayer}
                title="Kick in the direction you are running"
                onPointerDown={(e) => {
                  e.preventDefault();
                  unlockAudio();
                  const activeMag = Math.hypot(aimVecRef.current.vx, aimVecRef.current.vy);
                  const useRecent =
                    activeMag < 0.12 && performance.now() - lastRunDirRef.current.at < 750;
                  const aimX = useRecent ? lastRunDirRef.current.vx : aimVecRef.current.vx;
                  const aimY = useRecent ? lastRunDirRef.current.vy : aimVecRef.current.vy;
                  send({
                    type: 'player:kick',
                    aimX,
                    aimY,
                  });
                }}
                className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#102A56] active:scale-95 active:bg-[#38BDF8] active:text-[#061229] border-2 border-[#38BDF8] disabled:opacity-40 flex flex-col items-center justify-center gap-0.5 text-white shadow-lg touch-gamepad transition-transform cursor-pointer"
              >
                {aimAngleDeg !== null ? (
                  <ArrowRight
                    className="w-5 h-5 text-[#FACC15] transition-transform duration-75"
                    style={{ transform: `rotate(${aimAngleDeg}deg)` }}
                  />
                ) : (
                  <svg
                    viewBox="0 0 24 24"
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M4 17c4-6 10-9 16-10" />
                    <path d="M16 4l4 3-3 4" />
                    <ellipse cx="7" cy="18" rx="3" ry="1.8" />
                  </svg>
                )}
                <span className="font-display text-[11px] font-bold tracking-wide">KICK</span>
              </button>
            </div>

            {/* Left: PASS LEFT */}
            <div className="col-start-1 row-start-2">
              <button
                type="button"
                disabled={isPaused || isReplay || !selfPlayer}
                onPointerDown={(e) => {
                  e.preventDefault();
                  unlockAudio();
                  send({ type: 'player:pass', direction: 'left' });
                }}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#102A56] active:scale-95 active:bg-[#38BDF8] active:text-[#061229] border-2 border-[#7DD3FC] disabled:opacity-40 flex flex-col items-center justify-center gap-0.5 text-white shadow-lg touch-gamepad transition-transform cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
                <span className="font-display text-[10px] font-bold">PASS L</span>
              </button>
            </div>

            {/* Right: PASS RIGHT */}
            <div className="col-start-3 row-start-2">
              <button
                type="button"
                disabled={isPaused || isReplay || !selfPlayer}
                onPointerDown={(e) => {
                  e.preventDefault();
                  unlockAudio();
                  send({ type: 'player:pass', direction: 'right' });
                }}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#102A56] active:scale-95 active:bg-[#38BDF8] active:text-[#061229] border-2 border-[#7DD3FC] disabled:opacity-40 flex flex-col items-center justify-center gap-0.5 text-white shadow-lg touch-gamepad transition-transform cursor-pointer"
              >
                <ArrowRight className="w-5 h-5" />
                <span className="font-display text-[10px] font-bold">PASS R</span>
              </button>
            </div>

            {/* Bottom: BALL / TAP MODE */}
            <div className="col-start-2 row-start-3">
              <button
                type="button"
                onClick={() => {
                  unlockAudio();
                  const next = !ballTapMode;
                  setBallTapMode(next);
                  if (next && canTogglePitchView && !showPitchWithController) {
                    setShowPitchWithController(true);
                  }
                }}
                className={`w-16 h-16 sm:w-20 sm:h-20 rounded-full border-2 active:scale-95 flex flex-col items-center justify-center gap-0.5 shadow-lg touch-gamepad transition-all cursor-pointer ${
                  ballTapMode
                    ? 'bg-[#FACC15] text-[#061229] border-white'
                    : 'bg-[#0A1D3D] text-[#BAE6FD] border-[#2B5294] hover:border-[#38BDF8]'
                }`}
              >
                <Crosshair className="w-5 h-5" />
                <span className="font-display text-[10px] font-bold">
                  {ballTapMode ? 'TAP ON' : 'BALL TAP'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Coach-Only Tactical Board Overlay */}
      {role === 'coach' && coachDrawerOpen && (
        <CoachDrawer
          roomState={roomState}
          selfClientId={selfClientId}
          send={send}
          onClose={() => setCoachDrawerOpen(false)}
        />
      )}
    </div>
  );
};
