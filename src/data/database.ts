import Dexie, { type Table } from "dexie";
import type { ClassGroup, LessonStatus } from "../types";

export interface Student { id: string; classId: string; fullName: string; code: string; createdAt: string; }
export type AttendanceStatus = "present" | "absent" | "late" | "excused";
interface AttendanceRecord { id:string; classId:string; studentId:string; date:string; status:AttendanceStatus; updatedAt:string; }
interface LessonProgressRecord { id: string; classId: string; lessonId: string; status: LessonStatus; updatedAt: string; }
export type SyncAction = "create" | "update" | "delete";
export interface SyncOperation {
  operationId: string;
  deviceId: string;
  entityType: "class" | "student" | "lesson_progress" | "attendance";
  entityId: string;
  action: SyncAction;
  baseVersion: number;
  payload: Record<string, unknown>;
  createdAt: string;
  state: "pending" | "conflict";
}
interface LegacyLocalState { classes?: ClassGroup[]; lessonProgress?: Record<string, LessonStatus>; students?: Student[]; }

class ClassFlowDatabase extends Dexie {
  classes!: Table<ClassGroup, string>;
  students!: Table<Student, string>;
  lessonProgress!: Table<LessonProgressRecord, string>;
  syncOutbox!: Table<SyncOperation, string>;
  attendance!: Table<AttendanceRecord, string>;
  constructor() {
    super("classflow-local");
    this.version(1).stores({
      classes: "id, textbookId",
      students: "id, classId, code",
      lessonProgress: "id, classId, lessonId, [classId+lessonId]",
    });
    this.version(2).stores({
      classes: "id, textbookId",
      students: "id, classId, code",
      lessonProgress: "id, classId, lessonId, [classId+lessonId]",
      syncOutbox: "operationId, deviceId, entityType, entityId, createdAt, state",
    });
    this.version(3).stores({ classes: "id, textbookId", students: "id, classId, code", lessonProgress: "id, classId, lessonId, [classId+lessonId]", syncOutbox: "operationId, deviceId, entityType, entityId, createdAt, state", attendance: "id, classId, studentId, date, [classId+date], [studentId+date]" });
  }
}
const db = new ClassFlowDatabase();
const LEGACY_STORAGE_KEY = "classflow.local.v2";
const MIGRATION_KEY = "classflow.indexeddb.migrated.v1";
const DEVICE_KEY = "classflow.device-id.v1";
let initialization: Promise<"indexeddb"> | undefined;

function getDeviceId(): string {
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id) { id = crypto.randomUUID(); localStorage.setItem(DEVICE_KEY, id); }
  return id;
}
async function queueOperation(entityType: SyncOperation["entityType"], entityId: string, action: SyncAction, payload: Record<string, unknown>): Promise<void> {
  const deviceId = getDeviceId();
  await db.syncOutbox.add({
    operationId: crypto.randomUUID(), deviceId, entityType, entityId, action,
    baseVersion: 0, payload, createdAt: new Date().toISOString(), state: "pending",
  });
}
async function migrateLegacyLocalStorage(): Promise<void> {
  if (typeof window === "undefined" || localStorage.getItem(MIGRATION_KEY) === "yes") return;
  const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
  if (!raw) { localStorage.setItem(MIGRATION_KEY, "yes"); return; }
  let legacy: LegacyLocalState;
  try { legacy = JSON.parse(raw) as LegacyLocalState; } catch { return; }
  await db.transaction("rw", db.classes, db.students, db.lessonProgress, async () => {
    if (await db.classes.count() === 0 && legacy.classes?.length) await db.classes.bulkPut(legacy.classes);
    if (await db.students.count() === 0 && legacy.students?.length) await db.students.bulkPut(legacy.students);
    if (await db.lessonProgress.count() === 0 && legacy.lessonProgress) {
      const records = Object.entries(legacy.lessonProgress).map(([key, status]) => {
        const separator = key.indexOf("::");
        const classId = separator >= 0 ? key.slice(0, separator) : "";
        const lessonId = separator >= 0 ? key.slice(separator + 2) : key;
        return { id: key, classId, lessonId, status, updatedAt: new Date().toISOString() };
      });
      await db.lessonProgress.bulkPut(records);
    }
  });
  // Retain the original key as a recovery backup.
  localStorage.setItem(MIGRATION_KEY, "yes");
}
export async function initializeDatabase(): Promise<"indexeddb"> {
  if (!initialization) {
    initialization = (async () => { await db.open(); await migrateLegacyLocalStorage(); return "indexeddb" as const; })().catch(error => { initialization = undefined; throw error; });
  }
  return initialization;
}
export function storageMode(): string { return "IndexedDB"; }
export async function saveClasses(classes: ClassGroup[]): Promise<void> {
  await initializeDatabase();
  await db.transaction("rw", db.classes, async () => { await db.classes.clear(); if (classes.length) await db.classes.bulkPut(classes); });
}
export async function loadClasses(): Promise<ClassGroup[]> { await initializeDatabase(); return db.classes.toArray(); }
export async function saveLessonStatus(classId: string, lessonId: string, status: LessonStatus): Promise<void> {
  await initializeDatabase();
  const id = `${classId}::${lessonId}`;
  const updatedAt = new Date().toISOString();
  await db.transaction("rw", db.lessonProgress, db.syncOutbox, async () => {
    const existing = await db.lessonProgress.get(id);
    await db.lessonProgress.put({ id, classId, lessonId, status, updatedAt });
    await queueOperation("lesson_progress", id, existing ? "update" : "create", { classId, lessonId, status, updatedAt });
  });
}
export async function loadLessonStatuses(classId: string): Promise<Record<string, LessonStatus>> {
  await initializeDatabase();
  const records = await db.lessonProgress.where("classId").equals(classId).toArray();
  return Object.fromEntries(records.map(({ lessonId, status }) => [lessonId, status]));
}
export async function addClass(classGroup: ClassGroup): Promise<void> {
  await initializeDatabase();
  await db.transaction("rw", db.classes, db.syncOutbox, async () => {
    const exists = await db.classes.get(classGroup.id);
    await db.classes.put(classGroup);
    await queueOperation("class", classGroup.id, exists ? "update" : "create", classGroup as unknown as Record<string, unknown>);
  });
}
export async function addStudent(student: Student): Promise<void> {
  await initializeDatabase();
  await db.transaction("rw", db.students, db.syncOutbox, async () => {
    const exists = await db.students.get(student.id);
    await db.students.put(student);
    await queueOperation("student", student.id, exists ? "update" : "create", student as unknown as Record<string, unknown>);
  });
}
export async function loadStudents(classId: string): Promise<Student[]> {
  await initializeDatabase();
  return db.students.where("classId").equals(classId).toArray();
}
export async function getPendingSyncOperations(limit = 100): Promise<SyncOperation[]> {
  await initializeDatabase();
  return db.syncOutbox.where("state").equals("pending").sortBy("createdAt").then(items => items.slice(0, limit));
}
export async function getPendingSyncCount(): Promise<number> {
  await initializeDatabase();
  return db.syncOutbox.where("state").equals("pending").count();
}
export async function acknowledgeSyncOperations(operationIds: string[]): Promise<void> {
  await initializeDatabase();
  await db.syncOutbox.bulkDelete(operationIds);
}
export async function markSyncConflict(operationId: string): Promise<void> {
  await initializeDatabase();
  await db.syncOutbox.update(operationId, { state: "conflict" });
}

export async function loadAttendance(classId:string,date:string):Promise<Record<string,AttendanceStatus>> {
 await initializeDatabase();
 const rows=await db.attendance.where("[classId+date]").equals([classId,date]).toArray();
 return Object.fromEntries(rows.map(r=>[r.studentId,r.status]));
}
export async function saveAttendance(classId:string,studentId:string,date:string,status:AttendanceStatus):Promise<void>{
 await initializeDatabase();
 const id=`${classId}::${date}::${studentId}`;
 const updatedAt=new Date().toISOString();
 await db.transaction("rw",db.attendance,db.syncOutbox,async()=>{
  await db.attendance.put({id,classId,studentId,date,status,updatedAt});
  await queueOperation("attendance",id,"update",{classId,studentId,date,status,updatedAt});
 });
}
