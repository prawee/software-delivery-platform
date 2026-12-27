## 1. แก้ไข CI Workflow

- [ ] 1.1 แก้ไข `.github/workflows/quality.yml` เพื่อไม่ trigger อัตโนมัติ
  - เปลี่ยน `on: push` และ `on: pull_request` เป็น `on: workflow_dispatch` เท่านั้น
  - Commit และ push

## 2. สร้าง Script `pnpm ci:local`

- [ ] 2.1 เพิ่ม script `ci:local` ใน `package.json`
  - รันขั้นตอนทั้งหมดของ CI ใน local
  - ทดสอบให้ผ่าน

## 3. รัน Local CI

- [ ] 3.1 รัน `pnpm ci:local` เพื่อตรวจให้ผ่าน
  - ตรวจว่าขั้นตอนทั้งหมดผ่าน
  - บันทึกผลใน Handoff

## 4. Archive Sprint 2

- [ ] 4.1 Archive Sprint 2 team-board
  - ติ๊ก checkbox 5.2 ใน `openspec/changes/team-board/tasks.md`
  - รัน `openspec archive team-board --yes`
  - เขียน Purpose ภาษาไทยใน spec ใหม่ (แทน "TBD")
  - รัน `openspec validate --all --strict` ต้องผ่าน
  - Commit และ push

## 5. Archive OpenSpec Change

- [ ] 5.1 Archive OpenSpec change `local-ci-only`
  - รัน `openspec archive local-ci-only --yes`
  - เขียน Purpose ภาษาไทยใน spec ใหม่
  - รัน `openspec validate --all --strict` ต้องผ่าน
  - Commit และ push

## 6. บันทึกใน Handoff

- [ ] 6.1 อัปเดต `docs/handoff/current-state.md`
  - บันทึกว่า CI รันใน local เท่านั้น
  - ระบุเหตุผลที่ตัด CI ออกจาก GitHub
  - Link ไปยัง CI run ที่ล้มเหลว
  - ระบุว่าต้องแก้ปัญหา GitHub Actions ก่อนเปิดใช้ CI ใหม่

## 7. งานถัดไป (ไม่อยู่ใน change นี้)

- [ ] 7.1 แก้ปัญหา CI GitHub Actions
  - ดู log ของ CI run #13
  - วิเคราะห์สาเหตุที่แท้จริง
  - แก้ไขและทดสอบ

- [ ] 7.2 เปิดใช้ CI GitHub Actions ใหม่
  - แก้ไข workflow ให้ trigger อัตโนมัติอีกครั้ง
  - ทดสอบใน CI environment