import { Eraser, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Switch } from '../../components/ui/Switch';
import { clearHistory, setHistoryEnabled, useHistory } from '../../popup/history/historyStore';
import { Notice, SectionCard } from './SectionCard';

export function HistorySection() {
  const { entries, enabled, loaded } = useHistory();
  const [notice, setNotice] = useState<string | null>(null);
  const saved = entries.filter((entry) => entry.saved).length;

  async function clear(keepSaved: boolean) {
    const message = keepSaved
      ? 'Clear all history except saved items? This cannot be undone.'
      : 'Delete all history, including saved items? This cannot be undone.';
    if (!window.confirm(message)) return;
    await clearHistory(keepSaved);
    setNotice(keepSaved ? 'History cleared. Saved items were kept.' : 'All history deleted.');
  }

  return (
    <SectionCard
      id="history"
      title="History on this device"
      description="Verba can keep your recent results in this browser only. They are never sent to the Verba server."
    >
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[13px] font-medium">Keep history</p>
          <p className="text-[12.5px] text-muted">Saved results appear in the History panel.</p>
        </div>
        <Switch
          checked={enabled}
          onChange={(on) => {
            setNotice(null);
            void setHistoryEnabled(on);
          }}
          label="Keep history"
          disabled={!loaded}
        />
      </div>

      <p className="text-[12.5px] text-muted">
        {`${entries.length} items, ${saved} saved`}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          icon={Eraser}
          disabled={!loaded || entries.length === saved}
          onClick={() => void clear(true)}
        >
          Clear history (keep saved)
        </Button>
        <Button
          variant="danger"
          size="sm"
          icon={Trash2}
          disabled={!loaded || entries.length === 0}
          onClick={() => void clear(false)}
        >
          Delete everything
        </Button>
      </div>

      {notice && <Notice tone="success">{notice}</Notice>}
    </SectionCard>
  );
}
