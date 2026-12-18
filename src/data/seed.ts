import type { ClassGroup } from "../types";
import { saveClasses, loadClasses } from "./database";
import { classes as sampleClasses } from "./demo";
/** Seed sample class shells once, but never overwrite a teacher's existing local data. */
export async function seedStarterWorkspace() {
  const current = await loadClasses();
  if (current.length === 0) await saveClasses(sampleClasses as ClassGroup[]);
}
