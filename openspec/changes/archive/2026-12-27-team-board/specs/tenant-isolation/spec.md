## ADDED Requirements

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
