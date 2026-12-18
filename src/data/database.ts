import type { ClassGroup, LessonStatus } from "../types";
const STORAGE_KEY = "classflow.local.v2";
type LocalState = { classes: ClassGroup[]; lessonProgress: Record<string, LessonStatus>; students: Student[] };
export interface Student { id:string; classId:string; fullName:string; code:string; createdAt:string }
function readLocal():LocalState { try { const raw=localStorage.getItem(STORAGE_KEY); if(raw) return JSON.parse(raw) as LocalState; } catch { /* recover safely */ } return {classes:[],lessonProgress:{},students:[]}; }
function writeLocal(s:LocalState){ localStorage.setItem(STORAGE_KEY,JSON.stringify(s)); }
export async function initializeDatabase():Promise<"browser">{ return "browser"; }
export function storageMode(){ return "browser"; }
export async function saveClasses(classes:ClassGroup[]){const s=readLocal();s.classes=classes;writeLocal(s);}
export async function loadClasses():Promise<ClassGroup[]>{return readLocal().classes;}
export async function saveLessonStatus(classId:string,lessonId:string,status:LessonStatus){const s=readLocal();s.lessonProgress[`${classId}::${lessonId}`]=status;writeLocal(s);}
export async function loadLessonStatuses(classId:string):Promise<Record<string,LessonStatus>>{const s=readLocal(),prefix=`${classId}::`;return Object.fromEntries(Object.entries(s.lessonProgress).filter(([k])=>k.startsWith(prefix)).map(([k,v])=>[k.slice(prefix.length),v]));}
export async function addClass(c:ClassGroup){const all=await loadClasses();await saveClasses([...all,c]);}
export async function addStudent(student:Student){const s=readLocal();s.students.push(student);writeLocal(s);}
export async function loadStudents(classId:string):Promise<Student[]>{return readLocal().students.filter(s=>s.classId===classId);}
