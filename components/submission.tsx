import { useState } from "react";
import { ClipboardCopy } from "lucide-react";
import { platforms, submission, markdown, type Report, type Platform } from "@/lib/model";
import { Button } from "./ui/button";
import { Modal } from "./ui/common";
import { Formatted } from "./rich";
import { imageURL } from "@/lib/client";

export function PlatformSelect({
  value,
  update,
}: {
  value: Platform;
  update: (v: Platform) => void;
}) {
  return (
    <label>
      Submission format
      <select value={value} onChange={(e) => update(e.target.value as Platform)}>
        {platforms.map((name) => (
          <option key={name}>{name}</option>
        ))}
      </select>
    </label>
  );
}
export function Submission({
  d,
  patch,
  close,
}: {
  d: Report;
  patch: (v: Partial<Report>) => void;
  close: () => void;
}) {
  const [raw, set] = useState(false),
    [message, notice] = useState("");
  return (
    <Modal title="Submission preview" close={close}>
      <div className="stack submission">
        <PlatformSelect
          value={d.platform}
          update={(platform) => {
            notice("");
            patch({ platform });
          }}
        />
        <div className="row spread wrap">
          <div className="segments">
            {["Preview", "Markdown"].map((name, i) => (
              <button key={name} type="button" aria-pressed={raw === !!i} onClick={() => set(!!i)}>
                {name}
              </button>
            ))}
          </div>
          <Button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(markdown(d));
                notice("Copied Markdown");
              } catch {
                set(true);
                notice("Select the Markdown below and copy it manually.");
              }
            }}
          >
            <ClipboardCopy />
            Copy Markdown
          </Button>
        </div>
        {message && <strong role="status">{message}</strong>}
        <small>
          Local template for {d.platform}. Check the program’s requirements. Attach images
          separately. Internal status, author, retests and business priority are omitted from bounty
          Markdown.
        </small>
        {raw ? (
          <pre>{markdown(d)}</pre>
        ) : (
          <article>
            {submission(d).map(({ heading, body, depth, pictures, figureGroup }, i) => {
              const Tag = depth === 1 ? "h1" : depth === 2 ? "h2" : "h3";
              return (
                <section key={heading + i}>
                  <Tag>{heading}</Tag>
                  {body && <Formatted value={body} />}
                  {pictures?.map((p, j) => (
                    <figure key={p.id}>
                      <img src={imageURL(p.id)} alt={p.caption} />
                      <figcaption>
                        Figure {figureGroup}.{j + 1} {p.caption}
                      </figcaption>
                    </figure>
                  ))}
                </section>
              );
            })}
          </article>
        )}
      </div>
    </Modal>
  );
}
