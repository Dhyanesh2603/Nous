import { useState } from 'react';
import type { SampleItem } from '../../types';
import { DialogShell } from '../ui/DialogShell';
import { IngestForm } from './IngestForm';
import type { IngestMode } from './IngestForm';

interface IngestModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  samples: SampleItem[];
  currentRepoPath?: string;
  initialTab?: IngestMode;
}

export function IngestModal({
  isOpen, onClose, onSuccess, samples, currentRepoPath, initialTab = 'local',
}: IngestModalProps) {
  const [busy, setBusy] = useState(false);
  return (
    <DialogShell
      isOpen={isOpen}
      onClose={() => { if (!busy) onClose(); }}
      title="Switch repository"
      subtitle={currentRepoPath ? 'Currently open: ' + currentRepoPath : undefined}
      maxWidthClass="w-[min(92vw,38rem)]"
    >
      <div className="p-4 sm:p-6">
        <IngestForm
          initialMode={initialTab}
          samples={samples}
          onBusyChange={setBusy}
          onSuccess={() => { onSuccess(); onClose(); }}
        />
      </div>
    </DialogShell>
  );
}
