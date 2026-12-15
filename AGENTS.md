# เริ่มงานใน Software Delivery Platform

1. อ่าน [สถานะ](docs/handoff/current-state.md) กับ [กฎโครงการ](docs/constitution.md) ตรวจไฟล์จริงและงานค้างก่อนแก้ ใช้ [สารบัญ](docs/INDEX.md) เลือกเอกสารที่เกี่ยวข้อง
2. ทำตามขอบเขตที่ได้รับ หากเป็นการตรวจสถานะ ให้รายงานสิ่งที่พบโดยไม่เริ่ม implementation ถ้ารับงานต่อ ให้เทียบ checklist กับหลักฐานก่อนเลือกงานที่ยังไม่เสร็จ
3. อ่าน proposal, design, delta specs และ tasks ใน `openspec/changes/<change-id>/` สำหรับงานเปลี่ยนพฤติกรรม ตรวจด้วย `openspec validate <change-id> --strict` จาก root ระบุข้อจำกัดหากไม่มี CLI
4. ตรวจตามเกณฑ์ของงาน เรียกเฉพาะ scripts ที่มีอยู่จริง ระบุผลแยกแต่ละ platform ไม่ถือว่า spec ที่ valid คือแอปที่ผ่านการทดสอบ
5. อัปเดต checkbox เมื่อมีหลักฐานและบันทึก handoff ตาม [Blueprint ข้อ 11](SOFTWARE-DELIVERY-BLUEPRINT.md) รายงานเป็นภาษาไทย เก็บชื่อไฟล์และรหัสเดิม

ถ้าเอกสารขัดกัน ใช้แหล่งหลักตามสารบัญ หากยังมีผลต่อข้อมูล สิทธิ์ หรือขอบเขต ให้ระบุข้อขัดแย้งและถามเจ้าของก่อนตัดสินใจ ไม่เดาการอนุมัติเรื่อง license, deployment หรือค่าใช้จ่าย
