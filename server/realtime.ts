import type { Response } from 'express';
import type { RealtimeEvent } from '../shared/types';

interface SseClient {
  id: number;
  res: Response;
}

class RealtimeHub {
  private clients = new Map<number, SseClient>();
  private nextId = 1;

  constructor() {
    // Heartbeat keeps SSE connections alive across proxies/browsers
    setInterval(() => {
      for (const client of this.clients.values()) {
        try {
          client.res.write(': heartbeat\n\n');
        } catch {
          this.clients.delete(client.id);
        }
      }
    }, 20000).unref();
  }

  addClient(res: Response): number {
    const id = this.nextId++;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    this.clients.set(id, { id, res });

    this.sendToClient(res, {
      type: 'connected',
      timestamp: new Date().toISOString(),
      onlineCount: this.clients.size,
    });
    this.broadcast({
      type: 'presence',
      timestamp: new Date().toISOString(),
      onlineCount: this.clients.size,
    });

    return id;
  }

  removeClient(id: number): void {
    if (this.clients.delete(id)) {
      this.broadcast({
        type: 'presence',
        timestamp: new Date().toISOString(),
        onlineCount: this.clients.size,
      });
    }
  }

  getOnlineCount(): number {
    return Math.max(1, this.clients.size);
  }

  private sendToClient(res: Response, event: RealtimeEvent): void {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  }

  broadcast(event: RealtimeEvent): void {
    const payload = `data: ${JSON.stringify({
      ...event,
      onlineCount: this.clients.size,
    })}\n\n`;
    for (const [id, client] of this.clients.entries()) {
      try {
        client.res.write(payload);
      } catch {
        this.clients.delete(id);
      }
    }
  }
}

export const realtimeHub = new RealtimeHub();
