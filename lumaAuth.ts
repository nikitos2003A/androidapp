type AuthProblem = { code?: string; status?: number; name?: string };
type SignIn = (input: { email: string; password: string }) => Promise<{
  data: { session: { access_token: string } | null };
  error: AuthProblem | null;
}>;

type AccessProblem = "session" | "membership" | "permission" | "unavailable" | "conflict";
export class LumaAccessError extends Error {
  readonly kind: AccessProblem;
  readonly reason?: string;
  constructor(kind: AccessProblem, message: string, reason?: string) {
    super(message);
    this.name = "LumaAccessError";
    this.kind = kind;
    this.reason = reason;
  }
}

export function authMessage(error: AuthProblem) {
  if (error.code === "email_not_confirmed") return "Подтвердите email и войдите снова.";
  if (error.code === "user_banned") return "Вход в этот аккаунт приостановлен. Обратитесь к администратору.";
  if (error.status === 429 || error.code === "over_request_rate_limit")
    return "Слишком много попыток. Подождите и повторите вход.";
  if (error.code === "invalid_credentials" || error.code === "invalid_grant")
    return "Supabase не принял email или пароль. Используйте данные общего аккаунта Luma / Vizum.";
  if (error.status === 0 || (error.status ?? 0) >= 500 || error.name === "AuthRetryableFetchError")
    return "Сервис входа недоступен. Проверьте интернет и повторите попытку.";
  return "Не удалось подтвердить данные для входа. Проверьте email и пароль.";
}

// Only normalize the email. Passwords may legitimately contain surrounding spaces.
export async function signInLuma(signIn: SignIn, email: string, password: string) {
  const { data, error } = await signIn({ email: email.trim().toLowerCase(), password });
  if (error) return { ok: false as const, message: authMessage(error) };
  const token = data.session?.access_token;
  return token
    ? { ok: true as const, token }
    : { ok: false as const, message: "Supabase не выдал сессию. Войдите заново." };
}

export function profileError(action: string, status: number, reason?: string) {
  if (status === 401)
    return new LumaAccessError("session", "Сессия истекла или не принята сервером. Войдите заново.");
  if (status === 403 && action === "me")
    return new LumaAccessError("membership", "Email и пароль приняты, но аккаунт не подключён к Luma Studio. Администратор может добавить его через «Пользователи → Подключить».");
  if (status === 403)
    return new LumaAccessError("permission", "Для этого действия нужен доступ администратора Luma.");
  if (reason === "stale")
    return new LumaAccessError("conflict", "Остаток изменился. Обновите список и повторите.", reason);
  if (reason === "create")
    return new LumaAccessError("conflict", "Не удалось создать аккаунт. Если он уже есть в Luma / Vizum, выберите «Подключить».", reason);
  if (reason === "enroll")
    return new LumaAccessError("conflict", action === "create"
      ? "Не удалось подключить аккаунт к Luma. Если он уже создан, используйте «Подключить»."
      : "Аккаунт не найден, email не подтверждён или аккаунт уже подключён.", reason);
  return new LumaAccessError("unavailable", action === "me"
    ? "Не удалось проверить доступ к Luma. Попробуйте ещё раз."
    : "Не удалось выполнить запрос. Попробуйте ещё раз.");
}
