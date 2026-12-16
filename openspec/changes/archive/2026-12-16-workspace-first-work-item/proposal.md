## Why

Foundation พิสูจน์แล้วว่าเว็บและมือถือใช้ session และ API เดียวกันได้ แต่ยังไม่มีข้อมูลของผลิตภัณฑ์ ต้องพิสูจน์เส้นทางแรกตาม [Product Vision](../../../docs/product/vision.md): หัวหน้าทีมสร้าง Workspace และงาน มอบหมายสมาชิก สมาชิกอัปเดตสถานะบนมือถือ แล้วหัวหน้าตรวจประวัติบนเว็บ โดยองค์กรอื่นอ่านไม่ได้และคำขอซ้ำไม่เกิดผลซ้ำ ก่อนขยายไป Board, Sprint และ offline

## What Changes

เส้นทางเดียว: สมัคร → เข้าสู่ระบบ → สร้าง Workspace → สร้าง Project → เชิญและตอบรับ → สร้างงาน → มอบหมาย → B เปลี่ยนสถานะบน Expo → ดูประวัติบนเว็บ ครอบคลุม AC-01 ถึง AC-06 ใน [Blueprint ข้อ 3](../../../SOFTWARE-DELIVERY-BLUEPRINT.md)

- ใช้ Better Auth Organization เป็น Workspace, Member และ Invitation ไม่สร้างระบบสมาชิกซ้ำ ([ADR 002](../../../docs/adr/002-boundaries.md))
- เพิ่ม Project, Work Item, ประวัติการเปลี่ยนสถานะ, ตารางกัน operation ซ้ำ และ outbox ใน schema `platform`
- เพิ่ม endpoint `/api/v1` ตาม OpenAPI/SDK เดิม เป็นการเพิ่มอย่างเดียว ไม่แก้ `GET /api/v1/me`
- Web: สร้าง/เชิญ/มอบหมาย/ดูประวัติ Mobile: My Work และเปลี่ยนสถานะ

**คำตัดสินของเจ้าของ (15 ธันวาคม 2026):** (1) `member` เปลี่ยนสถานะได้เฉพาะงานที่ตนรับผิดชอบ owner/admin สร้าง Project สร้างและมอบหมายงาน และเปลี่ยนสถานะได้ทุกงาน (2) ไม่ส่งอีเมลคำเชิญ ไม่บังคับยืนยันอีเมล ใช้ได้เฉพาะการพัฒนาในเครื่อง (3) สถานะชุดตายตัว Backlog, Ready, In Progress, Code Review, Testing, Done (4) ผู้ใช้นอก Workspace ได้ HTTP 404 ทุกกรณี

**ไม่รวม:** Board/List/Calendar, Sprint, Comment, Label, ไฟล์แนบ, Notification, offline/SQLite, workflow ที่ตั้งเองได้, ชนิดงานอื่นนอกจาก Task, ส่งอีเมลจริง, worker ที่อ่าน outbox, billing, AI, deployment และ AWS

## Capabilities

### New Capabilities
- `workspace-membership`: สร้าง Workspace และ Project เชิญสมาชิกและตอบรับคำเชิญ
- `work-items`: สร้าง มอบหมาย My Work เปลี่ยนสถานะ ประวัติ และการส่งซ้ำ รวมหลักฐานแยก iOS/Android
- `tenant-isolation`: ปฏิเสธการอ่านหรือแก้ข้อมูลข้าม Workspace ทุกช่องทาง

## Impact

- DB: migration ใหม่ (organization, member, invitation และตารางของผลิตภัณฑ์) ไม่มีข้อมูลเดิมต้องย้าย
- API: เพิ่ม `organization` plugin และ route `/api/v1`; client รุ่นเดิมไม่ได้รับผลกระทบ
- Dependency: ไม่เพิ่มแพ็กเกจภายนอก (Organization plugin อยู่ใน `better-auth` 1.7.30 ใบอนุญาต MIT) ตรวจ license ซ้ำหากเพิ่ม
- โครงสร้าง: เพิ่ม `packages/domain` และ `packages/application` ตาม ADR 002 เฉพาะส่วนที่ใช้ในเส้นทางนี้
- ไม่ต้องใช้ AWS credentials และไม่ deploy
