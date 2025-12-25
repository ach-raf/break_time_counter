import { useEffect } from 'react';

interface AlertProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'info';
}

export default function Alert({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'danger',
}: AlertProps) {
  // Handle ESC key to close
  useEffect(() => {
    if (!isOpen) return;

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Use oklch colors directly (CSS vars don't work well with opacity modifiers)
  const accentColorLight =
    variant === 'danger'
      ? 'oklch(0.7 0.2 25)'
      : variant === 'warning'
      ? 'oklch(0.75 0.2 80)'
      : 'oklch(0.7 0.2 264)';
  
  const accentColorDark =
    variant === 'danger'
      ? 'oklch(0.55 0.2 25)'
      : variant === 'warning'
      ? 'oklch(0.6 0.2 80)'
      : 'oklch(0.55 0.2 264)';
  
  // For borders and backgrounds with opacity, use rgba approximations
  // These are approximate RGB values for the oklch colors
  const accentRgba20 =
    variant === 'danger'
      ? 'rgba(239, 68, 68, 0.2)'
      : variant === 'warning'
      ? 'rgba(234, 179, 8, 0.2)'
      : 'rgba(59, 130, 246, 0.2)';
  
  const accentRgba40 =
    variant === 'danger'
      ? 'rgba(239, 68, 68, 0.4)'
      : variant === 'warning'
      ? 'rgba(234, 179, 8, 0.4)'
      : 'rgba(59, 130, 246, 0.4)';
  
  const accentRgba60 =
    variant === 'danger'
      ? 'rgba(239, 68, 68, 0.6)'
      : variant === 'warning'
      ? 'rgba(234, 179, 8, 0.6)'
      : 'rgba(59, 130, 246, 0.6)';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.6)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl p-6 relative"
        style={{
          backgroundColor: 'var(--bg)',
          boxShadow: 'var(--shadow-l)',
          border: `1px solid ${accentRgba40}`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top highlight for depth */}
        <div
          className="absolute top-0 left-0 right-0 h-1 rounded-t-2xl"
          style={{
            background: `linear-gradient(to bottom, ${accentRgba60}, transparent)`,
          }}
        />

        {/* Icon and Title */}
        <div className="flex items-start gap-4 mb-4">
          <div
            className="flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center text-xl"
            style={{
              backgroundColor: accentRgba20,
              border: `1px solid ${accentRgba40}`,
            }}
          >
            {variant === 'danger' ? '⚠️' : variant === 'warning' ? '⚠️' : 'ℹ️'}
          </div>
          <div className="flex-1">
            <h3
              className="text-xl font-bold mb-2"
              style={{ color: 'var(--text-primary)' }}
            >
              {title}
            </h3>
            <div
              className="text-sm leading-relaxed whitespace-pre-line"
              style={{ color: 'var(--text-secondary)' }}
            >
              {message}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-3 mt-6">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-3 rounded-xl text-sm font-medium transition-all transform active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--bg-dark)',
              color: 'var(--text-primary)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              boxShadow: 'var(--shadow-s)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = 'var(--bg)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'var(--bg-dark)';
            }}
          >
            {cancelText}
          </button>
          <button
            onClick={onConfirm}
            className="flex-1 px-4 py-3 rounded-xl text-sm font-bold transition-all transform active:scale-[0.98]"
            style={{
              background: `linear-gradient(to bottom, ${accentColorLight}, ${accentColorDark})`,
              color: 'white',
              boxShadow: 'var(--shadow-m)',
              borderTop: '1px solid rgba(255, 255, 255, 0.2)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.opacity = '0.9';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.opacity = '1';
            }}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}

