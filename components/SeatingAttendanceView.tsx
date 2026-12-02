import { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Lock,
  MessageSquare,
  Monitor,
  PenLine,
  QrCode,
  RefreshCw,
  Send,
  Shuffle,
  Sparkles,
  Trash2,
  UserCheck,
  UserX,
} from "lucide-react";
import { pickRandomIcebreakerTopic, type IcebreakerTopic } from "../data/icebreakerTopics";
import { CATEGORY_COLORS } from "../data/mockSchoolData";
import { apiFetch } from "../utils/apiFetch";
import { safeReadJson } from "../utils/safeFetchJson";
import type {
  AttendanceRecord,
  AttendanceStatus,
  ClassSeatingChart,
  LockedAccount,
  SchoolClass,
  SeatSlot,
  StudentProfile,
} from "../types";
import { SeatingBuilderPanel } from "./SeatingBuilderPanel";

interface SeatingAttendanceViewProps {
  schoolClass: SchoolClass;
  rosterStudents: StudentProfile[];
  currentStudent?: StudentProfile;
  loggedInAccount: LockedAccount;
  seatingChart: ClassSeatingChart | null;
  attendanceMap: Record<string, AttendanceRecord>;
  classroomCode: string;
  onSaveSeatingChart: (chart: ClassSeatingChart) => void;
  onResetSeatingChart: () => void;
  onUpdateSlot: (slotId: string, patch: Partial<SeatSlot>) => void;
  onClaimMySeat: (slotId: string) => void;
  onSwapSeatSlots: (slotIdA: string, slotIdB: string) => void;
  onRefreshClassroomCode: () => void;
  onSchoolCheckin: (seatKey: string, inputCode: string, viaQr?: boolean) => { ok: boolean; error?: string };
  onOnlineAbsence: (
    seatKey: string,
    status: "欠席" | "遅刻",
    reason: string,
    note: string
  ) => void;
}

interface IcebreakerResult {
  bridgePoint: string;
  starters: Array<{ situation: string; line: string }>;
}

const STATUS_STYLE: Record<
  AttendanceStatus,
  {
    cardClass: string;
    labelClass: string;
    labelText: string;
    icon: typeof CheckCircle2;
  }
> = {
  出席: {
    cardClass: "border-emerald-300 bg-emerald-50/45",
    labelClass: "text-emerald-700",
    labelText: "出席",
    icon: CheckCircle2,
  },
  欠席: {
    cardClass: "border-rose-300 bg-rose-50/50",
    labelClass: "text-rose-700",
    labelText: "欠席",
    icon: UserX,
  },
  遅刻: {
    cardClass: "border-amber-300 bg-amber-50/50",
    labelClass: "text-amber-800",
    labelText: "遅刻",
    icon: Clock,
  },
  未確認: {
    cardClass: "border-slate-200 bg-white",
    labelClass: "text-slate-500",
    labelText: "未確認",
    icon: AlertCircle,
  },
};

const ABSENCE_REASONS = [
  "体調不良・発熱",
  "通院・家庭の都合",
  "交通機関の遅延（遅刻予定）",
  "その他",
];

function getSeatKey(slot: SeatSlot): string {
  return slot.linkedStudentId || slot.id;
}

export function SeatingAttendanceView({
  schoolClass,
  rosterStudents,
  currentStudent,
  loggedInAccount,
  seatingChart,
  attendanceMap,
  classroomCode,
  onSaveSeatingChart,
  onResetSeatingChart,
  onUpdateSlot,
  onClaimMySeat,
  onSwapSeatSlots,
  onRefreshClassroomCode,
  onSchoolCheckin,
  onOnlineAbsence,
}: SeatingAttendanceViewProps) {
  const isTeacher = loggedInAccount.role === "teacher";

  const [builderMode, setBuilderMode] = useState<"closed" | "manual" | "excel">("closed");
  const [confirmReset, setConfirmReset] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [showHobbiesOnSeats, setShowHobbiesOnSeats] = useState(true);
  const [statusFilter, setStatusFilter] = useState<AttendanceStatus | "すべて">("すべて");

  // Teacher modes
  const [boardDisplayMode, setBoardDisplayMode] = useState(false);
  const [seatSwapMode, setSeatSwapMode] = useState(false);
  const [inlineEditMode, setInlineEditMode] = useState(false);
  const [swapSourceId, setSwapSourceId] = useState<string | null>(null);

  // Inline desk editor fields
  const [editName, setEditName] = useState("");
  const [editIsEmpty, setEditIsEmpty] = useState(false);

  // Logged-in student's own check-in / absence state
  const [studentActionTab, setStudentActionTab] = useState<"checkin" | "absence">("checkin");
  const [codeInput, setCodeInput] = useState("");
  const [checkinFeedback, setCheckinFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [absenceType, setAbsenceType] = useState<"欠席" | "遅刻">("欠席");
  const [absenceReason, setAbsenceReason] = useState(ABSENCE_REASONS[0]);
  const [absenceNote, setAbsenceNote] = useState("");
  const [absenceFeedback, setAbsenceFeedback] = useState<string | null>(null);

  // AI & random icebreaker for clicked classmate seat
  const [bridgeLoading, setBridgeLoading] = useState(false);
  const [bridgeCache, setBridgeCache] = useState<Record<string, IcebreakerResult>>({});
  const [bridgeError, setBridgeError] = useState<string | null>(null);
  const [randomSeatTopic, setRandomSeatTopic] = useState<IcebreakerTopic>(() =>
    pickRandomIcebreakerTopic()
  );

  const activeSlots = useMemo(
    () => (seatingChart ? seatingChart.slots.filter((s) => !s.isEmptyDesk) : []),
    [seatingChart]
  );

  const counts = useMemo(() => {
    const base = { 出席: 0, 欠席: 0, 遅刻: 0, 未確認: 0 };
    for (const slot of activeSlots) {
      const rec = attendanceMap[getSeatKey(slot)];
      const st: AttendanceStatus = rec?.status ?? "未確認";
      base[st] += 1;
    }
    return base;
  }, [activeSlots, attendanceMap]);

  // Identify strictly the logged-in student's own seat (never switchable to others!)
  const myOwnSlot = useMemo(() => {
    if (isTeacher || !seatingChart) return undefined;
    return activeSlots.find(
      (s) =>
        (loggedInAccount.studentProfileId &&
          s.linkedStudentId === loggedInAccount.studentProfileId) ||
        s.studentName === loggedInAccount.name
    );
  }, [isTeacher, seatingChart, activeSlots, loggedInAccount]);

  const myCategories = useMemo(
    () => new Set((currentStudent?.hobbies ?? []).map((h) => h.category)),
    [currentStudent]
  );

  // If no chart yet OR user opened builder panel, show builder directly
  if (!seatingChart || builderMode !== "closed") {
    return (
      <SeatingBuilderPanel
        classNameLabel={schoolClass.name}
        rosterStudents={rosterStudents}
        initialChart={builderMode === "closed" ? null : seatingChart}
        initialTab={builderMode === "excel" ? "excel" : "manual"}
        onSaveChart={(chart, notice) => {
          onSaveSeatingChart(chart);
          setBuilderMode("closed");
          setSelectedSlotId(null);
          setConfirmReset(false);
          setSaveNotice(
            notice ??
              `座席表を保存しました（${chart.rows}行 × ${chart.cols}列）。`
          );
        }}
        onCancel={seatingChart ? () => setBuilderMode("closed") : undefined}
      />
    );
  }

  const selectedSlot =
    seatingChart.slots.find((s) => s.id === selectedSlotId) ??
    myOwnSlot ??
    activeSlots[0] ??
    seatingChart.slots[0];

  const selectedKey = selectedSlot ? getSeatKey(selectedSlot) : "";
  const selectedRecord = attendanceMap[selectedKey] ?? {
    studentId: selectedKey,
    status: "未確認" as AttendanceStatus,
    updatedAt: "-",
    method: null,
  };

  const selectedLinkedStudent = selectedSlot?.linkedStudentId
    ? rosterStudents.find((s) => s.id === selectedSlot.linkedStudentId)
    : rosterStudents.find((s) => s.name === selectedSlot?.studentName);

  const isSelectedMyOwnSeat = Boolean(
    !isTeacher && selectedSlot && myOwnSlot && selectedSlot.id === myOwnSlot.id
  );

  const mySeatKey = myOwnSlot ? getSeatKey(myOwnSlot) : "";
  const myRecord = mySeatKey
    ? attendanceMap[mySeatKey] ?? {
        studentId: mySeatKey,
        status: "未確認" as AttendanceStatus,
        updatedAt: "-",
        method: null,
      }
    : null;

  const handleSlotClick = (slot: SeatSlot) => {
    if (seatSwapMode && isTeacher) {
      if (!swapSourceId) {
        setSwapSourceId(slot.id);
        return;
      }
      if (swapSourceId !== slot.id) {
        onSwapSeatSlots(swapSourceId, slot.id);
      }
      setSwapSourceId(null);
      return;
    }

    setSelectedSlotId(slot.id);
    setEditName(slot.studentName);
    setEditIsEmpty(slot.isEmptyDesk);
    setBridgeError(null);
    setRandomSeatTopic((prev) => pickRandomIcebreakerTopic({ excludeId: prev.id }));
  };

  const handleSaveInlineSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot) return;
    onUpdateSlot(selectedSlot.id, {
      isEmptyDesk: editIsEmpty || editName.trim().length === 0,
      studentName: editIsEmpty ? "" : editName.trim(),
    });
  };

  const handleCodeCheckinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mySeatKey) return;
    const res = onSchoolCheckin(mySeatKey, codeInput, false);
    if (res.ok) {
      setCheckinFeedback({
        type: "ok",
        text: "登校後の教室チェックインが完了し、あなたの座席が出席に更新されました。",
      });
      setCodeInput("");
    } else {
      setCheckinFeedback({
        type: "err",
        text: res.error || "教室コードが一致しません。",
      });
    }
  };

  const handleClassroomQrScan = () => {
    if (!mySeatKey) return;
    const res = onSchoolCheckin(mySeatKey, classroomCode, true);
    if (res.ok) {
      setCheckinFeedback({
        type: "ok",
        text: `教室掲示QR（コード ${classroomCode}）を読み取り、着席・出席を確定しました。`,
      });
    }
  };

  const handleOnlineAbsenceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mySeatKey) return;
    onOnlineAbsence(mySeatKey, absenceType, absenceReason, absenceNote.trim());
    setAbsenceNote("");
    setAbsenceFeedback(
      `オンラインで「${absenceType}」連絡を送信し、座席表に反映しました。`
    );
    setTimeout(() => setAbsenceFeedback(null), 5000);
  };

  const handleGenerateSeatBridge = async (target: StudentProfile) => {
    if (bridgeCache[target.id]) return;
    setBridgeLoading(true);
    setBridgeError(null);
    try {
      const res = await apiFetch("/api/ai/icebreaker-bridge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentAName: loggedInAccount.name,
          studentAHobbies:
            currentStudent && currentStudent.hobbies.length > 0
              ? currentStudent.hobbies.map((h) => `${h.category}: ${h.label}`)
              : ["学校生活・クラスの話題"],
          studentBName: target.name,
          studentBHobbies: target.hobbies.map((h) => `${h.category}: ${h.label}`),
        }),
      });
      const data = await safeReadJson<IcebreakerResult & { error?: string }>(res);
      if (!res.ok) throw new Error(data.error || "会話のきっかけ生成に失敗しました。");
      setBridgeCache((prev) => ({ ...prev, [target.id]: data as IcebreakerResult }));
    } catch (err) {
      setBridgeError(err instanceof Error ? err.message : "通信エラーが発生しました。");
    } finally {
      setBridgeLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {saveNotice && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          <span>{saveNotice}</span>
          <button
            type="button"
            onClick={() => setSaveNotice(null)}
            className="font-medium text-emerald-700 hover:underline whitespace-nowrap shrink-0"
          >
            閉じる
          </button>
        </div>
      )}

      {/* Top Summary & Classroom Code Strip */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h2 className="text-base font-semibold text-slate-900">
                {schoolClass.name} 座席表・出席確認
              </h2>
              <span className="text-xs text-slate-500">
                {seatingChart.rows}行 × {seatingChart.cols}列 ·{" "}
                {seatingChart.source === "manual"
                  ? "手打ちで作成"
                  : seatingChart.source === "excel"
                  ? "Excel読み込みから作成"
                  : "ファイル読み込みから作成"}{" "}
                ·{" "}
                {seatingChart.updatedAt}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              他のクラスメイトの座席をクリックすると趣味・プロフィールを確認できます。他人の出席操作はできず、本人のみ登録可能です。
            </p>
          </div>

          <div className="grid grid-cols-4 gap-2.5 border-t border-slate-100 pt-3 lg:border-t-0 lg:pt-0">
            {(["出席", "欠席", "遅刻", "未確認"] as const).map((st) => {
              const style = STATUS_STYLE[st];
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(statusFilter === st ? "すべて" : st)}
                  className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                    statusFilter === st
                      ? "border-blue-600 bg-blue-50/40"
                      : "border-slate-200 bg-slate-50/70 hover:bg-slate-100/70"
                  }`}
                >
                  <div className={`text-[11px] font-medium ${style.labelClass}`}>{st}</div>
                  <div className="font-mono-num mt-0.5 text-lg font-bold text-slate-900">
                    {counts[st]}
                    <span className="ml-0.5 text-xs font-normal text-slate-500">名</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Teacher Classroom Code Management */}
        {isTeacher && (
          <div className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
                <KeyRound className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-medium text-slate-600">
                  本日の教室チェックインコード（登校した生徒に黒板等で提示）
                </div>
                <div className="mt-0.5 flex items-center gap-2">
                  <span className="font-mono-num text-xl font-bold tracking-widest text-slate-900">
                    {classroomCode}
                  </span>
                  <span className="text-xs text-slate-500">· 当日校内確認用</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setBoardDisplayMode((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  boardDisplayMode
                    ? "border-blue-600 bg-blue-50 text-blue-700"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
                <span>{boardDisplayMode ? "黒板提示表示を閉じる" : "黒板・画面用に大きく表示"}</span>
              </button>
              <button
                type="button"
                onClick={onRefreshClassroomCode}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>コード再発行</span>
              </button>
            </div>
          </div>
        )}

        {isTeacher && boardDisplayMode && (
          <div className="mt-4 rounded-xl border border-slate-900 bg-slate-900 p-6 text-center text-white">
            <div className="text-xs text-slate-300">
              {schoolClass.name} 登校チェックイン用コード（教室に到着した人から入力してください）
            </div>
            <div className="font-mono-num mt-2 text-5xl font-bold tracking-[0.28em]">
              {classroomCode}
            </div>
            <div className="mt-2 text-xs text-slate-400">
              ※ 欠席・遅刻の連絡はオンラインからそのまま送信できます
            </div>
          </div>
        )}
      </section>

      {/* Main Split: Custom Seating Grid (Left) + Profile / Self Attendance Panel (Right) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8">
          {/* Grid Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-3">
              <h3 className="text-sm font-semibold text-slate-900">クラス座席レイアウト</h3>
              {statusFilter !== "すべて" && (
                <button
                  type="button"
                  onClick={() => setStatusFilter("すべて")}
                  className="text-xs font-medium text-blue-600 hover:underline"
                >
                  絞り込み解除（{statusFilter}）
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowHobbiesOnSeats((v) => !v)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  showHobbiesOnSeats
                    ? "border-slate-300 bg-slate-100 text-slate-900"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {showHobbiesOnSeats ? "趣味表示ON" : "趣味表示OFF"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setInlineEditMode((v) => !v);
                  setSeatSwapMode(false);
                  if (selectedSlot) {
                    setEditName(selectedSlot.studentName);
                    setEditIsEmpty(selectedSlot.isEmptyDesk);
                  }
                }}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  inlineEditMode
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <PenLine className="h-3.5 w-3.5" />
                <span>{inlineEditMode ? "手打ち編集を終了" : "座席を手打ち編集"}</span>
              </button>

              <button
                type="button"
                onClick={() => setBuilderMode("excel")}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                <span>Excel読込</span>
              </button>

              {isTeacher && (
                <button
                  type="button"
                  onClick={() => {
                    setSeatSwapMode((v) => !v);
                    setInlineEditMode(false);
                    setSwapSourceId(null);
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    seatSwapMode
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  <span>{seatSwapMode ? "席替え終了" : "席替え"}</span>
                </button>
              )}

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>白紙から作り直す</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onResetSeatingChart();
                      setConfirmReset(false);
                    }}
                    className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-rose-700 whitespace-nowrap"
                  >
                    リセット確定
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap"
                  >
                    戻る
                  </button>
                </div>
              )}
            </div>
          </div>

          {seatSwapMode && isTeacher && (
            <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800">
              {swapSourceId
                ? "入れ替え先の座席をもう1つクリックしてください。"
                : "席を入れ替えたい2つの座席を順番にクリックしてください。"}
            </div>
          )}

          {inlineEditMode && (
            <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800">
              編集したい座席をクリックすると、右側のパネルで名前変更や空席切り替えができます。
            </div>
          )}

          {/* Front Desk Label */}
          <div className="mt-4 flex items-center justify-between text-[11px] font-medium text-slate-400">
            <span>窓側（ベランダ）</span>
            <div className="rounded-md border border-slate-300 bg-slate-100 px-8 py-1.5 text-xs font-semibold text-slate-700">
              教卓・黒板
            </div>
            <span>廊下側</span>
          </div>

          {/* Custom Seating Grid */}
          <div className="mt-4 overflow-x-auto pb-1">
            <div
              className="grid min-w-[540px] gap-2.5"
              style={{
                gridTemplateColumns: `repeat(${seatingChart.cols}, minmax(0, 1fr))`,
              }}
            >
              {seatingChart.slots.map((slot) => {
                const isSelected = selectedSlot?.id === slot.id;
                const isSwapSource = swapSourceId === slot.id;
                const isMine = Boolean(!isTeacher && myOwnSlot && slot.id === myOwnSlot.id);

                if (slot.isEmptyDesk) {
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => handleSlotClick(slot)}
                      className={`flex min-h-[82px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 p-2 text-center text-[11px] text-slate-400 transition-colors hover:border-slate-300 ${
                        isSwapSource
                          ? "ring-2 ring-blue-600"
                          : isSelected
                          ? "ring-2 ring-slate-900"
                          : ""
                      }`}
                    >
                      <span className="font-mono-num text-[10px]">
                        {slot.row + 1}-{slot.col + 1}
                      </span>
                      <span className="mt-0.5">空席</span>
                    </button>
                  );
                }

                const key = getSeatKey(slot);
                const rec = attendanceMap[key];
                const status: AttendanceStatus = rec?.status ?? "未確認";
                const style = STATUS_STYLE[status];
                const StatusIcon = style.icon;
                const dimmed = statusFilter !== "すべて" && status !== statusFilter;
                const linked = slot.linkedStudentId
                  ? rosterStudents.find((s) => s.id === slot.linkedStudentId)
                  : rosterStudents.find((s) => s.name === slot.studentName);
                const primaryHobby = linked?.hobbies[0];

                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => handleSlotClick(slot)}
                    className={`flex min-h-[82px] flex-col justify-between rounded-lg border p-2.5 text-left transition-all ${
                      style.cardClass
                    } ${
                      isSwapSource
                        ? "ring-2 ring-blue-600 ring-offset-1"
                        : isSelected
                        ? "ring-2 ring-slate-900 ring-offset-1"
                        : "hover:border-slate-400"
                    } ${dimmed ? "opacity-35" : "opacity-100"}`}
                  >
                    <div className="flex items-start justify-between gap-1">
                      <span className="font-mono-num text-[10px] text-slate-500">
                        {slot.seatNumber ? `${slot.seatNumber}番` : `${slot.row + 1}-${slot.col + 1}`}
                      </span>
                      <span
                        className={`inline-flex items-center gap-0.5 text-[10px] font-semibold whitespace-nowrap ${style.labelClass}`}
                      >
                        <StatusIcon className="h-3 w-3 shrink-0" />
                        <span>{style.labelText}</span>
                      </span>
                    </div>

                    <div className="mt-1.5 min-w-0">
                      <div className="truncate text-xs font-semibold text-slate-900">
                        {slot.studentName}
                        {isMine && (
                          <span className="ml-1 text-[10px] font-medium text-blue-600">(自分)</span>
                        )}
                      </div>
                      {rec?.updatedAt && rec.updatedAt !== "-" && (
                        <div className="font-mono-num truncate text-[10px] text-slate-500">
                          {rec.updatedAt}
                        </div>
                      )}
                    </div>

                    {showHobbiesOnSeats && primaryHobby && (
                      <div className="mt-1.5 truncate border-t border-slate-200/70 pt-1 text-[10px] text-slate-600">
                        <span className={CATEGORY_COLORS[primaryHobby.category].textClass}>
                          {primaryHobby.label}
                        </span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right Side Panel: Own Locked Attendance + Clicked Seat Hobby Profile */}
        <aside className="space-y-4 lg:col-span-4">
          {/* Student's OWN locked attendance box (only for logged-in student, NEVER switchable) */}
          {!isTeacher && (
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="border-b border-slate-100 pb-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {loggedInAccount.name} さんの出欠確認
                  </h3>
                  {myRecord && (
                    <span className={`text-xs font-semibold ${STATUS_STYLE[myRecord.status].labelClass}`}>
                      現在: {myRecord.status}
                    </span>
                  )}
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
                  <Lock className="h-3 w-3 shrink-0" />
                  <span>ログイン中の本人アカウント専用の操作です</span>
                </div>
              </div>

              {!myOwnSlot ? (
                <div className="mt-4 space-y-3 text-xs text-slate-600">
                  <p>
                    座席表に「{loggedInAccount.name}」の座席がまだ紐づいていません。ご自身の座席をクリックして下のボタンで1度だけ紐づけるか、「座席を手打ち編集」で名前を入力してください。
                  </p>
                  {selectedSlot && !selectedSlot.isEmptyDesk && !selectedSlot.linkedStudentId && (
                    <button
                      type="button"
                      onClick={() => onClaimMySeat(selectedSlot.id)}
                      className="w-full rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
                    >
                      選択中の席（{selectedSlot.row + 1}行{selectedSlot.col + 1}列: {selectedSlot.studentName}）を自分の席として設定
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="mt-3.5 flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => setStudentActionTab("checkin")}
                      className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        studentActionTab === "checkin"
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      登校後の出席登録
                    </button>
                    <button
                      type="button"
                      onClick={() => setStudentActionTab("absence")}
                      className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        studentActionTab === "absence"
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      オンライン欠席・遅刻
                    </button>
                  </div>

                  {studentActionTab === "checkin" ? (
                    <div className="mt-4 space-y-3.5">
                      <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                        <span>
                          学校到着後、教室掲示の4桁コード入力または教室QRのスキャンでのみ出席が確定します。
                        </span>
                      </div>

                      <form onSubmit={handleCodeCheckinSubmit} className="space-y-2.5">
                        <div>
                          <label htmlFor="checkin-code" className="block text-xs font-medium text-slate-700">
                            本日の教室チェックインコード（4桁）
                          </label>
                          <input
                            id="checkin-code"
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            value={codeInput}
                            onChange={(e) => {
                              setCodeInput(e.target.value.replace(/[^0-9]/g, ""));
                              setCheckinFeedback(null);
                            }}
                            placeholder="教室掲示の4桁を入力"
                            className="font-mono-num mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base tracking-widest text-slate-900 focus:border-blue-600 focus:outline-none"
                          />
                        </div>
                        <button
                          type="submit"
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-medium text-white hover:bg-blue-700"
                        >
                          <UserCheck className="h-4 w-4" />
                          <span>登校チェックイン（出席確定）</span>
                        </button>
                      </form>

                      <div className="border-t border-slate-100 pt-3">
                        <button
                          type="button"
                          onClick={handleClassroomQrScan}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <QrCode className="h-4 w-4 text-slate-600" />
                          <span>教室掲示QRをスキャン（到着デモ）</span>
                        </button>
                      </div>

                      {checkinFeedback && (
                        <div
                          className={`rounded-lg border px-3 py-2 text-xs ${
                            checkinFeedback.type === "ok"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border-rose-200 bg-rose-50 text-rose-700"
                          }`}
                        >
                          {checkinFeedback.text}
                        </div>
                      )}
                    </div>
                  ) : (
                    <form onSubmit={handleOnlineAbsenceSubmit} className="mt-4 space-y-3">
                      <div className="flex gap-2">
                        {(["欠席", "遅刻"] as const).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setAbsenceType(t)}
                            className={`flex-1 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                              absenceType === t
                                ? t === "欠席"
                                  ? "border-rose-600 bg-rose-50 text-rose-700"
                                  : "border-amber-600 bg-amber-50 text-amber-800"
                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                            }`}
                          >
                            {t}連絡
                          </button>
                        ))}
                      </div>

                      <div>
                        <label htmlFor="absence-reason" className="block text-xs font-medium text-slate-700">
                          理由
                        </label>
                        <select
                          id="absence-reason"
                          value={absenceReason}
                          onChange={(e) => setAbsenceReason(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                        >
                          {ABSENCE_REASONS.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="absence-note" className="block text-xs font-medium text-slate-700">
                          担任への連絡メモ（任意）
                        </label>
                        <textarea
                          id="absence-note"
                          rows={2}
                          value={absenceNote}
                          onChange={(e) => setAbsenceNote(e.target.value)}
                          placeholder="例: 体調不良のため本日は自宅で休みます"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                        />
                      </div>

                      <button
                        type="submit"
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>オンラインで{absenceType}連絡を送信</span>
                      </button>

                      {absenceFeedback && (
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                          {absenceFeedback}
                        </div>
                      )}
                    </form>
                  )}
                </>
              )}
            </section>
          )}

          {/* Selected Seat Profile & Hobbies Viewer (Never exposes other people's attendance controls) */}
          {selectedSlot && (
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {selectedSlot.isEmptyDesk
                      ? "空席"
                      : `${selectedSlot.studentName}${isSelectedMyOwnSeat ? "（自分）" : ""}`}
                  </h3>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {selectedSlot.row + 1}行{selectedSlot.col + 1}列目
                    {!selectedSlot.isEmptyDesk && (
                      <>
                        <span> · </span>
                        <span className={`font-semibold ${STATUS_STYLE[selectedRecord.status].labelClass}`}>
                          {selectedRecord.status}
                        </span>
                      </>
                    )}
                  </div>
                </div>
                {!selectedSlot.isEmptyDesk && selectedRecord.updatedAt !== "-" && (
                  <span className="font-mono-num text-[11px] text-slate-500">
                    {selectedRecord.updatedAt}
                  </span>
                )}
              </div>

              {inlineEditMode ? (
                <form onSubmit={handleSaveInlineSlot} className="mt-3 space-y-3 text-xs">
                  <label className="flex items-center gap-2 font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={editIsEmpty}
                      onChange={(e) => setEditIsEmpty(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600"
                    />
                    <span>この席を空席（通路）にする</span>
                  </label>

                  {!editIsEmpty && (
                    <div>
                      <label htmlFor="inline-seat-name" className="block font-medium text-slate-700">
                        生徒名（手打ち修正）
                      </label>
                      <input
                        id="inline-seat-name"
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="生徒名を入力"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>この座席の変更を反映</span>
                  </button>
                </form>
              ) : selectedSlot.isEmptyDesk ? (
                <p className="mt-3 text-xs text-slate-500">
                  現在ここは空席に設定されています。「座席を手打ち編集」から生徒を追加できます。
                </p>
              ) : (
                <div className="mt-3 space-y-3.5 text-xs">
                  {/* Strict non-tampering notice for other accounts */}
                  {!isSelectedMyOwnSeat && (
                    <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                      <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>他アカウントの出欠操作はできません（プロフィール閲覧専用）</span>
                    </div>
                  )}

                  {/* Read-only attendance summary (visible to Teacher for absence notes, or self) */}
                  {(isTeacher || isSelectedMyOwnSeat) && selectedRecord.reason && (
                    <div className="rounded-lg bg-slate-50 p-2.5 text-slate-700">
                      <span className="font-medium text-slate-900">連絡理由: </span>
                      {selectedRecord.reason}
                      {selectedRecord.note && (
                        <p className="mt-1 text-slate-600">{selectedRecord.note}</p>
                      )}
                    </div>
                  )}

                  {/* Hobby Profile Display for clicked classmate */}
                  {selectedLinkedStudent ? (
                    <div className="space-y-3">
                      <div>
                        <div className="font-medium text-slate-500">自己紹介</div>
                        <p className="mt-1 leading-relaxed text-slate-800">
                          {selectedLinkedStudent.intro}
                        </p>
                      </div>

                      <div className="border-t border-slate-100 pt-2.5">
                        <div className="font-medium text-slate-500">好きなこと・趣味</div>
                        <ul className="mt-1.5 space-y-1">
                          {selectedLinkedStudent.hobbies.map((h, i) => {
                            const isShared = myCategories.has(h.category);
                            return (
                              <li key={i} className="flex items-center justify-between gap-2">
                                <span>
                                  <span className={`font-medium ${CATEGORY_COLORS[h.category].textClass}`}>
                                    {h.category}
                                  </span>
                                  <span className="mx-1.5 text-slate-300">/</span>
                                  <span className="text-slate-900">{h.label}</span>
                                </span>
                                {isShared && !isSelectedMyOwnSeat && (
                                  <span className="font-medium text-blue-600">共通</span>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </div>

                      <div className="border-t border-slate-100 pt-2.5">
                        <div className="font-medium text-slate-500">話しかけてほしいトピック</div>
                        <p className="mt-1 text-slate-800">「{selectedLinkedStudent.talkPrompt}」</p>
                      </div>

                      {!isSelectedMyOwnSeat && (
                        <div className="space-y-3 border-t border-slate-100 pt-3">
                          <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-blue-900">
                                ランダムお題（{randomSeatTopic.category}）
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setRandomSeatTopic((prev) =>
                                    pickRandomIcebreakerTopic({
                                      excludeId: prev.id,
                                      preferredCategories: selectedLinkedStudent.hobbies.map(
                                        (h) => h.category
                                      ),
                                    })
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded border border-blue-200 bg-white px-2 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-50"
                              >
                                <Shuffle className="h-3 w-3" />
                                <span>別のお題</span>
                              </button>
                            </div>
                            <p className="mt-1.5 font-medium text-slate-900">
                              「{randomSeatTopic.prompt}」
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleGenerateSeatBridge(selectedLinkedStudent)}
                            disabled={bridgeLoading}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-60"
                          >
                            {bridgeLoading ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                                <span>会話ガイドを作成中...</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                                <span>AIで会話のきっかけを見る</span>
                              </>
                            )}
                          </button>

                          {bridgeError && (
                            <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-rose-700">
                              {bridgeError}
                            </div>
                          )}

                          {bridgeCache[selectedLinkedStudent.id] && (
                            <div className="mt-2.5 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                              <div className="font-medium text-blue-700">
                                {bridgeCache[selectedLinkedStudent.id].bridgePoint}
                              </div>
                              {bridgeCache[selectedLinkedStudent.id].starters.map((st, idx) => (
                                <div key={idx} className="border-t border-slate-200/70 pt-1.5">
                                  <div className="flex items-center gap-1 text-[10px] text-slate-500">
                                    <MessageSquare className="h-3 w-3" />
                                    <span>{st.situation}</span>
                                  </div>
                                  <p className="mt-0.5 text-slate-800">「{st.line}」</p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-slate-600">
                      <div className="font-medium text-slate-800">趣味プロフィール未登録</div>
                      <p className="mt-1">
                        {selectedSlot.studentName} さんが本人のアカウントでクラスに参加・趣味を登録すると、ここに趣味や自己紹介が表示されます。
                      </p>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
