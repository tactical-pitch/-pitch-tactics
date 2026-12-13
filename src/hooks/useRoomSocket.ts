import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientMessage, RoomStatePayload, ServerMessage, UserRole } from '../shared/types';

export interface SocketAttachment {
  pin: string;
  clientId: string;
  isHost: boolean;
  role: UserRole | 'host';
}

export function useRoomSocket(options?: {
  onRtcSignal?: (fromClientId: string, signal: unknown) => void;
  onVoiceChunk?: (fromClientId: string, sampleRate: number, pcmBase64: string) => void;
}) {
  const wsRef = useRef<WebSocket | null>(null);
  const queueRef = useRef<ClientMessage[]>([]);
  const lastAttachMsgRef = useRef<ClientMessage | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const pingTimerRef = useRef<number | null>(null);
  const onRtcSignalRef = useRef(options?.onRtcSignal);
  onRtcSignalRef.current = options?.onRtcSignal;
  const onVoiceChunkRef = useRef(options?.onVoiceChunk);
  onVoiceChunkRef.current = options?.onVoiceChunk;

  const [connected, setConnected] = useState(false);
  const [attachment, setAttachment] = useState<SocketAttachment | null>(null);
  const [roomState, setRoomState] = useState<RoomStatePayload | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const flushQueue = useCallback((ws: WebSocket) => {
    while (queueRef.current.length > 0 && ws.readyState === WebSocket.OPEN) {
      const msg = queueRef.current.shift()!;
      ws.send(JSON.stringify(msg));
    }
  }, []);

  const connect = useCallback(() => {
    if (
      wsRef.current &&
      (wsRef.current.readyState === WebSocket.OPEN ||
        wsRef.current.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      if (lastAttachMsgRef.current && queueRef.current.length === 0) {
        // Auto re-attach after transient disconnect
        ws.send(JSON.stringify(lastAttachMsgRef.current));
      }
      flushQueue(ws);

      if (pingTimerRef.current) window.clearInterval(pingTimerRef.current);
      pingTimerRef.current = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 15000);
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as ServerMessage;
        if (msg.type === 'room:attached') {
          setAttachment({
            pin: msg.pin,
            clientId: msg.clientId,
            isHost: msg.isHost,
            role: msg.role,
          });
          setErrorMessage(null);
        } else if (msg.type === 'room:state') {
          setRoomState(msg.state);
        } else if (msg.type === 'room:error') {
          setErrorMessage(msg.message);
        } else if (msg.type === 'rtc:signal') {
          onRtcSignalRef.current?.(msg.fromClientId, msg.signal);
        } else if (msg.type === 'member:voice_chunk') {
          onVoiceChunkRef.current?.(msg.fromClientId, msg.sampleRate, msg.pcmBase64);
        }
      } catch {
        // Ignore malformed packets
      }
    };

    ws.onclose = () => {
      setConnected(false);
      if (pingTimerRef.current) {
        window.clearInterval(pingTimerRef.current);
        pingTimerRef.current = null;
      }
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = window.setTimeout(() => {
        connect();
      }, 1500);
    };
  }, [flushQueue]);

  useEffect(() => {
    connect();
    return () => {
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (pingTimerRef.current) window.clearInterval(pingTimerRef.current);
      wsRef.current?.close();
    };
  }, [connect]);

  const send = useCallback((msg: ClientMessage) => {
    if (msg.type === 'host:create_or_attach' || msg.type === 'member:join') {
      lastAttachMsgRef.current = msg;
    }
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    } else {
      queueRef.current.push(msg);
    }
  }, []);

  const clearError = useCallback(() => setErrorMessage(null), []);

  const resetSession = useCallback(() => {
    lastAttachMsgRef.current = null;
    setAttachment(null);
    setRoomState(null);
    setErrorMessage(null);
    wsRef.current?.close();
  }, []);

  return {
    connected,
    attachment,
    roomState,
    errorMessage,
    clearError,
    send,
    resetSession,
  };
}
