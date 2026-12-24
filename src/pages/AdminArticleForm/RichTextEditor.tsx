import { useEffect, useRef, useState, type FormEvent } from 'react';
import { domToRichText, richTextNodes, safeHref } from '../../richtext';
import styles from './AdminArticleForm.module.css';

/** The tag `formatBlock` toggles for each block tool. */
type Tool = 'bold' | 'italic' | 'h2' | 'list' | 'blockquote' | 'link' | 'rule';

const TOOLS: Array<{ id: Tool; glyph: string; label: string; className?: string }> = [
  { id: 'bold', glyph: 'B', label: 'Gras', className: styles.toolBold },
  { id: 'italic', glyph: 'I', label: 'Italique', className: styles.toolItalic },
  { id: 'h2', glyph: 'T', label: 'Intertitre' },
  { id: 'list', glyph: '•', label: 'Liste' },
  { id: 'blockquote', glyph: '“', label: 'Citation' },
  { id: 'link', glyph: '↗', label: 'Lien' },
  { id: 'rule', glyph: '—', label: 'Séparateur' },
];

/**
 * `execCommand` is deprecated and has no replacement: every browser still ships
 * it, and it is what keeps undo working without an editor library. Absent from
 * jsdom, hence the guard.
 */
function exec(command: string, value?: string) {
  if (typeof document.execCommand === 'function') document.execCommand(command, false, value);
}

/**
 * The WYSIWYG text of an opinion or a résumé.
 *
 * Uncontrolled on purpose: the browser owns the nodes while the editor types,
 * and rewriting them from a prop would send the caret back to the start at every
 * keystroke. `value` seeds the box once — remount with a `key` to load another
 * text — and each input reports the Markdown the box now amounts to.
 */
export default function RichTextEditor({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const linkInput = useRef<HTMLInputElement>(null);
  const seed = useRef(value);
  // The selection the link applies to: typing an address moves the focus away.
  const range = useRef<Range | null>(null);
  const [linking, setLinking] = useState(false);
  const [address, setAddress] = useState('');
  const [badAddress, setBadAddress] = useState(false);

  useEffect(() => {
    box.current?.replaceChildren(...richTextNodes(seed.current));
    // Enter makes a <p>, as the stored text does, and marks are elements.
    exec('defaultParagraphSeparator', 'p');
    exec('styleWithCSS', 'false');
  }, []);

  useEffect(() => {
    if (linking) linkInput.current?.focus();
  }, [linking]);

  function report() {
    if (box.current) onChange(domToRichText(box.current));
  }

  /** The current selection, when it is inside the box. */
  function selectionInBox(): Range | null {
    const selection = window.getSelection();
    if (!selection?.rangeCount || !box.current?.contains(selection.anchorNode)) return null;
    return selection.getRangeAt(0).cloneRange();
  }

  function toggleBlock(tag: 'h2' | 'blockquote') {
    const node = selectionInBox()?.startContainer;
    const element = node instanceof Element ? node : node?.parentElement;
    const inside = element?.closest(tag);
    exec('formatBlock', inside && box.current?.contains(inside) ? '<p>' : `<${tag}>`);
  }

  function apply(tool: Tool) {
    if (tool === 'link') {
      range.current = selectionInBox();
      setAddress('');
      setBadAddress(false);
      setLinking((open) => !open);
      return;
    }
    box.current?.focus();
    if (tool === 'h2' || tool === 'blockquote') toggleBlock(tool);
    else if (tool === 'list') exec('insertUnorderedList');
    else if (tool === 'rule') exec('insertHorizontalRule');
    else exec(tool);
    report();
  }

  function insertLink() {
    // "exemple.fr" is what people type; it only lacks its scheme.
    const typed = address.trim();
    const href = safeHref(/^[\w-]+(\.[\w-]+)+(\/|$)/.test(typed) ? `https://${typed}` : typed);
    if (!href) {
      setBadAddress(true);
      return;
    }

    box.current?.focus();
    const selection = window.getSelection();
    if (range.current && selection) {
      selection.removeAllRanges();
      selection.addRange(range.current);
    }
    if (!range.current || range.current.collapsed) {
      // Nothing selected: the address is its own text.
      exec('insertText', href);
      const caret = window.getSelection();
      for (let i = 0; caret && i < href.length; i += 1) caret.modify('extend', 'backward', 'character');
    }
    exec('createLink', href);
    window.getSelection()?.collapseToEnd();
    setLinking(false);
    report();
  }

  return (
    <div className={styles.field}>
      <span className={styles.label}>Texte</span>
      <div className={styles.rich}>
        <div className={styles.richToolbar} role="toolbar" aria-label="Mise en forme">
          {TOOLS.map((tool) => (
            <button
              key={tool.id}
              type="button"
              className={tool.className ? `${styles.richTool} ${tool.className}` : styles.richTool}
              aria-label={tool.label}
              title={tool.label}
              aria-expanded={tool.id === 'link' ? linking : undefined}
              // Keeps the selection in the text while the button is pressed.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => apply(tool.id)}
            >
              {tool.glyph}
            </button>
          ))}
        </div>

        {linking && (
          <form
            className={styles.richLink}
            onSubmit={(event: FormEvent) => {
              event.preventDefault();
              insertLink();
            }}
          >
            <input
              ref={linkInput}
              className={styles.richLinkInput}
              value={address}
              onChange={(event) => {
                setAddress(event.target.value);
                setBadAddress(false);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setLinking(false);
              }}
              placeholder="https://…"
              aria-label="Adresse du lien"
              aria-invalid={badAddress}
            />
            <button type="submit" className={styles.chip}>
              Insérer le lien
            </button>
            {badAddress && (
              <span className={styles.invalid} role="alert">
                Adresse invalide.
              </span>
            )}
          </form>
        )}

        <div
          ref={box}
          className={value ? styles.richBox : `${styles.richBox} ${styles.richBoxEmpty}`}
          contentEditable
          role="textbox"
          aria-multiline="true"
          aria-label="Texte"
          aria-placeholder={placeholder}
          data-placeholder={placeholder}
          onInput={report}
          onPaste={(event) => {
            // Words only: a paste from a web page or Word would otherwise show
            // formatting that the save cannot keep.
            event.preventDefault();
            exec('insertText', event.clipboardData.getData('text/plain'));
          }}
          onDrop={(event) => event.preventDefault()}
        />
      </div>
    </div>
  );
}
