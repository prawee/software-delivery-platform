# Software Delivery Platform

## ติดตั้ง workspace จากรากโครงการ

ใช้ Node.js 24.21.0 LTS ตาม `.nvmrc` และ pnpm 12.21.0 ตาม `packageManager` ใน `package.json` หากใช้ nvm ให้เรียก `nvm install` ในโฟลเดอร์นี้ก่อน

```sh
node --version
pnpm --version
pnpm install --frozen-lockfile
```

ขั้นนี้ใช้เฉพาะ root package ไม่ต้องมี AWS credentials เมื่อเพิ่ม package ใน workspace ให้รัน `pnpm install` และเก็บ `pnpm-lock.yaml` ที่อัปเดตพร้อม manifest ในการเปลี่ยนแปลงเดียวกัน

## Build จากรากโครงการ

`pnpm build` เรียก Turborepo ให้รัน `build` ของแพ็กเกจที่ประกาศ script นี้ โดย build dependency ก่อนแพ็กเกจที่เรียกใช้ (`^build`) และเก็บผลลัพธ์ `dist/**` ใน cache ขณะยังไม่มีแพ็กเกจย่อยจะรายงาน 0 tasks

## ตรวจคุณภาพจาก root

- `pnpm typecheck` ตรวจ `tests/types` ด้วย TypeScript ก่อนเรียก Turbo ตรวจแพ็กเกจย่อย แต่ละแพ็กเกจ TypeScript ต้อง extends `tsconfig.base.json` และประกาศ script `typecheck` ของตัวเอง เช่น `tsc --noEmit`
- `pnpm lint` ใช้ Biome ตรวจทั้ง workspace คำเตือนทำให้คำสั่งไม่ผ่าน
- `pnpm exec biome format .` ตรวจรูปแบบ ใช้ `pnpm format` เมื่อต้องการเขียนผลลงไฟล์ โดยเว้น Markdown และ YAML

ดู [สถานะงาน](docs/handoff/current-state.md) และ [คู่มือ AI](AGENTS.md)
