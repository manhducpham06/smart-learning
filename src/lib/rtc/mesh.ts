import type { Peer, Signal, SigMsg } from "./signal";

export type PeerView = {
  id: string; name: string; stream: MediaStream;
  conn: RTCPeerConnectionState; mic: boolean; cam: boolean;
};
export type ChatMsg = { id: string; from: string; name: string; text: string; ts: number; mine: boolean };
export type MeshEvents = { onPeers(list: PeerView[]): void; onChat(m: ChatMsg): void; onEnded(): void };

type Rec = {
  id: string; name: string; pc: RTCPeerConnection; stream: MediaStream; initiator: boolean;
  audio?: RTCRtpSender; video?: RTCRtpSender; pendingIce: RTCIceCandidateInit[]; hasRemote: boolean;
  seen: boolean; mic: boolean; cam: boolean;
};

export function iceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
  const url = process.env.NEXT_PUBLIC_TURN_URL;
  if (url) {
    servers.push({
      urls: url.split(",").map((u) => u.trim()).filter(Boolean),
      username: process.env.NEXT_PUBLIC_TURN_USERNAME,
      credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL,
    });
  }
  return servers;
}

/** Kết nối dạng lưới (mesh): mỗi người gửi hình và tiếng trực tiếp tới từng người còn lại. */
export class RoomMesh {
  private recs = new Map<string, Rec>();
  private audio: MediaStreamTrack | null = null;
  private video: MediaStreamTrack | null = null;
  private state = { mic: true, cam: true };
  private closed = false;

  constructor(private signal: Signal, private me: Peer, private ice: RTCIceServer[], private ev: MeshEvents) {}

  async start(audio: MediaStreamTrack | null, video: MediaStreamTrack | null) {
    this.audio = audio;
    this.video = video;
    this.signal.onMessage((m) => void this.onMsg(m).catch(() => {}));
    this.signal.onPeers((list) => this.onPeers(list));
    await this.signal.join(this.me);
  }

  private view(): PeerView[] {
    return [...this.recs.values()].map((r) => ({ id: r.id, name: r.name, stream: r.stream, conn: r.pc.connectionState, mic: r.mic, cam: r.cam }));
  }
  private emit() { if (!this.closed) this.ev.onPeers(this.view()); }

  private create(id: string, name: string, initiator: boolean): Rec {
    const pc = new RTCPeerConnection({ iceServers: this.ice });
    const rec: Rec = { id, name, pc, stream: new MediaStream(), initiator, pendingIce: [], hasRemote: false, seen: false, mic: true, cam: true };
    // Bên mời tạo sẵn kênh âm thanh, hình ảnh; bên nhận dùng kênh có trong lời mời (xem onMsg)
    if (initiator) {
      rec.audio = pc.addTransceiver("audio", { direction: "sendrecv" }).sender;
      rec.video = pc.addTransceiver("video", { direction: "sendrecv" }).sender;
      if (this.audio) void rec.audio.replaceTrack(this.audio);
      if (this.video) void rec.video.replaceTrack(this.video);
    }
    pc.onicecandidate = (e) => { if (e.candidate) this.signal.send({ kind: "ice", to: id, data: e.candidate.toJSON() }); };
    pc.ontrack = (e) => { if (!rec.stream.getTracks().includes(e.track)) rec.stream.addTrack(e.track); this.emit(); };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") this.tuneBitrate();
      if (pc.connectionState === "failed" && rec.initiator) void this.offer(rec, true).catch(() => {});
      this.emit();
    };
    this.recs.set(id, rec);
    this.signal.send({ kind: "state", to: id, data: this.state });
    return rec;
  }

  private ensure(id: string, name?: string): Rec {
    const rec = this.recs.get(id) ?? this.create(id, name ?? "Bạn học", this.me.id < id);
    if (name && rec.name !== name) { rec.name = name; this.emit(); }
    return rec;
  }

  private async offer(rec: Rec, iceRestart = false) {
    const o = await rec.pc.createOffer({ iceRestart });
    await rec.pc.setLocalDescription(o);
    this.sendDesc("offer", rec);
  }

  /** Gửi mô tả kết nối dưới dạng dữ liệu thuần để đi qua mọi kênh tín hiệu. */
  private sendDesc(kind: "offer" | "answer", rec: Rec) {
    const d = rec.pc.localDescription;
    if (d) this.signal.send({ kind, to: rec.id, data: { type: d.type, sdp: d.sdp } });
  }

  private onPeers(list: Peer[]) {
    if (this.closed) return;
    const ids = new Set(list.map((p) => p.id));
    for (const p of list) {
      const existed = this.recs.has(p.id);
      const rec = this.ensure(p.id, p.name);
      rec.seen = true;
      if (!existed && rec.initiator) void this.offer(rec).catch(() => {});
    }
    for (const rec of [...this.recs.values()]) {
      if (rec.seen && !ids.has(rec.id)) this.drop(rec);
    }
    this.tuneBitrate();
    this.emit();
  }

  private drop(rec: Rec) {
    rec.pc.close();
    this.recs.delete(rec.id);
    this.emit();
  }

  private async onMsg(m: SigMsg) {
    if (this.closed) return;
    if (m.kind === "chat") {
      const d = m.data as { text: string; ts: number; name: string };
      this.ev.onChat({ id: `${m.from}-${d.ts}`, from: m.from, name: d.name, text: d.text, ts: d.ts, mine: false });
      return;
    }
    if (m.kind === "ended") return void this.ev.onEnded();
    const rec = this.ensure(m.from);
    if (m.kind === "state") {
      const s = m.data as { mic: boolean; cam: boolean };
      rec.mic = s.mic; rec.cam = s.cam;
      return this.emit();
    }
    if (m.kind === "offer") {
      await rec.pc.setRemoteDescription(m.data as RTCSessionDescriptionInit);
      rec.hasRemote = true;
      for (const t of rec.pc.getTransceivers()) {
        if (t.currentDirection !== null) continue;
        const kind = t.receiver.track.kind;
        t.direction = "sendrecv";
        if (kind === "audio") { rec.audio = t.sender; if (this.audio) await t.sender.replaceTrack(this.audio); }
        else { rec.video = t.sender; if (this.video) await t.sender.replaceTrack(this.video); }
      }
      await this.flush(rec);
      const a = await rec.pc.createAnswer();
      await rec.pc.setLocalDescription(a);
      this.sendDesc("answer", rec);
    } else if (m.kind === "answer") {
      await rec.pc.setRemoteDescription(m.data as RTCSessionDescriptionInit);
      rec.hasRemote = true;
      await this.flush(rec);
    } else if (m.kind === "ice") {
      if (rec.hasRemote) await rec.pc.addIceCandidate(m.data as RTCIceCandidateInit).catch(() => {});
      else rec.pendingIce.push(m.data as RTCIceCandidateInit);
    }
  }

  private async flush(rec: Rec) {
    for (const c of rec.pendingIce.splice(0)) await rec.pc.addIceCandidate(c).catch(() => {});
  }

  /** Phòng càng đông thì mỗi luồng gửi đi càng nhẹ, để mạng của người dùng không bị quá tải. */
  private tuneBitrate() {
    const n = this.recs.size + 1;
    const q = n <= 2 ? { kbps: 1500, scale: 1, fps: 30 }
      : n <= 3 ? { kbps: 900, scale: 1, fps: 30 }
      : n <= 5 ? { kbps: 500, scale: 1.5, fps: 24 }
      : n <= 8 ? { kbps: 280, scale: 2, fps: 20 }
      : n <= 12 ? { kbps: 160, scale: 2.5, fps: 15 }
      : { kbps: 90, scale: 3, fps: 10 };
    for (const rec of this.recs.values()) {
      if (!rec.video || rec.pc.connectionState !== "connected") continue;
      const p = rec.video.getParameters();
      if (!p.encodings?.length) p.encodings = [{}];
      p.encodings[0].maxBitrate = q.kbps * 1000;
      p.encodings[0].scaleResolutionDownBy = q.scale;
      p.encodings[0].maxFramerate = q.fps;
      void rec.video.setParameters(p).catch(() => {});
    }
  }

  setLocalVideoTrack(track: MediaStreamTrack | null) {
    this.video = track;
    for (const rec of this.recs.values()) void rec.video?.replaceTrack(track).catch(() => {});
  }

  setState(s: { mic: boolean; cam: boolean }) {
    this.state = s;
    this.signal.send({ kind: "state", data: s });
  }

  sendChat(text: string) {
    const ts = Date.now();
    this.signal.send({ kind: "chat", data: { text, ts, name: this.me.name } });
    this.ev.onChat({ id: `${this.me.id}-${ts}`, from: this.me.id, name: this.me.name, text, ts, mine: true });
  }

  announceEnd() { this.signal.send({ kind: "ended" }); }

  close() {
    if (this.closed) return;
    this.closed = true;
    for (const rec of this.recs.values()) rec.pc.close();
    this.recs.clear();
    this.signal.leave();
  }
}
