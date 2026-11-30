import { useState } from "react";
import { Plus, Trash2, UserPlus, Users, X } from "lucide-react";
import { HOBBY_CATEGORIES } from "../data/mockSchoolData";
import type { HobbyCategory, HobbyTag, StudentProfile } from "../types";

interface AddClassmateModalProps {
  open: boolean;
  onClose: () => void;
  classId: string;
  classNameLabel: string;
  nextSeatNumber: number;
  onAddStudent: (student: StudentProfile) => void;
  onAddSampleBatch: () => void;
}

const AVATAR_TONES = [
  "bg-blue-600 text-white",
  "bg-teal-600 text-white",
  "bg-amber-600 text-white",
  "bg-violet-600 text-white",
  "bg-emerald-600 text-white",
  "bg-rose-600 text-white",
];

export function AddClassmateModal({
  open,
  onClose,
  classId,
  classNameLabel,
  nextSeatNumber,
  onAddStudent,
  onAddSampleBatch,
}: AddClassmateModalProps) {
  const [name, setName] = useState("");
  const [seatNumber, setSeatNumber] = useState(nextSeatNumber);
  const [hobbies, setHobbies] = useState<HobbyTag[]>([]);
  const [cat, setCat] = useState<HobbyCategory>("音楽");
  const [label, setLabel] = useState("");
  const [intro, setIntro] = useState("");
  const [talkPrompt, setTalkPrompt] = useState("");
  const [error, setError] = useState("");

  if (!open) return null;

  const handleAddHobby = () => {
    const trimmed = label.trim();
    if (!trimmed) return;
    setHobbies((prev) => [...prev, { category: cat, label: trimmed }]);
    setLabel("");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("クラスメイトの名前を入力してください。");
      return;
    }

    const cleanName = name.trim();
    const initials = cleanName.slice(0, 2).toUpperCase();
    const tone = AVATAR_TONES[seatNumber % AVATAR_TONES.length];

    onAddStudent({
      id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      classId,
      seatNumber: Math.max(1, Number(seatNumber) || nextSeatNumber),
      name: cleanName,
      initials,
      avatarTone: tone,
      hobbies,
      intro: intro.trim() || "よろしくお願いします！",
      talkPrompt: talkPrompt.trim() || "好きな趣味について",
      visibility: "class",
      joinedAt: new Date().toISOString().slice(0, 10),
    });

    setName("");
    setHobbies([]);
    setIntro("");
    setTalkPrompt("");
    setError("");
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-classmate-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="add-classmate-title" className="text-base font-semibold text-slate-900">
              {classNameLabel} にクラスメイトを登録
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              他の生徒が招待から参加した状態を再現したり、手動でクラスメイトを追加できます
            </p>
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

        <div className="space-y-5 p-6">
          <div className="flex flex-col gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs text-slate-600">
              <div className="font-semibold text-slate-900">まとめて試したい場合</div>
              <p className="mt-0.5">6名分のクラスメイト（趣味・自己紹介付き）をこのクラスに参加させます。</p>
            </div>
            <button
              type="button"
              onClick={() => {
                onAddSampleBatch();
                onClose();
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <Users className="h-3.5 w-3.5 text-blue-600" />
              <span>6名を招待参加させる</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 border-t border-slate-100 pt-4">
            <div className="text-xs font-semibold text-slate-800">1名ずつ手動で追加</div>

            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label htmlFor="cm-name" className="block text-xs font-medium text-slate-700">
                  生徒名
                </label>
                <input
                  id="cm-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="例: はると"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="cm-seat" className="block text-xs font-medium text-slate-700">
                  出席番号
                </label>
                <input
                  id="cm-seat"
                  type="number"
                  min={1}
                  max={60}
                  value={seatNumber}
                  onChange={(e) => setSeatNumber(Number(e.target.value))}
                  className="font-mono-num mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-700">趣味タグ</div>
              {hobbies.length > 0 && (
                <div className="mt-1.5 divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {hobbies.map((h, i) => (
                    <div key={i} className="flex items-center justify-between px-3 py-1.5 text-xs">
                      <span>
                        {h.category} / {h.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => setHobbies((p) => p.filter((_, idx) => idx !== i))}
                        className="text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-2 flex gap-2">
                <select
                  value={cat}
                  onChange={(e) => setCat(e.target.value as HobbyCategory)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  {HOBBY_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddHobby();
                    }
                  }}
                  placeholder="趣味を入力"
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={handleAddHobby}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>追加</span>
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="cm-intro" className="block text-xs font-medium text-slate-700">
                自己紹介
              </label>
              <input
                id="cm-intro"
                type="text"
                value={intro}
                onChange={(e) => setIntro(e.target.value)}
                placeholder="例: バンドとラーメンが好きです"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label htmlFor="cm-talk" className="block text-xs font-medium text-slate-700">
                話しかけトピック
              </label>
              <input
                id="cm-talk"
                type="text"
                value={talkPrompt}
                onChange={(e) => setTalkPrompt(e.target.value)}
                placeholder="例: 好きなアーティストの話"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                キャンセル
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>クラスに追加</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
