import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { Keyboard } from "@capacitor/keyboard";
import { StatusBar, Style } from "@capacitor/status-bar";

const LIGHT_SURFACE_HEX = "#fcfcfc";
const DARK_SURFACE_HEX = "#14151a";

/**
 * Adapta la carcasa Android alrededor de `@fm-notes/app`:
 * - Sincroniza la barra de estado y `<meta name="theme-color">` con el tema claro/oscuro.
 * - Marca `data-keyboard-open` en `<html>` para liberar espacio cuando aparece el teclado virtual.
 * - Maneja el botón/gesto Atrás de Android (cierra diálogos/cajón antes de navegar o minimizar).
 */
export function setupAndroidChrome(): () => void {
  const cleanups: (() => void)[] = [];

  cleanups.push(syncThemeWithSystemBars());

  if (!Capacitor.isNativePlatform()) {
    return () => {
      for (const cleanup of cleanups) cleanup();
    };
  }

  cleanups.push(trackKeyboardVisibility());
  cleanups.push(handleAndroidBackButton());

  return () => {
    for (const cleanup of cleanups) cleanup();
  };
}

function syncThemeWithSystemBars(): () => void {
  const root = document.documentElement;
  const isNative = Capacitor.isNativePlatform();

  const apply = () => {
    const isDark = root.classList.contains("dark");
    const color = isDark ? DARK_SURFACE_HEX : LIGHT_SURFACE_HEX;

    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (meta) meta.content = color;

    if (!isNative) return;
    // En StatusBar de Capacitor: Style.Dark = texto claro sobre fondo oscuro; Style.Light = texto oscuro sobre fondo claro.
    void StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light }).catch(() => {});
    void StatusBar.setBackgroundColor({ color }).catch(() => {});
  };

  apply();
  const observer = new MutationObserver(apply);
  observer.observe(root, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

function trackKeyboardVisibility(): () => void {
  const root = document.documentElement;
  const setKeyboardOpen = (open: boolean) => {
    if (open) {
      root.dataset.keyboardOpen = "true";
    } else {
      delete root.dataset.keyboardOpen;
    }
  };

  let active = true;
  const handles: (() => void)[] = [];
  const attach = (pending: Promise<{ remove: () => Promise<void> }>) => {
    void pending.then((handle) => {
      if (!active) {
        void handle.remove();
        return;
      }
      handles.push(() => {
        void handle.remove();
      });
    });
  };

  attach(Keyboard.addListener("keyboardWillShow", () => setKeyboardOpen(true)));
  attach(Keyboard.addListener("keyboardDidShow", () => setKeyboardOpen(true)));
  attach(Keyboard.addListener("keyboardWillHide", () => setKeyboardOpen(false)));
  attach(Keyboard.addListener("keyboardDidHide", () => setKeyboardOpen(false)));

  return () => {
    active = false;
    delete root.dataset.keyboardOpen;
    for (const remove of handles) remove();
  };
}

function handleAndroidBackButton(): () => void {
  let active = true;
  let removeHandle: (() => void) | null = null;

  void App.addListener("backButton", ({ canGoBack }) => {
    // 1. Si hay un diálogo abierto (búsqueda, visor de imagen o elemento expandido), ciérralo primero.
    const openDialogs = document.querySelectorAll<HTMLDialogElement>("dialog[open]");
    const topDialog = openDialogs.item(openDialogs.length - 1);
    if (topDialog) {
      topDialog.dispatchEvent(new Event("cancel", { cancelable: true }));
      if (topDialog.open) topDialog.close();
      return;
    }

    // 2. Si el cajón lateral móvil está abierto, ciérralo antes de navegar atrás.
    const closeNavButton = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Cerrar menú"][data-nav-backdrop="true"]',
    );
    if (closeNavButton) {
      closeNavButton.click();
      return;
    }

    // 3. Si hay historial dentro de la app, vuelve a la pantalla anterior.
    if (canGoBack && window.location.pathname !== "/") {
      window.history.back();
      return;
    }

    // 4. En la raíz, minimiza la app (comportamiento esperado en Android).
    void App.minimizeApp().catch(() => {
      void App.exitApp();
    });
  }).then((handle) => {
    if (!active) {
      void handle.remove();
      return;
    }
    removeHandle = () => {
      void handle.remove();
    };
  });

  return () => {
    active = false;
    removeHandle?.();
  };
}
