# ADR 002 — ขอบเขตโมดูลและ Workspace

ใช้ modular monolith แทน microservices เพื่อให้การเปลี่ยนงาน ประวัติ และ outbox เขียนใน PostgreSQL transaction เดียวได้ ใช้ Better Auth Organization เป็น Workspace ไม่สร้างระบบสมาชิกซ้ำ

เทียบกับการแยกฐานข้อมูลต่อองค์กร การใช้ฐานร่วมลดงานดูแลแต่ต้องตรวจ tenant ทุก query และตรวจความสัมพันธ์ resource กับ workspace ฝั่ง server ตัวอย่างการตรวจรับคือ AC-04 ใน Blueprint การตรวจ session เพียงอย่างเดียวไม่พอ
