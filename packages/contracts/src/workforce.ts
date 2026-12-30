export interface WorkforceDto {
  enabled: boolean;
  canManage: boolean;
  version: number;
  day: number;
  minute: number;
  opening: number;
  closing: number;
  population: number;
  available: number;
  working: number;
  resting: number;
  missions: number;
  posts: number;
  construction: number;
  workshop: number;
  produced: number;
  reserved: number;
  budget: number;
  activities: { id: string; label: string; priority: number }[];
  residents: {
    id: string;
    name: string;
    home: string;
    reason: string;
    activity: string;
    fatigue: number;
    shifts: { start: number; end: number; activity: string; day?: number; priority: number; subject?: string }[];
    skills: { job: string; name: string; rank: string; xp: number; points: number; rate: number }[];
  }[];
  orders: {
    id: string;
    name: string;
    kind: string;
    status: string;
    blocked: string;
    priority: number;
    produced: number;
    quantity: number;
    percent: number;
    estimate: number | null;
    workers: string[];
    gold: string;
    inputs: string[];
  }[];
  log: { id: string; day: number; minute: number; message: string }[];
}
