import { type ChangeEvent, useRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export function KanbanMarkdownViewer({
  emptyLabel,
  markdown,
  onToggleCheckbox,
  opensInNewTabLabel,
}: {
  emptyLabel: string;
  markdown: string;
  onToggleCheckbox?: (checkboxIndex: number) => void;
  opensInNewTabLabel: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  function onCheckboxChange(event: ChangeEvent<HTMLInputElement>) {
    if (!onToggleCheckbox || !containerRef.current) return;
    const inputs = Array.from(
      containerRef.current.querySelectorAll<HTMLInputElement>(
        'input[type="checkbox"]',
      ),
    );
    const index = inputs.indexOf(event.currentTarget);
    if (index >= 0) onToggleCheckbox(index);
  }

  if (!markdown.trim()) {
    return (
      <p className="m-0 font-sans text-muted-foreground text-sm italic">
        {emptyLabel}
      </p>
    );
  }

  return (
    <div
      className="terminal-prose reading-surface min-w-0 overflow-x-auto [&>*:first-child]:mt-0 [&_blockquote]:my-2.5 [&_blockquote]:px-3 [&_blockquote]:py-2 [&_h1]:mb-2 [&_h1]:text-lg [&_h2]:mt-4 [&_h2]:mb-2 [&_h2]:text-base [&_h3]:mt-3 [&_h3]:mb-1.5 [&_h3]:text-sm [&_li]:mb-1 [&_li]:text-sm [&_li]:leading-relaxed [&_ol]:mb-2.5 [&_p]:mb-2.5 [&_p]:text-sm [&_p]:leading-relaxed [&_pre]:my-2.5 [&_pre]:p-3 [&_ul]:mb-2.5"
      ref={containerRef}
    >
      <ReactMarkdown
        components={{
          a({ children, href }) {
            return (
              <a href={href} rel="noreferrer" target="_blank">
                {children}
                <span className="sr-only"> {opensInNewTabLabel}</span>
              </a>
            );
          },
          input({ checked, type }) {
            if (type !== "checkbox") return null;
            return (
              <input
                checked={Boolean(checked)}
                className={onToggleCheckbox ? "cursor-pointer" : undefined}
                disabled={!onToggleCheckbox}
                onChange={onCheckboxChange}
                type="checkbox"
              />
            );
          },
        }}
        remarkPlugins={[remarkGfm]}
        skipHtml
      >
        {markdown}
      </ReactMarkdown>
    </div>
  );
}
