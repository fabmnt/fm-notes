import type { ElementKind } from "@fm-notes/core";
import { audioElement } from "./kinds/audio";
import { drawingElement } from "./kinds/drawing";
import { linkElement } from "./kinds/link";
import { mediaElement } from "./kinds/media";
import { tableElement } from "./kinds/table";
import { textElement } from "./kinds/text";
import { todoElement } from "./kinds/todo";
import type { ElementDefinition, ElementRegistry } from "./types";

/** Único punto donde se conectan los tipos de elemento con la UI. */
export const elementRegistry: ElementRegistry = {
  text: textElement,
  media: mediaElement,
  drawing: drawingElement,
  link: linkElement,
  todo: todoElement,
  table: tableElement,
  audio: audioElement,
};

export const getElementDefinition = <K extends ElementKind>(kind: K): ElementDefinition<K> =>
  elementRegistry[kind] as ElementDefinition<K>;
