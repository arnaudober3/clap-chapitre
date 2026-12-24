import styles from './AdminArticleForm.module.css';

export type Tool = 'bold' | 'italic' | 'quote' | 'rule';

const TOOLS: Array<{ id: Tool; glyph: string; label: string; className?: string }> = [
  { id: 'bold', glyph: 'B', label: 'Gras', className: styles.toolBold },
  { id: 'italic', glyph: 'I', label: 'Italique', className: styles.toolItalic },
  { id: 'quote', glyph: '"', label: 'Citation' },
  { id: 'rule', glyph: '↔', label: 'Séparateur', className: styles.toolWide },
];

/** The formatting bar, the same over the three sections. */
export default function Toolbar({ onTool }: { onTool: (tool: Tool) => void }) {
  return (
    <div className={styles.toolbar} role="toolbar" aria-label="Mise en forme">
      {TOOLS.map((tool) => (
        <button
          key={tool.id}
          type="button"
          className={tool.className ? `${styles.tool} ${tool.className}` : styles.tool}
          aria-label={tool.label}
          // Keeps the selection in the text while the button is pressed.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onTool(tool.id)}
        >
          {tool.glyph}
        </button>
      ))}
    </div>
  );
}
