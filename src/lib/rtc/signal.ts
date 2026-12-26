import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

export type Peer = { id: string; name: string };
export type SigMsg = { from: string; to?: string; kind: string; data?: unknown };

/** Kênh trao đổi tín hiệu giữa các thành viên trong phòng (và danh sách ai đang có mặt). */
export interface Signal {
  onMessage(cb: (m: SigMsg) => void): void;
  onPeers(cb: (peers: Peer[]) => void): void;
  join(me: Peer): Promise<void>;
  send(m: Omit<SigMsg, "from">): void;
  leave(): void;
}

/** Dùng Supabase Realtime: tin nhắn broadcast và presence cho danh sách người trong phòng. */
export class SupabaseSignal implements Signal {
  private ch: RealtimeChannel | null = null;
  private me: Peer = { id: "", name: "" };
  private msgCb: (m: SigMsg) => void = () => {};
  private peersCb: (p: Peer[]) => void = () => {};
  constructor(private roomId: string, private key: string) {}

  onMessage(cb: (m: SigMsg) => void) { this.msgCb = cb; }
  onPeers(cb: (p: Peer[]) => void) { this.peersCb = cb; }

  join(me: Peer) {
    this.me = me;
    const ch = createClient().channel(`room:${this.roomId}:${this.key}`, { config: { broadcast: { self: false }, presence: { key: me.id } } });
    this.ch = ch;
    ch.on("broadcast", { event: "sig" }, ({ payload }) => {
      const m = payload as SigMsg;
      if (m.from === me.id || (m.to && m.to !== me.id)) return;
      this.msgCb(m);
    });
    ch.on("presence", { event: "sync" }, () => {
      const state = ch.presenceState() as Record<string, { name?: string }[]>;
      this.peersCb(Object.entries(state).filter(([id]) => id !== me.id).map(([id, v]) => ({ id, name: v[0]?.name ?? "Bạn học" })));
    });
    return new Promise<void>((resolve, reject) => {
      ch.subscribe((status) => {
        if (status === "SUBSCRIBED") void ch.track({ name: me.name }).then(() => resolve());
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") reject(new Error(status));
      });
    });
  }

  send(m: Omit<SigMsg, "from">) {
    void this.ch?.send({ type: "broadcast", event: "sig", payload: { ...m, from: this.me.id } });
  }

  leave() {
    const ch = this.ch;
    this.ch = null;
    if (ch) { void ch.untrack(); void createClient().removeChannel(ch); }
  }
}

/** Dùng cho kiểm thử trên một máy (các tab cùng trình duyệt), không cần Supabase. */
export class BroadcastSignal implements Signal {
  private bc: BroadcastChannel | null = null;
  private me: Peer = { id: "", name: "" };
  private known = new Map<string, Peer>();
  private msgCb: (m: SigMsg) => void = () => {};
  private peersCb: (p: Peer[]) => void = () => {};
  constructor(private roomId: string) {}

  onMessage(cb: (m: SigMsg) => void) { this.msgCb = cb; }
  onPeers(cb: (p: Peer[]) => void) { this.peersCb = cb; }
  private emit() { this.peersCb([...this.known.values()]); }

  async join(me: Peer) {
    this.me = me;
    const bc = new BroadcastChannel(`room:${this.roomId}`);
    this.bc = bc;
    bc.onmessage = ({ data }) => {
      if (data.id === me.id) return;
      if (data.t === "hello" || data.t === "here") {
        this.known.set(data.id, { id: data.id, name: data.name });
        if (data.t === "hello") bc.postMessage({ t: "here", id: me.id, name: me.name });
        this.emit();
      } else if (data.t === "bye") {
        this.known.delete(data.id);
        this.emit();
      } else if (data.t === "sig") {
        const m = data.m as SigMsg;
        if (!m.to || m.to === me.id) this.msgCb(m);
      }
    };
    bc.postMessage({ t: "hello", id: me.id, name: me.name });
  }

  send(m: Omit<SigMsg, "from">) { this.bc?.postMessage({ t: "sig", id: this.me.id, m: { ...m, from: this.me.id } }); }

  leave() {
    this.bc?.postMessage({ t: "bye", id: this.me.id });
    this.bc?.close();
    this.bc = null;
  }
}
