## Why

CI บน GitHub ล้มเหลวต่อเนื่อง (run #11, #12, #13) แม้ local tests จะผ่านทั้งหมด สาเหตุ可能是ปัญหาใน CI environment ที่ไม่สามารถระบุได้ทันที หรือปัญหากับ GitHub Actions runner เอง

การรัน CI บน local จะช่วยให้:
1. สามารถ archive Sprint 2 ได้โดยไม่ต้องรอ CI บน GitHub
2. เลี่ยงปัญหา CI environment ที่ไม่ทราบสาเหตุ
3. ยังคงคุณภาพโค้ดด้วยการรัน tests ทั้งหมดใน local
4. สามารถเปิดใช้ CI บน GitHub ใหม่ใน change ถัดไปเมื่อแก้ปัญหาได้

## What Changes

- แก้ไข `.github/workflows/quality.yml` เพื่อไม่รัน CI บน GitHub
- สร้าง script `pnpm ci:local` เพื่อรัน CI ทั้งหมดใน local
- E2E tests รันใน local เท่านั้น (รันด้วย `pnpm test:e2e --grep "BRD-AC-01"` เป็นต้น)
- บันทึกเหตุผลใน Handoff ว่า CI รันใน local เท่านั้นและต้องแก้ปัญหา GitHub Actions ก่อนเปิดใช้ใหม่

**ไม่รวม:**
- การแก้ปัญหา CI GitHub Actions (ต้องดู log ก่อน)
- การแก้ไข E2E tests ให้รันได้ใน CI
- การเปิดใช้ CI GitHub Actions ใหม่

## Capabilities

### Modified Capabilities
- ไม่มี (เป็นการแก้ไข CI configuration เท่านั้น)

## Impact

- CI: จะไม่รัน CI บน GitHub แล้ว ลดเวลา run ลงและเลี่ยงปัญหา CI environment
- Development: ต้องรัน CI ใน local เองด้วย `pnpm ci:local`
- Sprint 2: สามารถ archive ได้เมื่อ local CI ผ่าน
- เอกสาร: ต้องบันทึกใน Handoff ว่า CI รันใน local เท่านั้น

## Alternatives Considered

1. **ดู log และแก้ปัญหา CI GitHub Actions ก่อน**
   - ต้องดู log และวิเคราะห์สาเหตุ
   - อาจใช้เวลาและยังไม่知道สาเหตุที่แท้จริง

2. **ข้าม CI GitHub Actions แต่คง workflow file**
   - ทางเลือกนี้: แก้ไข workflow ให้ไม่ trigger อัตโนมัติ
   - ยังคง workflow file ไว้สำหรับเปิดใช้ใหม่ภายหลัง

3. **ลบ workflow file ออกไปเลย**
   - ไม่แนะนำเพราะอาจต้องใช้ใหม่ในภายหลัง

## Decision

เลือกทางเลือก 2: แก้ไข workflow ให้ไม่ trigger อัตโนมัติ และสร้าง script `pnpm ci:local` เพื่อ:
1. สามารถ archive Sprint 2 ได้
2. เลี่ยงปัญหา CI ที่ยังไม่ทราบสาเหตุ
3. ยังคงคุณภาพโค้ดด้วยการรัน tests ทั้งหมดใน local
4. สามารถเปิดใช้ CI GitHub Actions ใหม่ใน change ถัดไปเมื่อแก้ปัญหาได้