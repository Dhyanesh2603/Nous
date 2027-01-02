import { useCallback, useEffect, useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import { runAutonomousAnalysts } from '../services/api';
import type { AnalystsHubReport } from '../types';

export type AuditState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; report: AnalystsHubReport };

const LOADING: AuditState = { status: 'loading' };

export function useRepositoryAudit(repositoryKey: string | undefined) {
  const [full, setFull] = useState<{ key: string; state: AuditState }>();
  const [scope, setScope] = useState<{ key: string; state: AuditState }>();
  const request = useRef<{ key: string; running: boolean }>(null);

  const run = useCallback(async (scopeFiles: string[] = [], recordToMemory = false) => {
    if (!repositoryKey || (request.current?.key === repositoryKey && request.current.running)) return;
    const current = { key: repositoryKey, running: true };
    request.current = current;
    const isScoped = scopeFiles.length > 0;
    const setAudit = isScoped ? setScope : setFull;
    if (!isScoped) setScope(undefined);
    setAudit({ key: repositoryKey, state: LOADING });
    try {
      const report = await runAutonomousAnalysts({ scope_files: scopeFiles, record_to_memory: recordToMemory });
      if (request.current === current) setAudit({ key: repositoryKey, state: { status: 'ready', report } });
    } catch (err) {
      const detail: unknown = isAxiosError(err) ? err.response?.data?.detail : undefined;
      const message = typeof detail === 'string' ? detail : 'The audit could not finish. Try again.';
      if (request.current === current) setAudit({ key: repositoryKey, state: { status: 'error', message } });
    } finally {
      current.running = false;
    }
  }, [repositoryKey]);

  useEffect(() => {
    if (repositoryKey) void run();
  }, [repositoryKey, run]);

  const overview = full && full.key === repositoryKey ? full.state : LOADING;
  return {
    overview,
    detail: scope && scope.key === repositoryKey ? scope.state : overview,
    run,
  };
}

export function auditStatusLabel(audit: AuditState) {
  if (audit.status === 'ready') return audit.report.ship_verdict;
  return audit.status === 'loading' ? 'Running audit' : 'Audit unavailable';
}
