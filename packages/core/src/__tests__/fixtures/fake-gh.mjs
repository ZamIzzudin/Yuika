#!/usr/bin/env node
// Fixture D148: fake gh CLI untuk test/e2e. Menjawab:
//   gh --version                  → "gh version 2.0.0-test (fake)"
//   gh auth status                → exit 0 bila FAKE_GH_AUTH=ok; exit 1 bila "no";
//                                   tanpa FAKE_GH_AUTH: exit 0 bila file state login ada
//   gh auth login --with-token    → baca token stdin, tulis ke file FAKE_GH_STATE
import fs from "node:fs";

let buf = "";
process.stdin.on("data", (c) => (buf += c));

const args = process.argv.slice(2);

if (args.includes("--version")) {
  process.stdout.write("gh version 2.0.0-test (fake)\nhttps://github.com/cli/cli\n");
  process.exit(0);
}

if (args[0] === "auth" && args[1] === "login") {
  const state = process.env.FAKE_GH_STATE;
  process.stdin.on("end", () => {
    if (state) fs.writeFileSync(state, buf.trim());
    process.stdout.write("--with-token login ok\n");
    process.exit(0);
  });
  // bila stdin sudah tertutup sebelum listener terpasang, tunggu sebentar
  setTimeout(() => process.exit(0), 500);
} else if (args[0] === "auth" && args[1] === "status") {
  const mode = process.env.FAKE_GH_AUTH;
  if (mode === "ok") process.exit(0);
  if (mode === "no") {
    process.stderr.write("You are not logged into any GitHub hosts.\n");
    process.exit(1);
  }
  const state = process.env.FAKE_GH_STATE;
  if (state && fs.existsSync(state)) {
    process.stderr.write("github.com\n  Logged in to github.com account fake-user\n");
    process.exit(0);
  }
  process.stderr.write("You are not logged into any GitHub hosts.\n");
  process.exit(1);
} else {
  process.exit(0);
}
