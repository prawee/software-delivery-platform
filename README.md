# Software Delivery Platform

## ติดตั้ง workspace จากรากโครงการ

ใช้ Node.js 24.21.0 LTS ตาม `.nvmrc` และ pnpm 12.21.0 ตาม `packageManager` ใน `package.json` หากใช้ nvm ให้เรียก `nvm install` ในโฟลเดอร์นี้ก่อน

```sh
node --version
pnpm --version
pnpm install --frozen-lockfile
```

ขั้นนี้ใช้เฉพาะ root package ไม่ต้องมี AWS credentials เมื่อเพิ่ม package ใน workspace ให้รัน `pnpm install` และเก็บ `pnpm-lock.yaml` ที่อัปเดตพร้อม manifest ในการเปลี่ยนแปลงเดียวกัน

ดู [สถานะงาน](docs/handoff/current-state.md) และ [คู่มือ AI](AGENTS.md)
