import "dotenv/config";
import crypto from "crypto";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer, WebSocket } from "ws";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface StoredClass {
  id: string;
  schoolName: string;
  name: string;
  teacherName: string;
  totalStudents: number;
  inviteCode: string;
  academicYear: number;
  termLabel: string;
}

interface StoredStudent {
  id: string;
  classId: string;
  seatNumber: number;
  name: string;
  initials: string;
  avatarTone: string;
  hobbies: Array<{ category: string; label: string }>;
  intro: string;
  talkPrompt: string;
  visibility: string;
  joinedAt: string;
}

interface StoredAccount {
  id: string;
  role: "student" | "teacher";
  name: string;
  passwordHash: string;
  salt: string;
  classId: string;
  studentProfileId?: string;
  createdAt: string;
}

interface StoredChatMessage {
  id: string;
  classId: string;
  channel: string;
  senderId: string;
  senderName: string;
  senderRole: "student" | "teacher";
  body: string;
  createdAt: string;
}

interface StoredSeatSlot {
  id: string;
  row: number;
  col: number;
  isEmptyDesk: boolean;
  seatNumber?: number;
  studentName: string;
  linkedStudentId?: string;
}

interface StoredSeatingChart {
  rows: number;
  cols: number;
  slots: StoredSeatSlot[];
  updatedAt: string;
  source: "manual" | "excel" | "photo";
}

interface StoredAttendanceRecord {
  studentId: string;
  status: string;
  updatedAt: string;
  method: string | null;
  reason?: string;
  note?: string;
}

interface StoredHobbyGroup {
  id: string;
  classId: string;
  title: string;
  category: string;
  description: string;
  talkPrompt: string;
  creatorId: string;
  creatorName: string;
  creatorRole: "student" | "teacher";
  memberIds: string[];
  memberNames: string[];
  createdAt: string;
}

interface StoredSession {
  accountId: string;
  createdAt: string;
}

interface StoredPollOption {
  id: string;
  label: string;
  votes: number;
}

interface StoredPoll {
  id: string;
  classId: string;
  question: string;
  closesAt: string;
  options: StoredPollOption[];
  votesByAccount: Record<string, string>;
  createdBy: string;
  createdAt: string;
}

interface StoreState {
  seeded?: boolean;
  accounts: StoredAccount[];
  sessions: Record<string, StoredSession>;
  classes: StoredClass[];
  students: StoredStudent[];
  chatMessages: StoredChatMessage[];
  hobbyGroups: StoredHobbyGroup[];
  polls: StoredPoll[];
  seatingCharts: Record<string, StoredSeatingChart | null>;
  attendanceByClass: Record<string, Record<string, StoredAttendanceRecord>>;
  classroomCodes: Record<string, string>;
}

const STORE_DIR = path.resolve(__dirname, "data");
const STORE_FILE = path.join(STORE_DIR, "hobby-link-store.json");

function generate4DigitCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function hashPassword(password: string, existingSalt?: string): { salt: string; hash: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHash, "hex");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function sanitizeAccount(acc: StoredAccount) {
  return {
    id: acc.id,
    role: acc.role,
    name: acc.name,
    classId: acc.classId,
    studentProfileId: acc.studentProfileId,
  };
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return fenced ? fenced[1].trim() : trimmed;
}

function loadStore(): StoreState {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, "utf-8");
      const parsed = JSON.parse(raw) as Partial<StoreState>;
      return {
        seeded: typeof parsed.seeded === "boolean" ? parsed.seeded : false,
        accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
        sessions:
          parsed.sessions && typeof parsed.sessions === "object" ? parsed.sessions : {},
        classes: Array.isArray(parsed.classes) ? parsed.classes : [],
        students: Array.isArray(parsed.students) ? parsed.students : [],
        chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages : [],
        hobbyGroups: Array.isArray(parsed.hobbyGroups) ? parsed.hobbyGroups : [],
        polls: Array.isArray(parsed.polls) ? parsed.polls : [],
        seatingCharts:
          parsed.seatingCharts && typeof parsed.seatingCharts === "object"
            ? parsed.seatingCharts
            : {},
        attendanceByClass:
          parsed.attendanceByClass && typeof parsed.attendanceByClass === "object"
            ? parsed.attendanceByClass
            : {},
        classroomCodes:
          parsed.classroomCodes && typeof parsed.classroomCodes === "object"
            ? parsed.classroomCodes
            : {},
      };
    }
  } catch {
    // Fallback to empty store
  }
  return {
    seeded: false,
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

function saveStore(state: StoreState) {
  try {
    if (!fs.existsSync(STORE_DIR)) {
      fs.mkdirSync(STORE_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_FILE, JSON.stringify(state, null, 2), "utf-8");
  } catch {
    // Ignore read-only filesystem errors in ephemeral sandboxes
  }
}

const DEFAULT_SEED_CLASSES: StoredClass[] = [
  {
    id: "1A",
    schoolName: "桜ヶ丘高等学校",
    name: "1年A組",
    teacherName: "佐藤 健太 先生",
    totalStudents: 32,
    inviteCode: "SAKU-1A-2026",
    academicYear: 2026,
    termLabel: "2学期・交流定着期",
  },
  {
    id: "1B",
    schoolName: "桜ヶ丘高等学校",
    name: "1年B組",
    teacherName: "高橋 美咲 先生",
    totalStudents: 31,
    inviteCode: "SAKU-1B-2026",
    academicYear: 2026,
    termLabel: "2学期・交流定着期",
  },
  {
    id: "2A",
    schoolName: "桜ヶ丘高等学校",
    name: "2年A組",
    teacherName: "中村 亮介 先生",
    totalStudents: 30,
    inviteCode: "SAKU-2A-2026",
    academicYear: 2026,
    termLabel: "クラス替え引き継ぎ済み",
  },
];

const DEFAULT_SEED_POLLS: StoredPoll[] = [
  {
    id: "poll-1",
    classId: "1A",
    question: "次のLHR交流企画（25分）でやってみたいテーマは？",
    closesAt: "今週金曜 17:00締切",
    options: [
      { id: "opt-1", label: "おすすめ曲・ゲーム・本を1分で紹介し合うミニプレゼン", votes: 14 },
      { id: "opt-2", label: "共通の趣味以外で「意外な共通点」を探すビンゴ", votes: 11 },
      { id: "opt-3", label: "席替え前の4人ランダム雑談タイム", votes: 5 },
    ],
    votesByAccount: {},
    createdBy: "佐藤 健太 先生",
    createdAt: "08:30",
  },
  {
    id: "poll-1b",
    classId: "1B",
    question: "放課後の教室開放で増やしてほしい活動は？",
    closesAt: "来週月曜 17:00締切",
    options: [
      { id: "opt-b1", label: "静かな自習・読書タイム", votes: 12 },
      { id: "opt-b2", label: "文化祭準備・雑談スペース", votes: 13 },
    ],
    votesByAccount: {},
    createdBy: "高橋 美咲 先生",
    createdAt: "08:35",
  },
];

const store: StoreState = loadStore();
if (!store.seeded && store.classes.length === 0) {
  store.classes = [...DEFAULT_SEED_CLASSES];
  store.polls = [...DEFAULT_SEED_POLLS];
  store.classroomCodes = { "1A": "4821", "1B": "7394", "2A": "5160" };
  store.seeded = true;
  saveStore(store);
}

function issueSessionToken(account: StoredAccount): string {
  const token = crypto.randomBytes(32).toString("hex");
  store.sessions[token] = {
    accountId: account.id,
    createdAt: new Date().toISOString(),
  };
  saveStore(store);
  return token;
}

const SESSION_COOKIE_NAME = "hl_session";

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const out: Record<string, string> = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function setSessionCookie(req: Request, res: Response, token: string) {
  const protoHeader = String(req.headers["x-forwarded-proto"] || "").toLowerCase();
  const isHttps = req.secure || protoHeader.includes("https");
  const maxAge = 60 * 60 * 24 * 365; // 1 year persistent session
  const attrs = isHttps
    ? `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=None; Partitioned`
    : `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax`;
  res.setHeader("Set-Cookie", attrs);
}

function clearSessionCookie(req: Request, res: Response) {
  const protoHeader = String(req.headers["x-forwarded-proto"] || "").toLowerCase();
  const isHttps = req.secure || protoHeader.includes("https");
  const attrs = isHttps
    ? `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
    : `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`;
  res.setHeader("Set-Cookie", attrs);
}

function resolveSessionTokenFromRequest(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const t = authHeader.slice(7).trim();
    if (t) return t;
  }
  const cookies = parseCookies(req);
  return cookies[SESSION_COOKIE_NAME] || null;
}

function resolveWorkspaceActor(req: Request): { id: string; role: "teacher" | "student"; name: string } {
  const token = resolveSessionTokenFromRequest(req);
  const session = token ? store.sessions[token] : undefined;
  const account = session ? store.accounts.find((a) => a.id === session.accountId) : undefined;
  if (account) {
    return { id: account.id, role: account.role, name: account.name };
  }
  const headerRole = String(req.headers["x-workspace-role"] || "").toLowerCase();
  if (headerRole === "student") {
    return { id: "workspace-student", role: "student", name: "生徒" };
  }
  return { id: "workspace-teacher", role: "teacher", name: "担任の先生" };
}

function serializePoll(poll: StoredPoll, accountId?: string) {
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

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error("GEMINI_API_KEY_MISSING");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

async function generateContentWithRetry(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI["models"]["generateContent"]>[0],
  maxAttempts = 2
) {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await ai.models.generateContent(params);
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes("503") ||
        msg.includes("502") ||
        msg.includes("UNAVAILABLE") ||
        msg.includes("ECONNRESET") ||
        msg.includes("ETIMEDOUT");
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
    }
  }
  throw lastErr;
}

function handleGeminiError(res: Response, err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  if (message === "GEMINI_API_KEY_MISSING") {
    return res.status(500).json({
      error: "AI機能のAPIキーが設定されていません。Settings > Secrets パネルで GEMINI_API_KEY を設定してください。",
    });
  }
  if (
    message.includes("403") ||
    message.includes("PERMISSION_DENIED") ||
    message.includes("API_KEY_INVALID") ||
    message.includes("API key not valid")
  ) {
    return res.status(403).json({
      error: "Gemini APIキーの認証に失敗しました。Settings > Secrets パネルのキー設定を確認してください。",
    });
  }
  if (message.includes("429") || message.includes("RESOURCE_EXHAUSTED")) {
    return res.status(429).json({
      error: "AIリクエストの上限に達しました。しばらく待ってから再試行してください。",
    });
  }
  if (message.includes("404") || message.includes("NOT_FOUND")) {
    return res.status(502).json({
      error: "AIモデルの呼び出しに失敗しました（モデル設定を確認してください）。",
    });
  }
  return res.status(500).json({
    error: `AI提案の生成中にエラーが発生しました: ${message}`,
  });
}

interface WsClientMeta {
  ws: WebSocket;
  classId: string;
  accountId: string;
  name: string;
  role: "student" | "teacher";
}

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "12mb" }));

  // Same-origin CSRF check on cookie-authenticated mutations
  app.use("/api", (req: Request, res: Response, next: NextFunction) => {
    if (req.method === "POST" || req.method === "PUT" || req.method === "PATCH" || req.method === "DELETE") {
      const origin = req.headers.origin;
      if (origin) {
        const expectedHost = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
        try {
          const originHost = new URL(origin).host;
          if (expectedHost && originHost !== expectedHost) {
            return res.status(403).json({ error: "不正な送信元からのリクエストです。" });
          }
        } catch {
          return res.status(403).json({ error: "不正なOriginヘッダーです。" });
        }
      }
    }
    return next();
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: "/ws" });
  const connectedClients = new Map<WebSocket, WsClientMeta>();

  function getActiveUsersForClass(classId: string) {
    const seen = new Map<string, { accountId: string; name: string; role: "student" | "teacher" }>();
    for (const meta of connectedClients.values()) {
      if (meta.classId === classId && meta.ws.readyState === WebSocket.OPEN) {
        seen.set(meta.accountId, {
          accountId: meta.accountId,
          name: meta.name,
          role: meta.role,
        });
      }
    }
    return Array.from(seen.values());
  }

  function broadcastToClass(classId: string, payload: unknown) {
    const serialized = JSON.stringify(payload);
    for (const meta of connectedClients.values()) {
      if (meta.classId === classId && meta.ws.readyState === WebSocket.OPEN) {
        meta.ws.send(serialized);
      }
    }
  }

  function broadcastAll(payload: unknown) {
    const serialized = JSON.stringify(payload);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    }
  }

  wss.on("connection", (ws: WebSocket) => {
    ws.on("message", (rawData) => {
      try {
        const msg = JSON.parse(String(rawData)) as {
          type: string;
          classId?: string;
          accountId?: string;
          name?: string;
          role?: "student" | "teacher";
          id?: string;
          channel?: string;
          senderId?: string;
          senderName?: string;
          senderRole?: "student" | "teacher";
          body?: string;
        };

        if (msg.type === "join" && msg.classId && msg.accountId && msg.name && msg.role) {
          const prev = connectedClients.get(ws);
          const prevClassId = prev?.classId;
          connectedClients.set(ws, {
            ws,
            classId: msg.classId,
            accountId: msg.accountId,
            name: msg.name,
            role: msg.role,
          });

          if (prevClassId && prevClassId !== msg.classId) {
            broadcastToClass(prevClassId, {
              type: "presence",
              activeUsers: getActiveUsersForClass(prevClassId),
            });
          }

          const classMessages = store.chatMessages.filter((m) => m.classId === msg.classId);
          ws.send(
            JSON.stringify({
              type: "init",
              messages: classMessages,
              activeUsers: getActiveUsersForClass(msg.classId),
            })
          );

          broadcastToClass(msg.classId, {
            type: "presence",
            activeUsers: getActiveUsersForClass(msg.classId),
          });
          return;
        }

        if (
          msg.type === "chat:send" &&
          msg.id &&
          msg.classId &&
          msg.channel &&
          msg.senderId &&
          msg.senderName &&
          msg.senderRole &&
          msg.body?.trim()
        ) {
          // Idempotency guard against duplicate message IDs
          if (store.chatMessages.some((m) => m.id === msg.id)) {
            return;
          }
          const now = new Date();
          const hh = String(now.getHours()).padStart(2, "0");
          const mm = String(now.getMinutes()).padStart(2, "0");
          const saved: StoredChatMessage = {
            id: msg.id,
            classId: msg.classId,
            channel: msg.channel,
            senderId: msg.senderId,
            senderName: msg.senderName,
            senderRole: msg.senderRole,
            body: msg.body.trim().slice(0, 1000),
            createdAt: `${hh}:${mm}`,
          };
          store.chatMessages.push(saved);
          saveStore(store);
          broadcastToClass(msg.classId, {
            type: "chat:message",
            message: saved,
          });
        }
      } catch {
        // Ignore malformed WS payloads
      }
    });

    ws.on("close", () => {
      const meta = connectedClients.get(ws);
      connectedClients.delete(ws);
      if (meta) {
        broadcastToClass(meta.classId, {
          type: "presence",
          activeUsers: getActiveUsersForClass(meta.classId),
        });
      }
    });
  });

  // --- Password-Authenticated Account Creation & Login API ---

  app.post("/api/auth/register", (req: Request, res: Response) => {
    const body = req.body as {
      role?: string;
      name?: string;
      password?: string;
      schoolName?: string;
      className?: string;
      totalStudents?: number;
      classId?: string;
      inviteCode?: string;
      seatNumber?: number;
      hobbies?: Array<{ category: string; label: string }>;
      intro?: string;
      talkPrompt?: string;
    };

    const role = body.role === "teacher" ? "teacher" : body.role === "student" ? "student" : null;
    const cleanName = typeof body.name === "string" ? body.name.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!role) {
      return res.status(400).json({ error: "利用区分（生徒または先生）を選択してください。" });
    }
    if (!cleanName || cleanName.length > 40) {
      return res.status(400).json({ error: "名前を40文字以内で入力してください。" });
    }
    if (password.length < 4 || password.length > 128) {
      return res.status(400).json({ error: "パスワードは4文字以上128文字以内で設定してください。" });
    }

    if (role === "teacher") {
      const schoolName = typeof body.schoolName === "string" ? body.schoolName.trim() : "";
      const className = typeof body.className === "string" ? body.className.trim() : "";
      if (!schoolName || !className) {
        return res.status(400).json({ error: "学校名と作成するクラス名を入力してください。" });
      }

      const duplicate = store.accounts.some(
        (acc) => acc.role === "teacher" && acc.name === cleanName
      );
      if (duplicate) {
        return res.status(409).json({
          error:
            "同じ名前の先生アカウントがすでに作成されています。「ログイン（作成済み）」からパスワードでログインしてください。",
        });
      }

      const newClass: StoredClass = {
        id: `cls-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        schoolName,
        name: className,
        teacherName: cleanName,
        totalStudents: Math.max(5, Math.min(60, Number(body.totalStudents) || 32)),
        inviteCode: `HL-${Math.floor(1000 + Math.random() * 9000)}`,
        academicYear: 2026,
        termLabel: "新学期スタート",
      };

      const { salt, hash } = hashPassword(password);
      const newAccount: StoredAccount = {
        id: `acc-teacher-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: "teacher",
        name: cleanName,
        passwordHash: hash,
        salt,
        classId: newClass.id,
        createdAt: new Date().toISOString(),
      };

      store.classes.push(newClass);
      store.classroomCodes[newClass.id] = generate4DigitCode();
      store.accounts.push(newAccount);
      saveStore(store);
      broadcastAll({ type: "class:created", schoolClass: newClass });

      const token = issueSessionToken(newAccount);
      setSessionCookie(req, res, token);
      return res.status(201).json({
        token,
        account: sanitizeAccount(newAccount),
        schoolClass: newClass,
        allClasses: store.classes,
      });
    }

    // Student account creation -> join existing teacher-created class
    const targetClass = store.classes.find((c) => c.id === body.classId);
    if (!targetClass) {
      return res.status(404).json({
        error: "参加するクラスが見つかりません。クラスは先生のみ作成できます。",
      });
    }

    const inviteInput = typeof body.inviteCode === "string" ? body.inviteCode.trim().toUpperCase() : "";
    if (inviteInput && inviteInput !== targetClass.inviteCode.toUpperCase()) {
      return res.status(400).json({ error: "入力された招待コードがクラスと一致しません。" });
    }

    const duplicateStudent = store.accounts.some(
      (acc) => acc.role === "student" && acc.classId === targetClass.id && acc.name === cleanName
    );
    if (duplicateStudent) {
      return res.status(409).json({
        error:
          "このクラスには同じ名前のアカウントがすでに作成されています。「ログイン（作成済み）」からパスワードでログインしてください。",
      });
    }

    const validHobbies = Array.isArray(body.hobbies)
      ? body.hobbies
          .filter(
            (h) =>
              h &&
              typeof h.category === "string" &&
              typeof h.label === "string" &&
              h.label.trim().length > 0
          )
          .slice(0, 6)
          .map((h) => ({ category: h.category.trim(), label: h.label.trim() }))
      : [];

    const studentProfileId = `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newStudent: StoredStudent = {
      id: studentProfileId,
      classId: targetClass.id,
      seatNumber: Math.max(1, Math.min(60, Number(body.seatNumber) || 1)),
      name: cleanName,
      initials: cleanName.slice(0, 2).toUpperCase(),
      avatarTone: "bg-blue-600 text-white",
      hobbies: validHobbies,
      intro: typeof body.intro === "string" && body.intro.trim() ? body.intro.trim() : "よろしくお願いします！",
      talkPrompt:
        typeof body.talkPrompt === "string" && body.talkPrompt.trim()
          ? body.talkPrompt.trim()
          : "共通の趣味について",
      visibility: "class",
      joinedAt: new Date().toISOString().slice(0, 10),
    };

    const { salt, hash } = hashPassword(password);
    const newAccount: StoredAccount = {
      id: studentProfileId,
      role: "student",
      name: cleanName,
      passwordHash: hash,
      salt,
      classId: targetClass.id,
      studentProfileId,
      createdAt: new Date().toISOString(),
    };

    store.students.push(newStudent);
    store.accounts.push(newAccount);
    saveStore(store);
    broadcastToClass(targetClass.id, { type: "student:joined", student: newStudent });

    const token = issueSessionToken(newAccount);
    setSessionCookie(req, res, token);
    return res.status(201).json({
      token,
      account: sanitizeAccount(newAccount),
      schoolClass: targetClass,
      allClasses: [targetClass],
      studentProfile: newStudent,
    });
  });

  app.post("/api/auth/login", (req: Request, res: Response) => {
    const body = req.body as {
      name?: string;
      password?: string;
      role?: string;
    };
    const cleanName = typeof body.name === "string" ? body.name.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const roleFilter =
      body.role === "teacher" || body.role === "student" ? body.role : undefined;

    if (!cleanName || !password) {
      return res.status(400).json({ error: "名前とパスワードを入力してください。" });
    }

    const candidates = store.accounts.filter(
      (acc) => acc.name === cleanName && (!roleFilter || acc.role === roleFilter)
    );
    const matched = candidates.find((acc) => verifyPassword(password, acc.salt, acc.passwordHash));

    if (!matched) {
      return res.status(401).json({
        error:
          "名前またはパスワードが正しくありません。まだアカウントを作っていない場合は「アカウント作成（初回）」から作成してください。",
      });
    }

    const schoolClass =
      store.classes.find((c) => c.id === matched.classId) ?? store.classes[0];
    if (!schoolClass) {
      return res.status(404).json({ error: "所属クラスの情報が見つかりませんでした。" });
    }

    const studentProfile = matched.studentProfileId
      ? store.students.find((s) => s.id === matched.studentProfileId)
      : undefined;

    const token = issueSessionToken(matched);
    setSessionCookie(req, res, token);
    return res.json({
      token,
      account: sanitizeAccount(matched),
      schoolClass,
      allClasses: matched.role === "teacher" ? store.classes : [schoolClass],
      studentProfile,
    });
  });

  app.get("/api/auth/session", (req: Request, res: Response) => {
    const token = resolveSessionTokenFromRequest(req);
    if (!token) {
      return res.json({ authenticated: false });
    }
    const session = store.sessions[token];
    if (!session) {
      return res.json({ authenticated: false });
    }
    const account = store.accounts.find((a) => a.id === session.accountId);
    if (!account) {
      return res.json({ authenticated: false });
    }
    const schoolClass =
      store.classes.find((c) => c.id === account.classId) ?? store.classes[0];
    if (!schoolClass) {
      return res.json({ authenticated: false });
    }
    const studentProfile = account.studentProfileId
      ? store.students.find((s) => s.id === account.studentProfileId)
      : undefined;

    return res.json({
      authenticated: true,
      token,
      account: sanitizeAccount(account),
      schoolClass,
      allClasses: account.role === "teacher" ? store.classes : [schoolClass],
      studentProfile,
    });
  });

  // --- Authoritative Class & Student Registry API ---

  app.get("/api/classes", (_req: Request, res: Response) => {
    return res.json({ classes: store.classes });
  });

  app.post("/api/classes", (req: Request, res: Response) => {
    const actor = resolveWorkspaceActor(req);
    if (actor.role !== "teacher") {
      return res.status(403).json({
        error: "クラスの新規作成は先生モードのみ許可されています。",
      });
    }

    const { schoolName, name, teacherName, totalStudents } = req.body as {
      schoolName?: string;
      name?: string;
      teacherName?: string;
      totalStudents?: number;
    };

    if (!schoolName?.trim() || !name?.trim()) {
      return res.status(400).json({ error: "学校名とクラス名を入力してください。" });
    }

    const newClass: StoredClass = {
      id: `cls-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      schoolName: schoolName.trim(),
      name: name.trim(),
      teacherName: teacherName?.trim() || actor.name || "担任の先生",
      totalStudents: Math.max(5, Math.min(60, Number(totalStudents) || 32)),
      inviteCode: `HL-${Math.floor(1000 + Math.random() * 9000)}`,
      academicYear: 2026,
      termLabel: "新学期スタート",
    };

    store.classes.push(newClass);
    store.classroomCodes[newClass.id] = generate4DigitCode();
    store.seeded = true;
    saveStore(store);
    broadcastAll({ type: "class:created", schoolClass: newClass });
    return res.status(201).json({ schoolClass: newClass });
  });

  app.delete("/api/classes/:classId", (req: Request, res: Response) => {
    const classId = String(req.params.classId);
    const actor = resolveWorkspaceActor(req);
    if (actor.role !== "teacher") {
      return res.status(403).json({ error: "クラスの削除は先生モードのみ許可されています。" });
    }
    if (!store.classes.some((c) => c.id === classId)) {
      return res.status(404).json({ error: "指定されたクラスが見つかりません。" });
    }

    store.classes = store.classes.filter((c) => c.id !== classId);
    store.students = store.students.filter((s) => s.classId !== classId);
    store.chatMessages = store.chatMessages.filter((m) => m.classId !== classId);
    store.hobbyGroups = store.hobbyGroups.filter((g) => g.classId !== classId);
    store.polls = store.polls.filter((p) => p.classId !== classId);
    delete store.seatingCharts[classId];
    delete store.attendanceByClass[classId];
    delete store.classroomCodes[classId];

    // Remove student accounts tied to deleted class and their sessions
    const removedStudentAccountIds = new Set(
      store.accounts
        .filter((a) => a.role === "student" && a.classId === classId)
        .map((a) => a.id)
    );
    store.accounts = store.accounts.filter((a) => !removedStudentAccountIds.has(a.id));

    if (store.classes.length === 0) {
      // No classes left: reset teacher accounts & sessions for a clean start
      store.accounts = [];
      store.sessions = {};
      clearSessionCookie(req, res);
    } else {
      const fallbackClassId = store.classes[0].id;
      store.accounts = store.accounts.map((a) =>
        a.role === "teacher" && a.classId === classId ? { ...a, classId: fallbackClassId } : a
      );
      for (const [sessToken, sess] of Object.entries(store.sessions)) {
        if (removedStudentAccountIds.has(sess.accountId)) {
          delete store.sessions[sessToken];
        }
      }
    }

    saveStore(store);
    broadcastAll({
      type: "class:deleted",
      classId,
      remainingClasses: store.classes,
    });
    return res.json({ deletedId: classId, remainingClasses: store.classes });
  });

  app.get("/api/classes/:classId/state", (req: Request, res: Response) => {
    const classId = String(req.params.classId);
    const token = resolveSessionTokenFromRequest(req);
    const session = token ? store.sessions[token] : undefined;
    const accountId = session?.accountId;

    const students = store.students.filter((s) => s.classId === classId);
    const chatMessages = store.chatMessages.filter((m) => m.classId === classId);
    const hobbyGroups = store.hobbyGroups.filter((g) => g.classId === classId);
    const polls = store.polls
      .filter((p) => p.classId === classId)
      .map((p) => serializePoll(p, accountId));
    const seatingChart = store.seatingCharts[classId] ?? null;
    const attendanceMap = store.attendanceByClass[classId] ?? {};
    if (!store.classroomCodes[classId]) {
      store.classroomCodes[classId] = generate4DigitCode();
      saveStore(store);
    }
    const classroomCode = store.classroomCodes[classId];
    return res.json({
      students,
      chatMessages,
      hobbyGroups,
      polls,
      seatingChart,
      attendanceMap,
      classroomCode,
    });
  });

  // Teacher-created Dynamic Class Polls
  app.post("/api/classes/:classId/polls", (req: Request, res: Response) => {
    const classId = String(req.params.classId);
    const actor = resolveWorkspaceActor(req);

    if (actor.role !== "teacher") {
      return res.status(403).json({ error: "アンケートの作成は先生モードのみ可能です。" });
    }
    if (!store.classes.some((c) => c.id === classId)) {
      return res.status(404).json({ error: "指定されたクラスが見つかりません。" });
    }

    const { question, options, closesAt, createdBy } = req.body as {
      question?: string;
      options?: string[];
      closesAt?: string;
      createdBy?: string;
    };

    const cleanQuestion = (question || "").trim();
    const cleanOptions = Array.isArray(options)
      ? options.map((o) => String(o || "").trim()).filter(Boolean).slice(0, 6)
      : [];

    if (!cleanQuestion) {
      return res.status(400).json({ error: "アンケートの質問内容を入力してください。" });
    }
    if (cleanOptions.length < 2) {
      return res.status(400).json({ error: "選択肢を2つ以上入力してください。" });
    }

    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");

    const poll: StoredPoll = {
      id: `poll-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      classId,
      question: cleanQuestion,
      closesAt: (closesAt || "").trim() || "回答受付中",
      options: cleanOptions.map((label, idx) => ({
        id: `opt-${idx + 1}-${Math.random().toString(36).slice(2, 5)}`,
        label,
        votes: 0,
      })),
      votesByAccount: {},
      createdBy: (createdBy || "").trim() || actor.name,
      createdAt: `${hh}:${mm}`,
    };

    store.polls.unshift(poll);
    saveStore(store);
    broadcastToClass(classId, {
      type: "poll:created",
      classId,
      poll: serializePoll(poll),
    });
    return res.status(201).json({ poll: serializePoll(poll, actor.id) });
  });

  app.post("/api/polls/:pollId/vote", (req: Request, res: Response) => {
    const pollId = String(req.params.pollId);
    const actor = resolveWorkspaceActor(req);
    const { optionId, voterId } = req.body as { optionId?: string; voterId?: string };

    const effectiveVoterId = (voterId || "").trim() || actor.id;
    if (!optionId) {
      return res.status(400).json({ error: "投票する選択肢を指定してください。" });
    }

    const pollIndex = store.polls.findIndex((p) => p.id === pollId);
    if (pollIndex < 0) {
      return res.status(404).json({ error: "アンケートが見つかりません。" });
    }

    const poll = store.polls[pollIndex];
    if (!poll.options.some((o) => o.id === optionId)) {
      return res.status(400).json({ error: "指定された選択肢が見つかりません。" });
    }

    const prevOptionId = poll.votesByAccount[effectiveVoterId];
    if (prevOptionId !== optionId) {
      poll.votesByAccount[effectiveVoterId] = optionId;
      poll.options = poll.options.map((opt) => {
        if (opt.id === optionId) return { ...opt, votes: opt.votes + 1 };
        if (opt.id === prevOptionId) return { ...opt, votes: Math.max(0, opt.votes - 1) };
        return opt;
      });
      store.polls[pollIndex] = poll;
      saveStore(store);
      broadcastToClass(poll.classId, {
        type: "poll:updated",
        classId: poll.classId,
        poll: serializePoll(poll),
      });
    }

    return res.json({ poll: serializePoll(poll, effectiveVoterId) });
  });

  app.delete("/api/polls/:pollId", (req: Request, res: Response) => {
    const pollId = String(req.params.pollId);
    const actor = resolveWorkspaceActor(req);

    if (actor.role !== "teacher") {
      return res.status(403).json({ error: "アンケートの削除は先生モードのみ可能です。" });
    }

    const target = store.polls.find((p) => p.id === pollId);
    if (!target) {
      return res.status(404).json({ error: "アンケートが見つかりません。" });
    }

    store.polls = store.polls.filter((p) => p.id !== pollId);
    saveStore(store);
    broadcastToClass(target.classId, {
      type: "poll:deleted",
      classId: target.classId,
      pollId,
    });
    return res.json({ deletedId: pollId });
  });

  // Hobby Matching Groups: Both students AND teachers can create & join
  app.post("/api/classes/:classId/hobby-groups", (req: Request, res: Response) => {
    const classId = String(req.params.classId);
    const exists = store.classes.some((c) => c.id === classId);
    if (!exists) {
      return res.status(404).json({ error: "指定されたクラスが見つかりません。" });
    }
    const { title, category, description, talkPrompt, creatorId, creatorName, creatorRole } =
      req.body as {
        title?: string;
        category?: string;
        description?: string;
        talkPrompt?: string;
        creatorId?: string;
        creatorName?: string;
        creatorRole?: "student" | "teacher";
      };

    if (!title?.trim() || !category?.trim() || !creatorId || !creatorName) {
      return res.status(400).json({ error: "マッチングのタイトルとカテゴリを入力してください。" });
    }

    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");

    const group: StoredHobbyGroup = {
      id: `hg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      classId,
      title: title.trim(),
      category: category.trim(),
      description: description?.trim() || "共通の趣味で気軽に話しましょう！",
      talkPrompt: talkPrompt?.trim() || "好きな作品やきっかけ",
      creatorId,
      creatorName,
      creatorRole: creatorRole === "teacher" ? "teacher" : "student",
      memberIds: [creatorId],
      memberNames: [creatorName],
      createdAt: `${hh}:${mm}`,
    };

    store.hobbyGroups.unshift(group);
    saveStore(store);
    broadcastToClass(classId, { type: "hobby-group:created", classId, group });
    return res.status(201).json({ group });
  });

  app.post("/api/hobby-groups/:groupId/toggle-join", (req: Request, res: Response) => {
    const groupId = String(req.params.groupId);
    const { accountId, accountName } = req.body as {
      accountId?: string;
      accountName?: string;
    };
    if (!accountId || !accountName) {
      return res.status(400).json({ error: "アカウント情報が不足しています。" });
    }

    let updated: StoredHobbyGroup | null = null;
    store.hobbyGroups = store.hobbyGroups.map((g) => {
      if (g.id !== groupId) return g;
      const idx = g.memberIds.indexOf(accountId);
      if (idx >= 0) {
        const nextIds = g.memberIds.filter((id) => id !== accountId);
        const nextNames = g.memberNames.filter((_, i) => i !== idx);
        updated = { ...g, memberIds: nextIds, memberNames: nextNames };
      } else {
        updated = {
          ...g,
          memberIds: [...g.memberIds, accountId],
          memberNames: [...g.memberNames, accountName],
        };
      }
      return updated;
    });

    if (!updated) {
      return res.status(404).json({ error: "趣味マッチングが見つかりません。" });
    }
    const savedGroup = updated as StoredHobbyGroup;
    saveStore(store);
    broadcastToClass(savedGroup.classId, {
      type: "hobby-group:updated",
      classId: savedGroup.classId,
      group: savedGroup,
    });
    return res.json({ group: savedGroup });
  });

  app.put("/api/classes/:classId/seating", (req: Request, res: Response) => {
    const classId = String(req.params.classId);
    const chart = req.body as StoredSeatingChart;
    if (!chart || !Array.isArray(chart.slots) || !chart.rows || !chart.cols) {
      return res.status(400).json({ error: "座席表データが不正です。" });
    }
    store.seatingCharts[classId] = chart;
    saveStore(store);
    broadcastToClass(classId, { type: "seating:updated", classId, seatingChart: chart });
    return res.json({ seatingChart: chart });
  });

  app.delete("/api/classes/:classId/seating", (req: Request, res: Response) => {
    const classId = String(req.params.classId);
    store.seatingCharts[classId] = null;
    saveStore(store);
    broadcastToClass(classId, { type: "seating:updated", classId, seatingChart: null });
    return res.json({ seatingChart: null });
  });

  app.put("/api/classes/:classId/attendance/:seatKey", (req: Request, res: Response) => {
    const classId = String(req.params.classId);
    const seatKey = String(req.params.seatKey);
    const record = req.body as StoredAttendanceRecord;
    if (!record || !record.status) {
      return res.status(400).json({ error: "出欠データが不正です。" });
    }
    if (!store.attendanceByClass[classId]) {
      store.attendanceByClass[classId] = {};
    }
    store.attendanceByClass[classId][seatKey] = { ...record, studentId: seatKey };
    saveStore(store);
    broadcastToClass(classId, {
      type: "attendance:updated",
      classId,
      seatKey,
      record: store.attendanceByClass[classId][seatKey],
    });
    return res.json({ record: store.attendanceByClass[classId][seatKey] });
  });

  app.post("/api/classes/:classId/code/refresh", (req: Request, res: Response) => {
    const classId = String(req.params.classId);
    const { role } = req.body as { role?: string };
    if (role !== "teacher") {
      return res.status(403).json({ error: "出席コードの再発行は先生のみ可能です。" });
    }
    const nextCode = generate4DigitCode();
    store.classroomCodes[classId] = nextCode;
    saveStore(store);
    broadcastToClass(classId, { type: "code:updated", classId, classroomCode: nextCode });
    return res.json({ classroomCode: nextCode });
  });

  app.post("/api/classes/:classId/students", (req: Request, res: Response) => {
    const classId = String(req.params.classId);
    const exists = store.classes.some((c) => c.id === classId);
    if (!exists) {
      return res.status(404).json({ error: "指定されたクラスが見つかりません。" });
    }
    const student = req.body as StoredStudent;
    if (!student?.id || !student?.name?.trim()) {
      return res.status(400).json({ error: "生徒プロフィール情報が不足しています。" });
    }
    if (!store.students.some((s) => s.id === student.id)) {
      const normalized = { ...student, classId };
      store.students.push(normalized);
      saveStore(store);
      broadcastToClass(classId, { type: "student:joined", student: normalized });
    }
    return res.status(201).json({ student });
  });

  app.patch("/api/students/:studentId", (req: Request, res: Response) => {
    const studentId = String(req.params.studentId);
    const patch = req.body as Partial<StoredStudent>;
    let updated: StoredStudent | null = null;
    store.students = store.students.map((s) => {
      if (s.id !== studentId) return s;
      updated = { ...s, ...patch, id: s.id, classId: s.classId };
      return updated;
    });
    if (!updated) {
      if (patch.classId && patch.name) {
        updated = {
          id: studentId,
          classId: patch.classId,
          seatNumber: Number(patch.seatNumber) || 1,
          name: patch.name,
          initials: patch.initials || patch.name.slice(0, 2),
          avatarTone: patch.avatarTone || "bg-blue-600 text-white",
          hobbies: Array.isArray(patch.hobbies) ? patch.hobbies : [],
          intro: patch.intro || "",
          talkPrompt: patch.talkPrompt || "",
          visibility: patch.visibility || "class",
          joinedAt: patch.joinedAt || new Date().toISOString().slice(0, 10),
        };
        store.students.push(updated);
      } else {
        return res.status(404).json({ error: "生徒が見つかりません。" });
      }
    }
    saveStore(store);
    const target = updated as StoredStudent;
    broadcastToClass(target.classId, { type: "student:updated", student: target });
    return res.json({ student: target });
  });

  // 1. AI Class Event Proposal Endpoint
  app.post("/api/ai/propose-events", async (req: Request, res: Response) => {
    try {
      const {
        className,
        studentCount,
        hobbySummary,
        goal,
        durationMinutes,
        teacherNote,
      } = req.body as {
        className?: string;
        studentCount?: number;
        hobbySummary?: Array<{ category: string; count: number; topKeywords: string[] }>;
        goal?: string;
        durationMinutes?: number;
        teacherNote?: string;
      };

      if (!className) {
        return res.status(400).json({ error: "クラス情報が必要です。" });
      }

      const ai = getGeminiClient();
      const normalizedSummary = Array.isArray(hobbySummary) ? hobbySummary : [];
      const totalHobbyEntries = normalizedSummary.reduce((sum, item) => sum + (item.count || 0), 0);
      const summaryText =
        normalizedSummary.length > 0 && totalHobbyEntries > 0
          ? normalizedSummary
              .map(
                (item) =>
                  `${item.category}: ${item.count}名（主なキーワード: ${
                    item.topKeywords.length > 0 ? item.topKeywords.join("・") : "未入力"
                  }）`
              )
              .join("\n")
          : "まだ生徒の趣味タグ登録が少ないため、誰でも気軽に参加できる初期アイスブレイク寄りの交流企画を提案してください。";

      const prompt = [
        `あなたは日本の中学校・高校の学級経営を支援する教育ファシリテーターです。`,
        `以下のクラスデータを分析し、教師がすぐに授業（SHR・LHR・学級活動）で実施できる交流企画を3つ提案してください。`,
        ``,
        `【クラス情報】`,
        `クラス名: ${className}（登録生徒数: ${studentCount ?? 0}名）`,
        `企画の目的: ${goal || "異なる趣味を持つ生徒同士の自然な交流"}`,
        `想定時間: ${durationMinutes ?? 25}分`,
        teacherNote ? `先生の要望・配慮事項: ${teacherNote}` : "",
        ``,
        `【クラス内の趣味分布】`,
        summaryText,
        ``,
        `【必須条件】`,
        `- 生徒の個人名や成績・交友関係をランク付けする内容は絶対に含めないこと。`,
        `- 内向的な生徒やまだ友達が少ない生徒も無理なく参加できるルール設計にすること。`,
        `- 1つは「同じ趣味グループ内」、1つは「異なる趣味グループ間の共通点発見」、1つは「クラス全体参加型」の切り口を含めること。`,
      ]
        .filter(Boolean)
        .join("\n");

      const response = await generateContentWithRetry(ai, {
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING, description: "企画タイトル（20文字前後）" },
                subtitle: { type: Type.STRING, description: "狙いと概要（40文字程度）" },
                categoryFocus: { type: Type.STRING, description: "対象となる趣味領域や交流タイプ" },
                durationLabel: { type: Type.STRING, description: "所要時間（例: 25分 / LHR前半）" },
                teacherPrepTime: { type: Type.STRING, description: "先生の事前準備（例: 準備5分・黒板のみ）" },
                steps: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "進行ステップ（3〜4項目）",
                },
                conversationPrompt: {
                  type: Type.STRING,
                  description: "生徒に配る・黒板に書く最初の質問例",
                },
                expectedOutcome: {
                  type: Type.STRING,
                  description: "期待されるクラスへの効果",
                },
              },
              required: [
                "title",
                "subtitle",
                "categoryFocus",
                "durationLabel",
                "teacherPrepTime",
                "steps",
                "conversationPrompt",
                "expectedOutcome",
              ],
            },
          },
        },
      });

      const raw = extractJsonText(response.text ?? "[]");
      const parsed = JSON.parse(raw);
      const proposals = Array.isArray(parsed)
        ? parsed.map((p: Record<string, unknown>) => ({
            title: String(p.title || "クラス交流企画"),
            subtitle: String(p.subtitle || ""),
            categoryFocus: String(p.categoryFocus || "クラス交流"),
            durationLabel: String(p.durationLabel || `${durationMinutes ?? 25}分`),
            teacherPrepTime: String(p.teacherPrepTime || "準備5分"),
            steps: Array.isArray(p.steps) ? p.steps.map(String) : [],
            conversationPrompt: String(p.conversationPrompt || ""),
            expectedOutcome: String(p.expectedOutcome || ""),
          }))
        : [];
      return res.json({ proposals });
    } catch (err) {
      return handleGeminiError(res, err);
    }
  });

  // 2. AI Cross-Hobby Icebreaker Bridge Endpoint
  app.post("/api/ai/icebreaker-bridge", async (req: Request, res: Response) => {
    try {
      const { studentAName, studentAHobbies, studentBName, studentBHobbies } = req.body as {
        studentAName?: string;
        studentAHobbies?: string[];
        studentBName?: string;
        studentBHobbies?: string[];
      };

      if (!studentAName || !studentBName) {
        return res.status(400).json({ error: "生徒のプロフィール情報が不足しています。" });
      }

      const ai = getGeminiClient();
      const prompt = [
        `学校のクラス内で、まだあまり話したことがない生徒同士が自然に会話できる「話しかけのきっかけ」を3つ提案してください。`,
        ``,
        `自分（${studentAName}）の趣味: ${(studentAHobbies ?? []).join("、") || "未登録"}`,
        `相手（${studentBName}）の趣味: ${(studentBHobbies ?? []).join("、") || "未登録"}`,
        ``,
        `条件:`,
        `- 日本の中高生が休み時間や移動教室でそのまま口に出せる自然で押し付けがましくないトーン。`,
        `- 共通の趣味がある場合は深掘り質問、異なる趣味の場合は意外な接点（例: ゲームBGMと音楽、部活と作品など）を見つけること。`,
      ].join("\n");

      const response = await generateContentWithRetry(ai, {
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              bridgePoint: {
                type: Type.STRING,
                description: "2人の間で見つかった意外な共通点・接点の要約（1文）",
              },
              starters: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    situation: { type: Type.STRING, description: "話しかける場面（例: 休み時間、授業後）" },
                    line: { type: Type.STRING, description: "自然な一言フレーズ" },
                  },
                  required: ["situation", "line"],
                },
              },
            },
            required: ["bridgePoint", "starters"],
          },
        },
      });

      const raw = extractJsonText(response.text ?? "{}");
      const bridge = JSON.parse(raw);
      return res.json(bridge);
    } catch (err) {
      return handleGeminiError(res, err);
    }
  });

  // 3. AI Teacher Reply Draft & Safety Triage Endpoint
  app.post("/api/ai/draft-teacher-reply", async (req: Request, res: Response) => {
    try {
      const { className, questionText, category } = req.body as {
        className?: string;
        questionText?: string;
        category?: string;
      };

      if (!questionText) {
        return res.status(400).json({ error: "質問内容が空です。" });
      }

      const ai = getGeminiClient();
      const prompt = [
        `あなたは${className || "高校"}の担任教師をサポートするアシスタントです。`,
        `クラスの匿名質問箱に届いた以下の投稿に対する、丁寧で安心感のある返信下書きを作成してください。`,
        ``,
        `カテゴリ: ${category || "クラス生活"}`,
        `生徒からの投稿: 「${questionText}」`,
        ``,
        `ルール:`,
        `- 生徒の気持ちを否定せず、クラス全体の安心感につながる温かい言葉遣いにする。`,
        `- もし内容がいじめ・深刻な人間関係の悩み・体調やメンタルの不調など個別配慮が必要なサインを含む場合は、needsEscalation を true にし、学校指定の相談窓口（担任への個別相談やスクールカウンセラー）への案内文を含めること。`,
      ].join("\n");

      const response = await generateContentWithRetry(ai, {
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              draftReply: { type: Type.STRING, description: "クラス全体または投稿者へ返す返信案" },
              needsEscalation: {
                type: Type.BOOLEAN,
                description: "個別相談窓口（スクールカウンセラー等）への案内を推奨するか",
              },
              teacherGuidance: {
                type: Type.STRING,
                description: "担任向けの配慮ポイント（1〜2文）",
              },
            },
            required: ["draftReply", "needsEscalation", "teacherGuidance"],
          },
        },
      });

      const raw = extractJsonText(response.text ?? "{}");
      const result = JSON.parse(raw);
      return res.json(result);
    } catch (err) {
      return handleGeminiError(res, err);
    }
  });

  // Ensure unmatched /api/* endpoints & Express JSON errors always return JSON (never HTML <!doctype>)
  app.use("/api", (_req: Request, res: Response) => {
    return res.status(404).json({ error: "APIエンドポイントが見つかりません。" });
  });

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith("/api")) {
      const e = err as { status?: number; type?: string; message?: string };
      if (e?.type === "entity.too.large") {
        return res.status(413).json({
          error: "送信データサイズが大きすぎます。",
        });
      }
      if (e?.type === "entity.parse.failed" || err instanceof SyntaxError) {
        return res.status(400).json({ error: "送信されたデータのJSON形式が不正です。" });
      }
      return res.status(e?.status || 500).json({
        error: e?.message || "API処理中にサーバーエラーが発生しました。",
      });
    }
    return next(err);
  });

  // Vite middleware for dev or static dist for production
  if (process.env.NODE_ENV !== "production") {
    const { createServer } = await import("vite");
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("/{*path}", (_req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`HOBBY LINK server + WebSocket listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
