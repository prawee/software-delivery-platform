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
