# team-board Specification

## Purpose

ทีมเห็นและเลื่อนงานบนบอร์ดบนเว็บ สมาชิกเลื่อนงานจาก My Work บนมือถือ โดยมี WIP คุมงานค้างทั้งสองช่องทาง พร้อม comment, label และ activity (มาจาก change `team-board` BRD-001–009)

## Requirements

### Requirement: Project board
API และเว็บ SHALL แสดงงานของ Project เป็นบอร์ดหกคอลัมน์ตามชุดสถานะ Backlog, Ready, In Progress, Code Review, Testing, Done ทุกคอลัมน์แสดงจำนวนงานและ WIP limit ถ้ามี การ์ดแสดงชื่องาน ผู้รับผิดชอบ label และจำนวน comment สมาชิกทุกบทบาทของ Workspace อ่านบอร์ดได้ บอร์ดมีบนเว็บเท่านั้น

#### Scenario: Board reflects stored status (BRD-AC-01)
- **GIVEN** Project มีงานใน Ready สองงานและ In Progress หนึ่งงาน
- **WHEN** สมาชิกเปิดบอร์ดของ Project บนเว็บ
- **THEN** คอลัมน์ Ready แสดงสองการ์ด In Progress แสดงหนึ่งการ์ด คอลัมน์อื่นว่าง และจำนวนในหัวคอลัมน์ตรงกับข้อมูลในฐาน

#### Scenario: Move from the board (BRD-AC-02)
- **GIVEN** B เป็นผู้รับผิดชอบงานที่อยู่ใน Ready และคอลัมน์ In Progress ไม่มี WIP limit
- **WHEN** B เลือกย้ายงานไป In Progress จากบอร์ดบนเว็บโดยใช้คีย์บอร์ด
- **THEN** การย้ายสำเร็จ การ์ดอยู่ใน In Progress หลังโหลดบอร์ดใหม่ และมีประวัติ Ready → In Progress หนึ่งแถว

#### Scenario: Board move follows existing permissions
- **GIVEN** D เป็น member ที่ไม่ใช่ผู้รับผิดชอบงาน
- **WHEN** D ย้ายงานนั้นจากบอร์ด
- **THEN** API ตอบ HTTP 403 การ์ดอยู่ที่เดิม และสถานะกับประวัติไม่เปลี่ยน

#### Scenario: Unknown or foreign project
- **WHEN** สมาชิกอ่านบอร์ดหรือตั้ง WIP ของ Project ID ที่ไม่มีอยู่ หรือของ Project ใน Workspace อื่นภายใต้ path ของ Workspace ตนเอง
- **THEN** API ตอบ HTTP 404 เหมือนกันทั้งสองกรณี และไม่มีข้อมูลเปลี่ยน

### Requirement: WIP limit configuration
เจ้าของหรือผู้ดูแล SHALL ตั้ง แก้ หรือลบ WIP limit ของสถานะ Ready, In Progress, Code Review หรือ Testing ในแต่ละ Project ได้ แต่ละค่ามีเพดานเป็นจำนวนเต็มอย่างน้อย 1 และโหมด `warn` หรือ `block` WIP นับจำนวนงานในคอลัมน์ระดับ Project ผู้ที่ไม่ใช่ผู้ดูแลตั้งค่าไม่ได้

#### Scenario: Manager sets a limit
- **WHEN** A ตั้ง WIP limit ของ In Progress เป็น 2 แบบ block
- **THEN** บอร์ดแสดง In Progress พร้อมเพดาน 2 และโหมด block

#### Scenario: Manager removes a limit
- **GIVEN** In Progress มี WIP limit 2 แบบ block และมีงาน 2 งาน
- **WHEN** A ลบ WIP limit ของ In Progress
- **THEN** บอร์ดแสดง In Progress โดยไม่มีเพดาน และการย้ายงานเข้า In Progress สำเร็จโดยไม่มีคำเตือน

#### Scenario: Member cannot set a limit
- **WHEN** B ซึ่งเป็น member ตั้งหรือลบ WIP limit
- **THEN** API ตอบ HTTP 403 และค่าเดิมไม่เปลี่ยน

#### Scenario: Invalid limit
- **WHEN** ผู้ดูแลตั้งเพดานเป็น 0 ตั้งค่าที่ Backlog หรือ Done หรือระบุโหมดอื่นนอกจาก warn และ block
- **THEN** API ตอบ HTTP 422 และไม่มีค่าใหม่ถูกบันทึก

### Requirement: WIP enforcement
ทุกทางที่ทำให้งานเข้าคอลัมน์ ได้แก่การเปลี่ยนสถานะจากเว็บหรือมือถือ และการสร้างงานที่เริ่มในคอลัมน์ที่มี WIP limit SHALL ตรวจ WIP limit ของคอลัมน์ปลายทางที่ server ใน transaction เดียวกับการเขียน โหมด `block` ปฏิเสธเมื่อจำนวนงานจะเกินเพดานโดยไม่มีบทบาทใดข้ามได้ โหมด `warn` ทำสำเร็จและตอบคำเตือน ตัวนับต้องถูกต้องเมื่อมีคำขอพร้อมกัน รวมถึงเมื่อมีการตั้งหรือลบ WIP limit ระหว่างนั้น

#### Scenario: Block rejects the move (BRD-AC-03)
- **GIVEN** In Progress มี WIP limit 2 แบบ block และมีงานอยู่แล้ว 2 งาน
- **WHEN** B ย้ายงานของตนจาก Ready ไป In Progress
- **THEN** API ตอบ HTTP 422 พร้อม code `WIP_LIMIT_REACHED` งานยังอยู่ที่ Ready ไม่มีประวัติ outbox หรือ operation ใหม่ และเว็บแสดงเหตุผลที่ย้ายไม่ได้

#### Scenario: Managers cannot override a full block column
- **GIVEN** In Progress มี WIP limit 2 แบบ block และมีงานอยู่แล้ว 2 งาน
- **WHEN** A ซึ่งเป็น owner ย้ายงานใดก็ได้เข้า In Progress
- **THEN** API ตอบ HTTP 422 `WIP_LIMIT_REACHED` และงานคงสถานะเดิม

#### Scenario: Warn allows the move (BRD-AC-04)
- **GIVEN** In Progress มี WIP limit 2 แบบ warn และมีงานอยู่แล้ว 2 งาน
- **WHEN** B ย้ายงานของตนจาก Ready ไป In Progress
- **THEN** การย้ายสำเร็จ response มีคำเตือนว่าคอลัมน์มี 3 งานจากเพดาน 2 เว็บแสดงคำเตือน และส่งซ้ำด้วย operation ID เดิมได้ผลและคำเตือนเดิม

#### Scenario: Concurrent moves into the last slot (BRD-AC-05)
- **GIVEN** In Progress มี WIP limit 2 แบบ block และมีงานอยู่ 1 งาน
- **WHEN** ส่งคำขอย้ายงานสองงานที่ต่างกันจาก Ready เข้า In Progress พร้อมกัน
- **THEN** สำเร็จเพียงคำขอเดียว อีกคำขอได้ 422 `WIP_LIMIT_REACHED` งานนั้นคงสถานะเดิม In Progress มี 2 งาน และมีประวัติกับ outbox event ของการย้ายครั้งนี้อย่างละหนึ่งรายการ

#### Scenario: Limit set while a move is in flight
- **GIVEN** In Progress ยังไม่มี WIP limit และมีงานอยู่ 2 งาน
- **WHEN** A ตั้ง WIP limit ของ In Progress เป็น 2 แบบ block พร้อมกับที่ B ย้ายงานเข้า In Progress
- **THEN** ผลเป็นอย่างใดอย่างหนึ่งเท่านั้น: การย้ายเกิดก่อนและสำเร็จ (In Progress มี 3 งานและบอร์ดแสดงว่าเกินเพดาน) หรือการตั้งค่าเกิดก่อนและการย้ายได้ 422 ไม่มีกรณีที่การย้ายผ่านด้วยค่าเก่าหลังค่าใหม่ถูกบันทึกแล้ว

#### Scenario: Creating assigned work respects Ready limit
- **GIVEN** Ready มี WIP limit 1 แบบ block และมีงานอยู่แล้ว 1 งาน
- **WHEN** A สร้างงานใหม่ที่มีผู้รับผิดชอบ ซึ่งเริ่มที่ Ready
- **THEN** API ตอบ HTTP 422 `WIP_LIMIT_REACHED` และไม่มีงานใหม่ ถ้าโหมดเป็น warn API ตอบ HTTP 201 งานถูกสร้างที่ Ready และ response มีคำเตือน

#### Scenario: Lowered limit does not move existing work
- **GIVEN** In Progress มี 3 งาน
- **WHEN** ผู้ดูแลตั้ง WIP limit เป็น 2 แบบ block
- **THEN** งานทั้ง 3 ยังอยู่ใน In Progress บอร์ดแสดงว่าเกินเพดาน และการย้ายงานใหม่เข้า In Progress ได้ 422 จนกว่าจำนวนจะต่ำกว่า 2

#### Scenario: Expo shows WIP results (BRD-AC-11)
- **GIVEN** In Progress มี WIP limit แบบ block ที่เต็ม หรือแบบ warn ที่เต็ม
- **WHEN** B เปลี่ยนสถานะงานเข้า In Progress จาก My Work บน Expo
- **THEN** แบบ block แอปแสดงว่าคอลัมน์เต็มและงานคงสถานะเดิม แบบ warn แอปแสดงสถานะใหม่พร้อมคำเตือน