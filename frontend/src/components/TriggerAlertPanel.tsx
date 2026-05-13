type TriggerAlertPanelProps = {
  deviceCode: string;
  onTrigger: () => void;
  isTriggering: boolean;
};

export function TriggerAlertPanel({ deviceCode, onTrigger, isTriggering }: TriggerAlertPanelProps) {
  return (
    <section className="panel trigger-panel">
      <div className="panel__header">
        <h2>Demo Controls</h2>
        <span>Manual event injection</span>
      </div>

      <p className="trigger-panel__copy">
        Fire a critical demo alert for <strong>{deviceCode}</strong> to show the realtime alert path without waiting for the simulator.
      </p>

      <button type="button" className="trigger-button" onClick={onTrigger} disabled={isTriggering || !deviceCode}>
        {isTriggering ? "Triggering..." : "Trigger Critical Alert"}
      </button>
    </section>
  );
}