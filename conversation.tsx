import React, {
  useState,
  useEffect,
  useContext,
  createContext,
  useRef,
} from "react";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { api, post } from "./client";
export { api };
type Message = { role: "assistant" | "user"; content: string; error?: boolean };
const first: Message[] = [
  { role: "assistant", content: "How can I assist you today?" },
];
const Chat = createContext<{
  items: Message[];
  busy: boolean;
  send: (
    q: string,
    voice?: boolean,
    signal?: AbortSignal,
  ) => Promise<string | undefined>;
  clear: () => void;
}>({ items: first, busy: false, send: async () => undefined, clear: () => {} });
export const useChat = () => useContext(Chat);
const key = api ? "luma.live.1" : "luma.history.1";
export const suggestions = [
  "🎵 Low fidelity Beats",
  "🎧 Nature & Ambient Sounds",
  "🔥 Motivational & Classical",
];
function sample(q: string) {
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
  const router = useRouter();
  const [items, set] = useState(first),
    [ready, init] = useState(false),
    [busy, wait] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(key)
      .then((s) => {
        if (s) {
          const list = JSON.parse(s);
          if (Array.isArray(list) && list.length) set(list);
        }
      })
      .catch(console.warn)
      .finally(() => init(true));
  }, []);
  useEffect(() => {
    if (ready)
      AsyncStorage.setItem(key, JSON.stringify(items)).catch(console.warn);
  }, [ready, items]);
  function clear() {
    pending.current?.abort();
    pending.current = null;
    wait(false);
    set(first);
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
      if (api) {
        const messages = list
          .filter(
            (m) =>
              !m.error &&
              !(m.role === "assistant" && m.content === first[0].content),
          )
          .slice(-16);
        while (messages[0]?.role === "assistant") messages.shift();
        const data = await post("/chat", { messages, voice }, task.signal);
        if (!data.text?.trim()) throw Error("No reply received.");
        answer = data.text;
      } else {
        await new Promise((r) => setTimeout(r, 450));
        answer = sample(q);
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
      set([...list, { role: "assistant", content: answer }]);
      return answer;
    }
  }
  return ready ? (
    <Chat.Provider value={{ items, busy, send, clear }}>
      {children}
    </Chat.Provider>
  ) : null;
}
