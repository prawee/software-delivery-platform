## Why

Sprint 1 พิสูจน์เส้นทางแรกแล้ว ([spec work-items](../../specs/work-items/spec.md)) แต่หัวหน้าทีมยังเห็นงานเป็นรายการทีละงาน ไม่เห็นภาพรวมว่างานค้างอยู่ขั้นไหน เว็บยังเปลี่ยนสถานะไม่ได้ ทีมคุยเรื่องงานต้องย้ายไปแชต และไม่มีอะไรเตือนเมื่องานกองในขั้นเดียวมากเกินไป [Project Plan](../../../PROJECT-PLAN.md) ข้อ 4 (P0) ข้อ 9 (Roadmap เฟส 1–2 Work Management ต่อด้วยเฟส 3–4 Scrum/Kanban) และ [Blueprint](../../../SOFTWARE-DELIVERY-BLUEPRINT.md) ข้อ 9 ข้อ 1–2 จึงให้ทำ Board, WIP, comment, label และ activity เป็นลำดับถัดไป Sprint 2 นี้ครอบงานพื้นฐานของเฟส 1–2 และส่วน Kanban (WIP) ของเฟส 3–4 ส่วน Scrum อยู่ใน Sprint ถัดไป

## What Changes

ทีมเห็นและเลื่อนงานบนบอร์ดบนเว็บ ส่วนสมาชิกบนมือถือเลื่อนงานจาก My Work โดยมี WIP คุมงานค้างทั้งสองช่องทาง

- **Board (เว็บเท่านั้น):** มุมมองบอร์ดของ Project แสดงหกคอลัมน์ตามชุดสถานะเดิม พร้อมจำนวนงาน ผู้รับผิดชอบ label และจำนวน comment เปลี่ยนสถานะจากบอร์ดด้วยปุ่มและคีย์บอร์ด (ไม่ใช้ drag-and-drop ใน Sprint นี้)
- **WIP limit:** owner/admin ตั้งเพดานงานต่อคอลัมน์ของ Project ได้สองแบบ: `warn` ย้ายได้แต่ได้คำเตือน และ `block` ปฏิเสธการย้ายหรือการสร้างงานที่ทำให้เกินเพดาน ไม่มีสิทธิ์ข้ามเพดาน (รวม owner/admin) คำขอที่แข่งกันเข้าช่องสุดท้ายต้องสำเร็จเพียงรายการเดียว
- **Comment:** สมาชิกเขียน comment ในงานได้ ส่งซ้ำด้วย operation ID เดิมไม่เกิด comment ซ้ำ
- **Label:** owner/admin สร้าง label ของ Workspace และกำหนดชุด label ของงาน
- **Activity:** ประวัติของงานรวมการเปลี่ยนสถานะ comment และการติดหรือถอด label เรียงตามเวลา
- **Expo:** My Work แสดง label และ comment เพิ่ม comment ได้ และแสดงผลการปฏิเสธหรือคำเตือนของ WIP เมื่อเปลี่ยนสถานะ ตรวจ iOS และ Android แยกกัน ไม่มีบอร์ดบนมือถือ
- **ทดสอบ:** เพิ่ม Playwright สำหรับเส้นทางบอร์ดบนเว็บและรันใน CI แทนสคริปต์ CDP ชั่วคราวนอก repo

**คำตัดสินของเจ้าของ (16 ธันวาคม 2026 ในแชตของ session ที่ร่าง change นี้: "ยืนยันขอบเขต Sprint 2 ตามข้อเสนอ โดยใช้ WIP ทั้งแบบเตือนและบล็อก สถานะตายตัว และกฎสิทธิ์เดิม"):** (1) ขอบเขตตามข้อเสนอ BRD-001–009 (2) WIP มีทั้งแบบเตือนและแบบบล็อก (3) ชุดสถานะตายตัวเดิม Backlog, Ready, In Progress, Code Review, Testing, Done (4) สิทธิ์เปลี่ยนสถานะใช้กฎเดิม: `member` เฉพาะงานที่ตนรับผิดชอบ owner/admin ได้ทุกงาน คำตัดสินนี้มีในแชตเท่านั้น เจ้าของยืนยันซ้ำแล้ว ต้องบันทึกใน Handoff พร้อมข้อด้านล่างใน task 1.1

**คำตัดสินเพิ่มของเจ้าของ (16 ธันวาคม 2026 ตอบคำถามในแชตเดียวกัน เลือกค่าที่ผู้ร่างเสนอทุกข้อ):**
1. comment: สมาชิกทุกบทบาทเขียนได้ (design ข้อ 5)
2. label: เฉพาะ owner/admin กำหนดชุด label ของงาน `member` ทำไม่ได้แม้งานของตน (design ข้อ 6)
3. WIP ตั้งได้เฉพาะ Ready, In Progress, Code Review, Testing ไม่ตั้งที่ Backlog/Done (design ข้อ 2)
4. WIP นับระดับ Project ไม่ใช่รายคนหรือข้าม Project (design ข้อ 2)
5. ไม่มี override: owner/admin ก็ย้ายหรือสร้างงานเข้าคอลัมน์ `block` ที่เต็มไม่ได้ (design ข้อ 3)
6. การสร้างงานที่มีผู้รับผิดชอบ (เริ่มที่ Ready) ถูกตรวจ WIP ของ Ready ด้วย: block เต็มได้ 422 warn ได้ 201 พร้อมคำเตือน (design ข้อ 4)
7. `@playwright/test` ใบอนุญาต Apache-2.0 (ไม่ใช่ MIT) และ CI ต้องดาวน์โหลด Chromium (design ข้อ 11)
8. ยอมให้ SDK ของ Sprint 1 เข้ากับ API ใหม่ไม่ได้ และปล่อย API, SDK, Web, Expo พร้อมกัน (design ข้อ 9)

**ไม่รวม:** workflow หรือคอลัมน์ที่ตั้งเองได้, บอร์ดบนมือถือ, drag-and-drop, swimlane, Sprint/Backlog/Planning (Sprint 3), แก้หรือลบ comment หรือ label, mention, ไฟล์แนบ, แจ้งเตือนและ worker อ่าน outbox, offline/SQLite, realtime (ต้องโหลดใหม่เพื่อเห็นข้อมูลล่าสุด), Maestro, i18n, flow metrics, AWS และ deployment ข้อจำกัด AC-06 ที่ค้างจาก Sprint 1 (เครื่องจริง, ใช้ Chrome ปกติด้วยมือ, ออฟไลน์) ไม่ได้ปิดใน Sprint นี้

## Capabilities

### New Capabilities
- `team-board`: มุมมองบอร์ดของ Project และ WIP limit แบบเตือนและบล็อก รวมการย้ายและการสร้างที่แข่งกัน

### Modified Capabilities
- `work-items`: เพิ่ม comment, label, activity และผลตรวจแยกแพลตฟอร์มของ Sprint 2 (เพิ่ม requirement ใหม่ ไม่แก้ requirement เดิม)
- `tenant-isolation`: เพิ่ม requirement ให้บอร์ด WIP comment และ label อยู่ในขอบเขต Workspace ทั้งที่ API และฐานข้อมูล

## Impact

- DB: migration `0004` เพิ่ม `wip_limit`, `comment`, `label`, `work_item_label`, `label_change` พร้อม FK แบบรวมกับ `workspace_id` และ index `(project_id, status)` บน `work_item` ไม่แก้ข้อมูลเดิม แถว `operation` ของ Sprint 1 ต้อง replay ได้เหมือนเดิม
- API และ contract: เพิ่ม endpoint `/api/v1` (GET/POST ตาม CORS เดิม) และ**เพิ่ม field ใน response เดิม** (`wipWarning` ในผลเปลี่ยนสถานะและสร้างงาน, `labels`/`activity` ในรายละเอียดงาน, `code` และรายละเอียดใน body 422) **SDK ที่ออกใน Sprint 1 เข้ากันไม่ได้** เพราะ `@platform/contracts` ใช้ `z.strictObject` กับ response และ `workError` จึง throw เมื่อเจอ field ใหม่ Sprint นี้คง schema แบบ strict ไว้เป็น guard กันข้อมูลรั่ว (AC-04) แล้วเพิ่ม field ใหม่แบบ optional ที่ระบุชื่อ และ schema 422 แยกสำหรับ WIP (design ข้อ 9) ปล่อย API, SDK, Web และ Expo พร้อมกัน ยอมรับได้เพราะยังไม่มี client ที่ปล่อยใช้จริง (ไม่มี deployment และแอปรันผ่าน Expo Go ในเครื่องเท่านั้น) ต้องบันทึกใน Handoff
- Outbox: เพิ่ม event `comment.created` และ `work_item.labels_changed` ยังไม่มีผู้อ่านเหมือน Sprint 1
- Dependency: เพิ่ม `@playwright/test` 1.66.0 เป็น devDependency เท่านั้น ใบอนุญาต Apache-2.0 ใช้เชิงพาณิชย์ได้ แต่ต้องให้เจ้าของยืนยันก่อนติดตั้งตาม Constitution ข้อ 5 ไม่เพิ่ม dependency ฝั่ง runtime
- CI: เพิ่มขั้นตอน Playwright ซึ่งดาวน์โหลดไบนารี Chromium จากเครือข่ายทุกครั้งที่รัน (เว้นแต่ใช้ cache) เวลารัน CI เพิ่มขึ้น
- ไม่ต้องใช้ AWS credentials และไม่ deploy
