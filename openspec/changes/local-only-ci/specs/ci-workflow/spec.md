## ADDED Requirements

### Requirement: CI Workflow Configuration

CI workflow SHALL ไม่รัน Playwright E2E tests ใน CI environment เพื่อเลี่ยงปัญหา port conflicts และ resource issues ใน CI E2E tests จะรันในเครื่องเท่านั้น

#### Scenario: CI workflow ไม่รัน E2E tests
- **WHEN** CI run ทำงาน
- **THEN** CI จะไม่รันขั้นตอน "Install Playwright browsers" และ "E2E tests"
- **AND** CI จะรันขั้นตอน Build และขั้นตอนอื่นๆ ทั้งหมดตามเดิม

#### Scenario: E2E tests รันในเครื่อง
- **WHEN** นักพัฒนาต้องการรัน E2E tests
- **THEN** ต้องรันด้วยคำสั่ง `pnpm test:e2e --grep "BRD-AC-01"` ในเครื่อง
- **AND** ต้องรันทีละตัวเพื่อเลี่ยง port conflicts

#### Scenario: Sprint 2 archive เมื่อ CI ผ่าน
- **WHEN** CI run ผ่าน (ไม่รวม E2E tests)
- **THEN** สามารถ archive Sprint 2 team-board ได้
- **AND** E2E tests ยังรันได้ในเครื่อง