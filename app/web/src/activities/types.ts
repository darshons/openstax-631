import type { Concept, LearnEvent, Model } from "../api";

/** Every activity is a React component with these props, mounted inside the concept page. */
export interface ActivityProps {
  concept: Concept;
  /** Send graded results to the shared learner model. */
  report: (e: LearnEvent | LearnEvent[]) => Promise<Model>;
  model: Model;
}
