// Type-only stand-in for the Echo app's resource route of the same name;
// its loader runs on the app's server and is not part of this library.
import type { LogRoundDetail } from "~/lib/audit-logs.types";

export type RoundLoaderData = {
  chatId: string;
  roundIndex: number;
  round: LogRoundDetail | null;
  scoringPending?: boolean;
  error?: string;
};
