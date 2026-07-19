"use client";

import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { BgmControl } from "./bgm-control";
import { LocaleControl } from "./locale-control";
import { RacerRuntimeLoader } from "./racer-runtime-loader";

export function RacerApp() {
  const { t, i18n } = useTranslation();
  const partLabels = t("racer.parts", { returnObjects: true }) as Record<string, string>;

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("racer-locale-changed"));
  }, [i18n.resolvedLanguage]);

  return (
    <main id="app" className="racer-app">
      <canvas
        id="race-canvas"
        data-control-id="race-drive-surface"
        aria-label={t("racer.canvasLabel")}
        onPointerDown={() => undefined}
      />
      <button
        type="button"
        data-control-id="race-drive-surface"
        hidden
        aria-hidden="true"
        tabIndex={-1}
        onClick={() => undefined}
      >
        {t("racer.canvasLabel")}
      </button>

      <section id="loading" aria-live="polite">
        <div className="loading-mark">H</div>
        <div className="loading-copy">
          <strong>{t("racer.loadingTitle")}</strong>
          <span>{t("racer.loadingSubtitle")}</span>
        </div>
        <div className="loading-line"><i /></div>
      </section>

      <header className="hud hud-top">
        <div className="brand-block">
          <span className="eyebrow">SOL // 01 · EAZO EDITION</span>
          <strong>{t("racer.title")}</strong>
          <small className="eazo-brand">BUILT WITH EAZO</small>
        </div>
        <div id="drive-state" className="status-pill"><i /><span>{t("racer.autopilot")}</span></div>
        <div className="telemetry-top">
          <span id="camera-label">CHASE // 01</span>
          <span id="distance-label">000.0 KM</span>
        </div>
      </header>

      <aside className="speed-panel hud">
        <span>{t("racer.velocity")}</span>
        <div><strong id="speed-value">000</strong><em>KM/H</em></div>
        <div className="speed-bar"><i id="speed-fill" /></div>
        <small id="gear-value">E-DRIVE // {t("racer.ready")}</small>
      </aside>

      <nav className="hud action-panel" aria-label={t("racer.controlsLabel")}>
        <button id="auto-btn" type="button" data-control-id="race-toggle-autopilot" onClick={() => undefined}>
          <span>{t("racer.auto")}</span><small>{t("racer.cruise")}</small>
        </button>
        <button id="camera-btn" type="button" data-control-id="race-cycle-camera" onClick={() => undefined}>
          <span>{t("racer.camera")}</span><small>{t("racer.change")}</small>
        </button>
        <button id="vehicle-btn" type="button" data-control-id="race-cycle-vehicle" onClick={() => undefined}>
          <span>{t("racer.car")}</span><small>Y2K</small>
        </button>
        <button id="inspect-btn" type="button" data-control-id="race-toggle-inspection" onClick={() => undefined}>
          <span>{t("racer.view")}</span><small>{t("racer.model")}</small>
        </button>
        <button
          id="sculpt-btn"
          type="button"
          data-control-id="race-toggle-sculpt-lab"
          aria-describedby="sculpt-availability-hint"
          title={t("racer.sculptToyotaOnly")}
          onClick={() => undefined}
          disabled
        >
          <span>{t("racer.sculpt")}</span><small>{t("racer.lab")}</small>
        </button>
        <span id="sculpt-availability-hint" className="sr-only">{t("racer.sculptToyotaOnly")}</span>
        <button id="fullscreen-btn" type="button" data-control-id="race-toggle-fullscreen" onClick={() => undefined}>
          <span>{t("racer.full")}</span><small>{t("racer.screen")}</small>
        </button>
        <BgmControl />
        <LocaleControl />
      </nav>

      <aside id="sculpt-panel" className="sculpt-panel" hidden>
        <header>
          <div>
            <span>{t("racer.sculptAssembly")}</span>
            <strong>{t("racer.sculptLabTitle")}</strong>
          </div>
          <i id="sculpt-status">{t("racer.assembled")}</i>
        </header>
        <label className="explode-control" htmlFor="explode-range">
          <span>{t("racer.explodedView")}</span>
          <output id="explode-value">000%</output>
          <input
            id="explode-range"
            data-control-id="sculpt-explosion"
            type="range"
            min="0"
            max="100"
            defaultValue="0"
            onChange={() => undefined}
          />
        </label>
        <div className="part-heading">
          <span>{t("racer.componentTree")}</span>
          <b id="selected-part">{t("racer.noPartSelected")}</b>
        </div>
        <div
          id="part-tree"
          className="part-tree"
          data-control-id="sculpt-part-select"
          data-part-labels={JSON.stringify(partLabels)}
          role="tree"
          aria-label={t("racer.partTreeLabel")}
          onClick={() => undefined}
        >
          <button
            type="button"
            data-control-id="sculpt-part-select"
            hidden
            aria-hidden="true"
            tabIndex={-1}
            onClick={() => undefined}
          >
            {t("racer.partTreeLabel")}
          </button>
        </div>
        <div className="sculpt-actions">
          <button id="detach-part" data-control-id="sculpt-detach-part" type="button" onClick={() => undefined}>{t("racer.detach")}</button>
          <button id="hide-part" data-control-id="sculpt-hide-part" type="button" onClick={() => undefined}>{t("racer.hide")}</button>
          <button id="reassemble-part" data-control-id="sculpt-snap-part" type="button" onClick={() => undefined}>{t("racer.snapPart")}</button>
          <button id="reassemble-all" data-control-id="sculpt-reassemble-all" type="button" onClick={() => undefined}>{t("racer.reassembleAll")}</button>
        </div>
        <p>{t("racer.sculptHint")} · <kbd>B</kbd> {t("racer.returnDriving")}</p>
      </aside>

      <footer className="hud controls-hint">
        <span><kbd>W</kbd><kbd>↑</kbd> {t("racer.accelerate")}</span>
        <span><kbd>S</kbd><kbd>↓</kbd> {t("racer.brake")}</span>
        <span><kbd>A</kbd><kbd>D</kbd> {t("racer.steer")}</span>
        <span><kbd>C</kbd> {t("racer.camera")}</span>
        <span><kbd>X</kbd> {t("racer.vehicle")}</span>
        <span><kbd>B</kbd> {t("racer.disassemble")}</span>
        <span><kbd>R</kbd> {t("racer.reset")}</span>
        <span><kbd>F</kbd> {t("racer.fullscreen")}</span>
      </footer>

      <div className="letterbox top" />
      <div className="letterbox bottom" />
      <RacerRuntimeLoader />
    </main>
  );
}
