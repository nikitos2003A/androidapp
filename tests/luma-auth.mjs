import { test } from "node:test";
import assert from "node:assert/strict";
import { authMessage, profileError, signInLuma } from "../lumaAuth.ts";

test("Login normalizes email, leaves the password byte-for-byte, and returns the fresh token", async () => {
  const mock = async (input) => {
    assert.deepEqual(input, { email: "studio@example.test", password: " pÄss word " });
    return { data: { session: { access_token: "mock-token" } }, error: null };
  };
  assert.deepEqual(await signInLuma(mock, " Studio@Example.Test ", " pÄss word "), { ok: true, token: "mock-token" });
});

test("An auth failure or missing session cannot unlock the studio", async () => {
  const reject = async () => ({ data: { session: null }, error: { code: "invalid_credentials", status: 400 } });
  assert.match((await signInLuma(reject, "a@example.test", "mock")).message, /не принял email или пароль/);
  const empty = async () => ({ data: { session: null }, error: null });
  assert.equal((await signInLuma(empty, "a@example.test", "mock")).ok, false);
});

test("Credential, rate limit, confirmation and network messages differ", () => {
  assert.match(authMessage({ code: "email_not_confirmed" }), /Подтвердите email/);
  assert.match(authMessage({ status: 429 }), /Слишком много попыток/);
  assert.match(authMessage({ name: "AuthRetryableFetchError" }), /недоступен/);
  assert.match(authMessage({ code: "user_banned" }), /приостановлен/);
});

test("Denied membership is not treated as a wrong password, or as admin permission", () => {
  assert.equal(profileError("me", 403).kind, "membership");
  assert.match(profileError("me", 403).message, /Email и пароль приняты/);
  assert.equal(profileError("list", 403).kind, "permission");
  assert.equal(profileError("me", 401).kind, "session");
  assert.equal(profileError("me", 503).kind, "unavailable");
});

test("An admin can recover partial creation through explicit enrollment", () => {
  assert.equal(profileError("create", 409, "enroll").reason, "enroll");
  assert.match(profileError("create", 409, "enroll").message, /используйте «Подключить»/);
  assert.match(profileError("create", 409, "create").message, /выберите «Подключить»/);
});
