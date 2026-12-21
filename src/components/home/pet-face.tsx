"use client";

import { useEffect, useRef, useState } from "react";
import { useA11y } from "@/components/a11y/a11y-menu";
import { PET_ACTION, skinFor, type PetMood, type PetSettings } from "@/lib/pet";
import { PIP_EVENT, type PipReaction } from "@/lib/pip-bus";

declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- React module augmentation requires a namespace
  namespace JSX {
    interface IntrinsicElements {
      "boop-face": React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        size?: string;
        color?: string;
        motion?: string;
        skin?: string;
      };
    }
  }
}

const FALLBACK: Record<PetMood, string> = { happy: "😊", ok: "🙂", hungry: "😋", caring: "🤗" };
type Face = HTMLElement & {
  play?: (a: string) => unknown;
  setPointerFollow?: (on: boolean) => unknown;
  startWaiting?: (o?: { variant?: "spin" | "wrap" | "wave" }) => unknown;
  stopWaiting?: () => unknown;
  input?: (on?: boolean) => unknown;
  setHeadRoundness?: (n: number) => unknown;
  setPressSqueeze?: (on: boolean) => unknown;
  setAntennaDrag?: (on: boolean) => unknown;
};

/**
 * The face is BoopFace (CX ArtLab, MIT): a client-only web component, loaded on demand (the lite build; the full one with its skin painters only once a skin is picked).
 * Until it is ready the box stays empty: no emoji underneath and no flat face before the skin, so a refresh never shows layers. The emoji is only for a failed load.
 */
export function PetFace({
  mood,
  pet,
  px,
}: {
  mood: PetMood;
  pet: Pick<PetSettings, "color" | "skin"> & { roundness?: number | null };
  px: number;
}) {
  const ref = useRef<Face>(null);
  const still = useA11y().prefs.stopMotion; // the menu's "Stop animations" (BoopFace already honors the OS setting under motion="auto")
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  // The face sets color as an SVG fill, so it needs a resolved color, not a CSS variable (only read on the client: the face never renders on the server).
  const [theme] = useState(() =>
    typeof document === "undefined"
      ? undefined
      : // The accent, not the button colour: buttons are flat black or white, and a white face hides its own eyes.
        getComputedStyle(document.documentElement).getPropertyValue("--accent-color").trim() ||
        getComputedStyle(document.documentElement).getPropertyValue("--primary").trim() ||
        undefined,
  );
  useEffect(() => {
    let live = true;
    (pet.skin ? import("boopface").then((m) => m.loadSkins()) : import("boopface/lite"))
      .then(() => customElements.whenDefined("boop-face"))
      .then(
        () => {
          if (live) setState("ready");
        },
        () => {
          if (live) setState("failed");
        },
      );
    return () => {
      live = false;
    };
  }, [pet.skin]);
  useEffect(() => {
    if (state !== "ready") return;
    const face = ref.current;
    face?.setPointerFollow?.(true); // eyes follow the pointer anywhere on the page (BoopFace listens on window)
    face?.setPressSqueeze?.(true); // press and hold its middle to squeeze it
    face?.setAntennaDrag?.(true); // pull its antenna: it springs back, a little cross
    if (pet.roundness != null) face?.setHeadRoundness?.(pet.roundness);
    void face?.play?.(PET_ACTION[mood]);
  }, [state, mood, pet.skin, pet.roundness]);
  // Reactions from anywhere in the app (lib/pip-bus): play one, then settle back into the money mood.
  useEffect(() => {
    if (state !== "ready") return;
    let settle: ReturnType<typeof setTimeout> | undefined;
    const back = (ms: number) => {
      clearTimeout(settle);
      settle = setTimeout(() => void ref.current?.play?.(PET_ACTION[mood]), ms);
    };
    const on = (e: Event) => {
      const r = (e as CustomEvent<PipReaction>).detail;
      const face = ref.current;
      if (!face) return;
      if (r.kind === "waiting") {
        if (r.on) {
          clearTimeout(settle);
          void face.startWaiting?.({ variant: "spin" });
        } else face.stopWaiting?.();
        return;
      }
      if (r.kind === "typing") {
        void face.input?.(r.on);
        if (!r.on) back(400);
        return;
      }
      void face.play?.(r.action);
      back(r.action === "bored" ? 6000 : 2600);
    };
    window.addEventListener(PIP_EVENT, on);
    return () => {
      clearTimeout(settle);
      window.removeEventListener(PIP_EVENT, on);
    };
  }, [state, mood]);
  const skin = pet.skin ? skinFor(pet.skin, pet.color || theme || "") : undefined;
  return (
    <span aria-hidden className="grid place-items-center" style={{ width: px, height: px }}>
      {state === "ready" ? (
        <boop-face
          key={skin}
          ref={ref}
          size={String(px)}
          color={pet.color || theme}
          skin={skin}
          motion={still ? "reduce" : "auto"}
          auto-sleep="0"
          wake-on="activity"
          press-squeeze="true"
          antenna-drag="true"
        />
      ) : state === "failed" ? (
        <span style={{ fontSize: px * 0.45 }}>{FALLBACK[mood]}</span>
      ) : null}
    </span>
  );
}
