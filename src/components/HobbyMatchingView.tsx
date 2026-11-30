import { useMemo, useState } from "react";
import { Check, Edit3, Plus, Search, Shuffle, UserCheck, UserPlus, Users, X } from "lucide-react";
import { pickRandomIcebreakerTopic, type IcebreakerTopic } from "../data/icebreakerTopics";
import { CATEGORY_COLORS, HOBBY_CATEGORIES } from "../data/mockSchoolData";
import type {
  ActiveChatUser,
  ChatChannel,
  ChatMessage,
  HobbyCategory,
  HobbyMatchingGroup,
  LockedAccount,
  SchoolClass,
  StudentProfile,
} from "../types";
import { GroupChatView } from "./GroupChatView";
import { StudentProfileModal } from "./StudentProfileModal";

interface HobbyMatchingViewProps {
  schoolClass: SchoolClass;
  students: StudentProfile[];
  hobbyGroups: HobbyMatchingGroup[];
  currentStudent?: StudentProfile;
  loggedInAccount: LockedAccount;
  chatMessages: ChatMessage[];
  activeChatUsers: ActiveChatUser[];
  wsStatus: "connected" | "connecting" | "disconnected";
  onSendChatMessage: (channel: ChatChannel, body: string) => boolean;
  onEditProfile: () => void;
  onOpenAddClassmate: () => void;
  onCreateHobbyGroup: (payload: {
    title: string;
    category: HobbyCategory;
    description: string;
    talkPrompt: string;
  }) => Promise<void>;
  onToggleJoinHobbyGroup: (groupId: string) => Promise<void>;
}

export function HobbyMatchingView({
  schoolClass,
  students,
  hobbyGroups,
  currentStudent,
  loggedInAccount,
  chatMessages,
  activeChatUsers,
  wsStatus,
  onSendChatMessage,
  onEditProfile,
  onOpenAddClassmate,
  onCreateHobbyGroup,
  onToggleJoinHobbyGroup,
}: HobbyMatchingViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<HobbyCategory | "すべて">("すべて");
  const [matchMode, setMatchMode] = useState<"all" | "shared" | "cross">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [inspectedStudent, setInspectedStudent] = useState<StudentProfile | null>(null);

  const [showGroupCreator, setShowGroupCreator] = useState(false);
  const [groupTitle, setGroupTitle] = useState("");
  const [groupCategory, setGroupCategory] = useState<HobbyCategory>(
    currentStudent?.hobbies[0]?.category ?? "ゲーム"
  );
  const [groupDesc, setGroupDesc] = useState("");
  const [groupPrompt, setGroupPrompt] = useState("");
  const [groupSubmitting, setGroupSubmitting] = useState(false);
  const [groupError, setGroupError] = useState<string | null>(null);

  const [randomTopic, setRandomTopic] = useState<IcebreakerTopic>(() =>
    pickRandomIcebreakerTopic({
      preferredCategories: currentStudent?.hobbies.map((h) => h.category),
    })
  );

  const isTeacher = loggedInAccount.role === "teacher";

  const myCategories = useMemo(
    () => new Set((currentStudent?.hobbies ?? []).map((h) => h.category)),
    [currentStudent]
  );

  const classmatesWithMatch = useMemo(() => {
    const others = currentStudent
      ? students.filter((s) => s.id !== currentStudent.id)
      : students;
    return others
      .map((student) => {
        const sharedCategories = Array.from(
          new Set(student.hobbies.filter((h) => myCategories.has(h.category)).map((h) => h.category))
        );
        const matchScore = sharedCategories.length;
        return {
          student,
          sharedCategories,
          matchScore,
        };
      })
      .filter(({ student, sharedCategories }) => {
        if (selectedCategory !== "すべて") {
          const hasCat = student.hobbies.some((h) => h.category === selectedCategory);
          if (!hasCat) return false;
        }
        if (matchMode === "shared" && sharedCategories.length === 0) return false;
        if (matchMode === "cross" && sharedCategories.length > 0) return false;

        if (searchQuery.trim()) {
          const q = searchQuery.trim().toLowerCase();
          const hitName = student.name.toLowerCase().includes(q);
          const hitIntro = student.intro.toLowerCase().includes(q);
          const hitHobby = student.hobbies.some(
            (h) => h.label.toLowerCase().includes(q) || h.category.toLowerCase().includes(q)
          );
          return hitName || hitIntro || hitHobby;
        }
        return true;
      })
      .sort((a, b) => b.matchScore - a.matchScore || a.student.seatNumber - b.student.seatNumber);
  }, [students, currentStudent, myCategories, selectedCategory, matchMode, searchQuery]);

  const sharedCount = currentStudent
    ? students.filter(
        (s) => s.id !== currentStudent.id && s.hobbies.some((h) => myCategories.has(h.category))
      ).length
    : 0;

  const filteredGroups = useMemo(() => {
    return hobbyGroups.filter((g) => {
      if (selectedCategory !== "すべて" && g.category !== selectedCategory) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          g.title.toLowerCase().includes(q) ||
          g.description.toLowerCase().includes(q) ||
          g.category.toLowerCase().includes(q) ||
          g.creatorName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [hobbyGroups, selectedCategory, searchQuery]);

  const handleGroupCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupTitle.trim()) {
      setGroupError("趣味マッチングのタイトルを入力してください。");
      return;
    }
    setGroupError(null);
    setGroupSubmitting(true);
    try {
      await onCreateHobbyGroup({
        title: groupTitle.trim(),
        category: groupCategory,
        description: groupDesc.trim() || "共通の趣味で気軽に話しましょう！",
        talkPrompt: groupPrompt.trim() || "好きな作品やハマっていること",
      });
      setGroupTitle("");
      setGroupDesc("");
      setGroupPrompt("");
      setShowGroupCreator(false);
    } catch (err) {
      setGroupError(err instanceof Error ? err.message : "作成に失敗しました。");
    } finally {
      setGroupSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Current User / Class Context Strip */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          {currentStudent ? (
            <div className="flex items-start gap-4">
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-sm font-semibold ${currentStudent.avatarTone}`}
              >
                {currentStudent.initials}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <h2 className="text-base font-semibold text-slate-900">
                    {currentStudent.name} さんのプロフィール（ログイン中）
                  </h2>
                  <span className="text-xs text-slate-500">
                    {schoolClass.name} · 出席番号 {currentStudent.seatNumber} · 登録済み{" "}
                    <span className="tabular-nums font-medium text-slate-700">{students.length}</span>/{schoolClass.totalStudents}名
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-600">{currentStudent.intro}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                  <span className="font-medium text-slate-700">自分の趣味:</span>
                  {currentStudent.hobbies.map((h, idx) => (
                    <span key={`${h.label}-${idx}`} className="inline-flex items-center gap-1">
                      {idx > 0 && <span aria-hidden="true">·</span>}
                      <span className={CATEGORY_COLORS[h.category].textClass}>{h.category}</span>
                      <span>/ {h.label}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {schoolClass.name} 生徒プロフィール一覧（担任: {loggedInAccount.name}）
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                登録済み生徒 <span className="font-mono-num font-semibold">{students.length}</span>/{schoolClass.totalStudents}名 · カードをクリックすると各生徒の趣味詳細を確認できます
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {currentStudent && (
              <div className="hidden border-r border-slate-200 pr-4 text-right sm:block">
                <div className="text-xs text-slate-500">共通ジャンルがあるクラスメイト</div>
                <div className="font-mono-num text-lg font-semibold text-blue-600">{sharedCount} 名</div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGroupCreator((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>趣味マッチングを作成</span>
            </button>

            <button
              type="button"
              onClick={onOpenAddClassmate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <UserPlus className="h-3.5 w-3.5 text-blue-600" />
              <span>クラスメイトを追加</span>
            </button>

            {currentStudent && (
              <button
                type="button"
                onClick={onEditProfile}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>自分の趣味を編集</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Random Icebreaker Topic Card */}
      <section className="rounded-xl border border-blue-200 bg-blue-50/40 p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-800">
              <span>ランダム アイスブレイクお題</span>
              <span className="text-slate-400">·</span>
              <span>{randomTopic.category}</span>
            </div>
            <p className="mt-1.5 text-base font-semibold text-slate-900">
              「{randomTopic.prompt}」
            </p>
            <p className="mt-1 text-xs text-slate-600">{randomTopic.followUp}</p>
          </div>
          <button
            type="button"
            onClick={() =>
              setRandomTopic((prev) =>
                pickRandomIcebreakerTopic({
                  excludeId: prev.id,
                  preferredCategories:
                    selectedCategory !== "すべて"
                      ? [selectedCategory]
                      : currentStudent?.hobbies.map((h) => h.category),
                })
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-blue-200 px-3.5 py-2 text-xs font-medium text-blue-700 shadow-xs transition-colors hover:bg-blue-50 whitespace-nowrap shrink-0"
          >
            <Shuffle className="h-3.5 w-3.5" />
            <span>別のお題をランダム表示</span>
          </button>
        </div>
      </section>

      {/* Filter & Search Toolbar */}
      <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCategory("すべて")}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === "すべて"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
              }`}
            >
              すべて
            </button>
            {HOBBY_CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  selectedCategory === category
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                }`}
              >
                {category}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {!isTeacher && (
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setMatchMode("all")}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    matchMode === "all" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  全員
                </button>
                <button
                  type="button"
                  onClick={() => setMatchMode("shared")}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    matchMode === "shared" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  共通の趣味
                </button>
                <button
                  type="button"
                  onClick={() => setMatchMode("cross")}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    matchMode === "cross" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  新しい発見
                </button>
              </div>
            )}

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="趣味・キーワードで探す"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none sm:w-52"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Hobby Matching Group Creation & Listing (Students & Teachers can both create) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              趣味マッチング募集・グループ（生徒も自由に作成可能）
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              クラス作成は先生専用ですが、趣味マッチングの募集は生徒アカウントからでも作成して仲間を集められます。
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowGroupCreator((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 whitespace-nowrap shrink-0"
          >
            {showGroupCreator ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            <span>{showGroupCreator ? "作成フォームを閉じる" : "新しく趣味マッチングを作る"}</span>
          </button>
        </div>

        {showGroupCreator && (
          <form
            onSubmit={handleGroupCreateSubmit}
            className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
          >
            {groupError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {groupError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="hg-title" className="block text-xs font-medium text-slate-700">
                  マッチングタイトル
                </label>
                <input
                  id="hg-title"
                  type="text"
                  value={groupTitle}
                  onChange={(e) => setGroupTitle(e.target.value)}
                  placeholder="例: 放課後スプラトゥーン仲間募集 / ボカロ・ライブ語り場"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="hg-cat" className="block text-xs font-medium text-slate-700">
                  趣味カテゴリ
                </label>
                <select
                  id="hg-cat"
                  value={groupCategory}
                  onChange={(e) => setGroupCategory(e.target.value as HobbyCategory)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {HOBBY_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="hg-desc" className="block text-xs font-medium text-slate-700">
                  募集内容・ひとこと
                </label>
                <input
                  id="hg-desc"
                  type="text"
                  value={groupDesc}
                  onChange={(e) => setGroupDesc(e.target.value)}
                  placeholder="例: 初心者でも大歓迎！休み時間に雑談しましょう"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="hg-prompt" className="block text-xs font-medium text-slate-700">
                  話したいトピック（任意）
                </label>
                <input
                  id="hg-prompt"
                  type="text"
                  value={groupPrompt}
                  onChange={(e) => setGroupPrompt(e.target.value)}
                  placeholder="例: 一番好きな曲やおすすめの武器"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowGroupCreator(false)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                キャンセル
              </button>
              <button
                type="submit"
                disabled={groupSubmitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{groupSubmitting ? "作成中..." : "趣味マッチングを公開する"}</span>
              </button>
            </div>
          </form>
        )}

        {filteredGroups.length === 0 ? (
          <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50/50 p-5 text-center text-xs text-slate-500">
            まだ趣味マッチングの募集がありません。「新しく趣味マッチングを作る」から生徒・先生どちらでも最初の募集を作成できます。
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {filteredGroups.map((group) => {
              const joined = group.memberIds.includes(loggedInAccount.id);
              const catColor = CATEGORY_COLORS[group.category] ?? CATEGORY_COLORS["ゲーム"];
              return (
                <div
                  key={group.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-medium text-slate-500">
                          <span className={catColor.textClass}>{group.category}</span>
                          <span> · </span>
                          <span>
                            作成: {group.creatorName}（
                            {group.creatorRole === "teacher" ? "先生" : "生徒"}）
                          </span>
                          <span> · </span>
                          <span className="font-mono-num">{group.createdAt}</span>
                        </div>
                        <h4 className="mt-1 text-sm font-semibold text-slate-900">
                          {group.title}
                        </h4>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 whitespace-nowrap shrink-0">
                        <Users className="h-3.5 w-3.5 text-slate-400" />
                        <span className="font-mono-num">{group.memberIds.length}名</span>
                      </span>
                    </div>

                    <p className="mt-2 text-xs leading-relaxed text-slate-600">
                      {group.description}
                    </p>
                    <div className="mt-2 text-[11px] text-slate-500">
                      トピック: <span className="text-slate-700">「{group.talkPrompt}」</span>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="min-w-0 truncate text-[11px] text-slate-500">
                      参加: {group.memberNames.join("、")}
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleJoinHobbyGroup(group.id)}
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        joined
                          ? "border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
                          : "bg-slate-900 text-white hover:bg-slate-800"
                      }`}
                    >
                      {joined ? (
                        <>
                          <UserCheck className="h-3.5 w-3.5" />
                          <span>参加中</span>
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" />
                          <span>参加する</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Classmate Grid — Clicking any card opens that person's Hobby Profile */}
      {classmatesWithMatch.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-900">
            {students.length <= (currentStudent ? 1 : 0)
              ? "まだ他のクラスメイトが登録されていません"
              : "該当するクラスメイトが見つかりませんでした"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {students.length <= (currentStudent ? 1 : 0)
              ? "QR参加案内でクラスメイトに共有するか、「クラスメイトを追加」からメンバーを登録して趣味マッチングを試せます。"
              : "絞り込み条件や検索キーワードを変更してみてください。"}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            {students.length <= (currentStudent ? 1 : 0) ? (
              <button
                type="button"
                onClick={onOpenAddClassmate}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>クラスメイトを追加する</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory("すべて");
                  setMatchMode("all");
                  setSearchQuery("");
                }}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                条件をリセット
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {classmatesWithMatch.map(({ student, sharedCategories }) => (
            <button
              key={student.id}
              type="button"
              onClick={() => setInspectedStudent(student)}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-blue-400 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              <div className="w-full">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${student.avatarTone}`}
                    >
                      {student.initials}
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">{student.name}</h3>
                      <div className="text-xs text-slate-500">
                        出席番号 <span className="tabular-nums">{student.seatNumber}</span>
                        <span aria-hidden="true"> · </span>
                        {sharedCategories.length > 0 ? (
                          <span className="font-medium text-blue-700">
                            共通点 {sharedCategories.length}件（{sharedCategories.join("・")}）
                          </span>
                        ) : (
                          <span className="text-slate-500">タップして趣味を見る</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-slate-700">
                  {student.intro}
                </p>

                <div className="mt-3 border-t border-slate-100 pt-3">
                  <div className="text-xs font-medium text-slate-500">好きなこと</div>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-700">
                    {student.hobbies.slice(0, 3).map((hobby, i) => {
                      const isShared = myCategories.has(hobby.category);
                      return (
                        <li key={`${hobby.label}-${i}`} className="flex items-center justify-between gap-2">
                          <span className="truncate">
                            <span className={`font-medium ${CATEGORY_COLORS[hobby.category].textClass}`}>
                              {hobby.category}
                            </span>
                            <span className="mx-1.5 text-slate-300">/</span>
                            <span>{hobby.label}</span>
                          </span>
                          {isShared && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 shrink-0">
                              <UserCheck className="h-3 w-3" />
                              <span>共通</span>
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>

              <div className="mt-4 w-full border-t border-slate-100 pt-2.5 text-xs font-medium text-blue-600">
                クリックして詳細プロフィール・AI会話ガイドを見る →
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Embedded Real-Time Group Chat inside Hobby Matching */}
      <GroupChatView
        schoolClass={schoolClass}
        loggedInAccount={loggedInAccount}
        students={students}
        currentStudent={currentStudent}
        messages={chatMessages}
        activeUsers={activeChatUsers}
        wsStatus={wsStatus}
        onSendMessage={onSendChatMessage}
      />

      {/* Profile Modal when tapping any classmate */}
      <StudentProfileModal
        key={inspectedStudent?.id || "none"}
        student={inspectedStudent}
        viewerName={loggedInAccount.name}
        viewerHobbies={currentStudent?.hobbies}
        onClose={() => setInspectedStudent(null)}
      />
    </div>
  );
}
