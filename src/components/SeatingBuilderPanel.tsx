import { useEffect, useRef, useState } from "react";
import {
  Check,
  Download,
  FileSpreadsheet,
  Grid3X3,
  Loader2,
  PenLine,
  RotateCcw,
  Upload,
  X,
} from "lucide-react";
import type { ClassSeatingChart, SeatSlot, StudentProfile } from "../types";
import {
  exportBlankExcelTemplate,
  exportSeatingToExcelFile,
  readExcelSeatingFile,
} from "../utils/excelSeatingHelper.js";

interface SeatingBuilderPanelProps {
  classNameLabel: string;
  rosterStudents: StudentProfile[];
  initialChart?: ClassSeatingChart | null;
  initialTab?: "manual" | "excel";
  onSaveChart: (chart: ClassSeatingChart, notice?: string) => void;
  onCancel?: () => void;
}

function createBlankSlots(rows: number, cols: number): SeatSlot[] {
  const slots: SeatSlot[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      slots.push({
        id: `seat-r${r}-c${c}`,
        row: r,
        col: c,
        isEmptyDesk: false,
        studentName: "",
      });
    }
  }
  return slots;
}

function resizeSlots(
  currentSlots: SeatSlot[],
  oldRows: number,
  oldCols: number,
  newRows: number,
  newCols: number
): SeatSlot[] {
  const byCoord = new Map<string, SeatSlot>();
  for (const s of currentSlots) {
    byCoord.set(`${s.row}-${s.col}`, s);
  }
  const next: SeatSlot[] = [];
  for (let r = 0; r < newRows; r++) {
    for (let c = 0; c < newCols; c++) {
      const existing = r < oldRows && c < oldCols ? byCoord.get(`${r}-${c}`) : undefined;
      if (existing) {
        next.push(existing);
      } else {
        next.push({
          id: `seat-r${r}-c${c}`,
          row: r,
          col: c,
          isEmptyDesk: false,
          studentName: "",
        });
      }
    }
  }
  return next;
}

export function SeatingBuilderPanel({
  classNameLabel,
  rosterStudents,
  initialChart,
  initialTab = "manual",
  onSaveChart,
  onCancel,
}: SeatingBuilderPanelProps) {
  const [mode, setMode] = useState<"manual" | "excel">(initialTab);
  const [rows, setRows] = useState<number>(initialChart?.rows ?? 4);
  const [cols, setCols] = useState<number>(initialChart?.cols ?? 6);
  const [slots, setSlots] = useState<SeatSlot[]>(() =>
    initialChart ? initialChart.slots : createBlankSlots(4, 6)
  );
  const [sourceType, setSourceType] = useState<"manual" | "excel" | "photo">(
    initialChart?.source ?? (initialTab === "excel" ? "excel" : "manual")
  );

  // Bulk text paste helper
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkText, setBulkText] = useState("");

  // Excel upload & preview state
  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const [loadedExcelFile, setLoadedExcelFile] = useState<File | null>(null);
  const [excelPreviewUrl, setExcelPreviewUrl] = useState<string | null>(null);
  const [exportedExcelUrl, setExportedExcelUrl] = useState<string | null>(null);
  const [exportedExcelName, setExportedExcelName] = useState<string>("seating-chart.xlsx");
  const [orientationHint, setOrientationHint] = useState<"auto" | "front_top" | "front_bottom">(
    "auto"
  );
  const [autoSaveOnImport, setAutoSaveOnImport] = useState(true);
  const [loadingExcel, setLoadingExcel] = useState(false);
  const [excelNote, setExcelNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (exportedExcelUrl) {
        URL.revokeObjectURL(exportedExcelUrl);
      }
    };
  }, [exportedExcelUrl]);

  const finalizeAndSave = (
    targetRows: number,
    targetCols: number,
    targetSlots: SeatSlot[],
    targetSource: "manual" | "excel" | "photo",
    notice?: string
  ) => {
    let autoNum = 1;
    const finalizedSlots: SeatSlot[] = targetSlots.map((s) => {
      const trimmed = s.studentName.trim();
      const empty = s.isEmptyDesk || trimmed.length === 0;
      if (empty) {
        return {
          ...s,
          isEmptyDesk: true,
          studentName: "",
          seatNumber: undefined,
          linkedStudentId: undefined,
        };
      }
      const matchedRoster = rosterStudents.find(
        (st) => st.name === trimmed || trimmed.includes(st.name)
      );
      const seatNum = s.seatNumber ?? matchedRoster?.seatNumber ?? autoNum++;
      return {
        ...s,
        isEmptyDesk: false,
        studentName: trimmed,
        seatNumber: seatNum,
        linkedStudentId: matchedRoster?.id,
      };
    });

    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");

    onSaveChart(
      {
        rows: targetRows,
        cols: targetCols,
        slots: finalizedSlots,
        updatedAt: `${hh}:${mm} ${targetSource === "excel" ? "Excel読込" : "作成"}`,
        source: targetSource,
      },
      notice
    );
  };

  const handleGridResize = (nextRows: number, nextCols: number) => {
    const clampedR = Math.min(10, Math.max(1, nextRows));
    const clampedC = Math.min(10, Math.max(1, nextCols));
    setSlots((prev) => resizeSlots(prev, rows, cols, clampedR, clampedC));
    setRows(clampedR);
    setCols(clampedC);
  };

  const handleUpdateSlotName = (row: number, col: number, name: string) => {
    setSlots((prev) =>
      prev.map((s) =>
        s.row === row && s.col === col
          ? { ...s, studentName: name, isEmptyDesk: false }
          : s
      )
    );
  };

  const handleToggleEmptyDesk = (row: number, col: number) => {
    setSlots((prev) =>
      prev.map((s) =>
        s.row === row && s.col === col
          ? {
              ...s,
              isEmptyDesk: !s.isEmptyDesk,
              studentName: !s.isEmptyDesk ? "" : s.studentName,
            }
          : s
      )
    );
  };

  const handleClearAllSeats = () => {
    setSlots(createBlankSlots(rows, cols));
    setExcelNote(null);
    setError(null);
  };

  const handleApplyBulkText = () => {
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length === 0) return;
    let idx = 0;
    setSlots((prev) =>
      prev.map((s) => {
        if (idx >= lines.length) return s;
        const name = lines[idx++];
        const isBlank = name === "-" || name === "空席" || name === "×";
        return {
          ...s,
          isEmptyDesk: isBlank,
          studentName: isBlank ? "" : name,
        };
      })
    );
    setShowBulkPaste(false);
    setBulkText("");
  };

  const processExcelFile = async (
    file: File,
    hint: "auto" | "front_top" | "front_bottom",
    shouldAutoSave: boolean
  ) => {
    setError(null);
    setExcelNote(null);
    setLoadingExcel(true);
    try {
      const lower = file.name.toLowerCase();
      const isExcel =
        lower.endsWith(".xlsx") ||
        lower.endsWith(".xls") ||
        lower.endsWith(".csv") ||
        file.type === "text/csv" ||
        file.type.includes("spreadsheet") ||
        file.type.includes("excel");
      if (!isExcel) {
        throw new Error(
          "Excel形式（.xlsx / .xls / .csv）のファイルを選択してください。"
        );
      }

      const excelResult = await readExcelSeatingFile(file, hint, rosterStudents);
      setLoadedExcelFile(file);
      setRows(excelResult.rows);
      setCols(excelResult.cols);
      setSlots(excelResult.slots);
      setSourceType("excel");
      setExcelPreviewUrl(excelResult.previewUrl || null);

      const noteMsg = `Excel（${excelResult.sheetName}）から ${excelResult.rows}行 × ${excelResult.cols}列・${excelResult.recognizedCount}席を読み込みました。`;
      if (shouldAutoSave && excelResult.recognizedCount > 0) {
        finalizeAndSave(
          excelResult.rows,
          excelResult.cols,
          excelResult.slots,
          "excel",
          noteMsg
        );
      } else {
        setExcelNote(noteMsg);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Excelファイルの読み込みに失敗しました。");
    } finally {
      setLoadingExcel(false);
    }
  };

  const handleOrientationChange = async (nextHint: "auto" | "front_top" | "front_bottom") => {
    setOrientationHint(nextHint);
    if (loadedExcelFile) {
      await processExcelFile(loadedExcelFile, nextHint, false);
    }
  };

  const triggerBlobDownload = (url: string, fileName: string) => {
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleDownloadCurrentExcel = () => {
    setError(null);
    try {
      const exported = exportSeatingToExcelFile(rows, cols, slots, classNameLabel);
      if (exportedExcelUrl) {
        URL.revokeObjectURL(exportedExcelUrl);
      }
      setExportedExcelUrl(exported.url);
      setExportedExcelName(exported.fileName);
      triggerBlobDownload(exported.url, exported.fileName);
      setExcelNote(
        `現在の座席表をExcel（${exported.fileName}）としてダウンロードしました。編集したあともそのままこの画面から再読み込みできます。`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Excelファイルの出力に失敗しました。");
    }
  };

  const handleDownloadBlankTemplate = () => {
    setError(null);
    try {
      const exported = exportBlankExcelTemplate(rows, cols, classNameLabel);
      if (exportedExcelUrl) {
        URL.revokeObjectURL(exportedExcelUrl);
      }
      setExportedExcelUrl(exported.url);
      setExportedExcelName(exported.fileName);
      triggerBlobDownload(exported.url, exported.fileName);
      setExcelNote(
        `座席表のExcelテンプレート（${exported.fileName}）をダウンロードしました。名前を入力して保存し、この画面へ読み込んでください。`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "テンプレートの作成に失敗しました。");
    }
  };

  const handleSave = () => {
    const filledCount = slots.filter((s) => !s.isEmptyDesk && s.studentName.trim().length > 0).length;
    if (filledCount === 0) {
      setError("少なくとも1つ以上の座席に名前を入力するか、Excelファイルから読み込んでください。");
      return;
    }
    finalizeAndSave(rows, cols, slots, sourceType);
  };

  const filledSeatCount = slots.filter(
    (s) => !s.isEmptyDesk && s.studentName.trim().length > 0
  ).length;

  return (
    <div className="space-y-6">
      {/* Builder Mode Header */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {classNameLabel} の座席表を作成・読み込み
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              手打ち入力のほか、Excelファイル（.xlsx / .xls / .csv）の読み込みに対応しています。既存のExcel座席表やテンプレートを使って簡単に登録できます。
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("manual");
                  setSourceType("manual");
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  mode === "manual"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <PenLine className="h-3.5 w-3.5" />
                <span>手打ちで作成</span>
              </button>
              <button
                type="button"
                onClick={() => setMode("excel")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  mode === "excel"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Excelから読み込み</span>
              </button>
            </div>

            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                aria-label="作成をキャンセル"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <input
          ref={excelInputRef}
          type="file"
          accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              processExcelFile(file, orientationHint, mode === "excel" ? autoSaveOnImport : false);
            }
            e.target.value = "";
          }}
          className="hidden"
        />

        {/* Excel Upload & Options Panel */}
        {mode === "excel" && (
          <div className="mt-5 border-t border-slate-200 pt-5">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="lg:col-span-6">
                {!excelPreviewUrl ? (
                  <button
                    type="button"
                    onClick={() => excelInputRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const file = e.dataTransfer.files?.[0];
                      if (file) {
                        processExcelFile(file, orientationHint, autoSaveOnImport);
                      }
                    }}
                    className="flex h-48 w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/30 p-6 text-center transition-colors hover:border-emerald-500 hover:bg-emerald-50/60"
                  >
                    <FileSpreadsheet className="h-9 w-9 text-emerald-700" />
                    <span className="mt-2.5 text-sm font-semibold text-slate-800">
                      Excelファイル（.xlsx / .xls / .csv）を選択またはドロップ
                    </span>
                    <span className="mt-1 text-xs text-slate-500">
                      表のマス目の通りに生徒名と空席をそのまま読み込みます
                    </span>
                  </button>
                ) : (
                  <div className="space-y-2.5">
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                      <img
                        src={excelPreviewUrl}
                        alt="読み込んだExcel座席表のプレビュー"
                        referrerPolicy="no-referrer"
                        className="block max-h-64 w-full object-contain"
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => excelInputRef.current?.click()}
                        disabled={loadingExcel}
                        className="font-medium text-emerald-700 hover:underline disabled:opacity-50"
                      >
                        別のExcelファイルを選ぶ
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setExcelPreviewUrl(null);
                          setLoadedExcelFile(null);
                          setExcelNote(null);
                        }}
                        disabled={loadingExcel}
                        className="text-slate-500 hover:text-slate-800 disabled:opacity-50"
                      >
                        プレビューをクリア
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-col justify-between space-y-4 lg:col-span-6">
                <div className="space-y-3">
                  <div>
                    <div className="text-xs font-medium text-slate-700">
                      Excelシート内の教卓（前側）の位置
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5 rounded-lg bg-slate-100 p-1">
                      {[
                        { id: "auto" as const, label: "自動判定" },
                        { id: "front_top" as const, label: "上側が教卓" },
                        { id: "front_bottom" as const, label: "下側が教卓" },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleOrientationChange(opt.id)}
                          className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            orientationHint === opt.id
                              ? "bg-white text-slate-900 shadow-sm"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={autoSaveOnImport}
                      onChange={(e) => setAutoSaveOnImport(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                    />
                    <span>Excelファイルを選んだらそのまま座席表に保存する</span>
                  </label>

                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                    Excelシートの1マスを1席として読み取ります。空欄のセルや「空席」「-」のセルは自動で空席扱いになります。下の「Excelテンプレート」をダウンロードして使うこともできます。
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => excelInputRef.current?.click()}
                      disabled={loadingExcel}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-emerald-800 disabled:opacity-50"
                    >
                      {loadingExcel ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Excelを読み込み中...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="h-4 w-4" />
                          <span>Excelファイルを選択して読み込む</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadBlankTemplate}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Download className="h-4 w-4" />
                      <span>Excelテンプレート取得</span>
                    </button>
                  </div>

                  {excelNote && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                      {excelNote}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {mode === "manual" && excelNote && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          {excelNote}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      {/* Editable Grid Canvas (Shared by Manual Creation & Excel Import Review) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <Grid3X3 className="h-4 w-4 text-slate-500" />
              <span className="text-sm font-semibold text-slate-900">座席レイアウト入力</span>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="grid-cols" className="text-slate-600">
                横(列)
              </label>
              <select
                id="grid-cols"
                value={cols}
                onChange={(e) => handleGridResize(rows, Number(e.target.value))}
                className="font-mono-num rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <option key={n} value={n}>
                    {n}列
                  </option>
                ))}
              </select>

              <span className="text-slate-400">×</span>

              <label htmlFor="grid-rows" className="text-slate-600">
                縦(行)
              </label>
              <select
                id="grid-rows"
                value={rows}
                onChange={(e) => handleGridResize(Number(e.target.value), cols)}
                className="font-mono-num rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <option key={n} value={n}>
                    {n}行
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => excelInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50/70 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100/70 whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Excel (.xlsx / .csv) 読込</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadCurrentExcel}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
              <span>Excel (.xlsx) 出力</span>
            </button>
            <button
              type="button"
              onClick={() => setShowBulkPaste((v) => !v)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              {showBulkPaste ? "一括入力を閉じる" : "改行テキストから一括入力"}
            </button>
            <button
              type="button"
              onClick={handleClearAllSeats}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>すべて空欄に戻す</span>
            </button>
          </div>
        </div>

        {/* Optional Bulk Text Helper */}
        {showBulkPaste && (
          <div className="mt-4 space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs font-medium text-slate-700">
              1行に1人ずつ名前を貼り付けると、前の席から順番に配置されます（「空席」または「-」で空席）
            </div>
            <textarea
              rows={4}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={"佐藤 太郎\n鈴木 花子\n空席\n高橋 健"}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleApplyBulkText}
                className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                グリッドへ流し込む
              </button>
            </div>
          </div>
        )}

        {/* Front Blackboard Marker */}
        <div className="mt-4 flex items-center justify-between text-[11px] font-medium text-slate-400">
          <span>窓側</span>
          <div className="rounded-md border border-slate-300 bg-slate-100 px-8 py-1 text-xs font-semibold text-slate-700">
            教卓・黒板（最前列）
          </div>
          <span>廊下側</span>
        </div>

        {/* Editable Desk Matrix */}
        <div className="mt-4 overflow-x-auto pb-2">
          <div
            className="grid min-w-[540px] gap-2.5"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          >
            {slots.map((slot) => (
              <div
                key={slot.id}
                className={`rounded-lg border p-2.5 transition-colors ${
                  slot.isEmptyDesk
                    ? "border-dashed border-slate-200 bg-slate-50/70"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span className="font-mono-num">
                    {slot.row + 1}-{slot.col + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleToggleEmptyDesk(slot.row, slot.col)}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                      slot.isEmptyDesk
                        ? "bg-slate-200 text-slate-700"
                        : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    }`}
                  >
                    {slot.isEmptyDesk ? "空席解除" : "空席にする"}
                  </button>
                </div>

                {slot.isEmptyDesk ? (
                  <div className="mt-2 py-2 text-center text-xs text-slate-400">空席 / 通路</div>
                ) : (
                  <input
                    type="text"
                    value={slot.studentName}
                    onChange={(e) => handleUpdateSlotName(slot.row, slot.col, e.target.value)}
                    placeholder="生徒名を入力"
                    aria-label={`${slot.row + 1}行${slot.col + 1}列目の生徒名`}
                    className="mt-1.5 w-full rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Footer Save Bar */}
        <div className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-slate-600">
            入力済みの座席: <strong className="font-mono-num text-slate-900">{filledSeatCount}</strong> 席（空欄の席は空席として扱われます）
          </div>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
          >
            <Check className="h-4 w-4" />
            <span>この座席表を保存して出席確認を始める</span>
          </button>
        </div>
      </section>
    </div>
  );
}
