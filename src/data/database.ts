import Dexie, { type Table } from "dexie";
import type { ClassGroup, LessonStatus } from "../types";

export interface Student {
  id: string;
  classId: string;
  fullName: string;
  code: string;
  createdAt: string;
}

interface LessonProgressRecord {
  id: string;
  classId: string;
  lessonId: string;
  status: LessonStatus;
  updatedAt: string;
}

interface LegacyLocalState {
  classes?: ClassGroup[];
  lessonProgress?: Record<string, LessonStatus>;
  students?: Student[];
}

class ClassFlowDatabase extends Dexie {
  classes!: Table<ClassGroup, string>;
  students!: Table<Student, string>;
  lessonProgress!: Table<LessonProgressRecord, string>;

  constructor() {
    super("classflow-local");
    this.version(1).stores({
      classes: "id, textbookId",
      students: "id, classId, code",
      lessonProgress: "id, classId, lessonId, [classId+lessonId]",
    });
  }
}

const db = new ClassFlowDatabase();
const LEGACY_STORAGE_KEY = "classflow.local.v2";
const MIGRATION_KEY = "classflow.indexeddb.migrated.v1";
let initialization: Promise<"indexeddb"> | undefined;

async function migrateLegacyLocalStorage(): Promise<void> {
  if (typeof window === "undefined" || localStorage.getItem(MIGRATION_KEY) === "yes") return;

  const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
  if (!raw) {
    localStorage.setItem(MIGRATION_KEY, "yes");
    return;
  }

  let legacy: LegacyLocalState;
  try {
    legacy = JSON.parse(raw) as LegacyLocalState;
  } catch {
    // Keep malformed legacy data untouched so it can be recovered manually.
    return;
  }

  await db.transaction("rw", db.classes, db.students, db.lessonProgress, async () => {
    if (await db.classes.count() === 0 && legacy.classes?.length) {
      await db.classes.bulkPut(legacy.classes);
    }
    if (await db.students.count() === 0 && legacy.students?.length) {
      await db.students.bulkPut(legacy.students);
    }
    if (await db.lessonProgress.count() === 0 && legacy.lessonProgress) {
      const records = Object.entries(legacy.lessonProgress).map(([key, status]) => {
        const separator = key.indexOf("::");
        const classId = separator >= 0 ? key.slice(0, separator) : "";
        const lessonId = separator >= 0 ? key.slice(separator + 2) : key;
        return {
          id: key,
          classId,
          lessonId,
          status,
          updatedAt: new Date().toISOString(),
        };
      });
      await db.lessonProgress.bulkPut(records);
    }
  });

  // The old key is deliberately retained as a recovery backup.
  localStorage.setItem(MIGRATION_KEY, "yes");
}

export async function initializeDatabase(): Promise<"indexeddb"> {
  if (!initialization) {
    initialization = (async () => {
      await db.open();
      await migrateLegacyLocalStorage();
      return "indexeddb" as const;
    })().catch((error) => {
      initialization = undefined;
      throw error;
    });
  }
  return initialization;
}

export function storageMode(): string {
  return "IndexedDB";
}

export async function saveClasses(classes: ClassGroup[]): Promise<void> {
  await initializeDatabase();
  await db.transaction("rw", db.classes, async () => {
    await db.classes.clear();
    if (classes.length) await db.classes.bulkPut(classes);
  });
}

export async function loadClasses(): Promise<ClassGroup[]> {
  await initializeDatabase();
  return db.classes.toArray();
}

export async function saveLessonStatus(classId: string, lessonId: string, status: LessonStatus): Promise<void> {
  await initializeDatabase();
  const id = `${classId}::${lessonId}`;
  await db.lessonProgress.put({ id, classId, lessonId, status, updatedAt: new Date().toISOString() });
}

export async function loadLessonStatuses(classId: string): Promise<Record<string, LessonStatus>> {
  await initializeDatabase();
  const records = await db.lessonProgress.where("classId").equals(classId).toArray();
  return Object.fromEntries(records.map(({ lessonId, status }) => [lessonId, status]));
}

export async function addClass(classGroup: ClassGroup): Promise<void> {
  await initializeDatabase();
  await db.classes.put(classGroup);
}

export async function addStudent(student: Student): Promise<void> {
  await initializeDatabase();
  await db.students.put(student);
}

export async function loadStudents(classId: string): Promise<Student[]> {
  await initializeDatabase();
  return db.students.where("classId").equals(classId).toArray();
}
