## Context

เริ่มจากเอกสาร ไม่มีแอปเดิม ใช้ ADR 001–003 ใน docs/adr เป็นข้อกำหนดตั้งต้น

## Goals / Non-Goals

ทดสอบการเชื่อมต่อ client และ session ก่อนทำ Workspace ไม่สร้างบริการ AWS หรือฟีเจอร์ AI ใน change นี้

## Decisions

เริ่ม workspace เดียวแทนหลาย repo เพื่อให้ตรวจ contract และ client พร้อมกัน ใช้ API URL จาก configuration สำหรับอุปกรณ์จริงแทนการฝัง localhost แยก Better Auth browser cookie และ Expo SecureStore แต่ตรวจ session ที่ API เดียวกัน

## Risks / Trade-offs

เวอร์ชัน Node ที่เลือกต้องเข้ากับ Expo ตรวจ clean install ก่อนเพิ่มแอป ป้องกันการทดสอบ DB กระทบข้อมูลจริงด้วยฐานทดสอบแยกที่สร้างใหม่ได้
