# ci-workflow Specification

## Purpose

CI workflow ไม่ trigger อัตโนมัติบน GitHub เพื่อเลี่ยงปัญหา CI environment ที่ยังไม่ทราบสาเหตุ CI จะรันใน local เท่านั้นด้วย `pnpm ci:local` (มาจาก change `local-ci-only`)

## Requirements

### Requirement: CI Workflow Configuration

CI workflow SHALL ไม่ trigger อัตโนมัติบน GitHub เพื่อเลี่ยงปัญหา CI environment ที่ยังไม่ทราบสาเหตุ CI จะรันใน local เท่านั้นด้วย `pnpm ci:local`

#### Scenario: CI workflow ไม่ trigger อัตโนมัติ
- **WHEN** push หรือ pull request เกิดขึ้น
- **THEN** CI workflow จะไม่รันอัตโนมัติ
- **AND** workflow จะรันได้เฉพาะเมื่อเรียกด้วย `workflow_dispatch` เท่านั้น

#### Scenario: Local CI script
- **WHEN** นักพัฒนาต้องการรัน CI
- **THEN** ต้องรันด้วยคำสั่ง `pnpm ci:local`
- **AND** script จะรันขั้นตอนทั้งหมดของ CI ใน local

#### Scenario: E2E tests รันใน local
- **WHEN** นักพัฒนาต้องการรัน E2E tests
- **THEN** ต้องรันด้วยคำสั่ง `pnpm test:e2e --grep "BRD-AC-01"` ในเครื่อง
- **AND** ต้องรันทีละตัวเพื่อเลี่ยง port conflicts

#### Scenario: Sprint 2 archive เมื่อ local CI ผ่าน
- **WHEN** local CI ผ่าน (`pnpm ci:local`)
- **THEN** สามารถ archive Sprint 2 team-board ได้
- **AND** CI GitHub Actions ยังไม่ถูกเปิดใช้
