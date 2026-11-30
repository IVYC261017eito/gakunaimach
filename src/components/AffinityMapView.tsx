import { useMemo, useState } from "react";
import { ArrowRight, Info, Layers, Users } from "lucide-react";
import { CATEGORY_COLORS, HOBBY_CATEGORIES } from "../data/mockSchoolData";
import type { HobbyCategory, SchoolClass, StudentProfile } from "../types";

interface AffinityMapViewProps {
  schoolClass: SchoolClass;
  students: StudentProfile[];
  onNavigateToAiPlanner: () => void;
}

interface ClusterNode {
  category: HobbyCategory;
  cx: number;
  cy: number;
  members: StudentProfile[];
}

interface BridgeEdge {
  from: HobbyCategory;
  to: HobbyCategory;
  sharedStudents: StudentProfile[];
}

const CLUSTER_POSITIONS: Record<HobbyCategory, { cx: number; cy: number }> = {
  ゲーム: { cx: 210, cy: 135 },
  音楽: { cx: 510, cy: 115 },
  スポーツ: { cx: 740, cy: 230 },
  "イラスト・創作": { cx: 200, cy: 365 },
  "アニメ・読書": { cx: 470, cy: 395 },
  "カフェ・日常": { cx: 720, cy: 380 },
};

export function AffinityMapView({
  schoolClass,
  students,
  onNavigateToAiPlanner,
}: AffinityMapViewProps) {
  const [viewMode, setViewMode] = useState<"map" | "bridges">("map");
  const [selectedCategory, setSelectedCategory] = useState<HobbyCategory>("ゲーム");
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);

  const clusters: ClusterNode[] = useMemo(() => {
    return HOBBY_CATEGORIES.map((category) => ({
      category,
      cx: CLUSTER_POSITIONS[category].cx,
      cy: CLUSTER_POSITIONS[category].cy,
      members: students.filter((s) => s.hobbies.some((h) => h.category === category)),
    }));
  }, [students]);

  // Cross-hobby bridges: students who belong to BOTH category A and category B
  const bridges: BridgeEdge[] = useMemo(() => {
    const result: BridgeEdge[] = [];
    for (let i = 0; i < HOBBY_CATEGORIES.length; i++) {
      for (let j = i + 1; j < HOBBY_CATEGORIES.length; j++) {
        const catA = HOBBY_CATEGORIES[i];
        const catB = HOBBY_CATEGORIES[j];
        const sharedStudents = students.filter(
          (s) =>
            s.hobbies.some((h) => h.category === catA) &&
            s.hobbies.some((h) => h.category === catB)
        );
        if (sharedStudents.length > 0) {
          result.push({ from: catA, to: catB, sharedStudents });
        }
      }
    }
    return result.sort((a, b) => b.sharedStudents.length - a.sharedStudents.length);
  }, [students]);

  const activeCluster = clusters.find((c) => c.category === selectedCategory) ?? clusters[0];
  const selectedStudent = students.find((s) => s.id === selectedStudentId) ?? null;

  const relatedBridges = useMemo(
    () =>
      bridges.filter(
        (b) => b.from === selectedCategory || b.to === selectedCategory
      ),
    [bridges, selectedCategory]
  );

  return (
    <div className="space-y-6">
      {/* Header & Ethical Principle Notice */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {schoolClass.name} クラス相性マップ（興味・関心クラスタ）
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              クラス全体の趣味のまとまりと、異なるグループをつなぐ共通点（ブリッジ）を可視化します。
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setViewMode("map")}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === "map" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                全体マップ
              </button>
              <button
                type="button"
                onClick={() => setViewMode("bridges")}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === "bridges" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                異趣味ブリッジ強調
              </button>
            </div>
            <button
              type="button"
              onClick={onNavigateToAiPlanner}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
            >
              <span>この傾向でAI企画をつくる</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2.5 border-t border-slate-100 pt-3.5 text-xs text-slate-600">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
          <span>
            プライバシー設計：個人間の交友関係を監視したり「誰と仲が良い／悪い」を判定・ランキングする機能ではありません。先生と生徒が次の交流企画や共通トピックを見つけるための全体マップです。
          </span>
        </div>
      </section>

      {/* Main Split: Interactive SVG Map (Left) + Cluster/Bridge Inspector (Right) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="text-xs font-medium text-slate-500">
              クラスタをクリックして詳細と橋渡しメンバーを確認できます
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span>登録生徒 <strong className="font-mono-num text-slate-800">{students.length}</strong>名</span>
              <span aria-hidden="true">·</span>
              <span>異趣味ブリッジ <strong className="font-mono-num text-slate-800">{bridges.length}</strong>本</span>
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-100 bg-slate-50/70">
            <svg
              viewBox="0 0 920 500"
              className="h-auto w-full select-none"
              role="img"
              aria-label={`${schoolClass.name} クラス相性マップ`}
            >
              {/* Subtle coordinate grid */}
              <defs>
                <pattern id="affinity-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                  <path
                    d="M 40 0 L 0 0 0 40"
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth="0.6"
                  />
                </pattern>
              </defs>
              <rect width="920" height="500" fill="url(#affinity-grid)" />

              {/* Cross-hobby bridge edges */}
              {bridges.map((edge) => {
                const posA = CLUSTER_POSITIONS[edge.from];
                const posB = CLUSTER_POSITIONS[edge.to];
                const touchesSelected =
                  edge.from === selectedCategory || edge.to === selectedCategory;
                const opacity =
                  viewMode === "bridges"
                    ? touchesSelected
                      ? 0.9
                      : 0.45
                    : touchesSelected
                    ? 0.7
                    : 0.2;
                const strokeWidth = Math.min(6, 1.5 + edge.sharedStudents.length * 1.1);
                const midX = (posA.cx + posB.cx) / 2;
                const midY = (posA.cy + posB.cy) / 2;

                return (
                  <g key={`${edge.from}-${edge.to}`}>
                    <line
                      x1={posA.cx}
                      y1={posA.cy}
                      x2={posB.cx}
                      y2={posB.cy}
                      stroke={touchesSelected ? "#2563EB" : "#64748B"}
                      strokeWidth={strokeWidth}
                      strokeOpacity={opacity}
                      strokeDasharray={viewMode === "bridges" ? undefined : "5 4"}
                    />
                    {(viewMode === "bridges" || touchesSelected) && (
                      <g transform={`translate(${midX}, ${midY})`}>
                        <rect
                          x="-18"
                          y="-10"
                          width="36"
                          height="20"
                          rx="4"
                          fill="#FFFFFF"
                          stroke={touchesSelected ? "#2563EB" : "#CBD5E1"}
                          strokeWidth="1"
                        />
                        <text
                          textAnchor="middle"
                          dominantBaseline="central"
                          fontSize="11"
                          fontWeight="600"
                          fill={touchesSelected ? "#1D4ED8" : "#475569"}
                        >
                          {edge.sharedStudents.length}名
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Cluster Bubbles & Student Satellite Nodes */}
              {clusters.map((cluster) => {
                const color = CATEGORY_COLORS[cluster.category].hex;
                const isSelected = cluster.category === selectedCategory;
                const radius = Math.max(44, 34 + cluster.members.length * 4);

                return (
                  <g
                    key={cluster.category}
                    className="cursor-pointer"
                    onClick={() => {
                      setSelectedCategory(cluster.category);
                      setSelectedStudentId(null);
                    }}
                  >
                    {/* Outer halo for active cluster */}
                    {isSelected && (
                      <circle
                        cx={cluster.cx}
                        cy={cluster.cy}
                        r={radius + 10}
                        fill="none"
                        stroke={color}
                        strokeWidth="2"
                        strokeOpacity="0.45"
                      />
                    )}
                    <circle
                      cx={cluster.cx}
                      cy={cluster.cy}
                      r={radius}
                      fill="#FFFFFF"
                      stroke={color}
                      strokeWidth={isSelected ? 2.5 : 1.5}
                    />
                    <circle
                      cx={cluster.cx}
                      cy={cluster.cy}
                      r={radius - 4}
                      fill={color}
                      fillOpacity={isSelected ? 0.1 : 0.05}
                    />

                    {/* Student nodes orbiting around the cluster perimeter */}
                    {cluster.members.slice(0, 10).map((member, idx) => {
                      const total = Math.min(cluster.members.length, 10);
                      const angle = (idx / total) * Math.PI * 2 - Math.PI / 2;
                      const orbitR = radius + 20;
                      const nx = cluster.cx + Math.cos(angle) * orbitR;
                      const ny = cluster.cy + Math.sin(angle) * orbitR;
                      const isStudentSelected = selectedStudentId === member.id;

                      return (
                        <g
                          key={`${cluster.category}-${member.id}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedCategory(cluster.category);
                            setSelectedStudentId(member.id);
                          }}
                        >
                          <circle
                            cx={nx}
                            cy={ny}
                            r={isStudentSelected ? 14 : 11}
                            fill={isStudentSelected ? "#0F172A" : "#FFFFFF"}
                            stroke={isStudentSelected ? "#0F172A" : color}
                            strokeWidth="1.5"
                          />
                          <text
                            x={nx}
                            y={ny}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fontSize="9"
                            fontWeight="600"
                            fill={isStudentSelected ? "#FFFFFF" : "#1E293B"}
                          >
                            {member.initials}
                          </text>
                        </g>
                      );
                    })}

                    <text
                      x={cluster.cx}
                      y={cluster.cy - 6}
                      textAnchor="middle"
                      fontSize="13"
                      fontWeight="700"
                      fill="#0F172A"
                    >
                      {cluster.category}
                    </text>
                    <text
                      x={cluster.cx}
                      y={cluster.cy + 13}
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight="600"
                      fill={color}
                    >
                      {cluster.members.length}名
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </section>

        {/* Right Inspector Panel */}
        <aside className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4">
          <div className="border-b border-slate-200 pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers
                  className="h-4 w-4"
                  style={{ color: CATEGORY_COLORS[activeCluster.category].hex }}
                />
                <h3 className="text-sm font-semibold text-slate-900">
                  {activeCluster.category} グループ
                </h3>
              </div>
              <span className="font-mono-num text-xs font-semibold text-slate-700">
                {activeCluster.members.length}名
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              他の趣味ジャンルにも関心を持つメンバーが橋渡し役になります。
            </p>
          </div>

          {selectedStudent ? (
            <div className="space-y-3 border-b border-slate-200 pb-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-lg text-xs font-semibold ${selectedStudent.avatarTone}`}
                  >
                    {selectedStudent.initials}
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{selectedStudent.name}</div>
                    <div className="text-xs text-slate-500">出席番号 {selectedStudent.seatNumber}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedStudentId(null)}
                  className="text-xs font-medium text-blue-600 hover:underline"
                >
                  クラスタ一覧へ
                </button>
              </div>
              <p className="text-xs leading-relaxed text-slate-700">{selectedStudent.intro}</p>
              <div className="space-y-1 text-xs">
                <div className="font-medium text-slate-500">登録している趣味（複数クラスタ横断）</div>
                {selectedStudent.hobbies.map((h, i) => (
                  <div key={i} className="text-slate-800">
                    <span className={`font-medium ${CATEGORY_COLORS[h.category].textClass}`}>
                      {h.category}
                    </span>
                    <span className="mx-1.5 text-slate-300">/</span>
                    <span>{h.label}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2 border-b border-slate-200 pb-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <Users className="h-3.5 w-3.5 text-slate-500" />
                <span>参加メンバー</span>
              </div>
              {activeCluster.members.length === 0 ? (
                <p className="text-xs text-slate-500">このカテゴリの登録者はまだいません。</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {activeCluster.members.map((m) => (
                    <li key={m.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedStudentId(m.id)}
                        className="flex w-full items-center justify-between py-2 text-left text-xs transition-colors hover:bg-slate-50"
                      >
                        <span className="font-medium text-slate-900">{m.name}</span>
                        <span className="truncate pl-3 text-slate-500">
                          {m.hobbies
                            .filter((h) => h.category === activeCluster.category)
                            .map((h) => h.label)
                            .join("・")}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Cross-Hobby Bridges list */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-700">
              他グループとのつながり（異趣味ブリッジ）
            </div>
            {relatedBridges.length === 0 ? (
              <p className="text-xs text-slate-500">他カテゴリとの重複メンバーはまだいません。</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {relatedBridges.map((bridge) => {
                  const other = bridge.from === selectedCategory ? bridge.to : bridge.from;
                  return (
                    <li key={`${bridge.from}-${bridge.to}`} className="py-2 text-xs">
                      <div className="flex items-center justify-between font-medium text-slate-800">
                        <span>
                          {selectedCategory} × {other}
                        </span>
                        <span className="font-mono-num text-blue-600">
                          {bridge.sharedStudents.length}名が両方に所属
                        </span>
                      </div>
                      <div className="mt-1 text-slate-500">
                        橋渡し候補: {bridge.sharedStudents.map((s) => s.name).join("・")}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
