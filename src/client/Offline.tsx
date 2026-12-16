import { useEffect, useState } from "react";

// How long an offline player keeps the seat, counted down.
export function Offline({ remaining }: { remaining: number }) {
  const [seconds, setSeconds] = useState(Math.ceil(remaining / 1000));
  useEffect(() => {
    const end = Date.now() + remaining;
    const tick = () => setSeconds(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [remaining]);
  return <>не в сети · {seconds} с</>;
}
