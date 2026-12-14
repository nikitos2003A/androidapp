import { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";
import {
  scrypt,
  randomBytes,
  randomUUID,
  createHash,
  timingSafeEqual,
} from "node:crypto";
const derive = promisify(scrypt);
const digest = (value) => createHash("sha256").update(value).digest("hex");
const validName = (name) =>
  typeof name === "string" && name.trim().length > 0 && name.length <= 32;
export function accounts(path) {
  const db = new DatabaseSync(path);
  db.exec(`CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE,name TEXT,salt TEXT,password BLOB);
 CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,owner TEXT REFERENCES users(id),expires INTEGER);`);
  db.exec(
    "CREATE TABLE IF NOT EXISTS usage_daily(day TEXT,kind TEXT,calls INTEGER NOT NULL,PRIMARY KEY(day,kind))",
  );
  // A single atomic counter caps requests across all accounts, even after restart.
  const increment =
    db.prepare(`INSERT INTO usage_daily(day,kind,calls) VALUES(?,?,1)
    ON CONFLICT(day,kind) DO UPDATE SET calls=calls+1 WHERE calls<?`);
  function reserve(kind, limit) {
    if (!Number.isSafeInteger(limit) || limit < 1) return false;
    return (
      increment.run(new Date().toISOString().slice(0, 10), kind, limit)
        .changes === 1
    );
  }
  const limits = new Map();
  function lookup(req) {
    const raw = req.headers.authorization;
    if (!raw?.startsWith("Bearer ")) return;
    return db
      .prepare(
        "SELECT id,email,name FROM users JOIN sessions ON owner=id WHERE hash=? AND expires>?",
      )
      .get(digest(raw.slice(7)), Date.now());
  }
  async function handle(req, input, reply) {
    const user = lookup(req);
    if (req.url === "/register" || req.url === "/login") {
      const { email, password, name } = input || {};
      if (
        typeof email !== "string" ||
        email.length > 254 ||
        !/^\S+@\S+\.\S+$/.test(email) ||
        typeof password !== "string" ||
        password.length < 8 ||
        password.length > 128
      )
        return reply(400);
      const address = req.socket.remoteAddress;
      const now = Date.now();
      for (const [key, value] of limits)
        if (value.until <= now) limits.delete(key);
      const limit = limits.get(address) || { count: 0, until: now + 60000 };
      limits.set(address, limit);
      if (++limit.count > 15) return reply(429);
      const key = email.toLowerCase();
      const registering = req.url === "/register";
      if (registering && !validName(name)) return reply(400);
      const row = db.prepare("SELECT * FROM users WHERE email=?").get(key);
      const salt =
        registering || !row ? randomBytes(16).toString("hex") : row.salt;
      const hash = await derive(password, salt, 64);
      let id = row?.id;
      if (registering) {
        id = randomUUID();
        if (
          !db
            .prepare("INSERT OR IGNORE INTO users VALUES(?,?,?,?,?)")
            .run(id, key, name.trim(), salt, hash).changes
        )
          return reply(409);
      } else if (!row || !timingSafeEqual(hash, row.password))
        return reply(401);
      const session = randomBytes(32).toString("hex");
      db.prepare("DELETE FROM sessions WHERE expires<=?").run(now);
      db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
        digest(session),
        id,
        now + 30 * 86400000,
      );
      return reply(200, {
        session,
        user: { id, email: key, name: registering ? name.trim() : row.name },
      });
    }
    if (!user) return reply(401);
    if (req.url === "/logout") {
      db.prepare("DELETE FROM sessions WHERE hash=?").run(
        digest(req.headers.authorization.slice(7)),
      );
      return reply(200);
    }
    if (input?.name !== undefined) {
      if (!validName(input.name)) return reply(400);
      user.name = input.name.trim();
      db.prepare("UPDATE users SET name=? WHERE id=?").run(user.name, user.id);
    }
    reply(200, { user });
  }
  return { handle, lookup, reserve, close: () => db.close() };
}
