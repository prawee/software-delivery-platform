# Software Delivery Platform

## ติดตั้ง workspace จากรากโครงการ

ใช้ Node.js 24.21.0 LTS ตาม `.nvmrc` และ pnpm 12.21.0 ตาม `packageManager` ใน `package.json` หากใช้ nvm ให้เรียก `nvm install` ในโฟลเดอร์นี้ก่อน

```sh
node --version
pnpm --version
pnpm install --frozen-lockfile
```

ติดตั้งได้โดยไม่ต้องมี AWS credentials เมื่อเพิ่ม package ใน workspace ให้รัน `pnpm install` และเก็บ `pnpm-lock.yaml` ที่อัปเดตพร้อม manifest ในการเปลี่ยนแปลงเดียวกัน

## เริ่ม PostgreSQL ด้วย Docker Compose (เครื่องพัฒนา)

ใช้ Docker พร้อม Compose ที่รองรับ `up --wait` และ OpenSSL จาก root บน macOS/Linux สร้างไฟล์รหัสผ่านเฉพาะเครื่องครั้งแรก (Git ข้าม `.env.*` อยู่แล้ว):

```sh
(umask 077; set -C; openssl rand -hex 32 > .env.postgres)
```

ทุกครั้งที่เปิดเทอร์มินัลฝั่ง server ให้โหลดค่าเดิม เลือกพอร์ตอื่นแทน 5433 ได้ถ้าชนกับบริการในเครื่อง:

```sh
export POSTGRES_PASSWORD="$(cat .env.postgres)"
export POSTGRES_PORT=5433
export DATABASE_URL="postgresql://platform:${POSTGRES_PASSWORD}@127.0.0.1:${POSTGRES_PORT}/platform"
docker compose up -d --wait postgres
docker compose ps
pnpm --filter @platform/db migrate
pnpm lint
pnpm typecheck
```

รอ `healthy` จากการเชื่อมต่อ TCP และรัน `SELECT 1` ด้วยบัญชีของฐาน `platform` ก่อน migrate จากนั้นเริ่ม API ตามหัวข้อ Better Auth ในเทอร์มินัลเดิม ไม่ต้องติดตั้ง PostgreSQL บน host เพื่อรันขั้นตอนนี้

หยุดด้วย `docker compose down` ข้อมูลยังอยู่ใน volume `postgres-data` ให้เก็บ `.env.postgres` ไว้ใช้ต่อ เพราะ PostgreSQL ตั้งรหัสผ่านตอนสร้างฐานครั้งแรกเท่านั้น หากต้องการทดสอบฐานว่างโดยไม่แตะข้อมูลเดิม ให้ตั้ง `COMPOSE_PROJECT_NAME` เป็นชื่อใหม่และเลือกพอร์ตว่างก่อนเริ่ม ใช้ `docker compose down -v` เฉพาะในโปรเจกต์ทดสอบที่ต้องการลบข้อมูลทั้งหมด

## PostgreSQL และ Drizzle

ทดสอบจาก root ด้วย `pnpm --filter @platform/db test` บน macOS หรือ Linux โดยใช้บัญชีที่ไม่ใช่ root และมี `initdb`, `pg_ctl`, `psql` ใน PATH (ตรวจแล้วกับ PostgreSQL 16.16) ระบบสร้างคลัสเตอร์ชั่วคราวผ่าน Unix socket แยกจาก `DATABASE_URL` ตรวจฐานว่าง รัน migration สองครั้ง ตรวจประวัติและข้อมูล แล้วหยุดและลบคลัสเตอร์ทดสอบ

สำหรับฐานพัฒนาที่สร้างไว้แล้ว ให้กำหนด `DATABASE_URL` ใน environment ฝั่ง server ให้ชี้ไปยังฐานนั้น แล้วรัน `pnpm --filter @platform/db migrate` ผู้ใช้ฐานต้องมีสิทธิ์สร้าง schema ห้ามเก็บ URL ที่มีรหัสผ่านใน Git

เมื่อแก้ `packages/db/schema.ts` ให้รัน `pnpm --filter @platform/db generate` ตรวจ SQL และทดสอบก่อน commit ทั้ง `packages/db/migrations/` รวมถึง `meta/` พร้อม schema

## เข้าสู่ระบบด้วย Better Auth

หลังเข้าสู่ระบบ ใช้ `auth.workspace` จาก `authClient(apiUrl)` บน Web หรือ `mobileClient(apiUrl)` บน Expo ได้เหมือนกัน เรียก `create(name, slug)`, `list()`, `get(id)`, `getActiveMember()`, `listMembers(id)`, `inviteMember(id, email)`, `removeMember(id, memberIdOrEmail)` โดย `id` คือ Workspace ID ส่วน `getActiveMember()` อ้าง Workspace ที่ active ใน session เท่านั้น ผู้รับใช้ `listInvitations()` โดยไม่ส่งอีเมล แล้ว `acceptInvitation(invitationId)` หรือ `rejectInvitation(invitationId)` หาก HTTP ไม่สำเร็จตรวจ `WorkspaceError.status` และ `.code` ได้

สำหรับ Sprint 1 ใช้ฐานทดสอบแยกในเครื่อง รัน migration ให้ครบถึง `0003` แล้วเริ่มด้วย `NODE_ENV=development pnpm --filter @platform/api dev` บน loopback เท่านั้น จึงเปิด `/api/auth/organization/*` (อยู่นอก OpenAPI) และตั้ง `emailVerified=true` ให้บัญชีใหม่โดยไม่พิสูจน์อีเมล บัญชีเดิมที่ยังไม่ยืนยันจะรับคำเชิญไม่ได้ ห้ามใช้ฐานนี้หรือ hook นี้นอกเครื่อง

กำหนด `DATABASE_URL` ของฐานพัฒนาใน shell ฝั่ง API แล้วรัน `pnpm --filter @platform/db migrate` ให้ครบ กำหนด `BETTER_AUTH_SECRET` เป็นค่าสุ่มอย่างน้อย 32 ตัวอักษร (เก็บไว้ฝั่ง server เท่านั้น) ตัวอย่างสำหรับทดสอบชั่วคราว:

```sh
export BETTER_AUTH_SECRET="$(openssl rand -hex 32)"
export BETTER_AUTH_URL=http://127.0.0.1:3000
export WEB_ORIGIN=http://127.0.0.1:5173
pnpm --filter @platform/api dev
```

ถ้าไม่ตั้งทั้ง `DATABASE_URL` และ `BETTER_AUTH_SECRET` จะเปิดเฉพาะ health เท่านั้น เปิดเว็บที่ origin ตรงกับ `WEB_ORIGIN` รวมพอร์ต ใช้ `127.0.0.1` ทั้ง Web และ API เพื่อส่ง cookie ข้ามพอร์ต สมัครบัญชีทดสอบจากเว็บ ออกจากระบบแล้วเข้าสู่ระบบด้วยบัญชีเดียวกันจากเว็บและ Expo ทั้งสองระบบ

ตรวจ `GET /api/v1/me` ก่อนเข้าและหลังออกต้องได้ 401 เมื่อเข้าสำเร็จต้องได้ 200 พร้อม `id` และ `email` ของบัญชีเดียวกัน Web ใช้ HttpOnly cookie ส่วน Expo ใช้ signed bearer ของ Better Auth เก็บใน SecureStore แยกตาม API URL ทดสอบ API ด้วย `pnpm --filter @platform/api test` ต้องมี PostgreSQL CLI ตามหัวข้อด้านบน

## Workspace, Project และงาน (Sprint 1)

ลำดับใช้งานบนเว็บ: สมัครบัญชี → สร้าง Workspace (ผู้สร้างเป็น `owner`) → สร้าง Project → เชิญสมาชิกด้วยอีเมล → ผู้รับสมัครหรือเข้าสู่ระบบด้วยอีเมลนั้นและตอบรับ → `owner`/`admin` สร้างงานและมอบหมายให้สมาชิก ได้ `Ready` (ไม่มีผู้รับผิดชอบได้ `Backlog`) ผู้ถูกมอบหมายเปิด Expo เห็นงานในหน้า My Work และเปลี่ยนสถานะได้ เว็บแสดงสถานะและประวัติ (เวลา UTC ผู้แก้ สถานะเดิมและใหม่) หลังโหลดใหม่

สิทธิ์: `owner`/`admin` สร้าง Project สร้างและมอบหมายงาน และเปลี่ยนสถานะงานใดก็ได้ `member` อ่านงานและเปลี่ยนสถานะได้เฉพาะงานที่ตนรับผิดชอบ คนนอก Workspace หรือผู้ถูกนำออกได้ 404 ทุก route สถานะมี `Backlog`, `Ready`, `In Progress`, `Code Review`, `Testing`, `Done` เปลี่ยนเป็นสถานะอื่นในชุดได้ ซ้ำสถานะเดิมได้ 422 ทุกคำขอเปลี่ยนสถานะต้องส่ง `operationId` (UUID) และ `expectedVersion` (งานใหม่เริ่ม 1) ส่งซ้ำด้วย `operationId` เดิมและเนื้อหาเดิมได้ผลเดิมโดยไม่เกิดการเปลี่ยนซ้ำ ส่งเนื้อหาต่างได้ 409 เช่นเดียวกับ `expectedVersion` ที่ล้าสมัย ผลของ operation ผูกกับผู้ส่ง จึงใช้ซ้ำข้ามผู้ใช้ไม่ได้

Expo Android Emulator: ถ้าเปิด Expo Go ด้วย `exp://10.0.2.2:8081` แล้วขึ้น "Something went wrong" ให้รัน `adb reverse tcp:8081 tcp:8081` และ `adb reverse tcp:3000 tcp:3000` แล้วเปิด `exp://127.0.0.1:8081` (ผลตรวจใน Sprint 1 ใช้วิธีนี้ ค่าเริ่มต้น `10.0.2.2:3000` ใน `.env.example` ยังใช้ได้เมื่อ Metro เชื่อมต่อได้ตามปกติ)

ตัวอย่างและเอกสารรายละเอียดอยู่ที่ OpenAPI (`/openapi.json`) หลักฐานการตรวจ Web, iOS และ Android ดู [สถานะงาน](docs/handoff/current-state.md) ซึ่งตรวจด้วย Simulator/Emulator และ headless Chrome ยังไม่ได้ทดสอบบนโทรศัพท์จริง

## Team Board (Sprint 2)

Sprint 2 เพิ่มมุมมองบอร์ดของ Project, WIP limit, comment, label และ activity ทีมเห็นและเลื่อนงานบนบอร์ดบนเว็บ สมาชิกเลื่อนงานจาก My Work บนมือถือ โดยมี WIP คุมงานค้างทั้งสองช่องทาง

### Board

บอร์ดแสดงงานของ Project เป็นหกคอลัมน์ตามชุดสถานะเดิม (Backlog, Ready, In Progress, Code Review, Testing, Done) ทุกคอลัมน์แสดงจำนวนงานและ WIP limit ถ้ามี การ์ดแสดงชื่องาน ผู้รับผิดชอบ label และจำนวน comment สมาชิกทุกบทบาทอ่านบอร์ดได้ เปลี่ยนสถานะจากบอร์ดด้วยปุ่มและตัวเลือก (ไม่ใช้ drag-and-drop)

### WIP Limit

`owner`/`admin` ตั้งเพดานงานต่อคอลัมน์ของ Project ได้สองแบบ:
- `warn`: ย้ายได้แต่ได้คำเตือน
- `block`: ปฏิเสธการย้ายหรือการสร้างงานที่ทำให้เกินเพดาน

ไม่มีสิทธิ์ข้ามเพดาน (รวม owner/admin) คำขอที่แข่งกันเข้าช่องสุดท้ายต้องสำเร็จเพียงรายการเดียว ตั้งได้เฉพาะ Ready, In Progress, Code Review, Testing WIP นับระดับ Project ไม่นับรายคน

### Comment และ Label

สมาชิกทุกบทบาทเขียน comment ในงานได้ ส่งซ้ำด้วย operation ID เดิมไม่เกิด comment ซ้ำ `owner`/`admin` สร้าง label ของ Workspace และกำหนดชุด label ของงานได้ Activity ของงานรวมการเปลี่ยนสถานะ comment และการติดหรือถอด label เรียงตามเวลา

### การทดสอบ

รัน E2E test ด้วย Playwright (ต้องรันทีละตัวเพื่อเลี่ยง port conflict):

```bash
cd apps/web
pnpm test:e2e --grep "BRD-AC-01"  # Board reflects stored status
pnpm test:e2e --grep "BRD-AC-02"  # Move from the board
pnpm test:e2e --grep "BRD-AC-03"  # Block rejects the move
pnpm test:e2e --grep "BRD-AC-04"  # Warn allows the move
pnpm test:e2e --grep "BRD-AC-07"  # Manager labels work
pnpm test:e2e --grep "BRD-AC-08"  # Activity matches stored data
```

CI จะรัน test อัตโนมัติเมื่อ push หรือสร้าง PR

### SDK Breaking Change

SDK ของ Sprint 1 เข้ากับ API ใหม่ไม่ได้ เพราะ `@platform/contracts` ใช้ `z.strictObject` กับ response และ `workError` จึง throw เมื่อเจอ field ใหม่ Sprint นี้ปล่อย API, SDK, Web และ Expo พร้อมกัน ยอมรับได้เพราะยังไม่มี client ที่ปล่อยจริง (ไม่มี deployment และแอปรันผ่าน Expo Go ในเครื่องเท่านั้น)

## OpenAPI และ SDK กลาง

เมื่อเปิด Better Auth แล้ว ตรวจเอกสาร OpenAPI 3.0.3 ด้วย `curl http://127.0.0.1:3000/openapi.json` ขอบเขตรุ่นนี้คือ `GET /api/v1/me` ใช้ cookie หรือ bearer โดย Hono และ `@platform/sdk` อ่าน path และ schema เดียวกันจาก `packages/contracts/index.ts`

เรียก `const result = await auth.sdk.getMe()` จาก client ที่สร้างด้วย `authClient` หรือ `mobileClient` เมื่อ `result.status === 200` อ่าน `result.data.id` และ `result.data.email` ได้ ส่วน 401 ได้ `result.data.error` เป็น `Unauthorized` หากสถานะหรือข้อมูลผิดสัญญา SDK จะ throw ทดสอบด้วย `pnpm --filter @platform/sdk test` และ `pnpm --filter @platform/api test`

## เปิด Hono API และตรวจการเชื่อมต่อ

เปิด `pnpm --filter @platform/api dev` ในเทอร์มินัลแยก (ค่าเริ่มต้น `HOST=127.0.0.1` และ `PORT=3000`) ตรวจด้วย `curl -i http://127.0.0.1:3000/health` ต้องได้ HTTP 200 และ `{"status":"ok"}` ทดสอบ route ด้วย `pnpm --filter @platform/api test`

ตั้งค่า URL ของแต่ละ client ตามด้านล่างแล้วเปิดหน้าแรก ระบบจะเรียก `GET /health` อัตโนมัติและแสดง `HTTP 200 · ok` เมื่อได้รับสถานะและ JSON ที่ถูกต้อง โหลดหน้าใหม่เพื่อทดสอบซ้ำ หากใช้มือถือจริง ให้กำหนด `HOST` เป็น IP LAN ที่เครื่องรับการเชื่อมต่อได้และใช้ IP เดียวกันใน URL ของมือถือ

## เปิดเว็บ React + Vite

รัน `pnpm --filter @platform/web dev` จาก root แล้วเปิด URL ที่ Vite แสดง หากต้องการตั้งค่า API ให้คัดลอก `apps/web/.env.example` เป็น `apps/web/.env.local` แล้วแก้ `VITE_API_URL` ก่อนเริ่ม dev server หรือ build ใหม่ ค่านี้จะปรากฏในเบราว์เซอร์ ห้ามใส่ข้อมูลลับ

ตรวจ production ด้วย `pnpm build` แล้วรัน `pnpm --filter @platform/web preview` หน้าแรกแสดง URL ที่ตั้งไว้หรือแจ้งเมื่อไม่มีค่า

## เปิดแอป Expo (iOS และ Android)

คัดลอก `apps/mobile/.env.example` เป็น `apps/mobile/.env.local` ค่าเริ่มต้นใช้ `EXPO_PUBLIC_IOS_API_URL=http://127.0.0.1:3000` สำหรับ iOS Simulator และ `EXPO_PUBLIC_ANDROID_API_URL=http://10.0.2.2:3000` สำหรับ Android Emulator หากใช้มือถือจริงให้เปลี่ยนเป็น URL ที่เปิดได้จากเครือข่ายของมือถือ เช่น IP LAN ของเครื่องที่รัน API ห้ามใส่ secret ใน `EXPO_PUBLIC_*`

เรียก `pnpm --filter @platform/mobile start` จาก root ใช้ Expo Go ที่รองรับ SDK 58 กด `i` หรือ `a` เพื่อเปิดบนตัวจำลอง หรือสแกน QR จากมือถือ ตรวจชื่อแพลตฟอร์มและ URL บนหน้าแรก หลังแก้ค่าให้ reload แอป

Mobile ใช้ TypeScript 6.0.3 ตาม Expo SDK 58 และสืบทอด strict config กลาง ส่วน `pnpm build` จะ export bundle iOS และ Android ลง `apps/mobile/dist` สำหรับตรวจการแพ็กโค้ด ไม่ได้สร้าง IPA หรือ APK

## Build จากรากโครงการ

`pnpm build` เรียก Turborepo ให้รัน `build` ของแพ็กเกจที่ประกาศ script นี้ โดย build dependency ก่อนแพ็กเกจที่เรียกใช้ (`^build`) และเก็บผลลัพธ์ `dist/**` ใน cache ขณะยังไม่มีแพ็กเกจย่อยจะรายงาน 0 tasks

## ตรวจคุณภาพจาก root

- `pnpm typecheck` ตรวจ `tests/types` ด้วย TypeScript ก่อนเรียก Turbo ตรวจแพ็กเกจย่อย แต่ละแพ็กเกจ TypeScript ต้อง extends `tsconfig.base.json` และประกาศ script `typecheck` ของตัวเอง เช่น `tsc --noEmit`
- `pnpm lint` ใช้ Biome ตรวจทั้ง workspace คำเตือนทำให้คำสั่งไม่ผ่าน
- `pnpm exec biome format .` ตรวจรูปแบบ ใช้ `pnpm format` เมื่อต้องการเขียนผลลงไฟล์ โดยเว้น Markdown และ YAML

## CI Quality Gates

[GitHub Actions](.github/workflows/quality.yml) ตรวจทุก pull request, push เข้า `develop` หรือ `main` และเรียกเองผ่าน workflow_dispatch ได้ หากขั้นตอนใดล้มเหลว ให้ดูชื่อขั้นตอนใน job `Quality Gates` แล้วรันคำสั่งนั้นจาก root โดยใช้ Node และ pnpm ตามหัวข้อติดตั้ง และ PostgreSQL CLI ตามหัวข้อ Drizzle

```sh
pnpm install --frozen-lockfile
pnpm exec openspec validate --all --strict --no-interactive
pnpm lint
pnpm exec biome format .
pnpm typecheck
pnpm --filter @platform/domain --fail-if-no-match test
pnpm --filter @platform/application --fail-if-no-match test
pnpm --filter @platform/db --fail-if-no-match test
pnpm --filter @platform/api --fail-if-no-match test
pnpm --filter @platform/sdk --fail-if-no-match test
pnpm build
```

การทดสอบฐานข้อมูลสร้าง PostgreSQL ชั่วคราวแยกเอง ไม่ต้องเปิด Compose หรือตั้ง `DATABASE_URL` ส่วน Build ตรวจ API, Web และ Expo export ทั้งสองระบบ

ดู [สถานะงาน](docs/handoff/current-state.md) และ [คู่มือ AI](AGENTS.md)
