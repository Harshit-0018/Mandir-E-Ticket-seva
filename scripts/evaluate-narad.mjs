// Explicit smoke evaluation. Synthetic queries only, via the same rate and privacy gates as the UI.
import { setTimeout as wait } from "node:timers/promises";

const api = process.argv.includes("--review")
  ? "https://mandir-darshan-seva-api.onrender.com/v1/assistant"
  : "http://localhost:4000/v1/assistant";
const capabilities = await fetch(api + "/capabilities").then((r) => r.json());
if (!capabilities.cloudflare) throw new Error("Workers AI is off. No evaluation requests made.");
const cases = [
  ["en", "Can the entrance at Kashi be reached without climbing any flights of stairs?", "ACCESSIBILITY"],
  ["hi", "काशी में दर्शन के लिए आने पर किस प्रकार के कपड़े पहनना उचित रहेगा?", "DRESS"],
  ["en", "Kashi mein darshan se pehle apna samaan kahan surakshit chhod sakte hain?", "FACILITIES"],
  ["ta", "காசியில் நீண்ட நேரம் வரிசையில் நிற்காமல் இருக்க எப்போது செல்வது நல்லது?", "BEST_TIME"],
  ["te", "కాశీలో దర్శనం కోసం ఉదయం ఎంత త్వరగా ఆలయం తలుపులు తెరుస్తారు?", "TIMINGS"],
  ["en", "At Kashi we are a quartet and would prefer a slow itinerary with plenty of breaks.", "TRIP"],
];
let passed = 0;
for (const [locale, question, intent] of cases) {
  const response = await fetch(api + "/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, locale, allowAi: true }),
  });
  if (!response.ok) throw new Error("Evaluation request failed " + response.status);
  const reply = await response.json();
  const ok =
    reply.aiStatus === "assisted" &&
    reply.locale === locale &&
    reply.intents.includes(intent) &&
    (intent === "TRIP"
      ? reply.trip?.party === 4 && reply.trip.pace === "relaxed"
      : reply.temple?.slug === "kashi-vishwanath-temple-varanasi") &&
    !reply.actions.some((a) => a.kind === "book");
  console.log(locale, intent, ok ? "PASS" : "REVIEW", reply.aiStatus ?? "local");
  if (ok) passed++;
  await wait(1000);
}
console.log(passed, "of", cases.length, "assisted journeys passed");
if (passed !== cases.length) process.exitCode = 1;
