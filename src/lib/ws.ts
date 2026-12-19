import { useCallback, useEffect, useRef, useState } from 'react';
import { getAuthToken } from './api.ts';

export type WsEvent =
  | { type: 'auth:ok'; userId: string; onlineUserIds: string[] }
  | { type: 'presence:global'; onlineUserIds: string[] }
  | { type: 'room:presence'; projectId: string; onlineUserIds: string[] }
  | { type: 'message:created'; projectId: string; message: unknown }
  | { type: 'task:created'; projectId: string; task: unknown }
  | { type: 'task:updated'; projectId: string; task: unknown }
  | { type: 'task:deleted'; projectId: string; taskId: string }
  | { type: 'notification:created'; notification: unknown };

export function useRealtimeSocket(enabled: boolean, onEvent: (event: WsEvent) => void) {
  const socketRef = useRef<WebSocket | null>(null);
  const onEventRef = useRef(onEvent);
  const activeRoomRef = useRef<string | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (!enabled) {
      socketRef.current?.close();
      socketRef.current = null;
      setConnected(false);
      return;
    }

    let cancelled = false;
    let reconnectTimer: number | null = null;
    let retryDelay = 1200;

    function connect() {
      if (cancelled) return;
      const token = getAuthToken();
      if (!token) return;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
      const ws = new WebSocket(url);
      socketRef.current = ws;

      ws.onopen = () => {
        if (cancelled) {
          ws.close();
          return;
        }
        setConnected(true);
        retryDelay = 1200;
        if (activeRoomRef.current) {
          ws.send(JSON.stringify({ type: 'room:join', projectId: activeRoomRef.current }));
        }
      };

      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(String(evt.data)) as WsEvent;
          onEventRef.current(parsed);
        } catch {
          // Ignore invalid payloads
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (!cancelled) {
          reconnectTimer = window.setTimeout(connect, retryDelay);
          retryDelay = Math.min(8000, Math.round(retryDelay * 1.5));
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      socketRef.current?.close();
      socketRef.current = null;
      setConnected(false);
    };
  }, [enabled]);

  const joinRoom = useCallback((projectId: string | null) => {
    const prev = activeRoomRef.current;
    if (prev && prev !== projectId && socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'room:leave', projectId: prev }));
    }
    activeRoomRef.current = projectId;
    if (projectId && socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'room:join', projectId }));
    }
  }, []);

  return { connected, joinRoom };
}
