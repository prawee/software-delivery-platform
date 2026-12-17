## Context

หลัง Sprint 1 มี `project`, `work_item` (สถานะตายตัว 6 ค่าพร้อม CHECK, `version`), `status_transition`, `operation` (PK `(workspace_id, actor_id, operation_id)`), `outbox_event` ใน migration `0003` การเปลี่ยนสถานะอยู่ใน transaction เดียวตาม design ข้อ 5 ของ `workspace-first-work-item` และตรวจสิทธิ์จากตาราง `member` ทุกคำขอ `createItem` (`packages/application/index.ts`) ให้งานที่มีผู้รับผิดชอบเริ่มที่ Ready โดยไม่ผ่านขั้นตอนเปลี่ยนสถานะ `reserve` (`packages/db/repository.ts`) hash `[workItemId, status, expectedVersion]` และ replay ได้เฉพาะ `response_status = 200` `@platform/contracts` ใช้ `z.strictObject` กับ response และ `workError` และ SDK `parse` ทุก response เว็บมีหน้าเดียว `apps/web/src/workspace.tsx` ที่ไม่มีปุ่มเปลี่ยนสถานะ Expo My Work (`apps/mobile/work.tsx`) เรียก `changeStatus` อยู่แล้ว CORS อนุญาตเฉพาะ GET/POST

## Goals / Non-Goals

**Goals:** บอร์ดบนเว็บและ WIP ที่ server บังคับจริงทุกทางที่งานเข้าคอลัมน์ (เปลี่ยนสถานะและสร้างงาน) รวมกรณีแข่งกัน comment และ label ที่ส่งซ้ำได้อย่างปลอดภัย และ activity เดียวที่เว็บกับมือถืออ่านจากที่เดียวกัน

**Non-Goals:** ดูรายการ "ไม่รวม" ใน proposal Design นี้ไม่วางโครงสำหรับคอลัมน์ที่ตั้งเอง, บอร์ดบนมือถือ, realtime หรือ offline

## Decisions

### 1. บอร์ดเป็นมุมมองของข้อมูลเดิม
`GET /api/v1/workspaces/{workspaceId}/projects/{projectId}/board` คืนหกคอลัมน์ตามลำดับใน `domain.statuses` แต่ละคอลัมน์มี `status`, `count`, `wipLimit` (`{limit, mode}` หรือ `null`) และ `items` ที่มี `id`, `title`, `assigneeId`, `version`, `labels` (`{id, name, color}[]` เรียงตามชื่อ) และ `commentCount` Project ที่ไม่มีอยู่หรืออยู่คนละ Workspace ตอบ 404 เหมือนกัน ไม่มีตารางบอร์ดแยก ไม่มีลำดับภายในคอลัมน์ เรียงตาม `updated_at` ล่าสุดแล้วตาม `id` ไม่แบ่งหน้าใน Sprint นี้ ระบุขนาดที่ทดสอบไว้ใน tasks migration `0004` เพิ่ม index `work_item(project_id, status)` สำหรับบอร์ดและการนับ WIP

### 2. WIP limit ต่อ Project ต่อสถานะ
ตาราง `wip_limit(workspace_id, project_id, status, limit, mode, updated_by, updated_at)` PK `(project_id, status)` FK แบบรวม `(project_id, workspace_id) → project(id, workspace_id)` `limit` เป็นจำนวนเต็ม ≥ 1 `mode` เป็น `warn` หรือ `block` ตั้งได้เฉพาะ Ready, In Progress, Code Review, Testing (CHECK ในฐานและกฎใน domain) ไม่มีแถวคือไม่มีเพดาน WIP นับระดับ Project ไม่นับรายคนหรือข้าม Project (เจ้าของยืนยันทั้งสองข้อแล้ว)

`POST …/projects/{projectId}/wip-limits` รับ `{status, limit, mode}` เพื่อตั้งหรือแก้ (upsert) หรือ `{status, limit: null}` เพื่อลบ เฉพาะ owner/admin (`requireManager` เดิม) `member` ได้ 403 ค่าผิด (limit < 1, สถานะที่ตั้งไม่ได้, mode อื่น) ได้ 422 การลดเพดานต่ำกว่าจำนวนงานปัจจุบันทำได้ งานเดิมไม่ถูกย้าย แต่การย้ายหรือสร้างงานเข้าคอลัมน์นั้นถูกตรวจตามเพดานใหม่ ไม่ใช้ operation ID เพราะการตั้งค่าซ้ำให้ผลเท่าเดิมอยู่แล้ว

การนับ: จำนวนงานใน Project ที่มีสถานะนั้นขณะที่ถือล็อกตามข้อ 3

### 3. บังคับ WIP ใน transaction เปลี่ยนสถานะเดิม
เพิ่มขั้นตอนใน transaction ของ design Sprint 1 ข้อ 5 หลังตรวจ version และก่อนอัปเดต:

1. ล็อกแถว `project` ของงานด้วย `FOR UPDATE` เมื่อสถานะปลายทางตั้ง WIP ได้ (ข้อ 2) แถวนี้มีอยู่เสมอ จึงใช้ล็อกได้แม้ยังไม่มีแถว `wip_limit`
2. อ่าน `wip_limit` ของ `(project_id, to_status)` ถ้าไม่มี ข้ามการตรวจ ถ้ามี นับงานในคอลัมน์ (READ COMMITTED อ่าน snapshot ใหม่ต่อคำสั่ง จึงเห็นงานที่ transaction ก่อนหน้า commit แล้ว)

การตั้งหรือลบ WIP ใน `wip-limits` ล็อกแถว `project` เดียวกันก่อนเขียน การตั้งค่าและการย้ายของ Project เดียวกันจึงต่อคิวกัน ไม่มีการย้ายที่อ่านค่าเก่าแล้ว commit หลังค่าใหม่ ผลคือการย้ายที่ได้ล็อกก่อนใช้ค่าเดิม การย้ายหลังจากนั้นใช้ค่าใหม่

ลำดับการล็อกของทุก transaction: `work_item` ก่อน แล้ว `project` การตั้ง WIP ล็อกเฉพาะ `project` จึงไม่เกิดวงจร ทดสอบด้วยคำขอขนานจริงตาม tasks

ผล:
- `block` และ `count + 1 > limit`: rollback ทั้ง transaction รวมแถว `operation` ตอบ 422 `{"error":"Unprocessable Entity","code":"WIP_LIMIT_REACHED","column":…,"limit":…,"count":…}` (`count` คือจำนวนก่อนย้าย) ผู้เรียกลองใหม่ด้วย operation ID เดิมได้เมื่อคอลัมน์ว่าง ไม่มี override สำหรับ owner/admin (เจ้าของยืนยันแล้ว)
- `warn` และเกิน: ทำสำเร็จตามปกติ response เพิ่ม `wipWarning: {column, limit, count}` (count หลังย้าย) และ outbox payload มี field เดียวกัน ค่านี้ถูกเก็บใน `operation.response_body` การส่งซ้ำจึงได้คำเตือนเดิม

### 4. สร้างงานที่เริ่มที่ Ready ก็ตรวจ WIP
`createItem` ที่มีผู้รับผิดชอบเริ่มที่ Ready ตาม `initialStatus` เดิม ถ้าข้ามการตรวจ ผู้ดูแลจะใส่งานเกินเพดาน block ของ Ready ได้ จึงให้ `createItem` ล็อก `project` และตรวจ WIP ของสถานะเริ่มต้นแบบเดียวกับข้อ 3 (Backlog ไม่มี WIP จึงไม่ตรวจ): `block` เต็มได้ 422 `WIP_LIMIT_REACHED` ไม่มีงานใหม่ `warn` เกินได้ 201 (สถานะสำเร็จเดิมของ `createWorkItem`) พร้อม `wipWarning` ใน body การสร้างงานไม่มี operation ID ตาม Sprint 1 จึงไม่มี replay (เจ้าของเลือกปฏิเสธด้วย 422 แทนการสร้างที่ Backlog)

### 5. Comment
`comment(id, workspace_id, work_item_id, author_id, body, created_at)` FK แบบรวม `(work_item_id, workspace_id) → work_item(id, workspace_id)`

ความยาว: server ตัดช่องว่างหัวท้ายด้วย `String.prototype.trim()` แล้ว**เก็บค่าที่ตัดแล้ว** นับความยาวเป็น code point (`[...body].length`) ต้อง 1–5,000 CHECK ในฐานตรวจค่าที่เก็บด้วย `char_length(body) BETWEEN 1 AND 5000` (นับ code point ใน UTF-8 เหมือนกัน) โดยไม่ trim ซ้ำ PostgreSQL ไม่รับ U+0000 ใน `text` Zod ของ body จึงปฏิเสธ U+0000 ด้วย regex `/^[^\0]*$/` แบบเดียวกับ `id` ใน `@platform/contracts` (422 ตั้งแต่ชั้น contract) จึงไม่มีกรณีที่ Zod ผ่านแต่ฐานปฏิเสธ test รวม emoji (หนึ่ง code point สองหน่วย UTF-16) และช่องว่างพิเศษเช่น U+00A0, U+3000

`POST …/work-items/{workItemId}/comments` รับ `{operationId, body}` ตอบ 201 สมาชิกทุกบทบาทที่อ่านงานได้เขียนได้ (เจ้าของยืนยันแล้ว) เขียน comment, outbox `comment.created` และ operation ใน transaction เดียว ไม่แก้ `work_item.version` เพื่อไม่ให้การคุยทำให้การเปลี่ยนสถานะบนมือถือได้ 409

### 6. Label
- `label(id, workspace_id, name, color, created_by, created_at)` UNIQUE `(workspace_id, lower(name))` และ `(id, workspace_id)` `name` ตัดช่องว่างแล้ว 1–50 code point ไม่มี U+0000 (regex เดียวกับ comment) `color` ตรง `^#[0-9a-fA-F]{6}$` (ไม่มีทางมี U+0000) ค่าผิดได้ 422 ใน Zod ไม่มี field text อื่นที่รับจากผู้ใช้ใน change นี้ นอกจาก comment body และชื่อ label (`labelIds`, `status`, `mode` ตรวจด้วย `id`/enum เดิม)
- `work_item_label(workspace_id, work_item_id, label_id)` PK `(work_item_id, label_id)` FK แบบรวมทั้งสองฝั่งกับ `workspace_id` ฐานข้อมูลปฏิเสธการผูก label ข้าม Workspace ที่ตารางนี้
- `label_change(id, workspace_id, work_item_id, actor_id, added, removed, operation_id, occurred_at)` FK แบบรวมกับ `work_item` `added`/`removed` เป็น array ของ label ID ไม่มี FK (เป็นบันทึกประวัติ) จึงไม่ใช่ตัวกันข้าม Workspace

`POST/GET /workspaces/{workspaceId}/labels` สร้าง (201, เฉพาะ owner/admin, ชื่อซ้ำไม่สนตัวพิมพ์ 409) และอ่าน `POST …/work-items/{workItemId}/labels` รับ `{operationId, labelIds}` แทนชุด label ทั้งชุด Zod บังคับ `labelIds` เป็น array ของ `id` ยาว 0–20 และไม่มี ID ซ้ำ (ซ้ำหรือเกินได้ 422 ไม่เขียนอะไร ไม่ dedupe เพื่อให้ hash ของ operation ตรงกับสิ่งที่ผู้เรียกส่งและไม่ชน PK `(work_item_id, label_id)`) เพดาน 20 เพราะบอร์ดและ My Work แสดง label บนการ์ด เกินกว่านี้อ่านไม่ได้และเพิ่มขนาด response ของบอร์ด ส่วนจำนวน label ของ Workspace ไม่จำกัด `labelIds: []` แปลว่าถอดทั้งหมด ถ้างานไม่มี label อยู่แล้วได้ 422 ตามกฎชุดไม่เปลี่ยน เฉพาะ owner/admin (เจ้าของยืนยันแล้ว) ใน transaction: reserve operation → ล็อกแถว `work_item` ด้วย `FOR UPDATE` (ลำดับล็อกเดียวกับข้อ 3) → อ่านชุดปัจจุบัน → คำนวณ added/removed label ID ที่ไม่อยู่ใน Workspace ได้ 422 ชุดไม่เปลี่ยนได้ 422 ไม่มีประวัติ → เขียน `work_item_label`, `label_change`, outbox `work_item.labels_changed` ล็อกนี้ทำให้คำขอแข่งกันไม่คำนวณจากชุดเดิมเดียวกัน ไม่แก้ `version` ด้วยเหตุผลเดียวกับ comment

### 7. Operation ID ใช้ร่วมหลายชนิดคำขอ
ขยาย `reserve` ให้รับ `kind` (`status`, `comment`, `labels`) และ payload ของชนิดนั้น:
- hash ของ `status` คงสูตรเดิม `[workItemId, status, expectedVersion]` เพื่อให้แถว `operation` ของ Sprint 1 replay ได้เหมือนเดิม
- hash ของชนิดใหม่เป็น `[kind, workItemId, …payload]` (comment: body ที่ตัดแล้ว, labels: labelIds เรียงแล้ว) จึงไม่ชนสูตรเดิมและไม่ชนกันเอง operation ID เดิมกับชนิดหรือเนื้อหาต่างกันได้ 409
- เก็บ `response_status` จริง (200 หรือ 201) และ replay คืน status กับ body ที่เก็บไว้ แถวที่ยังไม่มี response ถือว่าผิดปกติเหมือนเดิม

### 8. Activity และรายละเอียดงาน
`GET …/work-items/{workItemId}` (endpoint เดิม) เพิ่ม `labels` (`{id, name, color}[]`) และ `activity` `activity` รวม `status_transition`, `comment` และ `label_change` เป็นรายการเดียวเรียงตาม `occurredAt` แล้วตามชนิด (`status`, `comment`, `labels`) แล้วตาม `id` แต่ละแถวมี `kind`, `id`, `actorId`, `actorEmail`, `occurredAt` และข้อมูลตามชนิด (status: from/to, comment: body, labels: added/removed เป็น `{id, name, color}`) comment อยู่ใน `activity` เท่านั้น ไม่มี field `comments` แยก field `history` เดิมคงค่าเท่าเดิม

### 9. Contract, SDK และความเข้ากันได้
`item`, `detail`, `project` และ `workError` เป็น `z.strictObject` โดยตั้งใจ: SDK throw เมื่อ body มี field ที่ไม่รู้จัก เป็น guard ฝั่ง client กันข้อมูลรั่วข้าม Workspace (AC-04, `packages/sdk/test/work.test.ts` ที่ให้ body 404 ที่มี `title` ต้อง throw `ZodError`) change นี้คง guard นั้น:
- คง `z.strictObject` กับ schema ของ response ทั้งหมดและ request body ไม่เปลี่ยนเป็น `z.object`
- เพิ่ม field ใหม่แบบ optional โดยระบุชื่อใน schema: `wipWarning` (`{column, limit, count}`) ใน response ของ `changeStatus` (200) และ `createWorkItem` (201 คง `version: z.literal(1)`), `labels` และ `activity` ใน `detail` schema ใหม่ของ board, label, comment และ wip-limit เป็น strict เช่นกัน
- `workError` คงเป็น `{error}` strict ใช้กับ 401/403/404/409 และ 422 ทั่วไป เพิ่ม `wipLimitError` strict `{error, code: z.literal("WIP_LIMIT_REACHED"), column, limit, count}` สำหรับ 422 ของ route ที่ตรวจ WIP (`changeStatus`, `createWorkItem`) SDK parse body 422 ของ route เหล่านี้ด้วย union ของ `workError` กับ `wipLimitError` ส่วนสถานะอื่นยังใช้ `workError` อย่างเดียว
- SDK เดิมเข้ากับ API ใหม่ไม่ได้ (เจ้าของยอมรับแล้ว) จึงปล่อย API, SDK, Web และ Expo พร้อมกัน ไม่ต้องออกแบบเพื่อความเข้ากันย้อนหลัง
- schema แถวของ `myWork` เพิ่ม `labels` แบบ optional (ข้อ 10)
- test: test เดิมใน `packages/sdk/test/work.test.ts` ผ่านโดยไม่แก้, SDK parse 422 `WIP_LIMIT_REACHED` ได้, parse response ที่มี `wipWarning` ของ `changeStatus` (200) และ `createWorkItem` (201) ได้, body 404 ที่มี field แปลก และ body 422 WIP ที่มี field แปลก ต้อง throw `ZodError`

กฎ WIP (สถานะที่ตั้งได้, ตัดสิน warn/block จาก count และ limit), ความยาว comment/label และการคำนวณ added/removed อยู่ใน `packages/domain` use case อยู่ใน `packages/application` ผ่าน port เดิม repository ใน `packages/db` handler บางใน `apps/api` route ใน `@hono/zod-openapi` และเมธอดใหม่ใน `@platform/sdk`

### 10. Client
- Web: มุมมองบอร์ดของ Project ใน `apps/web` (แยกไฟล์จาก `workspace.tsx`) ทุกการ์ดมีตัวเลือกสถานะปลายทางที่ใช้คีย์บอร์ดได้ หัวคอลัมน์แสดง `count / limit` และสถานะเกินเพดาน ผล 422 WIP แสดงข้อความและการ์ดอยู่ที่เดิม `wipWarning` แสดงคำเตือน ผล 409 ให้โหลดบอร์ดใหม่ หน้ารายละเอียดงานแสดง activity, เพิ่ม comment และ (ผู้ดูแล) แก้ label ผู้ดูแลตั้งหรือลบ WIP ได้ ไม่เพิ่ม dependency ฝั่ง runtime
- My Work (`GET /api/v1/me/work-items`, `routes.myWork`): schema แถวขยายเป็น `item` + `labels` (`{id, name, color}[]`) แบบ optional ที่ระบุชื่อ คง `z.strictObject` ตามข้อ 9 repository ดึง label ของทุกงานในรายการด้วย query เดียว (join `work_item_label` → `label` บน `work_item_id` และ `workspace_id` ทั้งสองฝั่ง จาก ID งานที่ได้จาก query My Work เดิม) ไม่ query ต่องาน เงื่อนไขของรายการคงเดิม: เฉพาะงานที่ผู้ใช้รับผิดชอบใน Workspace ที่ยังเป็นสมาชิก
- Expo: `apps/mobile/work.tsx` แสดง label บนแถวรายการจาก `myWork` และแสดงข้อความเมื่อเปลี่ยนสถานะได้ 422 `WIP_LIMIT_REACHED` (งานคงสถานะเดิม) และแสดงคำเตือนเมื่อได้ `wipWarning` แตะงานแล้วเห็น label, comment และเพิ่ม comment ได้ ไม่มีบอร์ดบนมือถือ

### 11. Playwright แทนสคริปต์ CDP
เพิ่ม `@playwright/test` เป็น devDependency (เจ้าของอนุมัติ license Apache-2.0 และการดาวน์โหลด Chromium ใน CI แล้ว) test อยู่ใน `apps/web/e2e/` ใช้ browser context แยกต่อผู้ใช้ เงื่อนไขการรันทั้งในเครื่องและ CI:
- PostgreSQL ชั่วคราวตาม test เดิม แล้ว migrate ถึง `0004`
- API รันด้วย `NODE_ENV=development` และ `HOST=127.0.0.1` เพื่อเปิด hook ยืนยันอีเมลเฉพาะ dev ซึ่งจำกัด loopback (`apps/api/src/server.ts`) ใช้กับ CI เท่านั้น ไม่ใช่สภาพแวดล้อมจริง
- เว็บ build ด้วย `VITE_API_URL=http://127.0.0.1:<apiPort>` แล้วเสิร์ฟ static ที่ `http://127.0.0.1:<webPort>` (ไม่ใช้ Vite dev เพื่อไม่ชน dev server อื่น) และตั้ง `WEB_ORIGIN` ของ API ให้ตรง origin นี้ ใช้ host `127.0.0.1` เดียวกันทั้งสองฝั่งเพื่อให้ cookie ของ session ทำงาน
- CI ติดตั้งเฉพาะ Chromium ด้วย `playwright install --with-deps chromium` ซึ่งดาวน์โหลดไบนารีจากเครือข่าย

ครอบเส้นทาง: owner ตั้ง WIP → member ย้ายงานผ่านบอร์ด → ได้เตือน/ถูกบล็อก → comment → owner เห็น activity

## Risks / Trade-offs

- **SDK เดิมเข้ากันไม่ได้** ยอมรับได้เพราะยังไม่มี client ที่ปล่อยจริง หลังมีผู้ใช้จริงการเปลี่ยนแบบนี้ต้องมีแผนย้ายรุ่นตาม Constitution ข้อ 4
- **ล็อก `project` ทำให้การย้ายเข้าคอลัมน์ที่มี WIP ของ Project เดียวกันต่อคิวกัน** ยอมรับได้สำหรับขนาดทีม MVP คอลัมน์ Backlog/Done ไม่ล็อก
- **WIP นับระดับ Project** ถ้าทีมต้องการ WIP ต่อคนต้องเป็น change ใหม่
- **ไม่มี realtime** บอร์ดของอีกคนจะเก่าจนกว่าจะโหลดใหม่ การย้ายที่ใช้ version เก่าได้ 409 ตามเดิม
- **ไม่แบ่งหน้า** บอร์ดที่มีงานมากจะช้า บันทึกจำนวนที่ทดสอบจริงและทำแบ่งหน้าเมื่อมีข้อมูลจริง
- **comment ไม่แก้ไม่ลบ** ถ้าเขียนข้อมูลลับผิดที่ต้องลบด้วย SQL ต้องทบทวนก่อนใช้จริง (PDPA, retention)
- **ตาราง `operation` โตเร็วขึ้น** เพราะ comment และ label ใช้ด้วย นโยบายเก็บข้อมูลยังค้างจาก Sprint 1
