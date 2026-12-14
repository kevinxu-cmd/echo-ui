import { useTranslation } from "react-i18next";

import { StatusCell, type CellChipColors } from "~/components/ui/organisms/data-table";
import {
  ECHO_STATE_CHIP_TINT,
  ECHO_STATE_COLORS,
  echoStateLabel,
  type EchoState,
} from "~/utils/echo-fsm-colors";

export function echoStateChipColors(state: EchoState): CellChipColors {
  const tint = ECHO_STATE_CHIP_TINT[state];
  return { color: ECHO_STATE_COLORS[state], backgroundColor: tint.bg, borderColor: tint.border };
}

/**
 * A chat round's Echo state, such as Stable or Severe drift, as a small pill in
 * the state's colors. Pass `label` to show other text in those colors, such as
 * a count of rounds in the state.
 */
export function EchoStatePill({
  state,
  label,
}: {
  /** The state, which picks the colors and, without `label`, the text. */
  state: EchoState;
  /** Text to show in place of the state's name. */
  label?: string;
}) {
  const { t } = useTranslation("common");
  return (
    <StatusCell
      label={label ?? t(`echo.${state}`, echoStateLabel(state))}
      colors={echoStateChipColors(state)}
    />
  );
}
