import type { IncomingMessage, Server } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { getSessionUserId, getStore } from './store.ts';

interface AuthedSocket extends WebSocket {
  userId?: string;
  rooms?: Set<string>;
  isAlive?: boolean;
}

class RealtimeHub {
  private wss: WebSocketServer | null = null;
  private userSockets = new Map<string, Set<AuthedSocket>>();
  private roomSockets = new Map<string, Set<AuthedSocket>>();

  attach(server: Server): void {
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', (socket: AuthedSocket, req: IncomingMessage) => {
      socket.isAlive = true;
      socket.rooms = new Set();

      const reqUrl = new URL(req.url || '/ws', 'http://localhost');
      const token = reqUrl.searchParams.get('token');
      const authedUserId = getSessionUserId(token);

      if (authedUserId) {
        this.registerUser(socket, authedUserId);
      }

      socket.on('pong', () => {
        socket.isAlive = true;
      });

      socket.on('message', (raw) => {
        try {
          const msg = JSON.parse(String(raw)) as { type?: string; token?: string; projectId?: string };
          if (msg.type === 'auth' && msg.token) {
            const uid = getSessionUserId(msg.token);
            if (uid) {
              this.registerUser(socket, uid);
            } else {
              socket.send(JSON.stringify({ type: 'auth:error', message: 'Invalid session token' }));
            }
            return;
          }

          if (!socket.userId) return;

          if (msg.type === 'room:join' && msg.projectId) {
            const project = getStore().projects.find((p) => p.id === msg.projectId);
            if (project && (project.memberIds.includes(socket.userId) || project.ownerId === socket.userId)) {
              this.joinRoom(socket, msg.projectId);
            }
          } else if (msg.type === 'room:leave' && msg.projectId) {
            this.leaveRoom(socket, msg.projectId);
          } else if (msg.type === 'ping') {
            socket.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
          }
        } catch {
          // Ignore malformed client frames
        }
      });

      socket.on('close', () => {
        this.unregisterSocket(socket);
      });

      socket.on('error', () => {
        this.unregisterSocket(socket);
      });
    });

    const interval = setInterval(() => {
      if (!this.wss) return;
      for (const client of this.wss.clients) {
        const sock = client as AuthedSocket;
        if (!sock.isAlive) {
          sock.terminate();
          continue;
        }
        sock.isAlive = false;
        sock.ping();
      }
    }, 30000);

    this.wss.on('close', () => clearInterval(interval));
  }

  private registerUser(socket: AuthedSocket, userId: string): void {
    if (socket.userId === userId) return;
    if (socket.userId) {
      this.unregisterSocket(socket);
    }
    socket.userId = userId;
    if (!this.userSockets.has(userId)) {
      this.userSockets.set(userId, new Set());
    }
    this.userSockets.get(userId)!.add(socket);

    socket.send(
      JSON.stringify({
        type: 'auth:ok',
        userId,
        onlineUserIds: this.getOnlineUserIds(),
      })
    );
    this.broadcastPresence();
  }

  private joinRoom(socket: AuthedSocket, projectId: string): void {
    if (!this.roomSockets.has(projectId)) {
      this.roomSockets.set(projectId, new Set());
    }
    this.roomSockets.get(projectId)!.add(socket);
    socket.rooms?.add(projectId);
    socket.send(
      JSON.stringify({
        type: 'room:presence',
        projectId,
        onlineUserIds: this.getRoomOnlineUserIds(projectId),
      })
    );
    this.broadcastToRoom(projectId, {
      type: 'room:presence',
      projectId,
      onlineUserIds: this.getRoomOnlineUserIds(projectId),
    });
  }

  private leaveRoom(socket: AuthedSocket, projectId: string): void {
    socket.rooms?.delete(projectId);
    const set = this.roomSockets.get(projectId);
    if (set) {
      set.delete(socket);
      if (set.size === 0) {
        this.roomSockets.delete(projectId);
      } else {
        this.broadcastToRoom(projectId, {
          type: 'room:presence',
          projectId,
          onlineUserIds: this.getRoomOnlineUserIds(projectId),
        });
      }
    }
  }

  private unregisterSocket(socket: AuthedSocket): void {
    const uid = socket.userId;
    if (uid) {
      const set = this.userSockets.get(uid);
      if (set) {
        set.delete(socket);
        if (set.size === 0) this.userSockets.delete(uid);
      }
    }
    if (socket.rooms) {
      for (const roomId of Array.from(socket.rooms)) {
        this.leaveRoom(socket, roomId);
      }
    }
    this.broadcastPresence();
  }

  getOnlineUserIds(): string[] {
    return Array.from(this.userSockets.keys());
  }

  getRoomOnlineUserIds(projectId: string): string[] {
    const set = this.roomSockets.get(projectId);
    if (!set) return [];
    const ids = new Set<string>();
    for (const sock of set) {
      if (sock.userId) ids.add(sock.userId);
    }
    return Array.from(ids);
  }

  private broadcastPresence(): void {
    const payload = JSON.stringify({
      type: 'presence:global',
      onlineUserIds: this.getOnlineUserIds(),
    });
    for (const set of this.userSockets.values()) {
      for (const sock of set) {
        if (sock.readyState === WebSocket.OPEN) {
          sock.send(payload);
        }
      }
    }
  }

  emitToUser(userId: string, event: Record<string, unknown>): void {
    const set = this.userSockets.get(userId);
    if (!set) return;
    const payload = JSON.stringify(event);
    for (const sock of set) {
      if (sock.readyState === WebSocket.OPEN) {
        sock.send(payload);
      }
    }
  }

  broadcastToRoom(projectId: string, event: Record<string, unknown>): void {
    const set = this.roomSockets.get(projectId);
    if (!set) return;
    const payload = JSON.stringify(event);
    for (const sock of set) {
      if (sock.readyState === WebSocket.OPEN) {
        sock.send(payload);
      }
    }
  }

  broadcastToProjectMembers(memberIds: string[], event: Record<string, unknown>): void {
    for (const uid of memberIds) {
      this.emitToUser(uid, event);
    }
  }

  disconnectUser(userId: string): void {
    const set = this.userSockets.get(userId);
    if (!set) return;
    for (const sock of Array.from(set)) {
      this.unregisterSocket(sock);
      try {
        sock.close(1000, 'Account deleted');
      } catch {
        // Socket may already be closing
      }
    }
  }
}

export const realtimeHub = new RealtimeHub();
