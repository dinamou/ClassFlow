import Database from "@tauri-apps/plugin-sql";
import { isTauri } from "@tauri-apps/api/core";
import type { ClassGroup, LessonStatus } from "../types";

const STORAGE_KEY = "classflow.local.v1";
type LocalState = { classes: ClassGroup[]; lessonProgress: Record<string, LessonStatus>; students: Student[] };
export interface Student { id: string; classId: string; fullName: string; code: string; createdAt: string }
let db: Database | null = null;
let mode: "sqlite" | "browser" = "browser";

function readLocal(): LocalState {
  try { const raw = localStorage.getItem(STORAGE_KEY); if (raw) return JSON.parse(raw) as LocalState; } catch { /* recover with a clean local state */ }
  return { classes: [], lessonProgress: {}, students: [] };
}
function writeLocal(state: LocalState) { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }

export async function initializeDatabase(): Promise<"sqlite" | "browser"> {
  if (isTauri()) {
    db = await Database.load("sqlite:classflow.db");
    await db.execute("PRAGMA foreign_keys = ON");
    await db.execute("CREATE TABLE IF NOT EXISTS classes (id TEXT PRIMARY KEY, name TEXT NOT NULL, grade TEXT NOT NULL, textbook_id TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
    await db.execute("CREATE TABLE IF NOT EXISTS students (id TEXT PRIMARY KEY, class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE, full_name TEXT NOT NULL, code TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
    await db.execute("CREATE TABLE IF NOT EXISTS lesson_progress (class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE, lesson_id TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('not_started','in_progress','taught')), updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(class_id, lesson_id))");
    await db.execute("CREATE TABLE IF NOT EXISTS attendance (id TEXT PRIMARY KEY, class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE, student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE, lesson_date TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('present','absent','late','excused')), UNIQUE(class_id, student_id, lesson_date))");
    await db.execute("CREATE TABLE IF NOT EXISTS assessment_results (id TEXT PRIMARY KEY, class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE, student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE, assessment_title TEXT NOT NULL, score REAL NOT NULL, max_score REAL NOT NULL, taken_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
    mode = "sqlite";
  } else { mode = "browser"; }
  return mode;
}
export function storageMode() { return mode; }

export async function saveClasses(classes: ClassGroup[]) {
  if (db) {
    for (const c of classes) await db.execute("INSERT INTO classes (id,name,grade,textbook_id) VALUES ($1,$2,$3,$4) ON CONFLICT(id) DO UPDATE SET name=excluded.name, grade=excluded.grade, textbook_id=excluded.textbook_id", [c.id,c.name,c.grade,c.textbookId]);
  } else { const s=readLocal(); s.classes=classes; writeLocal(s); }
}
export async function loadClasses(): Promise<ClassGroup[]> {
  if (db) { const rows=await db.select<Array<{id:string;name:string;grade:string;textbook_id:string}>>("SELECT c.id,c.name,c.grade,c.textbook_id,(SELECT COUNT(*) FROM students s WHERE s.class_id=c.id) AS student_count FROM classes c ORDER BY c.created_at"); return rows.map(r=>({id:r.id,name:r.name,grade:r.grade,textbookId:r.textbook_id,studentCount:Number((r as {student_count?:number}).student_count??0)})); }
  return readLocal().classes;
}
export async function saveLessonStatus(classId:string, lessonId:string, status:LessonStatus) {
  if (db) await db.execute("INSERT INTO lesson_progress (class_id,lesson_id,status) VALUES ($1,$2,$3) ON CONFLICT(class_id,lesson_id) DO UPDATE SET status=excluded.status, updated_at=CURRENT_TIMESTAMP",[classId,lessonId,status]);
  else { const s=readLocal(); s.lessonProgress[`${classId}::${lessonId}`]=status; writeLocal(s); }
}
export async function loadLessonStatuses(classId:string):Promise<Record<string,LessonStatus>> {
  if (db) { const rows=await db.select<Array<{lesson_id:string;status:LessonStatus}>>("SELECT lesson_id,status FROM lesson_progress WHERE class_id=$1",[classId]); return Object.fromEntries(rows.map(r=>[r.lesson_id,r.status])); }
  const s=readLocal(); const prefix=`${classId}::`; return Object.fromEntries(Object.entries(s.lessonProgress).filter(([k])=>k.startsWith(prefix)).map(([k,v])=>[k.slice(prefix.length),v]));
}
export async function addClass(c:ClassGroup) { const all=await loadClasses(); await saveClasses([...all,c]); }
export async function addStudent(student:Student) {
  if (db) await db.execute("INSERT INTO students (id,class_id,full_name,code) VALUES ($1,$2,$3,$4)",[student.id,student.classId,student.fullName,student.code]);
  else { const s=readLocal(); s.students.push(student); writeLocal(s); }
}
export async function loadStudents(classId:string):Promise<Student[]> {
  if (db) return db.select<Student[]>("SELECT id,class_id AS classId,full_name AS fullName,code,created_at AS createdAt FROM students WHERE class_id=$1 ORDER BY full_name",[classId]);
  return readLocal().students.filter(s=>s.classId===classId);
}
