## 1. Workspace และสมาชิก (spec: workspace-membership)
- [x] 1.1 WFI-001 เปิด organization plugin ตรวจกับ PostgreSQL จริงว่า signup ใน dev ได้ `emailVerified=true` สร้าง Workspace เชิญ ปฏิเสธบัญชีอีเมลไม่ตรง B เห็นและตอบรับสำเร็จเป็น member และนำสมาชิกออกได้ บันทึกผลจริงก่อนทำต่อ
- [x] 1.2 WFI-002 เพิ่ม Drizzle schema และ migration `0002` สำหรับ organization, member, invitation, `session.activeOrganizationId` ตรวจจากฐานว่างและรันซ้ำ
- [x] 1.3 WFI-003 ครอบ endpoint organization ตาม method และรูปแบบผลจริงใน design ข้อ 1 ใน `@platform/auth-client` สำหรับ Web และ Expo

## 2. ข้อมูลงานและความปลอดภัยข้าม Workspace (spec: work-items, tenant-isolation)
- [x] 2.1 WFI-004 migration `0003` สำหรับ project, work_item, status_transition, operation, outbox_event พร้อม FK แบบรวม ทดสอบว่า PostgreSQL ปฏิเสธแถวข้าม Workspace
- [x] 2.2 WFI-005 `packages/domain` และ `packages/application`: ชุดสถานะ กฎเปลี่ยนสถานะ สิทธิ์ตามบทบาท use case สร้างงาน มอบหมาย เปลี่ยนสถานะ พร้อม unit test ที่ไม่พึ่ง Hono/Drizzle
  - ตรวจใน application/domain ว่า `member` สร้าง Project ไม่ได้ (403 และไม่มีแถวใหม่) ไม่พึ่ง plugin
- [x] 2.3 WFI-006 เพิ่ม Drizzle repository และ transaction เปลี่ยนสถานะ (state, history, outbox, operation) ทดสอบกับ PostgreSQL ชั่วคราว รวมคำขอซ้ำ คำขอพร้อมกัน version ชน และ rollback

  - WFI-006 ทดสอบต่าง actor ใช้ operation ID เดียวกันใน Workspace เดียวกัน ไม่ replay ข้ามคน บันทึกผลเทียบ AC-05 (ผู้ใช้เดิม)

## 3. API และ contract
- [x] 3.1 WFI-007 เพิ่ม Zod contract, route Hono/OpenAPI และเมธอด `@platform/sdk` สำหรับ project, work item, ประวัติ, สถานะ และ `GET /me/work-items` ตรวจสถานะ 401/403/404/409/422
  - WFI-007 ระบุใน contract ว่างานใหม่มี `version: 1` client ต้องส่ง `expectedVersion: 1` ครั้งแรก
- [x] 3.2 WFI-008 ชุดทดสอบ API ครบ AC-01, AC-03, AC-04, AC-05 รวมผู้ใช้นอก Workspace การส่ง ID ข้าม path สมาชิกที่ถูกนำออก และ OpenAPI ตรงกับ endpoint
  - WFI-008 ผู้ถูกนำออก: หลัง `remove-member` session ของ B ยังใช้ได้ (`get-session` 200) แต่ทุก `/api/v1/workspaces/{workspaceId}/…` ของ Workspace นั้นตอบ 404 ทั้งอ่านรายการ อ่านงาน และเปลี่ยนสถานะ โดยสถานะและประวัติไม่เปลี่ยน และ owner ยังได้ 200 จาก route เดียวกันเพื่อยืนยันว่า route มีจริง (spec tenant-isolation "Access revoked") ตัวตรวจอยู่ใน `apps/api/test/removed-member.test.ts`

## 4. Client
- [x] 4.1 WFI-009 Web: สร้าง Workspace/Project/งาน เชิญ ตอบรับ มอบหมาย และดูประวัติ
- [ ] 4.2 WFI-010 Expo: My Work และเปลี่ยนสถานะ ใช้ API URL แยก iOS/Android และ SecureStore เดิม

## 5. ตรวจรับและส่งต่อ
- [ ] 5.1 WFI-011 ตรวจ AC-01 ถึง AC-05 จาก Web ผ่านเบราว์เซอร์จริง
- [ ] 5.2 WFI-012 ตรวจ AC-02, AC-03, AC-05 บน iOS Simulator และ Android Emulator แยกกัน บันทึกวิธีและสิ่งที่ยังไม่ได้ตรวจ (AC-06)
- [ ] 5.3 WFI-013 เพิ่มขั้นตอนใน CI หากจำเป็น README อัปเดต Handoff และเตรียม archive หลังผลผ่าน
