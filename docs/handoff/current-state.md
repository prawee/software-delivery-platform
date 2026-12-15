# สถานะส่งต่องาน — Sprint 0

15 ธันวาคม 2026 · เอกสารฉบับ 1.1 · [แผน](../../PROJECT-PLAN.md) · [สารบัญ](../INDEX.md)

- FND-001–003: มี Product Vision, กฎและคู่มือ AI, สารบัญ และ ADR 001–003 แล้ว
- FND-004: จัดทำข้อเสนอ `bootstrap-platform` สำหรับ FND-005–015 ตรวจรายละเอียดจาก [checklist](../../openspec/changes/bootstrap-platform/tasks.md)
- ตรวจแล้ว: OpenSpec CLI 2.0.0 รัน `openspec validate bootstrap-platform --strict` ผ่าน ตรวจลิงก์ภายใน Markdown 31 จุด พบไฟล์ปลายทางครบ และ checklist ครอบคลุม FND-005 ถึง FND-015 อย่างละหนึ่งงาน
- ก่อนเริ่มพัฒนา ทดสอบส่งต่อให้ Fresh Session แล้ว ระบุ FND-005 และเกณฑ์ตรวจรับได้ถูกต้องจากเอกสาร
- **FND-005 ผ่าน** บน macOS arm64: Node.js 24.21.0 LTS (Krypton) ตรงตามช่วง `^24.3.0` ของ Expo 58.1.3 และใช้ pnpm 12.21.0 ดู [วิธีติดตั้ง](../../README.md)
- สร้าง `pnpm-lock.yaml` ด้วย `pnpm install --lockfile-only` แล้วคัดลอกเฉพาะ `.nvmrc`, `package.json`, `pnpm-workspace.yaml` และ lockfile เข้าโฟลเดอร์ใหม่ ใช้ HOME ใหม่และ environment เฉพาะ PATH, HOME, CI ไม่มี AWS credentials รัน `pnpm install --frozen-lockfile` สำเร็จ (exit 0) ไฟล์ lock ตรงกับต้นฉบับทุกไบต์ SHA-256 `b42fdf2ee30b13de78bd80fe16b6e4ec09f0c590b6db3abefe03c2f27d436fc3`
- ผลนี้ครอบคลุม root workspace เท่านั้น ยังไม่มีแอปหรือผลทดสอบ Expo บนอุปกรณ์ ส่วน lint, typecheck และ PostgreSQL ใน scenario Fresh checkout ต้องตรวจในงานที่เกี่ยวข้องภายหลัง
- **FND-006 ผ่าน** Turborepo 2.11.14 (MIT): `pnpm build` ที่ root เรียก Turbo ได้ แต่ยังไม่มีแพ็กเกจย่อย (0 tasks) ทดสอบในสำเนาชั่วคราวด้วย `pnpm install --frozen-lockfile` ผ่าน จากนั้นเพิ่ม `apps/client` ที่อ้าง `packages/lib` ด้วย `workspace:*` และอัปเดต lockfile เฉพาะสำเนา `pnpm build` รัน `lib:build` ก่อน `client:build` สำเร็จ 2/2 แบบ cache miss ตรวจว่า client ได้ไฟล์ผลลัพธ์จาก lib จริง
- **FND-007 ผ่าน** TypeScript 7.0.2 (`6fb7bf9`) และ Biome 2.6.11 (`bc93494`) ผ่าน `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm lint` และ `pnpm exec biome format .` โดย tsc ตรวจ `tests/types/strict.ts` ก่อน Turbo ขณะนั้นยังไม่มีแพ็กเกจย่อย
- ในสำเนาชั่วคราวเพิ่มตัวอย่าง implicit any และ debugger พบ `TS7006` และ `noDebugger` ตามลำดับ ทั้งสองคำสั่งจบด้วย exit 1 ตามคาด PostgreSQL ใน Fresh checkout ยังรอ FND-011/014
- **FND-008 ผ่าน — Sprint 0 เสร็จ 8/15 งาน** `apps/web` (`aa8720e`) ใช้ React 19.3.1 และ Vite 8.4.2 ผ่าน `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm lint`, `pnpm exec biome format .` และ `pnpm build`
- ตรวจ production preview ในเบราว์เซอร์: `VITE_API_URL=https://api.example.test pnpm build` แสดง URL ตรงตามค่า เมื่อ build ใหม่โดยไม่ตั้งค่า Turbo ไม่ใช้ cache เดิมและเว็บแสดง “ยังไม่ได้ตั้งค่า VITE_API_URL”
- **งานพัฒนาถัดไป: FND-009** เปิด Expo บน iOS และ Android พร้อม URL ที่อุปกรณ์เข้าถึงได้ เมื่อมี Hono ใน FND-010 ให้ตรวจ `GET /health` ได้ HTTP 200 และบันทึกแยก Web, iOS และ Android
- เรื่องที่รอตัดสินใจ: ดู Project Plan ข้อ 10 โดยเฉพาะ license และงบ AWS
