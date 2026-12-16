## Context

มี Better Auth 1.7.30 (user/session/account/verification), Hono, OpenAPI/SDK และ migration `0000`–`0001` อยู่แล้ว ยังไม่มี Organization, Project หรือ Work Item Client ฝั่ง Web และ Expo เรียก `GET /api/v1/me` ผ่าน `@platform/sdk` ได้ ตรวจแล้วว่า `better-auth/plugins/organization` มีใน 1.7.30 พร้อม route สร้าง องค์กร เชิญ ตอบรับ ปฏิเสธ และนำสมาชิกออก ต้องตรวจพฤติกรรมจริงตอน implement (ดู tasks 1.1) ก่อนพึ่งคุณสมบัติที่ยังไม่เห็นจากโค้ด

## Goals / Non-Goals

**Goals:** ทำให้ AC-01–AC-06 ผ่านด้วยเส้นทางเดียว โดยตรวจสิทธิ์ที่ server ทุกคำขอ และให้ฐานข้อมูลช่วยกันข้อมูลข้าม Workspace

**Non-Goals:** ดูรายการใน proposal ส่วน "ไม่รวม" Design นี้ไม่วางโครงสำหรับ offline, Sprint หรือ workflow แบบกำหนดเอง

## Decisions

### 1. Workspace = Better Auth Organization
ใช้ organization plugin สำหรับ Workspace, Member, Invitation ตาม ADR 002 บทบาทใช้ค่าเริ่มต้น `owner`, `admin`, `member` ไม่ใช้ Team หรือ dynamic access control Client เรียก `/api/auth/organization/*` สำหรับสร้าง เชิญ และตอบรับ ส่วน `/api/v1` เป็นของ Project/Work Item เท่านั้น เส้นทาง Better Auth ไม่อยู่ใน OpenAPI ของเรา ให้ระบุข้อนี้ใน README และให้ `@platform/auth-client` ครอบการเรียก เพื่อไม่ให้ Web และ Expo เขียนซ้ำ

WFI-003 ครอบ endpoint ต่อจาก `/api/auth/organization/` ตาม method จริงของ 1.7.30:
- GET `list`, `list-members`, `get-full-organization`, `get-active-member`, `list-user-invitations` (ใช้ session ห้ามส่ง `?email=`)
- POST `create`, `invite-member`, `accept-invitation`, `reject-invitation`, `remove-member` (`memberIdOrEmail` ใช้ member ID หรืออีเมล)

HTTP ส่ง object หรือ array โดยตรง ไม่มี `data` ครอบ ผลตอบรับมี `invitation` และ `member`

### 2. คำเชิญไม่ใช้อีเมลจริง
Better Auth ตั้ง `emailVerified=false` เมื่อสมัคร แต่ค่าเริ่มต้นของ plugin ตรวจค่านี้เมื่อ list-user-invitations, accept และ reject จึงใช้ `databaseHooks.user.create.before` คืน `{ data: { ...user, emailVerified: true } }` เฉพาะบัญชีใหม่ใน local dev ไม่มีการแก้บัญชีเดิม ต้องถอด hook และเปลี่ยนเป็นการยืนยันจริงก่อนใช้นอก dev ห้ามนำฐานทดสอบไปใช้จริง

ไม่ตั้ง `sendInvitationEmail` ผู้ถูกเชิญเห็นคำเชิญผ่าน `list-user-invitations` หลังเข้าสู่ระบบ จึงไม่ต้องพึ่ง AWS หรือ SMTP ตาม Constitution ข้อ 5 ความเสี่ยง: บัญชีที่ยังไม่ยืนยันอีเมลสมัครด้วยอีเมลของผู้อื่นแล้วรับคำเชิญได้ ยอมรับได้เฉพาะการพัฒนาในเครื่อง เจ้าของยืนยันแล้วเมื่อ 15 ธันวาคม 2026 ว่าไม่บังคับยืนยันอีเมลและรับรู้ว่าใช้ได้เฉพาะการพัฒนาในเครื่อง ต้องทบทวนก่อนเปิดใช้นอกเครื่อง

### 3. การตรวจสิทธิ์ทุกคำขอจากฐานข้อมูล
ทุก handler เรียก application service ที่ทำตามลำดับ: session → หา resource ด้วย `id` ร่วมกับ `workspace_id` ที่ได้จาก membership ของผู้ใช้ (ไม่ใช่ค่าจาก client) → ตรวจบทบาท → business rule ถ้าผู้ใช้ไม่ได้เป็นสมาชิกหรือ resource ไม่อยู่ใน Workspace ที่ระบุ ตอบ 404 เหมือนกันทุกกรณี เพื่อไม่เปิดเผยว่ามี ID นั้นอยู่ สมาชิกที่ถูกนำออกเสียสิทธิ์ในคำขอถัดไปเพราะอ่านตาราง `member` ทุกครั้ง ไม่เก็บบทบาทใน session หรือ cache

บทบาท: `owner`/`admin` สร้าง Project สร้างและมอบหมายงาน และเปลี่ยนสถานะงานใดก็ได้ใน Workspace; `member` เปลี่ยนสถานะได้เฉพาะงานที่ตนรับผิดชอบ และอ่านงานของ Workspace ได้ เจ้าของยืนยันแล้วเมื่อ 15 ธันวาคม 2026 ไม่ใช่ข้อสมมติที่รอการตัดสินใจ การเปลี่ยนภายหลังต้องแก้กฎใน `domain` ที่เดียวและบันทึกใน ADR

WFI-005 ให้ application เรียกกฎ domain สำหรับสร้าง Project เอง เพราะ plugin ไม่รู้จัก Project: `member` ได้ 403 และไม่บันทึกข้อมูล

### 4. Schema (schema `platform`)
- Better Auth organization: `organization`, `member`, `invitation` และคอลัมน์ `activeOrganizationId` ใน `session` ให้เขียน Drizzle schema ตาม schema ที่ plugin ประกาศในรุ่นนี้ แล้วตรวจกับ Better Auth ด้วยการรัน flow จริง (เหมือน FND-012)
- `project(id, workspace_id → organization.id, name, created_by, created_at)` มี `UNIQUE (id, workspace_id)`
- `work_item(id, workspace_id, project_id, title, status, assignee_id, version, created_by, created_at, updated_at)` มี FK แบบรวม `(project_id, workspace_id) → project(id, workspace_id)` และ `UNIQUE (id, workspace_id)` สถานะเป็น text พร้อม CHECK ค่าตามชุดใน spec `version` เริ่ม 1 และเพิ่มทุกครั้งที่เปลี่ยน
- `status_transition(id, workspace_id, work_item_id, actor_id, from_status, to_status, operation_id, occurred_at)` มี FK แบบรวม `(work_item_id, workspace_id) → work_item(id, workspace_id)`
- `operation(workspace_id, actor_id, operation_id, request_hash, response_status, response_body, created_at)` PK `(workspace_id, actor_id, operation_id)`
- `outbox_event(id, workspace_id, type, version, actor_id, correlation_id, occurred_at, payload, published_at)` ตามหัวข้อ 5 ของ Blueprint ใน Sprint นี้เขียนอย่างเดียว ยังไม่มีผู้อ่าน เวลาเก็บเป็น UTC (`timestamptz`)

FK แบบรวมทำให้ PostgreSQL ปฏิเสธข้อมูลข้าม Workspace แม้โค้ดผิด (spec tenant-isolation ข้อ 2) การมอบหมายตรวจว่า assignee เป็นสมาชิกใน `member` ในแอปพลิเคชัน เพราะ FK ไป `member` โดยตรงใช้ตรวจการนำออกภายหลังไม่ได้

### 5. เปลี่ยนสถานะ: transaction เดียว กันซ้ำด้วยตาราง `operation`
`POST /api/v1/workspaces/{workspaceId}/work-items/{workItemId}/status` รับ `{operationId, expectedVersion, status}` ใช้ POST เพื่อไม่ต้องแก้ CORS ที่อนุญาตเฉพาะ GET/POST
ใน transaction เดียว: `INSERT … ON CONFLICT DO NOTHING` ลง `operation` → ถ้าแถวมีอยู่แล้ว เทียบ `request_hash` (เหมือนกัน: ตอบ response เดิม, ต่างกัน: 409) → ถ้าเป็นแถวใหม่ ล็อกแถวงานด้วย `FOR UPDATE` ตรวจ version (ไม่ตรง: 409 และ rollback ทั้ง transaction รวมแถว `operation`) ตรวจสถานะต่างจากเดิม (422) อัปเดตงาน เพิ่ม `status_transition` และ `outbox_event` แล้วบันทึก response ลง `operation` คำขอที่ล้มเหลวจึงไม่ใช้ operation ID ไป ผู้เรียกลองใหม่ด้วย ID เดิมได้ การส่งพร้อมกันถูกจัดลำดับด้วย unique key ของ `operation` ตรวจด้วยคำขอขนานจริงใน tasks

AC-05 จำกัดการส่งซ้ำที่ผู้ใช้และ Workspace เดิม ดังนั้น actor ต่างกันใช้ operation ID เดียวกันได้ แต่ต้องตรวจสิทธิ์และ version ใหม่ ห้ามคืนผลของ actor แรก

### 6. ชั้นโค้ด
`packages/domain` เก็บกฎที่ไม่พึ่ง Hono/Drizzle/AWS: ชุดสถานะ การตัดสินว่าเปลี่ยนได้หรือไม่ และสิทธิ์ตามบทบาท `packages/application` เก็บ use case ที่รับ port ของที่เก็บข้อมูล (Constitution ข้อ 1) Drizzle implementation อยู่ใน `packages/db` Hono handler บางเท่านั้น เพิ่มเฉพาะที่ใช้ในเส้นทางนี้

### 7. Contract และ client
งานใหม่คืน `version: 1` client ต้องส่ง `expectedVersion: 1` เมื่อเปลี่ยนครั้งแรก จากนั้นใช้ version ล่าสุดที่อ่านได้

เพิ่ม Zod schema ใน `@platform/contracts` สร้าง route ใน `@hono/zod-openapi` และเพิ่มเมธอดใน `@platform/sdk` ตามรูปแบบ `me()` Response ถูก validate ที่ runtime Endpoint ใหม่ทั้งหมด: `POST/GET /workspaces/{id}/projects`, `POST/GET /workspaces/{id}/work-items`, `GET /workspaces/{id}/work-items/{id}` พร้อมประวัติ, `POST …/status`, `GET /me/work-items` การเพิ่ม endpoint ไม่ทำให้ client รุ่นเดิมเสียหาย

Web: หน้าสร้าง/เลือก Workspace, สร้าง Project และงาน เชิญ ตอบรับ มอบหมาย และหน้าประวัติ Mobile: My Work และเปลี่ยนสถานะ ไม่ทำ Board, Quick Create หรือ Inbox ใน Sprint นี้ ใช้ SecureStore และ API URL แยก iOS/Android เหมือนเดิม

## Risks / Trade-offs

- **Better Auth organization อาจทำงานต่างจากที่คาด** (เช่น การตรวจอีเมลของผู้รับคำเชิญ) ตรวจด้วย flow จริงใน task 1.1 ก่อนสร้างส่วนอื่น หากไม่ตรง ให้บันทึกผลและเสนอทางเลือก ไม่เดา
- **สิทธิ์ของ `member`** เจ้าของยืนยันแล้วถ้าจะเปลี่ยนภายหลังต้องแก้กฎใน `domain` ที่เดียวและบันทึกใน ADR
- **ความเสี่ยงอีเมลไม่ยืนยัน** เจ้าของยืนยันแล้วว่าจะไม่บังคับยืนยันอีเมลและรับรู้ว่าใช้ได้เฉพาะการพัฒนาในเครื่อง ถ้าจะเปิดใช้นอกเครื่องต้องแก้ข้อนี้ก่อน
- **การทดสอบมือถือ** ผลของ FND-012/013 ใช้โค้ด client จริงผ่านตัวตรวจชั่วคราว ไม่ใช่การกรอกฟอร์มของคน Sprint นี้มีหน้าจอ My Work จึงต้องรันบน iOS Simulator และ Android Emulator จริงและบันทึกแยกกัน ไม่ใช้เครื่องจริงถ้าไม่มี ให้ระบุว่ายังไม่ได้ตรวจ
- **ตาราง `operation` โตขึ้นเรื่อย ๆ** ยังไม่ลบ ต้องตัดสินนโยบายเก็บข้อมูลก่อนเปิดใช้จริง
- **Outbox ไม่มีผู้อ่าน** ข้อมูลสะสมใน Sprint นี้ ผู้อ่านเป็นงานหลัง Sprint 1 ตาม pg-boss
