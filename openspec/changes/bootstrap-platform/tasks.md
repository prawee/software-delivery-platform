## 1. Workspace
- [x] 1.1 FND-005 เลือก Node LTS/pnpm ที่รองรับ Expo ตั้ง workspace และตรวจ frozen install จากฐานสะอาด
- [x] 1.2 FND-006 ตั้ง Turborepo ตรวจ dependency และการเรียกงานจาก root
- [x] 1.3 FND-007 ตั้ง TypeScript strict และ Biome ตรวจ lint/typecheck

## 2. Clients and API
- [x] 2.1 FND-008 เปิด React + Vite พร้อม API URL จาก environment
- [x] 2.2 FND-009 เปิด Expo สำหรับ iOS และ Android พร้อม API URL ที่อุปกรณ์เข้าถึงได้
- [x] 2.3 FND-010 สร้าง Hono GET /health และบันทึกผลจากแต่ละ client

## 3. Data and sessions
- [x] 3.1 FND-011 เตรียม PostgreSQL ทดสอบในเครื่องและตรวจ Drizzle migration จากฐานว่าง
- [x] 3.2 FND-012 เชื่อม Better Auth กับ Web และ Expo ตรวจ session ทั้งมีและไม่มีสิทธิ์
- [x] 3.3 FND-013 สร้าง OpenAPI contract และตรวจผล endpoint ด้วย SDK ทั้งสอง client

## 4. Verification
- [ ] 4.1 FND-014 จัดทำ Docker Compose และ README ทวนการติดตั้งโดยไม่มี AWS credentials
- [ ] 4.2 FND-015 ตั้ง CI ตรวจ spec, lint, types, tests ทวนกรณีผ่านและล้มเหลว บันทึกผลลง handoff
