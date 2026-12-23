# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: board.spec.ts >> Board E2E Tests >> BRD-AC-07: Manager labels work
- Location: e2e/board.spec.ts:472:3

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: page.waitForURL: Test timeout of 30000ms exceeded.
=========================== logs ===========================
waiting for navigation until "load"
============================================================
```

# Test source

```ts
  379 |     await page.waitForSelector('text=WIP_LIMIT_REACHED');
  380 |     await expect(page.locator('th:has-text("In Progress")')).toContainText("1 / 1");
  381 |   });
  382 | 
  383 |   test("BRD-AC-04: Warn allows the move", async ({ page }) => {
  384 |     const apiBase = `http://127.0.0.1:${apiPort}`;
  385 |     
  386 |     await page.goto(`http://127.0.0.1:${webPort}`);
  387 |     await page.fill('input[name="email"]', "warn@test.com");
  388 |     await page.fill('input[name="password"]', "password123");
  389 |     await page.click('button[type="submit"]');
  390 |     await page.waitForURL(/\/workspace/);
  391 | 
  392 |     // Setup workspace and project
  393 |     await page.fill('input[placeholder*="workspace" i]', "Warn Test");
  394 |     await page.click('button:has-text("สร้าง")');
  395 |     await page.waitForSelector('text=Warn Test');
  396 | 
  397 |     await page.click('button:has-text("สร้าง Project")');
  398 |     await page.fill('input[placeholder*="project" i]', "Warn Project");
  399 |     await page.click('button:has-text("สร้าง")');
  400 |     await page.waitForSelector('text=Warn Project');
  401 | 
  402 |     // Set WIP limit to 1 warn
  403 |     const projectResponse = await page.evaluate(async (base) => {
  404 |       const res = await fetch(`${base}/api/v1/projects`, {
  405 |         method: "POST",
  406 |         headers: { "Content-Type": "application/json" },
  407 |         credentials: "include",
  408 |         body: JSON.stringify({ name: "Warn Project" }),
  409 |       });
  410 |       return res.json();
  411 |     }, apiBase);
  412 | 
  413 |     await page.evaluate(async ({ base, projectId }) => {
  414 |       await fetch(`${base}/api/v1/projects/${projectId}/wip-limits`, {
  415 |         method: "POST",
  416 |         headers: { "Content-Type": "application/json" },
  417 |         credentials: "include",
  418 |         body: JSON.stringify({
  419 |           status: "In Progress",
  420 |           limit: 1,
  421 |           mode: "warn",
  422 |         }),
  423 |       });
  424 | 
  425 |       // Create 2 items and move 1 to In Progress
  426 |       for (let i = 0; i < 2; i++) {
  427 |         await fetch(`${base}/api/v1/projects/${projectId}/work-items`, {
  428 |           method: "POST",
  429 |           headers: { "Content-Type": "application/json" },
  430 |           credentials: "include",
  431 |           body: JSON.stringify({
  432 |             title: `Warn Task ${i}`,
  433 |             assigneeId: "warn",
  434 |           }),
  435 |         });
  436 |       }
  437 | 
  438 |       const listRes = await fetch(`${base}/api/v1/projects/${projectId}/work-items`, {
  439 |         credentials: "include",
  440 |       });
  441 |       const items = await listRes.json();
  442 |       
  443 |       await fetch(`${base}/api/v1/work-items/${items[0].id}/status`, {
  444 |         method: "POST",
  445 |         headers: { "Content-Type": "application/json" },
  446 |         credentials: "include",
  447 |         body: JSON.stringify({
  448 |           operationId: crypto.randomUUID(),
  449 |           expectedVersion: items[0].version,
  450 |           status: "In Progress",
  451 |         }),
  452 |       });
  453 |     }, { base: apiBase, projectId: projectResponse.id });
  454 | 
  455 |     // Navigate to board and move second item
  456 |     await page.click('text=Warn Project');
  457 |     await page.click('button:has-text("บอร์ด")');
  458 | 
  459 |     const card = page.locator('text=Warn Task 1').first();
  460 |     await card.click();
  461 |     await page.selectOption('select', 'In Progress');
  462 |     await page.click('button:has-text("เปลี่ยนสถานะ")');
  463 | 
  464 |     // Verify warning shown but move succeeded
  465 |     await page.waitForSelector('text=คำเตือน');
  466 |     await page.reload();
  467 |     await page.click('text=Warn Project');
  468 |     await page.click('button:has-text("บอร์ด")');
  469 |     await expect(page.locator('th:has-text("In Progress")')).toContainText("2 / 1");
  470 |   });
  471 | 
  472 |   test("BRD-AC-07: Manager labels work", async ({ page }) => {
  473 |     const apiBase = `http://127.0.0.1:${apiPort}`;
  474 |     
  475 |     await page.goto(`http://127.0.0.1:${webPort}`);
  476 |     await page.fill('input[name="email"]', "labeler@test.com");
  477 |     await page.fill('input[name="password"]', "password123");
  478 |     await page.click('button[type="submit"]');
> 479 |     await page.waitForURL(/\/workspace/);
      |                ^ Error: page.waitForURL: Test timeout of 30000ms exceeded.
  480 | 
  481 |     // Setup workspace and project
  482 |     await page.fill('input[placeholder*="workspace" i]', "Label Test");
  483 |     await page.click('button:has-text("สร้าง")');
  484 |     await page.waitForSelector('text=Label Test');
  485 | 
  486 |     await page.click('button:has-text("สร้าง Project")');
  487 |     await page.fill('input[placeholder*="project" i]', "Label Project");
  488 |     await page.click('button:has-text("สร้าง")');
  489 |     await page.waitForSelector('text=Label Project');
  490 | 
  491 |     // Create label
  492 |     await page.evaluate(async (base) => {
  493 |       await fetch(`${base}/api/v1/labels`, {
  494 |         method: "POST",
  495 |         headers: { "Content-Type": "application/json" },
  496 |         credentials: "include",
  497 |         body: JSON.stringify({
  498 |           name: "bug",
  499 |           color: "#ff0000",
  500 |         }),
  501 |       });
  502 |     }, apiBase);
  503 | 
  504 |     // Create work item
  505 |     const projectResponse = await page.evaluate(async (base) => {
  506 |       const res = await fetch(`${base}/api/v1/projects`, {
  507 |         method: "POST",
  508 |         headers: { "Content-Type": "application/json" },
  509 |         credentials: "include",
  510 |         body: JSON.stringify({ name: "Label Project" }),
  511 |       });
  512 |       return res.json();
  513 |     }, apiBase);
  514 | 
  515 |     const itemResponse = await page.evaluate(async ({ base, projectId }) => {
  516 |       const res = await fetch(`${base}/api/v1/projects/${projectId}/work-items`, {
  517 |         method: "POST",
  518 |         headers: { "Content-Type": "application/json" },
  519 |         credentials: "include",
  520 |         body: JSON.stringify({
  521 |           title: "Label Me",
  522 |           assigneeId: "labeler",
  523 |         }),
  524 |       });
  525 |       return res.json();
  526 |     }, { base: apiBase, projectId: projectResponse.id });
  527 | 
  528 |     // Apply label
  529 |     await page.evaluate(async ({ base, itemId }) => {
  530 |       const labelsRes = await fetch(`${base}/api/v1/labels`, {
  531 |         credentials: "include",
  532 |       });
  533 |       const labels = await labelsRes.json();
  534 |       
  535 |       await fetch(`${base}/api/v1/work-items/${itemId}/labels`, {
  536 |         method: "POST",
  537 |         headers: { "Content-Type": "application/json" },
  538 |         credentials: "include",
  539 |         body: JSON.stringify({
  540 |           operationId: crypto.randomUUID(),
  541 |           labelIds: [labels[0].id],
  542 |         }),
  543 |       });
  544 |     }, { base: apiBase, itemId: itemResponse.id });
  545 | 
  546 |     // Navigate to board and verify label shown
  547 |     await page.click('text=Label Project');
  548 |     await page.click('button:has-text("บอร์ด")');
  549 |     await expect(page.locator('text=bug')).toBeVisible();
  550 |   });
  551 | 
  552 |   test("BRD-AC-08: Activity matches stored data", async ({ page }) => {
  553 |     const apiBase = `http://127.0.0.1:${apiPort}`;
  554 |     
  555 |     await page.goto(`http://127.0.0.1:${webPort}`);
  556 |     await page.fill('input[name="email"]', "activity@test.com");
  557 |     await page.fill('input[name="password"]', "password123");
  558 |     await page.click('button[type="submit"]');
  559 |     await page.waitForURL(/\/workspace/);
  560 | 
  561 |     // Setup workspace and project
  562 |     await page.fill('input[placeholder*="workspace" i]', "Activity Test");
  563 |     await page.click('button:has-text("สร้าง")');
  564 |     await page.waitForSelector('text=Activity Test');
  565 | 
  566 |     await page.click('button:has-text("สร้าง Project")');
  567 |     await page.fill('input[placeholder*="project" i]', "Activity Project");
  568 |     await page.click('button:has-text("สร้าง")');
  569 |     await page.waitForSelector('text=Activity Project');
  570 | 
  571 |     // Create work item, change status, add comment, add label
  572 |     const projectResponse = await page.evaluate(async (base) => {
  573 |       const res = await fetch(`${base}/api/v1/projects`, {
  574 |         method: "POST",
  575 |         headers: { "Content-Type": "application/json" },
  576 |         credentials: "include",
  577 |         body: JSON.stringify({ name: "Activity Project" }),
  578 |       });
  579 |       return res.json();
```