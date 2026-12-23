
/** Talent managers choose which roster creator they're acting for (GET param `creator`). */
export function CreatorPicker({ creators: list, current, path }: { creators: { id: string; name: string }[]; current: string; path: string }) {
  if (!list.length) return null;
  return (
    <form action={path} className="row">
      <label className="small" htmlFor="creator">Acting for</label>
      <select id="creator" name="creator" className="select" defaultValue={current} style={{ width: "auto" }}>{list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <button className="btn btn-secondary btn-sm">Switch</button>
    </form>
  );
}
