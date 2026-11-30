// @ts-check

import * as XLSX from "xlsx";

/**
 * Sanitizes string values before writing to Excel cells to prevent formula interpretation.
 * @param {string} val
 * @returns {string}
 */
function sanitizeExcelCellText(val) {
  const s = String(val ?? "").trim();
  if (!s) return "";
  if (/^[=+\-@\t\r]/.test(s)) {
    return `'${s}`;
  }
  return s;
}

/**
 * Cleans a cell string into { studentName, seatNumber }.
 * @param {string} rawText
 * @returns {{ studentName: string, seatNumber?: number }}
 */
function cleanSpreadsheetCellText(rawText) {
  let text = String(rawText || "")
    .replace(/\r?\n+/g, " ")
    .replace(/[\u3000]+/g, " ")
    .replace(/[|｜┃│┌┐└┘├┤┬┴┼─━\[\]【】()（）「」『』<>《》]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!text) return { studentName: "" };

  let seatNumber;
  const leadingNum = text.match(/^(\d{1,2})\s*[.:：番]?\s*(.+)$/);
  if (leadingNum) {
    const n = Number(leadingNum[1]);
    if (n >= 1 && n <= 60) {
      seatNumber = n;
      text = leadingNum[2].trim();
    }
  }

  if (/^(空席|空|なし|通路|×|✕|✖|-+|―+|教卓|黒板|窓側|廊下側|\d+)$/i.test(text)) {
    return { studentName: "" };
  }

  return { studentName: text, seatNumber };
}

/**
 * Computes Levenshtein edit distance for short Japanese name matching.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
function editDistance(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

/**
 * Snaps a name to a registered roster student name only when identical (ignoring spaces) or 1-char typo.
 * @param {string} rawName
 * @param {Array<{ name: string }>} roster
 * @returns {string}
 */
function matchRosterNameIfClose(rawName, roster) {
  if (!rawName || !Array.isArray(roster) || roster.length === 0) return rawName;
  const compact = rawName.replace(/\s+/g, "");
  if (compact.length < 2) return rawName;

  for (const st of roster) {
    const target = (st.name || "").trim();
    if (!target) continue;
    const targetCompact = target.replace(/\s+/g, "");
    if (compact === targetCompact) return target;
    if (
      compact.length >= 2 &&
      targetCompact.length >= 2 &&
      editDistance(compact, targetCompact) === 1
    ) {
      return target;
    }
  }
  return rawName;
}

/**
 * Converts a seating chart (rows x cols x slots) into a downloadable .xlsx Excel workbook.
 * @param {number} rows
 * @param {number} cols
 * @param {Array<{ row: number, col: number, isEmptyDesk: boolean, studentName: string }>} slots
 * @param {string} classNameLabel
 */
export function exportSeatingToExcelFile(rows, cols, slots, classNameLabel) {
  const safeRows = Math.min(10, Math.max(1, rows || 4));
  const safeCols = Math.min(10, Math.max(1, cols || 6));

  /** @type {Map<string, { isEmptyDesk: boolean, studentName: string }>} */
  const byCoord = new Map();
  for (const slot of slots) {
    byCoord.set(`${slot.row}-${slot.col}`, slot);
  }

  /** @type {string[][]} */
  const aoa = [];
  const titleRow = Array.from({ length: safeCols }, () => "");
  titleRow[0] = sanitizeExcelCellText(`${classNameLabel || "クラス"} 座席表`);
  aoa.push(titleRow);

  const frontRow = Array.from({ length: safeCols }, () => "");
  frontRow[Math.floor(safeCols / 2)] = "教卓・黒板（最前列）";
  aoa.push(frontRow);

  for (let r = 0; r < safeRows; r++) {
    const rowArr = [];
    for (let c = 0; c < safeCols; c++) {
      const slot = byCoord.get(`${r}-${c}`);
      if (!slot || slot.isEmptyDesk || !slot.studentName.trim()) {
        rowArr.push("");
      } else {
        rowArr.push(sanitizeExcelCellText(slot.studentName));
      }
    }
    aoa.push(rowArr);
  }

  const ws = XLSX.utils.aoa_to_sheet(aoa);

  for (const key of Object.keys(ws)) {
    if (key.startsWith("!")) continue;
    const cell = ws[key];
    if (cell && typeof cell === "object") {
      cell.t = "s";
      cell.v = String(cell.v ?? "");
    }
  }

  ws["!cols"] = Array.from({ length: safeCols }, () => ({ wch: 16 }));
  ws["!rows"] = [
    { hpt: 22 },
    { hpt: 20 },
    ...Array.from({ length: safeRows }, () => ({ hpt: 26 })),
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "座席表");

  const wbout = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  const blob = new Blob([wbout], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const safeName = (classNameLabel || "class").replace(/[\\/:*?"<>|\s]+/g, "_");
  const fileName = `${safeName}_座席表.xlsx`;

  return { blob, url, fileName };
}

/**
 * Generates a blank .xlsx template file with blackboard header + example rows/cols.
 * @param {number} rows
 * @param {number} cols
 * @param {string} classNameLabel
 */
export function exportBlankExcelTemplate(rows, cols, classNameLabel) {
  const safeRows = Math.min(10, Math.max(1, rows || 4));
  const safeCols = Math.min(10, Math.max(1, cols || 6));
  /** @type {Array<{ row: number, col: number, isEmptyDesk: boolean, studentName: string }>} */
  const emptySlots = [];
  for (let r = 0; r < safeRows; r++) {
    for (let c = 0; c < safeCols; c++) {
      emptySlots.push({
        row: r,
        col: c,
        isEmptyDesk: false,
        studentName: r === 0 && c === 0 ? "例: 佐藤 太郎" : "",
      });
    }
  }
  const exported = exportSeatingToExcelFile(safeRows, safeCols, emptySlots, classNameLabel);
  return {
    ...exported,
    fileName: `${(classNameLabel || "class").replace(/[\\/:*?"<>|\s]+/g, "_")}_座席表テンプレート.xlsx`,
  };
}

/**
 * Renders a visual PNG preview of the imported Excel seating matrix onto a Canvas.
 * @param {string[][]} matrix
 * @returns {{ previewUrl: string, width: number, height: number }}
 */
function renderExcelMatrixPreview(matrix) {
  const rows = Math.max(1, matrix.length);
  const cols = Math.max(1, matrix[0]?.length || 1);
  const cellW = 150;
  const cellH = 58;
  const padX = 24;
  const padTop = 52;
  const padBottom = 20;

  const width = cols * cellW + padX * 2;
  const height = rows * cellH + padTop + padBottom;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return { previewUrl: "", width, height };
  }

  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(Math.round(width * 0.25), 14, Math.round(width * 0.5), 24);
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 1;
  ctx.strokeRect(Math.round(width * 0.25), 14, Math.round(width * 0.5), 24);

  ctx.fillStyle = "#334155";
  ctx.font = "600 12px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("Excel 座席表データ（教卓側）", width / 2, 26);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = padX + c * cellW;
      const y = padTop + r * cellH;
      const val = matrix[r]?.[c] || "";

      ctx.fillStyle = val ? "#ffffff" : "#f1f5f9";
      ctx.fillRect(x + 3, y + 3, cellW - 6, cellH - 6);
      ctx.strokeStyle = val ? "#cbd5e1" : "#e2e8f0";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 3, y + 3, cellW - 6, cellH - 6);

      ctx.fillStyle = val ? "#0f172a" : "#94a3b8";
      ctx.font = val ? "600 14px sans-serif" : "11px sans-serif";
      ctx.fillText(val ? val.slice(0, 10) : "空席", x + cellW / 2, y + cellH / 2);
    }
  }

  return {
    previewUrl: canvas.toDataURL("image/png"),
    width,
    height,
  };
}

/**
 * Checks if a row is solely a non-seat header/label row (e.g. "座席表", "教卓・黒板", "1年A組").
 * @param {string[]} rowCells
 * @returns {{ isHeader: boolean, isTeacherDesk: boolean }}
 */
function classifySpreadsheetRow(rowCells) {
  const nonEmpty = rowCells.map((s) => s.trim()).filter(Boolean);
  if (nonEmpty.length === 0) {
    return { isHeader: true, isTeacherDesk: false };
  }
  const joined = nonEmpty.join(" ");
  const hasTeacherKeyword = /教卓|黒板|教壇|スクリーン|前側/.test(joined);
  if (nonEmpty.length <= 2 && hasTeacherKeyword) {
    return { isHeader: true, isTeacherDesk: true };
  }
  if (
    nonEmpty.length === 1 &&
    /座席表|席替え|年度|学期|担任|クラス|日付|作成日|窓側|廊下側/.test(joined)
  ) {
    return { isHeader: true, isTeacherDesk: false };
  }
  return { isHeader: false, isTeacherDesk: false };
}

/**
 * Reads an uploaded .xlsx, .xls, or .csv file into exact seating slots.
 * @param {File} file
 * @param {"auto" | "front_top" | "front_bottom"} orientationHint
 * @param {Array<{ name: string }>} [rosterStudents]
 */
export async function readExcelSeatingFile(file, orientationHint = "auto", rosterStudents = []) {
  if (!file) {
    throw new Error("Excelファイルが選択されていません。");
  }

  const buf = await file.arrayBuffer();
  const isCsv = file.name.toLowerCase().endsWith(".csv") || file.type === "text/csv";
  let workbook;

  if (isCsv) {
    let text = new TextDecoder("utf-8", { fatal: false }).decode(buf);
    if (text.includes("\uFFFD")) {
      try {
        text = new TextDecoder("shift_jis").decode(buf);
      } catch {
        // Keep UTF-8 decoded text
      }
    }
    workbook = XLSX.read(text, { type: "string" });
  } else {
    workbook = XLSX.read(new Uint8Array(buf), { type: "array" });
  }

  const firstSheetName = workbook.SheetNames?.[0];
  if (!firstSheetName) {
    throw new Error("Excelファイルに読み取れるシートが見つかりませんでした。");
  }

  const sheet = workbook.Sheets[firstSheetName];
  /** @type {unknown[][]} */
  const rawGrid = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: "",
    raw: false,
    blankrows: false,
  });

  /** @type {string[][]} */
  const normalizedRows = rawGrid
    .map((row) =>
      Array.isArray(row)
        ? row.map((cell) => (cell === null || cell === undefined ? "" : String(cell).trim()))
        : []
    )
    .filter((row) => row.some((c) => c.length > 0));

  if (normalizedRows.length === 0) {
    throw new Error("Excelシートの中に座席データが見つかりませんでした。");
  }

  let teacherDeskRowIdx = -1;
  /** @type {Array<{ originalIdx: number, cells: string[] }>} */
  const seatRowEntries = [];

  normalizedRows.forEach((cells, idx) => {
    const info = classifySpreadsheetRow(cells);
    if (info.isTeacherDesk) {
      teacherDeskRowIdx = idx;
    }
    if (!info.isHeader) {
      seatRowEntries.push({ originalIdx: idx, cells });
    }
  });

  if (seatRowEntries.length === 0) {
    throw new Error("Excelシートから生徒名・座席の行を検出できませんでした。");
  }

  const firstSeatIdx = seatRowEntries[0].originalIdx;
  const lastSeatIdx = seatRowEntries[seatRowEntries.length - 1].originalIdx;
  const teacherDeskAtBottom =
    teacherDeskRowIdx >= 0 && teacherDeskRowIdx > lastSeatIdx && teacherDeskRowIdx > firstSeatIdx;

  let minCol = Infinity;
  let maxCol = -1;
  for (const entry of seatRowEntries) {
    for (let c = 0; c < entry.cells.length; c++) {
      if (entry.cells[c].length > 0) {
        if (c < minCol) minCol = c;
        if (c > maxCol) maxCol = c;
      }
    }
  }
  if (!Number.isFinite(minCol) || maxCol < minCol) {
    minCol = 0;
    maxCol = Math.max(0, (seatRowEntries[0]?.cells.length || 1) - 1);
  }

  const rawRowsCount = seatRowEntries.length;
  const rawColsCount = maxCol - minCol + 1;
  const rows = Math.min(10, Math.max(1, rawRowsCount));
  const cols = Math.min(10, Math.max(1, rawColsCount));

  const shouldFlip =
    orientationHint === "front_bottom" ||
    (orientationHint === "auto" && teacherDeskAtBottom);

  /** @type {string[][]} */
  const displayMatrix = [];
  const slots = [];
  let recognizedCount = 0;

  for (let r = 0; r < rows; r++) {
    const srcRowEntry = shouldFlip
      ? seatRowEntries[rawRowsCount - 1 - r]
      : seatRowEntries[r];
    /** @type {string[]} */
    const previewRow = [];

    for (let c = 0; c < cols; c++) {
      const rawCell = srcRowEntry?.cells[minCol + c] ?? "";
      const isExplicitEmpty =
        !rawCell ||
        rawCell === "-" ||
        rawCell === "―" ||
        rawCell === "×" ||
        rawCell === "空席" ||
        rawCell === "通路" ||
        /^(窓側|廊下側)$/.test(rawCell);

      let studentName = "";
      let seatNumber;

      if (!isExplicitEmpty) {
        const cleaned = cleanSpreadsheetCellText(rawCell);
        studentName = cleaned.studentName || rawCell.replace(/\s+/g, " ").trim();
        if (rosterStudents.length > 0 && studentName) {
          studentName = matchRosterNameIfClose(studentName, rosterStudents);
        }
        seatNumber = cleaned.seatNumber;
      }

      const hasName = studentName.length > 0;
      if (hasName) recognizedCount += 1;
      previewRow.push(hasName ? studentName : "");

      slots.push({
        id: `seat-r${r}-c${c}`,
        row: r,
        col: c,
        isEmptyDesk: !hasName,
        seatNumber,
        studentName: hasName ? studentName : "",
      });
    }
    displayMatrix.push(previewRow);
  }

  const preview = renderExcelMatrixPreview(displayMatrix);

  return {
    rows,
    cols,
    slots,
    recognizedCount,
    sheetName: firstSheetName,
    previewUrl: preview.previewUrl,
    width: preview.width,
    height: preview.height,
  };
}
