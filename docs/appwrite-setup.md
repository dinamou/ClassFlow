# ClassFlow — Appwrite Cloud setup

This repository is designed for Appwrite Cloud with a local-first PWA. IndexedDB remains the source for immediate classroom interactions; Appwrite is the authenticated cloud replica and cross-device sync service.

## 1. Project setup

1. Create an Appwrite Cloud project in Frankfurt (proposed starting region; test latency from Morocco before production).
2. Add the deployed ClassFlow origin as a Web platform. For GitHub Pages, register the exact origin and confirm the project platform permits the deployed path.
3. Copy the project endpoint and project ID into a local `.env.local` using `.env.example` as a template.
4. Do not create or expose an API key in the browser. Privileged administration and server-side tasks must use Appwrite Functions with narrowly scoped server credentials.

## 2. TablesDB database

Create a database named `classflow`. Use stable IDs for the following tables.

| Table ID | Purpose | Important columns |
|---|---|---|
| profiles | User profile and role | userId, fullName, role |
| schools | Organisation tenant | name, status |
| school_members | User membership | schoolId, userId, role |
| devices | Registered client devices | userId, deviceId, lastSeenAt |
| academic_years | School year | schoolId, name, startDate, endDate |
| classes | Teaching groups | schoolId, teacherId, academicYearId, name, grade, textbookId |
| students | Student identity | schoolId, fullName, studentCode |
| class_enrolments | Class membership | classId, studentId, active |
| textbooks | Shared catalogue | title, grade, publisher, edition, curriculumVersion |
| units | Textbook units | textbookId, title, sequence |
| lessons | Textbook lessons | unitId, title, sequence, page |
| lesson_resources | Files and teaching materials | lessonId, resourceType, storageFileId |
| lesson_progress | Class-specific lesson status | classId, lessonId, status, version, updatedAt, updatedBy |
| teaching_sessions | Classroom events | classId, lessonId, startedAt, endedAt |
| attendance | Attendance events | sessionId, studentId, status, recordedAt, recordedBy |
| assessments | Class assessments | classId, title, type, assessmentDate |
| assessment_sections | Assessment parts | assessmentId, title, maxScore |
| student_results | Class-specific results | assessmentId, studentId, score, version, updatedAt |
| sync_operations | Idempotent sync receipts | operationId, deviceId, entityType, entityId, appliedAt |

Add indexes for every frequently filtered foreign key (schoolId, teacherId, classId, studentId, textbookId, unitId, lessonId, assessmentId) and for sync cursor/time fields.

## 3. Tenant and access rules

- Every school-owned row carries a `schoolId`; a teacher's personal workspace is represented as a one-teacher school/tenant.
- School membership is explicit in `school_members`. A user can belong to more than one school.
- Teachers can access only classes assigned to them or explicitly shared with them by their school.
- School administrators can access only their own school's records.
- Shared textbook catalogue records are read-only for ordinary teachers. Only authorised content editors can publish changes.
- Students must not receive teacher-only notes, answer keys, class analytics or other students' records.
- Enable row-level permissions and verify them with separate teacher accounts before production.
- Never rely on hiding UI controls as an access-control mechanism.

## 4. Storage buckets

Create private buckets for lesson resources, worksheets, assessment attachments and teacher uploads. Apply access based on the linked lesson, class or school. Cache only resources the teacher explicitly downloads for offline use.

## 5. Offline sync contract

Each local mutation is written to IndexedDB and an outbox record in the same local transaction. The sync worker later pushes pending operations in dependency order and pulls server changes using a durable cursor.

Every operation includes:
- operationId (unique and stable across retries)
- deviceId
- entityType and entityId
- action (create, update, delete)
- baseVersion
- payload
- createdAt

Server processing must be idempotent. A repeated operationId must return its original acknowledgement, not create a duplicate. Deletes use tombstones until all relevant devices have advanced past the deletion.

Conflict policy:
- Attendance: preserve events; reconcile duplicate submissions using stable event IDs.
- Marks/results: do not silently overwrite; flag conflicting edits for teacher review.
- Lesson progress: versioned update with a clear latest state and retained change history.
- Shared textbook content: server-published version wins; local edits are not permitted.

Realtime is only a wake-up signal to trigger a pull. It is not the durable change log or sole sync mechanism. Retry with exponential backoff and expose pending, synced and conflict states in the UI.

## 6. Environment variables

Only the public endpoint and project ID belong in the browser build:
- `VITE_APPWRITE_ENDPOINT`
- `VITE_APPWRITE_PROJECT_ID`

Never add an Appwrite API key to a Vite environment variable. Vite exposes `VITE_*` values to every browser user.

## 7. Release gates

Do not enable cloud sync for real teacher data until:
- Auth, row permissions and school isolation are tested.
- A server-side idempotent sync endpoint or equivalent safe processing path is implemented.
- Offline create/update/delete, reconnect, retry and two-device conflict tests pass.
- A backup and restore procedure has been tested.
