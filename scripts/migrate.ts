import { runMigrations } from "../src/server/db/client";
runMigrations().then(() => { console.log("Migrations applied"); process.exit(0); }).catch((e) => { console.error(e); process.exit(1); });
