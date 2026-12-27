# tenant-isolation Specification

## Purpose
แยกข้อมูลระหว่าง Workspace: API ตรวจสมาชิกภาพและบทบาทจากข้อมูลฝั่ง server ทุกคำขอ ตอบ 404 แก่ผู้ที่ไม่ใช่สมาชิกโดยไม่เปิดเผยว่ามีข้อมูลอยู่, ฐานข้อมูลปฏิเสธการอ้างอิงข้าม Workspace และผู้ถูกนำออกเสียสิทธิ์ในคำขอถัดไปทันที (มาจาก change `workspace-first-work-item` WFI-001–013)

## Requirements

### Requirement: Workspace-scoped access
ทุก endpoint ที่อ่านหรือเขียน Project, Work Item หรือประวัติ SHALL ตรวจตัวตนจาก session ตรวจว่าผู้ใช้เป็นสมาชิกของ Workspace ที่เป็นเจ้าของ resource นั้นจริงจากข้อมูลฝั่ง server และตรวจบทบาทก่อนทำงาน ห้ามเชื่อ Workspace ID จาก client เพียงอย่างเดียว

#### Scenario: Non-member cannot read or change work (AC-04)
- **GIVEN** C ไม่ใช่สมาชิกของ Workspace ของ A และทราบ ID ของงานนั้น
- **WHEN** C อ่าน เปลี่ยนสถานะ หรืออ่านประวัติของงาน ไม่ว่าจะส่ง Workspace ID ใด
- **THEN** API ตอบ HTTP 404 ทุกคำขอ ข้อมูลงานและประวัติไม่เปลี่ยน และการตอบสนองไม่เปิดเผยชื่อ รายละเอียด หรือการมีอยู่ของงาน

#### Scenario: Mismatched workspace in path
- **GIVEN** C เป็นสมาชิกของ Workspace อื่นที่ตนมีสิทธิ์
- **WHEN** C ส่ง ID งานของ Workspace ของ A ภายใต้ path ของ Workspace ตนเอง
- **THEN** API ตอบ HTTP 404 เช่นเดียวกับงานที่ไม่มีอยู่

#### Scenario: Unauthenticated request
- **WHEN** เรียก endpoint เหล่านี้โดยไม่มี session
- **THEN** API ตอบ HTTP 401 โดยไม่เปิดเผยข้อมูล

### Requirement: Cross-tenant references rejected by the database
ฐานข้อมูล SHALL ปฏิเสธข้อมูลที่ผูก Project, Work Item หรือประวัติเข้ากับ Workspace ต่างกัน เพื่อให้ข้อผิดพลาดในโค้ดไม่ทำให้ข้อมูลข้าม tenant

#### Scenario: Cross-workspace row
- **WHEN** พยายามบันทึกงานที่ `workspace_id` ไม่ตรงกับ Project ของงานนั้น หรือประวัติที่ไม่ตรงกับงาน
- **THEN** PostgreSQL ปฏิเสธด้วย constraint และไม่มีข้อมูลถูกบันทึก

### Requirement: Removed member loses access
ผู้ที่ถูกนำออกจาก Workspace หรือออกเอง SHALL เสียสิทธิ์อ่านและแก้งานของ Workspace ทันทีในคำขอถัดไป แม้ session ยังไม่หมดอายุ

#### Scenario: Access revoked
- **GIVEN** B เคยเป็นสมาชิกและมี session ที่ยังใช้ได้
- **WHEN** B ถูกนำออกจาก Workspace แล้วอ่านหรือเปลี่ยนสถานะงานเดิม
- **THEN** API ตอบ HTTP 404 และสถานะกับประวัติไม่เปลี่ยน

### Requirement: Board, WIP, comments and labels are workspace-scoped
ทุก endpoint ของบอร์ด WIP limit comment และ label SHALL ตรวจสมาชิกภาพจากข้อมูลฝั่ง server ทุกคำขอเหมือน endpoint ของงาน ผู้ที่ไม่ใช่สมาชิก หรือผู้ที่ถูกนำออกแล้ว ได้ HTTP 404 โดยไม่เปิดเผยว่ามีข้อมูลอยู่ และฐานข้อมูล SHALL ปฏิเสธ WIP limit, comment หรือ label ที่ผูกข้าม Workspace

#### Scenario: Non-member probes board and comments (BRD-AC-10)
- **GIVEN** C ไม่ใช่สมาชิกของ Workspace ของ A และทราบ ID ของ Workspace, Project, งาน และ label
- **WHEN** C อ่านบอร์ด ตั้ง WIP limit เขียน comment อ่าน label หรือกำหนด label ของงาน
- **THEN** API ตอบ HTTP 404 ทุกคำขอ body ไม่มีชื่อหรือรายละเอียดของข้อมูล และข้อมูลทั้งหมดไม่เปลี่ยน

#### Scenario: Label from another workspace
- **GIVEN** A เป็นผู้ดูแลของสอง Workspace
- **WHEN** A ติด label ของ Workspace หนึ่งให้งานของอีก Workspace
- **THEN** API ตอบ HTTP 422 และ PostgreSQL ปฏิเสธแถวนั้นแม้โค้ดข้ามการตรวจ

#### Scenario: Removed member loses board and comment access
- **GIVEN** B ถูกนำออกจาก Workspace แต่ session ยังใช้ได้
- **WHEN** B อ่านบอร์ดหรือเขียน comment
- **THEN** API ตอบ HTTP 404 และไม่มี comment ใหม่
