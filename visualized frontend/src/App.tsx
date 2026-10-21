import { useCallback, useEffect, useState } from "react";
import Cinematic from "@/components/Cinematic";
import Landing from "@/components/Landing";
import Login from "@/components/Login";

type View = "intro" | "story" | "login";
const fromHash = (): View => (location.hash === "#login" ? "login" : location.hash ? "story" : "intro");

export default function App() {
  const [view, setView] = useState<View>(fromHash);

  const go = useCallback((next: View) => {
    history.pushState(null, "", next === "intro" ? location.pathname : `#${next}`);
    setView(next);
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const onPop = () => setView(fromHash());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const toStory = useCallback(() => go("story"), [go]);

  if (view === "intro") return <Cinematic onFinish={toStory} />;
  if (view === "login") return <Login onBack={toStory} />;
  return <Landing onLogin={() => go("login")} onReplay={() => go("intro")} />;
}
