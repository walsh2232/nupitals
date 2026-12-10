import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export interface ListField<T> {
  key: keyof T & string;
  label: string;
  multiline?: boolean;
}

/** Edits a list of small text records, such as FAQ items or hotels. */
export function ListEditor<T extends Record<string, string>>({ id, items, fields, empty, addLabel, onChange }: { id: string; items: T[]; fields: ListField<T>[]; empty: T; addLabel: string; onChange: (items: T[]) => void }) {
  return (
    <div className="space-y-3">
      {items.map((item, i) => (
        <div key={i} className="space-y-2 rounded-md border bg-background p-3">
          {fields.map((f) => {
            const fid = `${id}-${i}-${f.key}`;
            const set = (value: string) => onChange(items.map((x, j) => (j === i ? { ...x, [f.key]: value } : x)));
            return (
              <div key={f.key} className="space-y-1">
                <Label htmlFor={fid}>{f.label}</Label>
                {f.multiline ? <Textarea id={fid} rows={2} value={item[f.key] ?? ""} onChange={(e) => set(e.target.value)} /> : <Input id={fid} value={item[f.key] ?? ""} onChange={(e) => set(e.target.value)} />}
              </div>
            );
          })}
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange(items.filter((_, j) => j !== i))}>
            <Trash2 aria-hidden="true" /> Remove
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...items, { ...empty }])}>
        <Plus aria-hidden="true" /> {addLabel}
      </Button>
    </div>
  );
}
