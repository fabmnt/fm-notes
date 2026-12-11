import { Navigate, type RouteObject } from "react-router";
import { HomePage } from "./features/notes/home-page";
import { NotePage } from "./features/notes/note-page";
import { TagPage } from "./features/tags/tag-page";
import { TrashPage } from "./features/trash/trash-page";
import { AppShell } from "./layout/app-shell";

export const routes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "notes/:noteId", element: <NotePage /> },
      { path: "tags/:tagId", element: <TagPage /> },
      { path: "trash", element: <TrashPage /> },
      { path: "tasks/new", element: <Navigate to="/" replace /> },
      { path: "tasks", element: <Navigate to="/" replace /> },
      { path: "archived", element: <Navigate to="/" replace /> },
      { path: "search", element: <Navigate to="/" replace /> },
    ],
  },
];
