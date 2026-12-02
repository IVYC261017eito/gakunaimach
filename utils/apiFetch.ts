import type {
  AttendanceRecord,
  ChatMessage,
  ClassPoll,
  ClassSeatingChart,
  HobbyMatchingGroup,
  LockedAccount,
  SchoolClass,
  StudentProfile,
} from "../types";

const STATIC_STORE_KEY = "hobby_link_static_store_v1";
const STATIC_TOKEN_KEY = "hobby_link_static_token_v1";

interface StaticAccount extends LockedAccount {
  password: string;
}

interface StaticPollInternal extends Omit<ClassPoll, "votedOptionId"> {
  votesByAccount: Record<string, string>;
}

interface StaticStore {
  accounts: StaticAccount[];
  sessions: Record<string, string>;
  classes: SchoolClass[];
  students: StudentProfile[];
  chatMessages: ChatMessage[];
  hobbyGroups: HobbyMatchingGroup[];
  polls: StaticPollInternal[];
  seatingCharts: Record<string, ClassSeatingChart | null>;
  attendanceByClass: Record<string, Record<string, AttendanceRecord>>;
  classroomCodes: Record<string, string>;
}

let staticModeDetected = false;

export function isStaticHostMode(): boolean {
  if (staticModeDetected) return true;
  if (typeof window === "undefined") return false;
  const host = window.location.hostname.toLowerCase();
  return host.endsWith(".github.io") || window.location.protocol === "file:";
}

function createEmptyStore(): StaticStore {
  return {
    accounts: [],
    sessions: {},
    classes: [],
    students: [],
    chatMessages: [],
    hobbyGroups: [],
    polls: [],
    seatingCharts: {},
    attendanceByClass: {},
    classroomCodes: {},
  };
}

function loadStaticStore(): StaticStore {
  try {
    const raw = window.localStorage.getItem(STATIC_STORE_KEY);
    if (!raw) return createEmptyStore();
    const parsed = JSON.parse(raw) as Partial<StaticStore>;
    return {
      accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
      sessions: parsed.sessions && typeof parsed.sessions === "object" ? parsed.sessions : {},
      classes: Array.isArray(parsed.classes) ? parsed.classes : [],
      students: Array.isArray(parsed.students) ? parsed.students : [],
      chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages : [],
      hobbyGroups: Array.isArray(parsed.hobbyGroups) ? parsed.hobbyGroups : [],
      polls: Array.isArray(parsed.polls) ? parsed.polls : [],
      seatingCharts:
        parsed.seatingCharts && typeof parsed.seatingCharts === "object" ? parsed.seatingCharts : {},
      attendanceByClass:
        parsed.attendanceByClass && typeof parsed.attendanceByClass === "object"
          ? parsed.attendanceByClass
          : {},
      classroomCodes:
        parsed.classroomCodes && typeof parsed.classroomCodes === "object"
          ? parsed.classroomCodes
          : {},
    };
  } catch {
    return createEmptyStore();
  }
}

function saveStaticStore(store: StaticStore) {
  try {
    window.localStorage.setItem(STATIC_STORE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function genCode4(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function parseJsonBody(init?: RequestInit): Record<string, unknown> {
  if (!init?.body || typeof init.body !== "string") return {};
  try {
    return JSON.parse(init.body) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function getBearerOrStoredToken(init?: RequestInit): string | null {
  const headers = init?.headers;
  if (headers && typeof headers === "object" && !Array.isArray(headers)) {
    const auth =
      (headers as Record<string, string>).Authorization ||
      (headers as Record<string, string>).authorization;
    if (typeof auth === "string" && auth.startsWith("Bearer ")) {
      return auth.slice(7).trim();
    }
  }
  try {
    return window.localStorage.getItem(STATIC_TOKEN_KEY);
  } catch {
    return null;
  }
}

function resolveStaticAccount(store: StaticStore, init?: RequestInit): StaticAccount | undefined {
  const token = getBearerOrStoredToken(init);
  if (!token) return undefined;
  const accId = store.sessions[token];
  return store.accounts.find((a) => a.id === accId);
}

function sanitizeAccount(acc: StaticAccount): LockedAccount {
  return {
    id: acc.id,
    role: acc.role,
    name: acc.name,
    classId: acc.classId,
    studentProfileId: acc.studentProfileId,
  };
}

function serializePoll(poll: StaticPollInternal, accountId?: string): ClassPoll {
  return {
    id: poll.id,
    classId: poll.classId,
    question: poll.question,
    closesAt: poll.closesAt,
    options: poll.options,
    createdBy: poll.createdBy,
    createdAt: poll.createdAt,
    ...(accountId && poll.votesByAccount?.[accountId]
      ? { votedOptionId: poll.votesByAccount[accountId] }
      : {}),
  };
}

export function appendStaticChatMessage(msg: ChatMessage) {
  const store = loadStaticStore();
  if (!store.chatMessages.some((m) => m.id === msg.id)) {
    store.chatMessages.push(msg);
    saveStaticStore(store);
  }
}

function handleStaticApi(url: string, init?: RequestInit): Response {
  const method = (init?.method || "GET").toUpperCase();
  const path = url.split("?")[0];
  const body = parseJsonBody(init);
  const store = loadStaticStore();

  // AI endpoints require a real server with GEMINI_API_KEY
  if (path.startsWith("/api/ai/")) {
    return jsonRes(
      {
        error:
          "AI機能（Gemini API）は GitHub Pages などの静的サイトでは利用できません。AI機能を使う場合は Node.js サーバー環境または AI Studio の共有URLをご利用ください。",
      },
      503
    );
  }

  // GET /api/auth/session
  if (method === "GET" && path === "/api/auth/session") {
    const account = resolveStaticAccount(store, init);
    const token = getBearerOrStoredToken(init);
    if (!account || !token) {
      return jsonRes({ authenticated: false });
    }
    const schoolClass = store.classes.find((c) => c.id === account.classId) ?? store.classes[0];
    if (!schoolClass) {
      return jsonRes({ authenticated: false });
    }
    const studentProfile = account.studentProfileId
      ? store.students.find((s) => s.id === account.studentProfileId)
      : undefined;
    return jsonRes({
      authenticated: true,
      token,
      account: sanitizeAccount(account),
      schoolClass,
      allClasses: account.role === "teacher" ? store.classes : [schoolClass],
      studentProfile,
    });
  }

  // POST /api/auth/register
  if (method === "POST" && path === "/api/auth/register") {
    const role = body.role === "teacher" ? "teacher" : body.role === "student" ? "student" : null;
    const cleanName = typeof body.name === "string" ? body.name.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!role) return jsonRes({ error: "利用区分（生徒または先生）を選択してください。" }, 400);
    if (!cleanName || cleanName.length > 40)
      return jsonRes({ error: "名前を40文字以内で入力してください。" }, 400);
    if (password.length < 4)
      return jsonRes({ error: "パスワードは4文字以上で設定してください。" }, 400);

    if (role === "teacher") {
      const schoolName = typeof body.schoolName === "string" ? body.schoolName.trim() : "";
      const className = typeof body.className === "string" ? body.className.trim() : "";
      if (!schoolName || !className) {
        return jsonRes({ error: "学校名と作成するクラス名を入力してください。" }, 400);
      }
      if (store.accounts.some((a) => a.role === "teacher" && a.name === cleanName)) {
        return jsonRes(
          {
            error:
              "同じ名前の先生アカウントがすでに作成されています。「ログインページへ切替」からログインしてください。",
          },
          409
        );
      }

      const newClass: SchoolClass = {
        id: `cls-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        schoolName,
        name: className,
        teacherName: cleanName,
        totalStudents: Math.max(5, Math.min(60, Number(body.totalStudents) || 32)),
        inviteCode: `HL-${Math.floor(1000 + Math.random() * 9000)}`,
        academicYear: 2026,
        termLabel: "新学期スタート",
      };

      const acc: StaticAccount = {
        id: `acc-teacher-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: "teacher",
        name: cleanName,
        password,
        classId: newClass.id,
      };

      const token = `st_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      store.classes.push(newClass);
      store.classroomCodes[newClass.id] = genCode4();
      store.accounts.push(acc);
      store.sessions[token] = acc.id;
      saveStaticStore(store);
      window.localStorage.setItem(STATIC_TOKEN_KEY, token);

      return jsonRes(
        {
          token,
          account: sanitizeAccount(acc),
          schoolClass: newClass,
          allClasses: store.classes,
        },
        201
      );
    }

    // Student registration
    const inviteCode = typeof body.inviteCode === "string" ? body.inviteCode.trim().toUpperCase() : "";
    const targetClass =
      (typeof body.classId === "string"
        ? store.classes.find((c) => c.id === body.classId)
        : undefined) ??
      (inviteCode
        ? store.classes.find((c) => c.inviteCode.toUpperCase() === inviteCode)
        : undefined);

    if (!targetClass) {
      return jsonRes(
        {
          error:
            "参加できるクラスが見つかりません。クラス作成は先生専用のため、まず先生アカウントでクラスを作成してください。",
        },
        404
      );
    }
    if (
      store.accounts.some(
        (a) => a.role === "student" && a.classId === targetClass.id && a.name === cleanName
      )
    ) {
      return jsonRes(
        { error: "このクラスには同じ名前の生徒がすでに登録されています。ログインしてください。" },
        409
      );
    }

    const rawHobbies = Array.isArray(body.hobbies)
      ? (body.hobbies as Array<{ category?: string; label?: string }>)
          .filter((h) => h && h.category && h.label?.trim())
          .slice(0, 6)
          .map((h) => ({ category: h.category as StudentProfile["hobbies"][number]["category"], label: h.label!.trim() }))
      : [];

    const studentId = `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const studentProfile: StudentProfile = {
      id: studentId,
      classId: targetClass.id,
      seatNumber: Math.max(1, Number(body.seatNumber) || 1),
      name: cleanName,
      initials: cleanName.replace(/\s+/g, "").slice(0, 2) || "生徒",
      avatarTone: "bg-blue-100 text-blue-700",
      hobbies: rawHobbies,
      intro: typeof body.intro === "string" && body.intro.trim() ? body.intro.trim() : "よろしくお願いします！",
      talkPrompt:
        typeof body.talkPrompt === "string" && body.talkPrompt.trim()
          ? body.talkPrompt.trim()
          : "共通の趣味について",
      visibility: "class",
      joinedAt: "たった今",
    };

    const acc: StaticAccount = {
      id: `acc-student-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: "student",
      name: cleanName,
      password,
      classId: targetClass.id,
      studentProfileId: studentId,
    };

    const token = `st_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    store.students.push(studentProfile);
    store.accounts.push(acc);
    store.sessions[token] = acc.id;
    saveStaticStore(store);
    window.localStorage.setItem(STATIC_TOKEN_KEY, token);

    return jsonRes(
      {
        token,
        account: sanitizeAccount(acc),
        schoolClass: targetClass,
        allClasses: [targetClass],
        studentProfile,
      },
      201
    );
  }

  // POST /api/auth/login
  if (method === "POST" && path === "/api/auth/login") {
    const role = body.role === "teacher" ? "teacher" : body.role === "student" ? "student" : null;
    const cleanName = typeof body.name === "string" ? body.name.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const acc = store.accounts.find((a) => a.role === role && a.name === cleanName);
    if (!acc || acc.password !== password) {
      return jsonRes({ error: "名前・区分・パスワードのいずれかが一致しません。" }, 401);
    }
    const schoolClass = store.classes.find((c) => c.id === acc.classId) ?? store.classes[0];
    if (!schoolClass) return jsonRes({ error: "所属クラスが見つかりません。" }, 404);
    const token = `st_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    store.sessions[token] = acc.id;
    saveStaticStore(store);
    window.localStorage.setItem(STATIC_TOKEN_KEY, token);
    const studentProfile = acc.studentProfileId
      ? store.students.find((s) => s.id === acc.studentProfileId)
      : undefined;
    return jsonRes({
      token,
      account: sanitizeAccount(acc),
      schoolClass,
      allClasses: acc.role === "teacher" ? store.classes : [schoolClass],
      studentProfile,
    });
  }

  // GET /api/classes
  if (method === "GET" && path === "/api/classes") {
    return jsonRes({ classes: store.classes });
  }

  // POST /api/classes
  if (method === "POST" && path === "/api/classes") {
    const acc = resolveStaticAccount(store, init);
    if (!acc) return jsonRes({ error: "ログインしてください。" }, 401);
    if (acc.role !== "teacher") {
      return jsonRes({ error: "クラスの新規作成は先生アカウントのみ許可されています。" }, 403);
    }
    const schoolName = String(body.schoolName || "").trim();
    const name = String(body.name || "").trim();
    if (!schoolName || !name) {
      return jsonRes({ error: "学校名とクラス名を入力してください。" }, 400);
    }
    const newClass: SchoolClass = {
      id: `cls-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      schoolName,
      name,
      teacherName: String(body.teacherName || "").trim() || acc.name,
      totalStudents: Math.max(5, Math.min(60, Number(body.totalStudents) || 32)),
      inviteCode: `HL-${Math.floor(1000 + Math.random() * 9000)}`,
      academicYear: 2026,
      termLabel: "新学期スタート",
    };
    store.classes.push(newClass);
    store.classroomCodes[newClass.id] = genCode4();
    saveStaticStore(store);
    return jsonRes({ schoolClass: newClass }, 201);
  }

  // GET /api/classes/:classId/state
  const stateMatch = path.match(/^\/api\/classes\/([^/]+)\/state$/);
  if (method === "GET" && stateMatch) {
    const classId = decodeURIComponent(stateMatch[1]);
    const acc = resolveStaticAccount(store, init);
    if (!store.classroomCodes[classId]) {
      store.classroomCodes[classId] = genCode4();
      saveStaticStore(store);
    }
    return jsonRes({
      students: store.students.filter((s) => s.classId === classId),
      chatMessages: store.chatMessages.filter((m) => m.classId === classId),
      hobbyGroups: store.hobbyGroups.filter((g) => g.classId === classId),
      polls: store.polls.filter((p) => p.classId === classId).map((p) => serializePoll(p, acc?.id)),
      seatingChart: store.seatingCharts[classId] ?? null,
      attendanceMap: store.attendanceByClass[classId] ?? {},
      classroomCode: store.classroomCodes[classId],
    });
  }

  // POST /api/classes/:classId/polls
  const pollCreateMatch = path.match(/^\/api\/classes\/([^/]+)\/polls$/);
  if (method === "POST" && pollCreateMatch) {
    const classId = decodeURIComponent(pollCreateMatch[1]);
    const acc = resolveStaticAccount(store, init);
    if (!acc) return jsonRes({ error: "ログインしてください。" }, 401);
    if (acc.role !== "teacher") {
      return jsonRes({ error: "アンケートの作成は先生アカウントのみ可能です。" }, 403);
    }
    const cleanQ = String(body.question || "").trim();
    const cleanOpts = Array.isArray(body.options)
      ? body.options.map((o) => String(o || "").trim()).filter(Boolean).slice(0, 6)
      : [];
    if (!cleanQ || cleanOpts.length < 2) {
      return jsonRes({ error: "質問と2つ以上の選択肢を入力してください。" }, 400);
    }
    const now = new Date();
    const poll: StaticPollInternal = {
      id: `poll-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      classId,
      question: cleanQ,
      closesAt: String(body.closesAt || "").trim() || "回答受付中",
      options: cleanOpts.map((label, idx) => ({
        id: `opt-${idx + 1}-${Math.random().toString(36).slice(2, 5)}`,
        label,
        votes: 0,
      })),
      votesByAccount: {},
      createdBy: acc.name,
      createdAt: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
    };
    store.polls.unshift(poll);
    saveStaticStore(store);
    return jsonRes({ poll: serializePoll(poll, acc.id) }, 201);
  }

  // POST /api/polls/:pollId/vote
  const pollVoteMatch = path.match(/^\/api\/polls\/([^/]+)\/vote$/);
  if (method === "POST" && pollVoteMatch) {
    const pollId = decodeURIComponent(pollVoteMatch[1]);
    const acc = resolveStaticAccount(store, init);
    const voterId = acc?.id || String(body.voterId || "").trim();
    const optionId = String(body.optionId || "");
    const idx = store.polls.findIndex((p) => p.id === pollId);
    if (idx < 0) return jsonRes({ error: "アンケートが見つかりません。" }, 404);
    const poll = store.polls[idx];
    const prevOpt = poll.votesByAccount[voterId];
    if (prevOpt !== optionId) {
      poll.votesByAccount[voterId] = optionId;
      poll.options = poll.options.map((o) => {
        if (o.id === optionId) return { ...o, votes: o.votes + 1 };
        if (o.id === prevOpt) return { ...o, votes: Math.max(0, o.votes - 1) };
        return o;
      });
      store.polls[idx] = poll;
      saveStaticStore(store);
    }
    return jsonRes({ poll: serializePoll(poll, voterId) });
  }

  // DELETE /api/polls/:pollId
  const pollDelMatch = path.match(/^\/api\/polls\/([^/]+)$/);
  if (method === "DELETE" && pollDelMatch) {
    const pollId = decodeURIComponent(pollDelMatch[1]);
    const acc = resolveStaticAccount(store, init);
    if (!acc || acc.role !== "teacher") {
      return jsonRes({ error: "アンケートの削除は先生アカウントのみ可能です。" }, 403);
    }
    store.polls = store.polls.filter((p) => p.id !== pollId);
    saveStaticStore(store);
    return jsonRes({ deletedId: pollId });
  }

  // POST /api/classes/:classId/hobby-groups
  const hgCreateMatch = path.match(/^\/api\/classes\/([^/]+)\/hobby-groups$/);
  if (method === "POST" && hgCreateMatch) {
    const classId = decodeURIComponent(hgCreateMatch[1]);
    const now = new Date();
    const group: HobbyMatchingGroup = {
      id: `hg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      classId,
      title: String(body.title || "").trim(),
      category: String(body.category || "ゲーム") as HobbyMatchingGroup["category"],
      description: String(body.description || "共通の趣味で気軽に話しましょう！").trim(),
      talkPrompt: String(body.talkPrompt || "好きな作品やきっかけ").trim(),
      creatorId: String(body.creatorId || ""),
      creatorName: String(body.creatorName || ""),
      creatorRole: body.creatorRole === "teacher" ? "teacher" : "student",
      memberIds: [String(body.creatorId || "")],
      memberNames: [String(body.creatorName || "")],
      createdAt: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
    };
    store.hobbyGroups.unshift(group);
    saveStaticStore(store);
    return jsonRes({ group }, 201);
  }

  // POST /api/hobby-groups/:groupId/toggle-join
  const hgToggleMatch = path.match(/^\/api\/hobby-groups\/([^/]+)\/toggle-join$/);
  if (method === "POST" && hgToggleMatch) {
    const groupId = decodeURIComponent(hgToggleMatch[1]);
    const accountId = String(body.accountId || "");
    const accountName = String(body.accountName || "");
    let updated: HobbyMatchingGroup | null = null;
    store.hobbyGroups = store.hobbyGroups.map((g) => {
      if (g.id !== groupId) return g;
      const idx = g.memberIds.indexOf(accountId);
      if (idx >= 0) {
        updated = {
          ...g,
          memberIds: g.memberIds.filter((id) => id !== accountId),
          memberNames: g.memberNames.filter((_, i) => i !== idx),
        };
      } else {
        updated = {
          ...g,
          memberIds: [...g.memberIds, accountId],
          memberNames: [...g.memberNames, accountName],
        };
      }
      return updated;
    });
    if (!updated) return jsonRes({ error: "趣味マッチングが見つかりません。" }, 404);
    saveStaticStore(store);
    return jsonRes({ group: updated });
  }

  // PUT/DELETE /api/classes/:classId/seating
  const seatingMatch = path.match(/^\/api\/classes\/([^/]+)\/seating$/);
  if (seatingMatch) {
    const classId = decodeURIComponent(seatingMatch[1]);
    if (method === "PUT") {
      store.seatingCharts[classId] = body as unknown as ClassSeatingChart;
      saveStaticStore(store);
      return jsonRes({ seatingChart: store.seatingCharts[classId] });
    }
    if (method === "DELETE") {
      store.seatingCharts[classId] = null;
      saveStaticStore(store);
      return jsonRes({ seatingChart: null });
    }
  }

  // PUT /api/classes/:classId/attendance/:seatKey
  const attMatch = path.match(/^\/api\/classes\/([^/]+)\/attendance\/([^/]+)$/);
  if (method === "PUT" && attMatch) {
    const classId = decodeURIComponent(attMatch[1]);
    const seatKey = decodeURIComponent(attMatch[2]);
    if (!store.attendanceByClass[classId]) store.attendanceByClass[classId] = {};
    store.attendanceByClass[classId][seatKey] = {
      ...(body as unknown as AttendanceRecord),
      studentId: seatKey,
    };
    saveStaticStore(store);
    return jsonRes({ record: store.attendanceByClass[classId][seatKey] });
  }

  // POST /api/classes/:classId/code/refresh
  const codeMatch = path.match(/^\/api\/classes\/([^/]+)\/code\/refresh$/);
  if (method === "POST" && codeMatch) {
    const classId = decodeURIComponent(codeMatch[1]);
    const nextCode = genCode4();
    store.classroomCodes[classId] = nextCode;
    saveStaticStore(store);
    return jsonRes({ classroomCode: nextCode });
  }

  // POST /api/classes/:classId/students
  const studentsMatch = path.match(/^\/api\/classes\/([^/]+)\/students$/);
  if (method === "POST" && studentsMatch) {
    const classId = decodeURIComponent(studentsMatch[1]);
    const student = { ...(body as unknown as StudentProfile), classId };
    if (!store.students.some((s) => s.id === student.id)) {
      store.students.push(student);
      saveStaticStore(store);
    }
    return jsonRes({ student }, 201);
  }

  // PATCH /api/students/:studentId
  const studentPatchMatch = path.match(/^\/api\/students\/([^/]+)$/);
  if (method === "PATCH" && studentPatchMatch) {
    const studentId = decodeURIComponent(studentPatchMatch[1]);
    let updated: StudentProfile | null = null;
    store.students = store.students.map((s) => {
      if (s.id !== studentId) return s;
      updated = { ...s, ...(body as Partial<StudentProfile>), id: s.id, classId: s.classId };
      return updated;
    });
    if (!updated) return jsonRes({ error: "生徒が見つかりません。" }, 404);
    saveStaticStore(store);
    return jsonRes({ student: updated });
  }

  return jsonRes({ error: "APIエンドポイントが見つかりません。" }, 404);
}

export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  if (isStaticHostMode()) {
    return handleStaticApi(input, init);
  }
  const res = await fetch(input, init);
  // If hosted on any other static host (404/405 HTML response for /api/*), switch cleanly to static localStorage mode
  if (
    (res.status === 404 || res.status === 405) &&
    input.startsWith("/api/") &&
    (res.headers.get("content-type") || "").includes("text/html")
  ) {
    staticModeDetected = true;
    return handleStaticApi(input, init);
  }
  return res;
}
