import { useState } from "react";
import { Check, CreditCard, ShieldCheck } from "lucide-react";

type PlanId = "FREE" | "CLASS" | "SCHOOL";

const PLANS: Array<{
  id: PlanId;
  audience: string;
  name: string;
  price: string;
  unit: string;
  description: string;
  items: string[];
}> = [
  {
    id: "FREE",
    audience: "試験導入・体験利用向け",
    name: "FREE プラン",
    price: "¥0",
    unit: "1クラス限定 / 40名まで",
    description: "まずは1クラスで座席表・出席確認・基本的な趣味マッチングを体験できます。",
    items: [
      "座席表・出席確認の基本機能",
      "自己紹介プロフィール登録（趣味は任意）",
      "基本的な趣味マッチング・ランダムお題",
      "QRコード参加体験",
    ],
  },
  {
    id: "CLASS",
    audience: "担任の先生・単クラス向け（おすすめ）",
    name: "CLASS プラン",
    price: "¥9,800",
    unit: "1クラス・年間 / 40名まで",
    description: "1クラスの学級経営に必要なAI企画提案・アンケート・成長振り返りを網羅します。",
    items: [
      "趣味マッチング＋クラス相性マップ",
      "AI交流イベント提案（LHR・SHR）",
      "先生と生徒の安全な交流スペース・自由アンケート",
      "新学期 vs 学期末の成長振り返り",
    ],
  },
  {
    id: "SCHOOL",
    audience: "中学校・高校 全体導入向け",
    name: "SCHOOL プラン",
    price: "¥79,800",
    unit: "1学校・年間 / 最大10クラス想定",
    description: "学校全体での複数クラス運用・年度更新時のクラス替え引き継ぎに対応します。",
    items: [
      "全クラスの管理画面・利用レポート",
      "全クラスでAI交流企画提案を利用可能",
      "年度更新・クラス替え引き継ぎ機能",
      "請求書払い・銀行振込・導入サポート",
    ],
  },
];

const COMPETITORS = [
  {
    name: "tetoru（テトル）",
    price: "基本無料（0円）",
    billingUnit: "学校単位",
    purpose: "学校と保護者の連絡・欠席連絡",
  },
  {
    name: "マチコミ",
    price: "月額 5,200円〜",
    billingUnit: "学校・人数",
    purpose: "保護者連絡網・アンケート・施設管理",
  },
  {
    name: "MetaMoJi ClassRoom 3",
    price: "年額 4,800円 / 端末",
    billingUnit: "1端末あたり",
    purpose: "授業での協働学習・タブレット学習支援",
  },
  {
    name: "Pholly（フォリー）",
    price: "月額 20,000円〜",
    billingUnit: "利用ID数",
    purpose: "LMS・課題・ファイル共有・教員チャット",
  },
  {
    name: "HOBBY LINK（本サービス）",
    price: "年額 9,800円〜 / 79,800円",
    billingUnit: "クラス / 学校（年度）",
    purpose: "クラスの人間関係づくり・趣味マッチング・交流運営",
  },
];

const PAYMENT_METHODS = [
  {
    method: "請求書払い（学校・教育委員会）",
    rating: "◎ 推奨",
    note: "学校の経理・稟議処理にそのまま対応可能",
  },
  {
    method: "銀行振込",
    rating: "◎ 推奨",
    note: "年間契約の学校予算・PTA会計からの振込に対応",
  },
  {
    method: "クレジットカード",
    rating: "○ 対応",
    note: "少額の単クラス契約・オンライン申込に便利",
  },
  {
    method: "生徒から個別徴収",
    rating: "× 非採用",
    note: "保護者同意や未払い管理の負担を防ぎ導入障壁をゼロに",
  },
];

export function PlansBillingView() {
  const [selectedPlan, setSelectedPlan] = useState<PlanId>("CLASS");
  const activePlan = PLANS.find((p) => p.id === selectedPlan) ?? PLANS[1];

  return (
    <div className="space-y-6">
      {/* B2B Pricing Tiers */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-blue-600" />
              <h2 className="text-base font-semibold text-slate-900">
                サービス料金プラン（B2B年間契約）
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              「自己紹介イベント1回きり」ではなく、年間を通じたクラスコミュニティ支援として学校・クラス単位の年間契約を採用しています。生徒への広告表示・有料課金・情報販売は一切行いません。
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {PLANS.map((plan) => {
            const isSelected = selectedPlan === plan.id;
            return (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-xl border p-5 transition-colors ${
                  isSelected
                    ? "border-blue-600 bg-blue-50/20"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div>
                  <div className="text-xs font-medium text-blue-700">{plan.audience}</div>
                  <h3 className="mt-1 text-base font-semibold text-slate-900">{plan.name}</h3>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="font-mono-num text-2xl font-bold text-slate-900">
                      {plan.price}
                    </span>
                    <span className="text-xs text-slate-500">{plan.unit}</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">
                    {plan.description}
                  </p>
                  <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-700">
                    {plan.items.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedPlan(plan.id)}
                  className={`mt-5 w-full rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
                    isSelected
                      ? "bg-blue-600 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {isSelected ? "現在表示中のプラン" : "このプランの詳細を選択"}
                </button>
              </div>
            );
          })}
        </div>

        <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-xs text-slate-700">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="font-semibold text-slate-900">
                選択中のプラン: {activePlan.name}（{activePlan.price} · {activePlan.unit}）
              </span>
              <p className="mt-0.5 text-slate-600">{activePlan.description}</p>
            </div>
            <span className="font-medium text-blue-700 whitespace-nowrap shrink-0">
              生徒・保護者の個別課金なし
            </span>
          </div>
        </div>
      </section>

      {/* Competitor Benchmark & B2B Payment Methods */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <h3 className="text-sm font-semibold text-slate-900">
            国内の教育・学校向けサービスとの料金・役割比較
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            連絡網やLMSを置き換えるのではなく、「クラスの人間関係づくり」を補完する専門ポジションです。
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-y border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-3 py-2 font-medium">サービス</th>
                  <th className="px-3 py-2 font-medium">公開料金目安</th>
                  <th className="px-3 py-2 font-medium">主な課金単位</th>
                  <th className="px-3 py-2 font-medium">中心となる価値</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {COMPETITORS.map((row) => {
                  const isSelf = row.name.includes("HOBBY LINK");
                  return (
                    <tr key={row.name} className={isSelf ? "bg-blue-50/40 font-medium" : ""}>
                      <td className="px-3 py-2.5 text-slate-900">{row.name}</td>
                      <td className="px-3 py-2.5 font-mono-num text-slate-800">{row.price}</td>
                      <td className="px-3 py-2.5 text-slate-600">{row.billingUnit}</td>
                      <td className="px-3 py-2.5 text-slate-600">{row.purpose}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <h3 className="text-sm font-semibold text-slate-900">お支払い方法・集金設計</h3>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            学校・教育委員会が利用料を負担し、教師・生徒は無料で使えるBtoB型を推奨します。
          </p>
          <div className="mt-3 divide-y divide-slate-100">
            {PAYMENT_METHODS.map((pm) => (
              <div key={pm.method} className="py-2.5 text-xs">
                <div className="flex items-center justify-between font-medium text-slate-900">
                  <span>{pm.method}</span>
                  <span
                    className={
                      pm.rating.startsWith("◎")
                        ? "text-emerald-700"
                        : pm.rating.startsWith("○")
                        ? "text-blue-700"
                        : "text-rose-700"
                    }
                  >
                    {pm.rating}
                  </span>
                </div>
                <p className="mt-0.5 text-slate-500">{pm.note}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
