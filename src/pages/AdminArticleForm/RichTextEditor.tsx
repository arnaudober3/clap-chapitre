import { useEffect, useRef } from 'react';
import { domToRichText, richTextNodes } from '../../richtext';
import Toolbar, { type Tool } from './Toolbar';
import styles from './AdminArticleForm.module.css';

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
  const seed = useRef(value);

  useEffect(() => {
    box.current?.replaceChildren(...richTextNodes(seed.current));
    // Enter makes a <p>, as the stored text does, and marks are elements.
    exec('defaultParagraphSeparator', 'p');
    exec('styleWithCSS', 'false');
  }, []);

  function report() {
    if (box.current) onChange(domToRichText(box.current));
  }

  function toggleQuote() {
    const node = window.getSelection()?.anchorNode;
    const element = node instanceof Element ? node : node?.parentElement;
    const inside = element?.closest('blockquote');
    exec('formatBlock', inside && box.current?.contains(inside) ? '<p>' : '<blockquote>');
  }

  function apply(tool: Tool) {
    box.current?.focus();
    if (tool === 'quote') toggleQuote();
    else if (tool === 'rule') exec('insertHorizontalRule');
    else exec(tool);
    report();
  }

  return (
    <div className={styles.field}>
      <div className={styles.bodyHead}>
        <span className={styles.label}>Texte</span>
        <Toolbar onTool={apply} />
      </div>
      <div className={styles.rich}>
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
