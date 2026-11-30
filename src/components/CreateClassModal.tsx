import { useState } from "react";
import { Plus, X } from "lucide-react";

interface CreateClassModalProps {
  open: boolean;
  onClose: () => void;
  defaultSchoolName: string;
  defaultTeacherName: string;
  onCreateClass: (payload: {
    schoolName: string;
    name: string;
    teacherName: string;
    totalStudents: number;
  }) => void;
}

export function CreateClassModal({
  open,
  onClose,
  defaultSchoolName,
  defaultTeacherName,
  onCreateClass,
}: CreateClassModalProps) {
  const [schoolName, setSchoolName] = useState(defaultSchoolName);
  const [name, setName] = useState("");
  const [teacherName, setTeacherName] = useState(defaultTeacherName);
  const [totalStudents, setTotalStudents] = useState(32);
  const [error, setError] = useState("");

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("クラス名を入力してください（例: 1年B組）。");
      return;
    }
    onCreateClass({
      schoolName: schoolName.trim() || defaultSchoolName,
      name: name.trim(),
      teacherName: teacherName.trim() || defaultTeacherName,
      totalStudents: Math.max(5, Math.min(60, Number(totalStudents) || 32)),
    });
    setName("");
    setError("");
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-class-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="create-class-title" className="text-base font-semibold text-slate-900">
            新しいクラスを作成
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
            aria-label="閉じる"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="cc-school" className="block text-xs font-medium text-slate-700">
              学校名
            </label>
            <input
              id="cc-school"
              type="text"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="cc-name" className="block text-xs font-medium text-slate-700">
              クラス名
            </label>
            <input
              id="cc-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例: 1年B組"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cc-teacher" className="block text-xs font-medium text-slate-700">
                担任名
              </label>
              <input
                id="cc-teacher"
                type="text"
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="cc-total" className="block text-xs font-medium text-slate-700">
                予定人数
              </label>
              <input
                id="cc-total"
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

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            キャンセル
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>作成する</span>
          </button>
        </div>
      </form>
    </div>
  );
}
