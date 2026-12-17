CREATE TABLE studio_users (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE studio_packages (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  credits INTEGER NOT NULL CHECK(credits BETWEEN 1 AND 100000),
  price INTEGER NOT NULL CHECK(price BETWEEN 1 AND 10000000),
  active INTEGER NOT NULL CHECK(active IN (0,1))
);
--> statement-breakpoint
CREATE TABLE studio_payments (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES studio_users(id),
  package_id TEXT NOT NULL REFERENCES studio_packages(id),
  title TEXT NOT NULL,
  credits INTEGER NOT NULL,
  price INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  created_at INTEGER NOT NULL,
  decided_at INTEGER,
  decided_by TEXT REFERENCES studio_users(id),
  request_key TEXT,
  UNIQUE(user_id,request_key)
);
--> statement-breakpoint
CREATE UNIQUE INDEX studio_single_pending ON studio_payments(user_id,package_id) WHERE status='pending';
--> statement-breakpoint
CREATE INDEX studio_payment_time ON studio_payments(user_id,created_at);
--> statement-breakpoint
CREATE TABLE studio_ledger (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES studio_users(id),
  amount INTEGER NOT NULL CHECK(amount BETWEEN -100000 AND 100000),
  kind TEXT NOT NULL CHECK(kind IN ('welcome','payment','adjustment','generation','refund')),
  state TEXT NOT NULL DEFAULT 'settled' CHECK(state IN ('held','settled','refunded')),
  actor TEXT REFERENCES studio_users(id),
  request_key TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE(actor,request_key)
);
--> statement-breakpoint
CREATE INDEX studio_ledger_user_time ON studio_ledger(user_id,created_at);
