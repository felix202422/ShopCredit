import { createApp } from "./app";
import { env } from "./config/env";
import { prisma } from "./config/prisma";

async function main(): Promise<void> {
  await prisma.$connect();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`ShopCredit API listening on http://127.0.0.1:${env.PORT}`);
    console.log(`Health check: http://127.0.0.1:${env.PORT}/api/v1/health`);
  });

  const shutdown = async (signal: string): Promise<void> => {
    console.log(`\n${signal} received, shutting down...`);
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
    // Force exit if connections refuse to close.
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err) => {
  console.error("Failed to start ShopCredit API:", err);
  process.exit(1);
});
