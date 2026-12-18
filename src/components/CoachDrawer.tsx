import React, { useState } from 'react';
import {
  ArrowUpRight,
  Cast,
  CircleDot,
  Eraser,
  Hand,
  MicOff,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  Square,
  Undo2,
  Video,
  X,
} from 'lucide-react';
import { LINEOUT_NUMBERS } from '../shared/formations';
import type {
  ClientMessage,
  DrawingColor,
  FieldZone,
  FormationType,
  LineoutSize,
  RoomStatePayload,
} from '../shared/types';
import { PitchCanvas, type PitchInteractionMode } from './PitchCanvas';

interface CoachDrawerProps {
  roomState: RoomStatePayload;
  selfClientId: string | null;
  send: (msg: ClientMessage) => void;
  onOpenCast?: () => void;
  castingActive?: boolean;
  onClose: () => void;
}

type CoachPhase = 'scrum' | 'lineout' | 'kickoff' | 'dropout_22' | 'dropout_goalline';

const PHASES: Array<{ value: CoachPhase; label: string }> = [
  { value: 'scrum', label: '1. Scrum' },
  { value: 'lineout', label: '2. Lineout' },
  { value: 'kickoff', label: '3. Kick-off' },
  { value: 'dropout_22', label: '4. 22m Dropout' },
  { value: 'dropout_goalline', label: '5. Goal Line Dropout' },
];

const ZONES: Array<{ value: FieldZone; label: string }> = [
  { value: 'own5', label: 'Own 5m' },
  { value: 'own22', label: 'Own 22m' },
  { value: 'own10', label: 'Own 10m' },
  { value: 'halfway', label: '50m' },
  { value: 'opp10', label: 'Opp 10m' },
  { value: 'opp22', label: 'Opp 22m' },
  { value: 'opp5', label: 'Opp 5m' },
];

const LINEOUT_SIZES: LineoutSize[] = [3, 4, 5, 6, 7];

const DRAW_COLORS: Array<{ color: DrawingColor; label: string }> = [
  { color: '#FACC15', label: 'Yellow' },
  { color: '#62A9F1', label: 'Light Blue' },
  { color: '#EF4444', label: 'Red' },
  { color: '#FFFFFF', label: 'White' },
];

function getPhaseFromFormation(formation: FormationType): CoachPhase {
  if (formation === 'scrum_left' || formation === 'scrum_center' || formation === 'scrum_right') {
    return 'scrum';
  }
  if (formation === 'lineout_left' || formation === 'lineout_right') {
    return 'lineout';
  }
  if (formation === 'dropout_22') return 'dropout_22';
  if (formation === 'dropout_goalline') return 'dropout_goalline';
  return 'kickoff';
}

export const CoachDrawer: React.FC<CoachDrawerProps> = ({
  roomState,
  selfClientId,
  send,
  onOpenCast,
  castingActive = false,
  onClose,
}) => {
  const [tool, setTool] = useState<'drag' | 'arrow' | 'pen'>('drag');
  const [drawColor, setDrawColor] = useState<DrawingColor>('#FACC15');
  const [activeTab, setActiveTab] = useState<'presets' | 'board' | 'squad'>('presets');

  const currentPhase = getPhaseFromFormation(roomState.config.formation);
  const isScrum = currentPhase === 'scrum';
  const isLineout = currentPhase === 'lineout';
  const showZoneSelector = isScrum || isLineout || currentPhase === 'kickoff';

  const pitchMode: PitchInteractionMode =
    tool === 'drag' ? 'coach_drag' : tool === 'arrow' ? 'coach_arrow' : 'coach_pen';

  const isPaused = roomState.mode === 'PAUSED';
  const isReplay = roomState.mode === 'REPLAY';

  const selectPhase = (phase: CoachPhase) => {
    if (phase === 'scrum') {
      const nextFormation: FormationType =
        roomState.config.formation === 'scrum_left' ||
        roomState.config.formation === 'scrum_right' ||
        roomState.config.formation === 'scrum_center'
          ? roomState.config.formation
          : 'scrum_center';
      send({ type: 'coach:update_config', config: { formation: nextFormation } });
    } else if (phase === 'lineout') {
      const nextFormation: FormationType =
        roomState.config.formation === 'lineout_right' ? 'lineout_right' : 'lineout_left';
      send({ type: 'coach:update_config', config: { formation: nextFormation } });
    } else if (phase === 'kickoff') {
      send({
        type: 'coach:update_config',
        config: { formation: 'kickoff', zone: 'halfway' },
      });
    } else if (phase === 'dropout_22') {
      send({
        type: 'coach:update_config',
        config: { formation: 'dropout_22', zone: 'own22' },
      });
    } else {
      send({
        type: 'coach:update_config',
        config: { formation: 'dropout_goalline', zone: 'own5' },
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0D0D0D]/97 backdrop-blur-md flex flex-col text-white overflow-hidden">
      {/* Top Bar (#181818 blends cleanly with CN logo) */}
      <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2 bg-[#181818] border-b border-[#2E2E2E] shrink-0 overflow-x-auto">
        <div className="flex items-center gap-2.5 shrink-0">
          <img
            src="/assets/aistudio/coach_neps_logo_51f620c7.png"
            alt="Pitch Tactics"
            className="w-6 h-6 rounded"
          />
          <span className="font-display font-bold text-sm text-white whitespace-nowrap hidden sm:inline">
            Coach Tools
          </span>
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#0D0D0D] border border-[#2E2E2E]">
            <button
              type="button"
              onClick={() => setActiveTab('presets')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'presets'
                  ? 'bg-[#62A9F1] text-[#0D0D0D]'
                  : 'text-[#D4D4D8] hover:text-white'
              }`}
            >
              Phase & Presets
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('board')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'board'
                  ? 'bg-[#62A9F1] text-[#0D0D0D]'
                  : 'text-[#D4D4D8] hover:text-white'
              }`}
            >
              Pitch & Draw
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('squad')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'squad'
                  ? 'bg-[#62A9F1] text-[#0D0D0D]'
                  : 'text-[#D4D4D8] hover:text-white'
              }`}
            >
              Squad Setup
            </button>
          </div>
        </div>

        {/* Quick Global Coach Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => send({ type: 'coach:set_paused', paused: !isPaused })}
            className={`h-9 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
              isPaused
                ? 'bg-[#FACC15] text-[#0D0D0D] border-[#FACC15]'
                : 'bg-[#222222] text-white border-[#3A3A3A] hover:border-[#62A9F1]'
            }`}
          >
            {isPaused ? (
              <Play className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Pause className="w-3.5 h-3.5" />
            )}
            {isPaused ? 'Resume' : 'Pause'}
          </button>

          <button
            type="button"
            onClick={() => send({ type: 'coach:set_mute_all', muteAll: !roomState.muteAll })}
            className={`h-9 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
              roomState.muteAll
                ? 'bg-[#EF4444] text-white border-[#F87171]'
                : 'bg-[#222222] text-[#E4E4E7] border-[#3A3A3A] hover:border-[#62A9F1]'
            }`}
          >
            <MicOff className="w-3.5 h-3.5" />
            {roomState.muteAll ? 'Muted All' : 'Mute All'}
          </button>

          {onOpenCast && (
            <button
              type="button"
              onClick={onOpenCast}
              title="Cast pitch to TV or second screen"
              className={`h-9 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-colors whitespace-nowrap cursor-pointer ${
                castingActive
                  ? 'bg-[#62A9F1] text-[#0D0D0D] border-[#62A9F1]'
                  : 'bg-[#222222] text-white border-[#3A3A3A] hover:border-[#62A9F1]'
              }`}
            >
              <Cast className="w-3.5 h-3.5" />
              <span>{castingActive ? 'Casting' : 'Cast TV'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3 rounded-lg bg-[#222222] border border-[#3A3A3A] hover:border-[#62A9F1] text-xs font-semibold text-white flex items-center gap-1 whitespace-nowrap"
          >
            <X className="w-4 h-4" />
            Gamepad
          </button>
        </div>
      </div>

      {/* Tab 1: Phase & Presets */}
      {activeTab === 'presets' && (
        <div className="flex-1 overflow-y-auto p-3 sm:p-4">
          <div className="max-w-4xl mx-auto flex flex-col gap-3">
            {/* Phase Selector */}
            <div className="bg-[#181818] border border-[#2E2E2E] rounded-xl p-3.5">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 className="font-display font-bold text-sm text-white">Phase</h3>
                <button
                  type="button"
                  onClick={() => send({ type: 'coach:reset_formation' })}
                  className="px-3 py-1.5 rounded-lg bg-[#62A9F1] hover:bg-[#85BEFA] text-[#0D0D0D] text-xs font-bold flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Snap / Reset Formation
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {PHASES.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => selectPhase(p.value)}
                    className={`h-11 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                      currentPhase === p.value
                        ? 'bg-[#62A9F1] text-[#0D0D0D] border-[#62A9F1]'
                        : 'bg-[#222222] text-white border-[#3A3A3A] hover:border-[#62A9F1]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Side Selector */}
            {(isScrum || isLineout) && (
              <div className="bg-[#181818] border border-[#2E2E2E] rounded-xl p-3.5">
                <h3 className="font-display font-bold text-sm text-white mb-2">
                  {isScrum ? 'Scrum Field Side' : 'Lineout Touchline Side'}
                </h3>
                <div className={`grid gap-2 ${isScrum ? 'grid-cols-3' : 'grid-cols-2'}`}>
                  <button
                    type="button"
                    onClick={() =>
                      send({
                        type: 'coach:update_config',
                        config: {
                          formation: isScrum ? 'scrum_left' : 'lineout_left',
                        },
                      })
                    }
                    className={`h-10 rounded-lg text-xs font-semibold border transition-colors ${
                      roomState.config.formation === 'scrum_left' ||
                      roomState.config.formation === 'lineout_left'
                        ? 'bg-[#62A9F1] text-[#0D0D0D] border-[#62A9F1]'
                        : 'bg-[#222222] text-white border-[#3A3A3A] hover:border-[#62A9F1]'
                    }`}
                  >
                    {isScrum ? 'Left Side (15m)' : 'Left Side Touchline'}
                  </button>

                  {isScrum && (
                    <button
                      type="button"
                      onClick={() =>
                        send({
                          type: 'coach:update_config',
                          config: { formation: 'scrum_center' },
                        })
                      }
                      className={`h-10 rounded-lg text-xs font-semibold border transition-colors ${
                        roomState.config.formation === 'scrum_center'
                          ? 'bg-[#62A9F1] text-[#0D0D0D] border-[#62A9F1]'
                          : 'bg-[#222222] text-white border-[#3A3A3A] hover:border-[#62A9F1]'
                      }`}
                    >
                      Center Field
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      send({
                        type: 'coach:update_config',
                        config: {
                          formation: isScrum ? 'scrum_right' : 'lineout_right',
                        },
                      })
                    }
                    className={`h-10 rounded-lg text-xs font-semibold border transition-colors ${
                      roomState.config.formation === 'scrum_right' ||
                      roomState.config.formation === 'lineout_right'
                        ? 'bg-[#62A9F1] text-[#0D0D0D] border-[#62A9F1]'
                        : 'bg-[#222222] text-white border-[#3A3A3A] hover:border-[#62A9F1]'
                    }`}
                  >
                    {isScrum ? 'Right Side (15m)' : 'Right Side Touchline'}
                  </button>
                </div>
              </div>
            )}

            {/* Field Line / Zone Selector */}
            {showZoneSelector && (
              <div className="bg-[#181818] border border-[#2E2E2E] rounded-xl p-3.5">
                <h3 className="font-display font-bold text-sm text-white mb-2">
                  Field Line Position
                </h3>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                  {ZONES.map((z) => (
                    <button
                      key={z.value}
                      type="button"
                      onClick={() =>
                        send({ type: 'coach:update_config', config: { zone: z.value } })
                      }
                      className={`h-10 rounded-lg text-xs font-semibold border transition-colors ${
                        roomState.config.zone === z.value
                          ? 'bg-[#62A9F1] text-[#0D0D0D] border-[#62A9F1]'
                          : 'bg-[#222222] text-[#E4E4E7] border-[#3A3A3A] hover:border-[#62A9F1]'
                      }`}
                    >
                      {z.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Lineout Size & Involved Players */}
            {isLineout && (
              <div className="bg-[#181818] border border-[#2E2E2E] rounded-xl p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <h3 className="font-display font-bold text-sm text-white">Lineout Numbers</h3>
                  <span className="text-xs text-[#D4D4D8]">
                    Thrower #2 · Receiver #9 · Active jumpers:{' '}
                    <span className="font-mono-tabular font-bold text-[#62A9F1]">
                      {LINEOUT_NUMBERS[roomState.config.lineoutSize].join(', ')}
                    </span>
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                  {LINEOUT_SIZES.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() =>
                        send({ type: 'coach:update_config', config: { lineoutSize: sz } })
                      }
                      className={`py-2 px-2.5 rounded-lg border flex flex-col items-center justify-center gap-0.5 transition-colors ${
                        roomState.config.lineoutSize === sz
                          ? 'bg-[#FFFFFF] text-[#0D0D0D] border-[#FFFFFF]'
                          : 'bg-[#222222] text-white border-[#3A3A3A] hover:border-[#62A9F1]'
                      }`}
                    >
                      <span className="font-mono-tabular text-xs font-bold">{sz}-Man</span>
                      <span
                        className={`font-mono-tabular text-[11px] ${
                          roomState.config.lineoutSize === sz ? 'text-[#27272A]' : 'text-[#A1A1AA]'
                        }`}
                      >
                        ({LINEOUT_NUMBERS[sz].join(',')})
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Pitch & Draw */}
      {activeTab === 'board' && (
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3 p-3 overflow-y-auto">
          <div className="flex-1 min-h-0 flex items-center justify-center">
            <div className="w-full max-w-4xl aspect-video rounded-xl overflow-hidden border border-[#3A3A3A] shadow-xl bg-[#0B3D20]">
              <PitchCanvas
                roomState={roomState}
                selfClientId={selfClientId}
                interactionMode={pitchMode}
                drawColor={drawColor}
                onCoachDragEntity={(entityType, id, x, y) =>
                  send({ type: 'coach:drag_entity', entityType, id, x, y })
                }
                onCoachAddDrawing={(drawing) => send({ type: 'coach:add_drawing', drawing })}
              />
            </div>
          </div>

          <div className="w-full lg:w-64 shrink-0 flex flex-col gap-2.5 bg-[#181818] border border-[#2E2E2E] rounded-xl p-3">
            <div>
              <div className="text-[11px] font-medium text-[#D4D4D8] mb-1.5">
                Telestrator & Position
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => setTool('drag')}
                  className={`h-10 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 border transition-colors ${
                    tool === 'drag'
                      ? 'bg-[#62A9F1] text-[#0D0D0D] border-[#62A9F1]'
                      : 'bg-[#222222] text-[#E4E4E7] border-[#3A3A3A]'
                  }`}
                >
                  <Hand className="w-3.5 h-3.5" />
                  Drag
                </button>
                <button
                  type="button"
                  onClick={() => setTool('arrow')}
                  className={`h-10 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 border transition-colors ${
                    tool === 'arrow'
                      ? 'bg-[#62A9F1] text-[#0D0D0D] border-[#62A9F1]'
                      : 'bg-[#222222] text-[#E4E4E7] border-[#3A3A3A]'
                  }`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  Arrow
                </button>
                <button
                  type="button"
                  onClick={() => setTool('pen')}
                  className={`h-10 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 border transition-colors ${
                    tool === 'pen'
                      ? 'bg-[#62A9F1] text-[#0D0D0D] border-[#62A9F1]'
                      : 'bg-[#222222] text-[#E4E4E7] border-[#3A3A3A]'
                  }`}
                >
                  <PenTool className="w-3.5 h-3.5" />
                  Pen
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {DRAW_COLORS.map((c) => (
                  <button
                    key={c.color}
                    type="button"
                    title={c.label}
                    onClick={() => setDrawColor(c.color)}
                    className={`w-7 h-7 rounded-full border-2 transition-transform ${
                      drawColor === c.color ? 'border-white scale-110' : 'border-[#3A3A3A]'
                    }`}
                    style={{ backgroundColor: c.color }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => send({ type: 'coach:undo_drawing' })}
                  disabled={roomState.drawings.length === 0}
                  title="Undo last drawing"
                  className="h-8 px-2.5 rounded-lg bg-[#222222] border border-[#3A3A3A] disabled:opacity-40 text-xs font-semibold text-white flex items-center gap-1"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => send({ type: 'coach:clear_drawings' })}
                  disabled={roomState.drawings.length === 0}
                  title="Clear all drawings"
                  className="h-8 px-2.5 rounded-lg bg-[#222222] border border-[#3A3A3A] disabled:opacity-40 text-xs font-semibold text-white flex items-center gap-1"
                >
                  <Eraser className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* 30Hz Record & Replay Controls */}
            <div className="border-t border-[#2E2E2E] pt-2.5 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[11px] text-[#D4D4D8]">
                <span>30Hz Record & Replay</span>
                <span className="font-mono-tabular text-white">
                  {(roomState.recordFrameCount / 30).toFixed(1)}s
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {!roomState.recording ? (
                  <button
                    type="button"
                    onClick={() => send({ type: 'coach:record_start' })}
                    className="h-9 rounded-lg bg-[#222222] border border-[#3A3A3A] hover:border-[#EF4444] text-xs font-semibold text-white flex items-center justify-center gap-1.5"
                  >
                    <CircleDot className="w-3.5 h-3.5 text-[#EF4444]" />
                    Record
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => send({ type: 'coach:record_stop' })}
                    className="h-9 rounded-lg bg-[#EF4444] text-xs font-bold text-white flex items-center justify-center gap-1.5"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    Stop Rec
                  </button>
                )}

                {!isReplay ? (
                  <button
                    type="button"
                    disabled={roomState.recordFrameCount === 0}
                    onClick={() => send({ type: 'coach:replay_enter' })}
                    className="h-9 rounded-lg bg-[#222222] border border-[#3A3A3A] hover:border-[#62A9F1] disabled:opacity-40 text-xs font-semibold text-white flex items-center justify-center gap-1.5"
                  >
                    <Video className="w-3.5 h-3.5 text-[#62A9F1]" />
                    Replay
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => send({ type: 'coach:replay_exit' })}
                    className="h-9 rounded-lg bg-[#62A9F1] text-xs font-bold text-[#0D0D0D] flex items-center justify-center gap-1.5"
                  >
                    Exit Replay
                  </button>
                )}
              </div>

              {isReplay && roomState.recordFrameCount > 0 && (
                <div className="flex flex-col gap-1.5 bg-[#0D0D0D] border border-[#2E2E2E] rounded-lg p-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        send({
                          type: 'coach:replay_toggle_play',
                          playing: !roomState.replayPlaying,
                        })
                      }
                      className="h-8 px-2.5 rounded bg-[#62A9F1] text-[#0D0D0D] text-xs font-bold flex items-center gap-1"
                    >
                      {roomState.replayPlaying ? (
                        <>
                          <Pause className="w-3 h-3" /> Pause
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3 fill-current" /> Play
                        </>
                      )}
                    </button>
                    <span className="font-mono-tabular text-[11px] text-[#D4D4D8]">
                      {(roomState.replayIndex / 30).toFixed(1)}s /{' '}
                      {(roomState.recordFrameCount / 30).toFixed(1)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, roomState.recordFrameCount - 1)}
                    value={roomState.replayIndex}
                    onChange={(e) =>
                      send({ type: 'coach:replay_scrub', index: Number(e.target.value) })
                    }
                    className="w-full accent-[#62A9F1]"
                  />
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => send({ type: 'coach:reset_formation' })}
              className="mt-auto h-9 rounded-lg bg-[#222222] border border-[#3A3A3A] hover:border-[#62A9F1] text-xs font-semibold text-white flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#62A9F1]" />
              Reset Formation
            </button>
          </div>
        </div>
      )}

      {/* Tab 3: Squad Setup */}
      {activeTab === 'squad' && (
        <div className="flex-1 overflow-y-auto p-4">
          <div className="max-w-2xl mx-auto bg-[#181818] border border-[#2E2E2E] rounded-xl p-4 flex flex-col gap-4">
            <h3 className="font-display font-bold text-sm text-white">Squad Configuration</h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => send({ type: 'coach:update_config', config: { twoTeams: true } })}
                className={`h-10 rounded-lg text-xs font-semibold border transition-colors ${
                  roomState.config.twoTeams
                    ? 'bg-[#62A9F1] text-[#0D0D0D] border-[#62A9F1]'
                    : 'bg-[#222222] text-[#D4D4D8] border-[#3A3A3A]'
                }`}
              >
                2 Teams (Blue vs Red)
              </button>
              <button
                type="button"
                onClick={() => send({ type: 'coach:update_config', config: { twoTeams: false } })}
                className={`h-10 rounded-lg text-xs font-semibold border transition-colors ${
                  !roomState.config.twoTeams
                    ? 'bg-[#62A9F1] text-[#0D0D0D] border-[#62A9F1]'
                    : 'bg-[#222222] text-[#D4D4D8] border-[#3A3A3A]'
                }`}
              >
                1 Team Only (Blue)
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs text-[#D4D4D8] mb-2">
                <span>Players per Team</span>
                <span className="font-mono-tabular font-bold text-white">
                  {roomState.config.playersPerTeam}v
                  {roomState.config.twoTeams ? roomState.config.playersPerTeam : 0}
                </span>
              </div>
              <div className="flex items-center gap-2 mb-3">
                {[7, 10, 15].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() =>
                      send({ type: 'coach:update_config', config: { playersPerTeam: preset } })
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                      roomState.config.playersPerTeam === preset
                        ? 'bg-[#62A9F1] text-[#0D0D0D] border-[#62A9F1]'
                        : 'bg-[#222222] text-[#D4D4D8] border-[#3A3A3A]'
                    }`}
                  >
                    {preset === 15 ? '15s Full XV' : `${preset}s`}
                  </button>
                ))}
              </div>
              <input
                type="range"
                min={1}
                max={15}
                value={roomState.config.playersPerTeam}
                onChange={(e) =>
                  send({
                    type: 'coach:update_config',
                    config: { playersPerTeam: Number(e.target.value) },
                  })
                }
                className="w-full accent-[#62A9F1]"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
