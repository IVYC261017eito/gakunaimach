import { useState } from "react";
import { Loader2, MessageSquare, Shuffle, Sparkles, UserCheck, X } from "lucide-react";
import { pickRandomIcebreakerTopic, type IcebreakerTopic } from "../data/icebreakerTopics";
import { CATEGORY_COLORS } from "../data/mockSchoolData";
import { apiFetch } from "../utils/apiFetch";
import { safeReadJson } from "../utils/safeFetchJson";
import type { HobbyCategory, StudentProfile } from "../types";

interface StudentProfileModalProps {
  student: StudentProfile | null;
  viewerName?: string;
  viewerHobbies?: Array<{ category: HobbyCategory; label: string }>;
  onClose: () => void;
}

interface IcebreakerResult {
  bridgePoint: string;
  starters: Array<{ situation: string; line: string }>;
}

export function StudentProfileModal({
  student,
  viewerName,
  viewerHobbies = [],
  onClose,
}: StudentProfileModalProps) {
  const [loading, setLoading] = useState(false);
  const [bridge, setBridge] = useState<IcebreakerResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [randomTopic, setRandomTopic] = useState<IcebreakerTopic>(() =>
    pickRandomIcebreakerTopic({
      preferredCategories: student?.hobbies.map((h) => h.category),
    })
  );

  if (!student) return null;

  const myCategories = new Set(viewerHobbies.map((h) => h.category));
  const sharedCategories = Array.from(
    new Set(student.hobbies.filter((h) => myCategories.has(h.category)).map((h) => h.category))
  );

  const handleShuffleTopic = () => {
    setRandomTopic((prev) =>
      pickRandomIcebreakerTopic({
        excludeId: prev.id,
        preferredCategories: student.hobbies.map((h) => h.category),
      })
    );
  };

  const handleGenerateBridge = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/ai/icebreaker-bridge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentAName: viewerName || "クラスメイト",
          studentAHobbies:
            viewerHobbies.length > 0
              ? viewerHobbies.map((h) => `${h.category}: ${h.label}`)
              : ["学校生活・クラスの話題"],
          studentBName: student.name,
          studentBHobbies: student.hobbies.map((h) => `${h.category}: ${h.label}`),
        }),
      });
      const data = await safeReadJson<IcebreakerResult & { error?: string }>(res);
      if (!res.ok) throw new Error(data.error || "会話のきっかけ生成に失敗しました。");
      setBridge(data as IcebreakerResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "通信エラーが発生しました。");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-view-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-sm font-semibold ${student.avatarTone}`}
            >
              {student.initials}
            </div>
            <div>
              <h2 id="profile-view-title" className="text-base font-semibold text-slate-900">
                {student.name} さんのプロフィール
              </h2>
              <div className="text-xs text-slate-500">
                出席番号 <span className="font-mono-num">{student.seatNumber}</span>
                {sharedCategories.length > 0 && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="font-medium text-blue-700">
                      あなたと共通のジャンル: {sharedCategories.join("・")}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
            aria-label="閉じる"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6 text-sm">
          <div>
            <div className="text-xs font-medium text-slate-500">自己紹介</div>
            <p className="mt-1.5 leading-relaxed text-slate-800">{student.intro}</p>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <div className="text-xs font-medium text-slate-500">好きなこと・趣味</div>
            <ul className="mt-2 divide-y divide-slate-100">
              {student.hobbies.map((hobby, idx) => {
                const isShared = myCategories.has(hobby.category);
                return (
                  <li key={`${hobby.label}-${idx}`} className="flex items-center justify-between py-2 text-xs">
                    <div>
                      <span className={`font-medium ${CATEGORY_COLORS[hobby.category].textClass}`}>
                        {hobby.category}
                      </span>
                      <span className="mx-1.5 text-slate-300">/</span>
                      <span className="font-medium text-slate-900">{hobby.label}</span>
                    </div>
                    {isShared && (
                      <span className="inline-flex items-center gap-1 font-medium text-blue-600">
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>共通</span>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="border-t border-slate-100 pt-4 text-xs">
            <div className="font-medium text-slate-500">話しかけてほしいトピック</div>
            <p className="mt-1 text-sm text-slate-800">「{student.talkPrompt}」</p>
          </div>

          <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-blue-900">
                ランダム アイスブレイクお題（{randomTopic.category}）
              </span>
              <button
                type="button"
                onClick={handleShuffleTopic}
                className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50 whitespace-nowrap"
              >
                <Shuffle className="h-3 w-3" />
                <span>別のお題を引く</span>
              </button>
            </div>
            <p className="mt-2 text-sm font-semibold text-slate-900">
              「{randomTopic.prompt}」
            </p>
            <p className="mt-1 text-[11px] text-slate-600">{randomTopic.followUp}</p>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={handleGenerateBridge}
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>会話のきっかけを作成中...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{student.name}さんへの会話のきっかけをAIで提案</span>
                </>
              )}
            </button>

            {error && (
              <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            )}

            {bridge && (
              <div className="mt-3 space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
                <div className="font-medium text-blue-700">{bridge.bridgePoint}</div>
                <div className="divide-y divide-slate-200">
                  {bridge.starters.map((st, idx) => (
                    <div key={idx} className="py-2 first:pt-0 last:pb-0">
                      <div className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
                        <MessageSquare className="h-3 w-3" />
                        <span>{st.situation}</span>
                      </div>
                      <p className="mt-0.5 text-slate-900">「{st.line}」</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
