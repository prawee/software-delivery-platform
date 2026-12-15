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
- **FND-008 ผ่าน** `apps/web` (`aa8720e`) ใช้ React 19.3.1 และ Vite 8.4.2 ผ่าน `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm lint`, `pnpm exec biome format .` และ `pnpm build`
- ตรวจ production preview ในเบราว์เซอร์: `VITE_API_URL=https://api.example.test pnpm build` แสดง URL ตรงตามค่า เมื่อ build ใหม่โดยไม่ตั้งค่า Turbo ไม่ใช้ cache เดิมและเว็บแสดง “ยังไม่ได้ตั้งค่า VITE_API_URL”
- **FND-009 ผ่าน** `apps/mobile` (`955b757`) ใช้ Expo 58.1.3, React Native 0.88.2, React 19.3.0 และ TypeScript 6.0.3 ตาม SDK 58 ผ่าน `pnpm install --frozen-lockfile`, `pnpm --filter @platform/mobile exec expo install --check`, `pnpm typecheck`, `pnpm lint`, `pnpm exec biome format .` และ `pnpm build` (Web และ Expo export ทั้งสองระบบ)
- Android Emulator API 36: เปิด Expo Go 58.0.7 เห็นหน้าแอปและ `http://10.0.2.2:3000` ตรงกับ `.env.example`
- iOS Simulator 26.5: เปิด Expo Go 58.0.9 เห็นหน้าแอปและ `http://127.0.0.1:3000` ตรงกับ `.env.example`
- **FND-010 ผ่าน** Hono ใน `apps/api` (`4ee790c`) ตอบ `GET /health` ด้วย HTTP 200, `{"status":"ok"}` และ `Cache-Control: no-store` ตรวจด้วย curl และ `pnpm --filter @platform/api test` ผ่าน 1/1
- Web และ Expo ใช้ `@platform/health` (`1b8e4bc`) ตรวจ HTTP 200 และ JSON `status === "ok"` ภายใน 10 วินาที ยืนยันข้อความ `GET /health · HTTP 200 · ok` จากหน้าแอปทั้งสามระบบ:
  - Web: ตรวจในเบราว์เซอร์ที่ `http://127.0.0.1:5174/` ใช้ API `http://127.0.0.1:3000`
  - iOS Simulator 26.5: ตรวจข้อความใน Expo Go ด้วย AXe ใช้ API `http://127.0.0.1:3000`
  - Android Emulator API 36: ตรวจข้อความใน Expo Go ด้วย UI Automator ใช้ API `http://10.0.2.2:3000`
- รอบแรก Android แจ้งว่าตรวจไม่สำเร็จและ iOS เปิดแอปเกินเวลาขณะเครื่องมีโหลดสูง ตรวจซ้ำทีละระบบผ่านทั้งคู่ ยังไม่ได้ทดสอบมือถือจริง ดูวิธีรันใน [README](../../README.md)
- ผ่าน `pnpm install --frozen-lockfile`, `pnpm typecheck` (Turbo 4/4), `pnpm lint`, `pnpm exec biome format .` และ `pnpm build`
- **FND-011 ผ่าน** `develop` · `bootstrap-platform` · `4b81f61` เพิ่ม `packages/db` ใช้ Drizzle ORM 0.45.4, Kit 0.31.11 และ pg 8.23.1 สร้าง `0000_platform.sql` ด้วย `pnpm --filter @platform/db generate --name platform` เริ่มด้วย schema `platform` เพื่อให้ FND-012 สร้างตารางตาม Better Auth รุ่นจริง
- `pnpm --filter @platform/db test` ผ่าน 1/1 บน macOS PostgreSQL 16.16 ใช้คลัสเตอร์ชั่วคราวผ่าน Unix socket ก่อนรันมีตารางผู้ใช้ 0 ตาราง ไม่มี schema `platform` หรือ `drizzle` หลังรันสร้างตารางทดสอบใน `platform` ได้และมีประวัติ 1 รายการ รันซ้ำแล้ว id, hash, created_at ตรงเดิมและอ่านค่า 42 ได้ ดู [วิธีทดสอบ](../../README.md)
- ผ่าน `pnpm install --frozen-lockfile`, `pnpm typecheck` 5/5, `pnpm lint`, `pnpm exec biome format .`, `pnpm build` 3/3 และ `openspec validate bootstrap-platform --strict` ยังไม่มี migration รุ่นก่อนให้ตรวจการอัปเกรด
- **FND-012 ผ่าน — Sprint 0 เสร็จ 12/15 งาน (80%)** `develop` · `bootstrap-platform` · `240e105` ใช้ Better Auth 1.7.30 กับ Hono `/api/auth/*` และ PostgreSQL ผ่าน pg ใน schema `platform` เพิ่ม Drizzle `0001_auth.sql` สำหรับ user, account, session, verification ดู environment และวิธีตรวจใน [README](../../README.md)
- ทดสอบด้วยสคริปต์ชั่วคราวเรียก `@platform/auth-client` ในแต่ละระบบกับบัญชีเดียวกันบนฐานแยก ตรวจ `GET /api/v1/me` ก่อนเข้า → หลังเข้า → หลังออก โดยเทียบทั้ง id และ email กับ PostgreSQL:
  - Web `127.0.0.1:5174` ผ่าน HttpOnly cookie ตรวจ browser snapshot ได้ 401 → 200 ตรงบัญชี → 401
  - iOS Simulator 26.5 ผ่าน Expo Go และ SecureStore ที่ API `127.0.0.1:3000` ตรวจ AXe ได้ 401 → 200 ตรงบัญชี → 401
  - Android Emulator API 36 ผ่าน Expo Go และ SecureStore ที่ API `10.0.2.2:3000` ตรวจ UI Automator ได้ 401 → 200 ตรงบัญชี → 401 แม้รอบแรก health เกินเวลา รอบซ้ำ health ผ่านด้วย
- ตรวจหลังออกเหลือ 0 session ลบสคริปต์ชั่วคราวก่อน build ไม่ได้ทดสอบกรอกฟอร์มผ่าน UI หรือมือถือจริง `pnpm --filter @platform/api test` ผ่าน 2/2 รวมตรวจใช้ cookie และ bearer เดิมหลังเพิกถอนแล้วได้ 401 และ `pnpm --filter @platform/db test` ผ่าน 1/1
- ผ่าน frozen install, Expo install --check, typecheck 6/6, lint, format, build 3/3 และ OpenSpec strict ใช้ skipLibCheck ใน API เพราะ declaration ของ Better Auth อ้าง bun:sqlite แต่ยังตรวจโค้ดแอปแบบ strict
- **งานพัฒนาถัดไป: FND-013** จัดทำ OpenAPI สำหรับ protected endpoint และตรวจ 200/401 ด้วย SDK ร่วมจาก Web และ Expo
- เรื่องที่รอตัดสินใจ: ดู Project Plan ข้อ 10 โดยเฉพาะ license และงบ AWS
