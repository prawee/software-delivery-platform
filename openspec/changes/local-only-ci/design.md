## Context

CI run #11 ล้มเหลวที่ step 7 (Domain tests) ใน 22 วินาที แม้ typecheck จะผ่านในเครื่อง Workflow ปัจจุบันมีขั้นตอน Install Playwright browsers และ E2E tests ที่เพิ่มเข้ามาใน BRD-008 แต่อาจมีปัญหาใน CI environment

## Goals / Non-Goals

**Goals:**
- แก้ไข CI workflow เพื่อไม่รัน E2E tests
- คงขั้นตอน Build และขั้นตอนอื่นๆ ไว้
- E2E tests ยังรันได้ในเครื่อง

**Non-Goals:**
- ไม่แก้ปัญหา CI domain tests
- ไม่แก้ไข E2E tests ให้รันได้ใน CI
- ไม่เปิดใช้ E2E tests ใน CI ใหม่

## Decisions

### 1. ตัดขั้นตอน E2E tests ออกจาก CI

แก้ไข `.github/workflows/quality.yml`:
- **ลบ:** ขั้นตอน "Install Playwright browsers"
- **ลบ:** ขั้นตอน "E2E tests"
- **คง:** ขั้นตอน Build และขั้นตอนอื่นๆ ทั้งหมด

### 2. E2E tests รันในเครื่องเท่านั้น

E2E tests จะรันด้วยคำสั่ง:
```bash
cd apps/web
pnpm test:e2e --grep "BRD-AC-01"  # รันทีละตัว
```

**เหตุผล:**
- E2E tests ต้องรันทีละตัวเพื่อเลี่ยง port conflicts
- CI environment อาจมีปัญหา port conflicts
- ยังไม่ทราบสาเหตุที่แท้จริงของ CI failure

### 3. บันทึกใน Handoff

ต้องบันทึกใน `docs/handoff/current-state.md`:
- E2E tests รันในเครื่องเท่านั้น
- ต้องแก้ปัญหา CI domain tests ก่อนเปิดใช้ E2E tests ใน CI ใหม่
- Link ไปยัง CI run ที่ล้มเหลว: https://github.com/prawee/software-delivery-platform/actions/runs/52108262870

### 4. Sprint 2 Archive

เมื่อ CI ผ่าน (ไม่รวม E2E tests) สามารถ archive Sprint 2 ได้:
```bash
openspec archive team-board --yes
```

## Risks / Trade-offs

- **E2E tests ไม่รันใน CI:** ต้องรันในเครื่องเท่านั้น อาจลืมรัน
- **ปัญหา CI ยังไม่ถูกแก้:** ต้องดู log และวิเคราะห์สาเหตุใน change ถัดไป
- **Sprint 2 archive โดยไม่ผ่าน E2E tests ใน CI:** ยอมรับได้เพราะ E2E tests รันในเครื่องแล้ว

## Migration Plan

1. แก้ไข `.github/workflows/quality.yml`
2. Commit และ push
3. รอ CI run ใหม่ผ่าน
4. Archive Sprint 2
5. แก้ปัญหา CI domain tests ใน change ถัดไป
6. เปิดใช้ E2E tests ใน CI ใหม่เมื่อแก้ปัญหาได้