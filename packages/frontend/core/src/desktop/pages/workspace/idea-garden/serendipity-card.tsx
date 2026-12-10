export interface SerendipityCardProps {
  suggestion: string;
  onDismiss: () => void;
  onExplore: () => void;
}

export const SerendipityCard = ({
  suggestion,
  onDismiss,
  onExplore,
}: SerendipityCardProps) => {
  return (
    <div
      style={{
        position: 'absolute',
        bottom: 24,
        left: '50%',
        transform: 'translateX(-50%)',
        backgroundColor: 'var(--affine-background-overlay-panel-color)',
        boxShadow: 'var(--affine-shadow-2)',
        borderRadius: 12,
        padding: '16px 24px',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        zIndex: 100,
        minWidth: 320,
        border: '1px solid var(--affine-border-color)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          color: 'var(--affine-primary-color)',
          fontWeight: 600,
        }}
      >
        ✨ Serendipity
      </div>
      <div style={{ color: 'var(--affine-text-primary-color)' }}>
        {suggestion}
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button
          onClick={onDismiss}
          style={{
            padding: '6px 12px',
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            color: 'var(--affine-text-secondary-color)',
          }}
        >
          Dismiss
        </button>
        <button
          onClick={onExplore}
          style={{
            padding: '6px 12px',
            background: 'var(--affine-primary-color)',
            color: 'white',
            border: 'none',
            borderRadius: 6,
            cursor: 'pointer',
          }}
        >
          Explore Idea
        </button>
      </div>
    </div>
  );
};
