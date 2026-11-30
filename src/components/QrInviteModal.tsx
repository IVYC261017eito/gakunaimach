import { useState } from "react";
import { Check, Copy, QrCode, ShieldCheck, X } from "lucide-react";
import type { SchoolClass } from "../types";

interface QrInviteModalProps {
  open: boolean;
  onClose: () => void;
  schoolClass: SchoolClass;
}

// Deterministic decorative matrix pattern representing a classroom QR invite
const QR_PATTERN = [
  "11111110101101111111",
  "10000010011001000001",
  "10111010110101011101",
  "10111010001101011101",
  "10111010101001011101",
  "10000010110101000001",
  "11111110101011111111",
  "00000000110100000000",
  "10110111001011010110",
  "01011001110100101101",
  "11001110101101101010",
  "00110101010011010101",
  "00000000101101001011",
  "11111110110010110100",
  "10000010011011001010",
  "10111010100100110111",
  "10111010111010101001",
  "10111010010101011010",
  "10000010101100100101",
  "11111110010110111011",
];

export function QrInviteModal({ open, onClose, schoolClass }: QrInviteModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const joinUrl = `https://hobbylink.school/join/${schoolClass.inviteCode}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${schoolClass.inviteCode} (${joinUrl})`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="qr-modal-title" className="text-base font-semibold text-slate-900">
              クラスQRコードで参加案内
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {schoolClass.schoolName} · {schoolClass.name} · {schoolClass.teacherName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
            aria-label="閉じる"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
            <div className="shrink-0 rounded-lg border border-slate-200 bg-white p-3">
              <svg
                viewBox="0 0 20 20"
                className="h-36 w-36 text-slate-900"
                role="img"
                aria-label={`${schoolClass.name} 参加用QRコード`}
              >
                <rect width="20" height="20" fill="#ffffff" />
                {QR_PATTERN.map((row, rIdx) =>
                  row.split("").map((cell, cIdx) =>
                    cell === "1" ? (
                      <rect
                        key={`${rIdx}-${cIdx}`}
                        x={cIdx}
                        y={rIdx}
                        width="1"
                        height="1"
                        fill="currentColor"
                      />
                    ) : null
                  )
                )}
              </svg>
            </div>

            <div className="flex-1 space-y-4">
              <div>
                <div className="text-xs font-medium text-slate-500">クラス参加コード</div>
                <div className="mt-1 flex items-center gap-2">
                  <code className="font-mono-num rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-base font-semibold tracking-wider text-slate-900">
                    {schoolClass.inviteCode}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span>コピー済み</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>コピー</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-200 pt-3 text-xs leading-relaxed text-slate-600">
                <div className="flex items-start gap-2">
                  <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                  <span>
                    黒板や配布プリントにこのQRコードを提示するだけで、生徒はスマホ・タブレットからそのまま参加できます。
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    個人のLINE IDや電話番号の交換・課金登録は一切不要。学校契約のため生徒・教師は無料で安心して利用できます。
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
}
