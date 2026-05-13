import { useEffect, useState } from "react";

import type { SensorConfig } from "../types/telemetry";

type ThresholdDraft = {
  minThreshold: string;
  maxThreshold: string;
  samplingIntervalSec: string;
};

type ThresholdSettingsEditorProps = {
  sensorConfigs: SensorConfig[];
  onSave: (configId: string, values: { minThreshold: number | null; maxThreshold: number | null; samplingIntervalSec: number | null }) => Promise<void>;
};

function toDraft(config: SensorConfig): ThresholdDraft {
  return {
    minThreshold: config.minThreshold?.toString() ?? "",
    maxThreshold: config.maxThreshold?.toString() ?? "",
    samplingIntervalSec: config.samplingIntervalSec?.toString() ?? ""
  };
}

function parseNullableNumber(value: string): number | null {
  const normalized = value.trim();
  if (normalized.length === 0) {
    return null;
  }

  return Number(normalized);
}

export function ThresholdSettingsEditor({ sensorConfigs, onSave }: ThresholdSettingsEditorProps) {
  const [drafts, setDrafts] = useState<Record<string, ThresholdDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [errorById, setErrorById] = useState<Record<string, string | null>>({});

  useEffect(() => {
    setDrafts(Object.fromEntries(sensorConfigs.map((config) => [config.id, toDraft(config)])));
  }, [sensorConfigs]);

  return (
    <div className="thresholds-table">
      {sensorConfigs.map((config) => {
        const draft = drafts[config.id] ?? toDraft(config);
        const initialDraft = toDraft(config);
        const isDirty =
          draft.minThreshold !== initialDraft.minThreshold ||
          draft.maxThreshold !== initialDraft.maxThreshold ||
          draft.samplingIntervalSec !== initialDraft.samplingIntervalSec;

        return (
          <div key={config.id} className="threshold-row threshold-row--editable">
            <div>
              <strong>{config.sensorType.name}</strong>
              <p>{config.sensorType.code}</p>
            </div>

            <label className="threshold-field">
              <span>Min</span>
              <input
                type="number"
                step="0.01"
                value={draft.minThreshold}
                onChange={(event) => {
                  const value = event.target.value;
                  setDrafts((current) => ({
                    ...current,
                    [config.id]: {
                      ...draft,
                      minThreshold: value
                    }
                  }));
                }}
              />
            </label>

            <label className="threshold-field">
              <span>Max</span>
              <input
                type="number"
                step="0.01"
                value={draft.maxThreshold}
                onChange={(event) => {
                  const value = event.target.value;
                  setDrafts((current) => ({
                    ...current,
                    [config.id]: {
                      ...draft,
                      maxThreshold: value
                    }
                  }));
                }}
              />
            </label>

            <label className="threshold-field">
              <span>Sample (s)</span>
              <input
                type="number"
                step="1"
                min="1"
                value={draft.samplingIntervalSec}
                onChange={(event) => {
                  const value = event.target.value;
                  setDrafts((current) => ({
                    ...current,
                    [config.id]: {
                      ...draft,
                      samplingIntervalSec: value
                    }
                  }));
                }}
              />
            </label>

            <div className="threshold-actions">
              <button
                type="button"
                className="threshold-save-button"
                disabled={savingId === config.id || !isDirty}
                onClick={async () => {
                  setSavingId(config.id);
                  setErrorById((current) => ({ ...current, [config.id]: null }));

                  try {
                    await onSave(config.id, {
                      minThreshold: parseNullableNumber(draft.minThreshold),
                      maxThreshold: parseNullableNumber(draft.maxThreshold),
                      samplingIntervalSec: parseNullableNumber(draft.samplingIntervalSec)
                    });
                  } catch (error) {
                    setErrorById((current) => ({
                      ...current,
                      [config.id]: error instanceof Error ? error.message : "Failed to save"
                    }));
                  } finally {
                    setSavingId((current) => (current === config.id ? null : current));
                  }
                }}
              >
                {savingId === config.id ? "Saving..." : isDirty ? "Save" : "Saved"}
              </button>

              {errorById[config.id] ? <small className="threshold-error">{errorById[config.id]}</small> : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}