import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Compass,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
} from "lucide-react";
import { HOBBY_CATEGORIES } from "../data/mockSchoolData";
import type {
  HobbyCategory,
  HobbyTag,
  LockedAccount,
  SchoolClass,
  StudentProfile,
  UserRole,
} from "../types";
import { apiFetch } from "../utils/apiFetch";
import { safeReadJson } from "../utils/safeFetchJson";

export interface AuthSessionResult {
  token: string;
  account: LockedAccount;
  schoolClass: SchoolClass;
  allClasses: SchoolClass[];
  studentProfile?: StudentProfile;
}

interface OnboardingAuthScreenProps {
  onAuthenticated: (session: AuthSessionResult) => void;
}

type FieldKey =
  | "schoolName"
  | "className"
  | "classSelect"
  | "inviteCode"
  | "accountName"
  | "password"
  | "passwordConfirm"
  | "hobbies";

export function OnboardingAuthScreen({ onAuthenticated }: OnboardingAuthScreenProps) {
  // First-time startup defaults to Account Creation ("register")
  const [authMode, setAuthMode] = useState<"register" | "login">("register");
  const [role, setRole] = useState<UserRole>("student");

  // Teacher-only class creation fields
  const [schoolName, setSchoolName] = useState("");
  const [className, setClassName] = useState("");
  const [totalStudents, setTotalStudents] = useState(32);

  // Student class-joining state (fetched from server)
  const [availableClasses, setAvailableClasses] = useState<SchoolClass[]>([]);
  const [loadingClasses, setLoadingClasses] = useState(true);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [inviteCodeInput, setInviteCodeInput] = useState("");

  // Account & password fields
  const [accountName, setAccountName] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Student profile fields
  const [seatNumber, setSeatNumber] = useState(1);
  const [hobbies, setHobbies] = useState<HobbyTag[]>([]);
  const [newCategory, setNewCategory] = useState<HobbyCategory>("ゲーム");
  const [newHobbyLabel, setNewHobbyLabel] = useState("");
  const [intro, setIntro] = useState("");
  const [talkPrompt, setTalkPrompt] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorSummary, setErrorSummary] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Set<FieldKey>>(() => new Set());
  const topErrorRef = useRef<HTMLDivElement | null>(null);

  const reportErrorsAndScrollTop = useCallback(
    (messages: string[], invalidFields: FieldKey[] = []) => {
      setErrorSummary(messages);
      setFieldErrors(new Set(invalidFields));
      requestAnimationFrame(() => {
        window.scrollTo({ top: 0, behavior: "smooth" });
        topErrorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        topErrorRef.current?.focus({ preventScroll: true });
      });
    },
    []
  );

  const clearFieldError = (key: FieldKey) => {
    setFieldErrors((prev) => {
      if (!prev.has(key)) return prev;
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
  };

  const clearAllErrors = () => {
    setErrorSummary([]);
    setFieldErrors(new Set());
  };

  const fetchClasses = useCallback(async () => {
    setLoadingClasses(true);
    try {
      const res = await apiFetch("/api/classes");
      if (!res.ok) throw new Error("クラス一覧の取得に失敗しました。");
      const data = await safeReadJson<{ classes?: SchoolClass[] }>(res);
      const list = Array.isArray(data.classes) ? data.classes : [];
      setAvailableClasses(list);
      setSelectedClassId((prev) =>
        list.some((c) => c.id === prev) ? prev : list[0]?.id ?? ""
      );
    } catch {
      // Keep current list on transient failure
    } finally {
      setLoadingClasses(false);
    }
  }, []);

  useEffect(() => {
    fetchClasses();
  }, [fetchClasses]);

  const handleInviteCodeChange = (val: string) => {
    setInviteCodeInput(val);
    clearFieldError("inviteCode");
    const normalized = val.trim().toUpperCase();
    if (!normalized) return;
    const matched = availableClasses.find(
      (c) => c.inviteCode.toUpperCase() === normalized
    );
    if (matched) {
      setSelectedClassId(matched.id);
      clearFieldError("classSelect");
    }
  };

  const handleAddHobby = () => {
    const trimmed = newHobbyLabel.trim();
    if (!trimmed) {
      reportErrorsAndScrollTop(["追加する趣味の名前を入力してから「趣味を追加」を押してください。"], ["hobbies"]);
      return;
    }
    if (hobbies.length >= 6) {
      reportErrorsAndScrollTop(["趣味は最大6件まで登録できます。"], ["hobbies"]);
      return;
    }
    clearFieldError("hobbies");
    setErrorSummary([]);
    setHobbies((prev) => [...prev, { category: newCategory, label: trimmed }]);
    setNewHobbyLabel("");
  };

  const handleRemoveHobby = (idx: number) => {
    setHobbies((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAllErrors();

    const issues: string[] = [];
    const invalid: FieldKey[] = [];

    if (authMode === "login") {
      if (!accountName.trim()) {
        issues.push("「登録済みの名前」が入力されていません。");
        invalid.push("accountName");
      }
      if (!password) {
        issues.push("「パスワード」が入力されていません。");
        invalid.push("password");
      }

      if (issues.length > 0) {
        reportErrorsAndScrollTop(issues, invalid);
        return;
      }

      setSubmitting(true);
      try {
        const res = await apiFetch("/api/auth/login", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            role,
            name: accountName.trim(),
            password,
          }),
        });
        const data = await safeReadJson<Partial<AuthSessionResult> & { error?: string }>(res);
        if (!res.ok || !data.account || !data.schoolClass || !data.token) {
          throw new Error(data.error || "ログインに失敗しました。");
        }
        onAuthenticated({
          token: data.token,
          account: data.account,
          schoolClass: data.schoolClass,
          allClasses: Array.isArray(data.allClasses) ? data.allClasses : [data.schoolClass],
          studentProfile: data.studentProfile,
        });
      } catch (err) {
        reportErrorsAndScrollTop(
          [err instanceof Error ? err.message : "ログイン処理に失敗しました。"],
          ["accountName", "password"]
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Account Creation ("register") - collect ALL missing/invalid fields so user sees every reason at the top
    if (role === "teacher") {
      if (!schoolName.trim()) {
        issues.push("「学校名」が入力されていません。");
        invalid.push("schoolName");
      }
      if (!className.trim()) {
        issues.push("「クラス名」が入力されていません（例: 1年A組）。");
        invalid.push("className");
      }
    } else {
      const targetClass = availableClasses.find((c) => c.id === selectedClassId);
      if (!targetClass) {
        issues.push(
          "「参加するクラス」が選択されていません。クラスは先生のみ作成できるため、先生が作成したクラスを選択してください。"
        );
        invalid.push("classSelect");
      } else if (
        inviteCodeInput.trim() &&
        inviteCodeInput.trim().toUpperCase() !== targetClass.inviteCode.toUpperCase()
      ) {
        issues.push("入力された「クラス招待コード」が選択中のクラスと一致しません。");
        invalid.push("inviteCode");
      }
    }

    if (!accountName.trim()) {
      issues.push(
        role === "teacher"
          ? "「先生のお名前」が入力されていません。"
          : "「あなたの名前」が入力されていません。"
      );
      invalid.push("accountName");
    } else if (accountName.trim().length > 40) {
      issues.push("「名前」は40文字以内で入力してください。");
      invalid.push("accountName");
    }

    if (!password) {
      issues.push("「パスワード」が入力されていません（4文字以上で設定してください）。");
      invalid.push("password");
    } else if (password.length < 4) {
      issues.push(`「パスワード」が短すぎます（現在${password.length}文字・4文字以上必要です）。`);
      invalid.push("password");
    }

    if (!passwordConfirm) {
      issues.push("「パスワード（確認用）」が入力されていません。");
      invalid.push("passwordConfirm");
    } else if (password && password !== passwordConfirm) {
      issues.push("「パスワード」と「パスワード（確認用）」の内容が一致していません。");
      invalid.push("passwordConfirm");
    }

    if (issues.length > 0) {
      reportErrorsAndScrollTop(issues, invalid);
      return;
    }

    if (role === "teacher") {
      setSubmitting(true);
      try {
        const res = await apiFetch("/api/auth/register", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            role: "teacher",
            name: accountName.trim(),
            password,
            schoolName: schoolName.trim(),
            className: className.trim(),
            totalStudents: Math.max(5, Math.min(60, Number(totalStudents) || 32)),
          }),
        });
        const data = await safeReadJson<Partial<AuthSessionResult> & { error?: string }>(res);
        if (!res.ok || !data.account || !data.schoolClass || !data.token) {
          throw new Error(data.error || "先生アカウントの作成に失敗しました。");
        }
        onAuthenticated({
          token: data.token,
          account: data.account,
          schoolClass: data.schoolClass,
          allClasses: Array.isArray(data.allClasses) ? data.allClasses : [data.schoolClass],
        });
      } catch (err) {
        reportErrorsAndScrollTop([
          err instanceof Error ? err.message : "アカウント作成に失敗しました。",
        ]);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Student account creation -> join existing teacher-created class
    const targetClass = availableClasses.find((c) => c.id === selectedClassId)!;
    const pendingHobby = newHobbyLabel.trim();
    const submittedHobbies =
      pendingHobby && hobbies.length < 6
        ? [...hobbies, { category: newCategory, label: pendingHobby }]
        : hobbies;

    setSubmitting(true);
    try {
      const res = await apiFetch("/api/auth/register", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: "student",
          name: accountName.trim(),
          password,
          classId: targetClass.id,
          inviteCode: inviteCodeInput.trim(),
          seatNumber: Math.max(1, Number(seatNumber) || 1),
          hobbies: submittedHobbies,
          intro: intro.trim() || "よろしくお願いします！",
          talkPrompt: talkPrompt.trim() || "共通の趣味について",
        }),
      });
      const data = await safeReadJson<Partial<AuthSessionResult> & { error?: string }>(res);
      if (!res.ok || !data.account || !data.schoolClass || !data.token) {
        throw new Error(data.error || "生徒アカウントの作成に失敗しました。");
      }
      onAuthenticated({
        token: data.token,
        account: data.account,
        schoolClass: data.schoolClass,
        allClasses: [data.schoolClass],
        studentProfile: data.studentProfile,
      });
    } catch (err) {
      reportErrorsAndScrollTop([
        err instanceof Error ? err.message : "アカウント作成に失敗しました。",
      ]);
    } finally {
      setSubmitting(false);
    }
  };

  const canStudentCreate =
    authMode === "login" || (role === "student" && availableClasses.length > 0);

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 lg:py-12">
      <div className="mx-auto max-w-2xl">
        {/* Top Error Summary Banner (Auto-scrolled and focused when validation/auth fails) */}
        <div ref={topErrorRef} tabIndex={-1} className="outline-none">
          {errorSummary.length > 0 && (
            <div
              role="alert"
              className="mb-5 rounded-xl border-2 border-rose-400 bg-rose-50 p-4 text-rose-900 shadow-sm"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-rose-900">
                    入力内容に不足または誤りがあります（{errorSummary.length}件）
                  </div>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-rose-800">
                    {errorSummary.map((msg, i) => (
                      <li key={i}>{msg}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Brand Header with Dedicated Page Switch Button */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-5">
          <div className="flex items-center gap-2.5">
            <Compass className="h-6 w-6 text-blue-600" />
            <span className="text-xl font-bold tracking-tight text-slate-900">HOBBY LINK</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setAuthMode((prev) => (prev === "register" ? "login" : "register"));
              clearAllErrors();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-xs transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            {authMode === "register" ? (
              <>
                <LogIn className="h-3.5 w-3.5 text-blue-600" />
                <span>ログインページへ切替</span>
              </>
            ) : (
              <>
                <UserPlus className="h-3.5 w-3.5 text-blue-600" />
                <span>アカウント作成ページへ切替</span>
              </>
            )}
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="mt-6 space-y-6 rounded-xl border border-slate-200 bg-white p-6 sm:p-8"
        >
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">
                {authMode === "register" ? "アカウント作成ページ" : "ログインページ"}
              </span>
              <h1 className="mt-0.5 text-lg font-semibold text-slate-900">
                {authMode === "register"
                  ? "HOBBY LINK 新規アカウント作成"
                  : "HOBBY LINK アカウントログイン"}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {authMode === "register"
                  ? "初めて利用する場合はパスワードを設定してアカウントを作成してください。一度作成すると、次回からはログイン不要でそのまま「出席確認（座席表）」画面が開きます。"
                  : "作成済みのアカウントで名前とパスワードを入力してログインします。ログイン後は「出席確認（座席表）」画面が開きます。"}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
            <span>
              不正な代理出席を防ぐため、アカウント作成・ログイン後はセッション中に別アカウントへ切り替えることはできません。
            </span>
          </div>

          {/* 1. Role Selection */}
          <div>
            <div className="text-xs font-semibold text-slate-800">1. 利用区分</div>
            <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {[
                {
                  id: "student" as const,
                  title: authMode === "register" ? "生徒アカウントを作成" : "生徒としてログイン",
                  desc: "先生のクラスに参加・出席確認・趣味マッチング作成（クラス作成不可）",
                },
                {
                  id: "teacher" as const,
                  title: authMode === "register" ? "先生アカウントを作成" : "先生としてログイン",
                  desc: "クラス作成・座席表作成・出席コード掲示",
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setRole(opt.id);
                    clearAllErrors();
                    if (opt.id === "student" && authMode === "register") {
                      fetchClasses();
                    }
                  }}
                  className={`rounded-lg border p-3.5 text-left transition-colors ${
                    role === opt.id
                      ? "border-blue-600 bg-blue-50/50"
                      : "border-slate-200 bg-white hover:bg-slate-50"
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-900">{opt.title}</div>
                  <div className="mt-0.5 text-[11px] text-slate-500">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* 2. Class step (Only on Account Creation) */}
          {authMode === "register" &&
            (role === "teacher" ? (
              <div className="space-y-3 border-t border-slate-100 pt-5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-slate-800">
                    2. 新しいクラスを作成する（先生専用）
                  </div>
                  <span className="text-[11px] text-blue-700">作成後に招待コードが発行されます</span>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="onb-school" className="block text-xs font-medium text-slate-700">
                      学校名 <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="onb-school"
                      type="text"
                      value={schoolName}
                      onChange={(e) => {
                        setSchoolName(e.target.value);
                        clearFieldError("schoolName");
                      }}
                      placeholder="例: 桜ヶ丘高等学校"
                      className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:outline-none ${
                        fieldErrors.has("schoolName")
                          ? "border-rose-500 bg-rose-50/40 focus:border-rose-600"
                          : "border-slate-300 focus:border-blue-600"
                      }`}
                    />
                  </div>

                  <div>
                    <label htmlFor="onb-class" className="block text-xs font-medium text-slate-700">
                      クラス名 <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="onb-class"
                      type="text"
                      value={className}
                      onChange={(e) => {
                        setClassName(e.target.value);
                        clearFieldError("className");
                      }}
                      placeholder="例: 1年A組"
                      className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:outline-none ${
                        fieldErrors.has("className")
                          ? "border-rose-500 bg-rose-50/40 focus:border-rose-600"
                          : "border-slate-300 focus:border-blue-600"
                      }`}
                    />
                  </div>

                  <div>
                    <label htmlFor="onb-capacity" className="block text-xs font-medium text-slate-700">
                      クラス予定人数
                    </label>
                    <input
                      id="onb-capacity"
                      type="number"
                      min={5}
                      max={60}
                      value={totalStudents}
                      onChange={(e) => setTotalStudents(Number(e.target.value))}
                      className="font-mono-num mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3 border-t border-slate-100 pt-5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-slate-800">
                    2. 参加するクラスを選ぶ（生徒はクラス作成不可）
                  </div>
                  <button
                    type="button"
                    onClick={fetchClasses}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline whitespace-nowrap"
                  >
                    <RefreshCw className={`h-3 w-3 ${loadingClasses ? "animate-spin" : ""}`} />
                    <span>一覧を更新</span>
                  </button>
                </div>

                {loadingClasses ? (
                  <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                    <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                    <span>先生が作成したクラスを確認しています...</span>
                  </div>
                ) : availableClasses.length === 0 ? (
                  <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                    <div className="flex items-start gap-2">
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                      <div>
                        <div className="font-semibold">
                          まだ先生が作成したクラスがありません
                        </div>
                        <p className="mt-1 leading-relaxed text-amber-800">
                          生徒アカウントから新しくクラスを作成することはできません。先生がクラスを作成したあと、「一覧を更新」を押してクラスを選択してください。
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={fetchClasses}
                        className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
                      >
                        クラス一覧を更新する
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div
                      className={`grid grid-cols-1 gap-2 rounded-lg sm:grid-cols-2 ${
                        fieldErrors.has("classSelect") ? "ring-2 ring-rose-400 p-1" : ""
                      }`}
                    >
                      {availableClasses.map((cls) => {
                        const active = cls.id === selectedClassId;
                        return (
                          <button
                            key={cls.id}
                            type="button"
                            onClick={() => {
                              setSelectedClassId(cls.id);
                              clearFieldError("classSelect");
                            }}
                            className={`rounded-lg border p-3 text-left transition-colors ${
                              active
                                ? "border-blue-600 bg-blue-50/50"
                                : "border-slate-200 bg-white hover:bg-slate-50"
                            }`}
                          >
                            <div className="text-xs font-semibold text-slate-900">
                              {cls.schoolName} · {cls.name}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              担任: {cls.teacherName} · コード:{" "}
                              <span className="font-mono-num">{cls.inviteCode}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div>
                      <label
                        htmlFor="onb-invite-code"
                        className="block text-xs font-medium text-slate-700"
                      >
                        クラス招待コードで指定（任意）
                      </label>
                      <input
                        id="onb-invite-code"
                        type="text"
                        value={inviteCodeInput}
                        onChange={(e) => handleInviteCodeChange(e.target.value)}
                        placeholder="例: HL-1234（空欄のまま上のクラス選択でも参加できます）"
                        className={`font-mono-num mt-1 w-full rounded-lg border px-3 py-2 text-xs text-slate-900 focus:outline-none ${
                          fieldErrors.has("inviteCode")
                            ? "border-rose-500 bg-rose-50/40 focus:border-rose-600"
                            : "border-slate-300 focus:border-blue-600"
                        }`}
                      />
                    </div>
                  </div>
                )}
              </div>
            ))}

          {/* 3. Account & Password Setup / Login Credentials */}
          {(authMode === "login" || role === "teacher" || canStudentCreate) && (
            <div className="space-y-4 border-t border-slate-100 pt-5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <KeyRound className="h-3.5 w-3.5 text-blue-600" />
                <span>
                  {authMode === "register"
                    ? "3. アカウント情報・パスワード設定"
                    : "2. 登録済みの名前とパスワード"}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div
                  className={
                    authMode === "register" && role === "student" ? "sm:col-span-2" : "sm:col-span-3"
                  }
                >
                  <label htmlFor="onb-name" className="block text-xs font-medium text-slate-700">
                    {role === "student" ? "あなたの名前（ニックネーム可）" : "先生のお名前"}{" "}
                    <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="onb-name"
                    type="text"
                    autoComplete="username"
                    value={accountName}
                    onChange={(e) => {
                      setAccountName(e.target.value);
                      clearFieldError("accountName");
                    }}
                    placeholder={role === "student" ? "例: 田中 あおい" : "例: 佐藤 健太"}
                    className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:outline-none ${
                      fieldErrors.has("accountName")
                        ? "border-rose-500 bg-rose-50/40 focus:border-rose-600"
                        : "border-slate-300 focus:border-blue-600"
                    }`}
                  />
                </div>

                {authMode === "register" && role === "student" && (
                  <div>
                    <label htmlFor="onb-seat" className="block text-xs font-medium text-slate-700">
                      出席番号
                    </label>
                    <input
                      id="onb-seat"
                      type="number"
                      min={1}
                      max={60}
                      value={seatNumber}
                      onChange={(e) => setSeatNumber(Number(e.target.value))}
                      className="font-mono-num mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Password Fields */}
              <div
                className={`grid grid-cols-1 gap-3 ${
                  authMode === "register" ? "sm:grid-cols-2" : ""
                }`}
              >
                <div>
                  <label htmlFor="onb-password" className="block text-xs font-medium text-slate-700">
                    {authMode === "register" ? "パスワードを設定（4文字以上）" : "パスワード"}{" "}
                    <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative mt-1">
                    <input
                      id="onb-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={authMode === "register" ? "new-password" : "current-password"}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        clearFieldError("password");
                      }}
                      placeholder="4文字以上のパスワード"
                      className={`w-full rounded-lg border py-2 pl-3 pr-10 text-sm text-slate-900 focus:outline-none ${
                        fieldErrors.has("password")
                          ? "border-rose-500 bg-rose-50/40 focus:border-rose-600"
                          : "border-slate-300 focus:border-blue-600"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-700"
                      aria-label={showPassword ? "パスワードを隠す" : "パスワードを表示"}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {authMode === "register" && (
                  <div>
                    <label
                      htmlFor="onb-password-confirm"
                      className="block text-xs font-medium text-slate-700"
                    >
                      パスワード（確認用） <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="onb-password-confirm"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      value={passwordConfirm}
                      onChange={(e) => {
                        setPasswordConfirm(e.target.value);
                        clearFieldError("passwordConfirm");
                      }}
                      placeholder="もう一度入力してください"
                      className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:outline-none ${
                        fieldErrors.has("passwordConfirm")
                          ? "border-rose-500 bg-rose-50/40 focus:border-rose-600"
                          : "border-slate-300 focus:border-blue-600"
                      }`}
                    />
                  </div>
                )}
              </div>

              {authMode === "register" && role === "student" && (
                <>
                  <div>
                    <div className="text-xs font-medium text-slate-700">
                      自分の好きなこと・趣味（任意・あとから追加できます）
                    </div>
                    {hobbies.length > 0 && (
                      <div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                        {hobbies.map((h, idx) => (
                          <div
                            key={`${h.label}-${idx}`}
                            className="flex items-center justify-between px-3 py-2 text-xs"
                          >
                            <span>
                              <span className="font-medium text-blue-700">{h.category}</span>
                              <span className="mx-1.5 text-slate-300">/</span>
                              <span className="text-slate-900">{h.label}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveHobby(idx)}
                              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                              aria-label="趣味を削除"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div
                      className={`mt-2 flex flex-col gap-2 rounded-lg sm:flex-row ${
                        fieldErrors.has("hobbies") ? "ring-2 ring-rose-400 p-1.5 bg-rose-50/40" : ""
                      }`}
                    >
                      <select
                        value={newCategory}
                        onChange={(e) => setNewCategory(e.target.value as HobbyCategory)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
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
                        value={newHobbyLabel}
                        onChange={(e) => {
                          setNewHobbyLabel(e.target.value);
                          clearFieldError("hobbies");
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddHobby();
                          }
                        }}
                        placeholder="例: スプラトゥーン、ボカロ、バスケ"
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAddHobby}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>趣味を追加</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="onb-intro" className="block text-xs font-medium text-slate-700">
                        自己紹介（任意）
                      </label>
                      <input
                        id="onb-intro"
                        type="text"
                        value={intro}
                        onChange={(e) => setIntro(e.target.value)}
                        placeholder="例: 放課後よくゲームや音楽を聴いています！"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="onb-talk" className="block text-xs font-medium text-slate-700">
                        話しかけてほしいトピック（任意）
                      </label>
                      <input
                        id="onb-talk"
                        type="text"
                        value={talkPrompt}
                        onChange={(e) => setTalkPrompt(e.target.value)}
                        placeholder="例: おすすめの曲や最近観た動画"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          <div className="flex flex-col gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>完了後は「出席確認」画面へ移動します</span>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>処理中...</span>
                </>
              ) : authMode === "login" ? (
                <>
                  <LogIn className="h-4 w-4" />
                  <span>パスワードでログイン</span>
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" />
                  <span>
                    {role === "teacher"
                      ? "アカウントとクラスを作成"
                      : "アカウントを作成して参加"}
                  </span>
                </>
              )}
            </button>
          </div>

          {/* Bottom Page Switch Button */}
          <div className="flex flex-col items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs sm:flex-row">
            <span className="text-slate-600">
              {authMode === "register"
                ? "すでにアカウントを作成済みの方はこちら"
                : "まだアカウントをお持ちでない方はこちら"}
            </span>
            <button
              type="button"
              onClick={() => {
                setAuthMode((prev) => (prev === "register" ? "login" : "register"));
                clearAllErrors();
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
            >
              {authMode === "register" ? (
                <>
                  <LogIn className="h-3.5 w-3.5 text-blue-600" />
                  <span>ログインページへ進む</span>
                </>
              ) : (
                <>
                  <UserPlus className="h-3.5 w-3.5 text-blue-600" />
                  <span>アカウント作成ページへ戻る</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
