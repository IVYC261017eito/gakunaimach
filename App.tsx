import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  Compass,
  CreditCard,
  LayoutGrid,
  Lock,
  Menu,
  MessageSquareHeart,
  Network,
  Plus,
  QrCode,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { AddClassmateModal } from "./components/AddClassmateModal";
import { AffinityMapView } from "./components/AffinityMapView";
import { AiEventPlannerView } from "./components/AiEventPlannerView";
import { CreateClassModal } from "./components/CreateClassModal";
import { GrowthTrackerView } from "./components/GrowthTrackerView";
import { HobbyMatchingView } from "./components/HobbyMatchingView";
import {
  OnboardingAuthScreen,
  type AuthSessionResult,
} from "./components/OnboardingAuthScreen";
import { PlansBillingView } from "./components/PlansBillingView";
import { ProfileEditorModal } from "./components/ProfileEditorModal";
import { QrInviteModal } from "./components/QrInviteModal";
import { SchoolAdminPricingView } from "./components/SchoolAdminPricingView";
import { SeatingAttendanceView } from "./components/SeatingAttendanceView";
import { TeacherSpaceView } from "./components/TeacherSpaceView";
import { INITIAL_STUDENTS } from "./data/mockSchoolData";
import { apiFetch, appendStaticChatMessage, isStaticHostMode } from "./utils/apiFetch";
import { safeReadJson } from "./utils/safeFetchJson";
import type {
  ActiveChatUser,
  AiEventProposal,
  AnonymousQuestion,
  AttendanceRecord,
  ChatChannel,
  ChatMessage,
  ClassPoll,
  ClassSeatingChart,
  HobbyCategory,
  HobbyMatchingGroup,
  LockedAccount,
  SchoolClass,
  SeatSlot,
  StudentProfile,
  TeacherAnnouncement,
  TermMetricSnapshot,
  WorkspaceTab,
} from "./types";

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  sublabel: string;
  icon: typeof Users;
}> = [
  { id: "seating", label: "出席確認", sublabel: "座席表・登校チェック", icon: LayoutGrid },
  { id: "matching", label: "趣味マッチング", sublabel: "グループ作成・チャット・交流", icon: Users },
  { id: "affinity", label: "クラス相性マップ", sublabel: "趣味クラスタ・ブリッジ", icon: Network },
  { id: "ai-planner", label: "AI交流企画", sublabel: "LHR・学級活動の提案", icon: Sparkles },
  { id: "teacher-space", label: "先生と交流スペース", sublabel: "お知らせ・アンケート・質問箱", icon: MessageSquareHeart },
  { id: "growth", label: "成長記録・振り返り", sublabel: "新学期と学期末の比較", icon: TrendingUp },
  { id: "plans", label: "プラン・お支払い", sublabel: "料金プラン・サービス比較", icon: CreditCard },
  { id: "school-admin", label: "学校管理", sublabel: "クラス一覧・クラス替え", icon: Building2 },
];

function createDefaultGrowthSnapshots(): TermMetricSnapshot[] {
  return [
    { term: "新学期 (4月)", talkableRate: 0, sharedHobbyRate: 0, comfortRate: 0, respondentCount: 0 },
    { term: "中間 (7月)", talkableRate: 0, sharedHobbyRate: 0, comfortRate: 0, respondentCount: 0 },
    { term: "学期末 (現在)", talkableRate: 0, sharedHobbyRate: 0, comfortRate: 0, respondentCount: 0 },
  ];
}

function generate4DigitCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("seating");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Locked session account, in-memory Bearer token & server-synced classes
  const [checkingSession, setCheckingSession] = useState(true);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [loggedInAccount, setLoggedInAccount] = useState<LockedAccount | null>(null);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>("");

  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [hobbyGroups, setHobbyGroups] = useState<HobbyMatchingGroup[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [activeChatUsers, setActiveChatUsers] = useState<ActiveChatUser[]>([]);
  const [wsStatus, setWsStatus] = useState<"connected" | "connecting" | "disconnected">("disconnected");

  const [announcements, setAnnouncements] = useState<TeacherAnnouncement[]>([]);
  const [questions, setQuestions] = useState<AnonymousQuestion[]>([]);
  const [polls, setPolls] = useState<ClassPoll[]>([]);
  const [adoptedEvents, setAdoptedEvents] = useState<AiEventProposal[]>([]);
  const [growthData, setGrowthData] = useState<Record<string, TermMetricSnapshot[]>>({});
  const [attendanceMap, setAttendanceMap] = useState<Record<string, AttendanceRecord>>({});
  const [classroomCodes, setClassroomCodes] = useState<Record<string, string>>({});
  const [seatingCharts, setSeatingCharts] = useState<Record<string, ClassSeatingChart | null>>({});

  // Modals
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrClassId, setQrClassId] = useState<string>("");
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [createClassModalOpen, setCreateClassModalOpen] = useState(false);
  const [addClassmateModalOpen, setAddClassmateModalOpen] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);

  const activeClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) ?? classes[0],
    [classes, selectedClassId]
  );

  // Fetch class students, polls & chat history when switching active class
  const syncClassState = useCallback(async (classId: string, token?: string | null) => {
    try {
      const res = await apiFetch(`/api/classes/${encodeURIComponent(classId)}/state`, {
        credentials: "same-origin",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!res.ok) return;
      const data = await safeReadJson<{
        students?: StudentProfile[];
        chatMessages?: ChatMessage[];
        hobbyGroups?: HobbyMatchingGroup[];
        polls?: ClassPoll[];
        seatingChart?: ClassSeatingChart | null;
        attendanceMap?: Record<string, AttendanceRecord>;
        classroomCode?: string;
      }>(res);
      if (Array.isArray(data.students)) {
        setStudents((prev) => {
          const other = prev.filter((s) => s.classId !== classId);
          return [...other, ...data.students!];
        });
      }
      if (Array.isArray(data.chatMessages)) {
        setChatMessages((prev) => {
          const other = prev.filter((m) => m.classId !== classId);
          return [...other, ...data.chatMessages!];
        });
      }
      if (Array.isArray(data.hobbyGroups)) {
        setHobbyGroups((prev) => {
          const other = prev.filter((g) => g.classId !== classId);
          return [...other, ...data.hobbyGroups!];
        });
      }
      if (Array.isArray(data.polls)) {
        setPolls((prev) => {
          const other = prev.filter((p) => p.classId !== classId);
          return [...other, ...data.polls!];
        });
      }
      if (data.seatingChart !== undefined) {
        setSeatingCharts((prev) => ({ ...prev, [classId]: data.seatingChart ?? null }));
      }
      if (data.attendanceMap && typeof data.attendanceMap === "object") {
        setAttendanceMap(data.attendanceMap);
      }
      if (data.classroomCode) {
        setClassroomCodes((prev) => ({ ...prev, [classId]: data.classroomCode! }));
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    if (!loggedInAccount || !activeClass?.id) return;
    syncClassState(activeClass.id, authToken);
  }, [loggedInAccount, activeClass?.id, authToken, syncClassState]);

  // Real-time WebSocket connection scoped to loggedInAccount + activeClass (or browser storage sync in static mode)
  useEffect(() => {
    if (!loggedInAccount || !activeClass?.id) return;

    if (isStaticHostMode()) {
      setWsStatus("connected");
      setActiveChatUsers([
        {
          accountId: loggedInAccount.id,
          name: loggedInAccount.name,
          role: loggedInAccount.role,
        },
      ]);
      const handleStorage = (event: StorageEvent) => {
        if (event.key === "hobby_link_static_store_v1") {
          syncClassState(activeClass.id, authToken);
        }
      };
      window.addEventListener("storage", handleStorage);
      return () => {
        window.removeEventListener("storage", handleStorage);
      };
    }

    let cancelled = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (cancelled) return;
      setWsStatus("connecting");
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) {
          ws.close();
          return;
        }
        setWsStatus("connected");
        ws.send(
          JSON.stringify({
            type: "join",
            classId: activeClass.id,
            accountId: loggedInAccount.id,
            name: loggedInAccount.name,
            role: loggedInAccount.role,
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(String(event.data)) as {
            type: string;
            classId?: string;
            messages?: ChatMessage[];
            activeUsers?: ActiveChatUser[];
            message?: ChatMessage;
            schoolClass?: SchoolClass;
            student?: StudentProfile;
            group?: HobbyMatchingGroup;
            poll?: ClassPoll;
            pollId?: string;
            seatingChart?: ClassSeatingChart | null;
            seatKey?: string;
            record?: AttendanceRecord;
            classroomCode?: string;
          };

          if (payload.type === "init") {
            if (Array.isArray(payload.messages)) {
              setChatMessages((prev) => {
                const other = prev.filter((m) => m.classId !== activeClass.id);
                return [...other, ...payload.messages!];
              });
            }
            if (Array.isArray(payload.activeUsers)) {
              setActiveChatUsers(payload.activeUsers);
            }
            return;
          }

          if (payload.type === "presence" && Array.isArray(payload.activeUsers)) {
            setActiveChatUsers(payload.activeUsers);
            return;
          }

          if (payload.type === "chat:message" && payload.message) {
            const incoming = payload.message;
            setChatMessages((prev) =>
              prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
            );
            return;
          }

          if (payload.type === "class:created" && payload.schoolClass) {
            const created = payload.schoolClass;
            setClasses((prev) =>
              prev.some((c) => c.id === created.id) ? prev : [...prev, created]
            );
            return;
          }

          if (payload.type === "student:joined" && payload.student) {
            const joined = payload.student;
            setStudents((prev) =>
              prev.some((s) => s.id === joined.id) ? prev : [...prev, joined]
            );
            return;
          }

          if (payload.type === "student:updated" && payload.student) {
            const updated = payload.student;
            setStudents((prev) =>
              prev.map((s) => (s.id === updated.id ? updated : s))
            );
            return;
          }

          if (payload.type === "hobby-group:created" && payload.group) {
            const created = payload.group;
            setHobbyGroups((prev) =>
              prev.some((g) => g.id === created.id) ? prev : [created, ...prev]
            );
            return;
          }

          if (payload.type === "hobby-group:updated" && payload.group) {
            const updated = payload.group;
            setHobbyGroups((prev) =>
              prev.map((g) => (g.id === updated.id ? updated : g))
            );
            return;
          }

          if (payload.type === "poll:created" && payload.poll) {
            const created = payload.poll;
            setPolls((prev) =>
              prev.some((p) => p.id === created.id) ? prev : [created, ...prev]
            );
            return;
          }

          if (payload.type === "poll:updated" && payload.poll) {
            const updated = payload.poll;
            setPolls((prev) =>
              prev.map((p) =>
                p.id === updated.id
                  ? { ...updated, votedOptionId: p.votedOptionId }
                  : p
              )
            );
            return;
          }

          if (payload.type === "poll:deleted" && payload.pollId) {
            setPolls((prev) => prev.filter((p) => p.id !== payload.pollId));
            return;
          }

          if (payload.type === "seating:updated" && payload.classId) {
            setSeatingCharts((prev) => ({
              ...prev,
              [payload.classId!]: payload.seatingChart ?? null,
            }));
            return;
          }

          if (payload.type === "attendance:updated" && payload.seatKey && payload.record) {
            setAttendanceMap((prev) => ({
              ...prev,
              [payload.seatKey!]: payload.record!,
            }));
            return;
          }

          if (payload.type === "code:updated" && payload.classId && payload.classroomCode) {
            setClassroomCodes((prev) => ({
              ...prev,
              [payload.classId!]: payload.classroomCode!,
            }));
          }
        } catch {
          // Ignore malformed payloads
        }
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        if (cancelled) return;
        setWsStatus("disconnected");
        reconnectTimer = window.setTimeout(connect, 2000);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [loggedInAccount, activeClass?.id, authToken, syncClassState]);

  const handleAuthenticated = useCallback((session: AuthSessionResult) => {
    setAuthToken(session.token);
    setClasses(session.allClasses.length > 0 ? session.allClasses : [session.schoolClass]);
    setSelectedClassId(session.schoolClass.id);
    setQrClassId(session.schoolClass.id);
    setClassroomCodes((prev) => ({
      ...prev,
      [session.schoolClass.id]: prev[session.schoolClass.id] ?? generate4DigitCode(),
    }));
    setSeatingCharts((prev) => ({
      ...prev,
      [session.schoolClass.id]: prev[session.schoolClass.id] ?? null,
    }));
    setGrowthData((prev) => ({
      ...prev,
      [session.schoolClass.id]: prev[session.schoolClass.id] ?? createDefaultGrowthSnapshots(),
    }));
    if (session.studentProfile) {
      setStudents((prev) =>
        prev.some((s) => s.id === session.studentProfile!.id)
          ? prev
          : [...prev, session.studentProfile!]
      );
    }
    setLoggedInAccount(session.account);
    setActiveTab("seating");
  }, []);

  // Automatically restore session from HttpOnly cookie after initial account creation (no re-login needed)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiFetch("/api/auth/session", { credentials: "same-origin" });
        if (!res.ok) return;
        const data = await safeReadJson<
          { authenticated?: boolean } & Partial<AuthSessionResult>
        >(res);
        if (active && data.authenticated && data.account && data.schoolClass && data.token) {
          handleAuthenticated({
            token: data.token,
            account: data.account,
            schoolClass: data.schoolClass,
            allClasses: Array.isArray(data.allClasses) ? data.allClasses : [data.schoolClass],
            studentProfile: data.studentProfile,
          });
        }
      } catch {
        // Fallback to onboarding screen
      } finally {
        if (active) setCheckingSession(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [handleAuthenticated]);

  // Teacher-only additional class creation
  const handleCreateClass = async (payload: {
    schoolName: string;
    name: string;
    teacherName: string;
    totalStudents: number;
  }) => {
    if (loggedInAccount?.role !== "teacher") return;
    try {
      const res = await apiFetch("/api/classes", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          schoolName: payload.schoolName,
          name: payload.name,
          teacherName: payload.teacherName,
          totalStudents: payload.totalStudents,
        }),
      });
      const data = await safeReadJson<{ schoolClass?: SchoolClass }>(res);
      if (!res.ok || !data.schoolClass) return;
      const newClass = data.schoolClass;

      setClasses((prev) =>
        prev.some((c) => c.id === newClass.id) ? prev : [...prev, newClass]
      );
      setSelectedClassId(newClass.id);
      setClassroomCodes((prev) => ({ ...prev, [newClass.id]: generate4DigitCode() }));
      setSeatingCharts((prev) => ({ ...prev, [newClass.id]: null }));
      setGrowthData((prev) => ({ ...prev, [newClass.id]: createDefaultGrowthSnapshots() }));
    } catch {
      // Ignore transient failure
    }
  };

  const handleSendChatMessage = (channel: ChatChannel, body: string): boolean => {
    if (!loggedInAccount || !activeClass) return false;
    const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    if (isStaticHostMode()) {
      const now = new Date();
      const created: ChatMessage = {
        id,
        classId: activeClass.id,
        channel,
        senderId: loggedInAccount.id,
        senderName: loggedInAccount.name,
        senderRole: loggedInAccount.role,
        body,
        createdAt: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
      };
      appendStaticChatMessage(created);
      setChatMessages((prev) =>
        prev.some((m) => m.id === created.id) ? prev : [...prev, created]
      );
      return true;
    }

    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    ws.send(
      JSON.stringify({
        type: "chat:send",
        id,
        classId: activeClass.id,
        channel,
        senderId: loggedInAccount.id,
        senderName: loggedInAccount.name,
        senderRole: loggedInAccount.role,
        body,
      })
    );
    return true;
  };

  const selectableClasses = useMemo(() => {
    if (!loggedInAccount) return classes;
    if (loggedInAccount.role === "teacher") return classes;
    return classes.filter((c) => c.id === loggedInAccount.classId);
  }, [classes, loggedInAccount]);

  const classStudents = useMemo(
    () =>
      activeClass
        ? students
            .filter((s) => s.classId === activeClass.id)
            .sort((a, b) => a.seatNumber - b.seatNumber)
        : [],
    [students, activeClass]
  );

  const currentStudent = useMemo(() => {
    if (!loggedInAccount || loggedInAccount.role !== "student") return undefined;
    return students.find((s) => s.id === loggedInAccount.studentProfileId);
  }, [loggedInAccount, students]);

  if (checkingSession) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-xs text-slate-600">
        アカウント状態を確認しています...
      </div>
    );
  }

  // Show account creation / login screen until authenticated
  if (!loggedInAccount || !activeClass) {
    return <OnboardingAuthScreen onAuthenticated={handleAuthenticated} />;
  }

  const isTeacher = loggedInAccount.role === "teacher";
  const qrClass = selectableClasses.find((c) => c.id === qrClassId) ?? activeClass;
  const activeSeatingChart = seatingCharts[activeClass.id] ?? null;

  const classAnnouncements = announcements.filter((a) => a.classId === activeClass.id);
  const classQuestions = questions.filter((q) => q.classId === activeClass.id);
  const classPolls = polls.filter((p) => p.classId === activeClass.id);
  const classGrowth = growthData[activeClass.id] ?? createDefaultGrowthSnapshots();
  const activeNavItem = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  // Handlers
  const handleSaveProfile = async (updated: StudentProfile) => {
    if (!currentStudent || updated.id !== currentStudent.id) return;
    setStudents((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    try {
      await apiFetch(`/api/students/${encodeURIComponent(updated.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updated),
      });
    } catch {
      // Ignore network failure
    }
  };

  const handleAddStudent = async (newStudent: StudentProfile) => {
    setStudents((prev) =>
      prev.some((s) => s.id === newStudent.id) ? prev : [...prev, newStudent]
    );
    setSeatingCharts((prev) => {
      const chart = prev[activeClass.id];
      if (!chart) return prev;
      return {
        ...prev,
        [activeClass.id]: {
          ...chart,
          slots: chart.slots.map((slot) =>
            !slot.isEmptyDesk && slot.studentName === newStudent.name && !slot.linkedStudentId
              ? { ...slot, linkedStudentId: newStudent.id }
              : slot
          ),
        },
      };
    });
    try {
      await apiFetch(`/api/classes/${encodeURIComponent(activeClass.id)}/students`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newStudent),
      });
    } catch {
      // Ignore network failure
    }
  };

  const handleAddSampleBatch = async () => {
    const existingNames = new Set(classStudents.map((s) => s.name));
    const maxSeat = classStudents.reduce((m, s) => Math.max(m, s.seatNumber), 0);
    const batch = INITIAL_STUDENTS.filter((s) => s.classId === "1A" && !existingNames.has(s.name))
      .slice(0, 6)
      .map((s, idx) => ({
        ...s,
        id: `st-invited-${Date.now()}-${idx}`,
        classId: activeClass.id,
        seatNumber: maxSeat + idx + 1,
      }));
    if (batch.length === 0) return;

    setStudents((prev) => [...prev, ...batch]);
    setSeatingCharts((prev) => {
      const chart = prev[activeClass.id];
      if (!chart) return prev;
      return {
        ...prev,
        [activeClass.id]: {
          ...chart,
          slots: chart.slots.map((slot) => {
            const matched = batch.find((b) => b.name === slot.studentName);
            return matched ? { ...slot, linkedStudentId: matched.id } : slot;
          }),
        },
      };
    });

    await Promise.all(
      batch.map((st) =>
        apiFetch(`/api/classes/${encodeURIComponent(activeClass.id)}/students`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(st),
        }).catch(() => undefined)
      )
    );
  };

  const handleReactAnnouncement = (id: string) => {
    setAnnouncements((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              reactedByMe: !a.reactedByMe,
              reactions: a.reactedByMe ? a.reactions - 1 : a.reactions + 1,
            }
          : a
      )
    );
  };

  const handleAddAnnouncement = (title: string, body: string, tag: string) => {
    const created: TeacherAnnouncement = {
      id: `ann-${Date.now()}`,
      classId: activeClass.id,
      author: `${loggedInAccount.name}（${activeClass.name} 担任）`,
      title,
      body,
      postedAt: "たった今",
      tag,
      reactions: 0,
    };
    setAnnouncements((prev) => [created, ...prev]);
  };

  const handleSubmitQuestion = (category: AnonymousQuestion["category"], body: string) => {
    const created: AnonymousQuestion = {
      id: `q-${Date.now()}`,
      classId: activeClass.id,
      category,
      body,
      postedAt: "たった今",
      status: "未回答",
    };
    setQuestions((prev) => [created, ...prev]);
  };

  const handleReplyQuestion = (id: string, reply: string, escalationNote?: string) => {
    setQuestions((prev) =>
      prev.map((q) =>
        q.id === id
          ? {
              ...q,
              status: escalationNote ? "窓口案内" : "回答済み",
              teacherReply: reply,
              escalationNote,
            }
          : q
      )
    );
  };

  const handleCreatePoll = async (payload: {
    question: string;
    options: string[];
    closesAt: string;
  }) => {
    const res = await apiFetch(
      `/api/classes/${encodeURIComponent(activeClass.id)}/polls`,
      {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify(payload),
      }
    );
    const data = await safeReadJson<{ poll?: ClassPoll; error?: string }>(res);
    if (!res.ok || !data.poll) {
      throw new Error(data.error || "アンケートの作成に失敗しました。");
    }
    const created = data.poll;
    setPolls((prev) =>
      prev.some((p) => p.id === created.id) ? prev : [created, ...prev]
    );
  };

  const handleVotePoll = async (pollId: string, optionId: string) => {
    setPolls((prev) =>
      prev.map((poll) => {
        if (poll.id !== pollId) return poll;
        const previousVote = poll.votedOptionId;
        if (previousVote === optionId) return poll;
        return {
          ...poll,
          votedOptionId: optionId,
          options: poll.options.map((opt) => {
            if (opt.id === optionId) return { ...opt, votes: opt.votes + 1 };
            if (opt.id === previousVote) return { ...opt, votes: Math.max(0, opt.votes - 1) };
            return opt;
          }),
        };
      })
    );

    try {
      const res = await apiFetch(`/api/polls/${encodeURIComponent(pollId)}/vote`, {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          optionId,
          voterId: loggedInAccount.id,
        }),
      });
      const data = await safeReadJson<{ poll?: ClassPoll }>(res);
      if (res.ok && data.poll) {
        const synced = data.poll;
        setPolls((prev) => prev.map((p) => (p.id === synced.id ? synced : p)));
      }
    } catch {
      // Optimistic state already updated
    }
  };

  const handleDeletePoll = async (pollId: string) => {
    if (!isTeacher) return;
    try {
      const res = await apiFetch(`/api/polls/${encodeURIComponent(pollId)}`, {
        method: "DELETE",
        credentials: "same-origin",
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      if (res.ok) {
        setPolls((prev) => prev.filter((p) => p.id !== pollId));
      }
    } catch {
      // Ignore network failure
    }
  };

  const handleAdoptEvent = (proposal: AiEventProposal) => {
    setAdoptedEvents((prev) => [proposal, ...prev]);
  };

  const handleSubmitCheckin = (answers: {
    talkable: boolean;
    sharedHobby: boolean;
    comfortable: boolean;
  }) => {
    setGrowthData((prev) => {
      const list = prev[activeClass.id] ?? createDefaultGrowthSnapshots();
      const updated = list.map((snap, idx) => {
        if (idx !== list.length - 1) return snap;
        const n = snap.respondentCount;
        const nextN = n + 1;
        const recalc = (rate: number, yes: boolean) =>
          Math.min(100, Math.max(0, Math.round(((rate / 100) * n + (yes ? 1 : 0)) / nextN * 100)));
        return {
          ...snap,
          respondentCount: nextN,
          talkableRate: recalc(snap.talkableRate, answers.talkable),
          sharedHobbyRate: recalc(snap.sharedHobbyRate, answers.sharedHobby),
          comfortRate: recalc(snap.comfortRate, answers.comfortable),
        };
      });
      return { ...prev, [activeClass.id]: updated };
    });
  };

  const formatNowTime = () => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    return `${hh}:${mm}`;
  };

  const persistSeatingChart = (classId: string, chart: ClassSeatingChart | null) => {
    if (chart) {
      apiFetch(`/api/classes/${encodeURIComponent(classId)}/seating`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(chart),
      }).catch(() => undefined);
    } else {
      apiFetch(`/api/classes/${encodeURIComponent(classId)}/seating`, {
        method: "DELETE",
      }).catch(() => undefined);
    }
  };

  const persistAttendance = (classId: string, seatKey: string, record: AttendanceRecord) => {
    apiFetch(`/api/classes/${encodeURIComponent(classId)}/attendance/${encodeURIComponent(seatKey)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(record),
    }).catch(() => undefined);
  };

  const handleRefreshClassroomCode = async () => {
    if (!isTeacher) return;
    try {
      const res = await apiFetch(`/api/classes/${encodeURIComponent(activeClass.id)}/code/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: loggedInAccount.role }),
      });
      if (res.ok) {
        const data = await safeReadJson<{ classroomCode?: string }>(res);
        if (data.classroomCode) {
          setClassroomCodes((prev) => ({ ...prev, [activeClass.id]: data.classroomCode! }));
          return;
        }
      }
    } catch {
      // Fallback to local generation if offline
    }
    setClassroomCodes((prev) => ({ ...prev, [activeClass.id]: generate4DigitCode() }));
  };

  // Strictly scoped to the logged-in student's own seat key
  const handleSchoolCheckin = (
    seatKey: string,
    inputCode: string,
    viaQr?: boolean
  ): { ok: boolean; error?: string } => {
    if (loggedInAccount.role !== "student") {
      return { ok: false, error: "出席チェックインは生徒本人のアカウントからのみ行えます。" };
    }
    const expected = classroomCodes[activeClass.id];
    const trimmed = inputCode.trim();
    if (!viaQr && trimmed.length !== 4) {
      return { ok: false, error: "教室に掲示されている4桁の出席コードを入力してください。" };
    }
    if (trimmed !== expected) {
      return {
        ok: false,
        error: "出席コードが一致しません。学校到着後に教室掲示の最新コードを確認してください。",
      };
    }
    const timeLabel = `${formatNowTime()} ${viaQr ? "教室QR確認" : "教室確認"}`;
    const record: AttendanceRecord = {
      studentId: seatKey,
      status: "出席",
      updatedAt: timeLabel,
      method: "school_checkin",
    };
    setAttendanceMap((prev) => ({ ...prev, [seatKey]: record }));
    persistAttendance(activeClass.id, seatKey, record);
    return { ok: true };
  };

  const handleOnlineAbsence = (
    seatKey: string,
    status: "欠席" | "遅刻",
    reason: string,
    note: string
  ) => {
    if (loggedInAccount.role !== "student") return;
    const record: AttendanceRecord = {
      studentId: seatKey,
      status,
      updatedAt: `${formatNowTime()} オンライン`,
      method: "online_absence",
      reason,
      note: note || undefined,
    };
    setAttendanceMap((prev) => ({ ...prev, [seatKey]: record }));
    persistAttendance(activeClass.id, seatKey, record);
  };

  const handleSaveSeatingChart = (chart: ClassSeatingChart) => {
    setSeatingCharts((prev) => ({ ...prev, [activeClass.id]: chart }));
    persistSeatingChart(activeClass.id, chart);
  };

  const handleResetSeatingChart = () => {
    setSeatingCharts((prev) => ({ ...prev, [activeClass.id]: null }));
    persistSeatingChart(activeClass.id, null);
  };

  const handleUpdateSlot = (slotId: string, patch: Partial<SeatSlot>) => {
    setSeatingCharts((prev) => {
      const chart = prev[activeClass.id];
      if (!chart) return prev;
      const nextChart: ClassSeatingChart = {
        ...chart,
        slots: chart.slots.map((s) => {
          if (s.id !== slotId) return s;
          const nextName = patch.studentName !== undefined ? patch.studentName : s.studentName;
          const matched = classStudents.find(
            (st) => st.name === nextName || (nextName && nextName.includes(st.name))
          );
          return {
            ...s,
            ...patch,
            linkedStudentId: patch.isEmptyDesk ? undefined : matched?.id,
          };
        }),
      };
      persistSeatingChart(activeClass.id, nextChart);
      return { ...prev, [activeClass.id]: nextChart };
    });
  };

  // Allows a logged-in student who has 0 linked seats yet to claim 1 seat as theirs
  const handleClaimMySeat = (slotId: string) => {
    if (loggedInAccount.role !== "student" || !loggedInAccount.studentProfileId) return;
    setSeatingCharts((prev) => {
      const chart = prev[activeClass.id];
      if (!chart) return prev;
      const alreadyHasSeat = chart.slots.some(
        (s) => s.linkedStudentId === loggedInAccount.studentProfileId
      );
      if (alreadyHasSeat) return prev;

      const nextChart: ClassSeatingChart = {
        ...chart,
        slots: chart.slots.map((s) =>
          s.id === slotId
            ? {
                ...s,
                studentName: loggedInAccount.name,
                linkedStudentId: loggedInAccount.studentProfileId,
              }
            : s
        ),
      };
      persistSeatingChart(activeClass.id, nextChart);
      return { ...prev, [activeClass.id]: nextChart };
    });
  };

  const handleSwapSeatSlots = (slotIdA: string, slotIdB: string) => {
    setSeatingCharts((prev) => {
      const chart = prev[activeClass.id];
      if (!chart) return prev;
      const slotA = chart.slots.find((s) => s.id === slotIdA);
      const slotB = chart.slots.find((s) => s.id === slotIdB);
      if (!slotA || !slotB) return prev;
      const updatedSlots = chart.slots.map((s) => {
        if (s.id === slotIdA) {
          return {
            ...s,
            isEmptyDesk: slotB.isEmptyDesk,
            studentName: slotB.studentName,
            seatNumber: slotB.seatNumber,
            linkedStudentId: slotB.linkedStudentId,
          };
        }
        if (s.id === slotIdB) {
          return {
            ...s,
            isEmptyDesk: slotA.isEmptyDesk,
            studentName: slotA.studentName,
            seatNumber: slotA.seatNumber,
            linkedStudentId: slotA.linkedStudentId,
          };
        }
        return s;
      });
      const nextChart: ClassSeatingChart = { ...chart, slots: updatedSlots };
      persistSeatingChart(activeClass.id, nextChart);
      return { ...prev, [activeClass.id]: nextChart };
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-slate-200 bg-white lg:flex">
        <div>
          <div className="flex h-14 items-center gap-2.5 border-b border-slate-200 px-5">
            <Compass className="h-5 w-5 text-blue-600" />
            <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
              HOBBY LINK
            </span>
          </div>

          <div className="border-b border-slate-100 px-5 py-3.5 text-xs">
            <div className="font-semibold text-slate-900">{activeClass.schoolName}</div>
            <div className="mt-0.5 text-slate-500">
              {activeClass.name} · {activeClass.academicYear}年度
            </div>
          </div>

          <nav className="space-y-1 p-3" aria-label="メインナビゲーション">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                    isActive
                      ? "bg-blue-50 text-blue-700"
                      : "text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  <Icon
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      isActive ? "text-blue-600" : "text-slate-400"
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{item.label}</div>
                    <div className="truncate text-[11px] text-slate-500">{item.sublabel}</div>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-slate-200 p-4 text-xs text-slate-500">
          <div className="flex items-center gap-1.5 font-medium text-slate-800">
            <Lock className="h-3.5 w-3.5 text-slate-500" />
            <span>
              {loggedInAccount.name}（{isTeacher ? "先生" : "生徒"}）
            </span>
          </div>
          <p className="mt-1 leading-relaxed">
            初回ログインアカウントに固定されています。他人の出欠操作はできません。
          </p>
        </div>
      </aside>

      {/* Mobile Slide-Over Navigation */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 flex-col justify-between bg-white shadow-xl">
            <div>
              <div className="flex h-14 items-center justify-between border-b border-slate-200 px-5">
                <span className="text-base font-bold tracking-tight text-slate-900">
                  HOBBY LINK
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                  aria-label="メニューを閉じる"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="space-y-1 p-3">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                        isActive ? "bg-blue-50 text-blue-700" : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: 3 clean single-row zones */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
          {/* Zone 1: Mobile Menu Trigger + Context Title */}
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="メニューを開く"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="truncate text-sm font-semibold text-slate-900 whitespace-nowrap">
              <span className="lg:hidden">HOBBY LINK · </span>
              <span>{activeNavItem.label}</span>
            </div>
          </div>

          {/* Zone 2: Class Selector + Teacher-only Create Class + Locked Account Badge */}
          <div className="hidden items-center gap-3 md:flex">
            {isTeacher ? (
              <select
                value={activeClass.id}
                onChange={(e) => setSelectedClassId(e.target.value)}
                aria-label="対象クラス選択"
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none whitespace-nowrap shrink-0"
              >
                {selectableClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}（{c.teacherName}）
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-xs font-medium text-slate-700 whitespace-nowrap shrink-0">
                {activeClass.name}（{activeClass.teacherName}）
              </span>
            )}

            {isTeacher && (
              <button
                type="button"
                onClick={() => setCreateClassModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>クラス作成</span>
              </button>
            )}

            <div className="inline-flex items-center gap-1.5 text-xs text-slate-600 whitespace-nowrap shrink-0">
              <Lock className="h-3.5 w-3.5 text-slate-400" />
              <span className="font-medium text-slate-800">{loggedInAccount.name}</span>
              <span className="text-slate-400">
                ({isTeacher ? "先生 · 固定" : "生徒 · 固定"})
              </span>
            </div>
          </div>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setQrClassId(activeClass.id);
                setQrModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>QR参加案内</span>
            </button>
          </div>
        </header>

        {/* Mobile Class & Locked Account Bar */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5 md:hidden">
          <div className="flex items-center gap-2">
            {isTeacher ? (
              <select
                value={activeClass.id}
                onChange={(e) => setSelectedClassId(e.target.value)}
                aria-label="対象クラス選択"
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800"
              >
                {selectableClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-xs font-medium text-slate-800">{activeClass.name}</span>
            )}
            {isTeacher && (
              <button
                type="button"
                onClick={() => setCreateClassModalOpen(true)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
              >
                + 作成
              </button>
            )}
          </div>

          <div className="inline-flex items-center gap-1 text-xs text-slate-600 whitespace-nowrap">
            <Lock className="h-3 w-3 text-slate-400" />
            <span className="font-medium text-slate-800">{loggedInAccount.name}</span>
          </div>
        </div>

        {/* Main Viewport */}
        <main className="mx-auto w-full max-w-[1280px] flex-1 p-4 sm:p-6">
          {activeTab === "matching" && (
            <HobbyMatchingView
              schoolClass={activeClass}
              students={classStudents}
              hobbyGroups={hobbyGroups.filter((g) => g.classId === activeClass.id)}
              currentStudent={currentStudent}
              loggedInAccount={loggedInAccount}
              chatMessages={chatMessages}
              activeChatUsers={activeChatUsers}
              wsStatus={wsStatus}
              onSendChatMessage={handleSendChatMessage}
              onEditProfile={() => setProfileModalOpen(true)}
              onOpenAddClassmate={() => setAddClassmateModalOpen(true)}
              onCreateHobbyGroup={async (payload: {
                title: string;
                category: HobbyCategory;
                description: string;
                talkPrompt: string;
              }) => {
                const res = await apiFetch(
                  `/api/classes/${encodeURIComponent(activeClass.id)}/hobby-groups`,
                  {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      ...payload,
                      creatorId: loggedInAccount.id,
                      creatorName: loggedInAccount.name,
                      creatorRole: loggedInAccount.role,
                    }),
                  }
                );
                const data = await safeReadJson<{
                  group?: HobbyMatchingGroup;
                  error?: string;
                }>(res);
                if (!res.ok || !data.group) {
                  throw new Error(data.error || "趣味マッチングの作成に失敗しました。");
                }
                const created = data.group;
                setHobbyGroups((prev) =>
                  prev.some((g) => g.id === created.id) ? prev : [created, ...prev]
                );
              }}
              onToggleJoinHobbyGroup={async (groupId: string) => {
                const res = await apiFetch(
                  `/api/hobby-groups/${encodeURIComponent(groupId)}/toggle-join`,
                  {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      accountId: loggedInAccount.id,
                      accountName: loggedInAccount.name,
                    }),
                  }
                );
                const data = await safeReadJson<{ group?: HobbyMatchingGroup }>(res);
                if (res.ok && data.group) {
                  const updated = data.group;
                  setHobbyGroups((prev) =>
                    prev.map((g) => (g.id === updated.id ? updated : g))
                  );
                }
              }}
            />
          )}

          {activeTab === "seating" && (
            <SeatingAttendanceView
              schoolClass={activeClass}
              rosterStudents={classStudents}
              currentStudent={currentStudent}
              loggedInAccount={loggedInAccount}
              seatingChart={activeSeatingChart}
              attendanceMap={attendanceMap}
              classroomCode={classroomCodes[activeClass.id] ?? "4821"}
              onSaveSeatingChart={handleSaveSeatingChart}
              onResetSeatingChart={handleResetSeatingChart}
              onUpdateSlot={handleUpdateSlot}
              onClaimMySeat={handleClaimMySeat}
              onSwapSeatSlots={handleSwapSeatSlots}
              onRefreshClassroomCode={handleRefreshClassroomCode}
              onSchoolCheckin={handleSchoolCheckin}
              onOnlineAbsence={handleOnlineAbsence}
            />
          )}

          {activeTab === "affinity" && (
            <AffinityMapView
              schoolClass={activeClass}
              students={classStudents}
              onNavigateToAiPlanner={() => setActiveTab("ai-planner")}
            />
          )}

          {activeTab === "ai-planner" && (
            <AiEventPlannerView
              schoolClass={activeClass}
              students={classStudents}
              adoptedEvents={adoptedEvents}
              onAdoptEvent={handleAdoptEvent}
            />
          )}

          {activeTab === "teacher-space" && (
            <TeacherSpaceView
              schoolClass={activeClass}
              role={loggedInAccount.role}
              announcements={classAnnouncements}
              questions={classQuestions}
              polls={classPolls}
              onReactAnnouncement={handleReactAnnouncement}
              onAddAnnouncement={handleAddAnnouncement}
              onSubmitQuestion={handleSubmitQuestion}
              onReplyQuestion={handleReplyQuestion}
              onVotePoll={handleVotePoll}
              onCreatePoll={handleCreatePoll}
              onDeletePoll={isTeacher ? handleDeletePoll : undefined}
            />
          )}

          {activeTab === "growth" && (
            <GrowthTrackerView
              schoolClass={activeClass}
              snapshots={classGrowth}
              onSubmitCheckin={handleSubmitCheckin}
            />
          )}

          {activeTab === "plans" && <PlansBillingView />}

          {activeTab === "school-admin" && (
            <SchoolAdminPricingView
              classes={selectableClasses}
              allStudents={students}
              growthData={growthData}
              onSelectClass={(id) => {
                setSelectedClassId(id);
                setActiveTab("matching");
              }}
              onOpenQr={(id) => {
                setQrClassId(id);
                setQrModalOpen(true);
              }}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <QrInviteModal
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        schoolClass={qrClass}
      />

      {currentStudent && (
        <ProfileEditorModal
          key={currentStudent.id}
          open={profileModalOpen}
          onClose={() => setProfileModalOpen(false)}
          profile={currentStudent}
          onSave={handleSaveProfile}
        />
      )}

      {isTeacher && (
        <CreateClassModal
          open={createClassModalOpen}
          onClose={() => setCreateClassModalOpen(false)}
          defaultSchoolName={activeClass.schoolName}
          defaultTeacherName={loggedInAccount.name}
          onCreateClass={handleCreateClass}
        />
      )}

      <AddClassmateModal
        open={addClassmateModalOpen}
        onClose={() => setAddClassmateModalOpen(false)}
        classId={activeClass.id}
        classNameLabel={activeClass.name}
        nextSeatNumber={classStudents.reduce((m, s) => Math.max(m, s.seatNumber), 0) + 1}
        onAddStudent={handleAddStudent}
        onAddSampleBatch={handleAddSampleBatch}
      />
    </div>
  );
}
