import { Button } from "@fm-notes/ui";
import { Component, type ReactNode } from "react";

interface ViewErrorBoundaryProps {
  children: ReactNode;
  onClose?: () => void;
}

/** Mantiene accesibles las otras vistas cuando una consulta o un editor falla. */
export class ViewErrorBoundary extends Component<ViewErrorBoundaryProps, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;

    return (
      <div role="alert" className="space-y-3 p-6 text-sm text-ink">
        <p className="font-semibold">No se pudo cargar esta vista.</p>
        <p className="text-ink-muted">
          Puedes volver a intentarlo o continuar en otra nota. Si el problema persiste, comprueba si
          hay una actualización disponible.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => this.setState({ failed: false })}>
            Volver a intentar
          </Button>
          {this.props.onClose && <Button onClick={this.props.onClose}>Cerrar</Button>}
        </div>
      </div>
    );
  }
}
