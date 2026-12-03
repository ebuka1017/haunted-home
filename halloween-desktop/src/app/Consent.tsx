import { useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Art, type ArtName } from "@/components/art";
import { Button } from "@/components/ui";
import { useApp } from "@/stores/app";

/**
 * First-run onboarding, shown before any overlay or global shortcut is created. Each
 * intrusive capability gets its own screen so the disclosures are read, not skimmed.
 * Nothing intrusive runs until the final screen is accepted.
 */
export default function Consent() {
  const { settings, setConsent } = useApp();
  const shortcut = (settings?.killShortcut ?? "Ctrl+Shift+K").replace("CommandOrControl", "Ctrl");

  const screens: { art: ArtName; title: string; body: JSX.Element }[] = [
    {
      art: "pumpkin",
      title: "Welcome to Halloween Desktop",
      body: (
        <p>
          This app turns your desktop into a haunted house. Creatures crawl across your screen, blood drips, and the occasional scare jumps out. You hunt them with a hotkey. Here is exactly what it does before
          anything turns on.
        </p>
      ),
    },
    {
      art: "ghost",
      title: "A see-through overlay",
      body: (
        <>
          <p>Creatures and effects are drawn on a transparent layer over your apps.</p>
          <ul className="mt-3 space-y-2">
            <Point>You can still click, type and drag straight through it — it never steals focus.</Point>
            <Point>It hides itself while a fullscreen app is running and while your PC is locked.</Point>
            <Point>Exclusive-fullscreen games will cover it. That is expected.</Point>
          </ul>
        </>
      ),
    },
    {
      art: "skull",
      title: "One global shortcut",
      body: (
        <>
          <p>
            A single shortcut — <kbd className="rounded bg-neutral-800 px-1.5 py-0.5 text-sm text-bone">{shortcut}</kbd> — works from any app.
          </p>
          <ul className="mt-3 space-y-2">
            <Point>It does one thing: fire your weapon at the creature under the mouse cursor.</Point>
            <Point>The app never records or reads your keystrokes. You can change or disable it in Settings.</Point>
          </ul>
        </>
      ),
    },
    {
      art: "haunted-house",
      title: "Everything stays on this PC",
      body: (
        <>
          <p>Your kill stats and settings live in a local database on this computer.</p>
          <ul className="mt-3 space-y-2">
            <Point>No account, no sign-in, no network connections.</Point>
            <Point>Nothing is ever uploaded or shared.</Point>
          </ul>
        </>
      ),
    },
    {
      art: "bat",
      title: "Scares, done safely",
      body: (
        <>
          <p>Some effects appear suddenly and can be dark or loud. Your comfort and safety come first:</p>
          <ul className="mt-3 space-y-2">
            <Point>Nothing ever flashes more than three times per second.</Point>
            <Point>Reduced-motion and mute switches are in Settings; quiet hours let it rest overnight.</Point>
            <Point>Pause or hide everything instantly from the tray icon at any time.</Point>
          </ul>
        </>
      ),
    },
  ];

  const [step, setStep] = useState(0);
  const [agree, setAgree] = useState(false);
  const isLast = step === screens.length;
  const total = screens.length + 1;

  return (
    <div className="flex min-h-screen items-center justify-center bg-hex p-6">
      <div className="flex min-h-[26rem] w-full max-w-xl flex-col rounded-2xl border border-neutral-800 bg-neutral-900 p-8">
        <div className="mb-6 text-xs font-semibold uppercase tracking-widest text-pumpkin">
          <span className="text-neutral-300">Halloween</span> Desktop
        </div>

        <div className="flex-1">
          {!isLast ? (
            <Screen art={screens[step].art} title={screens[step].title}>
              {screens[step].body}
            </Screen>
          ) : (
            <Screen art="candy-corn" title="Ready when you are">
              <p>Turn on the overlay and the global shortcut. You can withdraw this at any time in Settings — it removes the overlay and unregisters the shortcut.</p>
              <label className="mt-5 flex items-start gap-3 rounded-lg border border-neutral-700 bg-neutral-950/60 p-3 text-sm text-neutral-200">
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-orange-500" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                I understand what the app does and want to start.
              </label>
            </Screen>
          )}
        </div>

        {/* Progress dots */}
        <div className="mt-6 flex items-center justify-center gap-1.5">
          {Array.from({ length: total }).map((_, i) => (
            <span key={i} className={`h-1.5 rounded-full transition-all ${i === step ? "w-6 bg-pumpkin" : "w-1.5 bg-neutral-700"}`} />
          ))}
        </div>

        <div className="mt-6 flex items-center justify-between">
          <Button variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
            <ArrowLeft className="h-4 w-4" /> Back
          </Button>
          {!isLast ? (
            <Button onClick={() => setStep((s) => s + 1)}>
              Next <ArrowRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button disabled={!agree} onClick={() => void setConsent(true, false)}>
              Start the haunting
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function Screen({ art, title, children }: { art: ArtName; title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-3 flex justify-center">
        <Art name={art} size={120} alt="" />
      </div>
      <h1 className="text-center text-2xl font-bold tracking-tight">{title}</h1>
      <div className="mt-3 text-sm leading-relaxed text-neutral-300">{children}</div>
    </div>
  );
}

function Point({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex gap-2">
      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-pumpkin" />
      <span>{children}</span>
    </li>
  );
}
