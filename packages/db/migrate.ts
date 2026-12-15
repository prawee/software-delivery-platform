import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString?.trim()) throw new Error("ต้องกำหนด DATABASE_URL");

const client = new Client({ connectionString });
await client.connect();
try {
  await migrate(drizzle(client), {
    migrationsFolder: fileURLToPath(new URL("./migrations/", import.meta.url)),
  });
} finally {
  await client.end();
}
