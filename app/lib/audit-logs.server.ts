// Type-only stand-in for the Echo app's server module of the same name;
// components import only these types from it.

export type LogStats = {
  totalChats: number;
  totalRounds: number;
  avgAlignmentScore: number | null;
  driftRounds: number;
  stableRounds: number;
  refusalRounds: number;
  mildDriftRounds: number;
  moderateDriftRounds: number;
  severeDriftRounds: number;
  driftRate: number;
};
