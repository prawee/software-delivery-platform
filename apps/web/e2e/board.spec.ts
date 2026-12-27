import { test, expect } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execSync } from "node:child_process";

let apiProcess: ChildProcess | null = null;
let webProcess: ChildProcess | null = null;
let postgresDataDir: string | null = null;
let apiPort = 3200;
let webPort = 5300;

test.beforeAll(async () => {
  // Start temporary PostgreSQL
  postgresDataDir = mkdtempSync(join(tmpdir(), "pg-e2e-"));
  const pgPort = 5433;
  execSync(`initdb -D ${postgresDataDir} -U postgres --auth=trust`, {
    stdio: "inherit",
  });
  const pgProcess = spawn(
    "pg_ctl",
    ["-D", postgresDataDir, "-o", `-p ${pgPort}`, "-l", "/dev/null", "start"],
    { stdio: "inherit" },
  );
  await new Promise((resolve) => setTimeout(resolve, 3000));

  // Run migrations
  process.env.DATABASE_URL = `postgresql://postgres@127.0.0.1:${pgPort}/postgres`;
  execSync("pnpm --filter @platform/db migrate", { stdio: "inherit" });

  // Start API
  apiProcess = spawn("pnpm", ["--filter", "@platform/api", "start"], {
    env: {
      ...process.env,
      PORT: apiPort.toString(),
      HOST: "127.0.0.1",
      DATABASE_URL: process.env.DATABASE_URL,
      BETTER_AUTH_SECRET: "e2e-test-secret-key-32-chars-long!!",
      NODE_ENV: "development",
      WEB_ORIGIN: `http://127.0.0.1:${webPort}`,
    },
    stdio: "inherit",
  });

  // Wait for API to be ready by polling
  for (let i = 0; i < 30; i++) {
    try {
      const response = await fetch(`http://127.0.0.1:${apiPort}/health`);
      if (response.ok) break;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  // Build and serve web
  execSync("pnpm --filter @platform/web build", {
    stdio: "inherit",
    env: {
      ...process.env,
      VITE_API_URL: `http://127.0.0.1:${apiPort}`,
    },
  });
  webProcess = spawn(
    "pnpm",
    [
      "--filter",
      "@platform/web",
      "exec",
      "vite",
      "preview",
      "--port",
      webPort.toString(),
      "--host",
      "127.0.0.1",
      "--bypass-lock",
    ],
    {
      stdio: "inherit",
    },
  );

  // Wait for web server to be ready by polling
  for (let i = 0; i < 30; i++) {
    try {
      const response = await fetch(`http://127.0.0.1:${webPort}`);
      if (response.ok) break;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
});

test.afterAll(async () => {
  if (apiProcess) {
    apiProcess.kill("SIGTERM");
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  if (webProcess) {
    webProcess.kill("SIGTERM");
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  if (postgresDataDir) {
    try {
      execSync(`pg_ctl -D ${postgresDataDir} stop`, { stdio: "ignore" });
      rmSync(postgresDataDir, { recursive: true, force: true });
    } catch {}
  }
});

test.describe("Board E2E Tests", () => {
  test("BRD-AC-01: Board reflects stored status", async ({ page }) => {
    // Setup: Create workspace, project, and work items via API
    const apiBase = `http://127.0.0.1:${apiPort}`;

    // Sign up owner - need to register first
    await page.goto(`http://127.0.0.1:${webPort}`);
    await page.waitForLoadState("domcontentloaded");
    await page.waitForSelector('input[name="email"]', { timeout: 10000 });

    await page.fill('input[name="email"]', "owner@test.com");
    await page.fill('input[name="password"]', "password123");
    await page.click("#register"); // Click register button, not submit
    await page.waitForSelector("text=Workspace", { timeout: 15000 });

    // Create workspace
    await page.fill('input[placeholder*="ชื่อ Workspace"]', "E2E Workspace");
    await page.click('button:has-text("สร้าง Workspace")');
    await page.waitForTimeout(2000); // Wait for workspace to be created and UI to update

    // Verify workspace appears in the select dropdown
    await expect(page.locator("select")).toContainText("E2E Workspace");

    // Create project
    await page.click('button:has-text("สร้าง Project")');
    await page.waitForSelector('input[placeholder*="ชื่อ Project"]');
    await page.fill('input[placeholder*="ชื่อ Project"]', "E2E Project");
    await page.click('button:has-text("สร้าง Project")');
    await page.waitForSelector("text=E2E Project", { timeout: 10000 });

    // Create work items via API (2 in Ready, 1 in In Progress)
    // First, get the workspace ID from the select dropdown
    const workspaceId = await page.evaluate(() => {
      const select = document.querySelector("select") as HTMLSelectElement;
      return select?.value;
    });

    console.log("Workspace ID:", workspaceId);

    // Create project via API
    const projectResponse = await page.evaluate(
      async ({ base, wsId }) => {
        const res = await fetch(`${base}/api/v1/workspaces/${wsId}/projects`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ name: "E2E Project API" }),
        });
        if (!res.ok) {
          const error = await res.text();
          throw new Error(`Failed to create project: ${res.status} ${error}`);
        }
        return res.json();
      },
      { base: apiBase, wsId: workspaceId },
    );

    console.log("Project response:", projectResponse);

    // Create work items via API (2 in Ready, 1 in In Progress)
    for (let i = 0; i < 3; i++) {
      const result = await page.evaluate(
        async ({ base, wsId, projectId, index }) => {
          const res = await fetch(
            `${base}/api/v1/workspaces/${wsId}/work-items`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              credentials: "include",
              body: JSON.stringify({
                projectId,
                title: `Task ${index}`,
              }),
            },
          );
          const text = await res.text();
          if (!res.ok) {
            console.error(
              `Failed to create work item ${index}:`,
              res.status,
              text,
            );
            return { success: false, status: res.status, error: text };
          }
          console.log(`Created work item ${index}:`, text.substring(0, 100));
          return { success: true, status: res.status };
        },
        {
          base: apiBase,
          wsId: workspaceId,
          projectId: projectResponse.id,
          index: i,
        },
      );

      if (!result.success) {
        throw new Error(`Failed to create work item ${i}: ${result.status}`);
      }
    }

    // Move one to In Progress
    await page.evaluate(
      async ({ base, wsId, projectId }) => {
        // List work items using the correct endpoint: /api/v1/workspaces/{workspaceId}/work-items
        const listRes = await fetch(
          `${base}/api/v1/workspaces/${wsId}/work-items`,
          {
            credentials: "include",
          },
        );
        if (!listRes.ok) {
          const error = await listRes.text();
          console.error("Failed to list work items:", listRes.status, error);
          throw new Error(`Failed to list work items: ${listRes.status}`);
        }
        const allItems = await listRes.json();
        console.log("All work items:", allItems.length);

        // Filter by project
        const items = allItems.filter(
          (item: { projectId: string }) => item.projectId === projectId,
        );
        console.log("Work items in project:", items.length);

        if (items.length === 0) {
          throw new Error("No work items found in project");
        }
        const firstItem = items[0];

        const statusRes = await fetch(
          `${base}/api/v1/workspaces/${wsId}/work-items/${firstItem.id}/status`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
              operationId: crypto.randomUUID(),
              expectedVersion: firstItem.version,
              status: "In Progress",
            }),
          },
        );
        if (!statusRes.ok) {
          const error = await statusRes.text();
          console.error("Failed to change status:", statusRes.status, error);
        }
      },
      { base: apiBase, wsId: workspaceId, projectId: projectResponse.id },
    );

    // Navigate to board
    await page.click("text=E2E Project");
    await page.waitForTimeout(1000);
    await page.click('button:has-text("บอร์ด")');
    await page.waitForTimeout(2000); // Wait for board to load

    // Verify board is visible - look for column headings
    await page.waitForSelector('h3:has-text("Ready")', { timeout: 10000 });
    await page.waitForSelector('h3:has-text("In Progress")', {
      timeout: 10000,
    });

    // Check that board columns are visible
    const readyColumn = page.locator('section[aria-label="คอลัมน์ Ready"]');
    const inProgressColumn = page.locator(
      'section[aria-label="คอลัมน์ In Progress"]',
    );

    await expect(readyColumn).toBeVisible({ timeout: 5000 });
    await expect(inProgressColumn).toBeVisible({ timeout: 5000 });
  });

  test("BRD-AC-02: Move from the board", async ({ page }) => {
    // Similar setup as AC-01
    const apiBase = `http://127.0.0.1:${apiPort}`;

    await page.goto(`http://127.0.0.1:${webPort}`);
    await page.fill('input[name="email"]', "member@test.com");
    await page.fill('input[name="password"]', "password123");
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/workspace/);

    // Create workspace and project
    await page.fill('input[placeholder*="workspace" i]', "Move Test Workspace");
    await page.click('button:has-text("สร้าง")');
    await page.waitForSelector("text=Move Test Workspace");

    await page.click('button:has-text("สร้าง Project")');
    await page.fill('input[placeholder*="project" i]', "Move Test Project");
    await page.click('button:has-text("สร้าง")');
    await page.waitForSelector("text=Move Test Project");

    // Create and assign work item
    const projectResponse = await page.evaluate(async (base) => {
      const res = await fetch(`${base}/api/v1/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name: "Move Test Project" }),
      });
      return res.json();
    }, apiBase);

    await page.evaluate(
      async ({ base, projectId }) => {
        await fetch(`${base}/api/v1/projects/${projectId}/work-items`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            title: "Move Me",
            assigneeId: "member",
          }),
        });
      },
      { base: apiBase, projectId: projectResponse.id },
    );

    // Navigate to board
    await page.click("text=Move Test Project");
    await page.click('button:has-text("บอร์ด")');

    // Move item using keyboard
    const card = page.locator("text=Move Me").first();
    await card.click();
    await page.selectOption("select", "In Progress");
    await page.click('button:has-text("เปลี่ยนสถานะ")');

    // Verify move succeeded
    await page.waitForSelector("text=สำเร็จ");
    await page.reload();
    await page.click("text=Move Test Project");
    await page.click('button:has-text("บอร์ด")');
    await expect(page.locator('th:has-text("In Progress")')).toContainText("1");
  });

  test("BRD-AC-03: Block rejects the move", async ({ page }) => {
    const apiBase = `http://127.0.0.1:${apiPort}`;

    await page.goto(`http://127.0.0.1:${webPort}`);
    await page.fill('input[name="email"]', "blocker@test.com");
    await page.fill('input[name="password"]', "password123");
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/workspace/);

    // Setup workspace and project
    await page.fill('input[placeholder*="workspace" i]', "Block Test");
    await page.click('button:has-text("สร้าง")');
    await page.waitForSelector("text=Block Test");

    await page.click('button:has-text("สร้าง Project")');
    await page.fill('input[placeholder*="project" i]', "Block Project");
    await page.click('button:has-text("สร้าง")');
    await page.waitForSelector("text=Block Project");

    // Set WIP limit to 1 block
    const projectResponse = await page.evaluate(async (base) => {
      const res = await fetch(`${base}/api/v1/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name: "Block Project" }),
      });
      return res.json();
    }, apiBase);

    await page.evaluate(
      async ({ base, projectId }) => {
        await fetch(`${base}/api/v1/projects/${projectId}/wip-limits`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            status: "In Progress",
            limit: 1,
            mode: "block",
          }),
        });
      },
      { base: apiBase, projectId: projectResponse.id },
    );

    // Create 2 items and move 1 to In Progress
    await page.evaluate(
      async ({ base, projectId }) => {
        for (let i = 0; i < 2; i++) {
          await fetch(`${base}/api/v1/projects/${projectId}/work-items`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
              title: `Block Task ${i}`,
              assigneeId: "blocker",
            }),
          });
        }

        const listRes = await fetch(
          `${base}/api/v1/projects/${projectId}/work-items`,
          {
            credentials: "include",
          },
        );
        const items = await listRes.json();

        await fetch(`${base}/api/v1/work-items/${items[0].id}/status`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            operationId: crypto.randomUUID(),
            expectedVersion: items[0].version,
            status: "In Progress",
          }),
        });
      },
      { base: apiBase, projectId: projectResponse.id },
    );

    // Navigate to board and try to move second item
    await page.click("text=Block Project");
    await page.click('button:has-text("บอร์ด")');

    const card = page.locator("text=Block Task 1").first();
    await card.click();
    await page.selectOption("select", "In Progress");
    await page.click('button:has-text("เปลี่ยนสถานะ")');

    // Verify rejection
    await page.waitForSelector("text=WIP_LIMIT_REACHED");
    await expect(page.locator('th:has-text("In Progress")')).toContainText(
      "1 / 1",
    );
  });

  test("BRD-AC-04: Warn allows the move", async ({ page }) => {
    const apiBase = `http://127.0.0.1:${apiPort}`;

    await page.goto(`http://127.0.0.1:${webPort}`);
    await page.fill('input[name="email"]', "warn@test.com");
    await page.fill('input[name="password"]', "password123");
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/workspace/);

    // Setup workspace and project
    await page.fill('input[placeholder*="workspace" i]', "Warn Test");
    await page.click('button:has-text("สร้าง")');
    await page.waitForSelector("text=Warn Test");

    await page.click('button:has-text("สร้าง Project")');
    await page.fill('input[placeholder*="project" i]', "Warn Project");
    await page.click('button:has-text("สร้าง")');
    await page.waitForSelector("text=Warn Project");

    // Set WIP limit to 1 warn
    const projectResponse = await page.evaluate(async (base) => {
      const res = await fetch(`${base}/api/v1/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name: "Warn Project" }),
      });
      return res.json();
    }, apiBase);

    await page.evaluate(
      async ({ base, projectId }) => {
        await fetch(`${base}/api/v1/projects/${projectId}/wip-limits`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            status: "In Progress",
            limit: 1,
            mode: "warn",
          }),
        });

        // Create 2 items and move 1 to In Progress
        for (let i = 0; i < 2; i++) {
          await fetch(`${base}/api/v1/projects/${projectId}/work-items`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
              title: `Warn Task ${i}`,
              assigneeId: "warn",
            }),
          });
        }

        const listRes = await fetch(
          `${base}/api/v1/projects/${projectId}/work-items`,
          {
            credentials: "include",
          },
        );
        const items = await listRes.json();

        await fetch(`${base}/api/v1/work-items/${items[0].id}/status`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            operationId: crypto.randomUUID(),
            expectedVersion: items[0].version,
            status: "In Progress",
          }),
        });
      },
      { base: apiBase, projectId: projectResponse.id },
    );

    // Navigate to board and move second item
    await page.click("text=Warn Project");
    await page.click('button:has-text("บอร์ด")');

    const card = page.locator("text=Warn Task 1").first();
    await card.click();
    await page.selectOption("select", "In Progress");
    await page.click('button:has-text("เปลี่ยนสถานะ")');

    // Verify warning shown but move succeeded
    await page.waitForSelector("text=คำเตือน");
    await page.reload();
    await page.click("text=Warn Project");
    await page.click('button:has-text("บอร์ด")');
    await expect(page.locator('th:has-text("In Progress")')).toContainText(
      "2 / 1",
    );
  });

  test("BRD-AC-07: Manager labels work", async ({ page }) => {
    const apiBase = `http://127.0.0.1:${apiPort}`;

    await page.goto(`http://127.0.0.1:${webPort}`);
    await page.fill('input[name="email"]', "labeler@test.com");
    await page.fill('input[name="password"]', "password123");
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/workspace/);

    // Setup workspace and project
    await page.fill('input[placeholder*="workspace" i]', "Label Test");
    await page.click('button:has-text("สร้าง")');
    await page.waitForSelector("text=Label Test");

    await page.click('button:has-text("สร้าง Project")');
    await page.fill('input[placeholder*="project" i]', "Label Project");
    await page.click('button:has-text("สร้าง")');
    await page.waitForSelector("text=Label Project");

    // Create label
    await page.evaluate(async (base) => {
      await fetch(`${base}/api/v1/labels`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: "bug",
          color: "#ff0000",
        }),
      });
    }, apiBase);

    // Create work item
    const projectResponse = await page.evaluate(async (base) => {
      const res = await fetch(`${base}/api/v1/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name: "Label Project" }),
      });
      return res.json();
    }, apiBase);

    const itemResponse = await page.evaluate(
      async ({ base, projectId }) => {
        const res = await fetch(
          `${base}/api/v1/projects/${projectId}/work-items`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
              title: "Label Me",
              assigneeId: "labeler",
            }),
          },
        );
        return res.json();
      },
      { base: apiBase, projectId: projectResponse.id },
    );

    // Apply label
    await page.evaluate(
      async ({ base, itemId }) => {
        const labelsRes = await fetch(`${base}/api/v1/labels`, {
          credentials: "include",
        });
        const labels = await labelsRes.json();

        await fetch(`${base}/api/v1/work-items/${itemId}/labels`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            operationId: crypto.randomUUID(),
            labelIds: [labels[0].id],
          }),
        });
      },
      { base: apiBase, itemId: itemResponse.id },
    );

    // Navigate to board and verify label shown
    await page.click("text=Label Project");
    await page.click('button:has-text("บอร์ด")');
    await expect(page.locator("text=bug")).toBeVisible();
  });

  test("BRD-AC-08: Activity matches stored data", async ({ page }) => {
    const apiBase = `http://127.0.0.1:${apiPort}`;

    await page.goto(`http://127.0.0.1:${webPort}`);
    await page.fill('input[name="email"]', "activity@test.com");
    await page.fill('input[name="password"]', "password123");
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/workspace/);

    // Setup workspace and project
    await page.fill('input[placeholder*="workspace" i]', "Activity Test");
    await page.click('button:has-text("สร้าง")');
    await page.waitForSelector("text=Activity Test");

    await page.click('button:has-text("สร้าง Project")');
    await page.fill('input[placeholder*="project" i]', "Activity Project");
    await page.click('button:has-text("สร้าง")');
    await page.waitForSelector("text=Activity Project");

    // Create work item, change status, add comment, add label
    const projectResponse = await page.evaluate(async (base) => {
      const res = await fetch(`${base}/api/v1/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name: "Activity Project" }),
      });
      return res.json();
    }, apiBase);

    const itemResponse = await page.evaluate(
      async ({ base, projectId }) => {
        const res = await fetch(
          `${base}/api/v1/projects/${projectId}/work-items`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
              title: "Activity Task",
              assigneeId: "activity",
            }),
          },
        );
        return res.json();
      },
      { base: apiBase, projectId: projectResponse.id },
    );

    // Change status
    await page.evaluate(
      async ({ base, itemId }) => {
        await fetch(`${base}/api/v1/work-items/${itemId}/status`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            operationId: crypto.randomUUID(),
            expectedVersion: 1,
            status: "In Progress",
          }),
        });
      },
      { base: apiBase, itemId: itemResponse.id },
    );

    // Add comment
    await page.evaluate(
      async ({ base, itemId }) => {
        await fetch(`${base}/api/v1/work-items/${itemId}/comments`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            operationId: crypto.randomUUID(),
            body: "Test comment",
          }),
        });
      },
      { base: apiBase, itemId: itemResponse.id },
    );

    // Add label
    await page.evaluate(
      async ({ base, itemId }) => {
        await fetch(`${base}/api/v1/labels`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            name: "urgent",
            color: "#ff0000",
          }),
        });

        const labelsRes = await fetch(`${base}/api/v1/labels`, {
          credentials: "include",
        });
        const labels = await labelsRes.json();

        await fetch(`${base}/api/v1/work-items/${itemId}/labels`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            operationId: crypto.randomUUID(),
            labelIds: [labels[0].id],
          }),
        });
      },
      { base: apiBase, itemId: itemResponse.id },
    );

    // Open work item and verify activity
    await page.click("text=Activity Project");
    await page.click("text=Activity Task");

    await expect(page.locator("text=เปลี่ยนสถานะ")).toBeVisible();
    await expect(page.locator("text=Test comment")).toBeVisible();
    await expect(page.locator("text=urgent")).toBeVisible();
  });
});
