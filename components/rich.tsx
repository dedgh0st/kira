import dynamic from "next/dynamic";
import type { RichProps } from "./rich-field";
import { blocks, type Body, type Run } from "@/lib/rich";
export const Rich = dynamic<RichProps>(() => import("./rich-field"), { ssr: false });
function Inline({ parts }: { parts: Run[] }) {
  return parts.map(({ text, bold, italic, strike, link, code }, index) => {
    let fragment = code ? <code>{text}</code> : <>{text}</>;
    if (bold) fragment = <strong>{fragment}</strong>;
    if (italic) fragment = <em>{fragment}</em>;
    if (strike) fragment = <s>{fragment}</s>;
    return link ? (
      <a key={index.toString() + text} href={link} target="_blank" rel="noopener noreferrer">
        {fragment}
      </a>
    ) : (
      <span key={index.toString() + text}>{fragment}</span>
    );
  });
}
export function Formatted({ value }: { value: Body }) {
  return (
    <div className="formatted">
      {blocks(value).map((block, i) => {
        const key = block.kind + i;
        if (block.kind === "table")
          return (
            <div key={key} className="table-scroll">
              <table>
                <tbody>
                  {block.cells.map((row, j) => {
                    const Cell = block.header && !j ? "th" : "td";
                    return (
                      <tr key={key + j}>
                        {row.map((cell, k) => (
                          <Cell key={key + k}>
                            <Inline parts={cell} />
                          </Cell>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        const Tag = block.kind === "heading" ? "h3" : block.kind === "codeBlock" ? "pre" : "p";
        return (
          <Tag key={key} style={{ paddingLeft: block.depth ? block.depth * 16 : undefined }}>
            {block.prefix && block.prefix + " "}
            <Inline parts={block.parts} />
            {!block.parts.length && <br />}
          </Tag>
        );
      })}
    </div>
  );
}
