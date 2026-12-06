import { useCallback, useEffect, useState } from "react";
import { clearRecordings, deleteRecording, formatBytes, listRecordings, recordingsSupported, totalBytes, type RecordingRow } from "../storage/recordings";
import { t } from "../i18n";

export function Recordings() {
  const [rows, setRows] = useState<RecordingRow[] | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});

  const refresh = useCallback(() => {
    if (!recordingsSupported()) return setRows([]);
    listRecordings().then(setRows, () => setRows([]));
  }, []);
  useEffect(refresh, [refresh]);
  useEffect(() => {
    const next: Record<string, string> = {};
    for (const r of rows ?? []) next[r.id] = URL.createObjectURL?.(r.blob) ?? "";
    setUrls(next);
    return () => Object.values(next).forEach((u) => URL.revokeObjectURL?.(u));
  }, [rows]);

  if (rows === null) return <div className="skeleton" aria-hidden="true" />;
  if (rows.length === 0) return <p className="sub">{t("rec.empty")}</p>;
  return (
    <section className="stack tight" aria-labelledby="rec-h">
      <h2 id="rec-h">{t("rec.title")} <span className="sub">· {formatBytes(totalBytes(rows))}</span></h2>
      {rows.map((r) => (
        <div key={r.id} className="card stack tight">
          <strong>{r.title}</strong>
          <span className="sub">{new Date(r.createdAt).toLocaleString()} · {t("play.score", { n: r.score })} · {formatBytes(r.bytes)}</span>
          {urls[r.id] && <audio controls src={urls[r.id]} preload="none" />}
          <button className="link" onClick={() => deleteRecording(r.id).then(refresh)}>{t("rec.delete")}</button>
        </div>
      ))}
      <button className="link" onClick={() => window.confirm(t("rec.confirmAll")) && clearRecordings().then(refresh)}>{t("rec.deleteAll")}</button>
    </section>
  );
}
