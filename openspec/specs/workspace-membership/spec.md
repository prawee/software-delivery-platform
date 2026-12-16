# workspace-membership Specification

## Purpose
Workspace เป็นขอบเขตของทีม: ผู้ใช้สร้าง Workspace และเป็นเจ้าของ, เจ้าของหรือผู้ดูแลสร้าง Project และเชิญสมาชิกด้วยอีเมลโดยไม่ต้องใช้บริการส่งอีเมลภายนอก และผู้ถูกเชิญเป็นสมาชิกเมื่อเข้าสู่ระบบด้วยอีเมลที่ตรงกันแล้วตอบรับเท่านั้น (มาจาก change `workspace-first-work-item` WFI-001–013)

## Requirements

### Requirement: Workspace and project creation
ผู้ใช้ที่เข้าสู่ระบบแล้ว SHALL สร้าง Workspace ได้ และเป็นเจ้าของ Workspace นั้น สมาชิกที่เป็นเจ้าของหรือผู้ดูแล SHALL สร้าง Project ใน Workspace ได้

#### Scenario: A creates workspace and project (AC-01)
- **GIVEN** A สมัครและเข้าสู่ระบบบนเว็บแล้ว
- **WHEN** A สร้าง Workspace แล้วสร้าง Project ใน Workspace นั้น
- **THEN** A เป็น owner ของ Workspace และเห็น Project ในรายการของ Workspace นั้น

#### Scenario: Plain member cannot create project
- **GIVEN** B เป็นสมาชิกบทบาท member ของ Workspace
- **WHEN** B สร้าง Project
- **THEN** API ตอบ HTTP 403 และไม่มี Project ใหม่ถูกบันทึก

### Requirement: Invitation and acceptance
เจ้าของหรือผู้ดูแล SHALL เชิญผู้ใช้ด้วยอีเมลได้ ผู้ถูกเชิญ SHALL เป็นสมาชิกก็ต่อเมื่อเข้าสู่ระบบด้วยบัญชีที่อีเมลตรงกับคำเชิญและตอบรับ การเชิญต้องไม่ต้องใช้ AWS หรือบริการส่งอีเมลภายนอก

#### Scenario: B accepts and becomes member (AC-01)
- **GIVEN** A เชิญอีเมลของ B เข้า Workspace
- **WHEN** B เข้าสู่ระบบ เห็นคำเชิญของตนและตอบรับ
- **THEN** B เป็นสมาชิกบทบาท member ของ Workspace นั้น และคำเชิญมีสถานะตอบรับแล้ว

#### Scenario: Not a member before accepting (AC-01)
- **GIVEN** A เชิญอีเมลของ B แต่ B ยังไม่ตอบรับ
- **WHEN** A มอบหมายงานให้ B หรือ B เรียกอ่านงานใน Workspace
- **THEN** API ปฏิเสธทั้งสองคำขอและไม่มีข้อมูลงานถูกเปลี่ยน

#### Scenario: Wrong account cannot accept
- **GIVEN** คำเชิญออกให้อีเมลของ B
- **WHEN** ผู้ใช้ C ที่อีเมลต่างกันพยายามตอบรับด้วย ID ของคำเชิญนั้น
- **THEN** API ปฏิเสธและ C ไม่เป็นสมาชิก
