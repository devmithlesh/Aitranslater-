import { Monitor, Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SegmentedControl, type SegmentOption } from '../../components/ui/SegmentedControl';
import { readTheme, saveTheme, type Theme } from '../../lib/theme';
import { SectionCard } from './SectionCard';

const OPTIONS: readonly SegmentOption<Theme>[] = [
  { value: 'system', label: 'System', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
];

export function AppearanceSection() {
  const [theme, setTheme] = useState<Theme>('system');

  useEffect(() => {
    let active = true;
    void readTheme().then((saved) => {
      if (active) setTheme(saved);
    });
    return () => {
      active = false;
    };
  }, []);

  function choose(next: Theme) {
    setTheme(next);
    void saveTheme(next);
  }

  return (
    <SectionCard
      id="appearance"
      title="Appearance"
      description="Choose how Verba looks. System follows your computer."
    >
      <SegmentedControl label="Theme" options={OPTIONS} value={theme} onChange={choose} />
    </SectionCard>
  );
}
