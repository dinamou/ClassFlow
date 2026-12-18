export type LessonStatus = "not_started" | "in_progress" | "taught";
export interface Lesson { id: string; unitId: string; title: string; page?: number; status: LessonStatus }
export interface Unit { id: string; title: string; lessons: Lesson[] }
export interface Textbook { id: string; title: string; grade: string; publisher: string; units: Unit[] }
export interface ClassGroup { id: string; name: string; grade: string; textbookId: string; studentCount: number }
