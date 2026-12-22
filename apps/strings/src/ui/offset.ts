import { tuneState } from "../logic/pitch";
import { t } from "../i18n";

/** Localised "12 cents sharp" / "In tune". */
export function offsetText(cents: number, window = 5): string {
  const state = tuneState(cents, window);
  if (state === "in-tune") return t("offset.inTune");
  return t(state === "sharp" ? "offset.sharp" : "offset.flat", { n: Math.round(Math.abs(cents)) });
}
