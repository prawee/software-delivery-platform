# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: board.spec.ts >> Board E2E Tests >> BRD-AC-03: Block rejects the move
- Location: e2e/board.spec.ts:295:3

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
  202 |         headers: { "Content-Type": "application/json" },
  203 |         credentials: "include",
  204 |         body: JSON.stringify({
  205 |           operationId: crypto.randomUUID(),
  206 |           expectedVersion: firstItem.version,
  207 |           status: "In Progress",
  208 |         }),
  209 |       });
  210 |       if (!statusRes.ok) {
  211 |         const error = await statusRes.text();
  212 |         console.error("Failed to change status:", statusRes.status, error);
  213 |       }
  214 |     }, { base: apiBase, wsId: workspaceId, projectId: projectResponse.id });
  215 | 
  216 |     // Navigate to board
  217 |     await page.click('text=E2E Project');
  218 |     await page.waitForTimeout(1000);
  219 |     await page.click('button:has-text("บอร์ด")');
  220 |     await page.waitForTimeout(2000); // Wait for board to load
  221 | 
  222 |     // Verify board is visible - look for column headings
  223 |     await page.waitForSelector('h3:has-text("Ready")', { timeout: 10000 });
  224 |     await page.waitForSelector('h3:has-text("In Progress")', { timeout: 10000 });
  225 |     
  226 |     // Check that board columns are visible
  227 |     const readyColumn = page.locator('section[aria-label="คอลัมน์ Ready"]');
  228 |     const inProgressColumn = page.locator('section[aria-label="คอลัมน์ In Progress"]');
  229 |     
  230 |     await expect(readyColumn).toBeVisible({ timeout: 5000 });
  231 |     await expect(inProgressColumn).toBeVisible({ timeout: 5000 });
  232 |   });
  233 | 
  234 |   test("BRD-AC-02: Move from the board", async ({ page }) => {
  235 |     // Similar setup as AC-01
  236 |     const apiBase = `http://127.0.0.1:${apiPort}`;
  237 |     
  238 |     await page.goto(`http://127.0.0.1:${webPort}`);
  239 |     await page.fill('input[name="email"]', "member@test.com");
  240 |     await page.fill('input[name="password"]', "password123");
  241 |     await page.click('button[type="submit"]');
  242 |     await page.waitForURL(/\/workspace/);
  243 | 
  244 |     // Create workspace and project
  245 |     await page.fill('input[placeholder*="workspace" i]', "Move Test Workspace");
  246 |     await page.click('button:has-text("สร้าง")');
  247 |     await page.waitForSelector('text=Move Test Workspace');
  248 | 
  249 |     await page.click('button:has-text("สร้าง Project")');
  250 |     await page.fill('input[placeholder*="project" i]', "Move Test Project");
  251 |     await page.click('button:has-text("สร้าง")');
  252 |     await page.waitForSelector('text=Move Test Project');
  253 | 
  254 |     // Create and assign work item
  255 |     const projectResponse = await page.evaluate(async (base) => {
  256 |       const res = await fetch(`${base}/api/v1/projects`, {
  257 |         method: "POST",
  258 |         headers: { "Content-Type": "application/json" },
  259 |         credentials: "include",
  260 |         body: JSON.stringify({ name: "Move Test Project" }),
  261 |       });
  262 |       return res.json();
  263 |     }, apiBase);
  264 | 
  265 |     await page.evaluate(async ({ base, projectId }) => {
  266 |       await fetch(`${base}/api/v1/projects/${projectId}/work-items`, {
  267 |         method: "POST",
  268 |         headers: { "Content-Type": "application/json" },
  269 |         credentials: "include",
  270 |         body: JSON.stringify({
  271 |           title: "Move Me",
  272 |           assigneeId: "member",
  273 |         }),
  274 |       });
  275 |     }, { base: apiBase, projectId: projectResponse.id });
  276 | 
  277 |     // Navigate to board
  278 |     await page.click('text=Move Test Project');
  279 |     await page.click('button:has-text("บอร์ด")');
  280 | 
  281 |     // Move item using keyboard
  282 |     const card = page.locator('text=Move Me').first();
  283 |     await card.click();
  284 |     await page.selectOption('select', 'In Progress');
  285 |     await page.click('button:has-text("เปลี่ยนสถานะ")');
  286 | 
  287 |     // Verify move succeeded
  288 |     await page.waitForSelector('text=สำเร็จ');
  289 |     await page.reload();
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
> 302 |     await page.waitForURL(/\/workspace/);
      |                ^ Error: page.waitForURL: Test timeout of 30000ms exceeded.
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
```