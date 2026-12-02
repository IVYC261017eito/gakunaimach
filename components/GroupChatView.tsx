import { useEffect, useMemo, useRef, useState } from "react";
import { Hash, MessageCircle, Send, User, Wifi, WifiOff } from "lucide-react";
import { StudentProfileModal } from "./StudentProfileModal";
import type {
  ActiveChatUser,
  ChatChannel,
  ChatMessage,
  LockedAccount,
  SchoolClass,
  StudentProfile,
} from "../types";

export const CHAT_CHANNELS: Array<{ id: ChatChannel; description: string }> = [
  { id: "クラス全体", description: "クラス連絡・雑談・自己紹介の続き" },
  { id: "ゲーム・エンタメ", description: "ゲーム・アニメ・動画・配信の話題" },
  { id: "音楽・ライブ", description: "好きなアーティスト・ボカロ・吹奏楽" },
  { id: "スポーツ・部活", description: "運動部・観戦・放課後の活動" },
  { id: "イラスト・読書", description: "イラスト制作・小説・マンガ・カフェ" },
];

interface GroupChatViewProps {
  schoolClass: SchoolClass;
  loggedInAccount: LockedAccount;
  students: StudentProfile[];
  currentStudent?: StudentProfile;
  messages: ChatMessage[];
  activeUsers: ActiveChatUser[];
  wsStatus: "connected" | "connecting" | "disconnected";
  onSendMessage: (channel: ChatChannel, body: string) => boolean;
}

export function GroupChatView({
  schoolClass,
  loggedInAccount,
  students,
  currentStudent,
  messages,
  activeUsers,
  wsStatus,
  onSendMessage,
}: GroupChatViewProps) {
  const [activeChannel, setActiveChannel] = useState<ChatChannel>("クラス全体");
  const [draft, setDraft] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);
  const [inspectStudent, setInspectStudent] = useState<StudentProfile | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const channelMessages = useMemo(
    () => messages.filter((m) => m.classId === schoolClass.id && m.channel === activeChannel),
    [messages, schoolClass.id, activeChannel]
  );

  const countByChannel = useMemo(() => {
    const map: Record<string, number> = {};
    for (const m of messages) {
      if (m.classId === schoolClass.id) {
        map[m.channel] = (map[m.channel] ?? 0) + 1;
      }
    }
    return map;
  }, [messages, schoolClass.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [channelMessages.length, activeChannel]);

  const handleOpenProfileByAccountOrName = (senderId: string, senderName: string) => {
    if (senderId === loggedInAccount.id) return;
    const found =
      students.find((s) => s.id === senderId) ??
      students.find((s) => s.name === senderName);
    if (found && found.id !== loggedInAccount.studentProfileId) {
      setInspectStudent(found);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    const ok = onSendMessage(activeChannel, trimmed);
    if (!ok) {
      setSendError("サーバーとの再接続中です。数秒後にもう一度送信してください。");
      return;
    }
    setSendError(null);
    setDraft("");
  };

  const activeChannelMeta =
    CHAT_CHANNELS.find((c) => c.id === activeChannel) ?? CHAT_CHANNELS[0];

  const classmates = students.filter((s) => s.id !== loggedInAccount.studentProfileId);

  return (
    <div className="space-y-4">
      {/* Header strip */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-base font-semibold text-slate-900">
            {schoolClass.name} グループチャット
          </h1>
          <p className="mt-0.5 text-xs text-slate-600">
            ログイン中のメンバー同士でリアルタイムに会話できます。相手の名前をタップすると趣味プロフィールを確認できます。
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-600 whitespace-nowrap shrink-0">
          {wsStatus === "connected" ? (
            <>
              <Wifi className="h-3.5 w-3.5 text-emerald-600" />
              <span className="font-medium text-emerald-700">リアルタイム接続中</span>
            </>
          ) : (
            <>
              <WifiOff className="h-3.5 w-3.5 text-amber-600" />
              <span className="font-medium text-amber-700">
                {wsStatus === "connecting" ? "接続中..." : "再接続待機中..."}
              </span>
            </>
          )}
          <span className="text-slate-300">·</span>
          <span className="font-mono-num">参加中 {activeUsers.length}名</span>
        </div>
      </div>

      {/* Main Split: Channels + Chat Timeline + Online Members */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left/Center Chat Workspace */}
        <section className="flex h-[560px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-8">
          {/* Channel Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 bg-slate-50/70 px-3 py-2">
            {CHAT_CHANNELS.map((ch) => {
              const selected = ch.id === activeChannel;
              const count = countByChannel[ch.id] ?? 0;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setActiveChannel(ch.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selected
                      ? "bg-blue-600 text-white"
                      : "text-slate-700 hover:bg-slate-200/70"
                  }`}
                >
                  <Hash className="h-3.5 w-3.5 opacity-80" />
                  <span>{ch.id}</span>
                  {count > 0 && (
                    <span
                      className={`font-mono-num text-[11px] ${
                        selected ? "text-blue-100" : "text-slate-400"
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Active Channel Subtitle */}
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2 text-xs text-slate-500">
            <span>#{activeChannel} · {activeChannelMeta.description}</span>
            <span className="font-mono-num whitespace-nowrap">
              {channelMessages.length}件のメッセージ
            </span>
          </div>

          {/* Messages Scroll Area */}
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {channelMessages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <MessageCircle className="h-8 w-8 text-slate-300" />
                <div className="mt-2 text-sm font-medium text-slate-700">
                  #{activeChannel} の最初のメッセージを送ってみましょう
                </div>
                <p className="mt-1 max-w-sm text-xs text-slate-500">
                  同じクラスの先生やクラスメイトがログインすると、このチャンネルでリアルタイムにやり取りできます。
                </p>
              </div>
            ) : (
              channelMessages.map((msg) => {
                const isSelf = msg.senderId === loggedInAccount.id;
                const matchedProfile = isSelf
                  ? undefined
                  : students.find((s) => s.id === msg.senderId) ??
                    students.find((s) => s.name === msg.senderName);
                const canInspect =
                  Boolean(matchedProfile) &&
                  matchedProfile?.id !== loggedInAccount.studentProfileId;

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isSelf ? "items-end" : "items-start"}`}
                  >
                    <div className="mb-1 flex items-center gap-1.5 text-[11px] text-slate-500">
                      {canInspect ? (
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenProfileByAccountOrName(msg.senderId, msg.senderName)
                          }
                          className="font-semibold text-blue-700 hover:underline"
                        >
                          {msg.senderName}
                        </button>
                      ) : (
                        <span className="font-semibold text-slate-800">{msg.senderName}</span>
                      )}
                      <span>·</span>
                      <span>{msg.senderRole === "teacher" ? "先生" : "生徒"}</span>
                      <span>·</span>
                      <span className="font-mono-num">{msg.createdAt}</span>
                    </div>
                    <div
                      className={`max-w-[82%] rounded-xl px-3.5 py-2 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                        isSelf
                          ? "bg-blue-600 text-white"
                          : "border border-slate-200 bg-slate-50 text-slate-900"
                      }`}
                    >
                      {msg.body}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          {/* Composer */}
          <form onSubmit={handleSubmit} className="border-t border-slate-200 bg-white p-3">
            {sendError && (
              <div className="mb-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs text-rose-700">
                {sendError}
              </div>
            )}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={1000}
                placeholder={`#${activeChannel} へメッセージを入力...`}
                className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Send className="h-3.5 w-3.5" />
                <span>送信</span>
              </button>
            </div>
          </form>
        </section>

        {/* Right Sidebar: Online Users + Registered Classmates */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h2 className="text-xs font-semibold text-slate-900">現在オンラインのメンバー</h2>
              <span className="font-mono-num text-xs text-slate-500">{activeUsers.length}名</span>
            </div>

            {activeUsers.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">接続中のメンバーを読み込んでいます...</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100">
                {activeUsers.map((user) => {
                  const isSelf = user.accountId === loggedInAccount.id;
                  const profile = isSelf
                    ? undefined
                    : students.find((s) => s.id === user.accountId) ??
                      students.find((s) => s.name === user.name);
                  const canView =
                    Boolean(profile) && profile?.id !== loggedInAccount.studentProfileId;

                  return (
                    <li
                      key={user.accountId}
                      className="flex items-center justify-between py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <User className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        {canView && profile ? (
                          <button
                            type="button"
                            onClick={() => setInspectStudent(profile)}
                            className="truncate font-medium text-blue-700 hover:underline"
                          >
                            {user.name}
                          </button>
                        ) : (
                          <span className="truncate font-medium text-slate-900">
                            {user.name}
                            {isSelf ? "（あなた）" : ""}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500 whitespace-nowrap shrink-0">
                        {user.role === "teacher" ? "先生" : "生徒"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h2 className="text-xs font-semibold text-slate-900">
                クラスメイトの趣味を見る
              </h2>
              <span className="font-mono-num text-xs text-slate-500">{classmates.length}名</span>
            </div>
            {classmates.length === 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-slate-500">
                他の生徒がクラスに参加すると、ここに一覧表示され、クリックして趣味や自己紹介を確認できます。
              </p>
            ) : (
              <ul className="mt-2 max-h-60 divide-y divide-slate-100 overflow-y-auto">
                {classmates.map((st) => (
                  <li key={st.id} className="py-2">
                    <button
                      type="button"
                      onClick={() => setInspectStudent(st)}
                      className="flex w-full items-center justify-between text-left text-xs hover:text-blue-700"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-slate-900">
                          {st.name}
                          <span className="ml-1.5 font-mono-num text-[11px] text-slate-400">
                            #{st.seatNumber}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-slate-500">
                          {st.hobbies.map((h) => h.label).join("・") || "趣味未設定"}
                        </div>
                      </div>
                      <span className="ml-2 text-[11px] font-medium text-blue-600 whitespace-nowrap shrink-0">
                        趣味を見る
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>

      {/* Read-only Hobby Profile Modal (when clicking another classmate) */}
      <StudentProfileModal
        student={inspectStudent}
        viewerName={loggedInAccount.name}
        viewerHobbies={currentStudent?.hobbies}
        onClose={() => setInspectStudent(null)}
      />
    </div>
  );
}
