import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import type { Activity } from "../api";
import type { ActivityProps } from "./types";

export interface ActivityInfo {
  id: Activity;
  label: string;
  blurb: string;
  from: string;
  component: LazyExoticComponent<ComponentType<ActivityProps>>;
}
// Order is the order of the tabs on a concept page.
export const ACTIVITIES: ActivityInfo[] = [
  { id: "practice", label: "Practice", blurb: "Answer questions picked to match your level.", from: "Groups 2 and 6", component: lazy(() => import("./Practice")) },
  { id: "critique", label: "Critique the AI", blurb: "Find the error in an AI tutor's explanation, or defend it.", from: "Group 6", component: lazy(() => import("./critique")) },
  { id: "experiment", label: "Experiment", blurb: "Pick an experiment, predict, run it and commit to a verdict.", from: "Group 3", component: lazy(() => import("./experiment")) },
  { id: "game", label: "Play", blurb: "A turn-based game where every answer comes from the textbook.", from: "Group 1", component: lazy(() => import("./game")) },
];
