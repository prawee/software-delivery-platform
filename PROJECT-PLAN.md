# Software Delivery Platform — แผนผลิตภัณฑ์และคู่มือส่งต่องานให้ AI

ฉบับ 1.1 · 15 ธันวาคม 2026 · แผนลำดับงานและการส่งต่อ

ใช้ [Blueprint](SOFTWARE-DELIVERY-BLUEPRINT.md) ข้อ 3 เป็นเกณฑ์ตรวจรับเริ่มต้น ข้อ 11 เป็นแบบส่งต่อ และ [สถานะงาน](docs/handoff/current-state.md) สำหรับความคืบหน้าจริง เส้นทางไฟล์ทั้งหมดอ้างจากรากโครงการ

**สำหรับผู้รับงานใหม่:** อ่านข้อ 8–10 เพื่อตรวจสถานะและเลือกงานแรก จากนั้นอ่านข้อ 1–7 เฉพาะส่วนที่เกี่ยวข้อง โครงสร้างและฟีเจอร์ด้านล่างเป็นเป้าหมาย ให้ตรวจไฟล์จริงทุกครั้งก่อนรายงานความคืบหน้า

## 1. เป้าหมาย

ให้ทีมผลิตภัณฑ์และวิศวกรรมติดตามได้ว่าเหตุใดจึงสร้างฟีเจอร์ ใครหรือ AI ตัวใดเป็นผู้ทำ มีหลักฐานอะไรยืนยันว่าทำถูก และหลังส่งมอบแล้วผู้ใช้ได้รับประโยชน์หรือไม่

`Product Goal → Requirement → Change → Work Item → Pull Request → Test → Release → Outcome`

โครงการมีเป้าหมายสองด้าน:

1. **ผลิตภัณฑ์:** รองรับ Scrum, Kanban และการทำงานร่วมกับ AI บนเว็บ iOS และ Android ใช้ได้ทั้งไทยและอังกฤษ ติดตั้งเองได้ และต่อยอดเชิงพาณิชย์ได้
2. **วิธีพัฒนา:** เมื่อเปลี่ยน AI หรือเปิดแชตใหม่ ผู้รับช่วงระบุงานถัดไป ข้อจำกัด และวิธีตรวจรับได้จากเอกสารกับไฟล์จริง โดยไม่ต้องใช้บทสนทนาเดิม

ตัวอย่างที่ใช้พิสูจน์ระบบครั้งแรก: หัวหน้าทีมสร้างงานบนเว็บและมอบหมายให้สมาชิก สมาชิกเปลี่ยนสถานะจากมือถือ หัวหน้าทีมเห็นประวัติบนเว็บ และผู้ใช้นอกทีมเข้าถึงงานนั้นไม่ได้

## 2. เทคโนโลยีและข้อจำกัด

เลือก Expo สำหรับมือถือและ Lightsail เป็นระบบประมวลผลหลัก แยก Lambda เฉพาะงานที่เหมาะสม ตารางนี้คือแนวทางเริ่มต้นของโครงการ ไม่ใช่รายการแพ็กเกจที่ติดตั้งแล้ว

| ส่วน | เทคโนโลยี | ข้อกำหนด |
|---|---|---|
| เครื่องมือ | TypeScript strict, Node.js LTS, pnpm, Turborepo, Biome | ตรวจความเข้ากันได้กับ Expo ก่อนเลือกเวอร์ชันและบันทึก lockfile |
| Web | React, Vite, TanStack Router/Query, Zustand, shadcn/ui, Tailwind | รองรับคีย์บอร์ดและข้อความไทย/อังกฤษ |
| Mobile | Expo, React Native, Expo Router, SecureStore, SQLite, Notifications | ทดสอบ iOS และ Android แยกกัน รองรับ URL ของเซิร์ฟเวอร์ลูกค้า |
| API | Hono, Better Auth, Zod, OpenAPI | `/api/auth/*` สำหรับ auth, `/api/v1/*` สำหรับงานธุรกิจ รักษาความเข้ากันได้กับมือถือรุ่นก่อน |
| ข้อมูล | PostgreSQL, Drizzle ORM และ Drizzle Kit | เปลี่ยน schema ผ่าน migration ตรวจฐานว่างและการอัปเกรด |
| งานเบื้องหลัง | pg-boss, transactional outbox, SQS และ DLQ | หนึ่งเส้นทางหลักต่อชนิดงาน รองรับข้อความซ้ำ |
| คุณภาพ | OpenSpec, Vitest, Playwright, Maestro, GitHub Actions | เชื่อม requirement กับผลทดสอบ ไม่ใช้ผลตรวจรูปแบบเอกสารแทนผลทดสอบระบบ |
| การติดตั้ง | Docker Compose, Caddy, AWS CDK, Lightsail, S3, SES, CloudWatch | ฟีเจอร์หลักทำงานในเครื่องได้โดยไม่มีบัญชี AWS หรือบริการ AI แบบเสียเงิน |

## 3. สถาปัตยกรรมและข้อมูล

เริ่มจาก modular monolith แยกโมดูลตามหน้าที่ ใช้กฎธุรกิจชุดเดียวกันจาก API, worker, MCP และ Lambda ผ่าน application services

```text
React Web / Expo Mobile / CLI / AI ผ่าน MCP
                 ↓
       Hono API หรือ MCP entry point
                 ↓
     Application use cases → Domain rules
                 ↓ ผ่าน interfaces
       Database / Queue / Storage / AI adapters
                 ↓
  PostgreSQL + outbox → dispatcher ┬→ pg-boss → Node worker
                                  └→ SQS → Lambda
```

- **ขอบเขตโค้ด:** domain ไม่ import Hono, Drizzle, AWS SDK หรือ UI ทั้งเว็บและมือถือแชร์ SDK จาก OpenAPI, schema ที่ปลอดภัยสำหรับ client, query keys, คำแปล และ design tokens แยก UI, navigation และพื้นที่เก็บข้อมูลตามแพลตฟอร์ม
- **สิทธิ์:** Better Auth Organization ตรงกับ Workspace ตรวจ session → membership → สิทธิ์ต่อ resource → สิทธิ์ตามแพ็กเกจและโควตาเมื่อเกี่ยวข้อง → กฎธุรกิจ บังคับฝั่ง server รวมถึงงานเบื้องหลังและ MCP
- **แหล่งข้อมูล:** Git เก็บ spec, design, ADR และโค้ด PostgreSQL เก็บงาน Sprint สิทธิ์ ประวัติ และดัชนี spec ที่อ้างถึง commit ส่วนไฟล์แนบเก็บใน private object storage
- **ความถูกต้อง:** บันทึกสถานะ ประวัติ และ outbox ใน transaction เดียว มี event ID, version, workspace, actor, correlation ID และเวลา UTC ป้องกันการประมวลผลซ้ำทั้งคำขอและ consumer
- **Mobile:** แยก cache ตาม server/user/workspace เริ่มจากอ่านข้อมูลที่เคยโหลดได้ แล้วเพิ่มคิวแก้ไขพร้อม operation ID และ expected version เมื่อชนกันให้ผู้ใช้เห็นข้อขัดแย้ง การอนุมัติ spec ต้องออนไลน์และผูกกับ revision ที่อ่าน

### การติดตั้ง

| รูปแบบ | ระบบหลัก | งานเบื้องหลังและไฟล์ |
|---|---|---|
| Local | Node.js + PostgreSQL ใน Docker | pg-boss, filesystem, Mailpit |
| Self-hosted | Docker Compose, Caddy, PostgreSQL | Node worker, local/S3-compatible, SMTP |
| Commercial MVP | Lightsail: Caddy, static web, Hono, worker; Managed PostgreSQL แบบ private แยกเครื่อง | S3, SES, CloudWatch และ SQS/Lambda ตามภาระงาน |

งาน Lambda แรกที่เสนอคือสร้างภาพย่อ: API ตรวจสิทธิ์ → ออก presigned URL → อัปโหลดเข้า S3 → SQS → Lambda เขียนภาพย่อแยก prefix → ส่งผลให้ worker บันทึกฐานข้อมูล ตรวจว่าภาพย่อไม่กระตุ้นงานเดิมซ้ำและงานล้มเหลวไป DLQ งานเชื่อมต่อค้าง งานที่เกิน 15 นาที และ transaction หลักอยู่ที่ API/worker

## 4. ขอบเขตผลิตภัณฑ์

| ระยะ | สิ่งที่ทีมใช้งานได้ | วิธีสังเกตผล |
|---|---|---|
| เส้นทางแรก | Login, Workspace, Team, Project, Work Item, My Work, Activity | สร้างและมอบหมายบนเว็บ เปลี่ยนสถานะบนมือถือ เห็นประวัติกลับบนเว็บ |
| P0 — MVP | Backlog, Sprint Goal, Planning, Review, Retro, Board, WIP, แจ้งเตือน, offline cache, flow metrics | ทีมวางแผนและติดตามงานได้โดยไม่ต้องกรอกข้อมูลซ้ำหลายบอร์ด |
| P1 | เอกสาร, OpenSpec review, Git/CI, automation, MCP, AI agent | ตามจาก requirement ไปถึง PR และผลทดสอบได้ |
| P2 | DORA, forecast, roadmap, outcome, enterprise controls | เปรียบเทียบผลการส่งมอบกับเป้าหมายผลิตภัณฑ์ได้ |
| ก่อนเก็บเงิน | Subscription, billing, quota, usage, export, backup/restore | ตรวจสิทธิ์แพ็กเกจ การใช้จริงและการกู้ข้อมูลได้ |

ใช้ Work Item ชุดเดียวสำหรับ List, Board, Timeline และ My Work แยกสถานะ Spec, Work และ Deployment การทำ Done ไม่ได้หมายความว่าลูกค้าได้รับ Release แล้ว ทีม Kanban ไม่ต้องสร้าง Sprint

ตัวอย่าง workflow: Backlog → Ready → In Progress → Code Review → Testing → Done เมื่อใช้ WIP แบบบล็อกและเหลือที่เดียว คำขอย้ายงานพร้อมกันสองรายการต้องสำเร็จเพียงรายการเดียว อีกงานคงสถานะเดิม

ติดตาม cycle time, throughput, work age และเวลาที่ติดขัดระดับทีม ไม่จัดอันดับบุคคลด้วย story point หรืองานที่ปิดได้

## 5. แผนเชิงพาณิชย์

ข้อเสนอที่ยังต้องยืนยัน: Community Core เปิด MIT, Managed Cloud เก็บค่าสมาชิก และ Enterprise แยกโมดูลเชิงพาณิชย์ Core ต้องใช้งานได้โดยไม่ import โมดูลเอกชน การเลือก dependency แบบ MIT ไม่ได้บังคับให้ตัวผลิตภัณฑ์ใช้ MIT

ก่อนเผยแพร่ ตรวจใบอนุญาตตามรุ่นจริงทั้ง dependency ตรง ทางอ้อม และ native SDK จัดทำประกาศสิทธิ์และ SBOM ตรวจเงื่อนไขการซื้อผ่าน App Store/Google Play และการประมวลผลข้อมูลโดยผู้ให้บริการ AI

## 6. แผนเอกสารสำหรับส่งต่องานให้ AI

สร้างเมื่อมีงานที่ใช้เอกสารนั้นจริง ให้ข้อมูลแต่ละเรื่องมีต้นฉบับแห่งเดียวและอ้างอิงข้ามไฟล์

| ตำแหน่งเป้าหมาย | ผู้รับช่วงต้องหาอะไรได้ |
|---|---|
| `AGENTS.md` | ลำดับการอ่าน ขอบเขตงาน วิธีตรวจและส่งต่อ รวมถึงกติกาเมื่อข้อกำหนดขัดกัน |
| `docs/INDEX.md` | สารบัญแยกตามงาน เช่น API, mobile, deployment |
| `docs/constitution.md` | กฎบังคับเรื่อง domain, tenant, compatibility, ข้อมูลลูกค้าและการตรวจรับ |
| `docs/product/` | วิสัยทัศน์ ผู้ใช้ MVP สิ่งที่อยู่นอกขอบเขตและ roadmap |
| `docs/architecture/` และ `docs/adr/` | ส่วนประกอบ ขอบเขต และเหตุผลที่เลือกแนวทางนี้แทนทางเลือกอื่น |
| `docs/standards/`, `docs/design/`, `docs/infrastructure/` | มาตรฐานโค้ด การทดสอบ หน้าจอ การติดตั้ง และกู้คืน |
| `openspec/changes/<id>/` | proposal, design, tasks และ delta spec ที่กำลังเสนอ |
| `openspec/specs/` | พฤติกรรมที่รับรองแล้วหลังรวมงานและ archive |
| `docs/handoff/current-state.md` | งานล่าสุด หลักฐานตรวจรับ เรื่องค้าง และงานถัดไปหนึ่งงาน |

โครงสร้างโค้ดเป้าหมาย: `apps/{web,mobile,api,worker}` เป็นจุดเริ่ม เพิ่ม `cli,mcp` เมื่อจำเป็น; `packages/` สำหรับ domain, application, contracts, auth, db, sdk และส่วนใช้ร่วม; `adapters/` เชื่อมระบบภายนอก; `functions/` สำหรับ Lambda; `infrastructure/` สำหรับ Docker, Compose และ AWS CDK

## 7. กติกาการทำงานต่อหนึ่ง Change

**ก่อนเริ่ม:** มีปัญหาที่ต้องแก้ ขอบเขต สิ่งที่ไม่ทำ ผู้มีสิทธิ์ใช้งาน และสถานการณ์ที่ชี้ว่าผ่านหรือไม่ผ่าน หากข้อสงสัยเปลี่ยนพฤติกรรมสำคัญให้ถามเจ้าของก่อนตัดสินใจ

1. ตรวจไฟล์จริงและงานค้าง อ่าน spec ที่เกี่ยวข้อง ระบุ Change ID และ requirement ที่ได้รับผลกระทบ
2. เสนอการเปลี่ยนแปลงด้วย OpenSpec เขียน scenario ที่สังเกตผลได้ และแยก technical design ออกจากพฤติกรรมของผู้ใช้
3. แบ่งงานตามลำดับ dependency พัฒนาเฉพาะขอบเขต ตรวจทั้งกรณีสำเร็จ ล้มเหลว และสิทธิ์ข้าม tenant
4. ตรวจ spec, lint, typecheck, tests, API compatibility และ migration ตามผลกระทบ บันทึกผลจริงพร้อมข้อที่ตรวจไม่ได้
5. หลัง review และรวมงาน อัปเดต canonical spec, archive และ handoff โดยไม่ทำเครื่องหมายงานที่ยังไม่ได้ตรวจว่าผ่าน

**เกณฑ์ปิดงาน:** ระบุหลักฐานต่อ acceptance criterion ได้ ผู้รับช่วงรู้ว่ามีอะไรเปลี่ยน ยังติดอะไร และต้องทำอะไรต่อ

## 8. ลำดับงานและเกณฑ์ตรวจรับ

Sprint 0 ครอบคลุม FND-001–015 ตรวจ [Handoff](docs/handoff/current-state.md) และ [งานพัฒนา bootstrap-platform](openspec/changes/archive/2026-12-15-bootstrap-platform/tasks.md) ก่อนเลือกงานที่ยังไม่เสร็จ

FND-001 เริ่มจาก [Product Vision](docs/product/vision.md) ตามด้วยกฎโครงการ เหตุผลด้านสถาปัตยกรรม และข้อเสนอ OpenSpec ใช้ [Blueprint ข้อ 3](SOFTWARE-DELIVERY-BLUEPRINT.md) เป็นเกณฑ์ตรวจรับทั้งสอง Sprint

| ลำดับ | ผลส่งมอบที่วางแผนไว้ |
|---|---|
| FND-002 | Constitution, AGENTS.md, INDEX และ handoff มีทางเข้าที่ AI ใหม่อ่านแล้วพบงานถัดไป |
| FND-003 | ADR ระบุเหตุผลและผลกระทบของ stack, tenant isolation, Expo, Lightsail และ Lambda |
| FND-004 | ร่าง `bootstrap-platform` มี proposal, design, tasks และ scenarios; บันทึกผล validation ตาม CLI รุ่นจริง |
| FND-005–007 | Workspace, Turbo, TypeScript และ Biome ติดตั้งจาก lockfile และตรวจ lint/typecheck ได้ |
| FND-008–010 | เว็บ Expo และ Hono เปิดได้ ตรวจการเรียก health endpoint จากอุปกรณ์ |
| FND-011–013 | migration จากฐานว่างผ่าน Login ได้ทั้งเว็บและมือถือ API ปฏิเสธคำขอที่ไม่มีสิทธิ์ |
| FND-014–015 | เริ่มระบบในเครื่องได้จาก README โดยไม่มี AWS และ CI ตรวจ spec, types, lint, tests |

### Sprint 1 — `workspace-first-work-item`

สร้าง change แยกหลัง Foundation โดยอ้าง AC-01 ถึง AC-06 ใน Blueprint ข้อ 3 ครบทุกข้อ รวมถึงการตอบรับคำเชิญ การแยกข้อมูล การส่งซ้ำ และผลบน iOS/Android แยกกัน

## 9. Roadmap และการส่งต่อ

| Phase | เป้าหมาย |
|---|---|
| -1 | เตรียมเอกสารและทดสอบส่งต่อ AI ใช้งาน FND-001–004 ร่วมกับ Sprint 0 โดยไม่นับซ้ำ |
| 0 | Foundation และ CI ตาม FND-005–015 |
| 1–2 | Identity, Workspace และ Work Management พิสูจน์เส้นทางแรกก่อนขยายฟีเจอร์ |
| 3–4 | Scrum, Kanban, offline, notifications และ flow analytics |
| 5–6 | นำ OpenSpec มาเป็นฟีเจอร์ผลิตภัณฑ์ เชื่อม Git, PR, deployment และ DORA |
| 7 | MCP และ AI Agent พร้อมข้อมูลผู้รับผิดชอบ สิทธิ์ งบ และผลตรวจ |
| 8 | Commercial launch, subscription, restore drill และการเผยแพร่แอป |

### ทดสอบกับ AI ที่ไม่มีประวัติแชต

ใช้ข้อความนี้กับ AI ที่อ่านไฟล์ทั้งแผนและโครงการได้:

> อ่าน PROJECT-PLAN.md และ SOFTWARE-DELIVERY-BLUEPRINT.md ตรวจ AGENTS.md, handoff, OpenSpec และไฟล์จริงเท่าที่มี สรุปเป้าหมาย ข้อจำกัด สถานะ งานถัดไปหนึ่งงานพร้อมรหัส เกณฑ์ตรวจรับ และเรื่องที่ต้องถามเจ้าของ ระบุไฟล์อ้างอิงและสิ่งที่ตรวจไม่ได้ ยังไม่แก้ไฟล์

ผ่านเมื่อ AI แยกสิ่งที่มีจริงจากแผนได้ เลือกงานตามหลักฐาน อธิบายข้อจำกัด Expo และ Lightsail ได้ และไม่อ้างว่า license หรือราคาได้รับอนุมัติแล้ว หากไม่ได้แนบแผนนี้ ให้ส่ง Blueprint กับเอกสารในโครงการแทนและปรับชื่อไฟล์ในคำสั่ง

### แบบส่งต่อเมื่อจบงาน (ฉบับย่อจาก Blueprint ข้อ 11)

```text
รหัสงาน / Change ID / commit หรือรุ่นเอกสาร:
สถานะ: planned | in progress | blocked | verified
ไฟล์ที่เปลี่ยนและเหตุผล:
หลักฐานต่อเกณฑ์ตรวจรับ — ผ่าน / ไม่ผ่าน / ยังไม่ได้ตรวจ:
คำสั่งที่รันจริงและผล:
คำตัดสินใหม่ / เรื่องค้าง:
งานถัดไปหนึ่งงานและเกณฑ์ตรวจรับ:
```

## 10. เรื่องที่รอเจ้าของตัดสินใจ

- ก่อนออกแบบหน้าจอจริง: ชื่อผลิตภัณฑ์ แบรนด์ และกลุ่มผู้ใช้หลักที่จะทดลอง
- ก่อนเผยแพร่ซอร์ส: MIT ทั้งผลิตภัณฑ์หรือเฉพาะ Community Core และขอบเขตโมดูลเชิงพาณิชย์
- ก่อนเปิดขาย: แพ็กเกจ ราคา โควตา และรูปแบบการสมัครผ่านเว็บหรือมือถือ
- ก่อนสร้างระบบ production: Region ที่มีบริการครบ งบประมาณ SLA ระยะเก็บข้อมูล เป้าหมายกู้คืน และข้อกำหนดลูกค้า
