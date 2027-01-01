"use client";
import { useState, useEffect } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "./ui/button";
import { Rich } from "./rich";
import { Modal, Field } from "./ui/common";
import { type Finding, newFinding, template, type Template } from "@/lib/model";
import { message, send } from "@/lib/client";

export default function Library({
  insert,
  close,
}: {
  insert?: (f: Finding) => void;
  close: () => void;
}) {
  const [list, set] = useState<Template[]>([]);
  const [form, edit] = useState<Template>();
  const [error, notice] = useState("");
  async function sync(action: string, value: unknown) {
    try {
      const res = await send(action, value);
      set(await res.json());
      notice("");
      edit(undefined);
    } catch (e) {
      notice(message(e));
    }
  }
  useEffect(() => {
    sync("library", {});
  }, []);
  return (
    <Modal title="Finding library" close={close}>
      <div className="stack">
        {error && <p role="alert">{error}</p>}
        {form ? (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              sync("template", form);
            }}
          >
            <small>
              Write reusable text only. Keep names, assets and client data out of templates.
            </small>
            <Field name="Title" value={form.title} update={(title) => edit({ ...form, title })} />
            {(["description", "impact", "remediation", "refs"] as const).map((key) => (
              <Rich
                name={key === "refs" ? "References" : key[0].toUpperCase() + key.slice(1)}
                key={key}
                value={form[key]}
                update={(text) => edit({ ...form, [key]: text })}
              />
            ))}
            <div className="row">
              <Button type="button" variant="outline" onClick={() => edit(undefined)}>
                Back
              </Button>
              <Button type="submit" disabled={!form.title.trim()}>
                Save template
              </Button>
            </div>
          </form>
        ) : (
          <>
            <p>Manage reusable findings here. Existing reports keep their own text.</p>
            {list.map((item) => (
              <div key={item.id} className="row wrap">
                <strong className="grow">{item.title}</strong>
                {insert && (
                  <Button
                    onClick={() => insert({ ...newFinding(), ...item, id: crypto.randomUUID() })}
                  >
                    Insert
                  </Button>
                )}
                <Button variant="outline" onClick={() => edit(item)}>
                  Edit
                </Button>
                <Button
                  title="Remove template"
                  variant="ghost"
                  onClick={() => {
                    if (confirm("Delete this template?")) sync("remove-template", { id: item.id });
                  }}
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
            <Button variant="outline" onClick={() => edit(template.parse(newFinding()))}>
              <Plus />
              New template
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}
