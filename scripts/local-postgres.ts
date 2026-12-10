/**
 * Docker が無い環境向け: npm パッケージ embedded-postgres でローカル PostgreSQL を起動する。
 * 接続先は .env.example と同じ postgres://koji:koji@localhost:5432/koji
 */
import EmbeddedPostgres from "embedded-postgres";
import fs from "node:fs";
import path from "node:path";

const dir = path.resolve(".pgdata");
const pg = new EmbeddedPostgres({ databaseDir: dir, user: "koji", password: "koji", port: 5432, persistent: true });

async function main() {
  const fresh = !fs.existsSync(path.join(dir, "PG_VERSION"));
  if (fresh) await pg.initialise();
  await pg.start();
  if (fresh) await pg.createDatabase("koji");
  console.log("PostgreSQL started: postgres://koji:koji@localhost:5432/koji  (Ctrl+C で停止)");
  const stop = async () => { await pg.stop(); process.exit(0); };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}
main().catch((e) => { console.error(e); process.exit(1); });
