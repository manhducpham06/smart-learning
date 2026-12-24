"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Mic, MicOff, MessageSquare, MonitorUp, PhoneOff, Send, Sparkles, Users, Video, VideoOff, X } from "lucide-react";
import { toast } from "sonner";
import { endRoomAction } from "@/app/(app)/rooms/actions";
import { FilterPicker } from "@/components/rooms/filter-picker";
import { VideoTile } from "@/components/rooms/video-tile";
import { CameraFilter, type FilterMode } from "@/lib/rtc/filters";
import { trackInLobby } from "@/lib/rtc/lobby";
import { iceServers, RoomMesh, type ChatMsg, type PeerView } from "@/lib/rtc/mesh";
import { BroadcastSignal, SupabaseSignal } from "@/lib/rtc/signal";
import { cn } from "@/lib/utils";

type Phase = "media" | "lobby" | "room" | "full" | "ended";
type Props = {
  room: { id: string; name: string; max: number };
  me: { name: string };
  canEnd: boolean;
  /** "broadcast" chỉ dùng để kiểm thử trên một máy, không cần Supabase. */
  signalKind?: "supabase" | "broadcast";
};

const statusOf = (c: RTCPeerConnectionState) =>
  c === "connected" ? undefined : c === "failed" ? "Không kết nối được. Thử đổi mạng hoặc nhờ admin cấu hình TURN." : c === "disconnected" ? "Mất kết nối, đang thử lại…" : "Đang kết nối…";

export function RoomClient({ room, me, canEnd, signalKind = "supabase" }: Props) {
  const router = useRouter();
  const peerId = useRef("");
  if (!peerId.current) peerId.current = crypto.randomUUID();

  const [phase, setPhase] = useState<Phase>("media");
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [mode, setMode] = useState<FilterMode>({ kind: "none" });
  const [busy, setBusy] = useState(false);
  const [peers, setPeers] = useState<PeerView[]>([]);
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [panel, setPanel] = useState<null | "chat" | "filter">(null);
  const [unread, setUnread] = useState(0);
  const [sharing, setSharing] = useState(false);
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [draft, setDraft] = useState("");
  const [noDevice, setNoDevice] = useState(false);

  const micRef = useRef<MediaStreamTrack | null>(null);
  const camRef = useRef<MediaStreamTrack | null>(null);
  const outRef = useRef<MediaStreamTrack | null>(null);
  const screenRef = useRef<MediaStreamTrack | null>(null);
  const filterRef = useRef<CameraFilter | null>(null);
  const meshRef = useRef<RoomMesh | null>(null);
  const lobbyOff = useRef<(() => void) | null>(null);
  const admitted = useRef(false);
  const panelRef = useRef(panel);
  panelRef.current = panel;
  const chatEnd = useRef<HTMLDivElement>(null);

  const teardown = useCallback(() => {
    meshRef.current?.close(); meshRef.current = null;
    lobbyOff.current?.(); lobbyOff.current = null;
    filterRef.current?.dispose(); filterRef.current = null;
    for (const t of [micRef.current, camRef.current, outRef.current, screenRef.current]) t?.stop();
    micRef.current = camRef.current = outRef.current = screenRef.current = null;
  }, []);

  // 1. Xin quyền camera và micro, hiện màn hình xem trước
  useEffect(() => {
    let dead = false;
    (async () => {
      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 24 }, facingMode: "user" } });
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
  }, [teardown]);

  useEffect(() => { chatEnd.current?.scrollIntoView({ block: "end" }); }, [chat, panel]);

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
      const r = await filterRef.current.setMode({ kind: "none" });
      swapOut(r.track);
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
    const signal = signalKind === "broadcast" ? new BroadcastSignal(room.id) : new SupabaseSignal(room.id);
    const mesh = new RoomMesh(signal, { id: peerId.current, name: me.name }, iceServers(), {
      onPeers: (list) => {
        setPeers(list);
        if (!admitted.current) {
          if (list.length >= room.max) { mesh.close(); meshRef.current = null; setPhase("full"); } else admitted.current = true;
        }
      },
      onChat: (m) => { setChat((c) => [...c, m]); if (!m.mine && panelRef.current !== "chat") setUnread((n) => n + 1); },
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
    if (signalKind === "supabase") lobbyOff.current = trackInLobby(room.id, peerId.current);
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

  const tiles = useMemo(() => peers, [peers]);
  const total = tiles.length + 1;
  const canShare = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia;

  const btn = (on = true, danger = false) => cn("grid h-12 w-12 place-items-center rounded-full transition", danger ? "bg-red-600 hover:bg-red-500" : on ? "bg-white/15 hover:bg-white/25" : "bg-white text-neutral-900 hover:bg-white/90");

  if (phase === "media") return <Screen><p>Đang bật camera và micro…</p></Screen>;
  if (phase === "full") return <Screen><p className="text-lg font-semibold">Phòng đã đủ người</p><p className="text-sm text-white/70">Phòng này tối đa {room.max} người.</p><button className="mt-4 rounded-full bg-white px-5 py-2 text-neutral-900" onClick={leave}>Về danh sách phòng</button></Screen>;
  if (phase === "ended") return <Screen><p className="text-lg font-semibold">Phòng đã được đóng</p><button className="mt-4 rounded-full bg-white px-5 py-2 text-neutral-900" onClick={() => router.push("/rooms")}>Về danh sách phòng</button></Screen>;

  if (phase === "lobby") {
    return (
      <div className="fixed inset-0 overflow-y-auto bg-neutral-950 p-4 text-white">
        <div className="mx-auto grid max-w-4xl gap-6 py-6 md:grid-cols-[1.3fr_1fr]">
          <div>
            <h1 className="mb-3 text-xl font-semibold">{room.name}</h1>
            <VideoTile stream={local} name={me.name} muted mic={mic} cam={cam} mirror />
            <div className="mt-4 flex justify-center gap-3">
              <button type="button" className={btn(mic)} onClick={toggleMic} aria-label={mic ? "Tắt mic" : "Bật mic"}>{mic ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}</button>
              <button type="button" className={btn(cam)} onClick={toggleCam} aria-label={cam ? "Tắt camera" : "Bật camera"}>{cam ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}</button>
            </div>
            {noDevice && <p className="mt-3 text-center text-sm text-amber-300">Không truy cập được camera và micro. Hãy cho phép trong cài đặt trình duyệt; bạn vẫn vào phòng để xem và nhắn tin được.</p>}
          </div>
          <div className="space-y-5">
            <FilterPicker mode={mode} busy={busy} onPick={applyMode} onLevel={setLevel} />
            <button type="button" onClick={join} className="w-full rounded-full bg-[hsl(var(--gold))] px-6 py-3 font-semibold text-neutral-900 hover:brightness-105">Tham gia phòng</button>
            <button type="button" onClick={leave} className="w-full rounded-full border border-white/20 px-6 py-2.5 text-sm hover:bg-white/10">Quay lại</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 flex flex-col bg-neutral-950 text-white">
      <header className="flex items-center gap-3 px-4 py-3">
        <h1 className="min-w-0 flex-1 truncate font-semibold">{room.name}</h1>
        <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-sm"><Users className="h-4 w-4" aria-hidden />{total}/{room.max}</span>
      </header>
      <div className="flex min-h-0 flex-1">
        <main className={cn("grid min-h-0 flex-1 content-center gap-3 overflow-y-auto p-3", total === 1 ? "grid-cols-1" : total <= 4 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-2 lg:grid-cols-3")}>
          <VideoTile stream={local} name={`${me.name} (Bạn)`} muted mic={mic} cam={cam || sharing} mirror={!sharing} />
          {tiles.map((p) => <VideoTile key={p.id} stream={p.stream} name={p.name} mic={p.mic} cam={p.cam} status={statusOf(p.conn)} />)}
        </main>
        {panel && (
          <aside className="absolute inset-x-0 bottom-20 z-20 mx-3 max-h-[60vh] overflow-y-auto rounded-2xl border border-white/10 bg-neutral-900 p-4 shadow-2xl md:static md:mx-0 md:max-h-none md:w-80 md:rounded-none md:border-0 md:border-l md:shadow-none">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">{panel === "chat" ? "Trò chuyện" : "Hiệu ứng"}</h2>
              <button type="button" onClick={() => setPanel(null)} aria-label="Đóng" className="rounded-full p-1 hover:bg-white/10"><X className="h-4 w-4" /></button>
            </div>
            {panel === "filter" ? <FilterPicker mode={mode} busy={busy} onPick={applyMode} onLevel={setLevel} /> : (
              <div className="flex h-[50vh] flex-col md:h-[calc(100vh-11rem)]">
                <ul className="flex-1 space-y-2 overflow-y-auto pr-1 text-sm">
                  {chat.length === 0 && <li className="text-white/60">Chưa có tin nhắn. Hãy chào mọi người nhé!</li>}
                  {chat.map((m) => (
                    <li key={m.id} className={cn("max-w-[90%] rounded-2xl px-3 py-2", m.mine ? "ml-auto bg-primary" : "bg-white/10")}>
                      {!m.mine && <p className="text-xs font-semibold text-gold">{m.name}</p>}
                      <p className="whitespace-pre-wrap break-words">{m.text}</p>
                    </li>
                  ))}
                  <div ref={chatEnd} />
                </ul>
                <form onSubmit={sendChat} className="mt-3 flex gap-2">
                  <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={500} placeholder="Nhập tin nhắn…" aria-label="Tin nhắn" className="min-w-0 flex-1 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm outline-none placeholder:text-white/50" />
                  <button type="submit" aria-label="Gửi" className="grid h-10 w-10 place-items-center rounded-full bg-primary"><Send className="h-4 w-4" /></button>
                </form>
              </div>
            )}
          </aside>
        )}
      </div>
      <footer className="flex flex-wrap items-center justify-center gap-3 px-3 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-2">
        <button type="button" className={btn(mic)} onClick={toggleMic} aria-label={mic ? "Tắt mic" : "Bật mic"}>{mic ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}</button>
        <button type="button" className={btn(cam)} onClick={toggleCam} aria-label={cam ? "Tắt camera" : "Bật camera"}>{cam ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}</button>
        <button type="button" className={btn(mode.kind === "none")} onClick={() => setPanel(panel === "filter" ? null : "filter")} aria-label="Hiệu ứng khuôn mặt"><Sparkles className="h-5 w-5" /></button>
        {canShare && <button type="button" className={btn(!sharing)} onClick={toggleShare} aria-label={sharing ? "Dừng chia sẻ màn hình" : "Chia sẻ màn hình"}><MonitorUp className="h-5 w-5" /></button>}
        <button type="button" className={cn(btn(true), "relative")} onClick={() => { setPanel(panel === "chat" ? null : "chat"); setUnread(0); }} aria-label="Trò chuyện">
          <MessageSquare className="h-5 w-5" />
          {unread > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-red-500 px-1 text-[11px]">{unread}</span>}
        </button>
        <button type="button" className={btn(true, true)} onClick={leave} aria-label="Rời phòng"><PhoneOff className="h-5 w-5" /></button>
        {canEnd && <button type="button" onClick={endForAll} className="rounded-full border border-red-400/60 px-4 py-2 text-sm text-red-300 hover:bg-red-500/10">Đóng phòng</button>}
      </footer>
    </div>
  );
}

function Screen({ children }: { children: React.ReactNode }) {
  return <div className="fixed inset-0 grid place-items-center bg-neutral-950 p-6 text-center text-white"><div>{children}</div></div>;
}
