import {
  ActionValidationError,
  actionFields,
  insertRows,
  readManifest,
  updateRows,
  type ActionField,
  type RowError,
} from "@openislands/compiler";

/** The resolved form for an action: the fields a `form.entry` island renders, and the dataset a submit writes to. */
export interface ActionForm {
  action: string;
  dataset: string;
  fields: ActionField[];
}

export interface ActionFormResult {
  status: number;
  body: ActionForm | { error: string };
}

/**
 * Resolve an action's form schema for rendering — its target dataset and one
 * descriptor per insertable field (type, enum, range, default), derived live the
 * same way `run_action`'s row schema is. Returns a structured result (not a
 * Response) so the route and unit tests share one path, like the query handler.
 */
export async function resolveActionForm(projectDir: string, action: string): Promise<ActionFormResult> {
  if (!action) return { status: 400, body: { error: "missing 'action'" } };
  try {
    const manifest = await readManifest(projectDir);
    const spec = manifest.actions?.[action];
    if (!spec) return { status: 404, body: { error: `unknown action '${action}'` } };
    return { status: 200, body: { action, dataset: spec.dataset, fields: await actionFields(projectDir, action) } };
  } catch (err) {
    return { status: 422, body: { error: err instanceof Error ? err.message : String(err) } };
  }
}

export interface ActionSubmitOk {
  ok: true;
  checkpoint_id: string;
  inserted?: number;
  updated?: number;
}

export interface ActionSubmitResult {
  status: number;
  body: ActionSubmitOk | { ok: false; error?: string; errors?: RowError[] };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Run one action from the browser — insert (form.entry) or update (board.kanban
 * card moves). Shares insertRows/updateRows with MCP so validation, history
 * snapshot, and the write itself stay identical. Mode comes from the manifest
 * action; the payload must match (row for insert, match+set for update).
 */
export async function submitAction(projectDir: string, payload: unknown): Promise<ActionSubmitResult> {
  const body = isObject(payload) ? payload : {};
  const action = typeof body.action === "string" ? body.action : "";
  if (!action) return { status: 400, body: { ok: false, error: "missing 'action'" } };

  try {
    const manifest = await readManifest(projectDir);
    const spec = manifest.actions?.[action];
    if (!spec) return { status: 404, body: { ok: false, error: `unknown action '${action}'` } };

    if (spec.mode === "update") {
      const match = body.match;
      const set = body.set;
      if (!isObject(match) || Object.keys(match).length === 0) {
        return { status: 400, body: { ok: false, error: "update needs a non-empty 'match' object" } };
      }
      if (!isObject(set) || Object.keys(set).length === 0) {
        return { status: 400, body: { ok: false, error: "update needs a non-empty 'set' object" } };
      }
      const { updated, checkpoint_id } = await updateRows(projectDir, action, match, set);
      return { status: 200, body: { ok: true, updated, checkpoint_id } };
    }

    if (spec.mode === "insert") {
      const row = body.row;
      if (!isObject(row)) return { status: 400, body: { ok: false, error: "'row' must be an object" } };
      const { inserted, checkpoint_id } = await insertRows(projectDir, action, [row]);
      return { status: 200, body: { ok: true, inserted, checkpoint_id } };
    }

    return {
      status: 400,
      body: { ok: false, error: `action mode '${spec.mode}' is not supported over /api/action (use insert or update)` },
    };
  } catch (err) {
    if (err instanceof ActionValidationError) return { status: 422, body: { ok: false, errors: err.errors } };
    return { status: 422, body: { ok: false, error: err instanceof Error ? err.message : String(err) } };
  }
}
