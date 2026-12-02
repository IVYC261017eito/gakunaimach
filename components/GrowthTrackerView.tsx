import { useState } from "react";
import { CheckCircle2, Lock, TrendingUp } from "lucide-react";
import type { SchoolClass, TermMetricSnapshot } from "../types";

interface GrowthTrackerViewProps {
  schoolClass: SchoolClass;
  snapshots: TermMetricSnapshot[];
  onSubmitCheckin: (answers: { talkable: boolean; sharedHobby: boolean; comfortable: boolean }) => void;
}

export function GrowthTrackerView({
  schoolClass,
  snapshots,
  onSubmitCheckin,
}: GrowthTrackerViewProps) {
  const [talkable, setTalkable] = useState(true);
  const [sharedHobby, setSharedHobby] = useState(true);
  const [comfortable, setComfortable] = useState(true);
  const [submitted, setSubmitted] = useState(false);

  const first = snapshots[0];
  const latest = snapshots[snapshots.length - 1];

  const metrics = [
    {
      key: "talkableRate" as const,
      label: "クラスに気軽に話せる人がいる",
      start: first?.talkableRate ?? 40,
      end: latest?.talkableRate ?? 85,
      color: "#2563EB",
    },
    {
      key: "sharedHobbyRate" as const,
      label: "趣味や好きなことを共有できる人がいる",
      start: first?.sharedHobbyRate ?? 35,
      end: latest?.sharedHobbyRate ?? 75,
      color: "#0D9488",
    },
    {
      key: "comfortRate" as const,
      label: "今のクラスで居心地がよいと感じる",
      start: first?.comfortRate ?? 50,
      end: latest?.comfortRate ?? 80,
      color: "#059669",
    },
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitCheckin({ talkable, sharedHobby, comfortable });
    setSubmitted(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {schoolClass.name} クラスの成長記録・学期ごとの振り返り
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              新学期（4月）と学期末で同じ任意アンケートを実施し、交流企画や学級活動による変化を定量的に振り返ります。
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500 shrink-0">
            <Lock className="h-3.5 w-3.5 text-slate-400" />
            <span>任意回答・個人特定やランキング表示なし（少人数時は非公開保護）</span>
          </div>
        </div>
      </section>

      {/* 3 Core KPI Delta Strip */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {metrics.map((m) => {
          const delta = m.end - m.start;
          return (
            <div key={m.key} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">{m.label}</div>
              <div className="mt-3 flex items-baseline justify-between">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono-num text-3xl font-bold text-slate-900">{m.end}%</span>
                  <span className="text-xs text-slate-400">
                    （4月: <span className="font-mono-num">{m.start}%</span>）
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 font-mono-num text-xs font-semibold text-emerald-700">
                  <TrendingUp className="h-3.5 w-3.5" />
                  <span>{delta >= 0 ? `+${delta}` : delta}pt</span>
                </span>
              </div>
            </div>
          );
        })}
      </section>

      {/* Main Split: Term-by-Term Bar Chart (Left) + Live Check-in Form (Right) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                学期別アンケート推移比較
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                回答者数: {snapshots.map((s) => `${s.term} ${s.respondentCount}名`).join(" · ")}
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-6">
            {metrics.map((m) => (
              <div key={m.key} className="space-y-2">
                <div className="text-xs font-medium text-slate-800">{m.label}</div>
                <div className="space-y-2">
                  {snapshots.map((snap) => {
                    const value = snap[m.key];
                    const isLatest = snap.term === "学期末 (現在)";
                    return (
                      <div key={snap.term} className="grid grid-cols-12 items-center gap-3 text-xs">
                        <div className="col-span-4 text-slate-600 sm:col-span-3">{snap.term}</div>
                        <div className="col-span-6 sm:col-span-7">
                          <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${value}%`,
                                backgroundColor: isLatest ? m.color : "#94A3B8",
                              }}
                            />
                          </div>
                        </div>
                        <div className="col-span-2 text-right font-mono-num font-semibold text-slate-900">
                          {value}%
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              今学期の振り返りアンケート（生徒回答デモ）
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              回答を送信すると、左側の「学期末（現在）」集計にリアルタイム反映されます。
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-800">
                1. クラスに気軽に話せる人がいますか？
              </div>
              <div className="flex gap-2">
                {[
                  { val: true, label: "はい・いる" },
                  { val: false, label: "まだ少ない" },
                ].map((opt) => (
                  <button
                    key={String(opt.val)}
                    type="button"
                    onClick={() => {
                      setTalkable(opt.val);
                      setSubmitted(false);
                    }}
                    className={`flex-1 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                      talkable === opt.val
                        ? "border-blue-600 bg-blue-50 text-blue-700"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-800">
                2. 趣味や好きなことを共有できる人がいますか？
              </div>
              <div className="flex gap-2">
                {[
                  { val: true, label: "はい・共有できる" },
                  { val: false, label: "これから探したい" },
                ].map((opt) => (
                  <button
                    key={String(opt.val)}
                    type="button"
                    onClick={() => {
                      setSharedHobby(opt.val);
                      setSubmitted(false);
                    }}
                    className={`flex-1 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                      sharedHobby === opt.val
                        ? "border-blue-600 bg-blue-50 text-blue-700"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-800">
                3. 今のクラスで居心地がよいと感じますか？
              </div>
              <div className="flex gap-2">
                {[
                  { val: true, label: "居心地がよい" },
                  { val: false, label: "もう少し慣れたい" },
                ].map((opt) => (
                  <button
                    key={String(opt.val)}
                    type="button"
                    onClick={() => {
                      setComfortable(opt.val);
                      setSubmitted(false);
                    }}
                    className={`flex-1 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                      comfortable === opt.val
                        ? "border-blue-600 bg-blue-50 text-blue-700"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              匿名で振り返りを送信する
            </button>

            {submitted && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>回答が匿名集計に反映されました。学期ごとの成長レポートが更新されています。</span>
              </div>
            )}
          </form>
        </section>
      </div>
    </div>
  );
}
