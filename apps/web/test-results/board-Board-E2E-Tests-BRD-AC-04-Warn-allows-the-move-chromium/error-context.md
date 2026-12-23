# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: board.spec.ts >> Board E2E Tests >> BRD-AC-04: Warn allows the move
- Location: e2e/board.spec.ts:383:3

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
  290 |     await page.click('text=Move Test Project');
  291 |     await page.click('button:has-text("บอร์ด")');
  292 |     await expect(page.locator('th:has-text("In Progress")')).toContainText("1");
  293 |   });
  294 | 
  295 |   test("BRD-AC-03: Block rejects the move", async ({ page }) => {
  296 |     const apiBase = `http://127.0.0.1:${apiPort}`;
  297 |     
  298 |     await page.goto(`http://127.0.0.1:${webPort}`);
  299 |     await page.fill('input[name="email"]', "blocker@test.com");
  300 |     await page.fill('input[name="password"]', "password123");
  301 |     await page.click('button[type="submit"]');
  302 |     await page.waitForURL(/\/workspace/);
  303 | 
  304 |     // Setup workspace and project
  305 |     await page.fill('input[placeholder*="workspace" i]', "Block Test");
  306 |     await page.click('button:has-text("สร้าง")');
  307 |     await page.waitForSelector('text=Block Test');
  308 | 
  309 |     await page.click('button:has-text("สร้าง Project")');
  310 |     await page.fill('input[placeholder*="project" i]', "Block Project");
  311 |     await page.click('button:has-text("สร้าง")');
  312 |     await page.waitForSelector('text=Block Project');
  313 | 
  314 |     // Set WIP limit to 1 block
  315 |     const projectResponse = await page.evaluate(async (base) => {
  316 |       const res = await fetch(`${base}/api/v1/projects`, {
  317 |         method: "POST",
  318 |         headers: { "Content-Type": "application/json" },
  319 |         credentials: "include",
  320 |         body: JSON.stringify({ name: "Block Project" }),
  321 |       });
  322 |       return res.json();
  323 |     }, apiBase);
  324 | 
  325 |     await page.evaluate(async ({ base, projectId }) => {
  326 |       await fetch(`${base}/api/v1/projects/${projectId}/wip-limits`, {
  327 |         method: "POST",
  328 |         headers: { "Content-Type": "application/json" },
  329 |         credentials: "include",
  330 |         body: JSON.stringify({
  331 |           status: "In Progress",
  332 |           limit: 1,
  333 |           mode: "block",
  334 |         }),
  335 |       });
  336 |     }, { base: apiBase, projectId: projectResponse.id });
  337 | 
  338 |     // Create 2 items and move 1 to In Progress
  339 |     await page.evaluate(async ({ base, projectId }) => {
  340 |       for (let i = 0; i < 2; i++) {
  341 |         await fetch(`${base}/api/v1/projects/${projectId}/work-items`, {
  342 |           method: "POST",
  343 |           headers: { "Content-Type": "application/json" },
  344 |           credentials: "include",
  345 |           body: JSON.stringify({
  346 |             title: `Block Task ${i}`,
  347 |             assigneeId: "blocker",
  348 |           }),
  349 |         });
  350 |       }
  351 | 
  352 |       const listRes = await fetch(`${base}/api/v1/projects/${projectId}/work-items`, {
  353 |         credentials: "include",
  354 |       });
  355 |       const items = await listRes.json();
  356 |       
  357 |       await fetch(`${base}/api/v1/work-items/${items[0].id}/status`, {
  358 |         method: "POST",
  359 |         headers: { "Content-Type": "application/json" },
  360 |         credentials: "include",
  361 |         body: JSON.stringify({
  362 |           operationId: crypto.randomUUID(),
  363 |           expectedVersion: items[0].version,
  364 |           status: "In Progress",
  365 |         }),
  366 |       });
  367 |     }, { base: apiBase, projectId: projectResponse.id });
  368 | 
  369 |     // Navigate to board and try to move second item
  370 |     await page.click('text=Block Project');
  371 |     await page.click('button:has-text("บอร์ด")');
  372 | 
  373 |     const card = page.locator('text=Block Task 1').first();
  374 |     await card.click();
  375 |     await page.selectOption('select', 'In Progress');
  376 |     await page.click('button:has-text("เปลี่ยนสถานะ")');
  377 | 
  378 |     // Verify rejection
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
> 390 |     await page.waitForURL(/\/workspace/);
      |                ^ Error: page.waitForURL: Test timeout of 30000ms exceeded.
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
  479 |     await page.waitForURL(/\/workspace/);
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
```