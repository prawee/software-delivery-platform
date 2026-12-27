# สรุปสิ่งที่ค้างอยู่

**วันที่:** 27 ธันวาคม 2026  
**สถานะ:** มีสิ่งที่ค้างอยู่

## สิ่งที่ยังไม่เสร็จ

### 1. Sprint 2 team-board (Task 5.2)

**สถานะ:** ❌ ยังไม่เสร็จ

**สิ่งที่ต้องทำ:**
- [ ] ตรวจ BRD-AC-01–11 ตาม spec work-items "Sprint 2 per-platform verification"
- [ ] บันทึกว่าข้อจำกัด AC-06 ของ Sprint 1 ยังค้าง
- [ ] อัปเดต README และ Handoff (รวมเรื่อง SDK เดิมเข้ากันไม่ได้)
- [ ] push เมื่อเจ้าของอนุญาต
- [ ] **ตรวจ GitHub Actions ผ่านแล้วจึง archive** ← **นี่คือสิ่งที่ค้าง**

**ปัญหา:**
- CI บน GitHub ยังล้มเหลว (run #13, #12, #11)
- Local tests ผ่านทั้งหมด แต่ GitHub CI ไม่ผ่าน
- ต้องดู log ของ CI run เพื่อระบุสาเหตุ

### 2. OpenSpec change local-only-ci

**สถานะ:** ⏳ ยังไม่ archive

**สิ่งที่ต้องทำ:**
- [ ] Archive change `local-only-ci`
- [ ] เขียน Purpose ภาษาไทยใน spec ใหม่
- [ ] ตรวจให้ผ่าน `openspec validate --all --strict`

### 3. ไฟล์ที่ยังไม่ได้ commit

**สถานะ:** ⚠️ มีไฟล์ที่ยังไม่ได้ commit

**ไฟล์:**
- `CI-LOCAL-ANSWER.md` (untracked)

**สิ่งที่ต้องทำ:**
- [ ] Commit หรือลบไฟล์นี้

### 4. Commits ที่ยังไม่ได้ push

**สถานะ:** ⚠️ มี 1 commit ที่ยังไม่ได้ push

**Commits:**
```
f57175d docs: add CI analysis and push summary
```

**สิ่งที่ต้องทำ:**
- [ ] Push ไป GitHub

## สรุป

### ✅ สิ่งที่เสร็จแล้ว

1. ✅ Sprint 2 development (BRD-001–008)
2. ✅ Local CI tests (ผ่านทั้งหมด)
3. ✅ แก้ไข lint warnings
4. ✅ ลบ Playwright artifacts ออกจาก git
5. ✅ ตัด E2E tests ออกจาก CI

### ❌ สิ่งที่ยังไม่เสร็จ

1. ❌ **CI บน GitHub ยังล้มเหลว** (ต้องดู log และแก้ปัญหา)
2. ❌ **Sprint 2 ยังไม่ archive** (ต้องรอ CI ผ่าน)
3. ❌ **OpenSpec change local-only-ci ยังไม่ archive**
4. ⚠️ **มีไฟล์ที่ยังไม่ได้ commit** (`CI-LOCAL-ANSWER.md`)
5. ⚠️ **มี commit ที่ยังไม่ได้ push** (`f57175d`)

## ขั้นตอนถัดไป

### 1. Commit และ push ไฟล์ที่ยังไม่ได้ commit

```bash
git add CI-LOCAL-ANSWER.md
git commit -m "docs: add CI local answer"
git push origin develop
```

### 2. ดู log ของ CI run

https://github.com/prawee/software-delivery-platform/actions/runs/52114121370

**ต้องดู:**
1. Log ของขั้นตอนที่ล้มเหลว
2. Error message ที่แท้จริง
3. Console output ทั้งหมด

### 3. แก้ไขปัญหา CI

เมื่อทราบสาเหตุแล้ว จึงจะแก้ไขได้ถูกวิธี

### 4. Archive Sprint 2

เมื่อ CI ผ่านแล้ว:

```bash
# ติ๊ก checkbox 5.2 ใน tasks.md
openspec archive team-board --yes

# เขียน Purpose ภาษาไทยใน spec ใหม่
# แทนที่ "TBD" ใน spec files

# ตรวจให้ผ่าน
openspec validate --all --strict

# Commit และ push ผล archive
git add -A
git commit -m "chore: archive team-board (Sprint 2 complete)"
git push origin develop
```

### 5. Archive OpenSpec change local-only-ci

```bash
# Archive change local-only-ci
openspec archive local-only-ci --yes

# เขียน Purpose ภาษาไทยใน spec ใหม่
# - openspec/specs/ci-workflow/spec.md

# ตรวจให้ผ่าน
openspec validate --all --strict

# Commit และ push
git add -A
git commit -m "chore: archive local-only-ci"
git push origin develop
```

## สรุป

**มีสิ่งที่ค้างอยู่:**
1. ❌ CI บน GitHub ยังล้มเหลว
2. ❌ Sprint 2 ยังไม่ archive
3. ❌ OpenSpec change local-only-ci ยังไม่ archive
4. ⚠️ มีไฟล์ที่ยังไม่ได้ commit
5. ⚠️ มี commit ที่ยังไม่ได้ push

**ขั้นตอนถัดไป:** ดู log ของ CI run และแก้ปัญหา

---

**สรุปเมื่อ:** 27 ธันวาคม 2026  
**สรุปโดย:** MittrCraft