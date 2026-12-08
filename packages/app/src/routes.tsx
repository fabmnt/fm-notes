import type { RouteObject } from "react-router";
import { IdeaPage } from "./features/ideas/idea-page";
import { HomePage } from "./features/notes/home-page";
import { NotePage } from "./features/notes/note-page";
import { SearchPage } from "./features/search/search-page";
import { TagPage } from "./features/tags/tag-page";
import { TasksPage } from "./features/tasks/tasks-page";
import { AppShell } from "./layout/app-shell";

export const routes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "notes/:noteId", element: <NotePage /> },
      { path: "ideas/:ideaId", element: <IdeaPage /> },
      { path: "tags/:tagId", element: <TagPage /> },
      { path: "tasks", element: <TasksPage /> },
      { path: "search", element: <SearchPage /> },
    ],
  },
];
