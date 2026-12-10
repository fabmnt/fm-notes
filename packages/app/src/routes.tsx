import { Navigate, type RouteObject } from "react-router";
import { ArchivedPage } from "./features/archive/archived-page";
import { HomePage } from "./features/notes/home-page";
import { NotePage } from "./features/notes/note-page";
import { TagPage } from "./features/tags/tag-page";
import { NewTaskPage } from "./features/tasks/new-task-page";
import { TasksPage } from "./features/tasks/tasks-page";
import { AppShell } from "./layout/app-shell";

export const routes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "notes/:noteId", element: <NotePage /> },
      { path: "tags/:tagId", element: <TagPage /> },
      { path: "tasks", element: <TasksPage /> },
      { path: "tasks/new", element: <NewTaskPage /> },
      { path: "archived", element: <ArchivedPage /> },
      { path: "search", element: <Navigate to="/" replace /> },
    ],
  },
];
