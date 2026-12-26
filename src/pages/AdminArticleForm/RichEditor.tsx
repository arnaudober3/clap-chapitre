import { useEffect, useRef, useState } from 'react';
import { SiteIcon } from '../../components/ui';
import { richTextNodes, type Block } from '../../richtext';
import type { IconName } from '../../components/ui/SiteIcon';
import site from '../../components/ui/site.module.css';
import styles from './AdminArticleForm.module.css';

type Tool = 'bold' | 'italic' | 'heading' | 'quote' | 'rule';

const TOOLS: Array<{ id: Tool; icon: IconName; label: string }> = [
  { id: 'bold', icon: 'bold', label: 'Gras' },
  { id: 'italic', icon: 'italic', label: 'Italique' },
  { id: 'heading', icon: 'heading', label: 'Intertitre' },
  { id: 'quote', icon: 'quote', label: 'Citation' },
  { id: 'rule', icon: 'rule', label: 'Séparateur' },
];

/** jsdom has no `execCommand`: without the guard, the form could not be tested. */
function exec(command: string, value?: string) {
  if (typeof document.execCommand === 'function') document.execCommand(command, false, value);
}

function isOn(command: string): boolean {
  return typeof document.queryCommandState === 'function' && document.queryCommandState(command);
}

export interface RichEditorProps {
  value: string;
  onChange(value: string): void;
  /** The two directions between what is stored and the page, for this section. */
  parse(source: string): Block[];
  serialize(root: Node): string;
}

/**
 * A text as it will read, edited in place. The browser owns the box: it is filled
 * once, from `value`, then only read — writing back into it on every keystroke
 * would throw the caret around. Mount it with a `key` per text.
 */
export default function RichEditor({ value, onChange, parse, serialize }: RichEditorProps) {
  const box = useRef<HTMLDivElement>(null);
  const seed = useRef({ value, parse });
  const [on, setOn] = useState({ bold: false, italic: false, heading: false, quote: false });

  useEffect(() => {
    box.current?.replaceChildren(...richTextNodes(seed.current.parse(seed.current.value)));
    exec('defaultParagraphSeparator', 'p');
    exec('styleWithCSS', 'false');
  }, []);

  function look() {
    const quote = inside('blockquote');
    // A quote is italic by itself: the browser would call the tool on, and
    // turning it off would do nothing the reader sees.
    setOn({
      bold: isOn('bold'),
      italic: !quote && isOn('italic'),
      heading: inside('h2'),
      quote,
    });
  }

  function report() {
    if (box.current) onChange(serialize(box.current));
  }

  /** Whether the caret is in a block of that kind. */
  function inside(tag: 'h2' | 'blockquote'): boolean {
    const node = window.getSelection()?.anchorNode;
    const block = (node instanceof Element ? node : node?.parentElement)?.closest(tag);
    return Boolean(block && box.current?.contains(block));
  }

  /** Turns the block under the caret into `tag`, or back into a paragraph. */
  function toggleBlock(tag: 'h2' | 'blockquote') {
    exec('formatBlock', inside(tag) ? '<p>' : `<${tag}>`);
  }

  function apply(tool: Tool) {
    box.current?.focus();
    if (tool === 'heading') toggleBlock('h2');
    else if (tool === 'quote') toggleBlock('blockquote');
    else if (tool === 'rule') exec('insertHorizontalRule');
    else exec(tool);
    look();
    report();
  }

  return (
    <div className={styles.rich}>
      <div className={styles.toolbar} role="toolbar" aria-label="Mise en forme">
        {TOOLS.map((tool) => (
          <button
            key={tool.id}
            type="button"
            className={site.icon}
            aria-label={tool.label}
            title={tool.label}
            aria-pressed={tool.id === 'rule' ? undefined : on[tool.id]}
            disabled={tool.id === 'italic' && on.quote}
            // Keeps the selection: a click would take the focus out of the box first.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => apply(tool.id)}
          >
            <SiteIcon name={tool.icon} size={20} />
          </button>
        ))}
      </div>
      <div
        ref={box}
        className={styles.text}
        contentEditable
        role="textbox"
        aria-multiline="true"
        aria-label="Texte"
        onInput={report}
        onKeyUp={look}
        onMouseUp={look}
        onPaste={(event) => {
          event.preventDefault();
          exec('insertText', event.clipboardData.getData('text/plain'));
        }}
        // Dropped content would bring its own markup in.
        onDrop={(event) => event.preventDefault()}
      />
    </div>
  );
}
