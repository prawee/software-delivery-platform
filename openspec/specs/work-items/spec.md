# work-items Specification

## Purpose
สร้าง มอบหมาย และเปลี่ยนสถานะงานใน Project: My Work ของผู้ใช้, ชุดสถานะ Backlog ถึง Done, การเปลี่ยนสถานะที่มี operation ID และ expected version บันทึกสถานะ ประวัติ และ outbox event ใน transaction เดียวแบบ idempotent, ประวัติที่เว็บแสดง และการตรวจรับแยก Web, iOS และ Android (มาจาก change `workspace-first-work-item` WFI-001–013)

## Requirements

### Requirement: Work item creation and assignment
เจ้าของหรือผู้ดูแล SHALL สร้างงานใน Project และมอบหมายให้สมาชิกของ Workspace เดียวกันได้ งานใหม่เริ่มที่สถานะ Ready ถ้ามีผู้รับผิดชอบ มิฉะนั้นเริ่มที่ Backlog ผู้รับผิดชอบต้องเป็นสมาชิกของ Workspace ที่เป็นเจ้าของ Project เท่านั้น

#### Scenario: A creates and assigns work to B (AC-01)
- **GIVEN** B เป็นสมาชิกของ Workspace แล้ว
- **WHEN** A สร้างงานใน Project และมอบหมายให้ B
- **THEN** งานมี Project และ Workspace ที่ถูกต้อง ผู้รับผิดชอบเป็น B และสถานะเป็น Ready

#### Scenario: Assignee must be a member
- **WHEN** A มอบหมายงานให้ผู้ใช้ที่ไม่ใช่สมาชิกของ Workspace
- **THEN** API ตอบ HTTP 422 และงานไม่ถูกสร้างหรือเปลี่ยน

### Requirement: My Work
API และ Client SHALL แสดงงานที่มอบหมายให้ผู้ใช้ปัจจุบันในทุก Workspace ที่ผู้ใช้เป็นสมาชิก

#### Scenario: B sees assigned work on Expo (AC-02)
- **WHEN** B เข้าสู่ระบบบน Expo กับเซิร์ฟเวอร์เดียวกับเว็บและเปิด My Work
- **THEN** งานที่ A มอบหมายแสดงพร้อมสถานะ Ready

### Requirement: Status change
ผู้รับผิดชอบงาน เจ้าของ หรือผู้ดูแล SHALL เปลี่ยนสถานะงานเป็นสถานะอื่นในชุด Backlog, Ready, In Progress, Code Review, Testing, Done ได้ คำขอต้องมี operation ID และ expected version การเปลี่ยนสถานะ ประวัติ และ outbox event ต้องบันทึกใน transaction เดียว

#### Scenario: B moves Ready to In Progress (AC-02)
- **GIVEN** งานที่มอบหมายให้ B อยู่ที่ Ready
- **WHEN** B เปลี่ยนเป็น In Progress บน Expo
- **THEN** API ตอบสำเร็จ และเว็บแสดง In Progress เมื่อโหลดข้อมูลอีกครั้ง

#### Scenario: Version conflict
- **GIVEN** งานถูกเปลี่ยนไปแล้วหลังจาก client อ่าน version ล่าสุด
- **WHEN** client ส่งคำขอด้วย operation ID ใหม่และ expected version ที่เก่า
- **THEN** API ตอบ HTTP 409 และสถานะกับประวัติไม่เปลี่ยน

#### Scenario: Non-assignee member cannot change status
- **GIVEN** D เป็นสมาชิกบทบาท member แต่ไม่ใช่ผู้รับผิดชอบงาน
- **WHEN** D เปลี่ยนสถานะงาน
- **THEN** API ตอบ HTTP 403 และสถานะกับประวัติไม่เปลี่ยน

#### Scenario: Unchanged status rejected
- **WHEN** คำขอระบุสถานะเดียวกับปัจจุบัน
- **THEN** API ตอบ HTTP 422 และไม่เกิดประวัติใหม่

### Requirement: Transition history
System SHALL เก็บประวัติทุกการเปลี่ยนสถานะ ได้แก่ ผู้แก้ เวลา UTC สถานะเดิม สถานะใหม่ และ operation ID และเว็บ SHALL แสดงประวัตินั้น

#### Scenario: History matches stored data (AC-03)
- **GIVEN** B เปลี่ยนสถานะงานแล้ว
- **WHEN** A เปิดประวัติงานบนเว็บ
- **THEN** แสดงผู้แก้เป็น B เวลา สถานะเดิม และสถานะใหม่ตรงกับแถวที่บันทึกในฐานข้อมูล

### Requirement: Idempotent status change
คำขอเปลี่ยนสถานะที่ส่งซ้ำด้วย operation ID เดิมจากผู้ใช้และ Workspace เดิม SHALL ให้ผลเหมือนครั้งแรกโดยไม่สร้างการเปลี่ยน ประวัติ หรือ outbox event เพิ่ม หาก operation ID เดิมมาพร้อมเนื้อหาต่างกัน SHALL ถูกปฏิเสธ

#### Scenario: Replay with same operation ID (AC-05)
- **GIVEN** B ส่งคำขอเปลี่ยนเป็น In Progress ด้วย operation ID หนึ่งสำเร็จแล้ว
- **WHEN** B ส่งคำขอเดิมซ้ำด้วย operation ID เดิม
- **THEN** API ตอบผลเดิม สถานะเปลี่ยนครั้งเดียว มีประวัติและ outbox event อย่างละหนึ่งรายการ

#### Scenario: Same operation ID with different content
- **WHEN** B ส่ง operation ID เดิมแต่ระบุสถานะปลายทางต่างจากครั้งแรก
- **THEN** API ตอบ HTTP 409 และไม่มีการเปลี่ยนเพิ่ม

#### Scenario: Concurrent replay
- **WHEN** คำขอเดียวกันด้วย operation ID เดียวกันถูกส่งพร้อมกันหลายคำขอ
- **THEN** เกิดการเปลี่ยนสถานะ ประวัติ และ outbox event อย่างละหนึ่งรายการเท่านั้น

### Requirement: Per-platform verification
ผลตรวจรับ SHALL แยกบันทึก Web, iOS และ Android โดยระบุว่าผลใดรันจริงบนอุปกรณ์หรือ Simulator และผลใดยังไม่ได้ตรวจ

#### Scenario: Platform evidence (AC-06)
- **WHEN** ปิดงานของ Sprint 1
- **THEN** Handoff มีผลของ AC-01 ถึง AC-05 แยกตาม Web, iOS และ Android พร้อมวิธีที่ใช้ตรวจ และไม่ใช้ผลของแพลตฟอร์มหนึ่งแทนอีกแพลตฟอร์ม

### Requirement: Work item comments
สมาชิกทุกบทบาทของ Workspace SHALL เขียน comment ในงานของ Workspace นั้นได้ ข้อความที่ตัดช่องว่างหัวท้ายแล้วต้องยาว 1–5,000 ตัวอักษรนับเป็น code point และระบบเก็บข้อความที่ตัดแล้ว คำขอต้องมี operation ID การบันทึก comment และ outbox event ต้องอยู่ใน transaction เดียว การส่งซ้ำด้วย operation ID เดิมจากผู้ใช้และ Workspace เดิมต้องไม่สร้าง comment ซ้ำ การเขียน comment ไม่เปลี่ยน version ของงาน

#### Scenario: Member comments on assigned work (BRD-AC-06)
- **GIVEN** B เป็น member และเป็นผู้รับผิดชอบงาน
- **WHEN** B เขียน comment ในงานบน Expo
- **THEN** API ตอบสำเร็จ A เห็น comment พร้อมผู้เขียนและเวลาบนเว็บหลังโหลดใหม่ และ version ของงานไม่เปลี่ยน

#### Scenario: Replay comment with same operation ID
- **GIVEN** B เขียน comment ด้วย operation ID หนึ่งสำเร็จแล้ว
- **WHEN** B ส่งคำขอเดิมซ้ำด้วย operation ID เดิม
- **THEN** API ตอบผลเดิม และมี comment กับ outbox event อย่างละหนึ่งรายการ

#### Scenario: Concurrent comment replay
- **WHEN** คำขอ comment เดียวกันด้วย operation ID เดียวกันถูกส่งพร้อมกันหลายคำขอ
- **THEN** มี comment และ outbox event อย่างละหนึ่งรายการเท่านั้น และทุกคำขอที่สำเร็จได้ผลเดียวกัน

#### Scenario: Same operation ID for a different request kind
- **GIVEN** B ใช้ operation ID หนึ่งเปลี่ยนสถานะงานสำเร็จแล้ว
- **WHEN** B ส่ง comment ด้วย operation ID เดิม
- **THEN** API ตอบ HTTP 409 และไม่มี comment ใหม่

#### Scenario: Empty or oversized comment
- **WHEN** ผู้ใช้ส่ง comment ที่ว่างหลังตัดช่องว่าง (รวมช่องว่างพิเศษเช่น U+00A0 และ U+3000) ยาวเกิน 5,000 code point หรือมีอักขระ U+0000
- **THEN** API ตอบ HTTP 422 และไม่มี comment ถูกบันทึก ส่วนข้อความ 5,000 code point ที่มี emoji ถูกบันทึกได้ ไม่เกิด HTTP 500

### Requirement: Work item labels
เจ้าของหรือผู้ดูแล SHALL สร้าง label ของ Workspace ที่มีชื่อไม่ซ้ำ (ไม่สนตัวพิมพ์) ยาว 1–50 ตัวอักษร และสีรูปแบบ `#RRGGBB` และกำหนดชุด label ของงานได้ คำขอกำหนดชุด label ต้องมี operation ID การเปลี่ยน ประวัติ และ outbox event ต้องอยู่ใน transaction เดียว label ต้องอยู่ใน Workspace เดียวกับงาน การเปลี่ยน label ไม่เปลี่ยน version ของงาน

#### Scenario: Manager labels work (BRD-AC-07)
- **GIVEN** A สร้าง label "bug" ใน Workspace แล้ว
- **WHEN** A ติด label "bug" ให้งานของ B
- **THEN** บอร์ดบนเว็บและแถวรายการ My Work บน Expo แสดง label "bug" บนงานนั้น

#### Scenario: Member cannot change labels
- **WHEN** B ซึ่งเป็น member ติดหรือถอด label ของงาน แม้เป็นงานที่ตนรับผิดชอบ
- **THEN** API ตอบ HTTP 403 และ label ของงานไม่เปลี่ยน

#### Scenario: Duplicate label name
- **WHEN** ผู้ดูแลสร้าง label "Bug" ขณะที่มี "bug" อยู่แล้วใน Workspace
- **THEN** API ตอบ HTTP 409 และไม่มี label ใหม่

#### Scenario: Invalid label
- **WHEN** ผู้ดูแลสร้าง label ที่ชื่อว่างหลังตัดช่องว่าง ยาวเกิน 50 ตัวอักษร มีอักขระ U+0000 หรือสีไม่ใช่รูปแบบ `#RRGGBB`
- **THEN** API ตอบ HTTP 422 ไม่มี label ใหม่ และไม่เกิด HTTP 500

#### Scenario: Invalid label set
- **WHEN** ผู้ดูแลกำหนดชุด label ที่มี label ID ซ้ำกันในคำขอ หรือมีมากกว่า 20 รายการ
- **THEN** API ตอบ HTTP 422 label ของงาน ประวัติ และ operation ไม่เปลี่ยน และไม่เกิด HTTP 500

#### Scenario: Remove all labels
- **GIVEN** งานมี label "bug"
- **WHEN** ผู้ดูแลกำหนดชุด label เป็นชุดว่าง
- **THEN** งานไม่มี label และประวัติระบุว่าถอด "bug"

#### Scenario: Unchanged label set rejected
- **WHEN** คำขอกำหนดชุด label เดียวกับที่งานมีอยู่
- **THEN** API ตอบ HTTP 422 และไม่เกิดประวัติใหม่

#### Scenario: Concurrent label changes
- **GIVEN** งานไม่มี label
- **WHEN** ผู้ดูแลสองคนกำหนดชุด label ของงานเดียวกันเป็น {bug} และ {ui} พร้อมกันด้วย operation ID ต่างกัน
- **THEN** ทั้งสองคำขอสำเร็จตามลำดับที่ได้ล็อก ชุด label สุดท้ายตรงกับคำขอที่ทำหลัง และประวัติของคำขอหลังระบุว่าถอด label ของคำขอแรกออก

### Requirement: Labels in My Work
รายการ My Work SHALL แสดง label ของแต่ละงานจาก Workspace เจ้าของงานนั้น โดยเงื่อนไขของรายการคงเดิม คือเฉพาะงานที่ผู้ใช้รับผิดชอบใน Workspace ที่ยังเป็นสมาชิก

#### Scenario: Labels per workspace in My Work
- **GIVEN** B เป็นสมาชิกสอง Workspace และรับผิดชอบงานในทั้งสอง แต่ละงานมี label ของ Workspace ตน
- **WHEN** B เปิด My Work
- **THEN** แต่ละงานแสดงเฉพาะ label ของ Workspace เจ้าของงาน ไม่มี label ข้าม Workspace และไม่มีงานที่ B ไม่ได้รับผิดชอบ

### Requirement: Work item activity
API และเว็บ SHALL แสดง activity ของงานเป็นรายการเดียวเรียงตามเวลา UTC แล้วตามชนิดและ ID เมื่อเวลาเท่ากัน รวมการเปลี่ยนสถานะ comment และการติดหรือถอด label แต่ละรายการแสดงผู้ทำ เวลา และรายละเอียดตามชนิด ข้อมูลประวัติสถานะเดิมของงานยังคงอยู่

#### Scenario: Activity matches stored data (BRD-AC-08)
- **GIVEN** B ย้ายงานเป็น In Progress, B เขียน comment และ A ติด label "bug" ตามลำดับ
- **WHEN** A เปิดงานบนเว็บ
- **THEN** activity แสดงสามรายการตามลำดับนั้น ผู้ทำ เวลา และรายละเอียดตรงกับแถวในฐานข้อมูล

### Requirement: Sprint 2 per-platform verification
ผลตรวจรับของ Sprint 2 SHALL แยกบันทึกตามระดับของเกณฑ์: เกณฑ์ระดับ API (BRD-AC-03, 04, 05, 10) ตรวจด้วย test กับ PostgreSQL จริงครั้งเดียวไม่ต้องแยกแพลตฟอร์ม เกณฑ์บนเว็บ (BRD-AC-01, 02, 03, 04, 07, 08) ตรวจในเบราว์เซอร์และมี test อัตโนมัติใน CI เกณฑ์บนมือถือ (BRD-AC-06, 07, 11) ตรวจบน iOS และ Android แยกกัน ระบุผลที่รันจริงกับผลที่ยังไม่ได้ตรวจ

#### Scenario: Platform evidence (BRD-AC-09)
- **WHEN** ปิดงานของ Sprint 2
- **THEN** Handoff มีผลของ BRD-AC-01 ถึง BRD-AC-11 ตามระดับข้างต้น พร้อมวิธีตรวจ GitHub Actions มีผลของ test อัตโนมัติเส้นทางบอร์ดที่ผ่าน และระบุว่าข้อจำกัด AC-06 ของ Sprint 1 ที่ยังค้าง (เครื่องจริง, ใช้ Chrome ปกติด้วยมือ, ออฟไลน์) ยังไม่ได้ปิด
