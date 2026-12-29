"use client";

import { useEffect, useState } from "react";
import { formatMoney, type Currency, type Money } from "@/lib/pricing/config";

/** Server renders "Namaste"; the visitor's own clock takes over on mount. */
export function Greeting() {
  const [text, setText] = useState("Namaste");
  useEffect(() => {
    const h = new Date().getHours();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- client-only fact
    setText(h >= 4 && h < 12 ? "Good morning" : h >= 12 && h < 17 ? "Good afternoon" : h >= 17 && h < 22 ? "Good evening" : "Can't sleep?");
  }, []);
  return <>{text}</>;
}

/** Visitors outside India see the dollar price they would actually pay. */
export function LocalPrice({ money }: { money: Money }) {
  const [currency, setCurrency] = useState<Currency>("INR");
  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- client-only fact
    if (tz && !/^Asia\/(Kolkata|Calcutta)$/.test(tz)) setCurrency("USD");
  }, []);
  return <>{formatMoney(money, currency)}</>;
}
