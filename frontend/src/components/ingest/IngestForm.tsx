import { useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { isAxiosError } from 'axios';
import { ArrowRight, LoaderCircle, Upload } from 'lucide-react';
import {
  ingestGitRepository, ingestRepository, ingestSample, uploadFileForIngest, uploadZipForIngest,
} from '../../services/api';
import type { SampleItem } from '../../types';

export type IngestMode = 'git' | 'local' | 'upload';

interface IngestFormProps {
  initialMode?: IngestMode;
  samples: SampleItem[];
  onSuccess: () => void;
  onBusyChange?: (busy: boolean) => void;
}

const MODES: { id: IngestMode; label: string }[] = [
  { id: 'git', label: 'Git URL' },
  { id: 'local', label: 'Local path' },
  { id: 'upload', label: 'Upload' },
];

export function IngestForm({ initialMode = 'git', samples, onSuccess, onBusyChange }: IngestFormProps) {
  const id = useId();
  const [mode, setMode] = useState(initialMode);
  const [url, setUrl] = useState('');
  const [branch, setBranch] = useState('');
  const [path, setPath] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busyMessage, setBusyMessage] = useState('');
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const busy = !!busyMessage;
  const canSubmit = mode === 'git' ? !!url.trim() : mode === 'local' ? !!path.trim() : !!file;

  async function ingest(run: () => Promise<unknown>, message: string) {
    if (busy) return;
    setError('');
    setBusyMessage(message);
    onBusyChange?.(true);
    try {
      await run();
      onSuccess();
    } catch (err) {
      const detail: unknown = isAxiosError(err) ? err.response?.data?.detail : undefined;
      setError(typeof detail === 'string' ? detail : 'Could not load the repository. Check the source and try again.');
    } finally {
      setBusyMessage('');
      onBusyChange?.(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    if (mode === 'git') {
      void ingest(() => ingestGitRepository(url.trim(), branch.trim() || undefined), 'Cloning and indexing the repository…');
    } else if (mode === 'local') {
      void ingest(() => ingestRepository(path.trim()), 'Indexing the local path…');
    } else if (file) {
      const upload = file.name.toLowerCase().endsWith('.zip') ? uploadZipForIngest : uploadFileForIngest;
      void ingest(() => upload(file), 'Uploading and indexing the file…');
    }
  }

  return (
    <div className="space-y-5">
      <fieldset disabled={busy} className="grid grid-cols-3 gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1">
        <legend className="sr-only">Repository source</legend>
        {MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={item.id === mode}
            onClick={() => { setMode(item.id); setError(''); }}
            className={'min-h-10 rounded-md px-1 text-xs font-semibold sm:text-sm ' +
              (item.id === mode ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]')}
          >
            {item.label}
          </button>
        ))}
      </fieldset>

      <form onSubmit={submit} className="space-y-4">
        {mode === 'git' && (
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex min-w-0 flex-col gap-1 text-sm font-medium sm:col-span-2" htmlFor={id + '-url'}>
              Repository URL
              <input id={id + '-url'} className="nous-input w-full" placeholder="https://github.com/owner/repo"
                value={url} onChange={(event) => setUrl(event.target.value)} disabled={busy} required />
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-sm font-medium" htmlFor={id + '-branch'}>
              Branch (optional)
              <input id={id + '-branch'} className="nous-input w-full" placeholder="Default branch"
                value={branch} onChange={(event) => setBranch(event.target.value)} disabled={busy} />
            </label>
          </div>
        )}
        {mode === 'local' && (
          <label className="flex flex-col gap-1 text-sm font-medium" htmlFor={id + '-path'}>
            Local folder or file path
            <input id={id + '-path'} className="nous-input w-full font-mono" placeholder="/path/to/repository"
              value={path} onChange={(event) => setPath(event.target.value)} disabled={busy} required />
          </label>
        )}
        {mode === 'upload' && (
          <div
            onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = busy ? 'none' : 'copy'; }}
            onDrop={(event) => {
              event.preventDefault();
              const dropped = event.dataTransfer.files[0];
              if (!busy && dropped) { setFile(dropped); setError(''); }
            }}
            className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-[var(--border-default)] bg-[var(--bg-inset)] p-4"
          >
            <input ref={fileInput} type="file" hidden disabled={busy}
              onChange={(event) => {
                if (event.target.files?.[0]) { setFile(event.target.files[0]); setError(''); }
                event.target.value = '';
              }}
            />
            <button type="button" className="nous-button shrink-0" disabled={busy} onClick={() => fileInput.current?.click()}>
              <Upload className="size-4" /> Choose file
            </button>
            <span className="min-w-0 break-all text-sm text-[var(--text-secondary)]" aria-live="polite">
              {file ? file.name : 'or drop a ZIP archive or source file'}
            </span>
          </div>
        )}
        <button type="submit" className="nous-button nous-button-primary w-full sm:w-auto" disabled={busy || !canSubmit}>
          {mode === 'git' ? 'Clone and analyze' : mode === 'local' ? 'Analyze path' : 'Upload and analyze'}
          <ArrowRight className="size-4" />
        </button>
      </form>

      {busyMessage && (
        <p role="status" className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" /> {busyMessage}
        </p>
      )}
      {error && <p role="alert" className="break-words text-sm text-[var(--status-block)]">{error}</p>}
      {samples.length > 0 && (
        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
          <p className="text-sm text-[var(--text-secondary)]">Try a sample repository</p>
          <div className="flex flex-wrap gap-2">
            {samples.map((sample) => (
              <button key={sample.id} type="button" className="nous-button text-xs" disabled={busy}
                onClick={() => void ingest(() => ingestSample(sample.id), 'Loading the sample repository…')}
              >
                {sample.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
