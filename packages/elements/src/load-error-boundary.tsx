import { Component, type ReactNode } from "react";

interface LoadErrorBoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

/**
 * Aísla el fallo de una vista cargada bajo demanda para que no desmonte la app entera.
 * Tras un despliegue la recarga automática tarda un momento (espera a los guardados) y,
 * mientras tanto, el resto de la nota sigue funcionando.
 */
export class LoadErrorBoundary extends Component<LoadErrorBoundaryProps, { hasFailed: boolean }> {
  override state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  override render() {
    return this.state.hasFailed ? this.props.fallback : this.props.children;
  }
}
