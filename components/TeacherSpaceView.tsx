import { useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  HeartHandshake,
  Loader2,
  Megaphone,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  ThumbsUp,
  Trash2,
  X,
} from "lucide-react";
import { apiFetch } from "../utils/apiFetch";
import { safeReadJson } from "../utils/safeFetchJson";
import type {
  AnonymousQuestion,
  ClassPoll,
  SchoolClass,
  TeacherAnnouncement,
  UserRole,
} from "../types";

interface TeacherSpaceViewProps {
  schoolClass: SchoolClass;
  role: UserRole;
  announcements: TeacherAnnouncement[];
  questions: AnonymousQuestion[];
  polls: ClassPoll[];
  onReactAnnouncement: (id: string) => void;
  onAddAnnouncement: (title: string, body: string, tag: string) => void;
  onSubmitQuestion: (category: AnonymousQuestion["category"], body: string) => void;
  onReplyQuestion: (id: string, reply: string, escalationNote?: string) => void;
  onVotePoll: (pollId: string, optionId: string) => void;
  onCreatePoll: (payload: {
    question: string;
    options: string[];
    closesAt: string;
  }) => Promise<void>;
  onDeletePoll?: (pollId: string) => Promise<void>;
}

export function TeacherSpaceView({
  schoolClass,
  role,
  announcements,
  questions,
  polls,
  onReactAnnouncement,
  onAddAnnouncement,
  onSubmitQuestion,
  onReplyQuestion,
  onVotePoll,
  onCreatePoll,
  onDeletePoll,
}: TeacherSpaceViewProps) {
  // Teacher new announcement form
  const [newTitle, setNewTitle] = useState("");
  const [newBody, setNewBody] = useState("");
  const [newTag, setNewTag] = useState("LHR予告");
  const [showPostForm, setShowPostForm] = useState(false);

  // Student anonymous question form
  const [qCategory, setQCategory] = useState<AnonymousQuestion["category"]>("クラス交流");
  const [qBody, setQBody] = useState("");
  const [qNotice, setQNotice] = useState("");

  // Teacher reply drafting
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [escalationFlags, setEscalationFlags] = useState<Record<string, string>>({});
  const [aiDraftingId, setAiDraftingId] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  // Teacher dynamic poll creation
  const [showPollForm, setShowPollForm] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollClosesAt, setPollClosesAt] = useState("回答受付中");
  const [pollOptions, setPollOptions] = useState<string[]>(["", ""]);
  const [pollSubmitting, setPollSubmitting] = useState(false);
  const [pollError, setPollError] = useState<string | null>(null);

  const handlePublishAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newBody.trim()) return;
    onAddAnnouncement(newTitle.trim(), newBody.trim(), newTag);
    setNewTitle("");
    setNewBody("");
    setShowPostForm(false);
  };

  const handleQuestionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!qBody.trim()) return;
    onSubmitQuestion(qCategory, qBody.trim());
    setQBody("");
    setQNotice("匿名で先生に送信されました。個別の相談が必要な場合は下の相談窓口案内も利用できます。");
    setTimeout(() => setQNotice(""), 5000);
  };

  const handleCreatePollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanQ = pollQuestion.trim();
    const cleanOpts = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!cleanQ) {
      setPollError("アンケートの質問内容を入力してください。");
      return;
    }
    if (cleanOpts.length < 2) {
      setPollError("選択肢は2つ以上入力してください。");
      return;
    }
    setPollError(null);
    setPollSubmitting(true);
    try {
      await onCreatePoll({
        question: cleanQ,
        options: cleanOpts,
        closesAt: pollClosesAt.trim() || "回答受付中",
      });
      setPollQuestion("");
      setPollClosesAt("回答受付中");
      setPollOptions(["", ""]);
      setShowPollForm(false);
    } catch (err) {
      setPollError(err instanceof Error ? err.message : "アンケートの作成に失敗しました。");
    } finally {
      setPollSubmitting(false);
    }
  };

  const handleAiDraftReply = async (question: AnonymousQuestion) => {
    setAiDraftingId(question.id);
    setAiError(null);
    try {
      const res = await apiFetch("/api/ai/draft-teacher-reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          className: schoolClass.name,
          questionText: question.body,
          category: question.category,
        }),
      });
      const data = await safeReadJson<{
        draftReply?: string;
        needsEscalation?: boolean;
        teacherGuidance?: string;
        error?: string;
      }>(res);
      if (!res.ok) {
        throw new Error(data.error || "返信案の作成に失敗しました。");
      }
      setReplyDrafts((prev) => ({ ...prev, [question.id]: data.draftReply || "" }));
      if (data.needsEscalation) {
        setEscalationFlags((prev) => ({
          ...prev,
          [question.id]: data.teacherGuidance || "個別配慮・相談窓口案内を推奨",
        }));
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "通信エラーが発生しました。");
    } finally {
      setAiDraftingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Safety Positioning Banner */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {schoolClass.name} 先生と生徒の交流スペース
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              個人のLINEや電話番号を交換せずに、担任からのお知らせ・授業アンケート・匿名質問を安全にやり取りできます。
            </p>
          </div>
          {role === "teacher" && (
            <button
              type="button"
              onClick={() => setShowPostForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
            >
              <Megaphone className="h-3.5 w-3.5" />
              <span>{showPostForm ? "投稿フォームを閉じる" : "クラスにお知らせを投稿"}</span>
            </button>
          )}
        </div>

        {showPostForm && role === "teacher" && (
          <form onSubmit={handlePublishAnnouncement} className="mt-4 space-y-3 border-t border-slate-200 pt-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="ann-title" className="block text-xs font-medium text-slate-700">
                  タイトル
                </label>
                <input
                  id="ann-title"
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="例: 今週金曜日の席替えとグループワークについて"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="ann-tag" className="block text-xs font-medium text-slate-700">
                  分類
                </label>
                <select
                  id="ann-tag"
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  <option value="LHR予告">LHR予告</option>
                  <option value="連絡事項">連絡事項</option>
                  <option value="今週の話題">今週の話題</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="ann-body" className="block text-xs font-medium text-slate-700">
                メッセージ本文
              </label>
              <textarea
                id="ann-body"
                rows={3}
                value={newBody}
                onChange={(e) => setNewBody(e.target.value)}
                placeholder="クラス全体への連絡や声かけを入力してください"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                クラスへ公開する
              </button>
            </div>
          </form>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Teacher Announcements & Quick Class Poll */}
        <div className="space-y-6 lg:col-span-6">
          {/* Teacher Announcements */}
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-900">先生からのお知らせ</h3>
            <div className="mt-3 divide-y divide-slate-100">
              {announcements.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  このクラスのお知らせはまだありません。
                </p>
              ) : (
                announcements.map((ann) => (
                  <article key={ann.id} className="py-4 first:pt-2 last:pb-0">
                    <div className="text-xs text-slate-500">
                      <span className="font-medium text-blue-700">{ann.tag}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{ann.author}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{ann.postedAt}</span>
                    </div>
                    <h4 className="mt-1 text-sm font-semibold text-slate-900">{ann.title}</h4>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{ann.body}</p>
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={() => onReactAnnouncement(ann.id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                          ann.reactedByMe
                            ? "border-blue-200 bg-blue-50 text-blue-700"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <ThumbsUp className="h-3.5 w-3.5" />
                        <span>確認しました</span>
                        <span className="font-mono-num">{ann.reactions}</span>
                      </button>
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>

          {/* Class Polls */}
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-blue-600" />
                <h3 className="text-sm font-semibold text-slate-900">クラスアンケート</h3>
              </div>
              {role === "teacher" && (
                <button
                  type="button"
                  onClick={() => {
                    setShowPollForm((v) => !v);
                    setPollError(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 whitespace-nowrap"
                >
                  {showPollForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  <span>{showPollForm ? "作成を閉じる" : "新しいアンケートを作成"}</span>
                </button>
              )}
            </div>

            {role === "teacher" && showPollForm && (
              <form
                onSubmit={handleCreatePollSubmit}
                className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
              >
                {pollError && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    {pollError}
                  </div>
                )}

                <div>
                  <label htmlFor="poll-question" className="block text-xs font-medium text-slate-700">
                    質問内容
                  </label>
                  <input
                    id="poll-question"
                    type="text"
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    placeholder="例: 今週のLHRでやってみたい交流企画はどれですか？"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="poll-deadline" className="block text-xs font-medium text-slate-700">
                    回答期限・ラベル
                  </label>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {["回答受付中", "本日中", "今週金曜まで", "LHR前まで"].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setPollClosesAt(preset)}
                        className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                          pollClosesAt === preset
                            ? "border-blue-600 bg-white text-blue-700"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                    <input
                      id="poll-deadline"
                      type="text"
                      value={pollClosesAt}
                      onChange={(e) => setPollClosesAt(e.target.value)}
                      placeholder="自由入力（例: 4/20 15:00まで）"
                      className="min-w-[160px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-700">
                      選択肢（2〜6個）
                    </span>
                    {pollOptions.length < 6 && (
                      <button
                        type="button"
                        onClick={() => setPollOptions((prev) => [...prev, ""])}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                      >
                        <Plus className="h-3 w-3" />
                        <span>選択肢を追加</span>
                      </button>
                    )}
                  </div>
                  {pollOptions.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPollOptions((prev) => prev.map((o, i) => (i === idx ? val : o)));
                        }}
                        placeholder={`選択肢 ${idx + 1}`}
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                      {pollOptions.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                          aria-label={`選択肢${idx + 1}を削除`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowPollForm(false)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    キャンセル
                  </button>
                  <button
                    type="submit"
                    disabled={pollSubmitting}
                    className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {pollSubmitting ? "公開中..." : "アンケートを公開する"}
                  </button>
                </div>
              </form>
            )}

            {polls.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                {role === "teacher"
                  ? "実施中のアンケートはありません。「新しいアンケートを作成」からいつでもクラスにアンケートを出せます。"
                  : "現在実施中のアンケートはありません。先生が新しいアンケートを作成するとここに表示されます。"}
              </p>
            ) : (
              <div className="mt-4 space-y-5">
                {polls.map((poll) => {
                  const totalRaw = poll.options.reduce((acc, o) => acc + o.votes, 0);
                  const totalVotes = Math.max(1, totalRaw);
                  return (
                    <div key={poll.id} className="space-y-3 rounded-xl border border-slate-100 bg-slate-50/40 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs text-slate-500">
                            <span>{poll.closesAt}</span>
                            {poll.createdBy && <span> · 作成: {poll.createdBy}</span>}
                            <span> · 回答合計 </span>
                            <span className="font-mono-num font-medium text-slate-700">
                              {totalRaw}
                            </span>
                            票
                          </div>
                          <p className="mt-1 text-sm font-medium text-slate-900">{poll.question}</p>
                        </div>
                        {role === "teacher" && onDeletePoll && (
                          <button
                            type="button"
                            onClick={() => onDeletePoll(poll.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-700 shrink-0"
                            title="このアンケートを終了・削除"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>終了</span>
                          </button>
                        )}
                      </div>

                      <div className="space-y-2">
                        {poll.options.map((opt) => {
                          const pct = totalRaw > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0;
                          const isVoted = poll.votedOptionId === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => onVotePoll(poll.id, opt.id)}
                              className={`w-full rounded-lg border p-3 text-left transition-colors ${
                                isVoted
                                  ? "border-blue-600 bg-blue-50/60"
                                  : "border-slate-200 bg-white hover:border-slate-300"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-3 text-xs">
                                <span className="font-medium text-slate-800">{opt.label}</span>
                                <span className="font-mono-num font-semibold text-slate-700 shrink-0">
                                  {pct}% ({opt.votes})
                                </span>
                              </div>
                              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className={`h-full rounded-full ${
                                    isVoted ? "bg-blue-600" : "bg-slate-400"
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Safe Anonymous Question Box & Teacher Reply */}
        <div className="space-y-6 lg:col-span-6">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-900">匿名質問箱・リクエスト</h3>
            <p className="mt-1 text-xs text-slate-500">
              クラス交流のアイデアや授業・学校生活の気になることを先生に送れます。
            </p>

            <form onSubmit={handleQuestionSubmit} className="mt-4 space-y-3 border-b border-slate-200 pb-5">
              <div className="flex flex-wrap items-center gap-1.5">
                {(["クラス交流", "学校生活", "相談・配慮"] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setQCategory(cat)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      qCategory === cat
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                value={qBody}
                onChange={(e) => setQBody(e.target.value)}
                placeholder="例: 席替えの前に、話したことがない人と1回だけ自己紹介できる時間がほしいです"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] text-slate-500">
                  誹謗中傷や個人攻撃を含む投稿は自動フィルタで非公開保留となります
                </span>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>匿名で送る</span>
                </button>
              </div>
              {qNotice && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  {qNotice}
                </div>
              )}
            </form>

            {/* School Counseling Escalation Notice */}
            <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
              <HeartHandshake className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <div className="font-semibold">緊急の悩み・いじめ・体調に関するご相談</div>
                <p className="mt-0.5 leading-relaxed text-amber-800">
                  深刻な悩みや個別の配慮が必要な場合は、匿名質問箱ではなく学校指定の「スクールカウンセラー相談窓口（毎週火・木 保健室横）」または担任との個別面談へ直接つなぎます。
                </p>
              </div>
            </div>

            {aiError && (
              <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {aiError}
              </div>
            )}

            {/* Question List */}
            <div className="mt-4 divide-y divide-slate-100">
              {questions.map((q) => {
                const draft = replyDrafts[q.id] ?? "";
                const escalationHint = escalationFlags[q.id];
                const isDrafting = aiDraftingId === q.id;

                return (
                  <div key={q.id} className="py-4 first:pt-2 last:pb-0">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <div>
                        <span className="font-medium text-slate-700">{q.category}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{q.postedAt}</span>
                      </div>
                      <span
                        className={`font-medium ${
                          q.status === "回答済み"
                            ? "text-emerald-700"
                            : q.status === "窓口案内"
                            ? "text-amber-700"
                            : "text-blue-600"
                        }`}
                      >
                        {q.status}
                      </span>
                    </div>

                    <p className="mt-1.5 text-sm text-slate-800">{q.body}</p>

                    {q.teacherReply ? (
                      <div className="mt-2.5 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                        <div className="font-semibold text-slate-900">担任からの返信</div>
                        <p className="mt-1">{q.teacherReply}</p>
                        {q.escalationNote && (
                          <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-amber-700">
                            <ShieldAlert className="h-3.5 w-3.5" />
                            <span>{q.escalationNote}</span>
                          </div>
                        )}
                      </div>
                    ) : role === "teacher" ? (
                      <div className="mt-3 space-y-2">
                        {escalationHint && (
                          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <span>{escalationHint}</span>
                          </div>
                        )}
                        <textarea
                          rows={2}
                          value={draft}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                          placeholder="先生からの返信を入力..."
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => handleAiDraftReply(q)}
                            disabled={isDrafting}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                          >
                            {isDrafting ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                                <span>下書き作成中...</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                                <span>AIで返信下書きを作成</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (!draft.trim()) return;
                              onReplyQuestion(q.id, draft.trim(), escalationHint);
                            }}
                            className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                          >
                            返信を公開
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-2 text-xs text-slate-400">担任の先生からの返信待ちです</div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
