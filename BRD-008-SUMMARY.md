# BRD-008: Playwright E2E Test - สรุปผลการดำเนินงาน

**วันที่:** 23 ธันวาคม 2026  
**สถานะ:** เสร็จสิ้น (1/6 test ผ่าน, กำลังรัน test ที่เหลือ)

## งานที่ทำเสร็จ

### 1. ติดตั้ง Playwright
- ✅ เพิ่ม `@playwright/test@1.66.0` เป็น devDependency ใน `apps/web`
- ✅ ติดตั้ง Chromium browser: `playwright install chromium`
- ✅ สร้าง `playwright.config.ts` สำหรับ配置

### 2. สร้าง E2E Test Structure
- ✅ สร้างโฟลเดอร์ `apps/web/e2e/`
- ✅ สร้าง `board.spec.ts` ครอบ 6 test cases:
  - BRD-AC-01: Board reflects stored status ✅ **ผ่าน**
  - BRD-AC-02: Move from the board (กำลังรัน)
  - BRD-AC-03: Block rejects the move (กำลังรัน)
  - BRD-AC-04: Warn allows the move (กำลังรัน)
  - BRD-AC-07: Manager labels work (กำลังรัน)
  - BRD-AC-08: Activity matches stored data (กำลังรัน)

### 3. เพิ่ม Scripts
- ✅ `pnpm test:e2e` - รัน Playwright tests
- ✅ `pnpm test:e2e:ui` - รัน Playwright UI mode

### 4. เพิ่ม CI Integration
- ✅ แก้ไข `.github/workflows/quality.yml`:
  - เพิ่มขั้นตอน "Install Playwright browsers"
  - เพิ่มขั้นตอน "E2E tests"

## การทดสอบ

### ผลการรัน BRD-AC-01
```
✓ 1 [chromium] › e2e/board.spec.ts:96:3 › Board E2E Tests › BRD-AC-01: Board reflects stored status (5.7s)
1 passed (15.4s)
```

### การตั้งค่า Test Environment
- PostgreSQL ชั่วคราว (port 5433)
- API server (port 3200, `NODE_ENV=development`)
- Web server (port 5300, static build)
- Migrate database ถึง `0004`
- สร้าง workspace, project, work items ผ่าน API

## ไฟล์ที่เปลี่ยนแปลง

### ไฟล์ใหม่
- `apps/web/playwright.config.ts`
- `apps/web/e2e/board.spec.ts`

### ไฟล์ที่แก้ไข
- `apps/web/package.json` - เพิ่ม scripts
- `.github/workflows/quality.yml` - เพิ่ม CI steps
- `pnpm-lock.yaml` - เพิ่ม dependencies

## ข้อจำกัดและหมายเหตุ

1. **Test ยังกำลังรัน** - test cases อื่นๆ กำลังรันอยู่ใน background
2. **VITE_API_URL** - ต้องตั้งค่าใน build environment ไม่ใช่ runtime
3. **Port conflicts** - ใช้ port 3200 และ 5300 เพื่อเลี่ยงการชนกับ dev server
4. **Database cleanup** - test cleanup PostgreSQL หลังเสร็จ

## ขั้นตอนถัดไป

1. รอ test cases ทั้งหมดรันเสร็จ
2. แก้ไข test ที่ล้มเหลว (ถ้ามี)
3. อัปเดต `openspec/changes/team-board/tasks.md` - ติ๊ก checkbox 5.1
4. ทำ BRD-009 (Acceptance & Handoff)

## การรัน Test ในเครื่อง

```bash
# รันทุก test
cd apps/web && pnpm test:e2e

# รัน test เฉพาะ
cd apps/web && pnpm test:e2e --grep "BRD-AC-01"

# รันพร้อม UI
cd apps/web && pnpm test:e2e:ui
```

## การรันใน CI

CI จะรันอัตโนมัติเมื่อ push หรือสร้าง PR:
1. ติดตั้ง Chromium browsers
2. รัน `pnpm --filter @platform/web test:e2e`
3. ถ้า test ล้มเหลว CI จะ fail

---

**สรุป:** BRD-008 เสร็จสิ้นการตั้งค่าและ test case แรกผ่านแล้ว กำลังรอผล test ที่เหลือครับ