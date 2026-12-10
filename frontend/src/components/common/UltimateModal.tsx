import React from 'react';
import { DialogShell } from '../ui/DialogShell';
import { PageHeader } from '../ui/PageHeader';

interface UltimateModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  badge?: string;
  icon: React.ReactNode;
  headerActions?: React.ReactNode;
  inline?: boolean;
  children: React.ReactNode;
}

export const UltimateModal: React.FC<UltimateModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  badge,
  icon,
  headerActions,
  inline = false,
  children,
}) => {
  if (!isOpen) return null;

  if (inline) {
    return (
      <div
        style={{
          backgroundColor: 'var(--bg-canvas)',
          color: 'var(--text-primary)',
        }}
        className="flex-1 min-h-0 flex flex-col overflow-hidden"
      >
        <PageHeader
          eyebrow={badge}
          title={title}
          subtitle={subtitle}
          actions={headerActions}
        />
        <div className="flex-1 min-h-0 overflow-y-auto pb-24">{children}</div>
      </div>
    );
  }

  return (
    <DialogShell
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      icon={icon}
      headerActions={headerActions}
    >
      {children}
    </DialogShell>
  );
};
