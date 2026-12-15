# Software Delivery Platform

## ติดตั้ง workspace จากรากโครงการ

ใช้ Node.js 24.21.0 LTS ตาม `.nvmrc` และ pnpm 12.21.0 ตาม `packageManager` ใน `package.json` หากใช้ nvm ให้เรียก `nvm install` ในโฟลเดอร์นี้ก่อน

```sh
node --version
pnpm --version
pnpm install --frozen-lockfile
```

ติดตั้งได้โดยไม่ต้องมี AWS credentials เมื่อเพิ่ม package ใน workspace ให้รัน `pnpm install` และเก็บ `pnpm-lock.yaml` ที่อัปเดตพร้อม manifest ในการเปลี่ยนแปลงเดียวกัน

## เปิดเว็บ React + Vite

รัน `pnpm --filter @platform/web dev` จาก root แล้วเปิด URL ที่ Vite แสดง หากต้องการตั้งค่า API ให้คัดลอก `apps/web/.env.example` เป็น `apps/web/.env.local` แล้วแก้ `VITE_API_URL` ก่อนเริ่ม dev server หรือ build ใหม่ ค่านี้จะปรากฏในเบราว์เซอร์ ห้ามใส่ข้อมูลลับ

ตรวจ production ด้วย `pnpm build` แล้วรัน `pnpm --filter @platform/web preview` หน้าแรกแสดง URL ที่ตั้งไว้หรือแจ้งเมื่อไม่มีค่า ยังไม่ตรวจการเชื่อมต่อ API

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

ดู [สถานะงาน](docs/handoff/current-state.md) และ [คู่มือ AI](AGENTS.md)
