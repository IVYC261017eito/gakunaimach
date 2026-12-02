import { useState } from "react";
import {
  ArrowRight,
  Building2,
  QrCode,
  RefreshCw,
} from "lucide-react";
import type { SchoolClass, StudentProfile, TermMetricSnapshot } from "../types";

interface SchoolAdminPricingViewProps {
  classes: SchoolClass[];
  allStudents: StudentProfile[];
  growthData: Record<string, TermMetricSnapshot[]>;
  onSelectClass: (classId: string) => void;
  onOpenQr: (classId: string) => void;
}

export function SchoolAdminPricingView({
  classes,
  allStudents,
  growthData,
  onSelectClass,
  onOpenQr,
}: SchoolAdminPricingViewProps) {
  // Interactive Class Transition Simulator state
  const [carryoverHobbies, setCarryoverHobbies] = useState(true);
  const [carryoverIntro, setCarryoverIntro] = useState(false);
  const [transitionExecuted, setTransitionExecuted] = useState(false);

  return (
    <div className="space-y-6">
      {/* 1. Multi-Class School Management Table */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              学校管理コンソール（{classes[0]?.schoolName || "マイスクール"}）
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              複数クラスの登録状況・交流活性化の推移・QRコード発行を学校単位で一元管理します。
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <Building2 className="h-4 w-4 text-blue-600" />
            <span>最大10クラス利用可能 · 現在 <strong className="font-mono-num">{classes.length}</strong>クラス稼働中</span>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-y border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-3 py-2.5 font-medium">クラス</th>
                <th className="px-3 py-2.5 font-medium">担任</th>
                <th className="px-3 py-2.5 font-medium">運用フェーズ</th>
                <th className="px-3 py-2.5 text-right font-medium">登録生徒</th>
                <th className="px-3 py-2.5 text-right font-medium">話せる人がいる率</th>
                <th className="px-3 py-2.5 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {classes.map((cls) => {
                const classStudents = allStudents.filter((s) => s.classId === cls.id);
                const snaps = growthData[cls.id] ?? [];
                const startRate = snaps[0]?.talkableRate ?? 40;
                const endRate = snaps[snaps.length - 1]?.talkableRate ?? 80;
                const delta = endRate - startRate;

                return (
                  <tr key={cls.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-3 font-semibold text-slate-900">{cls.name}</td>
                    <td className="px-3 py-3 text-slate-700">{cls.teacherName}</td>
                    <td className="px-3 py-3 text-slate-600">{cls.termLabel}</td>
                    <td className="px-3 py-3 text-right font-mono-num text-slate-900">
                      {classStudents.length} / {cls.totalStudents}名
                    </td>
                    <td className="px-3 py-3 text-right font-mono-num">
                      <span className="font-semibold text-slate-900">{endRate}%</span>
                      <span className="ml-1.5 text-emerald-700">(+{delta}pt)</span>
                    </td>
                    <td className="px-3 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenQr(cls.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                        >
                          <QrCode className="h-3 w-3" />
                          <span>QR</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectClass(cls.id)}
                          className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                        >
                          <span>開く</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Class Transition / New Year Handover */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2">
              <RefreshCw className="h-4 w-4 text-blue-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                クラス替え引き継ぎ機能（年度更新の継続設計）
              </h3>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              新年度にクラスが変わっても、生徒本人が公開する項目を選び直した上でスムーズに新しいクラスの自己紹介を再開できます。旧クラスの会話やアンケート履歴が新クラスへ自動公開されることはありません。
            </p>
          </div>
          <button
            type="button"
            onClick={() => setTransitionExecuted((v) => !v)}
            className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            {transitionExecuted ? "設定をリセット" : "2027年度 クラス替え準備をプレビュー"}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 md:grid-cols-3">
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-800">1. 生徒本人の引き継ぎ選択</div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={carryoverHobbies}
                onChange={(e) => setCarryoverHobbies(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              <span>登録済みの趣味タグを新クラスへ下書き保存</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={carryoverIntro}
                onChange={(e) => setCarryoverIntro(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              <span>旧クラスの自己紹介文をそのまま引き継ぐ</span>
            </label>
          </div>

          <div className="space-y-1.5 text-xs text-slate-600">
            <div className="font-semibold text-slate-800">2. 非公開保護ポリシー</div>
            <p>・旧クラスの匿名質問箱・アンケート回答は新クラスへ持ち越されません。</p>
            <p>・年度集計レポートのみ学校管理画面に統計値として保存されます。</p>
          </div>

          <div className="space-y-1.5 text-xs text-slate-600">
            <div className="font-semibold text-slate-800">3. プレビュー結果</div>
            {transitionExecuted ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-800">
                <div className="font-semibold">新年度クラス編成の準備完了</div>
                <p className="mt-1">
                  {carryoverHobbies ? "趣味タグのみ下書き保持" : "趣味タグを白紙リセット"}・
                  {carryoverIntro ? "自己紹介文を保持" : "自己紹介文は新規作成"}
                  で新QRコードを発行します。
                </p>
              </div>
            ) : (
              <p className="text-slate-500">
                「プレビュー」を押すと、次年度クラス編成時のデータ引き継ぎルールを確認できます。
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
