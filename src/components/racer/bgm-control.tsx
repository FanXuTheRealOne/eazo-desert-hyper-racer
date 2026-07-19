"use client";

import { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { useTranslation } from "react-i18next";

type AudioGraph = {
  context: AudioContext;
  oscillators: OscillatorNode[];
};

export function BgmControl() {
  const { t } = useTranslation();
  const [active, setActive] = useState(false);
  const graph = useRef<AudioGraph | null>(null);

  function stopAudio() {
    const current = graph.current;
    graph.current = null;
    if (!current) return;
    current.oscillators.forEach((oscillator) => oscillator.stop());
    void current.context.close();
  }

  function startAudio() {
    const context = new AudioContext();
    const master = context.createGain();
    const filter = context.createBiquadFilter();
    const pulse = context.createOscillator();
    const undertone = context.createOscillator();
    const lfo = context.createOscillator();
    const lfoGain = context.createGain();

    master.gain.value = 0.018;
    filter.type = "lowpass";
    filter.frequency.value = 220;
    pulse.type = "sine";
    pulse.frequency.value = 48;
    undertone.type = "triangle";
    undertone.frequency.value = 72;
    lfo.type = "sine";
    lfo.frequency.value = 0.16;
    lfoGain.gain.value = 0.009;

    pulse.connect(filter);
    undertone.connect(filter);
    filter.connect(master);
    lfo.connect(lfoGain);
    lfoGain.connect(master.gain);
    master.connect(context.destination);
    pulse.start();
    undertone.start();
    lfo.start();
    graph.current = { context, oscillators: [pulse, undertone, lfo] };
  }

  function toggleAudio() {
    if (active) stopAudio();
    else startAudio();
    setActive(!active);
  }

  useEffect(() => stopAudio, []);

  return (
    <button
      type="button"
      className="platform-action"
      data-control-id="race-toggle-bgm"
      aria-label={t("racer.soundAction")}
      aria-pressed={active}
      title={t("racer.soundAction")}
      onClick={toggleAudio}
    >
      {active ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
      <small>{active ? t("common.on") : t("common.off")}</small>
    </button>
  );
}
