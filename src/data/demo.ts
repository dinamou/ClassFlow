import type { ClassGroup, Textbook } from "../types";
// Demonstration-only content. Replace with complete, source-verified textbook records before classroom use.
export const textbooks: Textbook[] = [{ id: "spotlight-1", title: "Spotlight 1", grade: "1AC", publisher: "Catalogue sample", units: [{ id: "u-welcome", title: "Welcome to English", lessons: [{id:"welcome-1",unitId:"u-welcome",title:"Hello!",page:6,status:"not_started"},{id:"welcome-2",unitId:"u-welcome",title:"Welcome to English!",page:10,status:"not_started"}] }] }];
export const classes: ClassGroup[] = [{id:"class-1",name:"1AC – Group A",grade:"1AC",textbookId:"spotlight-1",studentCount:28},{id:"class-2",name:"1AC – Group B",grade:"1AC",textbookId:"spotlight-1",studentCount:24}];
