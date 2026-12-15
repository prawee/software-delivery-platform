# ADR 001 — TypeScript และ Expo

**แนวทางเริ่มต้น:** ใช้ Node.js LTS, Hono, Better Auth, PostgreSQL/Drizzle, React/Vite และ Expo ใน pnpm workspace เดียว แชร์ API contract และ SDK ผ่าน OpenAPI

เลือกแทน Rust backend ในช่วงเริ่มต้นเพื่อลดจำนวน toolchain และทดสอบเส้นทางเว็บถึงมือถือได้เร็วขึ้น แลกกับการต้องวัดงาน CPU หนักแยกก่อนขยายระบบ Expo ช่วยแชร์ logic แต่แยกการนำทางและการเก็บ session ของมือถือออกจาก browser cookie ต้องตรวจเวอร์ชันที่เข้ากันได้ก่อนล็อก dependency
