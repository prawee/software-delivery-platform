# platform-foundation Specification

## Purpose
รับรองฐาน Foundation ของโครงการ: ติดตั้งและเริ่มระบบในเครื่องได้โดยไม่ต้องมี AWS, Web และ Expo เรียก Hono API เดียวกันได้, Drizzle สร้างฐาน PostgreSQL จากว่าง, API ตรวจ session ของ Better Auth ผ่าน OpenAPI และ CI ตรวจคุณภาพทุกขั้นตอน (มาจาก change `bootstrap-platform` FND-005–015)

## Requirements

### Requirement: Reproducible local workspace
The workspace SHALL support a clean installation without AWS credentials.

#### Scenario: Fresh checkout (FND-005–007, FND-014)
- **WHEN** ผู้พัฒนาทำตาม README ใช้ Node และ pnpm รุ่นที่ระบุ ติดตั้งด้วย frozen lockfile และเริ่มบริการในเครื่อง
- **THEN** lockfile ไม่เปลี่ยน PostgreSQL พร้อมใช้งาน และ lint กับ typecheck ผ่าน

### Requirement: Shared API reachability
Web and Expo clients SHALL reach the configured Hono API.

#### Scenario: Client connectivity (FND-008–010)
- **WHEN** เว็บและ Expo เรียก GET /health ที่ API URL ของสภาพแวดล้อมทดสอบ
- **THEN** แต่ละ client ได้ HTTP 200 และบันทึกผลแยก Web, iOS, Android

### Requirement: PostgreSQL migrations
Drizzle SHALL initialize an empty PostgreSQL database from committed migrations.

#### Scenario: Isolated database (FND-011)
- **WHEN** รัน migration บน PostgreSQL ว่างที่แยกจากฐานจริง แล้วรันซ้ำ
- **THEN** พบ schema ของระบบและประวัติ migration ครบ โดยรอบซ้ำไม่เพิ่มประวัติและข้อมูลเดิมยังอยู่

### Requirement: Session enforcement
The API SHALL validate Better Auth sessions on a protected endpoint documented in OpenAPI.

#### Scenario: Authenticated request (FND-011–013)
- **WHEN** migration บนฐานว่างสำเร็จและผู้ใช้เข้าสู่ระบบผ่าน Web และ Expo แล้วเรียก endpoint ที่ต้องมี session
- **THEN** ทั้งสอง client ได้ข้อมูลของผู้ใช้ที่เข้าสู่ระบบตรงกัน

#### Scenario: Missing session (FND-012–013)
- **WHEN** เรียก endpoint เดียวกันโดยไม่มี session
- **THEN** API ตอบ HTTP 401 โดยไม่เปิดเผยข้อมูลผู้ใช้

### Requirement: Continuous verification
CI SHALL check OpenSpec, lint, formatting, types, automated tests, PostgreSQL migrations and builds.

#### Scenario: Passing checks (FND-015)
- **WHEN** pull request ติดตั้งจาก frozen lockfile แล้วผ่านทุกขั้นตอน รวม migration บนฐานว่างและรันซ้ำ
- **THEN** CI รายงานว่าผ่านหลัง build API, Web และ export Expo ทั้ง iOS และ Android สำเร็จ

#### Scenario: Failing check (FND-015)
- **WHEN** มีการตรวจอย่างน้อยหนึ่งรายการล้มเหลวใน pull request
- **THEN** CI แสดงชื่อขั้นตอนที่ผิดพลาดและไม่รายงานผลรวมว่าผ่าน
