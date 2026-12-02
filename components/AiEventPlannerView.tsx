import { useMemo, useState } from "react";
import { AlertCircle, CalendarCheck2, CheckCircle2, Clock, Loader2, Sparkles } from "lucide-react";
import { CATEGORY_COLORS, HOBBY_CATEGORIES } from "../data/mockSchoolData";
import { apiFetch } from "../utils/apiFetch";
import { safeReadJson } from "../utils/safeFetchJson";
import type { AiEventProposal, SchoolClass, StudentProfile } from "../types";

interface AiEventPlannerViewProps {
  schoolClass: SchoolClass;
  students: StudentProfile[];
  adoptedEvents: AiEventProposal[];
  onAdoptEvent: (proposal: AiEventProposal) => void;
}

const GOAL_OPTIONS = [
  "異なる趣味グループ同士の自然な交流",
  "新学期・クラス替え直後の緊張ほぐし",
  "席替え・班決めの前のアイスブレイク",
  "学期末の振り返りとつながりの再確認",
];

export function AiEventPlannerView({
  schoolClass,
  students,
  adoptedEvents,
  onAdoptEvent,
}: AiEventPlannerViewProps) {
  const [goal, setGoal] = useState(GOAL_OPTIONS[0]);
  const [durationMinutes, setDurationMinutes] = useState<number>(25);
  const [teacherNote, setTeacherNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposals, setProposals] = useState<AiEventProposal[]>([]);
  const [adoptedTitles, setAdoptedTitles] = useState<Set<string>>(new Set());

  const hobbyDistribution = useMemo(() => {
    return HOBBY_CATEGORIES.map((category) => {
      const matchedStudents = students.filter((s) =>
        s.hobbies.some((h) => h.category === category)
      );
      const keywords = Array.from(
        new Set(
          matchedStudents.flatMap((s) =>
            s.hobbies.filter((h) => h.category === category).map((h) => h.label)
          )
        )
      ).slice(0, 4);

      return {
        category,
        count: matchedStudents.length,
        topKeywords: keywords,
      };
    }).sort((a, b) => b.count - a.count);
  }, [students]);

  const maxCount = Math.max(1, ...hobbyDistribution.map((d) => d.count));

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/ai/propose-events", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          className: schoolClass.name,
          studentCount: students.length,
          hobbySummary: hobbyDistribution,
          goal,
          durationMinutes,
          teacherNote: teacherNote.trim(),
        }),
      });
      const data = await safeReadJson<{ proposals?: AiEventProposal[]; error?: string }>(res);
      if (!res.ok) {
        throw new Error(data.error || "AI企画の生成に失敗しました。");
      }
      const list = Array.isArray(data.proposals) ? data.proposals : [];
      if (list.length === 0) {
        throw new Error("企画案を取得できませんでした。条件を変えてもう一度お試しください。");
      }
      setProposals(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "通信エラーが発生しました。");
    } finally {
      setLoading(false);
    }
  };

  const handleAdopt = (proposal: AiEventProposal) => {
    onAdoptEvent({
      ...proposal,
      id: `adopted-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      adoptedAt: "本日採用",
    });
    setAdoptedTitles((prev) => new Set(prev).add(proposal.title));
  };

  return (
    <div className="space-y-6">
      {/* Top Split: Class Hobby Trend (Left) + AI Planner Form (Right) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {schoolClass.name} 趣味傾向サマリー
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                現在のクラス登録データ（<span className="tabular-nums">{students.length}</span>名）をそのままAIに連携します
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-3.5">
            {hobbyDistribution.map((item) => {
              const widthPct = Math.round((item.count / maxCount) * 100);
              const color = CATEGORY_COLORS[item.category].hex;
              return (
                <div key={item.category}>
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="font-medium text-slate-800">{item.category}</span>
                    <span className="font-mono-num font-semibold text-slate-900">
                      {item.count}名
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${widthPct}%`, backgroundColor: color }}
                    />
                  </div>
                  {item.topKeywords.length > 0 && (
                    <div className="mt-1 truncate text-[11px] text-slate-500">
                      {item.topKeywords.join(" · ")}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              AI交流イベント提案（学級活動・LHR準備支援）
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              クラスの趣味分布から、先生が準備5分でそのまま授業に取り入れられる交流企画を3案生成します。
            </p>
          </div>

          <form onSubmit={handleGenerate} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="event-goal" className="block text-xs font-medium text-slate-700">
                  今回の目的
                </label>
                <select
                  id="event-goal"
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {GOAL_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="block text-xs font-medium text-slate-700">実施時間</div>
                <div className="mt-1.5 flex items-center gap-1.5 rounded-lg bg-slate-100 p-1">
                  {[
                    { mins: 10, label: "10分 (SHR)" },
                    { mins: 25, label: "25分 (前半)" },
                    { mins: 50, label: "50分 (LHR)" },
                  ].map((opt) => (
                    <button
                      key={opt.mins}
                      type="button"
                      onClick={() => setDurationMinutes(opt.mins)}
                      className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        durationMinutes === opt.mins
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="teacher-note" className="block text-xs font-medium text-slate-700">
                先生からの配慮ポイント・希望（任意）
              </label>
              <input
                id="teacher-note"
                type="text"
                value={teacherNote}
                onChange={(e) => setTeacherNote(e.target.value)}
                placeholder="例: まだ話せていない生徒同士が自然にペアになれる工夫を入れたい"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-slate-500">
                同趣味・異趣味ブリッジ・全体参加の3切り口で出力
              </span>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>クラスの傾向を分析中...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    <span>クラス傾向から企画を提案する</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div className="space-y-1">
                <div className="font-semibold">企画提案を実行できませんでした</div>
                <p>{error}</p>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Generated Proposals Section */}
      {proposals.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              AIが提案した {schoolClass.name} 向け交流企画（3案）
            </h3>
            <span className="text-xs text-slate-500">採用すると下のクラス実施予定に追加されます</span>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {proposals.map((prop, idx) => {
              const isAdopted = adoptedTitles.has(prop.title);
              return (
                <article
                  key={`${prop.title}-${idx}`}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
                >
                  <div>
                    <div className="text-xs text-slate-500">
                      <span>{prop.categoryFocus}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono-num">{prop.durationLabel}</span>
                    </div>
                    <h4 className="mt-1.5 text-base font-semibold text-slate-900">{prop.title}</h4>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{prop.subtitle}</p>

                    <div className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      <span>{prop.teacherPrepTime}</span>
                    </div>

                    <div className="mt-4 border-t border-slate-100 pt-3">
                      <div className="text-xs font-medium text-slate-700">進行ステップ</div>
                      <ol className="mt-2 space-y-1.5 text-xs text-slate-600">
                        {prop.steps.map((step, sIdx) => (
                          <li key={sIdx} className="flex gap-2">
                            <span className="font-mono-num font-semibold text-blue-600">
                              {sIdx + 1}.
                            </span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>

                    <div className="mt-3 border-t border-slate-100 pt-3 text-xs">
                      <div className="font-medium text-slate-700">黒板に書く最初の質問例</div>
                      <p className="mt-1 text-slate-800">{prop.conversationPrompt}</p>
                    </div>

                    <div className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
                      <span className="font-medium text-emerald-700">期待される効果: </span>
                      {prop.expectedOutcome}
                    </div>
                  </div>

                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => handleAdopt(prop)}
                      disabled={isAdopted}
                      className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        isAdopted
                          ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "bg-slate-900 text-white hover:bg-slate-800"
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{isAdopted ? "クラス予定に採用済み" : "この企画をクラス予定に採用"}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Adopted Schedule History */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <CalendarCheck2 className="h-4 w-4 text-blue-600" />
            <h3 className="text-sm font-semibold text-slate-900">採用済みの学級交流企画</h3>
          </div>
          <span className="font-mono-num text-xs text-slate-500">{adoptedEvents.length}件</span>
        </div>

        {adoptedEvents.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            採用された企画はまだありません。上の提案から「この企画をクラス予定に採用」を押すとここに追加されます。
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {adoptedEvents.map((ev, i) => (
              <div key={ev.id || i} className="py-4 first:pt-3 last:pb-0">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <div className="text-xs text-slate-500">
                      <span>{ev.categoryFocus}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{ev.durationLabel}</span>
                      {ev.adoptedAt && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="text-emerald-700">{ev.adoptedAt}</span>
                        </>
                      )}
                    </div>
                    <h4 className="mt-1 text-sm font-semibold text-slate-900">{ev.title}</h4>
                    <p className="mt-0.5 text-xs text-slate-600">{ev.subtitle}</p>
                  </div>
                  <div className="text-xs text-slate-500 shrink-0">{ev.teacherPrepTime}</div>
                </div>
                <div className="mt-2.5 text-xs text-slate-700">
                  <span className="font-medium text-slate-500">問いかけ例: </span>
                  {ev.conversationPrompt}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
