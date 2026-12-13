import React, { useEffect, useState } from 'react';
import { Monitor, PlusCircle, Shield, User, Users } from 'lucide-react';
import { unlockAudio } from '../lib/audio';
import type { TeamSide, UserRole } from '../shared/types';
import { FullScreenButton } from './FullScreenButton';

interface TakenJerseyInfo {
  team: TeamSide;
  jersey: number;
  name: string | null;
}

interface RoomSummary {
  pin: string;
  twoTeams: boolean;
  playersPerTeam: number;
  memberCount: number;
  takenJerseys: TakenJerseyInfo[];
}

interface JoinModalProps {
  initialPin?: string;
  compact?: boolean;
  errorMessage?: string | null;
  onJoin: (params: {
    pin: string;
    createRoom?: boolean;
    name: string;
    role: UserRole;
    passcode?: string;
    team: TeamSide | null;
    jersey: number | null;
  }) => void;
  onClearError?: () => void;
  onHostTv?: () => void;
  onEnterFullscreen?: () => void;
}

export const JoinModal: React.FC<JoinModalProps> = ({
  initialPin = '',
  compact = false,
  errorMessage = null,
  onJoin,
  onClearError,
  onHostTv,
  onEnterFullscreen,
}) => {
  const [pin, setPin] = useState(initialPin.toUpperCase());
  const [createNewRoom, setCreateNewRoom] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState<UserRole>('player');
  const [passcode, setPasscode] = useState('');
  const [team, setTeam] = useState<TeamSide | null>('home');
  const [jersey, setJersey] = useState<number | null>(10);
  const [roomSummary, setRoomSummary] = useState<RoomSummary | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  useEffect(() => {
    if (initialPin) {
      setPin(initialPin.toUpperCase());
    }
  }, [initialPin]);

  useEffect(() => {
    const clean = pin.trim().toUpperCase();
    if (clean.length !== 6) {
      setRoomSummary(null);
      setLookupError(null);
      return;
    }

    let cancelled = false;
    fetch(`/api/room/${encodeURIComponent(clean)}`)
      .then(async (res) => {
        if (!res.ok) {
          throw new Error('Room not active yet');
        }
        return (await res.json()) as RoomSummary;
      })
      .then((data) => {
        if (cancelled) return;
        setRoomSummary(data);
        setLookupError(null);
        if (!data.twoTeams && team === 'away') {
          setTeam('home');
        }
        if (jersey !== null && jersey > data.playersPerTeam) {
          setJersey(1);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRoomSummary(null);
          setLookupError('Room PIN not found yet');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [pin, team, jersey]);

  const twoTeams = roomSummary ? roomSummary.twoTeams : true;
  const maxPlayers = roomSummary ? roomSummary.playersPerTeam : 15;

  const isJerseyTaken = (t: TeamSide, j: number): TakenJerseyInfo | undefined =>
    roomSummary?.takenJerseys.find((item) => item.team === t && item.jersey === j);

  // Auto-select first open jersey if current one is taken
  useEffect(() => {
    if (!roomSummary || team === null || jersey === null) return;
    if (!isJerseyTaken(team, jersey)) return;
    for (let j = 1; j <= roomSummary.playersPerTeam; j++) {
      if (!isJerseyTaken(team, j)) {
        setJersey(j);
        return;
      }
    }
    setTeam(null);
    setJersey(null);
  }, [roomSummary]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    unlockAudio();
    onEnterFullscreen?.();
    onClearError?.();
    const isCoachCreating = role === 'coach' && createNewRoom;
    const cleanPin = pin.trim().toUpperCase();
    if (!isCoachCreating && cleanPin.length !== 6) return;
    onJoin({
      pin: isCoachCreating ? '' : cleanPin,
      createRoom: isCoachCreating,
      name: name.trim() || (role === 'coach' ? 'Coach' : 'Player'),
      role,
      passcode: role === 'coach' ? passcode : undefined,
      team,
      jersey,
    });
  };

  const isCoachCreating = role === 'coach' && createNewRoom;

  return (
    <form
      onSubmit={handleSubmit}
      className={`w-full h-full bg-[#0D0D0D] text-white flex flex-col justify-between overflow-y-auto ${
        compact ? 'p-3.5 gap-2.5' : 'p-5 sm:p-6 gap-4 max-w-2xl mx-auto'
      }`}
    >
      {/* Header Row (blends cleanly with #181818 CN logo) */}
      <div className="flex items-center justify-between gap-3 bg-[#181818] border border-[#2E2E2E] rounded-xl px-3.5 py-2 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/assets/aistudio/CN_Coach_Neps_Logo__1__733d1d79.png"
            alt="Pitch Tactics"
            className={compact ? 'h-7 w-auto object-contain' : 'h-9 w-auto object-contain'}
          />
        </div>
        <div className="flex items-center gap-2 shrink-0 text-xs text-[#D4D4D8]">
          {roomSummary && !isCoachCreating && (
            <span className="inline-flex items-center gap-1 font-mono-tabular text-white">
              <Users className="w-3.5 h-3.5 text-[#62A9F1]" />
              {roomSummary.memberCount}
            </span>
          )}
          {!compact && <FullScreenButton compact showInstallOption />}
          {onHostTv && (
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                onEnterFullscreen?.();
                onHostTv();
              }}
              className="h-9 px-3 rounded-lg bg-[#222222] border border-[#3A3A3A] hover:border-[#62A9F1] text-xs font-semibold text-white hover:text-[#62A9F1] flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <Monitor className="w-3.5 h-3.5 text-[#62A9F1]" />
              Host TV Screen
            </button>
          )}
        </div>
      </div>

      {/* Main Responsive Two-Column Form Grid */}
      <div
        className={`grid gap-3 ${compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 md:grid-cols-2'}`}
      >
        {/* Left Column: PIN, Name, Role */}
        <div className="flex flex-col gap-2.5 bg-[#181818] border border-[#2E2E2E] rounded-xl p-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-[#D4D4D8] mb-1">
                Room PIN
              </label>
              <input
                type="text"
                value={isCoachCreating ? 'NEW PIN' : pin}
                maxLength={6}
                required={!isCoachCreating}
                disabled={isCoachCreating}
                onChange={(e) => {
                  onClearError?.();
                  setPin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                }}
                placeholder="6-CHAR"
                className="w-full h-10 px-3 rounded-lg bg-[#222222] border border-[#3A3A3A] focus:border-[#62A9F1] focus:outline-none disabled:opacity-60 font-mono-tabular text-sm font-bold tracking-widest text-white uppercase"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#D4D4D8] mb-1">
                Short Name (max 14)
              </label>
              <input
                type="text"
                value={name}
                maxLength={14}
                required
                onChange={(e) => setName(e.target.value.slice(0, 14))}
                placeholder="e.g. Siya"
                className="w-full h-10 px-3 rounded-lg bg-[#222222] border border-[#3A3A3A] focus:border-[#62A9F1] focus:outline-none text-sm text-white placeholder:text-[#71717A]"
              />
            </div>
          </div>

          {/* Role Toggle */}
          <div>
            <span className="block text-[11px] font-medium text-[#D4D4D8] mb-1">Role</span>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#0D0D0D] border border-[#2E2E2E]">
              <button
                type="button"
                onClick={() => {
                  onClearError?.();
                  setRole('player');
                }}
                className={`h-9 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  role === 'player'
                    ? 'bg-[#62A9F1] text-[#0D0D0D]'
                    : 'text-[#D4D4D8] hover:text-white'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                Player
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearError?.();
                  setRole('coach');
                }}
                className={`h-9 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  role === 'coach'
                    ? 'bg-[#62A9F1] text-[#0D0D0D]'
                    : 'text-[#D4D4D8] hover:text-white'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                Coach
              </button>
            </div>
          </div>

          {role === 'coach' && (
            <div className="flex flex-col gap-2">
              <div>
                <label className="block text-[11px] font-medium text-[#D4D4D8] mb-1">
                  Coach Passcode
                </label>
                <input
                  type="password"
                  value={passcode}
                  required
                  onChange={(e) => {
                    onClearError?.();
                    setPasscode(e.target.value);
                  }}
                  placeholder="Enter coach passcode"
                  className="w-full h-10 px-3 rounded-lg bg-[#222222] border border-[#3A3A3A] focus:border-[#62A9F1] focus:outline-none font-mono-tabular text-sm text-white placeholder:text-[#71717A]"
                />
              </div>

              {!compact && (
                <button
                  type="button"
                  onClick={() => {
                    onClearError?.();
                    setCreateNewRoom((prev) => !prev);
                  }}
                  className={`h-9 px-3 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    createNewRoom
                      ? 'bg-[#FFFFFF] text-[#0D0D0D] border-[#FFFFFF]'
                      : 'bg-[#222222] text-[#E4E4E7] border-[#3A3A3A] hover:border-[#62A9F1]'
                  }`}
                >
                  <PlusCircle className="w-3.5 h-3.5 text-[#62A9F1]" />
                  {createNewRoom
                    ? 'Creating New Room PIN on Join'
                    : 'Or Create New Room PIN from Phone'}
                </button>
              )}
            </div>
          )}

          {(errorMessage || (!isCoachCreating && lookupError)) && (
            <p className="text-xs text-[#F87171] font-medium" role="alert">
              {errorMessage || lookupError}
            </p>
          )}
        </div>

        {/* Right Column: Team & Jersey Selection */}
        <div className="flex flex-col gap-2 bg-[#181818] border border-[#2E2E2E] rounded-xl p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#D4D4D8]">Team & Jersey</span>
            <button
              type="button"
              onClick={() => {
                setTeam(null);
                setJersey(null);
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                jersey === null
                  ? 'bg-[#FFFFFF] text-[#0D0D0D] border-[#FFFFFF]'
                  : 'bg-[#222222] text-[#D4D4D8] border-[#3A3A3A] hover:border-[#62A9F1]'
              }`}
            >
              Observer
            </button>
          </div>

          {/* Team Selector (Player colors Light Blue & Red kept crisp) */}
          <div className={`grid gap-1.5 ${twoTeams ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <button
              type="button"
              onClick={() => {
                setTeam('home');
                if (jersey === null) setJersey(10);
              }}
              className={`h-8 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap flex items-center justify-center gap-1.5 ${
                team === 'home' && jersey !== null
                  ? 'bg-[#62A9F1] text-[#0D0D0D] border-[#85BEFA]'
                  : 'bg-[#222222] text-[#E4E4E7] border-[#3A3A3A] hover:border-[#62A9F1]'
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-full bg-[#62A9F1] border border-[#0D0D0D]" />
              Light Blue (L→R)
            </button>
            {twoTeams && (
              <button
                type="button"
                onClick={() => {
                  setTeam('away');
                  if (jersey === null) setJersey(10);
                }}
                className={`h-8 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap flex items-center justify-center gap-1.5 ${
                  team === 'away' && jersey !== null
                    ? 'bg-[#EF4444] text-white border-[#F87171]'
                    : 'bg-[#222222] text-[#E4E4E7] border-[#3A3A3A] hover:border-[#EF4444]'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444] border border-white/70" />
                Red (R→L)
              </button>
            )}
          </div>

          {/* Jersey Grid 1..maxPlayers */}
          <div className="grid grid-cols-5 gap-1.5">
            {Array.from({ length: maxPlayers }, (_, idx) => idx + 1).map((num) => {
              const activeTeam = team ?? 'home';
              const taken = isJerseyTaken(activeTeam, num);
              const selected = jersey === num && team === activeTeam;
              return (
                <button
                  key={num}
                  type="button"
                  disabled={Boolean(taken)}
                  title={taken ? `Taken by ${taken.name ?? 'player'}` : `Jersey #${num}`}
                  onClick={() => {
                    setTeam(activeTeam);
                    setJersey(num);
                  }}
                  className={`h-9 rounded-lg font-mono-tabular text-xs font-bold border transition-colors ${
                    taken
                      ? 'bg-[#0D0D0D] text-[#52525B] border-[#27272A] cursor-not-allowed line-through'
                      : selected
                        ? activeTeam === 'away'
                          ? 'bg-[#EF4444] text-white border-white'
                          : 'bg-[#62A9F1] text-[#0D0D0D] border-white'
                        : 'bg-[#222222] text-white border-[#3A3A3A] hover:border-[#62A9F1]'
                  }`}
                >
                  #{num}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Join CTA */}
      <button
        type="submit"
        disabled={!isCoachCreating && pin.trim().length !== 6}
        className="w-full h-11 rounded-xl bg-[#62A9F1] hover:bg-[#85BEFA] disabled:opacity-40 disabled:cursor-not-allowed text-[#0D0D0D] font-display font-bold text-sm transition-colors cursor-pointer shrink-0"
      >
        {isCoachCreating ? 'Create Room & Join as Coach' : 'Join Live Pitch Room'}
      </button>
    </form>
  );
};
