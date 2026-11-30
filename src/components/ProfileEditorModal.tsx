import { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { HOBBY_CATEGORIES } from "../data/mockSchoolData";
import type { HobbyCategory, HobbyTag, ProfileVisibility, StudentProfile } from "../types";

interface ProfileEditorModalProps {
  open: boolean;
  onClose: () => void;
  profile: StudentProfile;
  onSave: (updated: StudentProfile) => void;
}

export function ProfileEditorModal({ open, onClose, profile, onSave }: ProfileEditorModalProps) {
  const [name, setName] = useState(profile.name);
  const [intro, setIntro] = useState(profile.intro);
  const [talkPrompt, setTalkPrompt] = useState(profile.talkPrompt);
  const [visibility, setVisibility] = useState<ProfileVisibility>(profile.visibility);
  const [hobbies, setHobbies] = useState<HobbyTag[]>(profile.hobbies);
  const [newCategory, setNewCategory] = useState<HobbyCategory>("ゲーム");
  const [newLabel, setNewLabel] = useState("");
  const [error, setError] = useState("");

  if (!open) return null;

  const handleAddHobby = () => {
    const trimmed = newLabel.trim();
    if (!trimmed) return;
    if (hobbies.length >= 6) {
      setError("趣味タグは最大6件まで登録できます。");
      return;
    }
    setError("");
    setHobbies((prev) => [...prev, { category: newCategory, label: trimmed }]);
    setNewLabel("");
  };

  const handleRemoveHobby = (idx: number) => {
    setHobbies((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("ニックネームを入力してください。");
      return;
    }
    onSave({
      ...profile,
      name: name.trim(),
      intro: intro.trim(),
      talkPrompt: talkPrompt.trim() || "共通の趣味について",
      visibility,
      hobbies,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-editor-title"
    >
      <form
        onSubmit={handleSubmit}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="profile-editor-title" className="text-base font-semibold text-slate-900">
              自分の自己紹介・趣味を編集
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              出席番号 {profile.seatNumber} · 登録内容はクラス内の交流支援のみに利用されます
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="閉じる"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="student-name" className="block text-xs font-medium text-slate-700">
              表示名（ニックネーム可）
            </label>
            <input
              id="student-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              placeholder="例: あおい"
            />
          </div>

          <div>
            <div className="text-xs font-medium text-slate-700">好きなこと・趣味タグ（最大6つ）</div>
            <div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
              {hobbies.map((hobby, idx) => (
                <div key={`${hobby.label}-${idx}`} className="flex items-center justify-between px-3 py-2 text-sm">
                  <div className="flex items-center gap-2 text-slate-800">
                    <span className="text-xs text-slate-500">{hobby.category}</span>
                    <span aria-hidden="true" className="text-slate-300">
                      /
                    </span>
                    <span className="font-medium">{hobby.label}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveHobby(idx)}
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                    aria-label={`${hobby.label}を削除`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as HobbyCategory)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                aria-label="趣味カテゴリ"
              >
                {HOBBY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddHobby();
                  }
                }}
                placeholder="例: ギター、スプラ、カフェ巡り"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddHobby}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>追加</span>
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="student-intro" className="block text-xs font-medium text-slate-700">
              クラスへの自己紹介
            </label>
            <textarea
              id="student-intro"
              rows={3}
              value={intro}
              onChange={(e) => setIntro(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              placeholder="どんなことが好きか、話してみたいことなど"
            />
          </div>

          <div>
            <label htmlFor="student-talk-prompt" className="block text-xs font-medium text-slate-700">
              話しかけてほしいトピック
            </label>
            <input
              id="student-talk-prompt"
              type="text"
              value={talkPrompt}
              onChange={(e) => setTalkPrompt(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              placeholder="例: おすすめのボカロ曲やゲームの話"
            />
          </div>

          <div>
            <label htmlFor="visibility-select" className="block text-xs font-medium text-slate-700">
              公開範囲・次年度クラス替え時の引き継ぎ設定
            </label>
            <select
              id="visibility-select"
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as ProfileVisibility)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="class">現在のクラス全員に公開（次年度は自分で選択し直す）</option>
              <option value="carryover_ready">現在のクラスに公開・次年度へ趣味タグのみ引き継ぎ許可</option>
              <option value="same_hobby">共通の趣味カテゴリを持つクラスメイトに優先表示</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            キャンセル
          </button>
          <button
            type="submit"
            className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            保存する
          </button>
        </div>
      </form>
    </div>
  );
}
