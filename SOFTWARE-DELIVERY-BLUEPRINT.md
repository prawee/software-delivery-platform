# Software Delivery Platform — แผนโครงการและคู่มือส่งต่องานให้ AI

ฉบับ 1.1 | 2026-12-15 | ขอบเขต สถาปัตยกรรม และเกณฑ์ตรวจรับเริ่มต้น ดูลำดับงานใน [Project Plan](PROJECT-PLAN.md) และความคืบหน้าใน [Handoff](docs/handoff/current-state.md)

เอกสารนี้อ่านได้โดยไม่ต้องมีประวัติแชต ใช้กับ AI ที่อ่าน Markdown ได้ ชื่อผลิตภัณฑ์ยังไม่กำหนด คำว่า `platform` เป็นชื่อชั่วคราว

## 1. เริ่มงานจากตรงนี้

**คำสั่งสำหรับ AI ตัวถัดไป** (คัดลอกได้)

> อ่าน AGENTS.md และ docs/handoff/current-state.md เทียบกับไฟล์จริงและรายการงาน OpenSpec ตอบเป็นภาษาไทย ระบุงานแรกที่ยังไม่เสร็จและวิธีตรวจรับ เมื่อได้รับมอบหมายให้พัฒนาให้ทำตามขอบเขตที่ระบุ ตรวจผลและส่งต่อตามข้อ 11

- ไม่มีสิทธิ์อ่านไฟล์หรือรันคำสั่ง: ขอเฉพาะข้อมูลที่จำเป็นหรือให้ร่างในแชต ระบุส่วนที่ยังตรวจไม่ได้
- มี repository: อ่าน README, AGENTS.md, Constitution, ADR, OpenSpec และสถานะงานที่เกี่ยวข้องหากมี ตรวจการเปลี่ยนแปลงค้างก่อนแก้ไข ห้ามเขียนทับงานผู้อื่น
- ถ้าข้อมูลขัดกัน ให้บอกประเด็นและผลกระทบ ถามเจ้าของเมื่อมีผลต่อขอบเขต สิทธิ์ข้อมูล ค่าใช้จ่าย หรือการตัดสินใจที่ย้อนกลับยาก
- เอกสารนี้เป็นแผน ไม่ใช่คำอนุญาตให้ deploy, publish, ซื้อบริการ หรือแก้ production

## 2. เป้าหมายและขอบเขต

สร้างระบบให้ทีมผลิตภัณฑ์และวิศวกรรมติดตามงานจากเป้าหมายไปจนถึงผลที่ผู้ใช้ได้รับ รองรับ Scrum, Kanban และการทำงานร่วมกับ AI บนเว็บและมือถือ ภาษาไทย/อังกฤษ ใช้งานแบบติดตั้งเองได้ และต่อยอดเป็นบริการเชิงพาณิชย์ได้

เส้นทางหลัก: Goal → Specification → Change → Work Item → Pull Request → Test → Deployment → Release → Outcome

**ข้อกำหนดหลัก:** Expo สำหรับ iOS/Android, AWS Lightsail เป็น compute หลัก, แยก Lambda เฉพาะงานที่เหมาะสม, ใช้ Spec-driven Development และเลือก dependency ที่ใช้เชิงพาณิชย์ได้

**แนวทางทางเทคนิคที่ใช้วางแผน:** Full-stack TypeScript, Hono + Better Auth, PostgreSQL + Drizzle, OpenSpec และ modular monolith ให้ใช้เป็นค่าเริ่มต้น หากต้องเปลี่ยนให้บันทึกเหตุผลและผลกระทบใน ADR

**ยังรอตัดสินใจ:** ชื่อและแบรนด์, จะเปิด MIT ทั้งหมดหรือใช้ MIT เฉพาะ Community Core, การแบ่งฟีเจอร์เสียเงิน, ราคา, AWS Region, งบประมาณ, SLA, ระยะเก็บข้อมูลและเป้าหมายกู้คืน ห้ามถือว่าได้รับอนุมัติแล้ว

## 3. งานเริ่มต้นและเกณฑ์ตรวจรับ

### Sprint 0 — Foundation

| ID | ผลส่งมอบ | หลักฐานตรวจรับ |
|---|---|---|
| FND-001 | [Product Vision](docs/product/vision.md) | ระบุกลุ่มผู้ใช้ ปัญหา เป้าหมาย ขอบเขต MVP และสิ่งที่ยังไม่ทำ |
| FND-002 | Constitution, AGENTS.md, INDEX และ handoff | ระบุกฎ domain, tenant, การทดสอบ, license, วิธีส่งต่องาน และข้อจำกัด AI |
| FND-003 | ADR ชุดเริ่มต้น | อธิบาย stack, modular monolith, tenant isolation, Expo และ Lightsail/Lambda พร้อมทางเลือกและผลกระทบ |
| FND-004 | OpenSpec Change `bootstrap-platform` | มี proposal, design, tasks และข้อกำหนดที่ทดสอบได้ ระบุวิธี validate ตามรุ่นที่ใช้ |
| FND-005–007 | pnpm workspace, Turborepo, strict TypeScript, Biome | ติดตั้งจาก lockfile, lint และ typecheck ผ่าน |
| FND-008–010 | Web, Expo, Hono | เว็บและแอปเปิดได้ มี health endpoint และตรวจการเชื่อมต่อ API จากอุปกรณ์ทดสอบ |
| FND-011–013 | PostgreSQL, Drizzle, Better Auth, API contract | migration จากฐานว่างผ่าน; Web และ Expo ใช้ session กับ API ได้; ปฏิเสธคำขอที่ไม่มีสิทธิ์ |
| FND-014–015 | Docker development และ CI | เริ่มระบบจาก README ได้โดยไม่ต้องมี AWS; CI ตรวจ spec, lint, types และ tests |

งานเอกสารชุดแรกไม่รวมการติดตั้ง package หรือสร้างโครงทั้งระบบ หากยังไม่มี OpenSpec CLI ให้ร่าง Markdown และระบุว่ายังไม่ได้ validate

### Sprint 1 — ทดสอบการทำงานข้าม Web และ Mobile ให้ครบหนึ่งเส้นทาง

สร้าง Change `workspace-first-work-item` สำหรับสมัคร → เข้าสู่ระบบ → สร้าง Workspace → สร้าง Project → สร้างงาน → มอบหมายสมาชิก → อัปเดตบนมือถือ → ดูประวัติบนเว็บ

- **AC-01** A สร้าง Workspace และ Project เชิญ B เมื่อ B ตอบรับและเป็นสมาชิกแล้ว A สร้างงานใน Project และมอบหมายให้ B ได้
- **AC-02** เมื่อ B เข้าระบบบน Expo ด้วยเซิร์ฟเวอร์เดียวกัน งานอยู่ใน My Work; B เปลี่ยน Ready เป็น In Progress ได้ และเว็บแสดงค่าใหม่หลังโหลดข้อมูลอีกครั้ง
- **AC-03** ประวัติบนเว็บแสดงผู้แก้ เวลา สถานะเดิมและใหม่ตรงกับข้อมูลที่บันทึก
- **AC-04** ผู้ใช้ C ซึ่งไม่ใช่สมาชิกอ่านหรือแก้งานไม่ได้แม้ทราบ ID; ข้อมูลเดิมไม่เปลี่ยนและไม่รั่วข้าม Workspace
- **AC-05** ส่งคำขอเปลี่ยนสถานะซ้ำด้วย operation ID เดิมแล้วเกิดการเปลี่ยนและประวัติครั้งเดียว
- **AC-06** ทดสอบบน iOS และ Android แยกผลที่รันจริงออกจากผลที่ยังไม่ได้ตรวจ

ยังไม่รวม billing, AI execution, marketplace, ระบบ Git hosting, microservices, Kubernetes หรือการ deploy จริง

## 4. Stack และโครงสร้าง repository เป้าหมาย

| ส่วน | ค่าเริ่มต้น |
|---|---|
| Runtime / tooling | Node.js LTS, TypeScript strict, pnpm, Turborepo, Biome, GitHub Actions |
| Web | React, Vite, TanStack Router/Query/Table, Zustand, Tailwind, shadcn/ui, React Hook Form, Zod; เพิ่ม dnd-kit, Tiptap Core, Yjs และ Recharts เมื่อมีงานรองรับ |
| Mobile | Expo, React Native, Expo Router, @better-auth/expo, SecureStore, SQLite, Notifications, deep links |
| API | Hono, Better Auth, Drizzle ORM/Kit, PostgreSQL, Zod, @hono/zod-openapi, REST `/api/v1`, auth `/api/auth/*` |
| งานเบื้องหลัง | pg-boss, transactional outbox, SQS + DLQ เมื่อใช้ Lambda |
| ทดสอบ / ติดตาม | Vitest, Testcontainers, Playwright, React Native Testing Library, Maestro, Pino, OpenTelemetry |
| Infrastructure | Docker Compose, Caddy, AWS CDK ด้วย TypeScript, Lightsail, S3, SES, CloudWatch |

โครงสร้างเป้าหมายด้านล่างเป็นแผนผัง ไม่ใช่รายการให้สร้างทุกโฟลเดอร์ทันที เริ่มเฉพาะส่วนที่มีผู้ใช้งานจริงในรหัสงานนั้น

```text
platform/
  apps/             web, mobile, api, worker; ต่อไป cli, mcp, desktop (Tauri)
  functions/        image-processing ก่อน; ต่อไป reports, exports, notifications, webhooks
  packages/         domain, application, contracts, events, jobs, db, auth, auth-client
                    sdk, query, hooks, sync, permissions, entitlements, design-tokens
                    ui-web, ui-native, i18n, logger, config, testing
  adapters/         storage, queue, email, notifications, git, ai
  infrastructure/   docker, compose, aws/{stacks,constructs,environments}, scripts
  openspec/         config.yaml, specs/, changes/
  docs/             INDEX.md, product/vision.md, constitution.md, glossary.md
                    adr/, architecture/, standards/, design/, infrastructure/, handoff/
  .github/workflows/
  AGENTS.md, README.md, pnpm-workspace.yaml, turbo.json, biome.json, tsconfig.base.json
```

API, worker และ Lambda เป็นจุดรับงาน เรียก use case จาก `application` ซึ่งใช้กฎใน `domain` และ interface ของบริการภายนอก ให้ adapters ทำหน้าที่เชื่อมบริการจริง ห้ามให้ domain import Hono, Drizzle, AWS SDK หรือ UI แยก server-only dependencies ออกจาก client bundles

## 5. ข้อมูลและกฎผลิตภัณฑ์

- Better Auth ดูแล User, Session, Account, Organization (= Workspace), Member, Invitation และ Team ใช้ schema ตาม plugin รุ่นจริง ไม่สร้างตัวตนซ้ำ
- Server ตรวจตัวตน → membership ของ workspace → สิทธิ์ระดับ resource → สิทธิ์ตามแผนและ quota เมื่อเกี่ยวข้อง → business rules ทุกครั้ง รวมถึง MCP และงานเบื้องหลัง
- Work Item เป็นข้อมูลกลาง รองรับ Epic, Story, Task, Bug, Incident, Technical Debt, Spike, parent และ dependency บอร์ด/รายการ/ตาราง/ปฏิทินเป็น view ของข้อมูลเดียวกัน
- ตัวอย่าง workflow: Backlog → Ready → In Progress → Code Review → Testing → Done กำหนด WIP แบบเตือนหรือบล็อกได้ ตรวจ transaction ที่เปลี่ยนคอลัมน์พร้อมกันด้วย
- Sprint เป็นตัวเลือก มี Goal, Scope History, Capacity, Review, Retro และ Action Items แยก Spec Status, Work Status และ Deployment/Release Status ออกจากกัน
- ข้อมูล domain สำคัญ: projects, work_items, workflow_states, cycles, comments, attachments, status_transitions, blocked_intervals, audit_logs, outbox_events จัดเก็บเวลา UTC และผูก tenant ด้วย constraints และ query ที่ตรวจได้
- PostgreSQL เป็นหลักสำหรับสถานะงานและประวัติ Git เป็นหลักสำหรับ spec/design/checklist/ADR ฐานข้อมูลเก็บดัชนีและลิงก์ตาม commit เก็บไฟล์แนบใน object storage แบบ private
- การเขียนข้อมูลสำคัญต้องบันทึก state, history และ outbox ใน transaction เดียวกัน Event มี id, type, version, workspaceId, actorId, correlationId, occurredAt และ payload ผู้รับต้องจัดการการส่งซ้ำ, retry และ dead letter

## 6. Mobile และสัญญา API

แชร์ SDK ที่สร้างจาก OpenAPI, schema ที่ปลอดภัยกับ client, query keys, design tokens และคำแปล แยก UI, navigation และ storage ตามแพลตฟอร์ม รักษาความเข้ากันได้กับแอปรุ่นเก่าขณะปล่อย backend ใหม่

Mobile มี Home, My Work, Quick Create, Inbox, More; เลือก Cloud หรือ Self-hosted URL ก่อน login แยก cache และ session ตาม server, user และ workspace ใช้ SecureStore สำหรับข้อมูลลับ ล้างข้อมูลที่เกี่ยวข้องเมื่อออกจากระบบหรือพบว่าสิทธิ์ถูกเพิกถอน

เริ่ม offline ด้วยการอ่านข้อมูลใน SQLite จากนั้นเพิ่ม pending actions พร้อม operation ID และ expected version แสดง conflict และให้ server ตรวจสิทธิ์กับ workflow ใหม่ การอนุมัติ spec ต้องออนไลน์และผูกกับ commit ที่อ่าน งาน AI ที่ใช้งบประมาณต้องยืนยันสิทธิ์และงบล่าสุด

## 7. การพัฒนาตาม Spec และการตรวจรับ

1. ระบุปัญหา เป้าหมาย ขอบเขตและสิ่งที่ไม่ทำใน `openspec/changes/<change-id>/proposal.md`
2. เขียน delta ใน `specs/<capability>/spec.md` ภายใต้ change พร้อม requirement และ scenario แบบ Given/When/Then ที่สังเกตผลได้ บันทึก design และ tasks ตามความซับซ้อน
3. เชื่อม requirement → work item → PR → test → release ตรวจ spec ด้วย CLI รุ่นที่ติดตั้งจริง หากยังไม่มีเครื่องมือ ให้รายงานข้อจำกัด
4. ตรวจ type, lint, tests, migration, tenant isolation และ OpenAPI compatibility ตามผลกระทบ การ validate รูปแบบ spec ไม่ได้พิสูจน์ว่าโค้ดตรงตาม spec
5. เมื่อรวมงานแล้ว อัปเดต canonical spec ที่ `openspec/specs/` และ archive ตามขั้นตอนของรุ่นนั้น รายงานหลักฐานก่อนปิดงาน

## 8. Deployment และการเลือกตำแหน่งรันงาน

- Local / Community: Docker Compose + PostgreSQL + pg-boss + filesystem หรือ S3-compatible + SMTP; ใช้ Mailpit ใน development. Core ต้องทำงานโดยไม่มี AWS หรือ paid AI
- Commercial MVP: Lightsail instance รัน Caddy HTTPS, static web, Hono API และ Node worker แยก container; Managed PostgreSQL แบบ private แยกเครื่อง ตรวจ extension/สิทธิ์/connection limit ก่อนเลือกแผน ใช้ S3, SES, CloudWatch ตามความต้องการ
- Lambda แรก: API ตรวจสิทธิ์และออก presigned URL → อัปโหลดไฟล์เข้า S3 → SQS → Lambda ประมวลผลภาพ → เขียนแยก output prefix → result queue → worker อัปเดต DB ป้องกันการ trigger ซ้ำจาก output และกำหนด DLQ ไม่เปิด DB สู่สาธารณะ
- pg-boss สำหรับงานภายในที่ใช้ DB; SQS สำหรับงานเฉพาะที่กระจายไป Lambda กำหนดเส้นทางเดียวต่อ job งานต่อเนื่อง, WebSocket และงานที่อาจเกิน 15 นาทีใช้ worker
- AWS CDK จัดการทรัพยากรที่รองรับ แยก dev/staging/production ตรวจ region, สิทธิ์ AWS ของ Lightsail, ค่าใช้จ่าย, backup/restore และ rollback ก่อนเปิดจริง เครื่องเดียวมีจุดล้มเหลวร่วม จึงต้องทบทวนก่อนสัญญา SLA
- CI สร้างและทดสอบเฉพาะส่วนที่ได้รับผลกระทบรวม dependencies ปล่อย mobile แยกจาก server ห้ามเก็บ credentials ใน Git หรือเอกสารส่งต่อ

## 9. เส้นทางหลัง Sprint 1

1. งานพื้นฐาน: comments, labels, attachment, list, board, notifications, activity history
2. Scrum/Kanban: backlog, WIP, goal, planning, scope change, review, retro
3. Mobile และ flow: offline, push, cycle time P50/P85, throughput, work age, blocked time และ rework ใช้วัดทีม ไม่จัดอันดับบุคคล
4. Spec ในผลิตภัณฑ์: อ่าน OpenSpec จาก Git, explorer, delta, review, approval, traceability และ drift ใช้ OpenSpec คุมการพัฒนาโครงการตั้งแต่ Sprint 0 แยกจากการสร้างฟีเจอร์นี้
5. Delivery: GitHub/GitLab/Gitea, PR, CI/CD, deployment, incident, DORA และ product outcome
6. AI: MCP สำหรับ issue, sprint, spec, metrics; แยก actor human/agent/automation/integration/system บันทึกผู้รับผิดชอบ ค่าใช้จ่ายและผลตรวจ รองรับ BYOK, managed และ local provider
7. Commercial: metering, billing, subscriptions, quota, enterprise identity, compliance, white-label และ support

## 10. ก่อนเผยแพร่เชิงพาณิชย์

ข้อเสนอคือ Community Core (MIT) + Enterprise modules และ Cloud services แยก repository ให้ core ทำงานเองได้ รอเจ้าของยืนยันก่อนประกาศ license ตรวจสิทธิ์ dependency ทั้งตรง ทางอ้อม และ native SDK ตามรุ่นจริง รวม third-party notices และ SBOM ใน release ทบทวนเงื่อนไข App Store, Google Play, ผู้ให้บริการ AI, PDPA, retention, export และ deletion ตามตลาดที่เปิดขาย

## 11. แบบส่งต่องานระหว่าง AI

เมื่อจบแต่ละรอบ ให้ส่งข้อความต่อไปนี้พร้อมไฟล์นี้และ repository รุ่นล่าสุด ถ้าไม่มี repository ให้แนบร่างหรือไฟล์ที่เปลี่ยนจริง ไม่ต้องส่งประวัติแชตทั้งหมด

```text
โครงการ / branch / commit หรือรุ่นเอกสาร:
งานที่ได้รับมอบหมาย (ID / Change ID):
สถานะ: planned | in progress | blocked | verified
ทำอะไรแล้ว / ตำแหน่งไฟล์:
เกณฑ์ตรวจรับ: ระบุข้อที่ผ่าน ไม่ผ่าน และยังไม่ตรวจ
คำสั่งที่รันจริงและผล / ข้อจำกัดของเครื่องมือ:
สิ่งที่ตัดสินใจเพิ่มและเหตุผล:
ข้อค้างที่ต้องถามเจ้าของ:
งานถัดไปหนึ่งงานและวิธีตรวจรับ:
```

บันทึกสถานะล่าสุดที่ [current-state.md](docs/handoff/current-state.md) และอ้างถึง checklist ของ change เดียวกัน ไม่เริ่มงานที่มีหลักฐานแล้วซ้ำ
