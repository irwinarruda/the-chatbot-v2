export type GateStatus = "pass" | "fail";

export interface GateResult {
  id: string;
  name: string;
  measured: string;
  limit: string;
  used?: string;
  change?: string;
  status: GateStatus;
  protects: string;
  diagnosis?: string;
}
