import { useAccount } from "./account";
import React, {
  useState,
  useEffect,
  useContext,
  createContext,
  useRef,
} from "react";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { db, post } from "./client";
type Message = { role: "assistant" | "user"; content: string; error?: boolean };
const first: Message[] = [
  { role: "assistant", content: "How can I assist you today?" },
];
const Chat = createContext<{
  items: Message[];
  busy: boolean;
  syncError: boolean;
  send: (
    q: string,
    voice?: boolean,
    signal?: AbortSignal,
  ) => Promise<string | undefined>;
  clear: () => void;
}>({
  items: first,
  syncError: false,
  busy: false,
  send: async () => undefined,
  clear: () => {},
});
export const useChat = () => useContext(Chat);

export const suggestions = [
  "🎵 Low fidelity Beats",
  "🎧 Nature & Ambient Sounds",
  "🔥 Motivational & Classical",
];
function sample(q: string, ru: boolean) {
  if (ru) {
    if (/природ/i.test(q))
      return "Попробуйте послушать шум дождя или морского прибоя.";
    if (/классик/i.test(q)) return "Начните с «Лунного света» Дебюсси.";
    if (/лоу-фай/i.test(q))
      return "Попробуйте спокойную инструментальную музыку Nujabes.";
    if (/музык/i.test(q))
      return "Что вам ближе — лоу-фай, звуки природы или классика?";
    if (/йог/i.test(q))
      return "Начните с позы горы и нескольких спокойных вдохов.";
    if (/путешеств/i.test(q))
      return "Для логотипа попробуйте бумажный самолёт на фоне закатного солнца.";
    if (/книг/i.test(q))
      return "Попробуйте «Маленького принца» Антуана де Сент-Экзюпери.";
    if (/сказк/i.test(q))
      return "Каждый вечер лисёнок протирал луну. Однажды она отблагодарила его и осветила путь домой.";
    return "Это деморежим. Выберите тему на главном экране или подключите сервер в профиле.";
  }
  if (/nature|ambient/i.test(q))
    return "Try soft rain, distant waves and a quiet forest soundscape. Set a timer for 25 minutes.";
  if (/classical/i.test(q))
    return "Try Debussy’s Clair de lune, then Satie’s Gymnopédie No. 1.";
  if (/beats/i.test(q))
    return "Start with a slow instrumental hip-hop mix at 75 BPM. Try Nujabes or J Dilla.";
  if (/music|playlist/i.test(q)) return "Which sound would help you focus?";
  if (/yoga/i.test(q))
    return "Try a gentle sequence of mountain pose, cat–cow and child’s pose. Take three slow breaths in each position.";
  if (/travel/i.test(q))
    return "A paper plane crossing a rising sun could form the letter A. Pair deep navy with warm apricot.";
  if (/novels/i.test(q))
    return "Try The Little Prince by Antoine de Saint-Exupéry or A Wizard of Earthsea by Ursula K. Le Guin.";
  if (/image|illustrations/i.test(q))
    return "Illustration idea — a tiny sailboat floating through a sea of stars, painted in teal and gold gouache.";
  if (/stories/i.test(q))
    return "Every night a little fox polished the moon. One cloudy evening, the moon returned the favor and lit the path home.";
  return "This is a demo. Try a topic like yoga, music or novels for a sample answer.";
}
export function Conversation({ children }: React.PropsWithChildren) {
  const { prefs, user, live } = useAccount();
  const key = user
    ? "luma.account." + encodeURIComponent(prefs.address) + "." + user.id
    : "luma.history.1";
  const router = useRouter();
  const [items, set] = useState(first),
    [ready, init] = useState(false),
    [busy, wait] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const [syncError, fail] = useState(false);
  const version = useRef(0);
  const queue = useRef(Promise.resolve());
  function save(messages: Message[], force = false) {
    if (!user || (!prefs.history && !force)) return;
    const id = user.id;
    ++version.current;
    queue.current = queue.current
      .then(async () => {
        const { error } = await db
          .from("luma_dialogs")
          .upsert({ user_id: id, messages: messages.slice(-80) });
        fail(!!error);
      })
      .catch(() => fail(true));
  }
  useEffect(() => {
    let alive = true;
    let loaded = false;
    async function read() {
      const v = version.current;
      try {
        if (!prefs.history) return;
        if (user) {
          const { data, error } = await db
            .from("luma_dialogs")
            .select("messages")
            .eq("user_id", user.id)
            .maybeSingle();
          if (error) throw error;
          if (alive && v === version.current && !pending.current) {
            const list = data?.messages;
            if (!loaded || list)
              set(Array.isArray(list) && list.length ? list : first);
            fail(false);
          }
        } else if (!loaded) {
          const raw = await AsyncStorage.getItem(key);
          if (raw && alive) set(JSON.parse(raw));
        }
      } catch {
        if (alive) fail(true);
      } finally {
        if (alive) {
          loaded = true;
          init(true);
        }
      }
    }
    void read();
    const channel =
      user && prefs.history
        ? db
            .channel("chat-" + user.id)
            .on(
              "postgres_changes",
              {
                event: "*",
                schema: "public",
                table: "luma_dialogs",
                filter: "user_id=eq." + user.id,
              },
              () => void read(),
            )
            .subscribe((state) => {
              if (state === "SUBSCRIBED") void read();
            })
        : null;
    return () => {
      alive = false;
      if (channel) void db.removeChannel(channel);
    };
  }, [key, prefs.history]);
  useEffect(() => {
    if (user) return;
    if (!prefs.history) {
      void AsyncStorage.removeItem(key);
      return;
    }
    if (ready) void AsyncStorage.setItem(key, JSON.stringify(items));
  }, [ready, items, prefs.history]);
  useEffect(
    () => () => {
      pending.current?.abort();
      pending.current = null;
    },
    [],
  );
  function clear() {
    pending.current?.abort();
    pending.current = null;
    wait(false);
    set(first);
    save([], true);
  }
  async function send(q: string, voice = false, signal?: AbortSignal) {
    if (signal?.aborted || pending.current || !q.trim()) return;
    const task = new AbortController();
    pending.current = task;
    const abort = () => task.abort();
    signal?.addEventListener("abort", abort);
    const list: Message[] = [...items.slice(-79), { role: "user", content: q }];
    set(list);
    wait(true);
    if (!voice) router.navigate("/chat");
    let answer = "";
    const timeout = setTimeout(() => task.abort(), 60000);
    try {
      if (live) {
        const messages = list
          .filter(
            (m) =>
              !m.error &&
              !(m.role === "assistant" && m.content === first[0].content),
          )
          .slice(-16);
        while (messages[0]?.role === "assistant") messages.shift();
        const data = await post(
          "/chat",
          { messages, voice, model: prefs.model },
          task.signal,
          (partial) => {
            if (pending.current === task)
              set([...list, { role: "assistant", content: partial }]);
          },
        );
        if (!data.text?.trim()) throw Error("No reply received.");
        answer = data.text;
      } else {
        await new Promise((r) => setTimeout(r, 450));
        answer = sample(q, prefs.ru);
      }
    } catch (e) {
      if (!signal?.aborted && pending.current === task) {
        set([
          ...list,
          {
            role: "assistant",
            content: e instanceof Error ? e.message : "Request failed.",
            error: true,
          },
        ]);
      }
      return;
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener("abort", abort);
      if (pending.current === task) {
        pending.current = null;
        wait(false);
      } else answer = "";
    }
    if (answer && !signal?.aborted) {
      const next: Message[] = [...list, { role: "assistant", content: answer }];
      set(next);
      save(next.filter((m) => !m.error));
      return answer;
    }
  }
  return ready ? (
    <Chat.Provider value={{ items, busy, send, clear, syncError }}>
      {children}
    </Chat.Provider>
  ) : null;
}
