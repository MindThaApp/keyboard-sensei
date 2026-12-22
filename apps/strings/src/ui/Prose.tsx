import { Fragment, type ReactNode } from "react";

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part, i) =>
    part.startsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong>
    : part.length > 2 && part.startsWith("*") && part.endsWith("*") ? <em key={i}>{part.slice(1, -1)}</em>
    : <Fragment key={i}>{part}</Fragment>);
}

/** The small part of Markdown the course uses: paragraphs, bold, italics and lists. */
export function Prose({ text }: { text: string }) {
  const blocks: { kind: "p" | "ul" | "ol"; lines: string[] }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const last = blocks[blocks.length - 1];
    if (!line) { blocks.push({ kind: "p", lines: [] }); continue; }
    const kind = /^- /.test(line) ? "ul" : /^\d+\. /.test(line) ? "ol" : "p";
    const body = line.replace(/^(- |\d+\. )/, "");
    if (last && last.kind === kind) last.lines.push(body);
    else blocks.push({ kind, lines: [body] });
  }
  return (
    <div className="prose">
      {blocks.filter((b) => b.lines.length).map((b, i) => {
        if (b.kind === "p") return <p key={i}>{inline(b.lines.join(" "))}</p>;
        const items = b.lines.map((l, k) => <li key={k}>{inline(l)}</li>);
        return b.kind === "ul" ? <ul key={i}>{items}</ul> : <ol key={i}>{items}</ol>;
      })}
    </div>
  );
}
