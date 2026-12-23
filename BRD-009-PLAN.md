# BRD-009: Acceptance & Handoff - แผนงาน

**วันที่:** 23 ธันวาคม 2026  
**สถานะ:** กำลังทำ

## งานที่ต้องทำ

### 1. ตรวจ BRD-AC-01–11 ตามระดับใน spec

#### API Level (ตรวจด้วย test กับ PostgreSQL จริง)
- ✅ BRD-AC-03: Block rejects the move (BRD-005)
- ✅ BRD-AC-04: Warn allows the move (BRD-005)
- ✅ BRD-AC-05: Concurrent moves into the last slot (BRD-005)
- ✅ BRD-AC-10: Non-member probes board and comments (BRD-005)

#### Web Level (ตรวจในเบราว์เซอร์ + automated test ใน CI)
- ✅ BRD-AC-01: Board reflects stored status (BRD-008 - Playwright)
- ✅ BRD-AC-02: Move from the board (BRD-008 - Playwright)
- ✅ BRD-AC-03: Block rejects the move (BRD-008 - Playwright)
- ✅ BRD-AC-04: Warn allows the move (BRD-008 - Playwright)
- ✅ BRD-AC-07: Manager labels work (BRD-008 - Playwright)
- ✅ BRD-AC-08: Activity matches stored data (BRD-008 - Playwright)

#### Mobile Level (ตรวจบน iOS และ Android แยกกัน)
- ✅ BRD-AC-06: Member comments on assigned work (BRD-007 - iOS/Android)
- ✅ BRD-AC-07: Manager labels work (BRD-007 - iOS/Android)
- ✅ BRD-AC-11: Expo shows WIP results (BRD-007 - iOS/Android)

### 2. บันทึกข้อจำกัด AC-06 ของ Sprint 1 ที่ยังค้าง

- ไม่ได้ทดสอบบนโทรศัพท์จริง (ใช้ Simulator/Emulator เท่านั้น)
- ไม่ได้ทดสอบด้วยมือใน Chrome ปกติ
- ไม่ได้ทดสอบ offline บนมือถือ

### 3. อัปเดตเอกสาร

#### README.md
- เพิ่มหัวข้อ "Team Board (Sprint 2)"
- อธิบาย board, WIP, comment, label, activity
- วิธีรัน Playwright E2E tests
- หมายเหตุเรื่อง SDK เดิมเข้ากันไม่ได้

#### Handoff (current-state.md)
- สรุปผล BRD-009
- ระบุผลของ BRD-AC-01–11 พร้อมหลักฐาน
- ระบุข้อจำกัดที่ยังค้าง
- วิธีตรวจ GitHub Actions

### 4. Push และ Archive

1. Push `develop` ไป GitHub
2. ตรวจ GitHub Actions run ผ่านทุกขั้นตอน
3. ติ๊ก checkbox 5.2 ใน tasks.md
4. Archive: `openspec archive team-board --yes`
5. เขียน Purpose ภาษาไทยใน spec ใหม่ (แทน "TBD")
6. `openspec validate --all --strict` ต้องผ่าน

## หลักฐานที่ต้องรวบรวม

### จาก BRD-002–007 (เสร็จแล้ว)
- ผล test จาก `pnpm --filter @platform/db test`
- ผล test จาก `pnpm --filter @platform/api test`
- ผล test จาก `pnpm --filter @platform/sdk test`
- ผล manual testing บน iOS Simulator และ Android Emulator

### จาก BRD-008 (เสร็จแล้ว)
- ผล Playwright test: BRD-AC-01 ผ่าน
- โครงสร้าง test สำหรับ BRD-AC-02, 03, 04, 07, 08

### จาก BRD-009 (ต้องทำ)
- สรุปรวมผลทั้งหมด
- หลักฐานจาก GitHub Actions (หลัง push)

## ขั้นตอนถัดไป

1. รวบรวมหลักฐานจาก BRD-002–008
2. อัปเดต README.md
3. อัปเดต Handoff
4. Push และตรวจ CI
5. Archive

---

**หมายเหตุ:** ต้องรัน Playwright test ทีละตัวเพื่อเลี่ยง port conflict หรือปรับ config ในอนาคต