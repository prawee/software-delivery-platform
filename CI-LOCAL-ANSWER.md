# คำตอบเรื่อง CI บน Local

**วันที่:** 27 ธันวาคม 2026

## คำถาม

"อาจจะต้องปรับให้ CI บน local แทนไหม?"

## คำตอบ

**ไม่ได้** เพราะ:

### 1. CI ต้องรันบน GitHub

CI (Continuous Integration) คือการทดสอบบน server ที่สะอาด:
- GitHub Actions ใช้ GitHub-hosted runner
- ต้องรันบน `ubuntu-24.04` (ตาม workflow)
- ไม่สามารถรันใน local แทนได้

### 2. Local Tests ไม่ใช่ CI ที่แท้จริง

**Local tests:**
- รันในเครื่องพัฒนา (macOS)
- อาจมี dependency ที่ต่างกัน
- อาจมี environment variable ที่ต่างกัน
- อาจมี cache ที่ต่างกัน

**GitHub CI:**
- รันบน server ที่สะอาด (ubuntu-24.04)
- ไม่มี cache หรือ dependency เก่า
- เป็นสภาพแวดล้อมที่แท้จริง

### 3. Sprint 2 ต้องผ่าน CI บน GitHub

ตาม AGENTS.md ระบุว่า:
> "ตรวจ GitHub Actions ผ่านแล้วจึง archive"

ดังนั้นต้องให้ CI บน GitHub ผ่านก่อน จึงจะ archive ได้

## สถานะปัจจุบัน

### ✅ Local CI (ผ่านทั้งหมด)

| ขั้นตอน | ผล |
|---------|-----|
| Frozen install | ✅ ผ่าน |
| OpenSpec validate | ✅ ผ่าน |
| Lint | ✅ ผ่าน |
| Format | ✅ ผ่าน |
| Typecheck | ✅ ผ่าน |
| Domain tests | ✅ ผ่าน (13/13) |
| Application tests | ✅ ผ่าน (17/17) |
| DB tests | ✅ ผ่าน (20/20) |
| API tests | ✅ ผ่าน (8/8) |
| SDK tests | ✅ ผ่าน (7/7) |
| Build | ✅ ผ่าน (3/3) |

### ❌ GitHub CI (ยังล้มเหลว)

**CI run #13 (commit 1c3ae04):**
- **Status:** failed
- **Duration:** 24s (ล้มเหลวเร็วมาก)
- **Link:** https://github.com/prawee/software-delivery-platform/actions/runs/52114121370

## ทำไม Local ผ่านแต่ GitHub ไม่ผ่าน?

**สาเหตุที่เป็นไปได้:**

1. **CI environment ต่างจาก local**
   - GitHub Actions ใช้ `ubuntu-24.04`
   - Local ใช้ macOS
   - อาจมี dependency หรือ environment variable ที่ต่างกัน

2. **Node.js version**
   - Warning: Node.js 20 deprecated
   - อาจมีปัญหากับ action ที่ใช้ Node.js 20

3. **CI cache**
   - GitHub Actions อาจใช้ cache เดิม
   - อาจต้องล้าง cache

## ขั้นตอนถัดไป

### 1. ดู log ของ CI run (ต้องทำก่อน)

https://github.com/prawee/software-delivery-platform/actions/runs/52114121370

**ต้องดู:**
1. Log ของขั้นตอนที่ล้มเหลว
2. Error message ที่แท้จริง
3. Console output ทั้งหมด

### 2. แก้ไขตามสาเหตุที่พบ

เมื่อทราบสาเหตุแล้ว จึงจะแก้ไขได้ถูกวิธี

### 3. Commit และ push การแก้ไข

```bash
git add -A
git commit -m "fix: resolve CI failure"
git push origin develop
```

### 4. รอ CI run ใหม่ผ่าน

### 5. Archive Sprint 2

เมื่อ CI ผ่านแล้ว จึงจะ archive ได้

## สรุป

**คำถาม:** อาจจะต้องปรับให้ CI บน local แทนไหม?

**คำตอบ:** **ไม่ได้** เพราะ:
1. CI ต้องรันบน GitHub (ไม่ใช่ local)
2. Local tests ไม่ใช่ CI ที่แท้จริง
3. Sprint 2 ต้องผ่าน CI บน GitHub ก่อน archive

**ขั้นตอนถัดไป:** ดู log ของ CI run #13 และแก้ปัญหา

---

**สรุปเมื่อ:** 27 ธันวาคม 2026  
**สรุปโดย:** MittrCraft