## 1. แก้ไข CI Workflow

- [ ] 1.1 แก้ไข `.github/workflows/quality.yml` เพื่อไม่รัน E2E tests
  - ลบขั้นตอน "Install Playwright browsers"
  - ลบขั้นตอน "E2E tests"
  - คงขั้นตอน Build และขั้นตอนอื่นๆ ไว้
  - Commit และ push

## 2. ตรวจ CI

- [ ] 2.1 รอ CI run ใหม่ผ่าน (ไม่รวม E2E tests)
  - ตรวจว่าขั้นตอนทั้งหมดผ่าน
  - บันทึกผลใน Handoff

## 3. Archive Sprint 2

- [ ] 3.1 Archive Sprint 2 team-board
  - ติ๊ก checkbox 5.2 ใน `openspec/changes/team-board/tasks.md`
  - รัน `openspec archive team-board --yes`
  - เขียน Purpose ภาษาไทยใน spec ใหม่ (แทน "TBD")
  - รัน `openspec validate --all --strict` ต้องผ่าน
  - Commit และ push

## 4. บันทึกใน Handoff

- [ ] 4.1 อัปเดต `docs/handoff/current-state.md`
  - บันทึกว่า E2E tests รันในเครื่องเท่านั้น
  - ระบุเหตุผลที่ตัด E2E tests ออกจาก CI
  - Link ไปยัง CI run ที่ล้มเหลว
  - ระบุว่าต้องแก้ปัญหา CI domain tests ก่อนเปิดใช้ E2E tests ใน CI ใหม่

## 5. งานถัดไป (ไม่อยู่ใน change นี้)

- [ ] 5.1 แก้ปัญหา CI domain tests
  - ดู log ของ CI run #11
  - วิเคราะห์สาเหตุที่แท้จริง
  - แก้ไขและทดสอบ

- [ ] 5.2 เปิดใช้ E2E tests ใน CI ใหม่
  - แก้ไข E2E tests ให้รันได้ใน CI (dynamic ports)
  - เพิ่มขั้นตอน Install Playwright browsers และ E2E tests กลับเข้า CI
  - ทดสอบใน CI environment