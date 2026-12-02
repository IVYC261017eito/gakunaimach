export type WorkspaceTab =
  | "seating"
  | "matching"
  | "affinity"
  | "ai-planner"
  | "teacher-space"
  | "growth"
  | "plans"
  | "school-admin";

export type UserRole = "student" | "teacher";

export type ChatChannel =
  | "クラス全体"
  | "ゲーム・エンタメ"
  | "音楽・ライブ"
  | "スポーツ・部活"
  | "イラスト・読書";

export interface ChatMessage {
  id: string;
  classId: string;
  channel: ChatChannel;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  body: string;
  createdAt: string;
}

export interface ActiveChatUser {
  accountId: string;
  name: string;
  role: UserRole;
}

export interface HobbyMatchingGroup {
  id: string;
  classId: string;
  title: string;
  category: HobbyCategory;
  description: string;
  talkPrompt: string;
  creatorId: string;
  creatorName: string;
  creatorRole: UserRole;
  memberIds: string[];
  memberNames: string[];
  createdAt: string;
}

export interface LockedAccount {
  id: string;
  role: UserRole;
  name: string;
  classId: string;
  studentProfileId?: string;
}

export type AttendanceStatus = "未確認" | "出席" | "欠席" | "遅刻";
export type AttendanceMethod = "school_checkin" | "online_absence" | "teacher_manual" | null;

export interface AttendanceRecord {
  studentId: string;
  status: AttendanceStatus;
  updatedAt: string;
  method: AttendanceMethod;
  reason?: string;
  note?: string;
}

export interface SeatSlot {
  id: string;
  row: number;
  col: number;
  isEmptyDesk: boolean;
  seatNumber?: number;
  studentName: string;
  linkedStudentId?: string;
}

export interface ClassSeatingChart {
  rows: number;
  cols: number;
  slots: SeatSlot[];
  updatedAt: string;
  source: "manual" | "excel" | "photo";
}

export type HobbyCategory =
  | "ゲーム"
  | "音楽"
  | "スポーツ"
  | "イラスト・創作"
  | "アニメ・読書"
  | "カフェ・日常";

export interface HobbyTag {
  category: HobbyCategory;
  label: string;
}

export type ProfileVisibility = "class" | "same_hobby" | "carryover_ready";

export interface StudentProfile {
  id: string;
  classId: string;
  seatNumber: number;
  name: string;
  initials: string;
  avatarTone: string;
  hobbies: HobbyTag[];
  intro: string;
  talkPrompt: string;
  visibility: ProfileVisibility;
  joinedAt: string;
}

export interface SchoolClass {
  id: string;
  schoolName: string;
  name: string;
  teacherName: string;
  totalStudents: number;
  inviteCode: string;
  academicYear: number;
  termLabel: string;
}

export interface AiEventProposal {
  id?: string;
  title: string;
  subtitle: string;
  categoryFocus: string;
  durationLabel: string;
  teacherPrepTime: string;
  steps: string[];
  conversationPrompt: string;
  expectedOutcome: string;
  adoptedAt?: string;
}

export interface TeacherAnnouncement {
  id: string;
  classId: string;
  author: string;
  title: string;
  body: string;
  postedAt: string;
  tag: string;
  reactions: number;
  reactedByMe?: boolean;
}

export interface AnonymousQuestion {
  id: string;
  classId: string;
  category: "クラス交流" | "学校生活" | "相談・配慮";
  body: string;
  postedAt: string;
  status: "未回答" | "回答済み" | "窓口案内";
  teacherReply?: string;
  escalationNote?: string;
}

export interface ClassPoll {
  id: string;
  classId: string;
  question: string;
  closesAt: string;
  options: Array<{
    id: string;
    label: string;
    votes: number;
  }>;
  votedOptionId?: string;
  createdBy?: string;
  createdAt?: string;
}

export interface TermMetricSnapshot {
  term: "新学期 (4月)" | "中間 (7月)" | "学期末 (現在)";
  talkableRate: number;
  sharedHobbyRate: number;
  comfortRate: number;
  respondentCount: number;
}
