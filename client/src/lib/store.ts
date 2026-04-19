// client/src/lib/store.ts — Lightweight React state management via context
import { createContext, useContext } from "react";

export interface StagedChange {
  path: string;
  originalContent: string;
  newContent: string;
  changeType: "edit" | "add";
}

export interface AppState {
  project: string;
  repoId: string;
  repoName: string;
  branch: string;
  selectedFilePath: string | null;
  stagedChanges: Map<string, StagedChange>;
}

export const defaultAppState: AppState = {
  project: "",
  repoId: "",
  repoName: "",
  branch: "",
  selectedFilePath: null,
  stagedChanges: new Map(),
};

export type AppAction =
  | { type: "SET_PROJECT"; project: string }
  | { type: "SET_REPO"; repoId: string; repoName: string }
  | { type: "SET_BRANCH"; branch: string }
  | { type: "SELECT_FILE"; path: string | null }
  | { type: "STAGE_CHANGE"; change: StagedChange }
  | { type: "UNSTAGE_CHANGE"; path: string }
  | { type: "CLEAR_STAGED" };

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case "SET_PROJECT":
      return { ...state, project: action.project, repoId: "", repoName: "", branch: "", selectedFilePath: null };
    case "SET_REPO":
      return { ...state, repoId: action.repoId, repoName: action.repoName, branch: "", selectedFilePath: null };
    case "SET_BRANCH":
      return { ...state, branch: action.branch, selectedFilePath: null };
    case "SELECT_FILE":
      return { ...state, selectedFilePath: action.path };
    case "STAGE_CHANGE": {
      const next = new Map(state.stagedChanges);
      next.set(action.change.path, action.change);
      return { ...state, stagedChanges: next };
    }
    case "UNSTAGE_CHANGE": {
      const next = new Map(state.stagedChanges);
      next.delete(action.path);
      return { ...state, stagedChanges: next };
    }
    case "CLEAR_STAGED":
      return { ...state, stagedChanges: new Map() };
    default:
      return state;
  }
}

export const AppStateContext = createContext<{
  state: AppState;
  dispatch: React.Dispatch<AppAction>;
}>({ state: defaultAppState, dispatch: () => {} });

export function useAppState() {
  return useContext(AppStateContext);
}
