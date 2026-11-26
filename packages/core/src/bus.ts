import type { TelemetryEvent } from "@darwin/shared";
import type { ServerWebSocket } from "bun";

export class EventBus {
  private readonly clients = new Set<ServerWebSocket<unknown>>();
  private readonly history: TelemetryEvent[] = [];
  private readonly maxHistory = 100;

  addClient(ws: ServerWebSocket<unknown>): void {
    this.clients.add(ws);
    for (const event of this.history) {
      try {
        ws.send(JSON.stringify(event));
      } catch {
        // Ignore stale socket during initial replay
      }
    }
  }

  removeClient(ws: ServerWebSocket<unknown>): void {
    this.clients.delete(ws);
  }

  emit(event: TelemetryEvent): void {
    this.history.push(event);
    if (this.history.length > this.maxHistory) {
      this.history.shift();
    }
    const serialized = JSON.stringify(event);
    for (const ws of this.clients) {
      try {
        ws.send(serialized);
      } catch {
        this.clients.delete(ws);
      }
    }
  }

  getHistory(): TelemetryEvent[] {
    return [...this.history];
  }
}
