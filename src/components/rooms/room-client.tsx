"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Lock, MessageSquare, Mic, MicOff, MonitorUp, PhoneOff, Send, Sparkles, Users, Video, VideoOff, X } from "lucide-react";
import { toast } from "sonner";
import { endRoomAction, joinRoomAction } from "@/app/(app)/rooms/actions";
import { FilterPicker } from "@/components/rooms/filter-picker";
import { VideoTile } from "@/components/rooms/video-tile";
import { PasswordInput } from "@/components/ui/password-input";
import { CameraFilter, type FilterMode } from "@/lib/rtc/filters";
import { trackInLobby } from "@/lib/rtc/lobby";
import { iceServers, RoomMesh, type ChatMsg, type PeerView } from "@/lib/rtc/mesh";
import { BroadcastSignal, SupabaseSignal } from "@/lib/rtc/signal";
import { cn } from "@/lib/utils";

type Phase = "password" | "media" | "lobby" | "room" | "ended";
type Line = ChatMsg | { id: string; system: true; text: string; ts: number };
type Props = {
  room: { id: string; name: string; isPrivate: boolean };
  /** Khóa kênh của phòng; null nghĩa là phòng riêng tư và người dùng cần nhập mật khẩu. */
  channelKey: string | null;
  me: { name: string };
  canEnd: boolean;
  /** "broadcast" chỉ dùng để kiểm thử trên một máy, không cần Supabase. */
  signalKind?: "supabase" | "broadcast";
};

const statusOf = (c: RTCPeerConnectionState) =>
  c === "connected" ? undefined : c === "failed" ? "Không kết nối được. Thử đổi mạng hoặc nhờ admin cấu hình TURN." : c === "disconnected" ? "Mất kết nối, đang thử lại…" : "Đang kết nối…";
const clock = (ts: number) => new Date(ts).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
const elapsed = (s: number) => `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ""}${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

function Ctrl({ icon: Icon, label, on = true, danger, badge, onClick }: { icon: React.ComponentType<{ className?: string }>; label: string; on?: boolean; danger?: boolean; badge?: number; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} aria-pressed={danger ? undefined : !on} className="group relative flex w-14 flex-col items-center gap-1 md:w-16">
      <span className={cn("grid h-11 w-11 place-items-center rounded-full transition md:h-12 md:w-12", danger ? "bg-red-600 group-hover:bg-red-500" : on ? "bg-white/10 group-hover:bg-white/20" : "bg-white text-neutral-900")}>
        <Icon className="h-5 w-5" />
      </span>
      <span className="hidden text-[11px] text-white/70 md:block">{label}</span>
      {!!badge && <span className="absolute right-1 top-0 grid h-5 min-w-5 place-items-center rounded-full bg-red-500 px-1 text-[11px]">{badge}</span>}
    </button>
  );
}

export function RoomClient({ room, channelKey, me, canEnd, signalKind = "supabase" }: Props) {
  const router = useRouter();
  const peerId = useRef("");
  if (!peerId.current) peerId.current = crypto.randomUUID();

  const [key, setKey] = useState(channelKey);
  const [phase, setPhase] = useState<Phase>(channelKey ? "media" : "password");
  const [pw, setPw] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState("");
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [mode, setMode] = useState<FilterMode>({ kind: "none" });
  const [busy, setBusy] = useState(false);
  const [peers, setPeers] = useState<PeerView[]>([]);
  const [chat, setChat] = useState<Line[]>([]);
  const [side, setSide] = useState<null | "chat" | "people">(null);
  const [showFilter, setShowFilter] = useState(false);
  const [unread, setUnread] = useState(0);
  const [sharing, setSharing] = useState(false);
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [draft, setDraft] = useState("");
  const [noDevice, setNoDevice] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [copied, setCopied] = useState(false);

  const micRef = useRef<MediaStreamTrack | null>(null);
  const camRef = useRef<MediaStreamTrack | null>(null);
  const outRef = useRef<MediaStreamTrack | null>(null);
  const screenRef = useRef<MediaStreamTrack | null>(null);
  const filterRef = useRef<CameraFilter | null>(null);
  const meshRef = useRef<RoomMesh | null>(null);
  const lobbyOff = useRef<(() => void) | null>(null);
  const knownPeers = useRef<Map<string, string>>(new Map());
  const sideRef = useRef(side);
  sideRef.current = side;
  const chatEnd = useRef<HTMLDivElement>(null);

  const teardown = useCallback(() => {
    meshRef.current?.close(); meshRef.current = null;
    lobbyOff.current?.(); lobbyOff.current = null;
    filterRef.current?.dispose(); filterRef.current = null;
    for (const t of [micRef.current, camRef.current, outRef.current, screenRef.current]) t?.stop();
    micRef.current = camRef.current = outRef.current = screenRef.current = null;
  }, []);

  // Xin quyền camera, micro rồi hiện màn hình xem trước (sau khi đã có quyền vào phòng)
  useEffect(() => {
    if (!key) return;
    let dead = false;
    (async () => {
      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, facingMode: "user" } });
      } catch {
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { /* không có thiết bị nào */ }
      }
      if (dead) return void stream?.getTracks().forEach((t) => t.stop());
      micRef.current = stream?.getAudioTracks()[0] ?? null;
      camRef.current = stream?.getVideoTracks()[0] ?? null;
      outRef.current = camRef.current;
      filterRef.current = new CameraFilter(camRef.current);
      setNoDevice(!stream);
      setLocal(camRef.current ? new MediaStream([camRef.current]) : null);
      setPhase("lobby");
    })();
    return () => { dead = true; teardown(); };
  }, [key, teardown]);

  useEffect(() => { chatEnd.current?.scrollIntoView({ block: "end" }); }, [chat, side]);
  useEffect(() => {
    if (phase !== "room") return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const unlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwBusy(true); setPwError("");
    try {
      const r = await joinRoomAction(room.id, pw);
      if (!r.ok || !r.key) return void setPwError(r.ok ? "Không vào được phòng" : r.error);
      setKey(r.key); setPhase("media");
    } catch {
      setPwError("Không vào được phòng, hãy thử lại");
    } finally {
      setPwBusy(false);
    }
  };

  const swapOut = (track: MediaStreamTrack | null) => {
    const prev = outRef.current;
    if (prev && prev !== camRef.current && prev !== track) prev.stop();
    outRef.current = track;
    if (track) track.enabled = cam;
    if (!screenRef.current) {
      meshRef.current?.setLocalVideoTrack(track);
      setLocal(track ? new MediaStream([track]) : null);
    }
  };

  const applyMode = async (m: FilterMode) => {
    if (!filterRef.current || busy) return;
    setBusy(true);
    try {
      const r = await filterRef.current.setMode(m);
      swapOut(r.track);
      setMode(m);
      if (r.warning) toast.message(r.warning);
    } catch {
      toast.error("Không bật được hiệu ứng này trên thiết bị của bạn");
      swapOut((await filterRef.current.setMode({ kind: "none" })).track);
      setMode({ kind: "none" });
    } finally {
      setBusy(false);
    }
  };
  const setLevel = (v: number) => { filterRef.current?.setBeautyLevel(v); setMode({ kind: "beauty", level: v }); };

  const toggleMic = () => {
    if (!micRef.current) return toast.error("Không tìm thấy micro");
    micRef.current.enabled = !mic;
    setMic(!mic);
    meshRef.current?.setState({ mic: !mic, cam });
  };
  const toggleCam = () => {
    if (!camRef.current) return toast.error("Không tìm thấy camera");
    for (const t of [camRef.current, outRef.current]) if (t) t.enabled = !cam;
    setCam(!cam);
    meshRef.current?.setState({ mic, cam: !cam });
  };

  const stopShare = useCallback(() => {
    screenRef.current?.stop();
    screenRef.current = null;
    setSharing(false);
    meshRef.current?.setLocalVideoTrack(outRef.current);
    setLocal(outRef.current ? new MediaStream([outRef.current]) : null);
  }, []);
  const toggleShare = async () => {
    if (sharing) return stopShare();
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15 } } });
      const t = s.getVideoTracks()[0];
      t.onended = stopShare;
      screenRef.current = t;
      meshRef.current?.setLocalVideoTrack(t);
      setLocal(new MediaStream([t]));
      setSharing(true);
    } catch { /* người dùng hủy */ }
  };

  const leave = useCallback(() => { teardown(); router.push("/rooms"); }, [router, teardown]);

  const join = async () => {
    if (!key) return;
    const signal = signalKind === "broadcast" ? new BroadcastSignal(room.id) : new SupabaseSignal(room.id, key);
    const mesh = new RoomMesh(signal, { id: peerId.current, name: me.name }, iceServers(), {
      onPeers: (list) => {
        // Báo trong khung chat khi có người vào hoặc ra
        const now = new Map(list.map((p) => [p.id, p.name]));
        const notes: Line[] = [];
        for (const [id, name] of now) if (!knownPeers.current.has(id)) notes.push({ id: `in-${id}-${Date.now()}`, system: true, text: `${name} đã vào phòng`, ts: Date.now() });
        for (const [id, name] of knownPeers.current) if (!now.has(id)) notes.push({ id: `out-${id}-${Date.now()}`, system: true, text: `${name} đã rời phòng`, ts: Date.now() });
        knownPeers.current = now;
        if (notes.length) setChat((c) => [...c, ...notes]);
        setPeers(list);
      },
      onChat: (m) => { setChat((c) => [...c, m]); if (!m.mine && sideRef.current !== "chat") setUnread((n) => n + 1); },
      onEnded: () => { teardown(); setPhase("ended"); },
    });
    meshRef.current = mesh;
    try {
      await mesh.start(micRef.current, screenRef.current ?? outRef.current);
    } catch {
      mesh.close(); meshRef.current = null;
      return void toast.error("Không kết nối được phòng. Kiểm tra mạng rồi thử lại.");
    }
    mesh.setState({ mic, cam });
    if (signalKind === "supabase") lobbyOff.current = trackInLobby(room.id, peerId.current, me.name);
    setShowFilter(false);
    if (window.innerWidth >= 1024) setSide("chat");
    setPhase("room");
  };

  // Rời trang thì ngắt kết nối; tab bị ẩn thì gửi camera gốc vì trình duyệt tạm dừng việc vẽ hiệu ứng
  useEffect(() => {
    if (phase !== "room") return;
    const bye = () => meshRef.current?.close();
    const vis = () => {
      if (screenRef.current) return;
      meshRef.current?.setLocalVideoTrack(document.hidden ? camRef.current : outRef.current);
    };
    window.addEventListener("pagehide", bye);
    document.addEventListener("visibilitychange", vis);
    return () => { window.removeEventListener("pagehide", bye); document.removeEventListener("visibilitychange", vis); };
  }, [phase]);

  const sendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    meshRef.current?.sendChat(text.slice(0, 500));
    setDraft("");
  };

  const endForAll = async () => {
    if (!confirm("Đóng phòng cho tất cả mọi người?")) return;
    const r = await endRoomAction(room.id);
    if (!r.ok) return void toast.error(r.error);
    meshRef.current?.announceEnd();
    leave();
  };

  const copyLink = async () => {
    try { await navigator.clipboard.writeText(`${location.origin}/rooms/${room.id}`); setCopied(true); setTimeout(() => setCopied(false), 1800); toast.success(room.isPrivate ? "Đã chép link. Người vào sẽ cần nhập mật khẩu." : "Đã chép link mời"); }
    catch { toast.error("Không chép được link"); }
  };

  const total = peers.length + 1;
  const canShare = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia;
  const crowded = total > 9;

  if (phase === "password") {
    return (
      <Screen>
        <form onSubmit={unlock} className="mx-auto w-full max-w-sm rounded-2xl border border-white/10 bg-neutral-900 p-7 text-left shadow-2xl">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-primary"><Lock className="h-6 w-6" /></span>
          <h1 className="mt-4 text-center text-lg font-semibold">Phòng riêng tư</h1>
          <p className="mt-1 text-center text-sm text-white/60">“{room.name}” cần mật khẩu để vào.</p>
          <label htmlFor="room-pw" className="mt-5 block text-sm font-medium">Mật khẩu phòng</label>
          <div className="mt-1.5 text-neutral-900"><PasswordInput id="room-pw" autoFocus autoComplete="off" value={pw} maxLength={64} onChange={(e) => setPw(e.target.value)} aria-invalid={!!pwError} /></div>
          {pwError && <p role="alert" className="mt-2 text-sm text-red-400">{pwError}</p>}
          <button type="submit" disabled={pwBusy || !pw} className="mt-5 w-full rounded-full bg-[hsl(var(--gold))] py-2.5 font-semibold text-neutral-900 disabled:opacity-50">{pwBusy ? "Đang kiểm tra…" : "Vào phòng"}</button>
          <button type="button" onClick={() => router.push("/rooms")} className="mt-2 w-full rounded-full py-2 text-sm text-white/70 hover:bg-white/10">Quay lại</button>
        </form>
      </Screen>
    );
  }
  if (phase === "media") return <Screen><p>Đang bật camera và micro…</p></Screen>;
  if (phase === "ended") return <Screen><p className="text-lg font-semibold">Phòng đã được đóng</p><button className="mt-4 rounded-full bg-white px-5 py-2 text-neutral-900" onClick={() => router.push("/rooms")}>Về danh sách phòng</button></Screen>;

  if (phase === "lobby") {
    return (
      <div className="fixed inset-0 overflow-y-auto bg-neutral-950 p-4 text-white">
        <div className="mx-auto grid max-w-5xl gap-8 py-6 lg:grid-cols-[1.25fr_1fr]">
          <div>
            <div className="mb-4 flex items-center gap-2">
              <h1 className="truncate text-xl font-semibold">{room.name}</h1>
              {room.isPrivate && <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-xs"><Lock className="h-3 w-3" />Riêng tư</span>}
            </div>
            <VideoTile stream={local} name={me.name} muted mic={mic} cam={cam} mirror />
            <div className="mt-5 flex justify-center gap-4">
              <Ctrl icon={mic ? Mic : MicOff} label={mic ? "Tắt mic" : "Bật mic"} on={mic} onClick={toggleMic} />
              <Ctrl icon={cam ? Video : VideoOff} label={cam ? "Tắt camera" : "Bật camera"} on={cam} onClick={toggleCam} />
            </div>
            {noDevice && <p className="mt-3 text-center text-sm text-amber-300">Không truy cập được camera và micro. Hãy cho phép trong cài đặt trình duyệt; bạn vẫn vào phòng để xem và nhắn tin được.</p>}
          </div>
          <div className="space-y-5">
            <div className="max-h-[52vh] overflow-y-auto rounded-2xl border border-white/10 bg-neutral-900 p-4"><FilterPicker mode={mode} busy={busy} onPick={applyMode} onLevel={setLevel} /></div>
            <button type="button" onClick={join} className="w-full rounded-full bg-[hsl(var(--gold))] px-6 py-3 font-semibold text-neutral-900 hover:brightness-105">Tham gia phòng</button>
            <button type="button" onClick={leave} className="w-full rounded-full border border-white/20 px-6 py-2.5 text-sm hover:bg-white/10">Quay lại</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 flex flex-col bg-neutral-950 text-white">
      <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
        <h1 className="min-w-0 truncate font-semibold">{room.name}</h1>
        {room.isPrivate && <Lock className="h-4 w-4 shrink-0 text-white/60" aria-label="Phòng riêng tư" />}
        <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs tabular-nums text-white/70">{elapsed(seconds)}</span>
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={copyLink} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-sm hover:bg-white/20">{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}<span className="hidden sm:inline">Mời bạn bè</span></button>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-sm"><Users className="h-4 w-4" aria-hidden />{total}</span>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        <main className="min-w-0 flex-1 overflow-y-auto p-3">
          <div className="mx-auto grid min-h-full content-center gap-3" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${crowded ? 220 : total <= 2 ? 380 : 300}px), 1fr))`, maxWidth: total === 1 ? 900 : undefined }}>
            <VideoTile stream={local} name={`${me.name} (Bạn)`} muted mic={mic} cam={cam || sharing} mirror={!sharing} />
            {peers.map((p) => <VideoTile key={p.id} stream={p.stream} name={p.name} mic={p.mic} cam={p.cam} status={statusOf(p.conn)} />)}
          </div>
          {crowded && <p className="mx-auto mt-3 max-w-xl text-center text-xs text-white/50">Phòng đang rất đông nên chất lượng hình tự giảm để mạng đỡ nặng. Nên tắt camera khi không cần.</p>}
        </main>

        {side && (
          <aside className="absolute inset-0 z-20 flex flex-col bg-neutral-900 lg:static lg:inset-auto lg:w-[340px] lg:shrink-0 lg:border-l lg:border-white/10">
            <div className="flex items-center gap-1 border-b border-white/10 p-2">
              {([["chat", "Trò chuyện", MessageSquare], ["people", `Thành viên (${total})`, Users]] as const).map(([k, label, Icon]) => (
                <button key={k} type="button" onClick={() => { setSide(k); if (k === "chat") setUnread(0); }} className={cn("flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm", side === k ? "bg-white/15 font-semibold" : "text-white/60 hover:bg-white/10")}><Icon className="h-4 w-4" />{label}</button>
              ))}
              <button type="button" onClick={() => setSide(null)} aria-label="Đóng" className="rounded-lg p-2 hover:bg-white/10"><X className="h-4 w-4" /></button>
            </div>
            {side === "chat" ? (
              <div className="flex min-h-0 flex-1 flex-col">
                <ul className="flex-1 space-y-2 overflow-y-auto p-3 text-sm">
                  {chat.length === 0 && <li className="py-8 text-center text-white/50">Chưa có tin nhắn. Hãy chào mọi người nhé!</li>}
                  {chat.map((m) => "system" in m ? (
                    <li key={m.id} className="py-1 text-center text-xs text-white/50">{m.text}</li>
                  ) : (
                    <li key={m.id} className={cn("max-w-[88%]", m.mine && "ml-auto")}>
                      {!m.mine && <p className="mb-0.5 px-1 text-xs font-semibold text-[hsl(var(--gold))]">{m.name}</p>}
                      <p className={cn("whitespace-pre-wrap break-words rounded-2xl px-3 py-2", m.mine ? "rounded-br-md bg-primary" : "rounded-bl-md bg-white/10")}>{m.text}</p>
                      <p className={cn("mt-0.5 px-1 text-[10px] text-white/40", m.mine && "text-right")}>{clock(m.ts)}</p>
                    </li>
                  ))}
                  <div ref={chatEnd} />
                </ul>
                <form onSubmit={sendChat} className="flex gap-2 border-t border-white/10 p-3">
                  <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={500} placeholder="Nhập tin nhắn…" aria-label="Tin nhắn" className="min-w-0 flex-1 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm outline-none placeholder:text-white/50 focus:border-white/40" />
                  <button type="submit" aria-label="Gửi" className="grid h-10 w-10 place-items-center rounded-full bg-primary hover:brightness-110"><Send className="h-4 w-4" /></button>
                </form>
              </div>
            ) : (
              <ul className="flex-1 divide-y divide-white/5 overflow-y-auto p-2 text-sm">
                {[{ id: "me", name: `${me.name} (Bạn)`, mic, cam: cam || sharing, conn: "connected" as RTCPeerConnectionState }, ...peers].map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-2 py-2.5">
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-primary text-sm font-semibold">{p.name.trim().charAt(0).toUpperCase()}</span>
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    {p.conn !== "connected" && <span className="text-xs text-white/40">đang kết nối</span>}
                    {p.mic ? <Mic className="h-4 w-4 text-white/50" aria-label="Mic bật" /> : <MicOff className="h-4 w-4 text-red-400" aria-label="Mic tắt" />}
                    {p.cam ? <Video className="h-4 w-4 text-white/50" aria-label="Camera bật" /> : <VideoOff className="h-4 w-4 text-red-400" aria-label="Camera tắt" />}
                  </li>
                ))}
              </ul>
            )}
          </aside>
        )}
      </div>

      {showFilter && (
        <div className="absolute inset-x-3 bottom-24 z-30 mx-auto max-h-[62vh] w-auto max-w-[560px] overflow-y-auto rounded-2xl border border-white/10 bg-neutral-900/95 p-4 shadow-2xl backdrop-blur md:bottom-28">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Hiệu ứng khuôn mặt</h2><button type="button" onClick={() => setShowFilter(false)} aria-label="Đóng" className="rounded-full p-1 hover:bg-white/10"><X className="h-4 w-4" /></button></div>
          <FilterPicker mode={mode} busy={busy} onPick={applyMode} onLevel={setLevel} />
        </div>
      )}

      <footer className="flex flex-wrap items-start justify-center gap-x-2 gap-y-2 border-t border-white/10 bg-neutral-950 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 md:gap-x-4">
        <Ctrl icon={mic ? Mic : MicOff} label={mic ? "Tắt mic" : "Bật mic"} on={mic} onClick={toggleMic} />
        <Ctrl icon={cam ? Video : VideoOff} label={cam ? "Tắt camera" : "Bật camera"} on={cam} onClick={toggleCam} />
        <Ctrl icon={Sparkles} label="Hiệu ứng" on={mode.kind === "none" && !showFilter} onClick={() => setShowFilter((v) => !v)} />
        {canShare && <Ctrl icon={MonitorUp} label={sharing ? "Dừng chia sẻ" : "Chia sẻ"} on={!sharing} onClick={toggleShare} />}
        <Ctrl icon={MessageSquare} label="Trò chuyện" on={side !== "chat"} badge={unread} onClick={() => { setSide(side === "chat" ? null : "chat"); setUnread(0); }} />
        <Ctrl icon={Users} label="Thành viên" on={side !== "people"} onClick={() => setSide(side === "people" ? null : "people")} />
        <Ctrl icon={PhoneOff} label="Rời phòng" danger onClick={leave} />
        {canEnd && <button type="button" onClick={endForAll} className="mt-1.5 rounded-full border border-red-400/60 px-4 py-2 text-sm text-red-300 hover:bg-red-500/10">Đóng phòng</button>}
      </footer>
    </div>
  );
}

function Screen({ children }: { children: React.ReactNode }) {
  return <div className="fixed inset-0 grid place-items-center bg-neutral-950 p-6 text-center text-white"><div className="w-full">{children}</div></div>;
}
