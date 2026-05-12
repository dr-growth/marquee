import { useEffect, useState } from "react";
import { Marquee } from "./components/Marquee";
import { FillerRows } from "./components/FillerRows";
import { subscribeToText, readInitialText } from "./lib/textBus";

export function App() {
  const [text, setText] = useState<string>(() => readInitialText());

  useEffect(() => {
    const unsub = subscribeToText(setText);
    return unsub;
  }, []);

  return (
    <div className="h-screen w-screen bg-black overflow-hidden relative flex items-center justify-center">
      <FillerRows />
      <Marquee text={text} />
    </div>
  );
}
